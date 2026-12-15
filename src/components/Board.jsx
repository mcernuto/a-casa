import { addDays, dayLabel, LABELS, SLOTS, summary } from '../calendar.js';
import { WeekNav } from './WeekNav.jsx';
export function Board({ records, profiles, week, day, onDay, onMove }) {
  const { rows, counts } = summary(records, profiles, week, day);
  return <>
    <h1>Chi c’è a tavola?</h1>
    <WeekNav week={week} onMove={onMove}/>
    <div className="day-tabs" role="group" aria-label="Giorno della settimana">
      {Array.from({ length: 7 }, (_, i) => { const date = addDays(week, i); return <button key={i} aria-pressed={i === day} onClick={() => onDay(i)}><span>{date.toLocaleDateString('it-IT', { weekday: 'short' }).replace('.', '')}</span><strong>{date.getDate()}</strong></button>; })}
    </div>
    <h2 className="selected-day">{dayLabel(addDays(week, day))}</h2>
    <div className="meal-summary">{['Pranzo','Cena'].map((slot, i) => <div key={slot}><strong>{slot}</strong><span>{counts[i]} {counts[i] === 1 ? 'persona' : 'persone'}</span></div>)}</div>
    <table className="presence-table"><caption className="sr-only">Presenze per {dayLabel(addDays(week, day))}</caption><thead><tr><th scope="col"><span className="sr-only">Persona</span></th>{SLOTS.map(s => <th scope="col" key={s}>{s}</th>)}</tr></thead><tbody>
      {rows.map(row => <tr key={row.id}><th scope="row">{row.name}</th>{row.states.map((state, index) => <td key={index} aria-label={`${LABELS[state]}${row.guests?.[index] === 'home' ? '; Martina è a casa' : ''}`}><span className="presence-state" data-state={state} title={LABELS[state]}>{state === 'maybe' ? '?' : LABELS[state]}</span>{row.guests?.[index] === 'home' && <small className="guest-note">Martina c’è</small>}</td>)}</tr>)}
    </tbody></table>
    <div className="uncertainties">{rows.flatMap(row => row.states.slice(0, 2).flatMap((state, slot) => state === 'maybe' ? [<p key={`${row.id}-${slot}`}>{row.name} deve confermare {slot === 0 ? 'il pranzo' : 'la cena'}</p>] : []))}</div>
  </>;
}
