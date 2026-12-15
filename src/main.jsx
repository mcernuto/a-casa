import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import { decode } from './crypto.js';

// Invite secrets stay in the fragment (not sent to the server), then leave browser history immediately.
let invitation;
if (location.hash.startsWith('#invito=')) {
  const encoded = location.hash.slice(8);
  history.replaceState(null, '', location.pathname + location.search);
  try {
    if (encoded.length < 6000) {
      const parsed = JSON.parse(new TextDecoder().decode(decode(encoded)));
      if (typeof parsed.code === 'string') invitation = parsed;
    }
  } catch { /* Invalid invites fall back to manual entry. */ }
}

class ErrorBoundary extends React.Component {
  state = { error: false };
  static getDerivedStateFromError() { return { error: true }; }
  render() { return this.state.error ? <main className="welcome"><h1>Non riesco ad aprire la bacheca.</h1><p>Ricarica la pagina. I dati salvati non sono stati cancellati.</p><button className="primary" onClick={() => location.reload()}>Riprova</button></main> : this.props.children; }
}
createRoot(document.getElementById('root')).render(<ErrorBoundary><App invitation={invitation}/></ErrorBoundary>);
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => { /* Online use remains available if this browser disables service workers. */ }));
}
