import { csvCell } from "./accounting";

export type FiscalSource = {
  id: string; date: string; amount_cents: number; account: string;
  category: string; description: string; cancelled: boolean; financial: boolean;
  receipt_id: string | null; receipt_number: number | null;
  receipt_type: string | null; receipt_payment: string | null;
  receipt_amount: number | null; receipt_date: string | null;
  donor_name: string | null; tax_code: string | null;
  decision: "eligible" | "excluded" | "opposed" | null;
  review_tax_code: string | null; reason: string | null;
  reviewed_version: number | null; version: number;
  reviewed_receipt_id: string | null;
};

const odd = [1,0,5,7,9,13,15,17,19,21,2,4,18,20,11,3,6,8,12,14,16,10,22,25,24,23];
const omocode = "LMNPQRSTUV";
export function validPersonalTaxCode(input: string): boolean {
  const code = input.trim().toUpperCase();
  if (!/^[A-Z]{6}[0-9LMNPQRSTUV]{2}[ABCDEHLMPRST][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$/.test(code)) return false;
  const day = Number(code.slice(9,11).replace(/[LMNPQRSTUV]/g, c => String(omocode.indexOf(c))));
  if (!(day >= 1 && day <= 31 || day >= 41 && day <= 71)) return false;
  let sum = 0;
  for (let i=0; i<15; i++) {
    const ch = code[i];
    const n = /[0-9]/.test(ch) ? Number(ch) : ch.charCodeAt(0)-65;
    sum += i%2 === 0 ? odd[n] : n;
  }
  return code[15] === String.fromCharCode(65 + sum%26);
}
export function classifyFiscal(row: FiscalSource) {
  const taxCode = (row.review_tax_code || row.tax_code || "").trim().toUpperCase();
  const result = (status: "eligible"|"excluded"|"opposed"|"review", reason: string) => ({...row, taxCode, status, statusReason: reason});
  if (row.cancelled || row.financial) return result("excluded","Movimento annullato o finanziario");
  if (row.account !== "bank") return result("excluded","Pagamento non tracciabile");
  if (row.category !== "Donazioni" || row.receipt_type === "fundraising") return result("excluded","Non classificato come erogazione liberale");
  if (row.decision === "opposed") return result("opposed","Opposizione registrata");
  if (row.reviewed_version !== row.version || row.reviewed_receipt_id !== row.receipt_id)
    return result("review","Verificare incasso, natura liberale e diritto all’agevolazione");
  if (row.decision === "excluded") return result("excluded", row.reason || "Esclusione verificata");
  if (row.receipt_id && (row.receipt_payment !== "bank_transfer" && row.receipt_payment !== "card" ||
    row.receipt_amount !== row.amount_cents || row.receipt_date !== row.date))
    return result("review","Ricevuta e movimento non coerenti");
  if (!validPersonalTaxCode(taxCode)) return result("review","Codice fiscale persona fisica mancante o non valido");
  if (row.decision !== "eligible") return result("review","Conferma fiscale necessaria");
  return result("eligible","Verificato dal responsabile");
}
export type FiscalRow = ReturnType<typeof classifyFiscal>;
export function fiscalReport(sources: FiscalSource[]) {
  const counts = new Map<string,number>();
  for (const row of sources) counts.set(row.id,(counts.get(row.id)||0)+1);
  const items = sources.map(classifyFiscal).map(row => counts.get(row.id)! > 1 ?
    {...row, status: "review" as const, statusReason: "Movimento duplicato"} : row);
  const grouped = new Map<string,number>();
  for (const row of items) if (row.status === "eligible") {
    const total = (grouped.get(row.taxCode)||0)+row.amount_cents;
    if (!Number.isSafeInteger(total) || total <= 0) throw new Error("Importo non valido");
    grouped.set(row.taxCode,total);
  }
  const donors = [...grouped].sort(([a],[b]) => a.localeCompare(b)).map(([tax_code,amount_cents])=>({tax_code, amount_cents}));
  return {items, donors, total: donors.reduce((n,r)=>n+r.amount_cents,0), pending:items.filter(r=>r.status==="review").length};
}
export function fiscalCsv(donors: {tax_code:string;amount_cents:number}[]) {
  return ["Codice fiscale;Importo EUR", ...donors.map(d=>[csvCell(d.tax_code),csvCell((d.amount_cents/100).toFixed(2).replace(".",","))].join(";"))].join("\r\n")+"\r\n";
}
