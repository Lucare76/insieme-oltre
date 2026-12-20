import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {GET}=require(process.env.ACCOUNTING_TEST_BUILD+'/app/api/associazione/[...path]/route.js');
process.env.NEXT_PUBLIC_SUPABASE_URL='https://example.test';process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY='anon';process.env.SUPABASE_SERVICE_ROLE_KEY='secret';process.env.ADMIN_ALLOWED_EMAIL='owner@example.com';
const original=global.fetch;
after(()=>global.fetch=original);
test('la raccolta della consegna classifica il movimento senza cambiare la dicitura storica',async()=>{
 global.fetch=async url=>{
  if(url.endsWith('/auth/v1/user'))return Response.json({id:'00000000-0000-4000-8000-000000000001',email:'owner@example.com'});
  if(url.includes('/association_movements?'))return Response.json([{id:'m1',project:'NATALE 2026'},{id:'m2',project:'ALTRO'}]);
  if(url.includes('/association_fundraising_sales?'))return Response.json([
   {movement_id:'m1',project:'Natale Solidale 2026',product:'panettone',quantity:2},
   {movement_id:'m1',project:'Natale Solidale 2026',product:'candela',quantity:3},
  ]);
  throw Error('Unexpected '+url);
 };
 const r=await GET(new Request('https://example.test/api/associazione/movements',{headers:{Authorization:'Bearer test'}}),{params:Promise.resolve({path:['movements']})});
 assert.equal(r.status,200);const data=await r.json();
 assert.equal(data.items[0].project,'NATALE 2026');assert.equal(data.items[0].fundraising_project,'Natale Solidale 2026');
 assert.equal(data.items[1].fundraising_project,undefined);
 assert.equal(data.items[0].fundraising_description,'Natale Solidale 2026: 2 panettoni solidali + 3 candele solidali');
});
