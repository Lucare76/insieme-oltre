import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {PGlite} from "@electric-sql/pglite";

test("consegna mista: unico incasso, doppio scarico, ricevuta unica, rollback e idempotenza", async () => {
 const db=new PGlite();
 try {
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
   create schema auth;create schema storage;
   create table auth.users(id uuid primary key);
   create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
   insert into auth.users values('00000000-0000-0000-0000-000000000001');
   grant usage on schema public,auth to service_role;`);
  for(const name of ["20261020095949_association_accounting.sql","20261023142050_association_receipts.sql",
   "20261109214000_association_fundraising_inventory_sales.sql","20261110050814_fundraising_backend_service_permissions.sql",
   "20261110050929_fundraising_rpc_actor_permission_fix.sql","20261202171947_fundraising_preexisting_receipt.sql",
   "20261220053745_fundraising_mixed_delivery.sql"])
   await db.exec(await readFile(new URL("../supabase/migrations/"+name,import.meta.url),"utf8"));
  await db.exec("alter table public.association_movements add column financial boolean default false");
  const actor="00000000-0000-0000-0000-000000000001",id="00000000-0000-0000-0000-000000000002";
  const rpc="public.association_fundraising_sell_mixed(uuid,text,integer,integer,bigint,bigint,text,date,text,uuid)";
  for(const role of ["anon","authenticated"])
   assert.equal((await db.query("select has_function_privilege($1,$2,'execute') as allowed",[role,rpc])).rows[0].allowed,false);
  await db.exec("set role service_role");
  for(const product of ["panettone","candela"])
   await db.query("select public.association_fundraising_stock_set('Natale',$1,10,$2)",[product,actor]);
  const sell=(request=id,qty=2)=>db.query("select public.association_fundraising_sell_mixed($1,'Natale',$2,3,$3,1500,'Luca','2026-12-20','cash',$4)",[request,qty,qty*2000,actor]);
  await sell();await sell();
  let m=(await db.query("select * from public.association_movements where id=$1",[id])).rows[0];
  assert.equal(Number(m.amount_cents),5500);
  assert.equal(m.description,"2 panettoni solidali + 3 candele solidali");
  assert.equal((await db.query("select count(*)::int as n from public.association_movements")).rows[0].n,1);
  const lines=(await db.query("select * from public.association_fundraising_sales where movement_id=$1 order by product",[id])).rows;
  assert.deepEqual(lines.map(x=>[x.product,x.quantity,Number(x.amount_cents)]),[["candela",3,1500],["panettone",2,4000]]);
  await assert.rejects(()=>sell(id,3),/già utilizzata/);
  await assert.rejects(()=>sell("00000000-0000-0000-0000-000000000003",9),/Disponibilità insufficiente/);
  assert.equal((await db.query("select count(*)::int as n from public.association_movements")).rows[0].n,1);
  const data={type:"fundraising",name:"Persona esempio",tax_code:"",address:"",email:"esempio@example.org",description:"Natale: 2 panettoni solidali + 3 candele solidali",payment:"cash",reference:""};
  const issuer={name:"Associazione",tax_code:"12345678901",address:"Via esempio",representative:"Presidente"};
  await db.query("select public.association_issue_receipt($1,$2,1,$3,$4::jsonb,$5::jsonb)",[
   "00000000-0000-0000-0000-000000000004",id,actor,JSON.stringify(data),JSON.stringify(issuer)]);
  const receipt=(await db.query("select amount_cents,data from public.association_receipts")).rows[0];
  assert.equal(Number(receipt.amount_cents),5500);assert.equal(receipt.data.description,data.description);
  await assert.rejects(()=>db.query("select public.association_fundraising_cancel($1,$2,'Errore di inserimento')",[lines[0].id,actor]));
  assert.equal((await db.query("select count(*)::int as n from public.association_fundraising_sales where cancelled_at is null")).rows[0].n,2);
  await db.exec("reset role");
  await db.query("update public.association_receipts set cancelled=true,cancellation_reason='Errore del versante',updated_by=$1",[actor]);
  await db.exec("set role service_role");
  await db.query("select public.association_fundraising_cancel($1,$2,'Errore di inserimento')",[lines[0].id,actor]);
  assert.equal((await db.query("select count(*)::int as n from public.association_fundraising_sales where cancelled_at is null")).rows[0].n,0);
  assert.equal((await db.query("select cancelled from public.association_movements where id=$1",[id])).rows[0].cancelled,true);
  // La vecchia consegna singola continua a funzionare e può essere annullata.
  const single=(await db.query("select public.association_fundraising_sell('Natale','panettone',1,2000,'Luca','2026-12-20','cash',$1) as id",[actor])).rows[0].id;
  await db.query("select public.association_fundraising_cancel($1,$2,'Errore di inserimento')",[single,actor]);
 } finally {await db.close();}
});
