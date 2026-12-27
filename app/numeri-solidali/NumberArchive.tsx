'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { NumberCampaign } from '../../lib/numberCampaign';
export default function NumberArchive() {
 const [data,setData] = useState<{assigned:number[];campaign:NumberCampaign}|null>(null);
 const [error,setError] = useState('');
 useEffect(()=>{
  const controller = new AbortController();
  fetch('/api/numeri-solidali?campaign=panettone',{cache:'no-store',signal:controller.signal})
   .then(async r=>{if(!r.ok)throw Error();setData(await r.json());})
   .catch(()=>{if(!controller.signal.aborted)setError('Archivio temporaneamente non disponibile. Riprova.');});
  return()=>controller.abort();
 },[]);
 return <section className="archive" aria-labelledby="archive-title">
  <p className="eyebrow">INSIEME OLTRE ODV · ARCHIVIO</p>
  <h1 id="archive-title">Panettone solidale</h1>
  <p>Tabellone concluso: le assegnazioni restano consultabili e non sono disponibili nuove partecipazioni.</p>
  {data?.campaign.winner_name && <div className="winner"><span>Premio assegnato a</span><strong>{data.campaign.winner_name}</strong><p>Grazie a tutte le persone che hanno partecipato.</p></div>}
  {error && <p role="status">{error}</p>}
  {data && <>
   <h2>Tabellone alla chiusura</h2><p>{data.assigned.length} numeri assegnati su 90 · premio: un panettone.</p>
   <div className="archive-grid">{Array.from({length:90},(_,i)=>i+1).map(n=><div key={n} className={data.assigned.includes(n)?'taken':''} aria-label={`Numero ${n}, ${data.assigned.includes(n)?'assegnato alla chiusura':'non assegnato alla chiusura'}`}>{String(n).padStart(2,'0')}</div>)}</div>
   <p>Verde: assegnato alla chiusura · chiaro: non assegnato alla chiusura</p>
  </>}
  <p><Link href="/numeri-solidali">Nuova iniziativa: card spesa Decò da 25 € e scatola natalizia →</Link></p>
  <p><Link href="/numeri-solidali/schermo-card-spesa">Apri lo schermo della card spesa →</Link></p>
  <style jsx>{`
   .archive{max-width:1000px;margin:0 auto;padding:36px 22px 60px;font-family:Arial,sans-serif;color:#173d2b}
   .eyebrow{letter-spacing:.14em;font-size:12px;font-weight:700;color:#8a6731}.archive h1{font-family:Georgia,serif;font-size:clamp(32px,5vw,56px);line-height:1.1;margin:14px 0}.archive p{line-height:1.6}
   .winner{padding:28px;margin:28px 0;background:#173d2b;color:#fff;border-radius:20px}.winner span,.winner strong{display:block}.winner strong{font-size:clamp(28px,5vw,48px);color:#f8d679;margin-top:8px}.winner p{margin-bottom:0}
   .archive-grid{display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:7px}.archive-grid div{text-align:center;padding:10px 0;background:#edf1e8;border:1px solid #d5dfd1;border-radius:8px;font-weight:bold;font-variant-numeric:tabular-nums}.archive-grid .taken{background:#176f50;color:white;border-color:#176f50}.archive :global(a){color:#176f50;font-weight:bold}
   @media(max-width:500px){.archive-grid{gap:4px}.archive-grid div{font-size:12px;padding:8px 0}}
  `}</style>
 </section>;
}
