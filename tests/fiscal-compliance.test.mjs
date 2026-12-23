import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {validPersonalTaxCode,fiscalReport,fiscalCsv}=require(process.env.FISCAL_TEST_BUILD+'/lib/fiscalCompliance.js');
const {GET,POST}=require(process.env.FISCAL_TEST_BUILD+'/app/api/associazione/adempimenti-fiscali/route.js');
const id='11111111-1111-4111-8111-111111111111';
const sample={id,date:'2026-12-10',account:'bank',amount_cents:101,category:'Donazioni',cancelled:false,financial:false,version:1,receipt_id:null,receipt_type:null,decision:'eligible',review_tax_code:'RSSMRA85T10A562S',reviewed_version:1,reviewed_receipt_id:null};
test('validazione CF, esclusioni, opposizione, ricevuta incoerente e modifiche successive',()=>{
 assert.ok(validPersonalTaxCode(sample.review_tax_code));
 for(const cf of ['12345678901','RSSMRA85T10A562X','', 'AAAAAAAAAAAAAAAA'])assert.equal(validPersonalTaxCode(cf),false);
 const list=[sample,{...sample,id:'2',account:'cash'},{...sample,id:'3',category:'Quote associative'},{...sample,id:'4',decision:'opposed'},{...sample,id:'5',version:2},{...sample,id:'6',receipt_id:'x',reviewed_receipt_id:'x',receipt_payment:'card',receipt_amount:999,receipt_date:sample.date},{...sample,id:'7',cancelled:true}];
 const r=fiscalReport(list);
 assert.deepEqual(r.items.map(x=>x.status),['eligible','excluded','excluded','opposed','review','review','excluded']);
 assert.equal(r.total,101);assert.equal(r.pending,2);
});
test('aggregazione centesimi e duplicati',()=>{
 const r=fiscalReport([sample,{...sample,id:'2',amount_cents:299}]);
 assert.equal(r.total,400);assert.equal(r.donors.length,1);assert.match(fiscalCsv(r.donors),/"4,00"/);
 assert.equal(fiscalReport([sample,sample]).total,0);
});
const original=global.fetch;
after(()=>{global.fetch=original});
process.env.NEXT_PUBLIC_SUPABASE_URL='https://mock.example';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY='anon';
process.env.SUPABASE_SERVICE_ROLE_KEY='secret';
process.env.ADMIN_ALLOWED_EMAIL='owner@example.org';
let role='member', calls=[];
global.fetch=async (url,init)=>{
 calls.push({url,init});
 if(url.endsWith('/auth/v1/user'))return Response.json({id,email:'other@example.org'});
 if(url.includes('association_members?'))return Response.json([{active:true,activated_at:'2026-12-01',role}]);
 if(url.includes('association_fiscal_sources?'))return Response.json([sample]);
 if(url.includes('association_fiscal_outcomes?'))return Response.json([]);
 if(url.includes('/rpc/association_fiscal_review'))return Response.json(null);
 throw Error('unexpected '+url);
};
const req=(body,query='year=2026',auth=true)=>new Request('https://mock.example/api/associazione/adempimenti-fiscali?'+query,{method:body?'POST':'GET',headers:{...(auth?{Authorization:'Bearer test'}:{}),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
test('accesso negato a soci e utenti non autenticati, nessuna query fiscale',async()=>{
 calls=[];assert.equal((await GET(req(null,'year=2026',false))).status,401);assert.equal(calls.length,0);
 for(const r of ['member','president','none']){role=r;assert.equal((await GET(req())).status,403);}
 assert.ok(!calls.some(c=>c.url.includes('association_fiscal_')));
});
test('tesoriere: prospetto, CSV con no-store, validazione e salvataggio senza alterare ricevute',async()=>{
 role='accountant';
 const response=await GET(req());assert.equal(response.status,200);assert.equal((await response.json()).total,101);
 assert.match(response.headers.get('cache-control'),/no-store/);
 const csv=await GET(req(null,'year=2026&download=csv'));assert.match(csv.headers.get('content-disposition'),/NON-TELEMATICO/);
 assert.equal((await GET(req(null,'year=2026xx'))).status,400);
 const body={action:'review',year:2026,id,version:1,receipt_id:null,decision:'eligible',tax_code:sample.review_tax_code,reason:'Verifica bonifico'};
 assert.equal((await POST(req({...body,tax_code:'bad'}))).status,400);
 assert.equal((await POST(req({...body,version:2}))).status,409);
 assert.equal((await POST(req(body))).status,200);
 assert.ok(calls.some(c=>c.url.includes('/rpc/association_fiscal_review')));
 assert.ok(!calls.some(c=>c.url.includes('/association_receipts')));
});
