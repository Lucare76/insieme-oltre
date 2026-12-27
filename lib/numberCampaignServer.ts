import { AssociationError, service } from './associationServer';
import type { NumberCampaign, NumberCampaignId } from './numberCampaign';
export async function loadNumberCampaign(id: NumberCampaignId): Promise<NumberCampaign> {
 const rows = await (await service(`/rest/v1/association_number_campaigns?id=eq.${id}&select=id,title,status,prize,prize_value_cents,contribution_cents,bundle_size,bundle_price_cents,draw_on,draw_method,winner_name,archived_numbers`)).json() as NumberCampaign[];
 if (rows.length !== 1) throw new AssociationError('Iniziativa non configurata.', 503);
 return rows[0];
}
export function requireActiveCampaign(campaign: NumberCampaign) {
 if (campaign.status !== 'active') throw new AssociationError('Tabellone archiviato: non è più possibile assegnare nuovi numeri.', 409);
}
