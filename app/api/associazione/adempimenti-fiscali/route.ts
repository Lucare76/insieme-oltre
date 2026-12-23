import { authorize, AssociationError, jsonBody, privateHeaders, service, uuid } from "../../../../lib/associationServer";
import { fiscalReport, fiscalCsv, validPersonalTaxCode, type FiscalSource } from "../../../../lib/fiscalCompliance";

import { EON00_ISSUER, fiscalEon00, type EonRefund } from "../../../../lib/fiscalEon00";

export const runtime = "nodejs";
const reply = (data: unknown, status=200) => Response.json(data,{status,headers:privateHeaders});
const currentYear = () => Number(new Intl.DateTimeFormat("it-IT",{year:"numeric",timeZone:"Europe/Rome"}).format(new Date()));
function yearOf(value: unknown) {
  if (!/^\d{4}$/.test(String(value)) || Number(value)<2026 || Number(value)>currentYear())
    throw new AssociationError("Anno non valido.");
  return Number(value);
}
async function pages<T>(path:string): Promise<T[]> {
  const items:T[]=[];
  for(let offset=0;;offset+=500) {
    const page=await (await service(path+"&offset="+offset+"&limit=500")).json() as T[];
    items.push(...page);
    if(page.length<500)return items;
  }
}
async function report(year:number) {
  const source = await pages<FiscalSource>("/rest/v1/association_fiscal_sources?select=*&date=gte."+year+"-01-01&date=lt."+(year+1)+"-01-01&order=date.asc,id.asc");
  return fiscalReport(source);
}
type Outcome={id:string;status:string;protocol:string;note:string;recorded_at:string};
async function outcomes(year:number) {
  return pages<Outcome>("/rest/v1/association_fiscal_outcomes?select=id,status,protocol,note,recorded_at&tax_year=eq."+year+"&order=recorded_at.desc,id.asc");
}
const post = (body:unknown) => ({method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
async function handle(request:Request) {
  const actor=await authorize(request,true);
  const params=new URL(request.url).searchParams;
  if(request.method==="GET") {
    const year=yearOf(params.get("year"));
    if(params.has("archive")) {
      const id=params.get("archive");
      if(!uuid(id))throw new AssociationError("Esito non valido.");
      const [entry]=await (await service("/rest/v1/association_fiscal_outcomes?id=eq."+id+"&tax_year=eq."+year+"&select=snapshot")).json();
      if(!entry)throw new AssociationError("Esito non trovato.",404);
      return new Response(fiscalCsv(entry.snapshot),{headers:{...privateHeaders,"Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="snapshot-locale-'+year+'.csv"'}});
    }
    const [data,history]=await Promise.all([report(year),outcomes(year)]);
    if(params.get("download")==="csv") {
      if(data.pending)throw new AssociationError("Risolvi prima tutte le anomalie.",409);
      return new Response(fiscalCsv(data.donors),{headers:{...privateHeaders,"Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="prospetto-fiscale-'+year+'-NON-TELEMATICO.csv"'}});
    }
    return reply({...data,history});
  }
  const body=await jsonBody(request);
  const year=yearOf(body.year);
  if(body.action==="eon00") {
    if(year>=currentYear()||body.confirmed!==true)throw new AssociationError("Conferma i dati di un’annualità chiusa, incluse tutte le restituzioni.");
    if(typeof body.email!=="string"||!Array.isArray(body.refunds)||body.refunds.length>5000)throw new AssociationError("Dati del tracciato non validi.");
    const refunds:EonRefund[]=body.refunds.map(r=>{
      if(!r||typeof r!=="object"||typeof r.tax_code!=="string"||typeof r.original_year!=="number"||typeof r.amount_cents!=="number")throw new AssociationError("Restituzione non valida.");
      return {tax_code:r.tax_code,original_year:r.original_year,amount_cents:r.amount_cents};
    });
    const [data,history]=await Promise.all([report(year),outcomes(year)]);
    if(data.pending||history.some(h=>h.status==="accepted"))throw new AssociationError("Risolvi le anomalie; per annualità già acquisite gestisci la rettifica separatamente.",409);
    let content:string;
    try{content=fiscalEon00({year,issuer:EON00_ISSUER,email:body.email.trim(),donors:data.donors,refunds});}
    catch(e){throw new AssociationError(e instanceof Error?e.message:"Tracciato non valido.");}
    return new Response(content,{headers:{...privateHeaders,"Content-Type":"application/octet-stream","Content-Disposition":'attachment; filename="EON00-'+year+'-DA-CONTROLLARE.txt"'}});
  }
  if(body.action==="review") {
    if(!uuid(body.id) || !["eligible","excluded","opposed"].includes(String(body.decision)) ||
      typeof body.reason!=="string" || body.reason.trim().length<5 || body.reason.length>500)
      throw new AssociationError("Indica esito e motivazione (5–500 caratteri).");
    const {items}=await report(year);
    const row=items.find(r=>r.id===body.id);
    if(!row)throw new AssociationError("Movimento non trovato nell’anno.",404);
    if(body.version!==row.version || body.receipt_id!==row.receipt_id)throw new AssociationError("Dati variati. Ricarica.",409);
    const cf=typeof body.tax_code==="string"?body.tax_code.trim().toUpperCase():"";
    if(body.decision==="eligible" && !validPersonalTaxCode(cf||row.tax_code||""))
      throw new AssociationError("Codice fiscale persona fisica non valido.");
    if(body.decision==="eligible" && (row.cancelled||row.financial||row.account!=="bank"||row.category!=="Donazioni"||row.receipt_type==="fundraising"))
      throw new AssociationError("Movimento non ammissibile.");
    if(cf&&!validPersonalTaxCode(cf))throw new AssociationError("Codice fiscale non valido.");
    await service("/rest/v1/rpc/association_fiscal_review",post({p_id:row.id,p_actor:actor.id,p_decision:body.decision,p_cf:cf||null,p_reason:body.reason.trim(),p_version:row.version,p_receipt:row.receipt_id}));
    return reply({ok:true});
  }
  if(body.action==="outcome") {
    if(year>=currentYear() || body.confirmed!==true)throw new AssociationError("Conferma l’esito di un’annualità chiusa.");
    if(!["accepted","rejected","not_sent"].includes(String(body.status)) ||
      typeof body.protocol!=="string" || body.protocol.length>100 ||
      typeof body.note!=="string" || body.note.trim().length<5 || body.note.length>1000 ||
      (body.status!=="not_sent"&&!body.protocol.trim()))throw new AssociationError("Verifica protocollo ed esito.");
    const [data,history]=await Promise.all([report(year),outcomes(year)]);
    if(history.some(r=>r.status==="accepted"))throw new AssociationError("Annualità già acquisita.",409);
    if(body.status==="accepted"&&(data.pending||(!data.donors.length&&body.refunds_only!==true)))throw new AssociationError("Prospetto non pronto; conferma eventuale invio di sole restituzioni.",409);
    await service("/rest/v1/association_fiscal_outcomes",post({tax_year:year,status:body.status,protocol:body.protocol.trim(),note:body.note.trim(),snapshot:data.donors,recorded_by:actor.id}));
    return reply({ok:true});
  }
  throw new AssociationError("Operazione non valida.");
}
async function dispatch(request:Request) {
  try{return await handle(request);}catch(e){return reply({error:e instanceof AssociationError?e.message:"Adempimenti fiscali non disponibili. Verifica la migrazione dedicata."},e instanceof AssociationError?e.status:503);}
}
export {dispatch as GET,dispatch as POST};
