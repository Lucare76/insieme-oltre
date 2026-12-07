import { AssociationError, authorize, privateHeaders, service } from '../../../../lib/associationServer';

export const runtime = 'nodejs';
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: privateHeaders });

export async function GET(request: Request) {
  try {
    await authorize(request, true);
    const raw = new URL(request.url).searchParams.get('numero');
    if (!raw || !/^\d{1,2}$/.test(raw) || Number(raw) < 1 || Number(raw) > 90)
      throw new AssociationError('Inserisci un numero da 1 a 90.', 400);
    const number = Number(raw);
    const rows = await (await service(`/rest/v1/association_solidarity_numbers?number=eq.${number}&select=receipt_id`)).json() as {receipt_id: string}[];
    if (!rows.length) return reply({ assigned: false, number });
    const receipts = await (await service(`/rest/v1/association_receipts?id=eq.${encodeURIComponent(rows[0].receipt_id)}&cancelled=eq.false&select=number,issued_on,data`)).json() as {number: number; issued_on: string; data: {name: string; email: string}}[];
    if (!receipts.length) throw new AssociationError('Ricevuta non disponibile. Controlla l’archivio.', 503);
    return reply({ assigned: true, number, name: receipts[0].data.name, email: receipts[0].data.email, receipt: receipts[0].number, issued_on: receipts[0].issued_on });
  } catch (e) {
    return reply({ error: e instanceof AssociationError ? e.message : 'Ricerca non disponibile. Riprova.' }, e instanceof AssociationError ? e.status : 503);
  }
}
