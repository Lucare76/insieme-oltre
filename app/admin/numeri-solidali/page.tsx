'use client';
import { useEffect, useState } from 'react';

const DRAFT = 'insieme_oltre_numeri_cash_draft';
type Draft = { id: string; numbers: number[]; name: string; email: string; confirmed: boolean };
export default function NumeriSolidaliAdmin() {
 const [assigned,setAssigned]=useState<number[]>([]), [selected,setSelected]=useState<number[]>([]);
 const [name,setName]=useState(''), [email,setEmail]=useState(''), [confirmed,setConfirmed]=useState(false);
 const [pending,setPending]=useState<Draft|null>(null), [busy,setBusy]=useState(false), [notice,setNotice]=useState(''), [available,setAvailable]=useState(false);
 async function refresh() { try { const r=await fetch('/api/numeri-solidali',{cache:'no-store'}); const d=await r.json(); if(!r.ok) throw new Error(d.error); setAssigned(d.assigned); setAvailable(true); } catch {setAvailable(false);setNotice('Disponibilità non disponibile. Riprova.');} }
 useEffect(()=>{ void refresh(); try {const d=JSON.parse(sessionStorage.getItem(DRAFT)||'null') as Draft|null; if(d) {setPending(d);setSelected(d.numbers);setName(d.name);setEmail(d.email);setConfirmed(d.confirmed);}}catch{} },[]);
 async function submit() {
  const draft=pending ?? {id:crypto.randomUUID(),numbers:selected,name:name.trim(),email:email.trim(),confirmed};
  if(!draft.numbers.length || !draft.name || !draft.email || !draft.confirmed) {setNotice('Completa i dati e conferma di aver ricevuto il contante.');return;}
  let token=''; try {token=JSON.parse(localStorage.getItem('insieme_oltre_admin_session')||'null')?.access_token||'';}catch{}
  if(!token) {setNotice('Accedi prima dall’area amministrativa.');return;}
  setPending(draft);sessionStorage.setItem(DRAFT,JSON.stringify(draft));setBusy(true);setNotice('');
  try {const r=await fetch('/api/numeri-solidali',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify(draft)}); const d=await r.json();
   if(!r.ok) {
    if ([400, 401, 403, 409, 415].includes(r.status)) { sessionStorage.removeItem(DRAFT); setPending(null); if (r.status===409) {setSelected([]); await refresh();} }
    setNotice(`${d.error || 'Operazione non riuscita.'} ${r.status>=500?'Se l’esito è incerto riprova senza modificare i dati.':''}`);return;
   }
   if (d.mail_status==='pending') {setNotice(`Ricevuta n. ${d.number} registrata, ma l’email non è stata accettata. Riprova la stessa operazione.`);await refresh();return;}
   sessionStorage.removeItem(DRAFT);setPending(null);setSelected([]);setName('');setEmail('');setConfirmed(false);await refresh();
   setNotice(`Ricevuta n. ${d.number} registrata. ${d.mail_status==='sent'?'Email accettata dal servizio.':d.message || 'Email non confermata: verifica la ricevuta nell’archivio prima di reinviare.'}`);
  } catch {setNotice('Risposta non ricevuta. Riprova la stessa operazione: non modificare i dati e non registrarla una seconda volta.');} finally {setBusy(false);}
 }
 return <main style={{maxWidth:960,margin:'40px auto',padding:'0 20px',fontFamily:'Arial,sans-serif',color:'#263d30'}}>
  <a href="/admin">← Area amministrativa</a><h1>Numeri solidali · incasso in contanti</h1><p>Registra i numeri solo dopo aver ricevuto il contante. L’operazione crea una ricevuta e invia una sola email con il riepilogo.</p>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(52px,1fr))',gap:8,margin:'24px 0'}}>{Array.from({length:90},(_,i)=>i+1).map(n=><button type="button" key={n} disabled={!available || busy || !!pending || assigned.includes(n)} aria-pressed={selected.includes(n)} onClick={()=>setSelected(s=>s.includes(n)?s.filter(x=>x!==n):[...s,n].sort((a,b)=>a-b))} style={{padding:12,border:'1px solid #ccd5ca',borderRadius:8,background:assigned.includes(n)?'#ddd':selected.includes(n)?'#a8433f':'white',color:selected.includes(n)?'white':'#263d30'}}>{String(n).padStart(2,'0')}</button>)}</div>
  <p>Grigio: assegnato · Rosso: selezionato. Totale: <strong>{selected.length},00 €</strong></p>
  <div style={{display:'grid',gap:12,maxWidth:440}}><label>Nome e cognome <input value={name} disabled={busy||!!pending} onChange={e=>setName(e.target.value)} style={{display:'block',width:'100%',padding:'12px',marginTop:6,backgroundColor:'#fff',color:'#263d30',border:'1px solid #718477',borderRadius:6,fontSize:16}} /></label><label>Email <input type="email" value={email} disabled={busy||!!pending} onChange={e=>setEmail(e.target.value)} style={{display:'block',width:'100%',padding:'12px',marginTop:6,backgroundColor:'#fff',color:'#263d30',border:'1px solid #718477',borderRadius:6,fontSize:16}} /></label><label><input type="checkbox" checked={confirmed} disabled={busy||!!pending} onChange={e=>setConfirmed(e.target.checked)} /> Confermo di aver ricevuto il pagamento in contanti</label><button type="button" onClick={submit} disabled={busy || (!available && !pending)} style={{padding:14,background:'#a8433f',color:'white',border:0,borderRadius:8}}>{busy?'Registrazione in corso…':pending?'Riprova la stessa operazione':'Conferma incasso e assegna numeri'}</button></div>
  <p role="status">{notice}</p>{pending && <p>La richiesta è conservata per consentire un nuovo tentativo sicuro. Controlla le ricevute prima di chiudere questa scheda.</p>}
 </main>;
}
