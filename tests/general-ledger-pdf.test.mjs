import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const require=createRequire(import.meta.url);
const {generalLedgerPdf}=require(process.env.LEDGER_PDF_TEST_BUILD+'/generalLedgerPdf.js');
const base={description:'Test contributo',project:'Natale',category:'Raccolta fondi',cancelled:false,account:'cash',date:'2026-01-03'};
test('PDF separa incassi, uscite, giroconti e saldi iniziali senza ripetere gli annullati',async()=>{
 const entries=[{...base,id:'a',kind:'opening',amount_cents:5000}, {...base,id:'b',kind:'income',amount_cents:2000,financial:true}, {...base,id:'c',kind:'expense',amount_cents:1000}, {...base,id:'d',kind:'transfer',amount_cents:500}, {...base,id:'e',kind:'income',amount_cents:99900,cancelled:true}];
 const bytes=await generalLedgerPdf(entries,'2026',readFileSync('public/insieme-oltre-logo.png'));
 assert.equal(Buffer.from(bytes).subarray(0,4).toString(),'%PDF');
 const file=join(mkdtempSync(join(tmpdir(),'ledger-pdf-')),'mastro.pdf');writeFileSync(file,bytes);
 const text=execFileSync('pdftotext',['-layout',file,'-'],{encoding:'utf8'});
 assert.match(text,/ENTRATE/);assert.match(text,/USCITE/);assert.match(text,/GIROCONTI/);assert.match(text,/SALDI INIZIALI REGISTRATI/);
 assert.match(text,/Totale entrate: Cassa 20,00 EUR/);assert.match(text,/Totale uscite: Cassa 10,00 EUR/);
 assert.match(text,/Saldo finale registrato: Cassa 55,00 EUR\s+\|\s+Banca 5,00 EUR/);
 assert.doesNotMatch(text,/999,00 EUR/);
});
test('molti movimenti sono tutti esportati su più pagine',async()=>{
 const rows=Array.from({length:110},(_,i)=>({...base,id:String(i).padStart(3,'0'),kind:'income',amount_cents:100,description:'Riga '+String(i).padStart(3,'0')}));
 const bytes=await generalLedgerPdf(rows,'2026',readFileSync('public/insieme-oltre-logo.png'));
 const file=join(mkdtempSync(join(tmpdir(),'ledger-pdf-')),'mastro.pdf');writeFileSync(file,bytes);
 const text=execFileSync('pdftotext',['-layout',file,'-'],{encoding:'utf8'});
 assert.match(text,/Riga 000/);assert.match(text,/Riga 109/);assert.match(text,/Pagina 2 di/);assert.match(text,/110,00 EUR/);
});
