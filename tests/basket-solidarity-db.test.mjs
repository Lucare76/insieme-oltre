import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('cesta e panettone mantengono numeri, ricevute e annullamenti indipendenti', async () => {
 const db = new PGlite();
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create schema storage; create table auth.users(id uuid primary key); create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]); insert into auth.users values ('00000000-0000-0000-0000-000000000001'); grant usage on schema public,auth to service_role;`);
  for (const file of ['20261020095949_association_accounting.sql','20261023142050_association_receipts.sql','20261023162320_receipt_with_income.sql','20261206183228_solidarity_numbers.sql','20261217101500_basket_solidarity_numbers.sql']) await db.exec(await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));
  const actor='00000000-0000-0000-0000-000000000001', first='00000000-0000-0000-0000-000000000002', second='00000000-0000-0000-0000-000000000003', third='00000000-0000-0000-0000-000000000004';
  await db.exec('set role service_role');
  const issue=(fn,id,numbers)=>db.query(`select * from public.${fn}($1,$2,$3,$4::jsonb,$5::jsonb)`,[id,actor,numbers,JSON.stringify({type:'fundraising',payment:'cash'}),JSON.stringify({name:'Associazione'})]);
  await issue('association_solidarity_confirm_cash',first,[7]);
  const receipt=(await issue('association_basket_confirm_cash',second,[7,8])).rows[0];
  assert.equal((await issue('association_basket_confirm_cash',second,[8,7])).rows[0].number,receipt.number);
  await assert.rejects(()=>issue('association_basket_confirm_cash',third,[8]),/già stati assegnati/);
  assert.equal((await db.query('select count(*)::int as n from public.association_movements')).rows[0].n,2);
  await db.query("update public.association_receipts set cancelled=true,cancellation_reason='Annullamento richiesto',updated_by=$1 where id=$2",[actor,second]);
  assert.deepEqual((await db.query('select number from public.association_solidarity_numbers')).rows.map(x=>x.number),[7]);
  assert.equal((await db.query('select count(*)::int as n from public.association_basket_numbers')).rows[0].n,0);
  await db.exec('reset role; set role anon');
  await assert.rejects(()=>db.query('select * from public.association_basket_numbers'));
 } finally { await db.close(); }
});
