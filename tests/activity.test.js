import { test } from 'node:test';
import assert from 'node:assert/strict';
import { migrateNames, exampleRecords, monday, todayDoubts, choiceChanges, emptyDays, emptyGuestDays, submissionKey, validateRecord, activity, summary } from '../src/calendar.js';
import { BoardStore } from '../src/store.js';
import { createHandler, validSubscription } from '../supabase/functions/ac-push/handler.js';

test('renaming preserves IDs, selected parents and custom family names', () => {
  const profiles = [{id:'p0',name:'Mamma'},{id:'p1',name:'Papà'},{id:'p2',name:'Matteo'},{id:'p3',name:'Giulia'}];
  const changed = migrateNames(profiles);
  assert.deepEqual(changed.map(p=>p.name), ['Barbara','Davide','Matteo','Stefano']);
  for (const member of ['p0','p1']) assert.equal(changed.find(p=>p.id === member).id, member);
  assert.deepEqual(migrateNames([{id:'p0',name:'Anna'}]), [{id:'p0',name:'Anna'}]);
  assert.equal(profiles[0].name, 'Mamma');
});

test('today warning expires at midnight and includes explicit night doubts only', () => {
  const today = new Date(2026,11,15,12); const records = exampleRecords(monday(today));
  assert.deepEqual(todayDoubts(records, records.profiles, today).map(p=>p.id), ['p3']);
  assert.deepEqual(todayDoubts(records, records.profiles, new Date(2026,11,16)), []);
  records[submissionKey('p0',monday(today))].days[1][2] = 'maybe';
  assert.deepEqual(todayDoubts(records, records.profiles, today).map(p=>p.id), ['p0','p3']);
});

test('activity shows newest entries first even when changes share the same millisecond', () => {
  const key=submissionKey('p2',monday());
  const records={[key]:{changes:Array.from({length:8},(_,index)=>({id:String(index),order:'2026-12-15T10:00:00Z'}))}};
  assert.deepEqual(activity(records).slice(0,5).map(change=>change.id),['7','6','5','4','3']);
});

test('only confirmed changed choices create encrypted activity; drafts and repeated confirmation do not', async () => {
  const state = { records: { profiles: exampleRecords(monday()).profiles }, baseline: {}, pending: {}, drafts: {} };
  const store = new BoardStore({}, state, { member: 'p1' }, true);
  const key = submissionKey('p1',monday()); const days = emptyDays(); days[1][1] = 'away';
  await store.setDraft(key,days); assert.equal(activity(store.state.records).length,0);
  await store.confirm(key);
  const events = activity(store.state.records); assert.equal(events.length,1);
  assert.equal(events[0].by,'p1'); assert.equal(events[0].device,store.meta.device);
  assert.deepEqual(events[0].items,[{day:1,slot:1,from:'home',to:'away'}]);
  validateRecord(key,store.state.records[key]);
  await store.confirm(key); assert.equal(activity(store.state.records).length,1);
  const previous = structuredClone(store.state.records[key]);
  store.state.pending = {};
  await store.setDraft(key, structuredClone(previous.days));
  await store.confirm(key);
  assert.deepEqual(store.state.pending, {});
  assert.deepEqual(store.state.records[key], previous);
  assert.equal(store.state.drafts[key], undefined);
  await store.markActivityRead(); assert(store.meta.seenActivity.includes(events[0].id));
  assert.deepEqual(choiceChanges(undefined, emptyDays()),[]);
  assert.throws(()=>validateRecord(key,{...store.state.records[key],changes:[{...events[0],items:[{day:8,slot:1,from:'home',to:'away'}]}]}));
});

test('Martina defaults absent, is counted once per selected meal, and is attached only to Matteo', async () => {
  const week=monday(); const key=submissionKey('p2',week); const records=exampleRecords(week);
  const initial=summary(records,records.profiles,week,1).counts;
  const store=new BoardStore({}, {records,baseline:{},pending:{},drafts:{}},{member:'p2'},true);
  const guests=emptyGuestDays(); guests[1][0]='home'; guests[1][2]='home';
  await store.change(state=>{state.guestDrafts={[key]:guests};});
  assert.deepEqual(summary(store.state.records,records.profiles,week,1).counts,initial);
  await store.confirm(key);
  assert.deepEqual(summary(store.state.records,records.profiles,week,1).counts,[initial[0]+1,initial[1]]);
  assert.equal(summary(store.state.records,records.profiles,week,1).rows.find(p=>p.id==='p2').guests[2],'home');
  assert.equal(activity(store.state.records)[0].items[0].guest,'martina');
  assert.equal(store.state.guestDrafts[key],undefined);
  await store.setDraft(key,emptyDays()); await store.confirm(key);
  assert.deepEqual(store.state.records[key].martina,guests);
  await store.change(state=>{state.guestDrafts={[key]:emptyGuestDays()};}); await store.confirm(key);
  assert.deepEqual(summary(store.state.records,records.profiles,week,1).counts,[4,2]);
  assert.throws(()=>validateRecord(submissionKey('p1',week),{...store.state.records[key],martina:guests}));
  assert.throws(()=>validateRecord(key,{...store.state.records[key],martina:[['home']]}));
  assert.deepEqual(emptyGuestDays()[0],['away','away','away']);
});

const room = '11111111-1111-4111-8111-111111111111';
const device = '22222222-2222-4222-8222-222222222222';
const subscription = {endpoint:'https://fcm.googleapis.com/fcm/send/test',keys:{p256dh:'B'.repeat(87),auth:'A'.repeat(22)}};
const request = body => new Request('https://test/functions/v1/ac-push', {method:'POST',body:JSON.stringify(body)});
const env = name => ({VAPID_PUBLIC_KEY:'public',VAPID_PRIVATE_KEY:'private',AC_PUSH_WEBHOOK_SECRET:'secret',SUPABASE_URL:'https://test.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'server-only'}[name]);

test('push validates recipients, authorizes family and rejects forged dispatch without reading recipients', async () => {
  assert(validSubscription(subscription));
  for (const endpoint of ['https://localhost/a','https://fcm.googleapis.com.evil.example/a','https://fcm.googleapis.com:444/a','https://user:pass@fcm.googleapis.com/a']) assert(!validSubscription({...subscription,endpoint}));
  const calls = [];
  const handler = createHandler({env,send:()=>assert.fail('Must not send'),fetcher:async(url)=>{calls.push(url);return Response.json({error:'access'});}});
  assert.equal((await handler(request({action:'dispatch',room}))).status,403); assert.equal(calls.length,0);
  assert.equal((await handler(request({action:'subscribe',room,token:'a'.repeat(43),device,subscription}))).status,403);
  assert.equal(calls.length,1);
});

test('background push carries only generic text, prunes expired subscriptions and keeps transient failures visible', async () => {
  const calls=[]; let sent;
  const handler=createHandler({env,send:async(sub,text,options)=>{sent={text,options}; if(sub.endpoint.endsWith('expired')) throw {statusCode:410};},fetcher:async(url,args)=>{
    calls.push({url,body:JSON.parse(args.body)});
    if(url.endsWith('ac_push_recipients')) return Response.json([{device,subscription},{device,subscription:{...subscription,endpoint:'https://fcm.googleapis.com/expired'}}]);
    return Response.json(null);
  }});
  const req=request({action:'dispatch',room}); req.headers.set('x-ac-webhook','secret');
  assert.equal((await handler(req)).status,200);
  assert.equal(sent.text,'Il calendario è stato modificato');
  assert(!sent.text.includes('Davide')); assert(!sent.text.includes('2026'));
  assert(calls.some(call=>call.url.endsWith('ac_push_remove')));
  assert.deepEqual(calls[0].body,{p_room:room});
});
