import { useState } from 'react';
import { pushSupport, enablePush, disablePush } from '../push.js';

export function PushSettings({ store }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function toggle() {
    setBusy(true); setMessage('');
    try { if (store.meta.pushEnabled) { await disablePush(store); setMessage('Notifiche disattivate su questo telefono.'); } else { await enablePush(store); setMessage('Notifiche attivate su questo telefono.'); } }
    catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }
  return <section className="push-settings"><h3>Sul telefono</h3><p>Ricevi solo “Il calendario è stato modificato”. I dettagli restano nell’app.</p>{store.demo ? <p className="muted">Le notifiche sul telefono sono disponibili nella bacheca di famiglia.</p> : pushSupport() ? <button className="secondary" disabled={busy || !store.meta.config} onClick={toggle}>{busy ? 'Configurazione…' : store.meta.pushEnabled ? 'Disattiva su questo telefono' : 'Attiva su questo telefono'}</button> : <p className="muted">Su iPhone apri l’app dalla schermata Home, dopo averla aggiunta da Safari. Questo browser non supporta le notifiche in background.</p>}{message && <p className="notice" role="status">{message}</p>}</section>;
}
