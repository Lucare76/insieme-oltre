import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { modelRows, type AnnualReport } from "./annualReport";
export async function annualReportPdf(r:AnnualReport, previous:AnnualReport){
 const pdf=await PDFDocument.create(), font=await pdf.embedFont(StandardFonts.Helvetica), bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const green=rgb(.13,.25,.19), muted=rgb(.32,.39,.35);
 const fmt=(n:number)=>(n/100).toLocaleString("it-IT",{minimumFractionDigits:2,maximumFractionDigits:2});
 let page=pdf.addPage([841.89,595.28]), y=0;
 function safe(s:string){return [...s.replace(/[\u0000-\u001f]/g," ")].map(c=>{try{font.widthOfTextAtSize(c,10);return c}catch{return "?"}}).join("")}
 function line(s:string,x=35,size=10,strong=false){page.drawText(safe(s),{x,y,size,font:strong?bold:font,color:green});}
 function right(s:string,x:number){page.drawText(safe(s),{x:x-font.widthOfTextAtSize(safe(s),9),y,size:9,font,color:green});}
 function header(){y=560;line("INSIEME OLTRE ODV",35,16,true);y-=20;line("Bozza non approvata - Rendiconto per cassa aggregato "+r.year,35,13,true);y-=16;line("Modello E - DM 18 febbraio 2026 | Valori in euro | Da verificare prima del deposito",35,9);y-=24;}
 function ensure(n:number){if(y-n<40){page=pdf.addPage([841.89,595.28]);header();}}
 function note(s:string){const words=safe(s).split(/\s+/);let part="";for(const word of words){const next=part?part+" "+word:word;if(font.widthOfTextAtSize(next,9)>765&&part){ensure(14);line(part,35,9);y-=14;part=word}else part=next}if(part){ensure(14);line(part,35,9);y-=14;}}
 header();
 line("Voce",35,10,true);right("Entrate "+r.year,505);right("Uscite "+r.year,600);right("Entrate "+previous.year,700);right("Uscite "+previous.year,800);y-=18;
 const past=modelRows(previous);
 modelRows(r).forEach(([name,i,o],index)=>{ensure(16);line(name,35,9);right(fmt(i),505);right(fmt(o),600);right(previous.hasHistory?fmt(past[index][1]):"-",700);right(previous.hasHistory?fmt(past[index][2]):"-",800);y-=17;});
 y-=8;note("Avanzo/disavanzo prima delle imposte: "+fmt(r.beforeTax)+" | Dopo imposte: "+fmt(r.afterTax)+" | Investimenti e finanziamenti al netto delle imposte: "+fmt(r.capitalNet));
 note("Avanzo/disavanzo complessivo classificato: "+fmt(r.net)+" | Flusso netto di tutti i movimenti attivi: "+fmt(r.income-r.expense));
 note("Cassa "+r.year+": "+fmt(r.cash)+" | Banca: "+fmt(r.bank)+" | Cassa "+previous.year+": "+(previous.hasHistory?fmt(previous.cash):"-")+" | Banca: "+(previous.hasHistory?fmt(previous.bank):"-"));
 note("Saldo iniziale cassa/banca: "+fmt(r.openingCash)+" / "+fmt(r.openingBank)+" | Saldi iniziali inseriti nell'anno: "+fmt(r.openingAdjustments)+" | Quadratura matematica: "+fmt(r.reconciliation));
 note("Controlli: "+r.unresolved+" movimenti non classificati o senza iniziativa; "+r.unconfirmed+" classificazioni non confermate; esercizio precedente: "+previous.unresolved+" da classificare, "+previous.unconfirmed+" non confermate.");
 if(r.income>6000000)note("Attenzione: incassi oltre 60.000 euro; verificare il modello applicabile.");
 y-=12;ensure(38);line("Raccolte fondi - prospetto preliminare per iniziativa",35,12,true);y-=20;
 for(const [name,v] of r.campaigns){note(name+" | Entrate "+fmt(v.income)+" | Uscite "+fmt(v.expense)+" | Risultato "+fmt(v.income-v.expense));}
 y-=8;note("Il prospetto non sostituisce i rendiconti delle singole raccolte occasionali e le relazioni illustrative. Verificare anche la nota sulle attività diverse. Costi e proventi figurativi facoltativi non rilevati.");
 note("Bozza ricavata dal libro mastro. Non certifica la quadratura con gli estratti conto, la completezza dei giustificativi o l'approvazione assembleare. Nessun movimento è stato modificato.");
 const pages=pdf.getPages();pages.forEach((p,i)=>p.drawText("Bozza - non approvata | Pagina "+(i+1)+" di "+pages.length,{x:35,y:20,size:8,font,color:muted}));
 pdf.setTitle("Bozza rendiconto "+r.year+" - Insieme Oltre ODV");
 return pdf.save();
}
