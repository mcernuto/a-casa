import { useEffect, useState, useSyncExternalStore } from 'react';
import { addDays, monday, dayLabel, parseDate, LABELS } from './calendar.js';
import { openStore, restorePreviousStore } from './store.js';
import { Board } from './components/Board.jsx';
import { WeekForm } from './components/WeekForm.jsx';
import { Icon } from './components/Icons.jsx';
import { Welcome } from './components/Welcome.jsx';
import { FamilyDialog } from './components/FamilyDialog.jsx';
import { Modal } from './components/Modal.jsx';
import { loadDefaultConfig } from './config.js';
import { readInvitation } from './invite.js';

export default function App({ invitation }) {
  const [store, setStore] = useState(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [defaultConfig, setDefaultConfig] = useState(null);
  const [recovering, setRecovering] = useState(false);
  const [activeInvitation, setActiveInvitation] = useState(invitation);
  useEffect(() => {
    Promise.all([openStore(new URLSearchParams(location.search).get('demo') === '1'), loadDefaultConfig()]).then(async ([saved, config]) => {
      setDefaultConfig(config);
      if (saved && !saved.demo && !saved.meta.config && config) await saved.configure(config);
      if (saved && invitation && invitation.code !== saved.identity.recovery) setRecovering(true);
      setStore(saved);
    }).catch(e => setError(e.message)).finally(() => setReady(true));
  }, []);
  useEffect(() => {
    const acceptInvitation = () => {
      const next = readInvitation();
      if (next) { setActiveInvitation(next); setRecovering(true); }
    };
    window.addEventListener('hashchange', acceptInvitation);
    return () => window.removeEventListener('hashchange', acceptInvitation);
  }, []);
  if (!ready) return <p className="loading" role="status">Apro la bacheca…</p>;
  if (error && !store) return <main className="welcome"><h1>Il salvataggio non si apre.</h1><p className="error" role="alert">{error}</p><p>I dati esistenti non sono stati cancellati. Non eliminare i dati del browser.</p><button className="primary" onClick={() => location.reload()}>Riprova</button></main>;
  if (!store || recovering) return <>{error && <p className="error page-error" role="alert">{error} Il salvataggio esistente non è stato cancellato.</p>}<Welcome key={activeInvitation?.code ?? 'manual'} invitation={activeInvitation} initialMode={recovering ? 'join' : undefined} onCancel={store ? () => { setRecovering(false); setActiveInvitation(null); } : undefined} defaultConfig={defaultConfig} onStore={next => { setStore(next); setRecovering(false); setActiveInvitation(null); }} onDemo={async () => { history.replaceState(null, '', '?demo=1'); setStore(await openStore(true)); }}/></>;
  return <FamilyApp key={store.identity.room} store={store} onRecover={() => { setActiveInvitation(null); setRecovering(true); }} onRestorePrevious={async () => { await store.queue; const previous = await restorePreviousStore(); setStore(previous); }} onExitDemo={async () => { history.replaceState(null, '', location.pathname); try { setStore(await openStore()); } catch(e) { setError(e.message); setStore(null); } }}/>
}

function FamilyApp({ store, onExitDemo, onRecover, onRestorePrevious }) {
  useSyncExternalStore(store.subscribe, store.snapshot);
  const [view, setView] = useState('board');
  const [week, setWeek] = useState(monday());
  const [day, setDay] = useState(store.demo ? 1 : (new Date().getDay() + 6) % 7);
  const [familyOpen, setFamilyOpen] = useState(false);
  const [memberOpen, setMemberOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [online, setOnline] = useState(navigator.onLine);
  const [installPrompt, setInstallPrompt] = useState(null);
  const profiles = store.state.records.profiles ?? [];
  const member = store.meta.member;
  async function perform(promise, message) {
    try { await promise; if (message) setToast(message); } catch { /* Store exposes persistence errors in the alert below. */ }
  }
  useEffect(() => {
    const sync = () => { if (!document.hidden) perform(store.sync()); };
    const network = () => { setOnline(navigator.onLine); if (navigator.onLine) sync(); };
    const install = event => { event.preventDefault(); setInstallPrompt(event); };
    sync(); const interval = setInterval(sync, 30000);
    window.addEventListener('online', network); window.addEventListener('offline', network);
    document.addEventListener('visibilitychange', sync); window.addEventListener('beforeinstallprompt', install);
    return () => { clearInterval(interval); window.removeEventListener('online', network); window.removeEventListener('offline', network); document.removeEventListener('visibilitychange', sync); window.removeEventListener('beforeinstallprompt', install); };
  }, [store]);
  useEffect(() => { if (toast) { const timer = setTimeout(() => setToast(''), 4000); return () => clearTimeout(timer); } }, [toast]);
  const moveWeek = delta => { setWeek(value => addDays(value, delta * 7)); setToast(''); };
  if (!profiles.some(profile => profile.id === member)) return <main className="welcome">
    <div className="brand"><Icon name="home"/><span>A casa</span></div>
    <h1>Chi sei?</h1><p>Scegli il tuo profilo. Questo dispositivo ricorderà la scelta.</p>
    <div className="member-list">{profiles.map(profile => <button className="secondary" key={profile.id} onClick={() => perform(store.select(profile.id))}>{profile.name}</button>)}</div>
    {store.error && <p className="error" role="alert">{store.error}</p>}
  </main>;
  return <div className="app-shell">
    {store.demo && <div className="demo-bar">Dati di esempio <button onClick={onExitDemo}>Crea la tua bacheca</button></div>}
    <header className="app-header"><div className="brand"><Icon name="home"/><span>A casa</span></div>{view === 'board' ? <button className="header-action" onClick={() => setFamilyOpen(true)}>Famiglia</button> : <button className="header-action" onClick={() => setMemberOpen(true)}>{profiles.find(p => p.id === member)?.name}<Icon name="down"/></button>}</header>
    {view === 'board' && <button className="active-profile" aria-label={`Profilo attivo: ${profiles.find(p => p.id === member)?.name}. Cambia profilo`} onClick={() => setMemberOpen(true)}><span>Profilo attivo: <strong>{profiles.find(p => p.id === member)?.name}</strong></span><span className="profile-change">Cambia<Icon name="down"/></span></button>}
    <main className={`main-content ${view === 'week' ? 'week-view' : ''}`} id="contenuto">
      {view === 'board' ? <Board records={store.state.records} profiles={profiles} week={week} day={day} onDay={setDay} onMove={moveWeek}/> : <WeekForm key={`${member}-${week.toISOString()}`} store={store} week={week} member={member} onMove={moveWeek} perform={perform}/>}
      {!store.demo && <div className="sync-status" role="status">{!online ? 'Sei offline. Le modifiche restano su questo telefono.' : store.meta.config ? store.status || 'Da sincronizzare' : 'Solo su questo dispositivo · collega la famiglia dalle impostazioni'}{store.meta.config && <button className="text-button" onClick={() => perform(store.sync())}>Aggiorna</button>}</div>}
      {store.error && <div className="error" role="alert"><p>{store.error}</p>{store.errorCode === 'family-access' && <button className="secondary" onClick={onRecover}>Entra nella bacheca di famiglia</button>}</div>}
    </main>
    <nav className="bottom-nav" aria-label="Navigazione principale"><button aria-current={view === 'board' ? 'page' : undefined} onClick={() => setView('board')}><Icon name="home"/><span>Bacheca</span></button><button aria-current={view === 'week' ? 'page' : undefined} onClick={() => setView('week')}><Icon name="calendar"/><span>La mia settimana</span></button></nav>
    {toast && <div className="toast" role="status">{toast}</div>}
    {familyOpen && <FamilyDialog store={store} onClose={() => setFamilyOpen(false)} onRecover={onRecover} onRestorePrevious={onRestorePrevious} perform={perform} installPrompt={installPrompt}/>}
    {memberOpen && <Modal title="Chi compila?" onClose={() => setMemberOpen(false)}><div className="member-list">{profiles.map(p => <button className="secondary" aria-pressed={p.id === member} key={p.id} onClick={async () => { await perform(store.select(p.id)); setMemberOpen(false); }}>{p.name}</button>)}</div></Modal>}
    {store.conflicts && !familyOpen && <Modal title="Ci sono due versioni"><p>Queste scelte sono state modificate anche su un altro telefono. Nessuna versione è stata sovrascritta.</p><div className="conflict-comparison">{store.conflicts.conflicts.map(key => <div key={key}><h3>{key === 'profiles' ? 'Nomi della famiglia' : `${profiles.find(p => key.endsWith(p.id))?.name ?? 'Persona'} · ${key.split(':')[1]}`}</h3><p><strong>Su questo telefono</strong></p><ConflictValue recordKey={key} value={store.state.pending[key]?.value}/><p><strong>Online</strong></p><ConflictValue recordKey={key} value={store.conflicts.remote[key]}/></div>)}</div><button className="primary" onClick={() => perform(store.sync(store.conflicts.remote))}>Invia la versione di questo telefono</button><button className="secondary" onClick={async () => { await perform(store.useOnline()); await perform(store.sync()); }}>Conserva la versione online</button></Modal>}
  </div>;
}

function ConflictValue({ recordKey, value }) {
  if (!value) return <p>Ancora da compilare.</p>;
  if (recordKey === 'profiles') return <p>{value.map(p => p.name).join(', ')}</p>;
  const date = parseDate(recordKey.split(':')[1]);
  return <dl className="conflict-days">{value.days.map((choices, day) => <div key={day}><dt>{dayLabel(addDays(date, day))}</dt><dd>Pranzo: {LABELS[choices[0]]} · Cena: {LABELS[choices[1]]} · Notte: {LABELS[choices[2]]}</dd></div>)}</dl>;
}
