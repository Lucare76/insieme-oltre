import { type Movement } from "./accounting";
export type LedgerRow = { item: Movement; cashIn:number; cashOut:number; bankIn:number; bankOut:number; cash:number; bank:number };
/** Calcolo sui movimenti attivi, sempre in ordine cronologico, prima del filtro annuale. */
export function generalLedger(items: Movement[], year: string) {
 let cash=0, bank=0, openingCash=0, openingBank=0;
 const rows:LedgerRow[]=[];
 const ordered=items.filter(x=>!x.cancelled).slice().sort((a,b)=>a.date.localeCompare(b.date)||(a.created_at||"").localeCompare(b.created_at||"")||a.id.localeCompare(b.id));
 for(const item of ordered){
  let cashIn=0,cashOut=0,bankIn=0,bankOut=0;
  if(item.kind==="transfer"){
   if(item.account==="cash"){cashOut=item.amount_cents;bankIn=item.amount_cents;}else{bankOut=item.amount_cents;cashIn=item.amount_cents;}
  }else if(item.kind==="expense"){
   if(item.account==="cash")cashOut=item.amount_cents;else bankOut=item.amount_cents;
  }else{
   if(item.account==="cash")cashIn=item.amount_cents;else bankIn=item.amount_cents;
  }
  cash+=cashIn-cashOut;bank+=bankIn-bankOut;
  if(year&&item.date.slice(0,4)<year){openingCash=cash;openingBank=bank;}
  if(!year||item.date.startsWith(year+"-"))rows.push({item,cashIn,cashOut,bankIn,bankOut,cash,bank});
 }
 const ending=rows.at(-1);
 return {rows,openingCash,openingBank,cash:ending?.cash??openingCash,bank:ending?.bank??openingBank};
}
