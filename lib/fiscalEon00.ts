import { validPersonalTaxCode } from "./fiscalCompliance";

// Specifiche Erogazioni Enti Terzo Settore 25/10/2023, per annualità dal 2023.
export const EON00_ISSUER = { taxCode: "91019080638", name: "INSIEME OLTRE ODV", city: "BARANO D'ISCHIA", province: "NA" };
export type EonDonor = { tax_code: string; amount_cents: number };
export type EonRefund = EonDonor & { original_year: number };
type Issuer = typeof EON00_ISSUER;
type EonOptions = { year: number; issuer: Issuer; email: string; donors: EonDonor[]; refunds: EonRefund[]; mode?: "0"|"1"|"2"; protocol?: string; intermediary?: { taxCode:string; commitment:"1"|"2" } };
function fixed(value:string, length:number, label:string) {
  if (!value || value.length>length || !/^[\x20-\x7e]+$/.test(value)) throw new Error(label+": caratteri ASCII o lunghezza non validi.");
  return value.padEnd(length," ");
}
function entityTaxCode(cf:string) {
  if (!/^\d{11}$/.test(cf) || /^0+$/.test(cf)) return false;
  const sum=[...cf.slice(0,10)].reduce((s,c,i)=>{const n=Number(c)*(i%2?2:1);return s+(n>9?n-9:n);},0);
  return (10-sum%10)%10===Number(cf[10]);
}
function personal(cf:string) {
  if(typeof cf!=="string"||!validPersonalTaxCode(cf))throw new Error("Codice fiscale persona fisica non valido.");
  return cf.trim().toUpperCase();
}
export function eonEuro(cents:number) {
  if(!Number.isSafeInteger(cents)||cents<=0)throw new Error("Importo non valido.");
  const euros=Math.floor(cents/100)+(cents%100>=50?1:0);
  if(euros<1||euros>999999999)throw new Error("Importo arrotondato fuori tracciato: verificare con il software ufficiale.");
  return euros;
}
function amount(cents:number) {return String(eonEuro(cents)).padStart(9,"0");}
function end(prefix:string) {
  if(prefix.length>1797)throw new Error("Record troppo lungo.");
  return prefix.padEnd(1797," ")+"A\r\n";
}
function add(map:Map<string,number>,key:string,cents:number) {
  if(!Number.isSafeInteger(cents)||cents<=0)throw new Error("Importo non valido.");
  const total=(map.get(key)||0)+cents;
  if(!Number.isSafeInteger(total))throw new Error("Importo fuori limite.");
  map.set(key,total);
}
export function fiscalEon00(o:EonOptions):string {
  if(!Number.isInteger(o.year)||o.year<2023||o.year>9999)throw new Error("Anno di riferimento non valido.");
  const mode=o.mode??"0";
  if(!["0","1","2"].includes(mode))throw new Error("Tipologia invio non valida.");
  if(mode==="0"?!!o.protocol:!/^\d{17}$/.test(o.protocol??""))throw new Error("Protocollo telematico non valido.");
  if(!entityTaxCode(o.issuer.taxCode))throw new Error("Codice fiscale ente non valido.");
  if(!/^[A-Z]{2}$/.test(o.issuer.province))throw new Error("Provincia non valida.");
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(o.email))throw new Error("Indirizzo e-mail non valido.");
  let intermediary=" ".repeat(17);
  if(o.intermediary){const {taxCode,commitment}=o.intermediary;
    if(!["1","2"].includes(commitment)||!(entityTaxCode(taxCode)||validPersonalTaxCode(taxCode)))throw new Error("Dati intermediario non validi.");
    intermediary=fixed(taxCode.toUpperCase(),16,"CF intermediario")+commitment;
  }
  const common="EON00"+mode+(o.protocol||" ".repeat(17))+o.issuer.taxCode+fixed(o.issuer.name,60,"Denominazione")+fixed(o.issuer.city,40,"Comune")+o.issuer.province+"  4"+o.year+intermediary+fixed(o.email,100,"E-mail");
  const donations=new Map<string,number>(),refunds=new Map<string,number>();
  if(mode==="2"&&(o.donors.length||o.refunds.length))throw new Error("Annullamento senza dettagli.");
  for(const d of o.donors)add(donations,personal(d.tax_code),d.amount_cents);
  for(const r of o.refunds){
    if(!Number.isInteger(r.original_year)||r.original_year<1900||r.original_year>o.year)throw new Error("Anno dell’erogazione rimborsata non valido.");
    add(refunds,personal(r.tax_code)+r.original_year,r.amount_cents);
  }
  if(mode!=="2"&&!donations.size&&!refunds.size)throw new Error("Nessuna erogazione o restituzione da comunicare.");
  return [end("0"+common),...[...donations].sort().map(([cf,cents])=>end("1"+cf+amount(cents))),...[...refunds].sort().map(([key,cents])=>end("2"+key+amount(cents))),end("9"+common)].join("");
}
