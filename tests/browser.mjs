import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { identityFromRecovery, unseal, seal, encode, newRecovery } from '../src/crypto.js';

const base = process.env.A_CASA_TEST_URL || 'http://127.0.0.1:5175/';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const db = new PGlite();
const errors = [];
let lastEnvelope;
try {
  await db.exec('create role anon; create role authenticated;');
  const demo = await browser.newContext({ viewport: { width: 584, height: 1186 }, deviceScaleFactor: 1 });
  const page = await demo.newPage();
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00Z'));
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${base}?demo=1`);
  await page.getByRole('heading', { name: 'Chi c’è a tavola?' }).waitFor();
  await expect(page.getByRole('button',{name:'Profilo attivo: Matteo. Cambia profilo',exact:true})).toBeVisible({timeout:5000});
  await page.getByRole('button',{name:'Profilo attivo: Matteo. Cambia profilo',exact:true}).click();
  await page.getByRole('dialog',{name:'Chi compila?'}).getByRole('button',{name:'Stefano',exact:true}).click();
  await expect(page.getByRole('button',{name:'Profilo attivo: Stefano. Cambia profilo',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Profilo attivo: Stefano. Cambia profilo',exact:true}).click();
  await page.getByRole('dialog',{name:'Chi compila?'}).getByRole('button',{name:'Matteo',exact:true}).click();
  assert.match(await page.locator('.meal-summary').innerText(), /3 persone/);
  await expect(page.locator('.today-warning')).toContainText('Stefano: cena');
  await page.clock.setFixedTime(new Date('2026-12-16T10:00:00Z'));
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.locator('.today-warning')).toHaveCount(0);
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00Z'));
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.locator('.today-warning')).toBeVisible();
  await mkdir('docs', { recursive: true });
  await page.screenshot({ path: 'docs/bacheca.png' });
  await page.getByRole('button', { name: 'La mia settimana', exact: true }).click();
  await page.screenshot({ path: 'docs/settimana.png' });
  await page.getByRole('group', { name: 'Martedì 15, pranzo', exact: true }).getByRole('button', { name: 'A casa', exact: true }).click();
  await page.getByText('Bozza salvata sul telefono, ancora da confermare.').waitFor();
  await page.getByRole('button', { name: 'Bacheca', exact: true }).click();
  assert.match(await page.locator('.meal-summary').innerText(), /3 persone/);
  await page.getByRole('button', { name: 'La mia settimana', exact: true }).click();
  await page.getByRole('button', { name: 'Conferma settimana', exact: true }).click();
  await page.getByRole('button', { name: 'Bacheca', exact: true }).click();
  assert.match(await page.locator('.meal-summary').innerText(), /4 persone/);
  for (const width of [320, 390, 430, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Horizontal overflow at ${width}px`);
    await page.getByRole('button', { name: 'La mia settimana', exact: true }).click();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Form horizontal overflow at ${width}px`);
    await page.getByRole('button', { name: 'Bacheca', exact: true }).click();
  }
  await demo.close();

  // Two independent browser contexts represent two phones. No real family credentials are used.
  const phone1 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const a = await phone1.newPage();
  const browserErrors = [];
  a.on('console', message => { if(message.type()==='error') browserErrors.push(message.text()); });
  a.on('requestfailed', request => browserErrors.push(`${request.url().split('?')[0]}: ${request.failure()?.errorText}`));
  await a.clock.setFixedTime(new Date('2026-12-15T10:00:00Z'));
  a.on('pageerror', e => errors.push(e.message));
  await a.goto(base);
  await a.getByText('Prima configurazione',{exact:true}).click({timeout:5000});
  await a.getByRole('button', { name: 'Crea la bacheca di famiglia' }).click();
  await a.getByRole('button', { name: 'Crea bacheca', exact: true }).click();
  await a.locator('.recovery').waitFor();
  const recovery = await a.locator('.recovery').innerText();
  const identity = await identityFromRecovery(recovery);
  await a.getByRole('checkbox').check();
  await a.getByRole('button', { name: 'Apri la bacheca', exact: true }).click();
  await a.getByRole('heading', { name: 'Chi sei?', exact: true }).waitFor();
  assert.equal(await a.getByRole('button', {pressed:true}).count(),0);
  await a.getByRole('button', {name:'Matteo',exact:true}).click();
  assert.match(await a.locator('.meal-summary').innerText(), /4 persone/);
  await a.getByRole('button', { name: 'Famiglia', exact: true }).click();
  await a.getByLabel('Chi compila da qui?').selectOption('p2');
  await a.getByText('Collegamento online', { exact: true }).click();
  const activationDownload = a.waitForEvent('download');
  await a.getByRole('button', { name: 'Scarica SQL di attivazione' }).click();
  const sqlPath = await (await activationDownload).path();
  const sql = await readFile(sqlPath, 'utf8');
  assert(!sql.includes(recovery)); assert(!sql.includes(identity.auth));
  await db.exec(sql);

  async function routeApi(route) {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' } });
    const body = request.postDataJSON();
    assert(!request.postData().includes('Barbara'), 'Names must not appear in requests');
    assert(!request.postData().includes(recovery), 'Recovery must never be sent to the backend');
    let result;
    if (request.url().endsWith('ac_read')) result = (await db.query('select public.ac_read($1,$2) as result', [body.p_room,body.p_token])).rows[0].result;
    else {
      lastEnvelope = body.p_envelope;
      result = (await db.query('select public.ac_write($1,$2,$3,$4::jsonb) as result', [body.p_room,body.p_token,body.p_revision,JSON.stringify(body.p_envelope)])).rows[0].result;
    }
    await route.fulfill({ status: 200, json: result, headers: { 'Access-Control-Allow-Origin': '*' } });
  }
  await phone1.route('https://test.supabase.co/rest/v1/rpc/**',routeApi);
  await a.getByLabel('Indirizzo del progetto Supabase').fill('https://test.supabase.co');
  await a.getByLabel('Chiave pubblica publishable / anon').fill('sb_publishable_test1234567890');
  await a.getByRole('button', { name: 'Collega e sincronizza' }).click();
  await a.getByText('Collegamento configurato.', { exact: true }).waitFor();
  await a.getByRole('button', { name: 'Chiudi', exact: true }).click();
  await a.getByRole('button', { name: 'La mia settimana', exact: true }).click();
  await a.getByRole('group', { name: 'Martedì 15, pranzo', exact: true }).getByRole('button', { name: 'A casa', exact: true }).click();
  const firstWrite = a.waitForResponse(response => response.url().endsWith('ac_write'));
  await a.getByRole('button', { name: 'Conferma settimana' }).click();
  await firstWrite;
  await a.locator('.sync-status').filter({ hasText: 'Aggiornata alle' }).waitFor();
  const cloud = await unseal(identity,lastEnvelope);
  assert.equal(cloud['week:2026-12-14:p2'].days[1][0],'home');
  await a.reload();
  await a.getByRole('heading', { name: 'Chi c’è a tavola?' }).waitFor();
  assert.match(await a.locator('.meal-summary').innerText(), /4 persone/);

  const phone2 = await browser.newContext({ viewport: { width: 430, height: 932 } });
  await phone2.route('https://test.supabase.co/rest/v1/rpc/**',routeApi);
  const b = await phone2.newPage();
  await b.clock.setFixedTime(new Date('2026-12-15T10:00:00Z'));
  b.on('pageerror', e => errors.push(e.message));
  await phone2.route('**/config.json', route => route.fulfill({json:{url:'https://test.supabase.co',publicKey:'sb_publishable_test1234567890'}}));
  // The invitation only carries the recovery code; the site supplies its public backend settings.
  const invitation = encode(new TextEncoder().encode(JSON.stringify({code:recovery})));
  await b.goto(`${base}#invito=${invitation}`);
  await expect(b.getByRole('textbox', {name:'Codice di recupero',exact:true})).toHaveValue(recovery);
  assert.equal(new URL(b.url()).hash,'');
  await expect(b.getByLabel('Indirizzo del progetto Supabase')).not.toBeVisible();
  await expect(b.getByLabel('Chiave pubblica publishable / anon')).not.toBeVisible();
  await b.getByRole('button', { name: 'Apri la bacheca', exact: true }).click();
  await b.getByRole('heading', {name:'Chi sei?',exact:true}).waitFor();
  assert.equal(await b.getByRole('button', {pressed:true}).count(),0);
  await b.getByRole('button', {name:'Stefano',exact:true}).click();
  await b.getByRole('heading', { name: 'Chi c’è a tavola?' }).waitFor();
  assert.match(await b.locator('.meal-summary').innerText(), /4 persone/);
  await b.reload();
  await b.getByRole('heading', {name:'Chi c’è a tavola?',exact:true}).waitFor();
  await b.getByRole('button', {name:'La mia settimana',exact:true}).click();
  await b.getByRole('button', {name:'Stefano',exact:true}).waitFor();
  await b.getByRole('button', {name:'Bacheca',exact:true}).click();

  const phone3 = await browser.newContext({viewport:{width:390,height:844}});
  await phone3.route('https://test.supabase.co/rest/v1/rpc/**',routeApi);
  await phone3.route('**/config.json',route=>route.fulfill({json:{url:'https://test.supabase.co',publicKey:'sb_publishable_test1234567890'}}));
  const c = await phone3.newPage();
  await c.clock.setFixedTime(new Date('2026-12-15T10:00:00Z'));
  await c.goto(base);
  await c.getByRole('button',{name:'Ho un codice di recupero',exact:true}).click();
  await c.screenshot({path:'docs/accesso.png'});
  await c.getByRole('textbox',{name:'Codice di recupero',exact:true}).fill(recovery);
  await c.getByRole('button',{name:'Apri la bacheca',exact:true}).click();
  await c.getByRole('heading',{name:'Chi sei?',exact:true}).waitFor();
  await c.getByRole('button',{name:'Davide',exact:true}).click();
  await c.getByRole('heading',{name:'Chi c’è a tavola?',exact:true}).waitFor();
  const saved = await c.evaluate(()=>new Promise(resolve=>{const r=indexedDB.open('a-casa-v1',1);r.onsuccess=()=>{const q=r.result.transaction('vault').objectStore('vault').get('current');q.onsuccess=()=>resolve(q.result);};}));
  const legacy = await unseal(identity,saved.envelope);
  legacy.records.profiles[0].name='Mamma'; legacy.records.profiles[1].name='Papà';
  const legacyEnvelope=await seal(identity,legacy);
  await c.evaluate(({saved,envelope})=>new Promise(resolve=>{const r=indexedDB.open('a-casa-v1',1);r.onsuccess=()=>{const tx=r.result.transaction('vault','readwrite');tx.objectStore('vault').put({...saved,envelope},'current');tx.oncomplete=resolve;};}),{saved,envelope:legacyEnvelope});
  await c.reload();
  await expect(c.getByRole('button',{name:'Profilo attivo: Davide. Cambia profilo',exact:true})).toBeVisible();
  await expect(c.getByRole('table')).toContainText('Barbara');
  await phone3.close();

  // Recover from accidentally creating a second family on an already-used phone.
  const phone4 = await browser.newContext({viewport:{width:390,height:844}});
  await phone4.route('https://test.supabase.co/rest/v1/rpc/**',routeApi);
  await phone4.route('**/config.json',route=>route.fulfill({json:{url:'https://test.supabase.co',publicKey:'sb_publishable_test1234567890'}}));
  const d = await phone4.newPage();
  await d.clock.setFixedTime(new Date('2026-12-15T10:00:00Z'));
  await d.goto(base);
  await d.getByText('Prima configurazione',{exact:true}).click();
  await d.getByRole('button',{name:'Crea la bacheca di famiglia',exact:true}).click();
  await d.getByLabel('Persona 4',{exact:true}).fill('Locale');
  await d.getByRole('button',{name:'Crea bacheca',exact:true}).click();
  await d.getByRole('checkbox').check();
  await d.getByRole('button',{name:'Apri la bacheca',exact:true}).click();
  await d.getByRole('button',{name:'Matteo',exact:true}).click();
  await d.reload();
  await d.getByRole('button',{name:'Entra nella bacheca di famiglia',exact:true}).waitFor();
  await d.getByRole('button',{name:'Entra nella bacheca di famiglia',exact:true}).click();
  await d.getByRole('textbox',{name:'Codice di recupero',exact:true}).fill(newRecovery());
  await d.getByRole('button',{name:'Apri la bacheca',exact:true}).click();
  await d.getByRole('alert').waitFor();
  await d.getByRole('button',{name:'Torna alla bacheca attuale',exact:true}).click();
  await expect(d.getByRole('table')).toContainText('Locale');
  // An invitation must work even when this phone has another family saved already.
  await d.getByRole('button',{name:'Entra nella bacheca di famiglia',exact:true}).click();
  await d.goto(`${base}#invito=${invitation}`);
  await expect(d.getByRole('textbox',{name:'Codice di recupero',exact:true})).toHaveValue(recovery);
  await d.getByRole('button',{name:'Apri la bacheca',exact:true}).click({timeout:5000});
  await d.getByRole('heading',{name:'Chi sei?',exact:true}).waitFor();
  await d.getByRole('button',{name:'Matteo',exact:true}).click();
  await expect(d.getByRole('table')).toContainText('Stefano');
  await expect(d.getByRole('table')).not.toContainText('Locale');
  await d.getByRole('button',{name:'Famiglia',exact:true}).click();
  await d.getByText('Bacheche su questo dispositivo',{exact:true}).click();
  await d.getByRole('button',{name:'Ripristina la bacheca precedente',exact:true}).click();
  await expect(d.getByRole('table')).toContainText('Locale');
  await phone4.close();

  // A confirmed change survives a reload while offline. The other phone keeps the old confirmed version.
  await phone1.setOffline(true);
  await a.getByRole('button', { name: 'La mia settimana', exact: true }).click();
  await a.getByRole('group', { name: 'Martedì 15, cena', exact: true }).getByRole('button', { name: 'Fuori', exact: true }).click();
  await a.getByRole('button', { name: 'Conferma settimana' }).click();
  await a.getByText('Settimana confermata.', { exact: true }).waitFor();
  // Service worker availability is checked through its public registration API, not a fake online flag.
  console.log('Offline cache check:', await a.evaluate(async () => {
    await navigator.serviceWorker.ready;
    return { controlled: !!navigator.serviceWorker.controller, caches: (await caches.keys()).length, indexCached: !!await caches.match(new URL('index.html',location.href).href) };
  }));
  await a.reload();
  await a.getByRole('heading', { name: 'Chi c’è a tavola?' }).waitFor({timeout:5000}).catch(async error => { console.log('Offline failure:',await a.title(), await a.locator('body').innerText(), errors, browserErrors); throw error; });
  assert.match(await a.getByRole('table').innerText(), /Matteo\s+A casa\s+Fuori/);
  const queuedWrite = a.waitForResponse(response => response.url().endsWith('ac_write'));
  await phone1.setOffline(false);
  await queuedWrite;
  await a.getByRole('button', { name: 'Aggiorna', exact: true }).click();
  await a.locator('.sync-status').filter({ hasText: 'Aggiornata alle' }).waitFor();
  await b.getByRole('button', { name: 'Aggiorna', exact: true }).click();
  await b.locator('.sync-status').filter({ hasText: 'Aggiornata alle' }).waitFor();
  await expect(b.locator('tbody tr').filter({hasText:'Matteo'}).getByRole('cell').nth(1)).toHaveText('Fuori');
  await b.getByRole('button',{name:/Notifiche: \d+ modifiche da leggere/}).click();
  await expect(b.getByRole('dialog',{name:'Notifiche'})).toContainText('Matteo ha modificato le proprie scelte');
  await expect(b.getByRole('dialog',{name:'Notifiche'})).toContainText('Cena: A casa → Fuori');
  assert(!/\d{2}:\d{2}|Confermata il/.test(await b.getByRole('dialog',{name:'Notifiche'}).innerText()));
  await b.screenshot({path:'docs/notifiche.png'});
  await b.getByRole('button',{name:'Chiudi',exact:true}).click();
  await expect(b.getByRole('button',{name:'Notifiche',exact:true})).toBeVisible();

  const backupDownload = b.waitForEvent('download');
  await b.getByRole('button', { name: 'Famiglia', exact: true }).click();
  await b.getByRole('button', { name: 'Scarica backup cifrato', exact: true }).click();
  const backupText = await readFile(await (await backupDownload).path(),'utf8');
  assert(!backupText.includes('Barbara')); assert(!backupText.includes(recovery));
  const backupData = JSON.parse(backupText);
  assert.equal((await unseal(identity,backupData.envelope)).records.profiles.length,4);
  await b.getByLabel('Chi compila da qui?').selectOption('p2');
  await b.getByRole('button', { name: 'Chiudi', exact: true }).click();

  // Both phones edit the same submission while offline, then reconnect in order.
  await phone1.setOffline(true); await phone2.setOffline(true);
  for (const [screen, state] of [[a,'Da confermare'],[b,'A casa']]) {
    await screen.getByRole('button', { name: 'La mia settimana', exact: true }).click();
    await screen.getByRole('group', { name: 'Martedì 15, cena', exact: true }).getByRole('button', { name: state, exact: true }).click();
    await screen.getByRole('button', { name: 'Conferma settimana' }).click();
    await screen.getByText('Settimana confermata.', {exact:true}).waitFor();
  }
  const conflictingWrite = a.waitForResponse(response => response.url().endsWith('ac_write'));
  await phone1.setOffline(false);
  await conflictingWrite;
  await a.getByRole('button', { name: 'Aggiorna', exact: true }).click();
  await a.locator('.sync-status').filter({ hasText: 'Aggiornata alle' }).waitFor();
  await phone2.setOffline(false);
  await b.getByRole('dialog',{name:'Ci sono due versioni'}).waitFor();
  assert(!(await b.getByRole('dialog').innerText()).includes('confirmedAt'));
  await b.getByRole('button',{name:'Conserva la versione online',exact:true}).click();
  await b.getByRole('dialog',{name:'Ci sono due versioni'}).waitFor({state:'hidden'});
  await b.getByRole('button',{name:'Bacheca',exact:true}).click();
  await expect(b.locator('tbody tr').filter({hasText:'Matteo'}).getByRole('cell').nth(1)).toHaveAccessibleName('Da confermare');
  assert.deepEqual(errors,[]);
  console.log('Browser QA passed: responsive layouts, drafts, encrypted sync, code-only login, profile selection, accidental-family recovery by invitation, invalid-code preservation, previous-board restore, offline edits, backup and conflict resolution.');
} finally {
  await browser.close(); await db.close();
}
