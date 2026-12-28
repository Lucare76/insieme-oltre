import type { Movement } from "./accounting";

export const sections = {
 A: "Attività di interesse generale",
 B: "Attività diverse",
 C: "Raccolta fondi",
 D: "Attività finanziarie e patrimoniali",
 E: "Supporto generale",
 capital: "Investimenti, disinvestimenti e finanziamenti",
 tax: "Imposte sulla gestione",
 capitalTax: "Imposte su investimenti e finanziamenti",
 review: "Da classificare",
} as const;
export type SectionCode = keyof typeof sections;
export type ReviewChoice = { section: SectionCode; campaign?: string };
export type Choices = Record<string, ReviewChoice>;
type Totals = { income: number; expense: number };
const codes = Object.keys(sections) as SectionCode[];
const norm = (v: string) => (v || "").trim().toLocaleLowerCase("it-IT");
const empty = () => ({ income: 0, expense: 0 });

export function suggest(m: Movement): ReviewChoice {
 const cat = norm(m.category), project = norm(m.fundraising_project || m.project);
 const desc = norm(m.fundraising_description || m.description);
 if (m.financial) {
  if (["deposito da restituire", "restituzione deposito"].includes(cat)) return { section: "capital" };
  return { section: "review" };
 }
 if (cat === "raccolta fondi" && /numeri solidali|card spesa|tabellone|cesta solidale/.test(desc))
  return { section:"C", campaign: "Numeri solidali - iniziativa da verificare" };
 if (/panetton|natale solidale|natale 2026/.test(project) || /buste panetton/.test(cat))
  return { section: "C", campaign: "Natale solidale" };
 if (cat === "raccolta fondi" || cat === "bomboniere solidali" || (cat === "offerte anonime" && project))
  return { section: "C", campaign: project ? m.fundraising_project || m.project : "" };
 if (["quote associative", "donazioni", "offerte anonime", "contributi"].includes(cat) && m.kind === "income")
  return { section: "A" };
 if (["attività", "laboratori"].includes(cat)) return { section: "A" };
 if (["pec", "chiavi", "sito e servizi", "assicurazione"].includes(cat) || norm(m.project) === "timbro associazione")
  return { section: "E" };
 if (cat === "spese bancarie") return { section: "D" };
 return { section: "review" };
}
export function annualReport(items: Movement[], year: string, choices: Choices = {}) {
 const totals = Object.fromEntries(codes.map(code => [code, empty()])) as Record<SectionCode, Totals>;
 const campaigns = new Map<string, Totals>();
 const moves: { item: Movement; choice: ReviewChoice; confirmed: boolean }[] = [];
 let cash = 0, bank = 0, openingCash = 0, openingBank = 0, openingAdjustments = 0;
 let income = 0, expense = 0;
 const ordered = items.filter(m => !m.cancelled && m.date.slice(0,4) <= year)
  .sort((a,b) => a.date.localeCompare(b.date) || (a.created_at || "").localeCompare(b.created_at || "") || a.id.localeCompare(b.id));
 for (const m of ordered) {
  const prior = m.date.slice(0,4) < year;
  const amount = m.amount_cents;
  const direction = m.kind === "expense" || m.kind === "transfer" ? -1 : 1;
  if (m.account === "cash") cash += direction * amount; else bank += direction * amount;
  if (m.kind === "transfer") { if (m.account === "cash") bank += amount; else cash += amount; }
  if (prior) { openingCash = cash; openingBank = bank; continue; }
  if (m.kind === "opening") { openingAdjustments += amount; continue; }
  if (m.kind === "transfer") continue;
  const choice = choices[m.id] ?? suggest(m);
  const section = choice.section;
  if (m.kind === "income") income += amount; else expense += amount;
  totals[section][m.kind] += amount;
  if (section === "C") {
   const name = choice.campaign?.trim() || "Iniziativa da identificare";
   const group = campaigns.get(name) || empty();
   group[m.kind] += amount; campaigns.set(name, group);
  }
  moves.push({item:m, choice, confirmed: Boolean(choices[m.id])});
 }
 const managementCodes = ["A","B","C","D","E"] as const;
 const management = managementCodes.reduce((sum, code) => ({income:sum.income+totals[code].income,expense:sum.expense+totals[code].expense}),empty());
 const beforeTax = management.income-management.expense;
 const afterTax = beforeTax + totals.tax.income-totals.tax.expense;
 const capitalNet = totals.capital.income-totals.capital.expense+totals.capitalTax.income-totals.capitalTax.expense;
 const unclassified = totals.review.income-totals.review.expense;
 return { year, totals, moves, campaigns: [...campaigns].sort(([a],[b]) => a.localeCompare(b,"it")),
  income, expense, management, beforeTax, afterTax, capitalNet, net:afterTax+capitalNet,
  openingCash, openingBank, openingAdjustments, cash, bank,
  reconciliation:cash+bank-openingCash-openingBank-openingAdjustments-income+expense,
  unclassified, unresolved:moves.filter(r=>r.choice.section==="review" || (r.choice.section==="C" && !r.choice.campaign?.trim())).length,
  unconfirmed:moves.filter(r=>!r.confirmed).length, hasHistory:ordered.some(m=>m.date.slice(0,4)===year) };
}
export type AnnualReport = ReturnType<typeof annualReport>;
export function modelRows(r: AnnualReport): [string,number,number][] {
 return [
 ...(["A","B","C","D","E"] as const).map(code=>[code+") "+sections[code],r.totals[code].income,r.totals[code].expense] as [string,number,number]),
 ["Totale gestione",r.management.income,r.management.expense],
 ["Imposte sulla gestione",r.totals.tax.income,r.totals.tax.expense],
 ["Investimenti / finanziamenti",r.totals.capital.income,r.totals.capital.expense],
 ["Imposte su investimenti",r.totals.capitalTax.income,r.totals.capitalTax.expense],
 ["Movimenti da classificare (fuori schema)",r.totals.review.income,r.totals.review.expense],
 ];
}
