import { useState } from 'react';
import { addDays, dayLabel, emptyDays, SLOTS, LABELS, STATES, submissionKey } from '../calendar.js';
import { Icon } from './Icons.jsx';
import { WeekNav } from './WeekNav.jsx';
export function WeekForm({ store, week, member, onMove, perform }) {
  const [expanded, setExpanded] = useState([0, 1]);
  const key = submissionKey(member, week);
  const submission = store.state.records[key];
  const draft = store.state.drafts[key];
  const days = draft ?? submission?.days ?? emptyDays();
  const [busy, setBusy] = useState(false);
  async function change(day, slot, state) {
    setBusy(true);
    try {
      await perform(store.change(next => {
        const value = structuredClone(next.drafts[key] ?? next.records[key]?.days ?? emptyDays());
        value[day][slot] = state; next.drafts[key] = value;
      }));
    } finally { setBusy(false); }
  }
  async function confirm() {
    setBusy(true);
    try {
      if (!draft && !submission) await perform(store.setDraft(key, days));
      await perform(store.confirm(key), 'Settimana confermata.');
      await perform(store.sync());
    } finally { setBusy(false); }
  }
  return <>
    <h1>La mia settimana</h1><WeekNav week={week} onMove={onMove}/>
    <div className="form-intro"><p>Indica quando ci sei. Puoi cambiare idea.</p><span>? = Da confermare</span></div>
    <div className="week-days">{days.map((choices, day) => {
      const open = expanded.includes(day); const label = dayLabel(addDays(week, day));
      return <section className={`edit-day ${open ? 'expanded' : ''}`} key={day}>
        <h2><button aria-expanded={open} aria-controls={`day-${day}`} onClick={() => setExpanded(open ? expanded.filter(d => d !== day) : [...expanded, day])}>{label}<Icon name={open ? 'down' : 'right'}/></button></h2>
        {open && <div id={`day-${day}`}>{SLOTS.map((slot, index) => <div className="choice-row" key={slot}><span>{slot}</span><div className="segmented" role="group" aria-label={`${label}, ${slot.toLowerCase()}`}>{STATES.map(state => <button key={state} data-state={state} aria-label={LABELS[state]} aria-pressed={choices[index] === state} disabled={busy} onClick={() => change(day, index, state)}>{state === 'maybe' ? '?' : LABELS[state]}</button>)}</div></div>)}</div>}
      </section>;
    })}</div>
    <div className="confirm-area"><button className="primary" disabled={busy} onClick={confirm}>{busy ? 'Salvataggio…' : 'Conferma settimana'}</button>
      {draft && <p className="muted centered" role="status">Bozza salvata sul telefono, ancora da confermare.</p>}
      {!store.demo && !draft && submission && <p className="muted centered">Confermata il {new Date(submission.confirmedAt).toLocaleDateString('it-IT')} alle {new Date(submission.confirmedAt).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}</p>}
    </div>
  </>;
}
