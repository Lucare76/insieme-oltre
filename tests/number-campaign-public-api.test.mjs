import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import ts from 'typescript';
class AssociationError extends Error {constructor(message,status=400){super(message);this.status=status;}}
const archived={id:'panettone',status:'archived',winner_name:'Rosario Regine',archived_numbers:[3,7]};
const active={id:'cesta',status:'active',prize_value_cents:2500,draw_on:'2027-01-05',draw_method:'napoli'};
async function load(path,mods){
 const source=await readFile(new URL('../'+path,import.meta.url),'utf8');
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const exports={};vm.runInNewContext(code,{exports,require:n=>{if(!(n in mods))throw Error('Missing mock '+n);return mods[n];},Response,Request,URL});return exports;
}
test('la disponibilità pubblica usa lo snapshot archiviato, senza dati dei partecipanti',async()=>{
 const mods={
  '../../../lib/associationServer':{AssociationError,privateHeaders:{},service:async()=>Response.json([{number:7}])},
  '../../../lib/receipts':{},'../../../lib/receiptPdf':{},'../../../lib/contactMail':{},'../../../lib/solidarityTicket':{},'../../../lib/numberPricing':{},
  '../../../lib/numberCampaignServer':{loadNumberCampaign:async id=>id==='panettone'?archived:active},
 };
 const {GET}=await load('app/api/numeri-solidali/route.ts',mods);
 const res=await GET(new Request('https://site.test/api/numeri-solidali'));assert.equal(res.status,200);
 const body=await res.json();assert.deepEqual(body.assigned,[3,7]);assert.equal(body.campaign.winner_name,'Rosario Regine');
 assert.ok(!JSON.stringify(body).includes('email'));assert.ok(!JSON.stringify(body).includes('receipt_id'));
 assert.equal((await GET(new Request('https://site.test/api/numeri-solidali?campaign=invalid'))).status,400);
});
test('un tabellone archiviato non pubblica più annunci; quello attivo conserva il canale',async()=>{
 let broadcasts=0;
 const mods={
  '../../../../lib/associationServer':{AssociationError,authorize:async()=>({id:'actor'}),jsonBody:r=>r.json(),privateHeaders:{},uuid:()=>true,service:async path=>{assert.match(path,/display-cesta/);broadcasts++;return Response.json({});}},
  '../../../../lib/numberCampaignServer':{loadNumberCampaign:async id=>id==='panettone'?archived:active,requireActiveCampaign:c=>{if(c.status!=='active')throw new AssociationError('Tabellone archiviato',409);}},
 };
 const {POST}=await load('app/api/numeri-solidali/annuncio/route.ts',mods);
 const send=campaign=>POST(new Request('https://site.test/api/numeri-solidali/annuncio',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:'event',campaign,number:9})}));
 assert.equal((await send('panettone')).status,409);assert.equal(broadcasts,0);
 assert.equal((await send('cesta')).status,200);assert.equal(broadcasts,1);
});
