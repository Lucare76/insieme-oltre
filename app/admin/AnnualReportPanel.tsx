"use client";
import { useMemo, useState } from "react";
import "./general-ledger.css";
import type { Movement } from "../../lib/accounting";
import { annualReport, modelRows, sections, type Choices, type SectionCode } from "../../lib/annualReport";

const euro=(c:number)=>(c/100).toLocaleString("it-IT",{style:"currency",currency:"EUR"});
const decimal=(s:string)=>/^[-]?\d+([,.]\d{1,2})?$/.test(s.trim())?Math.round(Number(s.replace(",","."))*100):null;
export default function AnnualReportPanel({items,loaded,onRefresh}:{items:Movement[];loaded:boolean;onRefresh:()=>void}){
 const todayYear=new Date().getFullYear().toString();
 const years=[...new Set([todayYear,...items.map(m=>m.date.slice(0,4))])].sort().reverse();
 const [year,setYear]=useState(todayYear);
 const [choices,setChoices]=useState<Choices>({});
 const [showAll,setShowAll]=useState(false);
 const [actualCash,setActualCash]=useState("");
 const [actualBank,setActualBank]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const r=useMemo(()=>annualReport(items,year,choices),[items,year,choices]);
 const prev=useMemo(()=>annualReport(items,String(Number(year)-1),choices),[items,year,choices]);
 const prevRows=modelRows(prev);
 function update(id:string,section:SectionCode,campaign?:string){setChoices(old=>({...old,[id]:{section,campaign}}))}
 async function save(){
  setBusy(true);setError("");
  try{
   const {annualReportPdf}=await import("../../lib/annualReportPdf");
   const bytes=await annualReportPdf(r,prev);
   const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:"application/pdf"}));
   const a=document.createElement("a");a.href=url;a.download="bozza-rendiconto-"+year+".pdf";a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }catch{setError("Non è stato possibile generare il PDF. Riprova.")}finally{setBusy(false)}
 }
 const cash=decimal(actualCash),bank=decimal(actualBank);
 return <section className="soci-card" aria-label="Bilancio e rendicontazione annuale">
  <div className="soci-toolbar"><div><h2>Bilancio e rendicontazione annuale</h2><p>Bozza di lavoro · Rendiconto per cassa aggregato (Modello E)</p></div>
  <label>Esercizio <select value={year} onChange={e=>{setYear(e.target.value);setActualCash("");setActualBank("")}}>{years.map(y=><option key={y}>{y}</option>)}</select></label>
  <button type="button" onClick={onRefresh}>Aggiorna movimenti</button>
  <button type="button" disabled={!loaded||busy||!r.hasHistory} onClick={()=>void save()}>{busy?"Generazione…":"Scarica bozza PDF"}</button></div>
  {error&&<p role="alert">{error}</p>}
  <p>Fonte: libro mastro. Il Modello E è applicabile agli ETS con entrate annue non superiori a 60.000 €; verifica l'ammissibilità e l'esercizio statutario. <a href="https://www.gazzettaufficiale.it/eli/id/2026/03/21/26A01414/SG" target="_blank" rel="noreferrer">Decreto ministeriale del 18/02/2026</a>.</p>
  {!loaded?<p role="status">Caricamento dei movimenti…</p>:<>
  {r.income>6000000&&<p role="alert">Attenzione: gli incassi registrati superano 60.000 €. Verificare il modello applicabile.</p>}
  {!r.hasHistory&&<p>Nessun movimento per l'esercizio selezionato.</p>}
  <p><strong>Entrate {euro(r.income)} · Uscite {euro(r.expense)} · Flusso netto {euro(r.income-r.expense)}</strong></p>
  <p role="status">{r.unresolved} movimenti da classificare o attribuire a un'iniziativa · {r.unconfirmed} classificazioni suggerite non ancora confermate. La bozza non costituisce un bilancio approvato. Le conferme di questa schermata sono temporanee; non modificano i movimenti.</p>
  <div style={{overflowX:"auto"}}><table className="general-ledger-table"><thead><tr><th>Voce</th><th>Entrate {year}</th><th>Uscite {year}</th><th>Entrate {prev.year}</th><th>Uscite {prev.year}</th></tr></thead><tbody>
  {modelRows(r).map(([name,i,o],index)=><tr key={name}><td>{name}</td><td>{euro(i)}</td><td>{euro(o)}</td><td>{prev.hasHistory?euro(prevRows[index][1]):"—"}</td><td>{prev.hasHistory?euro(prevRows[index][2]):"—"}</td></tr>)}</tbody></table></div>
  <p>Avanzo/disavanzo della gestione prima delle imposte: <strong>{euro(r.beforeTax)}</strong> · dopo imposte: {euro(r.afterTax)} · investimenti e finanziamenti al netto delle imposte: {euro(r.capitalNet)} · complessivo classificato: {euro(r.net)}.</p>
  <h3>Cassa e banca</h3>
  <p>Saldo di apertura: cassa {euro(r.openingCash)}, banca {euro(r.openingBank)}. Saldi iniziali inseriti nell'anno: {euro(r.openingAdjustments)}.</p>
  <p>Saldo di chiusura registrato: <strong>cassa {euro(r.cash)} · banca {euro(r.bank)} · totale {euro(r.cash+r.bank)}</strong>. Quadratura matematica: {euro(r.reconciliation)}.</p>
  <label>Contanti effettivi al termine dell'esercizio (€) <input inputMode="decimal" value={actualCash} onChange={e=>setActualCash(e.target.value)}/></label>
  {actualCash&&<p>{cash===null?"Importo non valido": "Differenza cassa: "+euro(cash-r.cash)}</p>}
  <label>Saldo estratto conto alla stessa data (€) <input inputMode="decimal" value={actualBank} onChange={e=>setActualBank(e.target.value)}/></label>
  {actualBank&&<p>{bank===null?"Importo non valido":"Differenza banca: "+euro(bank-r.bank)}</p>}
  <h3>Raccolte fondi · prospetto per iniziativa</h3>
  <p>Aggregazione dai movimenti contabili, non dagli ordini o dalle ricevute: verificare le iniziative, i periodi e le relazioni illustrative. Un campo iniziativa vuoto richiede correzione in questa bozza.</p>
  <div style={{overflowX:"auto"}}><table className="general-ledger-table"><thead><tr><th>Iniziativa</th><th>Entrate</th><th>Uscite</th><th>Risultato</th></tr></thead><tbody>{r.campaigns.map(([name,t])=><tr key={name}><td>{name}</td><td>{euro(t.income)}</td><td>{euro(t.expense)}</td><td>{euro(t.income-t.expense)}</td></tr>)}</tbody></table></div>
  <h3>Verifica classificazioni</h3>
  <label><input type="checkbox" checked={showAll} onChange={e=>setShowAll(e.target.checked)}/> Mostra anche i movimenti con classificazione proposta</label>
  <div style={{overflowX:"auto"}}><table className="general-ledger-table"><thead><tr><th>Data / causale</th><th>Importo</th><th>Voce di rendiconto</th><th>Iniziativa</th><th>Conferma</th></tr></thead><tbody>
  {r.moves.filter(m=>showAll||m.choice.section==="review"||(m.choice.section==="C"&&!m.choice.campaign?.trim())).map(({item,choice,confirmed})=><tr key={item.id}><td>{item.date}<br/>{item.description}<br/><small>{item.category} {item.project}</small></td><td>{item.kind==="expense"?"−":"+"}{euro(item.amount_cents)}</td><td><select aria-label={"Classificazione "+item.description} value={choice.section} onChange={e=>update(item.id,e.target.value as SectionCode,choice.campaign)}>{Object.entries(sections).map(([code,label])=><option key={code} value={code}>{label}</option>)}</select></td><td>{choice.section==="C"&&<input aria-label={"Iniziativa "+item.description} value={choice.campaign||""} onChange={e=>update(item.id,"C",e.target.value)}/>}</td><td><button type="button" disabled={confirmed||choice.section==="review"||(choice.section==="C"&&!choice.campaign?.trim())} onClick={()=>update(item.id,choice.section,choice.campaign)}>{confirmed?"Confermata":"Conferma"}</button></td></tr>)}
  </tbody></table></div>
  <h3>Prima dell'approvazione</h3>
  <ul><li>Verificare giustificativi, saldi effettivi, classificazioni anche dell'esercizio precedente e eventuali attività diverse.</li><li>Allegare i rendiconti specifici delle raccolte occasionali e le relazioni illustrative.</li><li>Portare il documento all'assemblea, annotare il verbale e depositare il rendiconto approvato al RUNTS nei termini.</li></ul>
  <p><small>La sezione è di sola consultazione: non chiude l'esercizio, non archivia approvazioni e non invia dati al RUNTS.</small></p>
  </>}
 </section>
}
