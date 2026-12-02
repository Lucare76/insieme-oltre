/**
 * Regola unica per le causali dei movimenti: spazi normalizzati e tutto in maiuscolo,
 * come nei PDF del registro e nei nomi del libro soci. Vale anche per i movimenti
 * già salvati (es. "Quota associativa 2026 - …" generata dal database).
 */
export function movementText(value: string | null | undefined) {
  return (value ?? "").trim().replace(/\s+/g, " ").toLocaleUpperCase("it-IT");
}
