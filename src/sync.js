import { seal, unseal } from './crypto.js';
import { validateRecords, choiceChanges, emptyDays, emptyGuestDays } from './calendar.js';
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function calendarChanged(remote, pending) {
  return Object.entries(pending).some(([key, { value }]) => key.startsWith('week:') && (
    choiceChanges(remote[key]?.days ?? emptyDays(), value.days).length > 0 ||
    choiceChanges(remote[key]?.martina ?? emptyGuestDays(), value.martina ?? emptyGuestDays()).length > 0
  ));
}
export function reconcile(remote, pending) {
  const records = { ...remote };
  const conflicts = [];
  for (const [key, change] of Object.entries(pending)) {
    if (!equal(remote[key], change.base) && !equal(remote[key], change.value)) conflicts.push(key);
    records[key] = change.value;
  }
  return { records, conflicts };
}
export function validateConfig(config) {
  let url;
  try { url = new URL(config.url); } catch { throw new Error('Inserisci l’indirizzo del progetto Supabase.'); }
  if (url.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname) || url.port || url.username || url.password || url.search || url.hash || !['','/'].includes(url.pathname)) throw new Error('Usa un indirizzo HTTPS del tipo https://progetto.supabase.co.');
  if (typeof config.publicKey !== 'string' || config.publicKey.length < 20 || config.publicKey.length > 3000 || !/^(sb_publishable_|eyJ)/.test(config.publicKey) || /\s/.test(config.publicKey)) throw new Error('Inserisci solo la chiave pubblica publishable o anon, mai service_role.');
  if (config.publicKey.startsWith('eyJ')) {
    try { if (JSON.parse(atob(config.publicKey.split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))).role !== 'anon') throw new Error(); }
    catch { throw new Error('Questa non è una chiave pubblica anon valida.'); }
  }
  return { url: url.origin, publicKey: config.publicKey };
}
export async function rpc(config, action, args) {
  const safe = validateConfig(config);
  let response;
  try {
    response = await fetch(`${safe.url}/rest/v1/rpc/ac_${action}`, {
      method: 'POST', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
      headers: { apikey: safe.publicKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(args), signal: AbortSignal.timeout(15000),
    });
  } catch { throw new Error('Connessione assente o servizio non raggiungibile. Le scelte restano su questo telefono.'); }
  if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? 'Accesso rifiutato: controlla il codice e la configurazione.' : 'Il database non risponde correttamente. Controlla la configurazione e lo schema SQL.');
  const data = await response.json();
  if (data?.error === 'access') {
    const error = new Error('Questa bacheca non è autorizzata nel database. Per entrare nella famiglia già configurata usa il codice o il QR del PC.');
    error.code = 'family-access';
    throw error;
  }
  return data;
}
export async function synchronize(identity, config, state, forceSnapshot) {
  const args = { p_room: identity.room, p_token: identity.auth };
  // CAS retries merge independent submissions; concurrent edits of the same submission require a choice.
  for (let attempt = 0; attempt < 4; attempt++) {
    const result = await rpc(config, 'read', args);
    if (!result || !Number.isSafeInteger(result.revision) || result.revision < 0) throw new Error('Risposta del database non valida.');
    const remote = result.envelope ? validateRecords(await unseal(identity, result.envelope)) : {};
    const merged = reconcile(remote, state.pending);
    if (merged.conflicts.length && !equal(remote, forceSnapshot)) return { conflict: true, remote, conflicts: merged.conflicts };
    if (!Object.keys(state.pending).length) return { ...state, records: remote, baseline: remote, pending: {} };
    const envelope = await seal(identity, validateRecords(merged.records));
    // The server sees only whether a confirmed choice changed; people and choices remain encrypted.
    envelope.notify = calendarChanged(remote, state.pending);
    const written = await rpc(config, 'write', { ...args, p_revision: result.revision, p_envelope: envelope });
    if (written?.ok) return { ...state, records: merged.records, baseline: merged.records, pending: {} };
    if (!written?.conflict) throw new Error('Il database non ha confermato il salvataggio.');
    // A force applies to the explicitly reviewed snapshot only, never to a later racing edit.
    forceSnapshot = undefined;
  }
  throw new Error('La bacheca sta cambiando su un altro telefono. Riprova tra poco.');
}
