export type SolidarityTicket = {
  name: string;
  numbers: number[];
  confirmedPaid: boolean;
  campaign?: 'panettone' | 'cesta';
};

/** Prepare one message only after an operator has confirmed the cash payment. */
export function solidarityTicketMessage(ticket: SolidarityTicket) {
  const name = ticket.name.trim();
  const numbers = [...ticket.numbers].sort((a, b) => a - b);
  if (!ticket.confirmedPaid) throw new Error("Il pagamento in contanti non è stato confermato.");
  if (!name || name.length > 120 || /[\u0000-\u001f\u007f]/u.test(name)) throw new Error("Nome non valido.");
  if (!numbers.length || numbers.some(n => !Number.isInteger(n) || n < 1 || n > 90) || new Set(numbers).size !== numbers.length)
    throw new Error("Seleziona numeri distinti compresi tra 1 e 90.");
  return {
    subject: "Insieme Oltre - riepilogo della partecipazione",
    text: [
      `Ciao ${name},`, "",
      `Numeri assegnati: ${numbers.map(n => String(n).padStart(2, "0")).join(", ")}`,
      `Importo ricevuto in contanti: ${numbers.length},00 €`, "",
      ticket.campaign === 'cesta' ? "Premio: una cesta solidale." : "Premio: un panettone.",
      "Il ricavato è destinato alle attività di Insieme Oltre ODV.",
      "È vincente il primo numero assegnato nell'ordine dei numeri estratti sulla ruota di Napoli il 22 dicembre 2026.",
      "Se il primo numero estratto non è assegnato, si passa al successivo, seguendo l'ordine ufficiale di estrazione.",
      "", "Insieme Oltre ODV",
    ].join("\n"),
  };
}
