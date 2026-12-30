import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {POST}=require(process.env.ACCOUNTING_TEST_BUILD+'/app/api/associazione/fundraising/route.js');
const {fundraisingDescription}=require(process.env.ACCOUNTING_TEST_BUILD+'/lib/fundraisingDescription.js');
const original=global.fetch;
after(()=>global.fetch=original);
Object.assign(process.env,{NEXT_PUBLIC_SUPABASE_URL:'https://example.test',NEXT_PUBLIC_SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'secret',ADMIN_ALLOWED_EMAIL:'owner@example.org'});
const id='00000000-0000-4000-8000-000000000001';
test('consegna mista: validazione, ruolo e invio di un’unica transazione',async()=>{
 let role='accountant',writes=[];
 global.fetch=async(url,init)=>{
  if(url.endsWith('/auth/v1/user'))return Response.json({id,email:'member@example.org'});
  if(url.includes('/association_members?'))return Response.json([{name:'Tesoriere',role,active:true,activated_at:'2026-10-20'}]);
  if(url.endsWith('/rpc/association_fundraising_sell_mixed')){writes.push(JSON.parse(init.body));return Response.json(id);}
  throw Error('Unexpected '+url);
 };
 const data={action:'sell_mixed',id,project:'Natale',panettoni:2,candele:3,panettone_amount:'40',candela_amount:'15',date:'2026-12-20',account:'cash',volunteer:'Luca'};
 const send=body=>POST(new Request('https://example.test/api/associazione/fundraising',{method:'POST',headers:{Authorization:'Bearer test','Content-Type':'application/json'},body:JSON.stringify(body)}));
 for(const changes of [{panettoni:0},{candele:1.5},{id:'invalid'},{candela_amount:'1e2'},{account:'invalid'}])
  assert.equal((await send({...data,...changes})).status,400);
 assert.equal(writes.length,0);
 assert.equal((await send(data)).status,200);
 assert.equal(writes.length,1);assert.equal(writes[0].p_panettone_amount,4000);assert.equal(writes[0].p_candela_amount,1500);
 role='member';assert.equal((await send(data)).status,403);assert.equal(writes.length,1);
});
test('descrizione automatica: singolare, plurale, prodotti e iniziativa',()=>{
 assert.equal(fundraisingDescription([{product:'panettone',quantity:1}]),'1 panettone solidale');
 assert.equal(fundraisingDescription([{product:'candela',quantity:1}],'Natale'),'Natale: 1 candela solidale');
 assert.equal(fundraisingDescription([{product:'panettone',quantity:2},{product:'candela',quantity:3}],'Natale'),'Natale: 2 panettoni solidali + 3 candele solidali');
 assert.equal(fundraisingDescription([{product:'candela',quantity:0}]),'');
});

test('rettifica inventariale: validazione, ruolo e nessun endpoint contabile',async()=>{
 let role='accountant',writes=[];
 global.fetch=async(url,init)=>{
  if(url.endsWith('/auth/v1/user'))return Response.json({id,email:'member@example.org'});
  if(url.includes('/association_members?'))return Response.json([{name:'Tesoriere',role,active:true,activated_at:'2026-10-20'}]);
  if(url.endsWith('/rpc/association_fundraising_reconcile_stock')){writes.push(JSON.parse(init.body));return Response.json(id);}
  throw Error('Unexpected '+url);
 };
 const data={action:'reconcile_stock',id,project:'Natale',product:'panettone',expected_available:2,counted:0,reason:'Conteggio fisico confermato',confirm:true};
 const send=body=>POST(new Request('https://example.test/api/associazione/fundraising',{method:'POST',headers:{Authorization:'Bearer test','Content-Type':'application/json'},body:JSON.stringify(body)}));
 for(const changes of [{counted:-1},{counted:1.5},{expected_available:-1},{reason:'breve'},{id:'invalid'},{confirm:false}])
  assert.equal((await send({...data,...changes})).status,400);
 assert.equal(writes.length,0);
 assert.equal((await send(data)).status,200);
 assert.equal(writes.length,1);assert.equal(writes[0].p_counted,0);assert.equal(writes[0].p_expected_available,2);
 role='member';assert.equal((await send(data)).status,403);assert.equal(writes.length,1);
});
