import { decode } from './crypto.js';

export function readInvitation() {
  if (!location.hash.startsWith('#invito=')) return null;
  const encoded = location.hash.slice(8);
  // Keep the secret out of requests and remove it from this history entry immediately.
  history.replaceState(null, '', location.pathname + location.search);
  try {
    if (encoded.length < 6000) {
      const invitation = JSON.parse(new TextDecoder().decode(decode(encoded)));
      if (typeof invitation.code === 'string') return invitation;
    }
  } catch { /* Invalid invites leave the current board intact. */ }
  return null;
}
