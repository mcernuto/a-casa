const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validSubscription(value) {
  try {
    const url = new URL(value.endpoint);
    const host = url.hostname;
    return url.protocol === 'https:' && !url.port && !url.username && !url.password && !url.hash
      && (host === 'fcm.googleapis.com' || host === 'updates.push.services.mozilla.com' || /^[a-z0-9-]+\.push\.apple\.com$/.test(host))
      && value.endpoint.length <= 3000 && /^[A-Za-z0-9_-]{87}=?$/.test(value.keys?.p256dh) && /^[A-Za-z0-9_-]{22}={0,2}$/.test(value.keys?.auth);
  } catch { return false; }
}
export function createHandler({ env, send, fetcher = fetch }) {
  const headers = { 'Access-Control-Allow-Origin': 'https://mcernuto.github.io', 'Access-Control-Allow-Headers': 'apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Cache-Control': 'no-store' };
  const reply = (status, data) => Response.json(data, { status, headers });
  const rpc = async (name, args) => {
    const response = await fetcher(`${env('SUPABASE_URL')}/rest/v1/rpc/${name}`, {
      method: 'POST', headers: { apikey: env('SUPABASE_SERVICE_ROLE_KEY'), Authorization: `Bearer ${env('SUPABASE_SERVICE_ROLE_KEY')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args), signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error('Database request failed');
    return response.json();
  };
  return async request => {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return reply(405, { error: 'method' });
    if (!env('VAPID_PUBLIC_KEY') || !env('VAPID_PRIVATE_KEY') || !env('AC_PUSH_WEBHOOK_SECRET')) return reply(503, { error: 'setup' });
    try {
      const bodyText = await request.text();
      if (bodyText.length > 7000) return reply(413, { error: 'size' });
      const body = JSON.parse(bodyText);
      if (!UUID.test(body.room)) return reply(400, { error: 'request' });
      if (body.action === 'dispatch') {
        if (request.headers.get('x-ac-webhook') !== env('AC_PUSH_WEBHOOK_SECRET')) return reply(403, { error: 'access' });
        const recipients = await rpc('ac_push_recipients', { p_room: body.room });
        let failed = 0;
        await Promise.all(recipients.map(async ({ device, subscription }) => {
          if (!validSubscription(subscription)) { failed++; return; }
          try {
            // Nothing about the person, event, calendar day or edit time reaches the push provider.
            await send(subscription, 'Il calendario è stato modificato', {
              TTL: 3600, topic: 'a-casa-calendar', timeout: 10000,
              vapidDetails: { subject: 'https://mcernuto.github.io/a-casa/', publicKey: env('VAPID_PUBLIC_KEY'), privateKey: env('VAPID_PRIVATE_KEY') },
            });
          } catch (error) {
            if ([404, 410].includes(error.statusCode)) await rpc('ac_push_remove', { p_room: body.room, p_device: device });
            else failed++;
          }
        }));
        return reply(failed ? 502 : 200, { ok: !failed });
      }
      if (!/^[A-Za-z0-9_-]{43}$/.test(body.token)) return reply(403, { error: 'access' });
      const access = await rpc('ac_read', { p_room: body.room, p_token: body.token });
      if (access.error || !Number.isSafeInteger(access.revision)) return reply(403, { error: 'access' });
      if (body.action === 'key') return reply(200, { publicKey: env('VAPID_PUBLIC_KEY') });
      if (!['subscribe', 'unsubscribe'].includes(body.action) || !UUID.test(body.device)) return reply(400, { error: 'request' });
      if (body.action === 'subscribe' && !validSubscription(body.subscription)) return reply(400, { error: 'subscription' });
      const result = await rpc('ac_push_register', { p_room: body.room, p_token: body.token, p_device: body.device, p_subscription: body.action === 'subscribe' ? body.subscription : null });
      return reply(result.error ? 403 : 200, result);
    } catch { return reply(500, { error: 'unavailable' }); }
  };
}
