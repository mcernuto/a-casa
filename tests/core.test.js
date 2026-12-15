import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newRecovery, identityFromRecovery, seal, unseal } from '../src/crypto.js';
import { monday, dateKey, addDays, emptyDays, submissionKey, summary, validateRecord, exampleRecords, weekLabel } from '../src/calendar.js';
import { reconcile, validateConfig, synchronize, calendarChanged } from '../src/sync.js';

test('calendar: Sunday, year boundary and DST retain local calendar days', () => {
  assert.equal(dateKey(monday(new Date(2027,0,3))), '2026-12-28');
  assert.equal(dateKey(addDays(new Date(2026,2,28,12),2)), '2026-03-30');
  assert.match(weekLabel(new Date(2026,11,28,12)), /2026.*2027/);
  const a=emptyDays(); a[0][0]='away'; assert.equal(a[1][0],'home');
});
test('missing choices default to home; explicit absences and doubts override the default', () => {
  const week=monday(new Date(2026,11,15));
  const records=exampleRecords(week);
  assert.deepEqual(summary(records,records.profiles,week,1).counts,[3,2]);
  delete records[submissionKey('p2',week)];
  assert.deepEqual(summary(records,records.profiles,week,1).counts,[4,2]);
  const unfilled = summary({},records.profiles,week,1);
  assert.deepEqual(unfilled.counts,[4,4]);
  assert(unfilled.rows.every(row => row.states.every(state => state === 'home')));
  assert.throws(()=>validateRecord('week:2026-12-14:p0',{days:[['home']]}));
});
test('E2EE round trip, unique nonces, wrong key and tampering rejection', async () => {
  const recovery=newRecovery(); const identity=await identityFromRecovery(recovery);
  const restored=await identityFromRecovery(recovery);
  const payload={profiles:[{name:'Private name'}],choices:['home','away']};
  const first=await seal(identity,payload); const second=await seal(identity,payload);
  assert.notEqual(first.iv,second.iv); assert.notEqual(first.ciphertext,second.ciphertext);
  assert(!JSON.stringify(first).includes('Private name'));
  assert.deepEqual(await unseal(restored,first),payload);
  await assert.rejects(unseal(await identityFromRecovery(newRecovery()),first));
  await assert.rejects(unseal(identity,{...first,ciphertext:(first.ciphertext[0]==='a'?'b':'a')+first.ciphertext.slice(1)}));
  await assert.rejects(identityFromRecovery('AC1.bad.short'));
});
test('independent edits merge; same submission conflicts instead of silently overwriting', () => {
  const remote={a:{v:2}, b:{v:1}};
  assert.deepEqual(reconcile(remote,{c:{value:{v:3}}}).records,{...remote,c:{v:3}});
  assert.deepEqual(reconcile(remote,{a:{base:{v:1},value:{v:3}}}).conflicts,['a']);
  assert.deepEqual(reconcile(remote,{a:{base:{v:2},value:{v:3}}}).conflicts,[]);
});
test('backend configuration rejects unexpected hosts and privileged keys', () => {
  assert.throws(()=>validateConfig({url:'https://supabase.co.evil.example',publicKey:'sb_publishable_1234567890'}));
  assert.throws(()=>validateConfig({url:'https://test.supabase.co',publicKey:'sb_secret_123456789000'}));
  const privileged=`eyJ.${Buffer.from(JSON.stringify({role:'service_role'})).toString('base64url')}.signature`;
  assert.throws(()=>validateConfig({url:'https://test.supabase.co',publicKey:privileged}));
});

test('push is requested only for actual confirmed choices, including Martina, not names or repeated confirmations', () => {
  const key=submissionKey('p2',monday());
  const base={days:emptyDays(),confirmedAt:new Date().toISOString()};
  assert.equal(calendarChanged({}, {[key]:{value:base}}),false);
  assert.equal(calendarChanged({[key]:base}, {[key]:{value:{...base,confirmedAt:'2026-12-15T12:00:00Z'}}}),false);
  assert.equal(calendarChanged({}, {profiles:{value:[]}}),false);
  const changed=structuredClone(base); changed.days[1][1]='away';
  assert.equal(calendarChanged({[key]:base},{[key]:{value:changed}}),true);
  const guest=structuredClone(base); guest.martina=emptyDays().map(day=>day.map(()=> 'away')); guest.martina[2][0]='home';
  assert.equal(calendarChanged({[key]:base},{[key]:{value:guest}}),true);
  assert.equal(calendarChanged({[key]:guest},{[key]:{value:base}}),true);
});
test('sync encrypts writes and retries a CAS race without losing another member', async t => {
  const identity=await identityFromRecovery(newRecovery());
  const week=monday(); const all=exampleRecords(week); const key=submissionKey('p0',week);
  const baseline={profiles:all.profiles}; const pending={[key]:{value:all[key]}};
  let revision=1, remote=baseline, writes=0;
  t.mock.method(globalThis,'fetch',async (_url,request)=>{
    const args=JSON.parse(request.body);
    assert(!request.body.includes('Barbara'));
    if (_url.endsWith('ac_read')) return Response.json({revision,envelope:await seal(identity,remote)});
    writes++;
    if(writes===1) { remote={...remote,[submissionKey('p1',week)]:all[submissionKey('p1',week)]}; revision++; return Response.json({conflict:true}); }
    assert.equal(args.p_revision,revision);
    remote=await unseal(identity,args.p_envelope); revision++;
    return Response.json({ok:true,revision});
  });
  const result=await synchronize(identity,{url:'https://test.supabase.co',publicKey:'sb_publishable_1234567890'},{records:{...baseline,[key]:all[key]},baseline,pending,drafts:{}});
  assert.equal(writes,2); assert(result.records[submissionKey('p1',week)]); assert(result.records[key]); assert.deepEqual(result.pending,{});
});
