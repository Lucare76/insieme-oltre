import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import { offerTotalCents } from '../lib/numberPricing.ts';
const require=createRequire(import.meta.url);

test('la conferma invia una sola email anche in caso di ripetizione', async()=>{
 let receipt=null, sent=0, archived=null, campaignStatus='active';
 class AssociationError extends Error {constructor(message,status=400){super(message);this.status=status;}}
 const service=async(path,init={})=>{
  if(path.includes('/rpc/')) {if(!receipt) receipt={id:'00000000-0000-0000-0000-000000000002',number:1,issued_on:'2026-12-06',data:{email:'test@example.com',name:'Test',type:'fundraising'},issuer:{name:'Associazione'},amount_cents:200,mail_status:'pending',pdf_base64:null};return Response.json(receipt);}
  if(path.includes('select=pdf_base64')) return Response.json([{pdf_base64:archived}]);
  if(path.includes('mail_status=eq.pending')) {if(receipt.mail_status!=='pending')return Response.json([]);receipt.mail_status='sending';return Response.json([receipt]);}
  const data=JSON.parse(init.body); if(data.pdf_base64) archived=data.pdf_base64; if(data.mail_status) receipt.mail_status=data.mail_status; return new Response(null,{status:204});
 };
 const mods={
  '../../../lib/associationServer':{AssociationError,authorize:async()=>({id:'actor'}),jsonBody:r=>r.json(),privateHeaders:{},service,uuid:x=>typeof x==='string'},
  '../../../lib/receipts':{receiptData:b=>b},
  '../../../lib/receiptPdf':{receiptPdf:async()=>Buffer.from('pdf')},
  '../../../lib/contactMail':{contactMailConfig:()=>({apiKey:'key',from:'sender@example.com'})},
  '../../../lib/numberCampaignServer':{loadNumberCampaign:async()=>({status:campaignStatus,draw_on:'2027-01-05',draw_method:'napoli'}),requireActiveCampaign:c=>{if(c.status!=='active')throw new AssociationError('Tabellone archiviato',409);}},
  '../../../lib/numberPricing':{offerTotalCents},
  '../../../lib/solidarityTicket':{solidarityTicketMessage:()=>({subject:'Riepilogo',text:'Numeri 1, 2'})},
 };
 const source=await readFile(new URL('../app/api/numeri-solidali/route.ts',import.meta.url),'utf8');
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const exports={}; const sandbox={process:{env:{RECEIPT_ISSUER_NAME:'Associazione',RECEIPT_ISSUER_TAX_CODE:'12345678901',RECEIPT_ISSUER_ADDRESS:'Via Roma',RECEIPT_ISSUER_REPRESENTATIVE:'Presidente'}},exports,require:n=>mods[n]??require(n),Response,Request,Buffer,AbortSignal,Intl,Date,fetch:async(_url,options)=>{sent++;const body=JSON.parse(options.body);assert.equal(body.attachment.length,1);assert.match(body.textContent,/Numeri 1, 2/);return Response.json({messageId:'one'});}};
 vm.runInNewContext(code,sandbox);
 const payload={campaign:'cesta',id:'00000000-0000-0000-0000-000000000002',numbers:[1,2],amount_cents:400,confirmed:true,name:'Test',email:'test@example.com'};
 const send=()=>exports.POST(new Request('https://example.com/api/numeri-solidali',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}));
 payload.amount_cents=200; assert.equal((await send()).status,409); assert.equal(receipt,null); payload.amount_cents=400;
 assert.equal((await (await send()).json()).mail_status,'sent');
 assert.equal((await (await send()).json()).mail_status,'sent');
 assert.equal(sent,1);
 campaignStatus='archived';
 assert.equal((await send()).status,409);assert.equal(sent,1);
});
