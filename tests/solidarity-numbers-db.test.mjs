import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('assegnazioni, incasso e ricevuta sono atomici e il retry non duplica', async () => {
 const db = new PGlite();
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create schema storage; create table auth.users(id uuid primary key); create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]); insert into auth.users values ('00000000-0000-0000-0000-000000000001'); grant usage on schema public,auth to service_role;`);
  for (const file of ['20261020095949_association_accounting.sql','20261023142050_association_receipts.sql','20261023162320_receipt_with_income.sql','20261206183228_solidarity_numbers.sql']) await db.exec(await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));
  const actor='00000000-0000-0000-0000-000000000001', a='00000000-0000-0000-0000-000000000002', b='00000000-0000-0000-0000-000000000003';
  await db.exec('set role service_role');
  const issue=(id,numbers)=>db.query('select * from public.association_solidarity_confirm_cash($1,$2,$3,$4::jsonb,$5::jsonb)',[id,actor,numbers,JSON.stringify({type:'fundraising',payment:'cash'}),JSON.stringify({name:'Associazione'})]);
  const first=(await issue(a,[3,1])).rows[0];
  assert.equal((await issue(a,[1,3])).rows[0].number,first.number);
  await assert.rejects(()=>issue(b,[2,3]),/già stati assegnati/);
  assert.equal((await db.query('select count(*)::int as n from public.association_movements')).rows[0].n,1);
  assert.equal((await db.query('select count(*)::int as n from public.association_receipts')).rows[0].n,1);
  assert.deepEqual((await db.query('select number from public.association_solidarity_numbers order by number')).rows.map(x=>x.number),[1,3]);
  await assert.rejects(()=>issue(b,[2,2]),/invalid solidarity/);
  await db.query("update public.association_receipts set cancelled=true,cancellation_reason='Annullamento richiesto',updated_by=$1 where id=$2", [actor,a]);
  assert.equal((await db.query('select count(*)::int as n from public.association_solidarity_numbers')).rows[0].n,0);
  await issue(b,[2,3]);
  await assert.rejects(()=>issue(a,[1,3]),/idempotency conflict/);
  await db.exec('reset role; set role anon');
  await assert.rejects(()=>db.query('select * from public.association_solidarity_numbers'));
 } finally { await db.close(); }
});
