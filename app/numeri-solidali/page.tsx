'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';

export default function NumeriSolidali() {
 const [assigned,setAssigned]=useState<number[]>([]), [selected,setSelected]=useState<number[]>([]), [status,setStatus]=useState('Caricamento disponibilità…');
 useEffect(()=>{const controller=new AbortController(); fetch('/api/numeri-solidali',{cache:'no-store',signal:controller.signal}).then(async r=>{if(!r.ok)throw Error();const d=await r.json();setAssigned(d.assigned);setStatus('');}).catch(()=>{if(!controller.signal.aborted)setStatus('Disponibilità temporaneamente non disponibile. Riprova più tardi.');});return()=>controller.abort();},[]);
 const choice=selected.map(n=>String(n).padStart(2,'0')).join(', ');
 return <main style={{maxWidth:1000,margin:'0 auto',padding:'32px 20px 70px',fontFamily:'Arial,sans-serif',color:'#263d30'}}>
  <Link href="/">← Insieme Oltre</Link><p style={{marginTop:40,color:'#a8433f',letterSpacing:2}}>NATALE SOLIDALE</p><h1 style={{font:'48px Georgia,serif'}}>Un numero, un sorriso in più.</h1><p>Un contributo di 1 € per numero sostiene le attività di Insieme Oltre ODV. Il premio è un panettone.</p><p>Estrazione del 22 dicembre 2026 sulla ruota di Napoli: vince il primo numero assegnato nell’ordine dei numeri estratti.</p>
  <h2>Scegli i tuoi numeri</h2><p>La disponibilità può cambiare. I numeri sono assegnati dall’associazione dopo la conferma del pagamento in contanti.</p>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(52px,1fr))',gap:8,margin:'24px 0'}}>{Array.from({length:90},(_,i)=>i+1).map(n=><button type="button" key={n} disabled={!!status||assigned.includes(n)} aria-pressed={selected.includes(n)} onClick={()=>setSelected(s=>s.includes(n)?s.filter(x=>x!==n):[...s,n].sort((a,b)=>a-b))} style={{padding:12,border:'1px solid #ccd5ca',borderRadius:8,background:assigned.includes(n)?'#ddd':selected.includes(n)?'#a8433f':'white',color:selected.includes(n)?'white':'#263d30'}}>{String(n).padStart(2,'0')}</button>)}</div>
  <p role="status">{status || 'Grigio: assegnato · Rosso: selezionato'}</p>{selected.length>0 && <section><h2>Numeri scelti: {choice}</h2><p>Totale: {selected.length},00 €. La selezione non blocca i numeri: contatta l’associazione per accordarti sul pagamento.</p><a href={'mailto:info@insiemeoltreischia.it?subject='+encodeURIComponent('Numeri solidali')+'&body='+encodeURIComponent(`Buongiorno, vorrei informazioni sui numeri ${choice}.`)}>Contatta l’associazione</a></section>}
 </main>;
}
