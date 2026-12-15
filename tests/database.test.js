import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { identityFromRecovery, newRecovery, seal, unseal } from '../src/crypto.js';

test('real PostgreSQL schema denies direct access, checks capability and uses atomic revisions', async () => {
  const db = new PGlite();
  try {
    await db.exec('create role anon; create role authenticated;');
    await db.exec(await readFile(new URL('../supabase/schema.sql', import.meta.url), 'utf8'));
    const identity = await identityFromRecovery(newRecovery());
    await db.query('insert into ac_private.rooms(id, token_hash) values ($1, sha256(convert_to($2,\'UTF8\')))', [identity.room, identity.auth]);
    await db.exec('set role anon;');
    await assert.rejects(db.query('select * from ac_private.rooms'), /permission denied/);
    const read = async token => (await db.query('select public.ac_read($1,$2) as result', [identity.room, token])).rows[0].result;
    assert.deepEqual(await read('a'.repeat(43)), { error: 'access' });
    assert.deepEqual(await read(identity.auth), { revision: 0, envelope: null });
    const envelope = await seal(identity, { name: 'Private family' });
    const write = async (token, revision, value = envelope) => (await db.query('select public.ac_write($1,$2,$3,$4::jsonb) as result', [identity.room, token, revision, JSON.stringify(value)])).rows[0].result;
    assert.deepEqual(await write('a'.repeat(43), 0), { error: 'access' });
    await assert.rejects(write(identity.auth, 0, { v: 1, iv: 'bad', ciphertext: 'invalid' }), /Invalid encrypted envelope/);
    assert.deepEqual(await write(identity.auth, 0), { ok: true, revision: 1 });
    assert.deepEqual(await write(identity.auth, 0), { conflict: true });
    assert.deepEqual(await unseal(identity, (await read(identity.auth)).envelope), { name: 'Private family' });
    await assert.rejects(db.query('insert into ac_private.rooms(id,token_hash) values ($1,$2)', [crypto.randomUUID(), new Uint8Array(32)]), /permission denied/);
    const other = await identityFromRecovery(newRecovery());
    assert.deepEqual((await db.query('select public.ac_read($1,$2) as result',[other.room,other.auth])).rows[0].result,{ error: 'access' });
  } finally { await db.close(); }
});
