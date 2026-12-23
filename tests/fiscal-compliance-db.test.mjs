import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
test('migrazione isolata, RLS, revisione e opposizione',async()=>{
 const db=new PGlite();
 try{
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create schema auth;create table auth.users(id uuid primary key);insert into auth.users values ('11111111-1111-4111-8111-111111111111');
 create table association_movements(id uuid primary key,date date,amount_cents bigint,account text,category text,description text,cancelled boolean,financial boolean,version integer,kind text);
 create table association_receipts(id uuid primary key,movement_id uuid references association_movements(id),number integer,data jsonb,amount_cents bigint,payment_date date,cancelled boolean);
 create table association_audit(entity text,entity_id uuid,actor_id uuid,action text,before_data jsonb,after_data jsonb);
 grant select on association_movements,association_receipts to service_role;grant insert on association_audit to service_role;
 insert into association_movements values('22222222-2222-4222-8222-222222222222','2026-12-10',100,'bank','Donazioni','test',false,false,1,'income');`);
 await db.exec(readFileSync(new URL('../supabase/migrations/20261223110000_fiscal_compliance.sql',import.meta.url),'utf8'));
 await db.exec('set role authenticated');
 await assert.rejects(db.query('select * from association_fiscal_sources'),/permission denied/);
 await assert.rejects(db.query('select * from association_fiscal_reviews'),/permission denied/);
 await db.exec('reset role;set role service_role');
 const review=(decision,version=1)=>db.query(`select association_fiscal_review('22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','${decision}',null,'documentata',${version},null)`);
 await review('opposed');await assert.rejects(review('eligible',2),/Dati variati/);
 assert.equal((await db.query('select decision from association_fiscal_sources')).rows[0].decision,'opposed');
 await assert.rejects(db.query('delete from association_fiscal_reviews'),/permission denied/);
 await assert.rejects(db.query("insert into association_fiscal_outcomes(tax_year,status,protocol,note,snapshot,recorded_by) values (2199,'accepted','123','test esito','[]','11111111-1111-4111-8111-111111111111')"),/Annualità non chiusa/);
 await db.exec('reset role;set role anon');
 await assert.rejects(db.query('select * from association_fiscal_outcomes'),/permission denied/);
 }finally{await db.close();}
});
