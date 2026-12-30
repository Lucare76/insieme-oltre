// Avviare con PGLITE_MODULE come per receipts-db.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
test("Ricevuta mista: un numero, due movimenti, quota fiscale separata", {skip:!process.env.PGLITE_MODULE}, async () => {
  const {PGlite}=await import(process.env.PGLITE_MODULE);
  const db=new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
      create schema auth;create schema storage;
      create table auth.users(id uuid primary key);
      create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
      insert into auth.users values('00000000-0000-0000-0000-000000000001');
      grant usage on schema public,auth to service_role;`);
    for (const file of ["20261020095949_association_accounting.sql","20261023142050_association_receipts.sql","20261023162320_receipt_with_income.sql"])
      await db.exec(await readFile(new URL("../supabase/migrations/"+file,import.meta.url),"utf8"));
    // La colonna esiste già nel DB reale (anticipazioni/rimborsi).
    await db.exec("alter table public.association_movements add column if not exists financial boolean not null default false");
    for (const file of ["20261223110000_fiscal_compliance.sql","20261230160252_association_mixed_receipt.sql"])
      await db.exec(await readFile(new URL("../supabase/migrations/"+file,import.meta.url),"utf8"));
    const actor="00000000-0000-0000-0000-000000000001";
    const id="00000000-0000-0000-0000-000000000002";
    await db.exec("set role service_role");
    const sale=(await db.query("select * from public.association_save_movement(null,null,$1,$2::jsonb,null)",[actor,JSON.stringify({date:"2026-10-20",kind:"income",amount_cents:4000,account:"bank",category:"Raccolta fondi",project:"Natale",description:"2 panettoni",private_note:""})])).rows[0];
    const data={type:"fundraising",payment:"bank_transfer",name:"Mario Rossi",description:"2 panettoni",donation_amount_cents:1000};
    const issue=(requestId=id,donationId=null,version=null)=>db.query("select * from public.association_issue_mixed_receipt($1,$2,$3,$4,$5::jsonb,'{}',$6,$7)",[requestId,sale.id,sale.version,actor,JSON.stringify(data),donationId,version]);
    const receipt=(await issue()).rows[0];
    assert.equal(Number(receipt.amount_cents),5000);
    assert.ok(receipt.donation_movement_id);
    assert.equal((await issue()).rows[0].number,receipt.number);
    const rows=(await db.query("select category,amount_cents,receipt_type,receipt_amount,receipt_id from public.association_fiscal_sources order by category")).rows;
    assert.equal(rows.length,2);
    assert.deepEqual(rows.map(x=>[x.category,Number(x.amount_cents),x.receipt_type,Number(x.receipt_amount),x.receipt_id]),[
      ["Donazioni",1000,"donation",1000,id],["Raccolta fondi",4000,"fundraising",4000,id],
    ]);
    await assert.rejects(()=>db.query("select * from public.association_issue_receipt($1,$2,1,$3,'{}','{}')",["00000000-0000-0000-0000-000000000003",receipt.donation_movement_id,actor]),/receipt already issued/);
    await assert.rejects(()=>db.query("update public.association_movements set amount_cents=2000 where id=$1",[receipt.donation_movement_id]),/cancel receipt first/);
    await db.query("update public.association_receipts set cancelled=true,cancellation_reason='Correzione dati anagrafici' where id=$1",[id]);
    const replacement=(await issue("00000000-0000-0000-0000-000000000004",receipt.donation_movement_id,1)).rows[0];
    assert.equal(replacement.donation_movement_id,receipt.donation_movement_id);
    assert.equal(Number((await db.query("select count(*) from public.association_movements")).rows[0].count),2);
  } finally {await db.close();}
});
