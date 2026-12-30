import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {PGlite} from "@electric-sql/pglite";

test("rettifica a zero: nessuna vendita, incasso o ricevuta; blocco scarichi e doppie richieste",async()=>{
 const db=new PGlite(), actor="00000000-0000-0000-0000-000000000001";
 const id=n=>"00000000-0000-0000-0000-"+String(n).padStart(12,"0");
 try {
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
   create schema auth;create schema storage;
   create table auth.users(id uuid primary key);
   create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
   insert into auth.users values('${actor}'); grant usage on schema public,auth to service_role;`);
  for(const name of ["20261020095949_association_accounting.sql","20261023142050_association_receipts.sql",
   "20261109214000_association_fundraising_inventory_sales.sql","20261110050814_fundraising_backend_service_permissions.sql",
   "20261110050929_fundraising_rpc_actor_permission_fix.sql","20261202171947_fundraising_preexisting_receipt.sql",
   "20261220053745_fundraising_mixed_delivery.sql","20261230104616_fundraising_inventory_reconciliation.sql"])
   await db.exec(await readFile(new URL("../supabase/migrations/"+name,import.meta.url),"utf8"));
  await db.exec("alter table public.association_movements add column financial boolean default false");
  const rpc="public.association_fundraising_reconcile_stock(uuid,text,text,integer,integer,text,uuid)";
  for(const role of ["anon","authenticated"]){
   assert.equal((await db.query("select has_function_privilege($1,$2,'execute') allowed",[role,rpc])).rows[0].allowed,false);
   assert.equal((await db.query("select has_table_privilege($1,'public.association_fundraising_inventory_adjustments','select') allowed",[role])).rows[0].allowed,false);
  }
  await db.exec("set role service_role");
  const stock=(p,n)=>db.query("select public.association_fundraising_stock_set('Natale',$1,$2,$3)",[p,n,actor]);
  const sell=(qty)=>db.query("select public.association_fundraising_sell('Natale','panettone',$1,$2,'Luca','2026-12-30','cash',$3)",[qty,qty*2000,actor]);
  const adjust=(n,before,counted,reason="Conteggio fisico confermato")=>db.query("select public.association_fundraising_reconcile_stock($1,'Natale','panettone',$2,$3,$4,$5)",[id(n),before,counted,reason,actor]);
  const balance=async()=>(await db.query(`select total_units,inventory_adjustment_units,
   (select coalesce(sum(quantity),0)::int from public.association_fundraising_sales where product='panettone' and cancelled_at is null) delivered
   from public.association_fundraising_stock where product='panettone'`)).rows[0];
  const accounting=async()=>(await db.query(`select (select count(*)::int from public.association_movements) movements,
   (select coalesce(sum(amount_cents),0)::int from public.association_movements where not cancelled) income,
   (select count(*)::int from public.association_receipts) receipts,
   (select count(*)::int from public.association_fundraising_sales) sales`)).rows[0];
  await stock("panettone",6);await stock("candela",10);await sell(4);
  await db.query("insert into public.association_movements(id,date,kind,amount_cents,account,category,project,description,created_by,updated_by) values($1,'2026-12-30','income',2000,'cash','Raccolta fondi','Natale','1 panettone',$2,$2)",[id(8),actor]);
  const data={type:"fundraising",name:"Persona esempio",tax_code:"",address:"",email:"",description:"1 panettone",payment:"cash",reference:""};
  const issuer={name:"Associazione",tax_code:"12345678901",address:"Via esempio",representative:"Presidente"};
  await db.query("select public.association_issue_receipt($1,$2,1,$3,$4::jsonb,$5::jsonb)",[id(9),id(8),actor,JSON.stringify(data),JSON.stringify(issuer)]);
  const old=await accounting();
  await adjust(2,2,0);await adjust(2,2,0);
  assert.deepEqual(await balance(),{total_units:6,inventory_adjustment_units:-2,delivered:4});
  assert.deepEqual(await accounting(),old);
  assert.deepEqual((await db.query("select before_units,counted_units,delta_units from public.association_fundraising_inventory_adjustments")).rows,[{before_units:2,counted_units:0,delta_units:-2}]);
  await assert.rejects(()=>adjust(3,2,0),/Giacenza modificata/);
  await assert.rejects(()=>adjust(2,2,1),/già utilizzata/);
  await assert.rejects(()=>sell(1),/disponibilita insufficiente/i);
  await assert.rejects(()=>db.query("select public.association_fundraising_sell_mixed($1,'Natale',1,1,2000,500,'Luca','2026-12-30','cash',$2)",[id(4),actor]),/Disponibilità insufficiente/);
  await assert.rejects(()=>db.query("select public.association_fundraising_use_receipt($1,$2,'Natale','panettone',1,2000,'Luca','2026-12-30',$3,false)",[id(10),id(9),actor]),/Disponibilità insufficiente/);
  await assert.rejects(()=>stock("panettone",5),/stock inferiore/);
  assert.deepEqual(await accounting(),old);
  // Un nuovo carico aumenta la giacenza senza perdere la rettifica precedente.
  await stock("panettone",7);
  assert.deepEqual(await balance(),{total_units:7,inventory_adjustment_units:-2,delivered:4});
  await sell(1);
  assert.deepEqual(await balance(),{total_units:7,inventory_adjustment_units:-2,delivered:5});
  // Un conteggio positivo successivo è a sua volta tracciabile.
  await adjust(5,0,1);
  assert.deepEqual(await balance(),{total_units:7,inventory_adjustment_units:-1,delivered:5});
  const old2=await accounting();
  await adjust(6,1,1);
  assert.deepEqual(await accounting(),old2);
  assert.equal((await db.query("select count(*)::int n from public.association_fundraising_inventory_adjustments")).rows[0].n,2);
 } finally {await db.close();}
});
