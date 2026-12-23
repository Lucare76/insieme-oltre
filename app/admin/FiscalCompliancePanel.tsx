"use client";
import { useState } from "react";
import { EON00_ISSUER } from "../../lib/fiscalEon00";
import type { FiscalRow } from "../../lib/fiscalCompliance";

type Data = {items:FiscalRow[];donors:{tax_code:string;amount_cents:number}[];total:number;pending:number;history:{id:string;status:string;protocol:string;note:string;recorded_at:string}[]};
type Api = (path:string, init?:RequestInit)=>Promise<Response>;
const money=(n:number)=> (n/100).toLocaleString("it-IT",{style:"currency",currency:"EUR"});
const labels={eligible:"Verificata",excluded:"Esclusa",opposed:"Opposizione",review:"Da verificare"};
export default function FiscalCompliancePanel({api}:{api:Api}) {
 const current=Number(new Intl.DateTimeFormat("it-IT",{year:"numeric",timeZone:"Europe/Rome"}).format(new Date()));
 const [year,setYear]=useState(current);
 const [data,setData]=useState<Data|null>(null);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [editing,setEditing]=useState<FiscalRow|null>(null);
 const [decision,setDecision]=useState("eligible");
 const [code,setCode]=useState("");
 const [reason,setReason]=useState("");
 const [status,setStatus]=useState("not_sent");
 const [protocol,setProtocol]=useState("");
 const [note,setNote]=useState("");
 const [confirmed,setConfirmed]=useState(false);
 const [refundsOnly,setRefundsOnly]=useState(false);
 const [filter,setFilter]=useState("all");
 const [eonEmail,setEonEmail]=useState("info@insiemeoltreischia.it");
 const [refundText,setRefundText]=useState("");
 const [eonConfirmed,setEonConfirmed]=useState(false);
 const path="adempimenti-fiscali";
 const load=async()=>setData(await (await api(path+"?year="+year)).json());
 async function run(task:()=>Promise<void>){setBusy(true);setMessage("");try{await task();}catch(e){setMessage(e instanceof Error?e.message:"Operazione non riuscita.");}finally{setBusy(false);}}
 const send=(payload:Record<string,unknown>)=>api(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({year,...payload})});
 async function downloadResponse(res:Response,filename:string) {
   const url=URL.createObjectURL(await res.blob());const a=document.createElement("a");
   a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 async function download(pathname:string,filename:string) {await downloadResponse(await api(pathname),filename);}
 async function exportEon() {
   const refunds=refundText.split(/\r?\n/).filter(line=>line.trim()).map(line=>{
     const fields=line.split(";").map(v=>v.trim());
     if(fields.length!==3||!/^\d{4}$/.test(fields[1])||!/^\d{1,9}([,.]\d{1,2})?$/.test(fields[2]))throw new Error("Restituzioni: usa CF;anno donazione;importo in euro (una per riga).");
     const [whole,fraction=""]=fields[2].replace(",",".").split(".");
     return {tax_code:fields[0],original_year:Number(fields[1]),amount_cents:Number(whole)*100+Number(fraction.padEnd(2,"0"))};
   });
   await downloadResponse(await send({action:"eon00",email:eonEmail,refunds,confirmed:eonConfirmed}),"EON00-"+year+"-DA-CONTROLLARE.txt");
   setMessage("File EON00 generato. Controllalo con Desktop Telematico prima dell’invio.");
 }
 const accepted=data?.history.some(h=>h.status==="accepted");
 return <section aria-labelledby="fiscal-title" className="soci-card">
   <h2 id="fiscal-title">Adempimenti fiscali</h2>
   <p>Erogazioni liberali · dichiarazione precompilata. Il gestionale prepara il prospetto e genera il tracciato EON00 da controllare; non trasmette dati all’Agenzia delle Entrate.</p>
   <p><strong>Attenzione:</strong> confermare l’effettiva agevolabilità, anche in relazione all’iscrizione RUNTS. Verificare eventuali restituzioni, donazioni non classificate e opposizioni prima della comunicazione. Il CSV non è un tracciato telematico.</p>
   <div className="soci-form">
    <label>Anno d’imposta <select value={year} disabled={busy} onChange={e=>{setYear(Number(e.target.value));setData(null);setEditing(null);setConfirmed(false);setRefundsOnly(false);setMessage("");setNote("");setProtocol("");setRefundText("");setEonConfirmed(false);}}>{Array.from({length:Math.max(1,current-2026+1)},(_,i)=>current-i).map(y=><option key={y}>{y}</option>)}</select></label>
    <button type="button" className="primary" disabled={busy} onClick={()=>void run(async()=>{setEditing(null);setEonConfirmed(false);await load();})}>{busy?"Attendere…":"Carica / aggiorna prospetto"}</button>
   </div>
   {message&&<p role="status">{message}</p>}
   {data&&<>
    <div className="soci-form">
     <p><strong>{money(data.total)}</strong> verificate</p><p><strong>{data.donors.length}</strong> donatori</p><p><strong>{data.pending}</strong> movimenti da verificare</p>
    </div>
    {accepted&&<p role="status">Annualità registrata come acquisita. Eventuali rettifiche devono essere gestite con il consulente.</p>}
    <label>Filtra <select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Tutti</option>{Object.entries(labels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    <div style={{overflowX:"auto"}}><table>
     <thead><tr><th>Incasso</th><th>Donatore / causale</th><th>Importo</th><th>Codice fiscale</th><th>Stato</th><th>Azioni</th></tr></thead>
     <tbody>{data.items.filter(r=>filter==="all"||r.status===filter).map((r,i)=><tr key={r.id+"-"+i}>
      <td>{r.date}<br/>{r.receipt_number?"Ric. "+r.receipt_number:"Senza ricevuta"}</td><td>{r.donor_name||r.description}</td><td>{money(r.amount_cents)}</td><td>{r.taxCode||"—"}</td><td><strong>{labels[r.status]}</strong><br/>{r.statusReason}</td>
      <td>{!accepted&&r.account==="bank"&&r.category==="Donazioni"&&!r.cancelled&&!r.financial&&<button type="button" disabled={busy} onClick={()=>{setEditing(r);setCode(r.taxCode);setReason(r.reason||"");setDecision(r.decision||"eligible");}}>Verifica</button>}</td>
     </tr>)}</tbody></table></div>
     {!data.items.length&&<p>Nessun movimento per l’anno selezionato.</p>}
     {editing&&<form className="soci-form" onSubmit={e=>{e.preventDefault();void run(async()=>{await send({action:"review",id:editing.id,version:editing.version,receipt_id:editing.receipt_id,decision,tax_code:decision==="eligible"?code:"",reason});setEditing(null);setEonConfirmed(false);await load();setMessage("Verifica registrata.");});}}>
      <h3>Verifica incasso del {editing.date} · {money(editing.amount_cents)}</h3>
      <label>Decisione<select value={decision} onChange={e=>setDecision(e.target.value)} disabled={busy}><option value="eligible">Erogazione agevolabile verificata (persona fisica)</option><option value="excluded">Esclusa: non agevolabile / persona giuridica</option><option value="opposed">Opposizione documentata</option></select></label>
      {decision==="eligible"&&<label>Codice fiscale verificato<input value={code} onChange={e=>setCode(e.target.value.toUpperCase())} maxLength={16} required disabled={busy}/></label>}
      <label>Motivazione / riferimento documentale (non inserire dati sanitari)<textarea value={reason} onChange={e=>setReason(e.target.value)} minLength={5} maxLength={500} required disabled={busy}/></label>
      <button className="primary" disabled={busy}>Salva verifica fiscale</button><button type="button" disabled={busy} onClick={()=>setEditing(null)}>Annulla</button>
     </form>}
     <h3>Prospetto per donatore</h3>
     <div style={{overflowX:"auto"}}><table><thead><tr><th>Codice fiscale</th><th>Totale annuale</th><th>Euro EON00</th></tr></thead><tbody>{data.donors.map(r=><tr key={r.tax_code}><td>{r.tax_code}</td><td>{money(r.amount_cents)}</td><td>{Math.round(r.amount_cents/100)}</td></tr>)}</tbody></table></div>
     <button type="button" disabled={busy||!!data.pending||!data.donors.length} onClick={()=>void run(async()=>{await download(path+"?year="+year+"&download=csv","prospetto-fiscale-"+year+"-NON-TELEMATICO.csv");})}>Scarica CSV di controllo</button>
     <p>Per l’invio usare il software gratuito dell’Agenzia delle Entrate e il relativo controllo del file. <a href="https://telematici.agenziaentrate.gov.it/" target="_blank" rel="noreferrer">Servizi telematici ufficiali</a>.</p>
     <h3>Tracciato EON00 · invio ordinario</h3>
     <p>{EON00_ISSUER.name} · C.F. {EON00_ISSUER.taxCode} · {EON00_ISSUER.city} ({EON00_ISSUER.province}) · ODV, codice 4.</p>
     {year>=current?<p>La generazione per l’invio si abilita dopo la chiusura dell’anno fiscale.</p>:accepted?<p>Per sostituzioni o annullamenti usa il software ufficiale e il protocollo acquisito.</p>:<form className="soci-form" onSubmit={e=>{e.preventDefault();void run(exportEon);}}>
      <label>E-mail di contatto telematico<input type="email" value={eonEmail} onChange={e=>{setEonEmail(e.target.value);setEonConfirmed(false);}} maxLength={100} required disabled={busy}/></label>
      <label>Restituzioni di erogazioni (facoltativo)<textarea value={refundText} onChange={e=>{setRefundText(e.target.value);setEonConfirmed(false);}} disabled={busy} maxLength={11000} placeholder="CF;anno donazione;importo in euro"/></label>
      <p>Inserisci una restituzione verificata per riga, anche per donazioni di anni precedenti. Lascia vuoto solo se non ce ne sono. Non inserire rimborsi spese. Gli importi sono aggregati e arrotondati all’euro.</p>
      <label><input type="checkbox" checked={eonConfirmed} onChange={e=>setEonConfirmed(e.target.checked)} disabled={busy}/> Confermo dati ente, invio diretto, donazioni, opposizioni e tutte le restituzioni dell’anno; ho verificato le specifiche applicabili.</label>
      <button className="primary" disabled={busy||!!data.pending||!eonConfirmed||(!data.donors.length&&!refundText.trim())}>Genera file EON00 da controllare</button>
      <p>Il file non è ancora validato dal software dell’Agenzia. Conservare file, ricevuta ed eventuali rettifiche separatamente. Nessun invio automatico.</p>
     </form>}
     <h3>Archivio esiti manuali</h3>
     {data.history.length>0?<ul>{data.history.map(h=><li key={h.id}>{new Date(h.recorded_at).toLocaleDateString("it-IT")} · {({accepted:"Acquisito",rejected:"Scartato",not_sent:"Non trasmesso"} as Record<string,string>)[h.status]} · {h.protocol||"—"} · {h.note} <button type="button" disabled={busy} onClick={()=>void run(()=>download(path+"?year="+year+"&archive="+h.id,"snapshot-locale-"+year+".csv"))}>Prospetto locale archiviato</button></li>)}</ul>:<p>Nessun esito registrato.</p>}
     {year<current&&!accepted&&<form className="soci-form" onSubmit={e=>{e.preventDefault();void run(async()=>{await send({action:"outcome",status,protocol,note,confirmed,refunds_only:refundsOnly});setConfirmed(false);setRefundsOnly(false);setNote("");setProtocol("");await load();setMessage("Esito dichiarato registrato.");});}}>
      <label>Esito<select value={status} onChange={e=>{setStatus(e.target.value);setConfirmed(false);setRefundsOnly(false);}}><option value="not_sent">Non trasmesso</option><option value="accepted">Acquisito (ricevuta ufficiale)</option><option value="rejected">Scartato (ricevuta ufficiale)</option></select></label>
      <label>Protocollo ufficiale<input value={protocol} onChange={e=>setProtocol(e.target.value)} required={status!=="not_sent"} maxLength={100}/></label>
      <label>Note / riferimento del documento archiviato<textarea value={note} onChange={e=>setNote(e.target.value)} required minLength={5} maxLength={1000}/></label>
      <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Confermo che l’esito dichiarato corrisponde alla documentazione esterna. Lo snapshot è il prospetto locale attuale, non il file trasmesso.</label>
      {status==="accepted"&&!data.donors.length&&<label><input type="checkbox" checked={refundsOnly} onChange={e=>{setRefundsOnly(e.target.checked);setConfirmed(false);}}/> La ricevuta acquisita riguarda un invio di sole restituzioni, conservato esternamente.</label>}
      <button className="primary" disabled={busy||!confirmed||(status==="accepted"&&(!!data.pending||(!data.donors.length&&!refundsOnly)))}>Registra esito manuale</button>
     </form>}
   </>}
 </section>;
}
