import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Modal } from './Modal.jsx';
import { encode } from '../crypto.js';
import schema from '../../supabase/schema.sql?raw';
import { getSaved } from '../storage.js';

export function FamilyDialog({ store, onClose, onRecover, onRestorePrevious, perform, installPrompt }) {
  const [names, setNames] = useState(store.state.records.profiles.map(p => p.name));
  const [url, setUrl] = useState(store.meta.config?.url ?? '');
  const [publicKey, setPublicKey] = useState(store.meta.config?.publicKey ?? '');
  const [showRecovery, setShowRecovery] = useState(false);
  const [qr, setQr] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);
  useEffect(() => { getSaved('previous').then(saved => setHasPrevious(!!saved)).catch(() => {}); }, []);
  const inviteUrl = (base) => `${base}#invito=${encode(new TextEncoder().encode(JSON.stringify({ code: store.identity.recovery, config: store.meta.config })))}`;
  const inviteBase = ['localhost','127.0.0.1'].includes(location.hostname) ? 'https://mcernuto.github.io/a-casa/' : `${location.origin}${location.pathname}`;
  async function saveNames(event) {
    event.preventDefault();
    await perform(store.rename(store.state.records.profiles.map((p, i) => ({ ...p, name: names[i].trim() }))), 'Nomi aggiornati.');
    await perform(store.sync());
  }
  async function configure(event) {
    event.preventDefault(); setBusy(true); setMessage('');
    try { await store.configure({ url, publicKey }); await store.sync(); setMessage(store.conflicts ? 'Ci sono scelte da confrontare. Chiudi questa finestra per continuare.' : 'Collegamento configurato.'); }
    catch (e) { setMessage(e.message); } finally { setBusy(false); }
  }
  async function invite() {
    setShowRecovery(true);
    if (store.meta.config && inviteBase.startsWith('https:')) {
      try { setQr(await QRCode.toDataURL(inviteUrl(inviteBase), { width: 280, margin: 2, errorCorrectionLevel: 'M' })); }
      catch { setMessage('Non è stato possibile creare il QR. Puoi usare il codice di recupero.'); }
    }
  }
  async function backup() {
    try {
      const content = await store.exportBackup();
      const href = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
      const anchor = document.createElement('a'); anchor.href = href; anchor.download = `a-casa-backup-${new Date().toISOString().slice(0,10)}.json`; anchor.click();
      setTimeout(() => URL.revokeObjectURL(href), 10000);
    } catch (e) { setMessage(e.message); }
  }
  async function activation() {
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(store.identity.auth)));
    const hex = Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('');
    const sql = `${schema}\n-- Authorize this family without uploading its encryption key.\ninsert into ac_private.rooms (id, token_hash) values ('${store.identity.room}', decode('${hex}', 'hex')) on conflict (id) do nothing;\n`;
    const href = URL.createObjectURL(new Blob([sql], { type: 'text/plain' }));
    const anchor = document.createElement('a'); anchor.href = href; anchor.download = 'a-casa-attivazione.sql'; anchor.click();
    setTimeout(() => URL.revokeObjectURL(href), 10000);
  }
  return <Modal title="La famiglia" onClose={onClose}>
    <form onSubmit={saveNames}><h3>I vostri nomi</h3>{names.map((name, i) => <label key={i}>Persona {i + 1}<input required maxLength={32} value={name} onChange={e => setNames(names.map((n,j) => i === j ? e.target.value : n))}/></label>)}<button className="secondary">Salva nomi</button></form>
    <section className="settings-section"><h3>Questo telefono</h3><label>Chi compila da qui?<select value={store.meta.member} onChange={e => perform(store.select(e.target.value))}>{store.state.records.profiles.map(p => <option value={p.id} key={p.id}>{p.name}</option>)}</select></label><p className="muted">I telefoni autorizzati condividono l’accesso alla bacheca. Il nome selezionato serve a compilare più velocemente.</p></section>
    {!store.demo && <>
      <section className="settings-section"><h3>Accesso alla famiglia</h3><button className="secondary" onClick={onRecover}>Entra nella bacheca di famiglia</button><p className="muted">Se hai creato per errore una nuova bacheca su questo telefono, usa il codice o il QR della bacheca originale.</p></section>
      <section className="settings-section"><h3>Telefoni e recupero</h3><button className="secondary" onClick={invite}>Mostra codice e invito</button>
        {['localhost','127.0.0.1'].includes(location.hostname) && store.meta.config && <><a className="secondary" href={inviteUrl('https://mcernuto.github.io/a-casa/')} target="_blank" rel="noopener noreferrer">Apri la bacheca sul sito</a><p className="muted">Apre la stessa famiglia sul sito pubblico, mantenendo il codice nel tuo browser. Poi scegli il tuo profilo.</p></>}
        {showRecovery && <><p>Condividilo solo con la famiglia: dà accesso alla lettura e alla modifica.</p><code className="recovery">{store.identity.recovery}</code>{qr ? <><img className="invite-qr" src={qr} alt="Invito alla bacheca: da scansionare solo con il telefono di un familiare"/><button className="secondary" onClick={async () => { try { await navigator.clipboard.writeText(inviteUrl(inviteBase)); setMessage('Link copiato. Condividilo solo con la famiglia.'); } catch { setMessage('Usa il QR per aprire l’invito sul telefono.'); } }}>Copia link d’invito</button></> : <p className="muted">Il QR sarà disponibile dopo il collegamento online e la pubblicazione dell’app in HTTPS.</p>}<button className="text-button" onClick={() => { setShowRecovery(false); setQr(''); }}>Nascondi codice</button></>}
        <button className="secondary" onClick={backup}>Scarica backup cifrato</button><p className="muted">Il codice recupera l’accesso. Il backup conserva anche le scelte: custodisci entrambi.</p>
      </section>
      <details className="settings-section"><summary>Collegamento online</summary><p>Si configura una volta per famiglia. I nomi e le scelte vengono cifrati sul telefono prima dell’invio.</p><p className="muted">Crea un progetto Supabase, esegui il file di attivazione nel suo SQL Editor, poi inserisci qui l’indirizzo e la chiave pubblica. Il file non contiene il codice di recupero.</p><button className="secondary" onClick={activation}>Scarica SQL di attivazione</button><form onSubmit={configure}><label>Indirizzo del progetto Supabase<input required type="url" value={url} onChange={e => setUrl(e.target.value)}/></label><label>Chiave pubblica publishable / anon<input required spellCheck="false" autoCapitalize="off" value={publicKey} onChange={e => setPublicKey(e.target.value)}/></label><button className="primary" disabled={busy}>{busy ? 'Collegamento…' : 'Collega e sincronizza'}</button></form></details>
      {hasPrevious && <details className="settings-section"><summary>Bacheche su questo dispositivo</summary><p>Quando passi a un’altra famiglia conserviamo la bacheca che lasci, comprese le scelte non sincronizzate.</p><button className="secondary" onClick={async () => { try { await onRestorePrevious(); } catch(e) { setMessage(e.message); } }}>Ripristina la bacheca precedente</button></details>}
    </>}
    <section className="settings-section"><h3>Installa sul telefono</h3>{installPrompt ? <button className="secondary" onClick={async () => { await installPrompt.prompt(); }}>Installa A casa</button> : <p>Su iPhone: apri in Safari, poi Condividi → Aggiungi alla schermata Home → Apri come app web. Su Android: dal menu del browser scegli Installa app o Aggiungi alla schermata Home.</p>}</section>
    {message && <p className="notice" role="status">{message}</p>}
  </Modal>;
}
