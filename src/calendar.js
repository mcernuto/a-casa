export const SLOTS = ['Pranzo', 'Cena', 'Notte'];
export const STATES = ['home', 'away', 'maybe'];
export const LABELS = { home: 'A casa', away: 'Fuori', maybe: 'Da confermare' };
export const DEFAULT_NAMES = ['Barbara', 'Davide', 'Matteo', 'Stefano'];
export function migrateNames(profiles) {
  const replacements = { p0: ['Mamma', 'Barbara'], p1: ['Papà', 'Davide'], p3: ['Giulia', 'Stefano'] };
  return profiles.map(profile => profile.name === replacements[profile.id]?.[0] ? { ...profile, name: replacements[profile.id][1] } : profile);
}
export function todayDoubts(records, profiles, today = new Date()) {
  return summary(records, profiles, monday(today), (today.getDay() + 6) % 7).rows
    .filter(row => row.states.includes('maybe'));
}
export function choiceChanges(before, after) {
  return after.flatMap((choices, day) => choices.flatMap((to, slot) => {
    const from = (before ?? emptyDays())[day][slot];
    return from === to ? [] : [{ day, slot, from, to }];
  }));
}
export function activity(records) {
  return Object.entries(records).filter(([key]) => key.startsWith('week:'))
    .flatMap(([key, record]) => [...(record.changes ?? [])].reverse().map(change => ({ ...change, week: key.split(':')[1], member: key.split(':')[2] })))
    .sort((a, b) => b.order.localeCompare(a.order));
}
export function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function parseDate(value) {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}
export function addDays(date, count) {
  const next = new Date(date); next.setDate(next.getDate() + count); return next;
}
export function monday(date = new Date()) {
  const result = new Date(date); result.setHours(12, 0, 0, 0);
  return addDays(result, -((result.getDay() + 6) % 7));
}
export function weekLabel(date) {
  const end = addDays(date, 6);
  const month = (d) => d.toLocaleDateString('it-IT', { month: 'long' });
  if (date.getFullYear() !== end.getFullYear()) return `${date.getDate()} ${month(date)} ${date.getFullYear()}–${end.getDate()} ${month(end)} ${end.getFullYear()}`;
  const year = date.getFullYear() !== new Date().getFullYear() ? ` ${date.getFullYear()}` : '';
  return date.getMonth() === end.getMonth() ? `${date.getDate()}–${end.getDate()} ${month(end)}${year}` : `${date.getDate()} ${month(date)}–${end.getDate()} ${month(end)}${year}`;
}
export function dayLabel(date) {
  const text = date.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric' });
  return text[0].toUpperCase() + text.slice(1);
}
export const submissionKey = (member, week) => `week:${dateKey(week)}:${member}`;
export const emptyDays = () => Array.from({ length: 7 }, () => ['home', 'home', 'home']);
export const emptyGuestDays = () => Array.from({ length: 7 }, () => ['away', 'away', 'away']);
export function summary(records, profiles, week, day) {
  const rows = profiles.map((profile) => ({ ...profile, states: records[submissionKey(profile.id, week)]?.days[day] ?? ['home', 'home', 'home'], guests: profile.id === 'p2' ? records[submissionKey(profile.id, week)]?.martina?.[day] : undefined }));
  return { rows, counts: [0, 1].map((slot) => rows.filter((row) => row.states[slot] === 'home').length + (rows.some(row => row.guests?.[slot] === 'home') ? 1 : 0)) };
}
export function validateRecord(key, value) {
  if (key === 'profiles') {
    if (!Array.isArray(value) || value.length !== 4 || value.some((p) => !p || !/^p[0-3]$/.test(p.id) || typeof p.name !== 'string' || !p.name.trim() || p.name.length > 32) || new Set(value.map(p => p.id)).size !== 4) throw new Error('Nomi della famiglia non validi.');
  } else {
    if (!/^week:\d{4}-\d{2}-\d{2}:p[0-3]$/.test(key) || !value || !Array.isArray(value.days) || value.days.length !== 7 || value.days.some((day) => !Array.isArray(day) || day.length !== 3 || day.some((state) => !STATES.includes(state))) || typeof value.confirmedAt !== 'string' || !Number.isFinite(Date.parse(value.confirmedAt))) throw new Error('Scelte settimanali non valide.');
    if (value.martina !== undefined && (!key.endsWith(':p2') || !Array.isArray(value.martina) || value.martina.length !== 7 || value.martina.some(day => !Array.isArray(day) || day.length !== 3 || day.some(state => !['home', 'away'].includes(state))))) throw new Error('Presenze di Martina non valide.');
    if (value.changes !== undefined && (!Array.isArray(value.changes) || value.changes.length > 20 || value.changes.some(change => !change || typeof change.id !== 'string' || change.id.length > 64 || typeof change.device !== 'string' || change.device.length > 64 || !/^p[0-3]$/.test(change.by) || typeof change.order !== 'string' || !Number.isFinite(Date.parse(change.order)) || !Array.isArray(change.items) || !change.items.length || change.items.length > 21 || change.items.some(item => !item || !Number.isInteger(item.day) || item.day < 0 || item.day > 6 || !Number.isInteger(item.slot) || item.slot < 0 || item.slot > 2 || !STATES.includes(item.from) || !STATES.includes(item.to) || item.guest !== undefined && (item.guest !== 'martina' || !key.endsWith(':p2')))))) throw new Error('Cronologia delle modifiche non valida.');
  }
  return value;
}
export function validateRecords(records) {
  if (!records || typeof records !== 'object' || Array.isArray(records) || Object.keys(records).length > 10000) throw new Error('Bacheca non valida.');
  for (const [key, value] of Object.entries(records)) validateRecord(key, value);
  return records;
}
export function exampleRecords(week) {
  const profiles = DEFAULT_NAMES.map((name, i) => ({ id: `p${i}`, name }));
  const result = { profiles };
  const tuesday = [['home','home','home'],['home','away','home'],['away','home','away'],['home','maybe','home']];
  profiles.forEach((p, index) => {
    const days = Array.from({ length: 7 }, () => ['home','home','home']); days[1] = tuesday[index];
    result[submissionKey(p.id, week)] = { days, confirmedAt: new Date().toISOString() };
  });
  return result;
}
