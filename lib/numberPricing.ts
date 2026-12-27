// Offerta della card spesa: 2 € a numero, 5 € ogni tre numeri. Il database ricalcola la stessa cifra
// (association_basket_confirm_offer) e rifiuta l'incasso se le due non coincidono.
export const PRICE_SINGLE_CENTS = 200;
export const PRICE_TRIPLE_CENTS = 500;
export function offerTotalCents(count: number) {
  return Math.floor(count / 3) * PRICE_TRIPLE_CENTS + (count % 3) * PRICE_SINGLE_CENTS;
}
export function euro(cents: number) {
  return `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, '0')} €`;
}
