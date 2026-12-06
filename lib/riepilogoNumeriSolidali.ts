/** Testo del riepilogo. La creazione di questo testo non invia email e non assegna numeri. */
export function riepilogoNumeri(nome: string, numeri: number[]): { subject: string; text: string } {
  const cleanName = nome.trim();
  if (!cleanName || /[\u0000-\u001f\u007f]/u.test(cleanName)) throw new Error("Nome non valido.");
  if (!numeri.length || numeri.some(n => !Number.isInteger(n) || n < 1 || n > 90) || new Set(numeri).size !== numeri.length)
    throw new Error("I numeri devono essere distinti e compresi fra 1 e 90.");
  const sorted = [...numeri].sort((a, b) => a - b);
  return {
    subject: "Insieme Oltre - riepilogo numeri",
    text: [
      `Ciao ${cleanName},`,
      "",
      `Numeri: ${sorted.map(n => String(n).padStart(2, "0")).join(", ")}`,
      `Totale: ${sorted.length},00 €`,
      "",
      "Premio: un panettone.",
      "Sarà vincente il primo numero estratto sulla ruota di Napoli nell’estrazione del 22 dicembre 2026 che risulti assegnato.",
      "Se il primo numero non è stato assegnato, si passerà al secondo e così via, seguendo l’ordine ufficiale di estrazione.",
      "",
      "Insieme Oltre ODV",
    ].join("\n"),
  };
}
