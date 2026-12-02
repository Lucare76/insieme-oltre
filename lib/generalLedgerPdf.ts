import { PDFDocument, StandardFonts, rgb, type PDFPage, type PDFFont } from "pdf-lib";
import { movementText } from "./movementText";
import { generalLedger } from "./generalLedger";
import type { Movement } from "./accounting";

/** Prospetto cronologico dei flussi, separato dalla contabilità in partita doppia. */
export async function generalLedgerPdf(items: Movement[], year: string, logoBytes: Uint8Array) {
 const pdf=await PDFDocument.create();
 const regular=await pdf.embedFont(StandardFonts.Helvetica), bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const logo=await pdf.embedPng(logoBytes), report=generalLedger(items,year);
 const green=rgb(.13,.25,.19), muted=rgb(.32,.39,.35), line=rgb(.80,.86,.81), header=rgb(.92,.96,.93);
 const left=34,right=808;
 let page!:PDFPage;let y=0;
 const euro=(n:number)=>(n/100).toLocaleString("it-IT",{minimumFractionDigits:2,maximumFractionDigits:2});
 function clean(value:string,font:PDFFont){return [...value.replace(/[\u0000-\u001f\u007f]/g," ")].map(c=>{try{font.widthOfTextAtSize(c,10);return c}catch{return "?"}}).join("")}
 function wrap(value:string,font:PDFFont,size:number,width:number){
  const lines:string[]=[];let current="";
  for(const word of clean(value,font).trim().split(/\s+/)){
   const candidate=current?current+" "+word:word;
   if(font.widthOfTextAtSize(candidate,size)<=width){current=candidate;continue}
   if(current){lines.push(current);current=""}
   for(const char of word){if(font.widthOfTextAtSize(current+char,size)>width&&current){lines.push(current);current=char}else current+=char}
  }
  if(current||!lines.length)lines.push(current);return lines;
 }
 function addPage(){
  page=pdf.addPage([841.89,595.28]);const dims=logo.scale(Math.min(57/logo.width,57/logo.height));
  page.drawImage(logo,{x:left,y:528,...dims});
  page.drawText("INSIEME OLTRE ODV",{x:105,y:566,size:14,font:bold,color:green});
  page.drawText("Libro mastro - entrate e uscite",{x:105,y:548,size:10,font:regular,color:muted});
  page.drawText(year?"Anno "+year:"Tutti gli anni",{x:105,y:532,size:9,font:regular,color:muted});
  page.drawRectangle({x:left,y:497,width:right-left,height:23,color:header});
  for(const [text,x] of [["DATA",40],["DESCRIZIONE",112],["CONTO",515],["ENTRATE",619],["USCITE",735]] as const)page.drawText(text,{x,y:505,size:9,font:bold,color:green});
  y=492;
 }
 function ensure(height:number){if(y-height<55)addPage()}
 function rightText(text:string,rightEdge:number,baseline:number,font:PDFFont=regular,size=9){
  page.drawText(text,{x:rightEdge-font.widthOfTextAtSize(text,size),y:baseline,size,font,color:green});
 }
 addPage();
 if(!report.rows.length){page.drawText("Nessun movimento nel periodo selezionato.",{x:40,y:y-18,size:10,font:regular,color:muted});y-=36}
 for(const row of report.rows){
  const m=row.item, isTransfer=m.kind==="transfer",isOpening=m.kind==="opening";
  const label=isTransfer?"GIROCONTO "+(m.account==="cash"?"Cassa > Banca":"Banca > Cassa")+" - "+euro(m.amount_cents)+" EUR":isOpening?"SALDO INIZIALE - "+euro(m.amount_cents)+" EUR":m.financial?"MOVIMENTO FINANZIARIO":"";
  const description=[m.description,m.category,m.project,label].filter(Boolean).join(" - ");
  const lines=wrap(movementText(description),regular,9,385),height=Math.max(24,lines.length*12+10);
  ensure(height);
  const baseline=y-14;
  page.drawText(m.date.split("-").reverse().join("/"),{x:40,y:baseline,size:9,font:regular,color:green});
  lines.forEach((value,i)=>page.drawText(value,{x:112,y:baseline-i*12,size:9,font:regular,color:green}));
  page.drawText(isTransfer?"Interno":m.account==="cash"?"Cassa":"Banca",{x:515,y:baseline,size:9,font:regular,color:green});
  if(m.kind==="income")rightText(euro(m.amount_cents),692,baseline);
  if(m.kind==="expense")rightText(euro(m.amount_cents),801,baseline);
  const rowTop=y;y-=height;
  page.drawLine({start:{x:left,y},end:{x:right,y},thickness:.45,color:line});
  for(const x of [left,104,505,605,710,right])page.drawLine({start:{x,y:rowTop},end:{x,y},thickness:.35,color:line});
 }
 const incomes=report.rows.filter(r=>r.item.kind==="income").reduce((n,r)=>n+r.item.amount_cents,0);
 const expenses=report.rows.filter(r=>r.item.kind==="expense").reduce((n,r)=>n+r.item.amount_cents,0);
 ensure(100);y-=20;
 page.drawText("TOTALI MOVIMENTI",{x:112,y,size:10,font:bold,color:green});
 rightText(euro(incomes),692,y,bold,10);rightText(euro(expenses),801,y,bold,10);y-=23;
 page.drawText("Saldo precedente: Cassa "+euro(report.openingCash)+" EUR   |   Banca "+euro(report.openingBank)+" EUR",{x:40,y,size:9,font:regular,color:green});y-=17;
 page.drawText("Saldo finale: Cassa "+euro(report.cash)+" EUR   |   Banca "+euro(report.bank)+" EUR   |   Totale "+euro(report.cash+report.bank)+" EUR",{x:40,y,size:10,font:bold,color:green});y-=17;
 page.drawText("Giroconti e saldi iniziali sono indicati in descrizione e non sono sommati alle entrate o uscite.",{x:40,y,size:8,font:regular,color:muted});y-=13;
 page.drawText("I movimenti finanziari sono inclusi nei flussi ma non rappresentano necessariamente ricavi o spese di gestione.",{x:40,y,size:8,font:regular,color:muted});
 const pages=pdf.getPages();pages.forEach((p,i)=>p.drawText("Insieme Oltre ODV   |   Pagina "+(i+1)+" di "+pages.length,{x:left,y:25,size:8,font:regular,color:muted}));
 pdf.setTitle("Libro mastro Insieme Oltre ODV");return pdf.save();
}
