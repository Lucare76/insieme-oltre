'use client';
import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { cardPrize, contributionOffer, contributionTotalCents, drawingRule, formatContribution, validContributionPricing, type NumberCampaign } from '../../lib/numberCampaign';

export default function NumeriSolidali() {
 const [campaign,setCampaign]=useState<NumberCampaign|null>(null);
 const [assigned,setAssigned]=useState<number[]>([]), [selected,setSelected]=useState<number[]>([]), [status,setStatus]=useState('Caricamento disponibilità…');
 useEffect(()=>{const controller=new AbortController(); fetch('/api/numeri-solidali?campaign=cesta',{cache:'no-store',signal:controller.signal}).then(async r=>{if(!r.ok)throw Error();const d=await r.json();setAssigned(d.assigned);setCampaign(d.campaign);setStatus(d.campaign?.status==='active'?'':'Iniziativa conclusa.');}).catch(()=>{if(!controller.signal.aborted)setStatus('Disponibilità temporaneamente non disponibile. Riprova più tardi.');});return()=>controller.abort();},[]);
 const [sending,setSending]=useState(false), [feedback,setFeedback]=useState('');
 const [animated,setAnimated]=useState<{number:number; id:number}|null>(null);
 useEffect(()=>{ if(!animated)return; const timer=window.setTimeout(()=>setAnimated(null),1800); return()=>window.clearTimeout(timer); },[animated]);
 const priceReady = validContributionPricing(campaign);
 const total = priceReady ? contributionTotalCents(campaign, selected.length) : 0;
 async function submit(event: FormEvent<HTMLFormElement>) {
  event.preventDefault(); if(sending || !selected.length || campaign?.status !== 'active' || !priceReady) return;
  const form=event.currentTarget, values=new FormData(form); setSending(true); setFeedback('');
  try { const response=await fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:`${values.get('nome')} ${values.get('cognome')}`,email:values.get('email'),phone:'',role:'Altro',message:`Richiesta numeri per card Decò da 25 € e scatola con prodotti natalizi: ${selected.map(n=>String(n).padStart(2,'0')).join(', ')}. Totale previsto: ${formatContribution(total)}.`,privacy:values.get('privacy')==='on',website:''}),signal:AbortSignal.timeout(15000)}); const result=await response.json(); if(!response.ok) throw new Error(result.message || 'Invio non riuscito.'); setFeedback('Richiesta inviata. Ti contatteremo per il pagamento: dopo la conferma riceverai una sola email con il riepilogo dei numeri e la ricevuta allegata.');form.reset();setSelected([]); } catch(error) {setFeedback(error instanceof Error ? error.message : 'Invio non confermato. Riprova o contattaci.');} finally {setSending(false);}
 }
 const choice=selected.map(n=>String(n).padStart(2,'0')).join(', ');
 return <main style={{maxWidth:1000,margin:'0 auto',padding:'32px 20px 70px',fontFamily:'Arial,sans-serif',color:'#263d30'}}>
  {animated && <div className="number-celebration" aria-hidden="true"><div key={animated.id} className="number-celebration-card"><span>NUMERO SCELTO</span><strong>{String(animated.number).padStart(2,'0')}</strong><small>La scelta sarà confermata dopo il pagamento</small></div></div>}
  <Link href="/">← Insieme Oltre</Link><p style={{marginTop:40,color:'#a8433f',letterSpacing:2}}>NATALE SOLIDALE</p><h1 style={{font:'48px Georgia,serif'}}>Un numero, un sorriso in più.</h1><p><strong>{priceReady ? contributionOffer(campaign) : 'Tariffa in caricamento…'}</strong> sostiene le attività di Insieme Oltre ODV. Il premio comprende <strong>{campaign?.prize || cardPrize}</strong>.</p><p>{campaign ? drawingRule(campaign.draw_on,campaign.draw_method) : 'Caricamento della nuova iniziativa…'}</p><p><Link href="/numeri-solidali/archivio">Consulta il tabellone concluso del panettone →</Link></p>
  <h2>Scegli i tuoi numeri</h2><p><Link href="/numeri-solidali/disponibili" style={{fontWeight:800,color:"#165b3e"}}>🔎 Consulta solo i numeri ancora disponibili →</Link></p><p>La disponibilità può cambiare. I numeri sono assegnati dall’associazione dopo la conferma del pagamento in contanti.</p>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(52px,1fr))',gap:8,margin:'24px 0'}}>{Array.from({length:90},(_,i)=>i+1).map(n=><button type="button" key={n} disabled={!!status||!priceReady||assigned.includes(n)} aria-pressed={selected.includes(n)} onClick={()=>{if(!selected.includes(n))setAnimated({number:n,id:Date.now()});setSelected(s=>s.includes(n)?s.filter(x=>x!==n):[...s,n].sort((a,b)=>a-b));}} style={{padding:12,border:'1px solid #ccd5ca',borderRadius:8,background:assigned.includes(n)?'#ddd':selected.includes(n)?'#a8433f':'white',color:selected.includes(n)?'white':'#263d30'}}>{String(n).padStart(2,'0')}</button>)}</div>
  <p role="status">{status || 'Grigio: assegnato · Rosso: selezionato'}</p>{selected.length>0 && <section><h2>Numeri scelti: {choice}</h2><p>Totale: {formatContribution(total)}. La selezione non blocca i numeri: contatta l’associazione per accordarti sul pagamento.</p><form onSubmit={submit} style={{display:'grid',gap:12,maxWidth:440,marginTop:20}}><label>Nome <input name="nome" autoComplete="given-name" required maxLength={59} style={{display:'block',width:'100%',padding:10}} /></label><label>Cognome <input name="cognome" autoComplete="family-name" required maxLength={60} style={{display:'block',width:'100%',padding:10}} /></label><label>Email <input name="email" type="email" autoComplete="email" required maxLength={254} style={{display:'block',width:'100%',padding:10}} /></label><label><input type="checkbox" name="privacy" required /> Ho letto l’<Link href="/privacy-policy" target="_blank">informativa sulla privacy</Link>.</label><button disabled={sending} type="submit" style={{padding:14,background:'#a8433f',color:'white',border:0,borderRadius:8}}>{sending?'Invio in corso…':'Invia richiesta'}</button><p>La ricevuta e il riepilogo saranno inviati insieme dopo la conferma del pagamento in contanti.</p></form></section>}<p role="status" aria-live="polite">{feedback}</p>
 <style jsx>{`
 .number-celebration { position:fixed; inset:0; z-index:999; display:grid; place-items:center; background:rgba(4,23,20,.72); perspective:1000px; pointer-events:none; }
 .number-celebration-card { display:grid; justify-items:center; gap:8px; padding:24px 32px; border-radius:28px; background:linear-gradient(145deg,#ffe897,#e9a932); color:#173b2c; box-shadow:0 24px 80px #0008,0 0 70px #ffc94a99; animation:reveal 1.8s ease both; max-width:80vw; text-align:center; }
 .number-celebration-card span { font-weight:800; letter-spacing:.08em; }
 .number-celebration-card strong { font-size:clamp(100px,25vw,220px); line-height:1; text-shadow:0 7px 0 #b77525; }
 .number-celebration-card small { font-size:14px; }
 @keyframes reveal { 0% { opacity:0; transform:rotateY(-120deg) scale(.3); } 25% { opacity:1; transform:rotateY(15deg) scale(1.05); } 40%,80% { opacity:1; transform:rotateY(0) scale(1); } 100% { opacity:0; transform:scale(.85); } }
 @media (prefers-reduced-motion:reduce) { .number-celebration-card { animation:none; } }
 `}</style>
 </main>;
}
