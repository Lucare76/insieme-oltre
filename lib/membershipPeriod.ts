/** Il primo periodo associativo comprende il 2026 e il 2027, con chiave storica 2026.
 * Dal 2028 i periodi coincidono con l'anno solare. Le date contabili restano indipendenti.
 */
export const membershipYearKey = (year: number) => year === 2027 ? 2026 : year;
export const currentMembershipYear = (today: string) => membershipYearKey(Number(today.slice(0, 4)));
export const membershipYearLabel = (year: number) => membershipYearKey(year) === 2026 ? "2026/27" : String(year);
export const membershipPeriodStart = (year: number) => membershipYearKey(year) === 2026 ? "2026-10-17" : String(year) + "-01-01";
export const membershipPeriodEnd = (year: number) => membershipYearKey(year) === 2026 ? "2027-12-31" : String(year) + "-12-31";
export const membershipDateInPeriod = (year: number, date: string) => date >= membershipPeriodStart(year) && date <= membershipPeriodEnd(year);
export function membershipYearOptions(today: string, historical = true) {
  const calendar = Number(today.slice(0,4));
  const current = currentMembershipYear(today);
  const years = historical ? Array.from({length:6}, (_, i) => calendar+1-i) : [current, calendar+1];
  return [...new Set([current,...years].map(membershipYearKey))].filter(y => y >= 2020 && y <= 2199).sort((a,b) => historical ? b-a : a-b);
}
