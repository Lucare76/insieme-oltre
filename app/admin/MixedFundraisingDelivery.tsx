"use client";
import { useState } from "react";
import { parseCents } from "../../lib/accounting";
import { fundraisingDescription } from "../../lib/fundraisingDescription";

export function MixedFundraisingDelivery({project, available, busy, onSave}: {
  project: string;
  available: (product: "panettone" | "candela") => number;
  busy: boolean;
  onSave: (payload: Record<string, unknown>, success: string) => Promise<boolean>;
}) {
  const [id, setId] = useState(() => crypto.randomUUID());
  const [panettoni, setPanettoni] = useState(1);
  const [candele, setCandele] = useState(1);
  const [panettoneAmount, setPanettoneAmount] = useState("20");
  const [candelaAmount, setCandelaAmount] = useState("5");
  const [saved, setSaved] = useState(false);
  const total = (parseCents(panettoneAmount) ?? 0) + (parseCents(candelaAmount) ?? 0);
  const valid = Number.isInteger(panettoni) && panettoni >= 1 && panettoni <= Math.min(10000, available("panettone")) &&
    Number.isInteger(candele) && candele >= 1 && candele <= Math.min(10000, available("candela")) &&
    (parseCents(panettoneAmount) ?? 0) >= panettoni * 2000 && (parseCents(candelaAmount) ?? 0) >= candele * 500;
  const description = fundraisingDescription([{product:"panettone",quantity:panettoni},{product:"candela",quantity:candele}],project);
  return <form onSubmit={e => {
    e.preventDefault();
    if (busy || saved || !valid) return;
    const values = Object.fromEntries(new FormData(e.currentTarget));
    void onSave({...values,action:"sell_mixed",id,panettoni,candele,panettone_amount:panettoneAmount,candela_amount:candelaAmount},
      "Consegna mista registrata con un solo incasso. In Ricevute scegli Raccolta fondi e collega questa entrata: le quantità sono già compilate.")
      .then(result => {if (result) setSaved(true);});
  }}>
    <p>Per la stessa persona inserisci entrambi i prodotti qui: verrà creato un solo incasso da collegare a una sola ricevuta.</p>
    <fieldset disabled={busy || saved} style={{border:0,padding:0}}>
      <div className="soci-grid">
        <label>Numero panettoni<input type="number" min={1} max={Math.min(10000,available("panettone"))} step={1} required value={panettoni} onChange={e => {const n=Number(e.target.value);setPanettoni(n);setPanettoneAmount(String(n*20));}} /></label>
        <label>Contributo panettoni (€)<input inputMode="decimal" required value={panettoneAmount} onChange={e=>setPanettoneAmount(e.target.value)} /></label>
        <label>Numero candele<input type="number" min={1} max={Math.min(10000,available("candela"))} step={1} required value={candele} onChange={e => {const n=Number(e.target.value);setCandele(n);setCandelaAmount(String(n*5));}} /></label>
        <label>Contributo candele (€)<input inputMode="decimal" required value={candelaAmount} onChange={e=>setCandelaAmount(e.target.value)} /></label>
        <label>Volontario che consegna<input name="volunteer" required maxLength={120} /></label>
        <label>Data<input name="date" type="date" required defaultValue={new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Rome"}).format(new Date())} /></label>
        <label>Modalità incasso<select name="account"><option value="cash">Contanti</option><option value="bank">Banca / bonifico</option></select></label>
      </div>
      <p>{description}</p>
      <p>Totale incasso: <strong>{(total/100).toLocaleString("it-IT",{style:"currency",currency:"EUR"})}</strong>. Disponibili: {available("panettone")} panettoni e {available("candela")} candele.</p>
      <button className="primary" disabled={!valid} type="submit">Registra consegna mista e unico incasso</button>
    </fieldset>
    {saved && <button type="button" onClick={()=>{setId(crypto.randomUUID());setSaved(false);}}>Registra un’altra consegna mista</button>}
  </form>;
}
