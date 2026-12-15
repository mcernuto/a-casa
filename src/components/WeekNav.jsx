import { weekLabel } from '../calendar.js';
import { Icon } from './Icons.jsx';
export function WeekNav({ week, onMove }) {
  return <div className="week-nav"><button className="icon-button" aria-label="Settimana precedente" onClick={() => onMove(-1)}><Icon name="left"/></button><span aria-live="polite">{weekLabel(week)}</span><button className="icon-button" aria-label="Settimana successiva" onClick={() => onMove(1)}><Icon name="right"/></button></div>;
}
