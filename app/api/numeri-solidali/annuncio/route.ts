import { AssociationError, authorize, jsonBody, privateHeaders, service, uuid } from '../../../../lib/associationServer';

import { loadNumberCampaign, requireActiveCampaign } from '../../../../lib/numberCampaignServer';

export const runtime = 'nodejs';
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: privateHeaders });

export async function POST(request: Request) {
  try {
    await authorize(request, true);
    const body = await jsonBody(request, 1024);
    if (!uuid(body.id) || !['panettone', 'cesta'].includes(String(body.campaign)) || !Number.isInteger(body.number) || Number(body.number) < 1 || Number(body.number) > 90) throw new AssociationError('Scelta non valida.');
    const campaign = body.campaign as 'panettone' | 'cesta';
    requireActiveCampaign(await loadNumberCampaign(campaign));
    await service(`/realtime/v1/api/broadcast/${encodeURIComponent(`insieme-oltre-display-${campaign}`)}/events/scelta?private=true`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: body.id, campaign, number: body.number }),
    });
    return reply({ ok: true });
  } catch (error) {
    return reply({ error: error instanceof AssociationError ? error.message : 'Annuncio non disponibile.' }, error instanceof AssociationError ? error.status : 503);
  }
}
