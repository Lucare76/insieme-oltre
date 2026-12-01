import {test} from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {PDFArray,PDFDocument,PDFRawStream,decodePDFRawStream} from "pdf-lib";
const require=createRequire(import.meta.url);
const {generalLedgerPdf}=require(process.env.LEDGER_PDF_TEST_BUILD+"/generalLedgerPdf.js");
const base={description:"Test contributo",project:"Natale",category:"Raccolta fondi",cancelled:false,account:"cash",date:"2026-01-03"};
async function inspect(items){
 const bytes=await generalLedgerPdf(items,"2026",readFileSync("public/insieme-oltre-logo.png"));
 const pdf=await PDFDocument.load(bytes);
 const pages=pdf.getPages().map(page=>{
  const contents=page.node.Contents();
  const refs=contents instanceof PDFArray?contents.asArray():[contents];
  return refs.map(ref=>{const stream=pdf.context.lookup(ref);return stream instanceof PDFRawStream?Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1"):""}).join("\n");
 });
 return {pdf,pages};
}
function tokens(content){
 const blocks=content.match(/BT[\s\S]*?ET/g)||[];
 return blocks.flatMap(block=>{const pos=block.match(/1 0 0 1 ([\d.\-]+) ([\d.\-]+) Tm/);const value=block.match(/<([0-9A-Fa-f]+)> Tj/);return pos&&value?[{x:Number(pos[1]),y:Number(pos[2]),text:Buffer.from(value[1],"hex").toString("latin1")}]:[]});
}
test("tabella cronologica con colonne separate, trasferimenti non conteggiati e saldi corretti",async()=>{
 const items=[{...base,id:"a",kind:"opening",amount_cents:5000,description:"Apertura"},{...base,id:"b",kind:"income",amount_cents:2000,financial:true,description:"ENTRATA UNICA"},{...base,id:"c",kind:"expense",amount_cents:1000,description:"USCITA UNICA"},{...base,id:"d",kind:"transfer",amount_cents:500,description:"GIROCONTO UNICO"},{...base,id:"e",kind:"income",amount_cents:99900,cancelled:true,description:"DA ESCLUDERE"}];
 const {pdf,pages}=await inspect(items);assert.ok(pdf.getPages()[0].getWidth()>pdf.getPages()[0].getHeight());
 const t=pages.flatMap(tokens);assert.ok(t.find(a=>a.text==="ENTRATE"&&a.x>600));assert.ok(t.find(a=>a.text==="USCITE"&&a.x>700));
 assert.ok(t.some(a=>a.text.includes("TEST CONTRIBUTO")) || t.some(a=>a.text.includes("RACCOLTA FONDI")));
 const incoming=t.find(a=>a.text.includes("ENTRATA UNICA")), outgoing=t.find(a=>a.text.includes("USCITA UNICA"));
 assert.ok(incoming&&outgoing);assert.ok(t.some(a=>a.y===incoming.y&&a.x>600&&a.x<710&&a.text==="20,00"));assert.ok(t.some(a=>a.y===outgoing.y&&a.x>710&&a.text==="10,00"));
 assert.ok(t.some(a=>a.text.includes("GIROCONTO UNICO")));assert.ok(!t.some(a=>a.text.includes("DA ESCLUDERE")));
 const totals=t.find(a=>a.text==="TOTALI MOVIMENTI");assert.ok(totals);assert.ok(t.some(a=>a.y===totals.y&&a.x>600&&a.x<710&&a.text==="20,00"));assert.ok(t.some(a=>a.y===totals.y&&a.x>710&&a.text==="10,00"));
 assert.ok(t.some(a=>a.text.includes("Saldo finale: Cassa 55,00 EUR")&&a.text.includes("Banca 5,00 EUR")));
});
test("elenco multipagina senza movimenti persi e intestazione ripetuta",async()=>{
 const items=Array.from({length:110},(_,i)=>({...base,id:String(i).padStart(3,"0"),kind:"income",amount_cents:100,description:"Riga "+String(i).padStart(3,"0")}));
 const {pdf,pages}=await inspect(items);assert.ok(pdf.getPageCount()>1);
 const all=pages.flatMap(tokens);assert.ok(all.some(t=>t.text.includes("RIGA 000")));assert.ok(all.some(t=>t.text.includes("RIGA 109")));assert.ok(pages.every(p=>tokens(p).some(t=>t.text==="ENTRATE")));
});
