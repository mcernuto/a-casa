import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import { readInvitation } from './invite.js';
const invitation = readInvitation();

class ErrorBoundary extends React.Component {
  state = { error: false };
  static getDerivedStateFromError() { return { error: true }; }
  render() { return this.state.error ? <main className="welcome"><h1>Non riesco ad aprire la bacheca.</h1><p>Ricarica la pagina. I dati salvati non sono stati cancellati.</p><button className="primary" onClick={() => location.reload()}>Riprova</button></main> : this.props.children; }
}
createRoot(document.getElementById('root')).render(<ErrorBoundary><App invitation={invitation}/></ErrorBoundary>);
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => { /* Online use remains available if this browser disables service workers. */ }));
}
