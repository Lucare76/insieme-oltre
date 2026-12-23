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
let role='member', calls=[], sources=[sample];
global.fetch=async (url,init)=>{
 calls.push({url,init});
 if(url.endsWith('/auth/v1/user'))return Response.json({id,email:'other@example.org'});
 if(url.includes('association_members?'))return Response.json([{active:true,activated_at:'2026-12-01',role}]);
 if(url.includes('association_fiscal_sources?'))return Response.json(sources);
 if(url.includes('association_fiscal_outcomes?'))return Response.json([]);
 if(url.endsWith("/association_fiscal_outcomes")&&init?.method==="POST")return Response.json(null);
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

const { fiscalEon00, EON00_ISSUER, eonEuro }=require(process.env.FISCAL_TEST_BUILD+'/lib/fiscalEon00.js');
const opts={year:2026,issuer:EON00_ISSUER,email:'test@example.org',donors:[{tax_code:sample.review_tax_code,amount_cents:149},{tax_code:sample.review_tax_code,amount_cents:101}],refunds:[{tax_code:sample.review_tax_code,original_year:2025,amount_cents:250}]};
test('EON00: byte e posizioni ufficiali, aggregazione, arrotondamento, record 0/1/2/9',()=>{
 const raw=fiscalEon00(opts);const records=raw.match(/.{1798}\r\n/g);assert.equal(Buffer.byteLength(raw,'utf8'),7200);assert.equal(records.length,4);
 const [h,d,r,t]=records;assert.equal(h.slice(0,7),'0EON000');assert.equal(h.slice(7,24),' '.repeat(17));assert.equal(h.slice(24,35),EON00_ISSUER.taxCode);assert.equal(h.slice(35,95).trim(),EON00_ISSUER.name);assert.equal(h.slice(95,135).trim(),EON00_ISSUER.city);assert.equal(h.slice(135,144),'NA  42026');assert.equal(h.slice(144,161),' '.repeat(17));assert.equal(h.slice(161,261).trim(),opts.email);assert.equal(h.slice(261,1797),' '.repeat(1536));assert.equal(t,'9'+h.slice(1));assert.equal(d.slice(0,26),'1'+sample.review_tax_code+'000000003');assert.equal(r.slice(0,30),'2'+sample.review_tax_code+'2025000000003');
 for(const row of records)assert.equal(row.slice(-3),'A\r\n');
 assert.equal(eonEuro(149),1);assert.equal(eonEuro(150),2);
});
test('EON00: sostituzione/annullamento, intermediario e rifiuto dati malformati',()=>{
 const protocol='12345678901234567';const sub=fiscalEon00({...opts,mode:'1',protocol,intermediary:{taxCode:sample.review_tax_code,commitment:'1'}});
 assert.equal(sub.slice(6,24),'1'+protocol);assert.equal(sub.slice(144,161),sample.review_tax_code+'1');
 const cancel=fiscalEon00({...opts,mode:'2',protocol,donors:[],refunds:[]});assert.equal(cancel.length,3600);assert.equal(cancel[1800],'9');
 for(const change of [{mode:'2',protocol},{mode:'1',protocol:'invalid'},{email:'a\n@b.it'},{issuer:{...opts.issuer,taxCode:'00000000000'}},{donors:[{tax_code:'wrong',amount_cents:100}]},{donors:[{tax_code:sample.review_tax_code,amount_cents:49}]},{refunds:[{...opts.refunds[0],original_year:2027}]},{donors:[],refunds:[]}])assert.throws(()=>fiscalEon00({...opts,...change}));
});
test('EON00 API: accesso, conferma, annualità chiusa, download privato senza scritture',async(t)=>{
 role='accountant';const body={action:'eon00',year:2026,confirmed:true,email:'test@example.org',refunds:[]};
 assert.equal((await POST(req(body,'year=2026',false))).status,401);
 t.mock.timers.enable({apis:['Date'],now:new Date('2027-01-03T12:00:00Z')});
 assert.equal((await POST(req({...body,year:2027}))).status,400);
 assert.equal((await POST(req({...body,confirmed:false}))).status,400);
 calls=[];const response=await POST(req(body));assert.equal(response.status,200);assert.match(response.headers.get('cache-control'),/no-store/);assert.match(response.headers.get('content-disposition'),/EON00-2026-DA-CONTROLLARE/);assert.equal((await response.arrayBuffer()).byteLength,5400);assert.ok(!calls.some(c=>c.init?.method==='POST'));
 assert.equal((await POST(req({...body,refunds:[{tax_code:'bad',amount_cents:100,original_year:2025}]}))).status,400);
});

test('archivio manuale: acquisizione di sole restituzioni richiede conferma esplicita',async(t)=>{
 role='accountant';sources=[];t.mock.timers.enable({apis:['Date'],now:new Date('2027-01-03T12:00:00Z')});
 try{const body={action:'outcome',year:2026,status:'accepted',protocol:'12345678901234567',note:'Ricevuta ufficiale esterna',confirmed:true};
 assert.equal((await POST(req(body))).status,409);assert.equal((await POST(req({...body,refunds_only:true}))).status,200);
 }finally{sources=[sample];}
});
