import { identityFromRecovery, newRecovery, seal, unseal } from './crypto.js';
import { getSaved, saveVault } from './storage.js';
import { DEFAULT_NAMES, exampleRecords, monday, validateRecord, validateRecords, migrateNames, choiceChanges, activity, emptyGuestDays } from './calendar.js';
import { synchronize, validateConfig } from './sync.js';

export class BoardStore {
  listeners = new Set();
  queue = Promise.resolve();
  status = '';
  error = '';
  errorCode = '';
  conflicts = null;
  version = 0;
  constructor(identity, state, meta = {}, demo = false) {
    this.identity = identity; this.state = state; this.meta = meta; this.demo = demo;
  }
  subscribe = (fn) => { this.listeners.add(fn); return () => this.listeners.delete(fn); };
  snapshot = () => this.version;
  emit() { this.version++; this.listeners.forEach(fn => fn()); }
  run(fn) {
    const work = async () => {
      if (!this.demo) {
        const saved = await getSaved();
        if (saved) {
          if (saved.recovery !== this.identity.recovery) throw new Error('Questo browser ha aperto un’altra bacheca. Ricarica la pagina prima di continuare.');
          this.state = await unseal(this.identity, saved.envelope);
          this.meta = saved.meta;
        }
      }
      return fn();
    };
    // Serialize writes across tabs as well as within a screen, so one tab cannot erase another's drafts.
    const result = this.queue.then(() => !this.demo && navigator.locks ? navigator.locks.request('a-casa-write', work) : work());
    this.queue = result.catch(() => {});
    return result.catch(error => { this.error = error.message; this.errorCode = error.code ?? ''; this.emit(); throw error; });
  }
  async persist(state = this.state, meta = this.meta, allowReplace = false) {
    if (!this.demo) await saveVault({ recovery: this.identity.recovery, meta, envelope: await seal(this.identity, state) }, allowReplace);
    this.state = state; this.meta = meta; this.emit();
  }
  change(fn) {
    return this.run(async () => {
      const state = structuredClone(this.state);
      fn(state); this.error = ''; await this.persist(state);
    });
  }
  record(key, value, state) {
    validateRecord(key, value);
    state.pending[key] = { base: state.pending[key]?.base ?? state.baseline[key], value };
    state.records[key] = value;
  }
  setDraft(key, days) { return this.change(state => { state.drafts[key] = days; }); }
  confirm(key) {
    return this.run(async () => {
      const state = structuredClone(this.state);
      const days = state.drafts[key] ?? state.records[key]?.days;
      if (!days) throw new Error('Compila almeno una scelta prima di confermare.');
      const confirmedAt = new Date().toISOString();
      const items = choiceChanges(state.records[key]?.days, days);
      const device = this.meta.device ?? crypto.randomUUID();
      const changes = [...(state.records[key]?.changes ?? [])];
      const martina = key.endsWith(':p2') ? state.guestDrafts?.[key] ?? state.records[key]?.martina : undefined;
      const guestItems = martina ? choiceChanges(state.records[key]?.martina ?? emptyGuestDays(), martina).map(item => ({ ...item, guest: 'martina' })) : [];
      for (const batch of [items, guestItems]) if (batch.length) changes.push({ id: crypto.randomUUID(), device, by: this.meta.member, order: confirmedAt, items: batch });
      if (!state.records[key] || items.length || guestItems.length) {
        this.record(key, { days, ...(martina ? { martina } : {}), confirmedAt, changes: changes.slice(-20) }, state);
      }
      delete state.drafts[key];
      if (state.guestDrafts) delete state.guestDrafts[key];
      this.error = ''; await this.persist(state, { ...this.meta, device });
    });
  }
  markActivityRead(ids = activity(this.state.records).map(change => change.id)) {
    return this.run(() => this.persist(this.state, { ...this.meta, seenActivity: [...new Set([...(this.meta.seenActivity ?? []), ...ids])].slice(-1000) }));
  }
  rename(profiles) { return this.change(state => this.record('profiles', profiles, state)); }
  select(member) {
    return this.run(() => {
      if (!this.state.records.profiles.some(profile => profile.id === member)) throw new Error('Scegli un profilo della famiglia.');
      return this.persist(this.state, { ...this.meta, member });
    });
  }
  configure(config) {
    return this.run(async () => {
      const safe = validateConfig(config);
      await this.persist(this.state, { ...this.meta, config: safe });
      this.status = 'Collegamento salvato'; this.emit();
    });
  }
  sync(forceSnapshot) {
    return this.run(async () => {
      if (this.demo || !this.meta.config || !navigator.onLine || this.conflicts && !forceSnapshot) return;
      this.status = 'Aggiornamento…'; this.error = ''; this.errorCode = ''; this.emit();
      try {
        const result = await synchronize(this.identity, this.meta.config, this.state, forceSnapshot);
        if (result.conflict) {
          this.conflicts = result; this.status = 'Scelte in conflitto'; this.emit(); return;
        }
        this.conflicts = null;
        const profiles = result.records.profiles;
        if (profiles) {
          const renamed = migrateNames(profiles);
          if (JSON.stringify(profiles) !== JSON.stringify(renamed)) this.record('profiles', renamed, result);
        }
        await this.persist(result);
        this.status = `Aggiornata alle ${new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`;
      } finally { if (this.status === 'Aggiornamento…') this.status = 'Da sincronizzare'; this.emit(); }
    });
  }
  useOnline() {
    return this.run(async () => {
      if (!this.conflicts) return;
      const state = structuredClone(this.state);
      const { remote, conflicts } = this.conflicts;
      conflicts.forEach(key => { delete state.pending[key]; });
      state.records = { ...remote };
      for (const [key, change] of Object.entries(state.pending)) state.records[key] = change.value;
      state.baseline = remote; this.conflicts = null;
      await this.persist(state);
    });
  }
  async exportBackup() {
    return JSON.stringify({ format: 'a-casa-backup-v1', room: this.identity.room, envelope: await seal(this.identity, this.state) });
  }
}
const empty = () => ({ records: {}, baseline: {}, pending: {}, drafts: {} });
export async function openStore(demo = false) {
  if (demo) {
    const state = empty(); state.records = exampleRecords(monday());
    return new BoardStore(await identityFromRecovery(newRecovery()), state, { member: 'p2' }, true);
  }
  const saved = await getSaved();
  if (!saved) return null;
  const identity = await identityFromRecovery(saved.recovery);
  const state = await unseal(identity, saved.envelope);
  validateRecords(state.records); validateRecords(state.baseline);
  if (!state.pending || !state.drafts) throw new Error('Il salvataggio è incompleto. Ripristina un backup.');
  for (const [key, change] of Object.entries(state.pending)) validateRecord(key, change.value);
  const store = new BoardStore(identity, state, saved.meta);
  await updateFamilyName(store);
  return store;
}
async function updateFamilyName(store) {
  const profiles = store.state.records.profiles;
  const renamed = migrateNames(profiles);
  if (JSON.stringify(profiles) !== JSON.stringify(renamed)) await store.rename(renamed);
}
export async function createStore(names = DEFAULT_NAMES) {
  if (await getSaved()) throw new Error('Esiste già una bacheca su questo browser. Ricarica la pagina per riaprirla.');
  const store = new BoardStore(await identityFromRecovery(newRecovery()), empty(), { member: null });
  await store.rename(names.map((name, i) => ({ id: `p${i}`, name: name.trim() })));
  return store;
}
export async function joinStore(code, config, backup) {
  const identity = await identityFromRecovery(code);
  let state = empty();
  if (backup) {
    let data;
    try { data = JSON.parse(backup); } catch { throw new Error('Il file di backup non è valido.'); }
    if (data.format !== 'a-casa-backup-v1' || data.room !== identity.room) throw new Error('Questo backup appartiene a un’altra famiglia.');
    const restored = await unseal(identity, data.envelope);
    validateRecords(restored.records);
    state = { ...empty(), records: restored.records, drafts: restored.drafts ?? {}, guestDrafts: restored.guestDrafts ?? {} };
    // A restore is a new local proposal; online edits must be reviewed before replacing them.
    for (const [key, value] of Object.entries(state.records)) state.pending[key] = { value };
  }
  const store = new BoardStore(identity, state, { member: null, config: config ? validateConfig(config) : null });
  if (config && !backup) {
    const synced = await synchronize(identity, config, state);
    if (!synced.records.profiles) throw new Error('Bacheca non trovata. Il primo telefono deve prima collegarla online.');
    store.state = synced;
  }
  if (!store.state.records.profiles) throw new Error('Per recuperare la bacheca serve il collegamento online oppure un backup.');
  await store.persist(store.state, store.meta, true);
  await updateFamilyName(store);
  return store;
}

export async function restorePreviousStore() {
  const saved = await getSaved('previous');
  if (!saved) throw new Error('Non c’è una bacheca precedente su questo dispositivo.');
  const identity = await identityFromRecovery(saved.recovery);
  const state = await unseal(identity, saved.envelope);
  validateRecords(state.records); validateRecords(state.baseline);
  const store = new BoardStore(identity, state, saved.meta);
  await store.persist(state, saved.meta, true);
  await updateFamilyName(store);
  return store;
}
