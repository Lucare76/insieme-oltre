/**
 * Regola unica per le causali dei movimenti: spazi normalizzati, solo la prima lettera
 * maiuscola ("2 panettoni + 1 candela"). Nelle quote il nome del socio resta leggibile
 * con le iniziali maiuscole ("Quota associativa 2026 - Lauro Maria", "D'Arco").
 * Vale in tutte le viste, nei PDF/CSV e al salvataggio, anche per i movimenti già salvati.
 */
const lower = (value: string) => value.toLocaleLowerCase("it-IT");
// Sigle che restano sempre in maiuscolo.
const ACRONYMS = /\b(odv|iban)\b/gi;
// Il nome dell'associazione resta sempre "Insieme Oltre" (es. "Insieme Oltre ODV").
const ASSOCIATION = /\binsieme\s+oltre\b/gi;
const keepAcronyms = (value: string) =>
  value.replace(ASSOCIATION, "Insieme Oltre").replace(ACRONYMS, (word) => word.toUpperCase());
const sentence = (value: string) => {
  const text = lower(value);
  return text.charAt(0).toLocaleUpperCase("it-IT") + text.slice(1);
};
export const titleCase = (value: string) =>
  lower(value).replace(/(^|[\s'’-])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toLocaleUpperCase("it-IT"));

export function movementText(value: string | null | undefined) {
  const text = (value ?? "").trim().replace(/\s+/g, " ");
  const fee = text.match(/^(quota associativa \d{4}) - (.+)$/i);
  if (fee) return keepAcronyms(sentence(fee[1]) + " - " + titleCase(fee[2]));
  return keepAcronyms(sentence(text));
}
