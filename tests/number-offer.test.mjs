import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { euro, offerTotalCents } from '../lib/numberPricing.ts';

const sql=name=>readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8');
const OFFER='20261227160000_number_offer_christmas_box.sql';
const actor='00000000-0000-0000-0000-000000000001', id=n=>'00000000-0000-0000-0000-'+String(n+100).padStart(12,'0');
async function database(){
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
  create schema auth;create schema storage;create table auth.users(id uuid primary key);
  create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
  insert into auth.users values('${actor}');grant usage on schema public,auth to service_role;`);
 for(const f of ['20261020095949_association_accounting.sql','20261023142050_association_receipts.sql','20261023162320_receipt_with_income.sql',
  '20261206183228_solidarity_numbers.sql','20261217101500_basket_solidarity_numbers.sql','20261223093748_archive_panettone_deco_card.sql']) await db.exec(await sql(f));
 return db;
}
const args=(key,ns,cents)=>[key,actor,ns,JSON.stringify({type:'fundraising',payment:'cash',name:'Prova'}),JSON.stringify({name:'Associazione'}),...(cents===undefined?[]:[cents])];
const offer=(db,key,ns,cents)=>db.query('select * from public.association_basket_confirm_offer($1,$2,$3,$4::jsonb,$5::jsonb,$6)',args(key,ns,cents));

test('2 € a numero, 5 € ogni tre numeri',()=>{
 assert.deepEqual([0,1,2,3,4,5,6,7,9,90].map(offerTotalCents),[0,200,400,500,700,900,1000,1200,1500,15000]);
 assert.equal(euro(700),'7,00 €');
});
test('ricevuta e contabilità registrano il prezzo dell’offerta, uguale a quello del sito',async()=>{
 const db=await database();
 try{
  await db.exec(await sql(OFFER)); await db.exec('set role service_role');
  let next=1;
  for(const count of [1,2,3,4,5,6]){
   const ns=Array.from({length:count},()=>next++);
   const r=(await offer(db,id(count),ns,offerTotalCents(count))).rows[0];
   assert.equal(Number(r.amount_cents),offerTotalCents(count)); assert.match(r.data.description,/scatola natalizia/);
   const m=(await db.query('select amount_cents from public.association_movements where id=$1',[r.movement_id])).rows[0];
   assert.equal(Number(m.amount_cents),offerTotalCents(count));
   assert.equal((await offer(db,id(count),ns,offerTotalCents(count))).rows[0].number,r.number);
  }
  await assert.rejects(()=>offer(db,id(50),[80,81,82],300),/prezzo è stato aggiornato/);
  await assert.rejects(()=>offer(db,id(51),[80],null),/prezzo è stato aggiornato/);
  await assert.rejects(()=>offer(db,id(52),[1],200),/già stati assegnati/);
  assert.equal((await db.query('select count(*)::int n from public.association_receipts')).rows[0].n,6);
  await assert.rejects(()=>db.query('select public.association_basket_confirm_cash($1,$2,$3,$4::jsonb,$5::jsonb)',args(id(53),[85])),/does not exist/);
  assert.match((await db.query("select prize from public.association_number_campaigns where id='cesta'")).rows[0].prize,/scatola con prodotti natalizi/);
  await db.exec('reset role;set role anon'); await assert.rejects(()=>offer(db,id(54),[86],200),/permission denied/);
 }finally{await db.close();}
});
test('la modifica si ferma se qualcuno ha già pagato con il vecchio prezzo',async()=>{
 const db=await database();
 try{
  await db.exec('set role service_role'); await db.query('select public.association_basket_confirm_cash($1,$2,$3,$4::jsonb,$5::jsonb)',args(id(1),[7])); await db.exec('reset role');
  await assert.rejects(async()=>db.exec('begin;'+await sql(OFFER)+'commit;'),/già assegnazioni/); await db.exec('rollback');
 }finally{await db.close();}
});
