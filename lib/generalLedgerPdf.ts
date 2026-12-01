import { PDFDocument, StandardFonts, rgb, type PDFPage, type PDFFont } from "pdf-lib";
import { generalLedger, type LedgerRow } from "./generalLedger";
import type { Movement } from "./accounting";

/** Esporta movimenti di cassa e banca, distinguendo giroconti e saldi iniziali. */
export async function generalLedgerPdf(items: Movement[], year: string, logoBytes: Uint8Array) {
 const pdf=await PDFDocument.create();
 const regular=await pdf.embedFont(StandardFonts.Helvetica), bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const logo=await pdf.embedPng(logoBytes), report=generalLedger(items,year);
 const green=rgb(.13,.25,.19), muted=rgb(.32,.39,.35), line=rgb(.83,.88,.84);
 let page:PDFPage, y=0;
 function clean(value:string,font:PDFFont){return [...value.replace(/[\u0000-\u001f\u007f]/g,' ')].map(c=>{try{font.widthOfTextAtSize(c,10);return c}catch{return '?'}}).join('')}
 function wrap(value:string,font:PDFFont,size:number,width:number){
  const lines:string[]=[];let current='';
  for(const word of clean(value,font).trim().split(/\s+/)){
   const candidate=current ? current+' '+word : word;
   if(font.widthOfTextAtSize(candidate,size)<=width){current=candidate;continue;}
   if(current){lines.push(current);current='';}
   for(const char of word){
    if(font.widthOfTextAtSize(current+char,size)>width && current){lines.push(current);current=char;}else current+=char;
   }
  }
  if(current || !lines.length)lines.push(current);return lines;
 }
 function addPage(){
  page=pdf.addPage([595.28,841.89]); const dims=logo.scale(Math.min(72/logo.width,72/logo.height));
  page.drawImage(logo,{x:42,y:762,...dims});
  page.drawText('INSIEME OLTRE ODV',{x:130,y:808,size:14,font:bold,color:green});
  page.drawText('Libro mastro - entrate e uscite',{x:130,y:786,size:11,font:regular,color:muted});
  page.drawText(year?`Anno ${year}`:'Tutti gli anni',{x:130,y:768,size:9,font:regular,color:muted});
  page.drawLine({start:{x:42,y:750},end:{x:553,y:750},thickness:0.8,color:line});y=730;
 }
 function ensure(height:number){if(y-height<62)addPage()}
 function text(value:string,size=10,strong=false,gap=5){
  const font=strong?bold:regular, lines=wrap(value,font,size,510);ensure(lines.length*(size+4)+gap);
  for(const part of lines){page.drawText(part,{x:42,y,size,font,color:green});y-=size+4}y-=gap;
 }
 const euro=(n:number)=>(n/100).toLocaleString('it-IT',{minimumFractionDigits:2,maximumFractionDigits:2})+' EUR';
 function heading(label:string){ensure(45);y-=8;text(label,13,true,5);page.drawLine({start:{x:42,y:y+2},end:{x:553,y:y+2},thickness:.5,color:line});y-=7}
 function row(r:LedgerRow){
  const m=r.item, date=m.date.split('-').reverse().join('/');
  const desc=wrap(`${m.description} - ${m.category}${m.project?' - '+m.project:''}${m.financial?' - finanziario':''}`,regular,9,275);
  const height=Math.max(1,desc.length)*13+12;ensure(height);
  page.drawText(date,{x:42,y,size:9,font:regular,color:green});
  desc.forEach((v,i)=>page.drawText(v,{x:108,y:y-i*13,size:9,font:regular,color:green}));
  const account=m.kind==='transfer'?(m.account==='cash'?'Cassa > Banca':'Banca > Cassa'):(m.account==='cash'?'Cassa':'Banca');
  page.drawText(account,{x:400,y,size:8,font:regular,color:muted});
  const value=euro(m.amount_cents);page.drawText(value,{x:553-regular.widthOfTextAtSize(value,9),y,size:9,font:regular,color:green});
  y-=height;page.drawLine({start:{x:42,y:y+5},end:{x:553,y:y+5},thickness:.4,color:line});
 }
 function section(title:string,rows:LedgerRow[],totalLabel:string){
  heading(title);if(!rows.length)text('Nessun movimento.',9,false,2);else rows.forEach(row);
  const cash=rows.filter(r=>r.item.account==='cash').reduce((n,r)=>n+r.item.amount_cents,0);
  const bank=rows.filter(r=>r.item.account==='bank').reduce((n,r)=>n+r.item.amount_cents,0);
  text(`${totalLabel}: Cassa ${euro(cash)}   |   Banca ${euro(bank)}   |   Totale ${euro(cash+bank)}`,10,true,2);
 }
 addPage();
 text('Riepilogo dei movimenti registrati',12,true);
 text(`Saldo precedente al periodo: Cassa ${euro(report.openingCash)}  |  Banca ${euro(report.openingBank)}`,10);
 text(`Saldo finale registrato: Cassa ${euro(report.cash)}  |  Banca ${euro(report.bank)}  |  Totale ${euro(report.cash+report.bank)}`,10,true);
 text('Le entrate e le uscite includono anche i movimenti finanziari, indicati in elenco. Giroconti e saldi iniziali sono mostrati separatamente e non sono compresi nei totali delle due sezioni.',9,false,8);
 section('ENTRATE',report.rows.filter(r=>r.item.kind==='income'),'Totale entrate');
 section('USCITE',report.rows.filter(r=>r.item.kind==='expense'),'Totale uscite');
 const transfers=report.rows.filter(r=>r.item.kind==='transfer');heading('GIROCONTI TRA CASSA E BANCA');
 if(!transfers.length)text('Nessun giroconto.',9);else transfers.forEach(row);
 const openings=report.rows.filter(r=>r.item.kind==='opening');
 if(openings.length){heading('SALDI INIZIALI REGISTRATI');openings.forEach(row);}
 text('I saldi derivano dai movimenti registrati e non sono sincronizzati con la banca.',8,false,0);
 const pages=pdf.getPages();pages.forEach((p,i)=>{p.drawText(`Insieme Oltre ODV   |   Pagina ${i+1} di ${pages.length}`,{x:42,y:34,size:8,font:regular,color:muted});});
 pdf.setTitle('Libro mastro Insieme Oltre ODV');return pdf.save();
}
