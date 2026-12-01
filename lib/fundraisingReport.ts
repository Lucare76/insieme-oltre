import type { Movement } from "./accounting";
type Entry = Pick<Movement, "id" | "date" | "kind" | "amount_cents" | "description" | "category" | "project" | "cancelled" | "financial" | "fundraising_project">;

function sum(items: Entry[]) {
  return items.reduce((n, x) => n + x.amount_cents, 0);
}
export function calculateFundraising(items: Entry[], project: string) {
  const valid = items.filter(x => !x.cancelled && !x.financial && (x.fundraising_project ?? x.project).trim() === project && (x.kind === "income" || x.kind === "expense"));
  const incomes = valid.filter(x => x.kind === "income").sort((a, b) => a.date.localeCompare(b.date));
  const expenses = valid.filter(x => x.kind === "expense").sort((a, b) => a.date.localeCompare(b.date));
  return { incomes, expenses, income: sum(incomes), expense: sum(expenses), net: sum(incomes) - sum(expenses) };
}

