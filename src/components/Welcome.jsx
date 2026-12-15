import { useState } from 'react';
import { DEFAULT_NAMES } from '../calendar.js';
import { createStore, joinStore } from '../store.js';
import { Icon } from './Icons.jsx';
export function Welcome({ onStore, onDemo, invitation, defaultConfig, initialMode, onCancel }) {
  const [mode, setMode] = useState(initialMode ?? (invitation ? 'join' : 'start'));
  const [names, setNames] = useState(DEFAULT_NAMES);
  const [code, setCode] = useState(invitation?.code ?? '');
  const [url, setUrl] = useState(invitation?.config?.url ?? defaultConfig?.url ?? '');
  const [publicKey, setPublicKey] = useState(invitation?.config?.publicKey ?? defaultConfig?.publicKey ?? '');
  const [backup, setBackup] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [savedCode, setSavedCode] = useState(false);
  const [created, setCreated] = useState(null);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      if (mode === 'create') setCreated(await createStore(names));
      else {
        if (!url && !publicKey && !backup) throw new Error('Il sito non è ancora configurato per l’accesso tramite codice. Usa un backup o apri le impostazioni avanzate.');
        onStore(await joinStore(code, url || publicKey ? { url, publicKey } : null, backup));
      }
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  return <main className="welcome"><div className="brand"><Icon name="home"/><span>A casa</span></div>
    {created ? <><h1>La vostra bacheca è pronta.</h1><p>Conserva questo codice in un posto sicuro. Serve per aggiungere i telefoni della famiglia e recuperare l’accesso.</p><code className="recovery">{created.identity.recovery}</code><p className="muted">Chi ha questo codice può leggere e modificare la bacheca. Non inviarlo in questa chat.</p><label className="checkbox"><input type="checkbox" checked={savedCode} onChange={e => setSavedCode(e.target.checked)}/> Ho conservato il codice di recupero</label><button className="primary" disabled={!savedCode} onClick={() => onStore(created)}>Apri la bacheca</button><p className="muted">Per ora è su questo dispositivo. Il collegamento agli altri telefoni si configura da Famiglia.</p></> : <>
      <h1>{mode === 'start' ? 'Ci vediamo a tavola.' : mode === 'create' ? 'La vostra famiglia' : 'Ritrova la bacheca'}</h1>
      {mode === 'start' ? <><p>Una settimana, quattro persone. Pranzo, cena e notti fuori: tutto in un posto.</p><button className="primary" onClick={() => setMode('join')}>Ho un codice di recupero</button><details className="recovery-options"><summary>Prima configurazione</summary><p>Crea una bacheca solo la prima volta. Per aggiungere un telefono usa il codice o il QR della famiglia.</p><button className="secondary" onClick={() => setMode('create')}>Crea la bacheca di famiglia</button></details><button className="text-button" onClick={onDemo}>Prova con dati di esempio</button></> : <form onSubmit={submit}>
        {mode === 'create' ? <><p>Inserisci i quattro nomi. Potrai cambiarli quando vuoi.</p>{names.map((name, i) => <label key={i}>Persona {i + 1}<input required maxLength={32} value={name} onChange={e => setNames(names.map((n, j) => i === j ? e.target.value : n))}/></label>)}</> : <>
          <label htmlFor="recovery-code">Codice di recupero</label><textarea id="recovery-code" required autoComplete="off" autoCapitalize="off" spellCheck="false" value={code} onChange={e => setCode(e.target.value)}/>
          <p>Inserisci il codice della famiglia. Poi potrai scegliere il tuo profilo.</p>
          {onCancel && <p className="muted">La bacheca attuale resterà salvata su questo dispositivo. Il cambio avviene solo dopo aver verificato il codice.</p>}
          <details className="recovery-options"><summary>Backup e impostazioni avanzate</summary>
            <label>Indirizzo del progetto Supabase<input type="url" value={url} onChange={e => setUrl(e.target.value)}/></label>
            <label>Chiave pubblica publishable / anon<input autoCapitalize="off" spellCheck="false" value={publicKey} onChange={e => setPublicKey(e.target.value)}/></label>
            <label>Backup cifrato (facoltativo)<input type="file" accept=".json,application/json" onChange={async e => { try { const file = e.target.files[0]; if (file?.size > 2000000) throw new Error('Il file è troppo grande.'); setBackup(file ? await file.text() : ''); } catch (error) { setError(error.message); } }}/></label>
          </details>
        </>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? 'Un momento…' : mode === 'create' ? 'Crea bacheca' : 'Apri la bacheca'}</button><button type="button" className="text-button" disabled={busy} onClick={onCancel ?? (() => setMode('start'))}>{onCancel ? 'Torna alla bacheca attuale' : 'Indietro'}</button>
      </form>}
    </>}
  </main>;
}
