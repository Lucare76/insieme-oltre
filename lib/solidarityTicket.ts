import { cardPrize, contributionTotalCents, drawingRule, formatContribution, type DrawMethod } from './numberCampaign';
export type SolidarityTicket = {
  name: string;
  numbers: number[];
  confirmedPaid: boolean;
  campaign?: 'panettone' | 'cesta';
  drawOn?: string | null;
  drawMethod?: DrawMethod;
  contributionCents?: number;
  bundleSize?: number | null;
  bundlePriceCents?: number | null;
  prize?: string;
};

/** Prepare one message only after an operator has confirmed the cash payment. */
export function solidarityTicketMessage(ticket: SolidarityTicket) {
  const name = ticket.name.trim();
  const numbers = [...ticket.numbers].sort((a, b) => a - b);
  if (!ticket.confirmedPaid) throw new Error("Il pagamento in contanti non è stato confermato.");
  if (!name || name.length > 120 || /[\u0000-\u001f\u007f]/u.test(name)) throw new Error("Nome non valido.");
  if (!numbers.length || numbers.some(n => !Number.isInteger(n) || n < 1 || n > 90) || new Set(numbers).size !== numbers.length)
    throw new Error("Seleziona numeri distinti compresi tra 1 e 90.");
  const contributionCents = ticket.campaign === 'cesta' ? ticket.contributionCents : 100;
  const price = { contribution_cents: contributionCents ?? 0,
    bundle_size: ticket.campaign === 'cesta' ? ticket.bundleSize ?? null : null,
    bundle_price_cents: ticket.campaign === 'cesta' ? ticket.bundlePriceCents ?? null : null };
  const total = contributionTotalCents(price, numbers.length);
  return {
    subject: "Insieme Oltre - riepilogo della partecipazione",
    text: [
      `Ciao ${name},`, "",
      `Numeri assegnati: ${numbers.map(n => String(n).padStart(2, "0")).join(", ")}`,
      `Importo ricevuto in contanti: ${formatContribution(total)}`, "",
      ticket.campaign === 'cesta' ? `Premio: ${ticket.prize?.trim() || cardPrize}.` : "Premio: un panettone.",
      "Il ricavato è destinato alle attività di Insieme Oltre ODV.",
      drawingRule(ticket.drawOn === undefined ? (ticket.campaign === 'cesta' ? '2027-01-05' : '2026-12-22') : ticket.drawOn, ticket.drawMethod ?? 'napoli'),
      ...(ticket.drawMethod === 'napoli' || !ticket.drawMethod ? ["Se il primo numero estratto non è assegnato, si passa al successivo, seguendo l'ordine ufficiale di estrazione."] : []),
      "", "Insieme Oltre ODV",
    ].join("\n"),
  };
}
