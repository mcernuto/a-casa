import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const directory = '.local/notifiche';
await mkdir(directory, { recursive: true });
let secrets;
try { secrets = JSON.parse(await readFile(`${directory}/secrets.json`, 'utf8')); }
catch (error) {
  if (error.code !== 'ENOENT') throw error;
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = privateKey.export({ format: 'jwk' });
  secrets = {
    VAPID_PUBLIC_KEY: Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url'),
    VAPID_PRIVATE_KEY: jwk.d,
    AC_PUSH_WEBHOOK_SECRET: randomBytes(32).toString('base64url'),
  };
  await writeFile(`${directory}/secrets.json`, JSON.stringify(secrets, null, 2));
}
await writeFile(`${directory}/supabase-secrets.env`, Object.entries(secrets).map(([key,value]) => `${key}=${value}`).join('\n') + '\n');
const pushSchema = await readFile('supabase/push.sql', 'utf8');
const trigger = await readFile('supabase/push-trigger.sql', 'utf8');
await writeFile(`${directory}/attiva-notifiche.sql`, `${pushSchema}\nDO $$
declare existing uuid;
begin
  select id into existing from vault.secrets where name = 'ac_push_webhook';
  if existing is null then
    perform vault.create_secret('${secrets.AC_PUSH_WEBHOOK_SECRET}', 'ac_push_webhook');
  else
    perform vault.update_secret(existing, '${secrets.AC_PUSH_WEBHOOK_SECRET}');
  end if;
end;
$$;\n${trigger}`);
const handler = await readFile('supabase/functions/ac-push/handler.js', 'utf8');
await writeFile(`${directory}/index.ts`, `import webpush from 'npm:web-push@3.6.7';\n${handler.replaceAll('export function ', 'function ')}\nDeno.serve(createHandler({ env: name => Deno.env.get(name), send: (...args) => webpush.sendNotification(...args) }));\n`);
console.log(`File di attivazione pronti in ${directory}. Nessun segreto stampato o pubblicato. Rieseguire conserva le stesse chiavi.`);
