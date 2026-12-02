import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("ricevuta preesistente: collegamenti parziali, rettifiche e annullamenti sicuri",async()=>{
 const db=new PGlite();
 await db.exec(`
 create role anon; create role authenticated; create role service_role;
 create table public.association_fundraising_stock(project text,product text,total_units integer,min_price_cents integer, primary key(project,product));
 create table public.association_movements(id uuid primary key,kind text,amount_cents bigint,account text,category text default 'Raccolta fondi',cancelled boolean default false,financial boolean default false,updated_by uuid,cancellation_reason text);
 create table public.association_receipts(id uuid primary key,number integer,movement_id uuid,amount_cents bigint,cancelled boolean default false,data jsonb);
 create table public.association_fundraising_sales(id uuid primary key,project text,product text,quantity integer,amount_cents bigint,volunteer text,sale_date date,account text,movement_id uuid not null unique,created_by uuid,cancelled_at timestamptz,cancelled_by uuid);
 create table public.association_audit(entity text,entity_id uuid,actor_id uuid,action text,reason text,before_data jsonb,after_data jsonb);
 insert into public.association_fundraising_stock values ('Natale','panettone',20,2000),('Natale','candela',20,500);
 insert into public.association_movements(id,kind,amount_cents,account) values
 ('00000000-0000-0000-0000-000000000001','income',5000,'cash'),
 ('00000000-0000-0000-0000-000000000002','income',4000,'cash');
 insert into public.association_receipts values ('00000000-0000-0000-0000-000000000003',5,'00000000-0000-0000-0000-000000000001',5000,false,'{"type":"fundraising"}');
 insert into public.association_fundraising_sales values ('00000000-0000-0000-0000-000000000004','Natale','panettone',2,4000,'Luca','2026-12-02','cash','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000099',null,null);
 create function public.protect_sale_movement() returns trigger language plpgsql as $$
 begin
  if exists(select 1 from public.association_fundraising_sales where movement_id=old.id)
   and new.cancelled is distinct from old.cancelled
   and current_setting('app.fundraising_cancel',true) is distinct from 'yes'
  then raise exception 'gestire le consegne dalla sezione raccolte fondi'; end if;
  return new;
 end $$;
 create trigger protect_sale_movement before update on public.association_movements for each row execute function public.protect_sale_movement();
 `);
 await db.exec(await readFile(new URL("../supabase/migrations/20261202171947_fundraising_preexisting_receipt.sql",import.meta.url),"utf8"));
 const fn="public.association_fundraising_use_receipt(uuid,uuid,text,text,integer,bigint,text,date,uuid,boolean)";
 for(const role of ["anon","authenticated"]){
  const permissions=await db.query("select has_function_privilege($1,$2,'execute') as allowed",[role,fn]);
  assert.equal(permissions.rows[0].allowed,false);
 }
 const actor="00000000-0000-0000-0000-000000000099",sale="00000000-0000-0000-0000-000000000004",receipt="00000000-0000-0000-0000-000000000003";
 const call=async(id,prod,qty,amount,reconcile=false)=>db.query("select public.association_fundraising_use_receipt($1,$2,'Natale',$3,$4,$5,'Luca','2026-12-02',$6,$7)",[id,receipt,prod,qty,amount,actor,reconcile]);
 await call(sale,"panettone",2,4000,true);
 let r=await db.query("select m.cancelled,s.existing_income,s.movement_id from public.association_movements m,public.association_fundraising_sales s where m.id='00000000-0000-0000-0000-000000000002' and s.id=$1",[sale]);
 assert.equal(r.rows[0].cancelled,true);assert.equal(r.rows[0].existing_income,true);assert.equal(r.rows[0].movement_id,"00000000-0000-0000-0000-000000000001");
 r=await db.query("select sum(amount_cents)::int as active from public.association_movements where not cancelled");
 assert.equal(r.rows[0].active,5000);
 r=await db.query("select sum(quantity)::int as delivered from public.association_fundraising_sales where cancelled_at is null");
 assert.equal(r.rows[0].delivered,2);
 await call(sale,"panettone",2,4000,true);
 await assert.rejects(()=>db.query("update public.association_receipts set cancelled=true where id=$1",[receipt]));
 await db.exec("grant select,update on public.association_receipts to service_role; grant select on public.association_fundraising_sales to service_role; set role service_role");
 await db.query("update public.association_receipts set cancelled=false where id=$1",[receipt]);
 await assert.rejects(()=>db.query("update public.association_receipts set cancelled=true where id=$1",[receipt]));
 await db.exec("reset role");
 await assert.rejects(()=>call("00000000-0000-0000-0000-000000000005","panettone",2,4000));
 await assert.rejects(()=>call("00000000-0000-0000-0000-000000000006","candela",3,1500));
 const candle="00000000-0000-0000-0000-000000000007";
 await call(candle,"candela",2,1000);
 await db.query("select public.association_fundraising_cancel($1,$2,$3)",[candle,actor,"Errore di inserimento"]);
 r=await db.query("select cancelled from public.association_movements where id='00000000-0000-0000-0000-000000000001'");
 assert.equal(r.rows[0].cancelled,false);
 await db.close();
});
