'use client';
import { useState } from 'react';
import NumberArchive from '../../numeri-solidali/NumberArchive';
export default function ArchivedNumbersAdmin() {
 const [lookupNumber,setLookupNumber]=useState(''), [lookupResult,setLookupResult]=useState<{assigned:boolean; number:number; name?:string; email?:string; receipt?:number; issued_on?:string}|null>(null), [lookupError,setLookupError]=useState(''), [looking,setLooking]=useState(false);
 async function lookup(event: React.FormEvent) {
  event.preventDefault(); setLookupResult(null); setLookupError('');
  if (!/^\d{1,2}$/.test(lookupNumber) || Number(lookupNumber)<1 || Number(lookupNumber)>90) { setLookupError('Inserisci un numero da 1 a 90.'); return; }
  let token=''; try {token=JSON.parse(localStorage.getItem('insieme_oltre_admin_session')||'null')?.access_token||'';}catch{}
  if (!token) { setLookupError('Accedi prima dall’area amministrativa.'); return; }
  setLooking(true);
  try {
   const response=await fetch('/api/numeri-solidali/ricerca?numero='+Number(lookupNumber),{headers:{Authorization:`Bearer ${token}`},cache:'no-store'});
   const data=await response.json();
   if (!response.ok) throw new Error(data.error || 'Ricerca non disponibile.');
   setLookupResult(data);
  } catch (error) { setLookupError(error instanceof Error ? error.message : 'Ricerca non disponibile.'); }
  finally { setLooking(false); }
 }
 return <main style={{maxWidth:1000,margin:'32px auto',padding:'0 20px',color:'#173d2b'}}>
 <a href="/admin">← Area amministrativa</a><p><a href="/admin/card-spesa-solidale">Gestisci la card spesa Decò da 25 € e la scatola natalizia →</a></p>
 <h2>Ricerca nello storico del panettone</h2><p>I dati dei partecipanti restano riservati all’associazione.</p>
 <form onSubmit={lookup}><label>Numero da 1 a 90 <input type="number" min="1" max="90" required value={lookupNumber} onChange={e=>{setLookupNumber(e.target.value);setLookupResult(null);setLookupError('');}} /></label><button disabled={looking} type="submit">{looking?'Ricerca…':'Cerca'}</button></form>
 <div role="status">{lookupError && <p>{lookupError}</p>}{lookupResult && (lookupResult.assigned?<p>Numero <strong>{lookupResult.number}</strong> assegnato a <strong>{lookupResult.name}</strong><br/>Email: {lookupResult.email}<br/>Ricevuta n. {lookupResult.receipt}/{lookupResult.issued_on?.slice(0,4)}</p>:<p>Numero non assegnato.</p>)}</div>
 <NumberArchive />
 </main>;
}
