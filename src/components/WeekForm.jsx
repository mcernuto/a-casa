import { useEffect, useState } from 'react';
import { addDays, dayLabel, dateKey, monday, emptyDays, emptyGuestDays, SLOTS, LABELS, STATES, submissionKey } from '../calendar.js';
import { Icon } from './Icons.jsx';
import { WeekNav } from './WeekNav.jsx';
export function WeekForm({ store, week, member, onMove, perform, today = new Date() }) {
  const todayKey = dateKey(today);
  const [expanded, setExpanded] = useState(() => dateKey(week) === dateKey(monday(today)) ? [(today.getDay() + 6) % 7] : []);
  useEffect(() => { setExpanded(dateKey(week) === dateKey(monday(today)) ? [(today.getDay() + 6) % 7] : []); }, [todayKey, dateKey(week)]);
  const key = submissionKey(member, week);
  const submission = store.state.records[key];
  const draft = store.state.drafts[key];
  const days = draft ?? submission?.days ?? emptyDays();
  const guests = store.state.guestDrafts?.[key] ?? submission?.martina ?? emptyGuestDays();
  const hasDraft = !!draft || !!store.state.guestDrafts?.[key];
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
  async function changeGuest(day, slot, checked) {
    setBusy(true);
    try {
      await perform(store.change(next => {
        const value = structuredClone(next.guestDrafts?.[key] ?? next.records[key]?.martina ?? emptyGuestDays());
        value[day][slot] = checked ? 'home' : 'away';
        next.guestDrafts ??= {}; next.guestDrafts[key] = value;
      }));
    } finally { setBusy(false); }
  }
  return <>
    <h1>La mia settimana</h1><WeekNav week={week} onMove={onMove}/>
    <div className="form-intro"><p>Indica quando ci sei. Puoi cambiare idea.</p><span>? = Da confermare</span></div>
    <div className="week-days">{days.map((choices, day) => {
      const open = expanded.includes(day); const label = dayLabel(addDays(week, day));
      return <section className={`edit-day ${open ? 'expanded' : ''}`} key={day}>
        <h2><button aria-expanded={open} aria-controls={`day-${day}`} onClick={() => setExpanded(open ? expanded.filter(d => d !== day) : [...expanded, day])}>{label}<Icon name={open ? 'down' : 'right'}/></button></h2>
        {open && <div id={`day-${day}`}>{SLOTS.map((slot, index) => <div className="choice-row" key={slot}><span>{slot}</span><div className="segmented" role="group" aria-label={`${label}, ${slot.toLowerCase()}`}>{STATES.map(state => <button key={state} data-state={state} aria-label={LABELS[state]} aria-pressed={choices[index] === state} disabled={busy} onClick={() => change(day, index, state)}>{state === 'maybe' ? '?' : LABELS[state]}</button>)}</div>{member === 'p2' && <label className="guest-choice"><input type="checkbox" aria-label={`${label}, ${slot.toLowerCase()}: anche Martina`} checked={guests[day][index] === 'home'} disabled={busy} onChange={event => changeGuest(day, index, event.target.checked)}/>Anche Martina</label>}</div>)}</div>}
      </section>;
    })}</div>
    <div className="confirm-area"><button className="primary" disabled={busy} onClick={confirm}>{busy ? 'Salvataggio…' : 'Conferma settimana'}</button>
      {hasDraft && <p className="muted centered" role="status">Bozza salvata sul telefono, ancora da confermare.</p>}
      {!store.demo && !hasDraft && submission && <p className="muted centered">Confermata il {new Date(submission.confirmedAt).toLocaleDateString('it-IT')} alle {new Date(submission.confirmedAt).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}</p>}
    </div>
  </>;
}
