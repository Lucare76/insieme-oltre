'use client';
import { useEffect, useState } from 'react';
import { publishNumberChoice } from '../../../lib/numberDisplayChannel';
import { cardPrize, contributionOffer, contributionTotalCents, drawingRule, formatContribution, validContributionPricing, type NumberCampaign } from '../../../lib/numberCampaign';

const DRAFT = 'insieme_oltre_cesta_cash_draft';
type Draft = { id: string; numbers: number[]; name: string; email: string; confirmed: boolean; expected_contribution_cents: number; expected_bundle_size: number | null; expected_bundle_price_cents: number | null };
export default function NumeriSolidaliAdmin() {
 const [campaign,setCampaign]=useState<NumberCampaign|null>(null);
 const [assigned,setAssigned]=useState<number[]>([]), [selected,setSelected]=useState<number[]>([]);
 const [name,setName]=useState(''), [email,setEmail]=useState(''), [confirmed,setConfirmed]=useState(false);
 const [pending,setPending]=useState<Draft|null>(null), [busy,setBusy]=useState(false), [notice,setNotice]=useState(''), [available,setAvailable]=useState(false);
 const [lookupNumber,setLookupNumber]=useState(''), [lookupResult,setLookupResult]=useState<{assigned:boolean; number:number; name?:string; email?:string; receipt?:number; issued_on?:string}|null>(null), [lookupError,setLookupError]=useState(''), [looking,setLooking]=useState(false);
 async function lookup(event: React.FormEvent) {
  event.preventDefault(); setLookupResult(null); setLookupError('');
  if (!/^\d{1,2}$/.test(lookupNumber) || Number(lookupNumber)<1 || Number(lookupNumber)>90) { setLookupError('Inserisci un numero da 1 a 90.'); return; }
  let token=''; try {token=JSON.parse(localStorage.getItem('insieme_oltre_admin_session')||'null')?.access_token||'';}catch{}
  if (!token) { setLookupError('Accedi prima dall’area amministrativa.'); return; }
  setLooking(true);
  try {
   const response=await fetch('/api/numeri-solidali/ricerca?campaign=cesta&numero='+Number(lookupNumber),{headers:{Authorization:`Bearer ${token}`},cache:'no-store'});
   const data=await response.json();
   if (!response.ok) throw new Error(data.error || 'Ricerca non disponibile.');
   setLookupResult(data);
  } catch (error) { setLookupError(error instanceof Error ? error.message : 'Ricerca non disponibile.'); }
  finally { setLooking(false); }
 }
 async function refresh() { try { const r=await fetch('/api/numeri-solidali?campaign=cesta',{cache:'no-store'}); const d=await r.json(); if(!r.ok) throw new Error(d.error); setAssigned(d.assigned); setCampaign(d.campaign); setAvailable(d.campaign?.status==='active' && validContributionPricing(d.campaign)); } catch {setAvailable(false);setNotice('Disponibilità non disponibile. Riprova.');} }
 useEffect(()=>{ void refresh(); try {const d=JSON.parse(sessionStorage.getItem(DRAFT)||'null') as Draft|null; if(d) {setPending(d);setSelected(d.numbers);setName(d.name);setEmail(d.email);setConfirmed(d.confirmed);}}catch{} },[]);
 async function submit() {
  const draft=pending ?? {id:crypto.randomUUID(),numbers:selected,name:name.trim(),email:email.trim(),confirmed,expected_contribution_cents:campaign?.contribution_cents ?? 0,expected_bundle_size:campaign?.bundle_size ?? null,expected_bundle_price_cents:campaign?.bundle_price_cents ?? null};
  if (!validContributionPricing(campaign) || draft.expected_contribution_cents !== campaign.contribution_cents || draft.expected_bundle_size !== campaign.bundle_size || draft.expected_bundle_price_cents !== campaign.bundle_price_cents) {setNotice('Prezzo non verificato o cambiato: aggiorna la pagina, controlla il totale e verifica eventuali ricevute già registrate prima di riprovare.');return;}
  if(!draft.numbers.length || !draft.name || !draft.email || !draft.confirmed) {setNotice('Completa i dati e conferma di aver ricevuto il contante.');return;}
  let token=''; try {token=JSON.parse(localStorage.getItem('insieme_oltre_admin_session')||'null')?.access_token||'';}catch{}
  if(!token) {setNotice('Accedi prima dall’area amministrativa.');return;}
  setPending(draft);sessionStorage.setItem(DRAFT,JSON.stringify({...draft,campaign:'cesta'}));setBusy(true);setNotice('');
  try {const r=await fetch('/api/numeri-solidali',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({...draft,campaign:'cesta'})}); const d=await r.json();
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
  <a href="/admin">← Area amministrativa</a><h1>Card Decò e scatola natalizia · incasso in contanti</h1><p>Registra i numeri solo dopo aver ricevuto il contante. L’operazione crea una ricevuta e invia una sola email con il riepilogo.</p>
  <p><strong>Premio:</strong> {campaign?.prize || cardPrize}. {campaign ? drawingRule(campaign.draw_on,campaign.draw_method) : 'Caricamento della data di estrazione…'}</p><p><a href="/admin/numeri-solidali">Consulta il tabellone archiviato del panettone →</a></p>
  <section className="lookup" aria-labelledby="lookup-title">
   <h2 id="lookup-title">Cerca il numero estratto</h2>
   <p>Inserisci il numero per vedere a chi è assegnato.</p>
   <form onSubmit={lookup}>
    <label htmlFor="lookup-number">Numero da 1 a 90</label>
    <div><input id="lookup-number" type="number" min="1" max="90" required value={lookupNumber} onChange={e=>{setLookupNumber(e.target.value);setLookupResult(null);setLookupError('');}} /><button disabled={looking} type="submit">{looking ? 'Ricerca…' : 'Cerca'}</button></div>
   </form>
   <div role="status" aria-live="polite">
    {lookupError && <p>{lookupError}</p>}
    {lookupResult && (lookupResult.assigned ? <p>Numero <strong>{lookupResult.number}</strong> assegnato a <strong>{lookupResult.name}</strong><br />Email: {lookupResult.email}<br />Ricevuta n. {lookupResult.receipt}/{lookupResult.issued_on?.slice(0,4)}</p> : <p>Il numero <strong>{lookupResult.number}</strong> non è assegnato.</p>)}
   </div>
  </section>
  <p><a href="/numeri-solidali/schermo-card-spesa?attesa=1" target="_blank" rel="noopener noreferrer">Apri lo schermo del gazebo con il pre-show ↗</a></p>
  <section className="board" aria-labelledby="board-title">
   <header className="board-header">
    <div><h2 id="board-title">Il tabellone della card Decò e scatola natalizia</h2><p>Scegli uno o più numeri · {validContributionPricing(campaign) ? contributionOffer(campaign) : 'Tariffa in caricamento…'}</p></div>
    <div className="availability"><strong>{available ? 90 - assigned.length : '—'}</strong> liberi su 90</div>
   </header>
   <div className="legend" aria-label="Legenda">
    <span><b className="dot free" /> Libero</span>
    <span><b className="dot selected" /> Selezionato</span>
    <span><b className="dot assigned" /> Assegnato</span>
   </div>
   <div className="numbers">
    {Array.from({ length: 90 }, (_, i) => i + 1).map(n => {
     const taken = assigned.includes(n);
     const picked = selected.includes(n);
     const state = taken ? 'assigned' : picked ? 'selected' : 'free';
     const label = taken ? 'assegnato' : picked ? 'selezionato' : available ? 'libero' : 'disponibilità da verificare';
     return <button type="button" key={n} className={state}
      disabled={!available || busy || !!pending || taken} aria-pressed={picked && !taken}
      aria-label={`Numero ${n}, ${label}`}
      onClick={() => {
       if (!selected.includes(n)) {
        void publishNumberChoice('cesta', n).then(sent => { if (!sent) setNotice('Animazione non inviata ai dispositivi remoti: verifica la connessione e l’accesso.'); });
       }
       setSelected(s => s.includes(n) ? s.filter(x => x !== n) : [...s, n].sort((a, b) => a - b));
      }}>
      {String(n).padStart(2, '0')}
      {state !== 'free' && <span aria-hidden="true">{taken ? '🔒︎' : '✓'}</span>}
     </button>;
    })}
   </div>
   <div className="selection-summary" aria-live="polite">
    <span>{selected.length === 1 ? '1 numero selezionato' : `${selected.length} numeri selezionati`}</span>
    <strong>{validContributionPricing(campaign) ? formatContribution(contributionTotalCents(campaign, selected.length)) : '—'}</strong>
   </div>
  </section>
  <style jsx>{`
   main :global(h1) { font-size: clamp(1.5rem, 3vw, 2.2rem); font-weight: 750; margin: 18px 0 8px; color: #173d2b; }
   main > a { color: #376b50; font-weight: 700; }
   .lookup { margin: 24px 0; padding: 22px; background: #f5f8f2; border: 1px solid #d5dfd5; border-radius: 18px; }
   .lookup h2 { color: #173d2b; font-size: 1.3rem; margin: 0; }
   .lookup p { margin: 10px 0; }
   .lookup form label { display: block; font-weight: 700; margin-bottom: 6px; }
   .lookup form div { display: flex; gap: 8px; }
   .lookup input { width: 110px; padding: 10px; background: white; color: #173d2b; border: 1px solid #718477; border-radius: 8px; }
   .lookup button { padding: 10px 20px; color: white; background: #176f50; border: 0; border-radius: 8px; cursor: pointer; }
   .board { margin: 24px 0; padding: clamp(12px, 3vw, 28px); border: 1px solid #d5dfd5; border-radius: 24px; background: #f5f8f2; box-shadow: 0 12px 32px #24493416; }
   .board-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px; padding: clamp(16px, 3vw, 26px); border-radius: 17px; color: #fff; background: radial-gradient(ellipse at top right, #477758, transparent 70%), #173d2b; }
   .board-header h2 { color: #fff; font-weight: 750; margin: 0; font-size: clamp(1.45rem, 4vw, 2.25rem); }
   .board-header p { margin: 6px 0 0; color: #e5efe5; }
   .availability { padding: 8px 13px; border-radius: 12px; background: #eff7eb; color: #173d2b; font-size: .875rem; }
   .availability strong { font-size: 1.3rem; }
   .legend { display: flex; flex-wrap: wrap; gap: 9px 16px; padding: 16px 0; font-size: .875rem; }
   .legend span { display: inline-flex; gap: 6px; align-items: center; }
   .dot { width: 12px; height: 12px; border: 1px solid #869c89; border-radius: 50%; }
   .numbers { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: clamp(6px, 1vw, 10px); padding: clamp(14px, 3vw, 24px); border: 1px solid #d5e4d8; border-radius: 18px; background: #eaf2e9; }
   .numbers button { position: relative; min-height: 44px; padding: 4px; border: 1px solid #becdbf; border-radius: 11px; font-size: clamp(.95rem, 2vw, 1.2rem); font-weight: 750; font-variant-numeric: tabular-nums; }
   .numbers button span { position: absolute; top: 2px; right: 4px; font-size: .65em; }
   .free { background: #fff; color: #173d2b; }
   .numbers .free:not(:disabled) { cursor: pointer; box-shadow: 0 2px 0 #d9e3d8; }
   .numbers .free:not(:disabled):hover { background: #e0efe0; border-color: #507b59; }
   .numbers button:focus-visible { outline: 3px solid #174c36; outline-offset: 2px; z-index: 1; }
   .selected { background: #176f50; color: #fff; }
   .numbers .selected:not(:disabled) { cursor: pointer; border-color: #10513c; }
   .assigned { background: #8c2826; color: #fff; } 
   .numbers button.assigned { border-color: #8c2826; opacity: 1; cursor: default; }
   .payment-form { padding: 22px; background: #f5f8f2; border: 1px solid #d5dfd5; border-radius: 18px; }
   .selection-summary { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; margin-top: 16px; padding: 10px 14px; border-radius: 12px; background: #e4eee2; color: #173d2b; }
   .selection-summary strong { font-size: 1.3rem; }
   @media (min-width: 640px) { .numbers { grid-template-columns: repeat(10, minmax(0, 1fr)); } }
  `}</style>
  <div className="payment-form" style={{display:'grid',gap:12,maxWidth:440}}><label>Nome e cognome <input value={name} disabled={busy||!!pending} onChange={e=>setName(e.target.value)} style={{display:'block',width:'100%',padding:'12px',marginTop:6,backgroundColor:'#fff',color:'#263d30',border:'1px solid #718477',borderRadius:6,fontSize:16}} /></label><label>Email <input type="email" value={email} disabled={busy||!!pending} onChange={e=>setEmail(e.target.value)} style={{display:'block',width:'100%',padding:'12px',marginTop:6,backgroundColor:'#fff',color:'#263d30',border:'1px solid #718477',borderRadius:6,fontSize:16}} /></label><label><input type="checkbox" checked={confirmed} disabled={busy||!!pending} onChange={e=>setConfirmed(e.target.checked)} /> Confermo di aver ricevuto il pagamento in contanti</label><button type="button" onClick={submit} disabled={busy || (!available && !pending)} style={{padding:14,background:'#a8433f',color:'white',border:0,borderRadius:8}}>{busy?'Registrazione in corso…':pending?'Riprova la stessa operazione':'Conferma incasso e assegna numeri'}</button></div>
  <p role="status">{notice}</p>{pending && <p>La richiesta è conservata per consentire un nuovo tentativo sicuro. Controlla le ricevute prima di chiudere questa scheda.</p>}
 </main>;
}
