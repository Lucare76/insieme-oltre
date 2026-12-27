export type NumberCampaignId = 'panettone' | 'cesta';
export type DrawMethod = 'napoli' | 'local' | 'pending';
export type NumberCampaign = {
 id: NumberCampaignId;
 title: string;
 status: 'active' | 'archived';
 prize: string;
 prize_value_cents: number | null;
 contribution_cents: number;
 bundle_size: number | null;
 bundle_price_cents: number | null;
 draw_on: string | null;
 draw_method: DrawMethod;
 winner_name: string | null;
 archived_numbers: number[] | null;
};
/** Money is stored in integer cents, not derived from the prize value. */
export const formatContribution = (cents: number) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(cents / 100);
export type ContributionPricing = Pick<NumberCampaign, 'contribution_cents' | 'bundle_size' | 'bundle_price_cents'>;

/** Invalid or incomplete price configuration must never be shown as a payable total. */
export function validContributionPricing(p: ContributionPricing | null | undefined): p is ContributionPricing {
 if (!p || !Number.isInteger(p.contribution_cents) || p.contribution_cents < 1) return false;
 if (p.bundle_size === null && p.bundle_price_cents === null) return true;
 return Number.isInteger(p.bundle_size) && Number.isInteger(p.bundle_price_cents)
  && p.bundle_size! >= 2 && p.bundle_size! <= 90 && p.bundle_price_cents! > 0
  && p.bundle_price_cents! < p.bundle_size! * p.contribution_cents;
}

/** Whole bundles are discounted; leftovers retain the regular price. No rounding. */
export function contributionTotalCents(p: ContributionPricing, quantity: number): number {
 if (!validContributionPricing(p) || !Number.isInteger(quantity) || quantity < 0 || quantity > 90) throw new Error('Prezzo o quantità non validi.');
 return p.bundle_size === null
  ? quantity * p.contribution_cents
  : Math.floor(quantity / p.bundle_size) * p.bundle_price_cents! + (quantity % p.bundle_size) * p.contribution_cents;
}

export function contributionOffer(p: ContributionPricing): string {
 if (!validContributionPricing(p)) return 'Tariffa non disponibile';
 return p.bundle_size === null
  ? `${formatContribution(p.contribution_cents)} a numero`
  : `${formatContribution(p.contribution_cents)} a numero · ${p.bundle_size} numeri a ${formatContribution(p.bundle_price_cents!)}`;
}

export const cardPrize = 'una card spesa Decò del valore di 25 € e una scatola con prodotti natalizi';
export function drawingRule(date: string | null, method: DrawMethod = 'napoli') {
 const label = date ? new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Rome' }).format(new Date(date + 'T12:00:00Z')) : null;
 if (method === 'pending') return `Estrazione${label ? ` prevista il ${label}` : ''}: modalità da confermare.`;
 if (method === 'local') return `Estrazione${label ? ` del ${label}` : ''} organizzata da Insieme Oltre ODV.`;
 return label ? `Estrazione del ${label} sulla ruota di Napoli: vince il primo numero assegnato nell’ordine dei numeri estratti.` : 'La data della prossima estrazione sulla ruota di Napoli sarà comunicata dall’associazione.';
}
