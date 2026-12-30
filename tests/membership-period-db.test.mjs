import test from "node:test";
import assert from "node:assert/strict";
import {PGlite} from "@electric-sql/pglite";
import {readFileSync} from "node:fs";
test("migrazione 2026/27: quota esistente, chiave unica e scadenza", async()=>{
 const db=new PGlite();
 try {
  await db.exec(`create role anon;create role authenticated;create role service_role;
   create table public.association_register_people(id uuid primary key,register_kind text,full_name text,admitted_on date,ended_on date);
   create table public.association_movements(id uuid primary key default gen_random_uuid(),date date,kind text,amount_cents bigint,account text,category text,project text,description text,private_note text,created_by uuid,updated_by uuid);
   create table public.association_membership_fees(id uuid primary key default gen_random_uuid(),person_id uuid,fee_year integer,movement_id uuid,amount_cents bigint,paid_on date,payment_account text,created_by uuid,cancelled boolean default false);
   create unique index active_year on public.association_membership_fees(person_id,fee_year) where not cancelled;
   create table public.association_fee_reminder_settings(fee_year integer primary key,due_on date,enabled boolean,updated_at timestamptz, constraint association_fee_reminder_due_year check(extract(year from due_on)::integer=fee_year));
   create table public.association_fee_reminder_deliveries(fee_year integer);
   insert into public.association_fee_reminder_settings values(2026,'2026-12-31',true,now());
   insert into public.association_register_people values
   ('11111111-1111-4111-8111-111111111111','soci','Mario Rossi','2026-10-17',null),
   ('22222222-2222-4222-8222-222222222222','soci','Anna Rossi','2026-10-17',null);
   insert into public.association_membership_fees(person_id,fee_year,amount_cents,paid_on) values('11111111-1111-4111-8111-111111111111',2026,2000,'2026-11-07');`);
  await db.exec(readFileSync(new URL("../supabase/migrations/20261230160256_membership_period_2026_2027.sql",import.meta.url),"utf8"));
  const cfg=(await db.query("select fee_year,due_on::text,enabled from public.association_fee_reminder_settings")).rows[0];
  assert.deepEqual(cfg,{fee_year:2026,due_on:"2027-12-31",enabled:true});
  await assert.rejects(db.exec("insert into public.association_fee_reminder_settings values(2027,'2027-12-31',true,now())"));
  await assert.rejects(db.exec("update public.association_fee_reminder_settings set due_on='2028-01-01' where fee_year=2026"));
  const args=(person,year)=>[person,year,2000,"2026-11-07","bank","33333333-3333-4333-8333-333333333333"];
  const issue=(person,year)=>db.query("select public.association_record_membership_fee($1,$2,$3,$4,$5,$6)",args(person,year));
  await assert.rejects(issue("11111111-1111-4111-8111-111111111111",2027),/quota associativa gia registrata/);
  await issue("22222222-2222-4222-8222-222222222222",2027);
  const fees=(await db.query("select fee_year,count(*)::int as n from public.association_membership_fees group by fee_year")).rows;
  assert.deepEqual(fees,[{fee_year:2026,n:2}]);
  const movement=(await db.query("select date::text,description from public.association_movements")).rows[0];
  assert.equal(movement.date,"2026-11-07");
  assert.match(movement.description,/2026\/27/);
  await assert.rejects(issue("22222222-2222-4222-8222-222222222222",2026),/quota associativa gia registrata/);
  assert.equal((await db.query("select count(*)::int n from public.association_movements")).rows[0].n,1);
 } finally {await db.close();}
});
