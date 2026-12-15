import { validateConfig } from './sync.js';

export function pushSupport() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return false;
  return true;
}
export async function pushRequest(store, action, extra = {}) {
  const config = validateConfig(store.meta.config);
  let response;
  try {
    response = await fetch(`${config.url}/functions/v1/ac-push`, {
      method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: { apikey: config.publicKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, room: store.identity.room, token: store.identity.auth, ...extra }),
      signal: AbortSignal.timeout(15000),
    });
  } catch { throw new Error('Servizio notifiche non raggiungibile. Riprova quando sei online.'); }
  if (response.status === 404 || response.status === 503) throw new Error('Le notifiche sul telefono devono ancora essere attivate per questa bacheca.');
  if (!response.ok) throw new Error('Impossibile configurare le notifiche. Le scelte del calendario sono al sicuro.');
  return response.json();
}
export async function enablePush(store) {
  // Request directly from the tap: iOS rejects prompts deferred until after a network request.
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Notifiche non consentite. Puoi abilitarle nelle impostazioni del telefono.');
  const { publicKey } = await pushRequest(store, 'key');
  const registration = await navigator.serviceWorker.ready;
  const bytes = Uint8Array.from(atob(publicKey.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0));
  const subscription = await registration.pushManager.getSubscription() ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
  const device = store.meta.device ?? crypto.randomUUID();
  try { await pushRequest(store, 'subscribe', { device, subscription: subscription.toJSON() }); }
  catch (error) { await subscription.unsubscribe(); throw error; }
  await store.run(() => store.persist(store.state, { ...store.meta, device, pushEnabled: true }));
}
export async function disablePush(store) {
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (subscription) await subscription.unsubscribe();
  await store.run(() => store.persist(store.state, { ...store.meta, pushEnabled: false }));
  await pushRequest(store, 'unsubscribe', { device: store.meta.device });
}
