export type NumberCampaignId = 'panettone' | 'cesta';
export type DrawMethod = 'napoli' | 'local' | 'pending';
export type NumberCampaign = {
 id: NumberCampaignId;
 title: string;
 status: 'active' | 'archived';
 prize: string;
 prize_value_cents: number | null;
 draw_on: string | null;
 draw_method: DrawMethod;
 winner_name: string | null;
 archived_numbers: number[] | null;
};
export const cardPrize = 'una card spesa Decò del valore di 25 € e una scatola con prodotti natalizi';
export function drawingRule(date: string | null, method: DrawMethod = 'napoli') {
 const label = date ? new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Rome' }).format(new Date(date + 'T12:00:00Z')) : null;
 if (method === 'pending') return `Estrazione${label ? ` prevista il ${label}` : ''}: modalità da confermare.`;
 if (method === 'local') return `Estrazione${label ? ` del ${label}` : ''} organizzata da Insieme Oltre ODV.`;
 return label ? `Estrazione del ${label} sulla ruota di Napoli: vince il primo numero assegnato nell’ordine dei numeri estratti.` : 'La data della prossima estrazione sulla ruota di Napoli sarà comunicata dall’associazione.';
}
