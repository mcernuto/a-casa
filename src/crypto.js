const encoder = new TextEncoder();
const decoder = new TextDecoder();
export function encode(bytes) {
  const data = new Uint8Array(bytes);
  let binary = '';
  for (let offset = 0; offset < data.length; offset += 32768) binary += String.fromCharCode(...data.subarray(offset, offset + 32768));
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}
export function decode(text) {
  if (typeof text !== 'string' || !/^[A-Za-z0-9_-]+$/.test(text)) throw new Error('Codice non valido.');
  return Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
}
export function newRecovery() {
  return `AC1.${crypto.randomUUID()}.${encode(crypto.getRandomValues(new Uint8Array(32)))}`;
}
export async function identityFromRecovery(input) {
  const code = input.trim();
  const parts = code.split('.');
  if (parts.length !== 3 || parts[0] !== 'AC1' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(parts[1]) || parts[2].length !== 43) throw new Error('Il codice di recupero non è valido.');
  const seed = decode(parts[2]);
  if (seed.length !== 32) throw new Error('Il codice di recupero non è valido.');
  const root = await crypto.subtle.importKey('raw', seed, 'HKDF', false, ['deriveKey','deriveBits']);
  const params = (purpose) => ({ name: 'HKDF', hash: 'SHA-256', salt: encoder.encode(parts[1]), info: encoder.encode(`a-casa-v1:${purpose}`) });
  const key = await crypto.subtle.deriveKey(params('content'), root, { name: 'AES-GCM', length: 256 }, false, ['encrypt','decrypt']);
  const auth = encode(await crypto.subtle.deriveBits(params('access'), root, 256));
  return { room: parts[1], recovery: code, key, auth };
}
export async function seal(identity, data) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = encoder.encode(JSON.stringify(data));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(`a-casa:v1:${identity.room}`) }, identity.key, plaintext);
  return { v: 1, iv: encode(iv), ciphertext: encode(ciphertext) };
}
export async function unseal(identity, envelope) {
  if (!envelope || envelope.v !== 1 || typeof envelope.ciphertext !== 'string' || envelope.ciphertext.length > 1500000 || decode(envelope.iv).length !== 12) throw new Error('Dati cifrati non validi.');
  try {
    const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decode(envelope.iv), additionalData: encoder.encode(`a-casa:v1:${identity.room}`) }, identity.key, decode(envelope.ciphertext));
    return JSON.parse(decoder.decode(data));
  } catch { throw new Error('Impossibile leggere i dati: codice errato o contenuto danneggiato.'); }
}
