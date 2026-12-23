import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('archivio immutabile, stop vecchi incassi, card da 25 euro e contabilità indipendente', async () => {
 const db = new PGlite();
 try {
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
   create schema auth;create schema storage;create table auth.users(id uuid primary key);
   create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
   insert into auth.users values('00000000-0000-0000-0000-000000000001');grant usage on schema public,auth to service_role;`);
  for(const name of ['20261020095949_association_accounting.sql','20261023142050_association_receipts.sql',
   '20261023162320_receipt_with_income.sql','20261206183228_solidarity_numbers.sql','20261217101500_basket_solidarity_numbers.sql'])
   await db.exec(await readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8'));
  const actor='00000000-0000-0000-0000-000000000001',old='00000000-0000-0000-0000-000000000002',card='00000000-0000-0000-0000-000000000003',blocked='00000000-0000-0000-0000-000000000004';
  const data={type:'fundraising',payment:'cash',name:'Persona di prova'};
  const issue=(fn,id,ns)=>db.query(`select * from public.${fn}($1,$2,$3,$4::jsonb,$5::jsonb)`,[id,actor,ns,JSON.stringify(data),JSON.stringify({name:'Associazione'})]);
  await db.exec('set role service_role');await issue('association_solidarity_confirm_cash',old,[3,7]);await db.exec('reset role');
  const before=await db.query('select * from public.association_movements order by id');
  await db.exec(await readFile(new URL('../supabase/migrations/20261223093748_archive_panettone_deco_card.sql',import.meta.url),'utf8'));
  assert.deepEqual((await db.query('select * from public.association_movements order by id')).rows,before.rows);
  const archived=(await db.query("select * from public.association_number_campaigns where id='panettone'")).rows[0];
  assert.equal(archived.status,'archived');assert.equal(archived.winner_name,'Rosario Regine');assert.deepEqual(archived.archived_numbers,[3,7]);
  const active=(await db.query("select * from public.association_number_campaigns where id='cesta'")).rows[0];
  assert.equal(active.prize_value_cents,2500);assert.equal(active.draw_method,'napoli');assert.match(active.draw_on.toISOString(),/^2027-01-05/);
  assert.equal((await db.query("select has_table_privilege('anon','public.association_number_campaigns','SELECT') as allowed")).rows[0].allowed,false);
  await db.exec('set role service_role');
  await assert.rejects(()=>issue('association_solidarity_confirm_cash',blocked,[2]),/archiviato/);
  assert.equal((await db.query('select count(*)::int as n from public.association_receipts')).rows[0].n,1);
  const r=(await issue('association_basket_confirm_cash',card,[3,7])).rows[0];
  assert.equal(Number(r.amount_cents),200);assert.match(r.data.description,/card spesa Decò da 25 €/);assert.doesNotMatch(r.data.description,/cesta/);
  assert.equal((await issue('association_basket_confirm_cash',card,[7,3])).rows[0].number,r.number);
  const movement=(await db.query('select * from public.association_movements where id=$1',[r.movement_id])).rows[0];
  assert.equal(Number(movement.amount_cents),200);assert.match(movement.description,/card spesa Decò da 25 €/);
  assert.deepEqual((await db.query('select number from public.association_solidarity_numbers order by number')).rows.map(x=>x.number),[3,7]);
  await db.query("update public.association_receipts set cancelled=true,cancellation_reason='Rettifica della ricevuta',updated_by=$1 where id=$2",[actor,old]);
  assert.deepEqual((await db.query("select archived_numbers from public.association_number_campaigns where id='panettone'")).rows[0].archived_numbers,[3,7]);
 } finally { await db.close(); }
});
