"use client";
import {useState} from "react";
import { movementText } from "../../lib/movementText";
import {generalLedger} from "../../lib/generalLedger";
import "./general-ledger.css";
import {csvCell,parseCents,type Movement} from "../../lib/accounting";
const euro=(n:number)=>(n/100).toLocaleString("it-IT",{style:"currency",currency:"EUR"});
const amount=(n:number)=>n?euro(n):"—";
const actual=(v:string)=>v.trim()==="0"||/^0[,.]0{1,2}$/.test(v.trim())?0:parseCents(v);
export default function GeneralLedger({items,loaded}:{items:Movement[];loaded:boolean}){
 const [pdfBusy,setPdfBusy]=useState(false);const [pdfError,setPdfError]=useState("");
 const [year,setYear]=useState("");const [cashActual,setCashActual]=useState("");const [bankActual,setBankActual]=useState("");
 const result=generalLedger(items,year);
 const years=[...new Set(items.map(x=>x.date.slice(0,4)))].sort().reverse();
 const cash=actual(cashActual),bank=actual(bankActual);
 const exportCsv=()=>{
  const lines=[["Data","Causale","Categoria","Iniziativa","Cassa entrate","Cassa uscite","Saldo cassa","Banca entrate","Banca uscite","Saldo banca"],...[ ["Saldo iniziale","","","","","",(result.openingCash/100).toFixed(2),"","",(result.openingBank/100).toFixed(2)] ],...result.rows.map(r=>[r.item.date,movementText(r.item.description),r.item.category,r.item.project,...[r.cashIn,r.cashOut,r.cash,r.bankIn,r.bankOut,r.bank].map(n=>(n/100).toFixed(2))])];
  const url=URL.createObjectURL(new Blob(["\ufeff"+lines.map(row=>row.map(csvCell).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download=`libro-mastro-${year||"completo"}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 const exportPdf=async()=>{
  setPdfBusy(true);setPdfError("");
  try{
   const [{generalLedgerPdf},logo]=await Promise.all([import("../../lib/generalLedgerPdf"),fetch("/insieme-oltre-logo.png")]);
   if(!logo.ok)throw new Error("Logo non disponibile");
   const bytes=await generalLedgerPdf(items,year,new Uint8Array(await logo.arrayBuffer()));
   const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:"application/pdf"}));
   const a=document.createElement("a");a.href=url;a.download=`libro-mastro-${year||"completo"}.pdf`;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }catch{setPdfError("Impossibile creare il PDF. Riprova.");}finally{setPdfBusy(false);}
 };
 return <section className="soci-card" aria-label="Libro mastro">
  <div className="soci-toolbar"><div><h2>Libro mastro · cassa e banca</h2><p>Tutti i movimenti attivi in ordine cronologico, comprese anticipazioni e giroconti.</p></div>
   <button type="button" disabled={!loaded} onClick={exportCsv}>Esporta mastro CSV</button>
   <button type="button" disabled={!loaded||pdfBusy} onClick={()=>void exportPdf()}>{pdfBusy?"Creazione PDF…":"Esporta mastro PDF"}</button>
   <label>Anno del mastro <select value={year} onChange={e=>setYear(e.target.value)}><option value="">Tutti gli anni</option>{years.map(y=><option key={y}>{y}</option>)}</select></label>
  </div>
  {pdfError&&<p role="alert">{pdfError}</p>}
  <p><small>I saldi derivano dai movimenti registrati, non sono collegati alla banca. Il confronto con il denaro effettivo è disponibile mostrando tutti gli anni. I movimenti dello stesso giorno seguono l’ordine di registrazione quando disponibile.</small></p>
  {!loaded?<p role="status">Caricamento movimenti…</p>:<>
  {year&&<p>Saldo prima del {year}: <strong>Cassa {euro(result.openingCash)}</strong> · <strong>Banca {euro(result.openingBank)}</strong></p>}
  <div style={{overflowX:"auto"}} tabIndex={0} role="region" aria-label="Libro mastro, scorri per vedere tutte le colonne"><table className="general-ledger-table">
   <thead><tr><th>Data</th><th>Causale</th><th>Cassa entrate</th><th>Cassa uscite</th><th>Saldo cassa</th><th>Banca entrate</th><th>Banca uscite</th><th>Saldo banca</th></tr></thead>
   <tbody>{result.rows.map(r=><tr key={r.item.id}><td>{r.item.date.split("-").reverse().join("/")}</td><td>{movementText(r.item.description)}<br/><small>{r.item.category}{r.item.project?" · "+r.item.project:""}{r.item.financial?" · movimento finanziario":""}</small></td><td>{amount(r.cashIn)}</td><td>{amount(r.cashOut)}</td><td>{euro(r.cash)}</td><td>{amount(r.bankIn)}</td><td>{amount(r.bankOut)}</td><td>{euro(r.bank)}</td></tr>)}</tbody>
  </table></div>
  {!result.rows.length&&<p>Nessun movimento nel periodo selezionato.</p>}
  <p><strong>Saldo {year||"complessivo"}: Cassa {euro(result.cash)} · Banca {euro(result.bank)} · Totale {euro(result.cash+result.bank)}</strong></p>
  {!year&&<details><summary>Confronta con i soldi effettivi</summary><p>Inserisci i contanti contati e il saldo dell’estratto conto riferiti allo stesso momento degli ultimi movimenti registrati. I valori sono temporanei.</p>
   <label>Contanti effettivi (€) <input inputMode="decimal" value={cashActual} onChange={e=>setCashActual(e.target.value)} placeholder="es. 100,00" /></label>{cashActual&&<p>{cash===null?"Inserisci un importo valido.":`Differenza cassa: ${euro(cash-result.cash)} (effettivi meno registrati)`}</p>}
   <label>Saldo banca effettivo (€) <input inputMode="decimal" value={bankActual} onChange={e=>setBankActual(e.target.value)} placeholder="es. 250,00" /></label>{bankActual&&<p>{bank===null?"Inserisci un importo valido non negativo.":`Differenza banca: ${euro(bank-result.bank)} (effettivi meno registrati)`}</p>}
  </details>}
  </>}
 </section>;
}
