"use client";
import { useCallback, useEffect, useState } from "react";
import { MixedFundraisingDelivery } from "./MixedFundraisingDelivery";
type Product = "panettone" | "candela";
type Stock = { project: string; product: Product; total_units: number; min_price_cents: number; inventory_adjustment_units?: number };
type Adjustment = { id: string; product: Product; before_units: number; counted_units: number; delta_units: number; reason: string; created_at:string };
type Sale = { id: string; product: Product; quantity: number; amount_cents: number; volunteer: string; sale_date: string; account: "cash" | "bank"; cancelled_at: string | null; created_at: string; existing_income: boolean; movement_id: string };
type Receipt = {id:string;number:number;issued_on:string;amount_cents:number;name:string;description:string};
const name: Record<Product, string> = { panettone: "Panettoni", candela: "Candele" };
const price: Record<Product, number> = { panettone: 20, candela: 5 };
const money = (c: number) => (c / 100).toLocaleString("it-IT",{ style:"currency",currency:"EUR" });
const now = () => new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Rome"}).format(new Date());

export function FundraisingOperations({ project, api, canWrite, onAccountingChange }: {
 project: string;
 api: (path:string, init?: RequestInit) => Promise<Response>;
 canWrite: boolean;
 onAccountingChange: () => Promise<void>;
}) {
 const [receipts,setReceipts] = useState<Receipt[]>([]);
 const [existingIncome,setExistingIncome] = useState(false);
 const [mixed,setMixed] = useState(false);
 const [selectedReceipt,setSelectedReceipt] = useState("");
 const [linkSale,setLinkSale] = useState("");
 const [confirmed,setConfirmed] = useState(false);
 const loadReceipts = async () => {
  try { const r=await api("fundraising?view=receipts"); const d=await r.json() as {receipts:Receipt[]}; setReceipts(d.receipts); }
  catch(e) {setMessage(e instanceof Error?e.message:"Impossibile caricare le ricevute.");}
 };
 const [stock, setStock] = useState<Stock[]>([]);
 const [sales, setSales] = useState<Sale[]>([]);
 const [adjustments,setAdjustments] = useState<Adjustment[]>([]);
 const [adjustProduct,setAdjustProduct] = useState<Product>("panettone");
 const [counted,setCounted] = useState("");
 const [adjustReason,setAdjustReason] = useState("");
 const [loaded,setLoaded] = useState(false);
 const [busy,setBusy] = useState(false);
 const [message,setMessage] = useState("");
 const [product,setProduct] = useState<Product>("panettone");
 const [quantity,setQuantity] = useState(1);
 const [amount,setAmount] = useState("20");
 const [volunteer,setVolunteer] = useState("");
 const [account,setAccount] = useState<"cash"|"bank">("cash");
 const [date,setDate] = useState(now);
 const [stockProduct,setStockProduct] = useState<Product>("panettone");
 const [units,setUnits] = useState("0");
 const refresh = useCallback(async () => {
  const r = await api("fundraising?project="+encodeURIComponent(project));
  const data = await r.json() as {stock:Stock[],sales:Sale[],adjustments?:Adjustment[]};
  setStock(data.stock); setSales(data.sales); setAdjustments(data.adjustments??[]); setLoaded(true);
 },[project,api]);
 useEffect(()=>{ let active=true; queueMicrotask(()=>{setLoaded(false); setMessage("");});
  void refresh().catch(e=>{if(active)setMessage(e instanceof Error?e.message:"Impossibile caricare le consegne.");});
  return ()=>{active=false;};
 },[refresh]);
 const sold = (p:Product) => sales.filter(s=>s.product===p && !s.cancelled_at).reduce((n,s)=>n+s.quantity,0);
 const total = (p:Product) => stock.find(s=>s.product===p)?.total_units ?? 0;
 const adjustment = (p:Product) => stock.find(s=>s.product===p)?.inventory_adjustment_units ?? 0;
 const available = (p:Product) => total(p)+adjustment(p)-sold(p);
 const minReceived = (p:Product) => Math.max(0,sold(p)-adjustment(p));
 const countedNumber=Number(counted);
 const canAdjust=counted.trim()!=="" && Number.isInteger(countedNumber) && countedNumber>=0 && countedNumber<=1000000 && available(adjustProduct)>=0 && stock.some(s=>s.product===adjustProduct) && countedNumber!==available(adjustProduct) && adjustReason.trim().length>=10 && adjustReason.trim().length<=500;
 const doAction = async (payload:Record<string,unknown>, success:string) => {
  if(busy)return false;
  setBusy(true);setMessage("");
  let saved=false;
  try{
   await api("fundraising",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({project,...payload})});
   saved=true;
   await refresh();
   await onAccountingChange();
   setMessage(success);
  }catch(e){setMessage(saved?"Operazione salvata, ma aggiornamento non riuscito: aggiorna la pagina prima di riprovare.":e instanceof Error?e.message:"Operazione non riuscita; aggiorna prima di riprovare.");}
  finally{setBusy(false);}
  return saved;
 };
 const chooseProduct = (p:Product) => {setProduct(p);setAmount(String(quantity*price[p]));};
 const changeQty = (q:number) => {setQuantity(q);setAmount(String(q*price[product]));};
 const minimum = quantity*price[product];
 const actual = Number(amount.replace(",","."));
 return <section className="soci-card" aria-label="Gestione consegne solidali">
  <h3>Gestione prodotti e consegne</h3>
  <p>Registra qui una consegna: l'incasso entra automaticamente nella Contabilità e nel rendiconto. Non registrarlo una seconda volta.</p>
  <p>Se il versante lascia anche una donazione libera, registra solo il contributo dei beni qui. In Ricevute, collega l’incasso e compila «Donazione libera aggiuntiva» per emettere un unico documento.</p>
  {!loaded ? <div role="status">
   <p>{message ? "Impossibile caricare le giacenze." : "Caricamento giacenze…"}</p>
   {message && <button type="button" disabled={busy} onClick={() => {
    setMessage("");
    void refresh().catch(e => setMessage(e instanceof Error ? e.message : "Impossibile caricare le consegne."));
   }}>Riprova caricamento</button>}
  </div> : <>
   <div className="accounting-period">
    {(["panettone","candela"] as Product[]).map(p=><div key={p}>
     <span>{name[p]} disponibili</span>
     <strong>{available(p)} / {total(p)}</strong>
     <small>Consegnati: {sold(p)}{adjustment(p)!==0 && <> · Rettifiche: {adjustment(p)>0?"+":""}{adjustment(p)}</>}</small>
    </div>)}
   </div>
   {canWrite && <>
    <h4>Registra una consegna</h4>
    <label>Prodotti della consegna<select disabled={busy} value={mixed?"mixed":"single"} onChange={e=>setMixed(e.target.value==="mixed")}>
     <option value="single">Un solo prodotto</option><option value="mixed">Panettoni e candele insieme · un’unica ricevuta</option>
    </select></label>
    {mixed ? <MixedFundraisingDelivery key={project} project={project} available={available} busy={busy} onSave={doAction} /> : <>
    <form onSubmit={e=>{e.preventDefault();if(!Number.isInteger(quantity)||quantity<1||quantity>available(product)||!Number.isFinite(actual)||actual<=0||(!existingIncome&&actual<minimum))return;
     if(existingIncome){
      if(!selectedReceipt||!confirmed)return;
      void doAction({action:"use_receipt",sale_id:crypto.randomUUID(),receipt_id:selectedReceipt,product,quantity,amount,date,volunteer,confirm:true},
       "Consegna registrata e collegata alla ricevuta, senza un nuovo incasso.");
     } else void doAction({action:"sell",product,quantity,amount,date,volunteer,account}, "Consegna registrata e incasso contabilizzato.");}}>
     <div className="soci-grid">
      <label>Prodotto<select value={product} onChange={e=>chooseProduct(e.target.value as Product)}>
       <option value="panettone">Panettone · minimo 20 €</option><option value="candela">Candela · minimo 5 €</option>
      </select></label>
      <label>Quantità<input type="number" min={1} max={Math.max(1,available(product))} step={1} required value={quantity} onChange={e=>changeQty(Number(e.target.value))}/></label>
      <label>Contributo ricevuto (€)<input type="text" inputMode="decimal" required value={amount} onChange={e=>setAmount(e.target.value)} /></label>
      <label>Volontario che consegna<input required maxLength={120} value={volunteer} onChange={e=>setVolunteer(e.target.value)} placeholder="Nome del volontario"/></label>
      <label>Data<input type="date" required value={date} onChange={e=>setDate(e.target.value)}/></label>
      {!existingIncome && <label>Modalità incasso<select value={account} onChange={e=>setAccount(e.target.value as "cash"|"bank")}>
       <option value="cash">Contanti</option><option value="bank">Banca / bonifico</option>
      </select></label>}
     </div>
     <label className="soci-check"><input type="checkbox" checked={existingIncome} onChange={e=>{
      setExistingIncome(e.target.checked);setSelectedReceipt("");setConfirmed(false);if(e.target.checked)void loadReceipts();
     }}/> Incasso già registrato con ricevuta</label>
     {existingIncome && <>
      <label>Ricevuta già emessa<select value={selectedReceipt} onChange={e=>{setSelectedReceipt(e.target.value);setConfirmed(false);}}>
       <option value="">Seleziona la ricevuta</option>
       {receipts.map(r=><option key={r.id} value={r.id}>N. {r.number}/{r.issued_on.slice(0,4)} · {r.name} · {money(r.amount_cents)} · {r.description}</option>)}
      </select></label>
      <p>La consegna scala i prodotti e usa l’incasso indicato, senza crearne uno nuovo. L’importo è solo la parte relativa a questi prodotti.</p>
      <label className="soci-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Ho verificato che ricevuta, prodotti e importo corrispondono.</label>
     </>}
     <p>{existingIncome ? "Contributo ordinario di riferimento: " : "Minimo per questa consegna: "}<strong>{money(minimum*100)}</strong>. Disponibilità residua: <strong>{available(product)}</strong>.</p>
     <button className="primary" type="submit" disabled={busy || available(product)<quantity || quantity<1 || !Number.isInteger(quantity) || !Number.isFinite(actual) || actual<=0 || (!existingIncome && actual<minimum) || !volunteer.trim() || (existingIncome && (!selectedReceipt || !confirmed))}>
      {busy?"Salvataggio…":existingIncome?"Registra consegna con ricevuta":"Registra consegna e incasso"}
     </button>
    </form>
    </>}
    <details style={{marginTop:24}}>
     <summary><strong>Gestisci quantità disponibili</strong></summary>
     <p>Inserisci il totale dei prodotti ricevuti dall'associazione, non soltanto quelli rimasti. Le consegne e le rettifiche vengono conteggiate automaticamente. L'acquisto va registrato come spesa nella Contabilità.</p>
     <form onSubmit={e=>{e.preventDefault();void doAction({action:"stock",product:stockProduct,units:Number(units)},"Disponibilità aggiornata.");}}>
      <div className="soci-grid">
       <label>Prodotto<select value={stockProduct} onChange={e=>{const p=e.target.value as Product;setStockProduct(p);setUnits(String(total(p)));}}>
        <option value="panettone">Panettoni</option><option value="candela">Candele</option>
       </select></label>
       <label>Totale prodotti ricevuti<input type="number" min={minReceived(stockProduct)} max={1000000} step={1} required value={units} onChange={e=>setUnits(e.target.value)}/></label>
      </div>
      <button type="submit" disabled={busy || !Number.isInteger(Number(units)) || Number(units)<minReceived(stockProduct)}>Aggiorna disponibilità</button>
     </form>
    </details>
    <details style={{marginTop:24}}>
     <summary><strong>Rettifica inventariale (senza incasso)</strong></summary>
     <p>Indica la quantità effettivamente disponibile dopo il conteggio. Le differenze (ad esempio omaggi non registrati) restano separate dalle consegne, dalle ricevute e dalla contabilità.</p>
     <form onSubmit={async e=>{
      e.preventDefault();if(!canAdjust||busy)return;
      if(!window.confirm(`Confermi la rettifica di ${name[adjustProduct]} da ${available(adjustProduct)} a ${countedNumber} disponibili, senza modificare incassi o ricevute?`))return;
      if(await doAction({action:"reconcile_stock",id:crypto.randomUUID(),product:adjustProduct,expected_available:available(adjustProduct),counted:countedNumber,reason:adjustReason,confirm:true},"Rettifica inventariale registrata, nessun incasso modificato.")){setCounted("");setAdjustReason("");}
     }}>
      <div className="soci-grid">
       <label>Prodotto<select value={adjustProduct} onChange={e=>{setAdjustProduct(e.target.value as Product);setCounted("");}}>
        <option value="panettone">Panettoni</option><option value="candela">Candele</option>
       </select></label>
       <label>Giacenza fisica contata<input type="number" min={0} max={1000000} step={1} required value={counted} onChange={e=>setCounted(e.target.value)}/></label>
       <label>Motivazione<input required minLength={10} maxLength={500} value={adjustReason} onChange={e=>setAdjustReason(e.target.value)} placeholder="Es. verifica fisica / omaggi"/></label>
      </div>
      <p>Disponibilità registrata: <strong>{available(adjustProduct)}</strong>{counted.trim()!=="" && Number.isInteger(countedNumber) && <> · Differenza: <strong>{countedNumber-available(adjustProduct)}</strong></>}</p>
      <button type="submit" disabled={busy||!canAdjust}>Registra rettifica</button>
     </form>
    </details>
   </>}
   {adjustments.length>0&&<>
    <h4 style={{marginTop:24}}>Rettifiche inventariali</h4>
    <div className="soci-table-wrap"><table>
     <thead><tr><th>Data</th><th>Prodotto</th><th>Prima</th><th>Conteggiati</th><th>Differenza</th><th>Motivo</th></tr></thead>
     <tbody>{adjustments.map(a=><tr key={a.id}><td>{new Date(a.created_at).toLocaleDateString("it-IT",{timeZone:"Europe/Rome"})}</td><td>{name[a.product]}</td><td>{a.before_units}</td><td>{a.counted_units}</td><td>{a.delta_units>0?"+":""}{a.delta_units}</td><td>{a.reason}</td></tr>)}</tbody>
    </table></div>
   </>}
   <h4 style={{marginTop:24}}>Ultime consegne</h4>
   {!sales.length?<p>Nessuna consegna registrata.</p>:
   <div className="soci-table-wrap"><table>
    <thead><tr><th>Data</th><th>Prodotto</th><th>Quantità</th><th>Volontario</th><th>Incasso</th><th>Stato</th>{canWrite&&<th>Operazione</th>}</tr></thead>
    <tbody>{sales.map(s=><tr key={s.id}>
     <td>{s.sale_date}</td><td style={{textTransform:"uppercase"}}>{name[s.product]}</td><td>{s.quantity}</td><td style={{textTransform:"uppercase"}}>{s.volunteer}</td><td>{money(s.amount_cents)}</td>
     <td>{s.cancelled_at?"Annullata":s.existing_income?"Collegata a ricevuta":"Attiva"}</td>
     {canWrite&&<td>{!s.cancelled_at && !s.existing_income && sales.filter(x=>x.movement_id===s.movement_id&&!x.cancelled_at).length===1 && <button type="button" disabled={busy} onClick={()=>{
      setLinkSale(linkSale===s.id?"":s.id);setSelectedReceipt("");setConfirmed(false);void loadReceipts();
     }}>Collega ricevuta</button>}
     {linkSale===s.id&&!s.cancelled_at&&!s.existing_income&&<div>
      <label>Ricevuta già emessa<select value={selectedReceipt} onChange={e=>{setSelectedReceipt(e.target.value);setConfirmed(false);}}>
       <option value="">Seleziona la ricevuta</option>{receipts.map(r=><option key={r.id} value={r.id}>N. {r.number}/{r.issued_on.slice(0,4)} · {r.name} · {money(r.amount_cents)} · {r.description}</option>)}
      </select></label>
      <p>L’entrata di {money(s.amount_cents)} creata dalla consegna sarà annullata; la ricevuta rimane valida e i prodotti restano scalati.</p>
      <label className="soci-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Confermo che questa consegna è già compresa nella ricevuta selezionata.</label>
      <button type="button" disabled={busy||!selectedReceipt||!confirmed} onClick={()=>{
       void doAction({action:"reconcile_receipt",sale_id:s.id,receipt_id:selectedReceipt,product:s.product,
        quantity:s.quantity,amount:String(s.amount_cents/100),date:s.sale_date,volunteer:s.volunteer,confirm:true},
        "Consegna collegata alla ricevuta e doppia entrata rettificata.");
      }}>Collega e rettifica</button>
     </div>}
     {!s.cancelled_at && <button type="button" disabled={busy} onClick={()=>{
      const reason=window.prompt("Motivo dell'annullamento (minimo 10 caratteri):");
      if(reason===null)return;
      if(reason.trim().length<10){setMessage("Indica almeno 10 caratteri.");return;}
      if(!window.confirm(s.existing_income?"Annullare la consegna e ripristinare i prodotti? La ricevuta e l’incasso restano validi.":"Annullare l’intera consegna e il suo incasso? Se comprende panettoni e candele saranno ripristinati entrambi."))return;
      void doAction({action:"cancel",product:s.product,sale_id:s.id,reason},s.existing_income?"Consegna annullata e prodotti ripristinati; incasso e ricevuta restano validi.":"Consegna annullata, disponibilità ripristinata e contabilità aggiornata.");
     }}>Annulla</button>}</td>}
    </tr>)}</tbody>
   </table></div>}
  </>}
  {message&&<p className="soci-message" role="status">{message}</p>}
 </section>;
}
