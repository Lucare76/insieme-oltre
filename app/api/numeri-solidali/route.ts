import { AssociationError, authorize, jsonBody, privateHeaders, service, uuid } from '../../../lib/associationServer';
import { receiptData, type Issuer, type Receipt } from '../../../lib/receipts';
import { receiptPdf } from '../../../lib/receiptPdf';
import { contactMailConfig } from '../../../lib/contactMail';
import { solidarityTicketMessage } from '../../../lib/solidarityTicket';

import { loadNumberCampaign, requireActiveCampaign } from '../../../lib/numberCampaignServer';
import { contributionTotalCents, validContributionPricing } from '../../../lib/numberCampaign';

export const runtime = 'nodejs';
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: privateHeaders });
const issuer = (): Issuer => {
  const data = { name: process.env.RECEIPT_ISSUER_NAME?.trim() || '', tax_code: process.env.RECEIPT_ISSUER_TAX_CODE?.trim() || '', address: process.env.RECEIPT_ISSUER_ADDRESS?.trim() || '', representative: process.env.RECEIPT_ISSUER_REPRESENTATIVE?.trim() || '' };
  if (Object.values(data).some(x => !x || x.length > 240 || /[\u0000-\u001f]/.test(x)) || !/^\d{11}$/.test(data.tax_code)) throw new AssociationError('Dati della ricevuta non configurati.', 503);
  return data;
};
export async function GET(request: Request) {
  try {
    const campaign = new URL(request.url).searchParams.get('campaign') || 'panettone';
    if (!['panettone', 'cesta'].includes(campaign)) return reply({ error: 'Iniziativa non valida.' }, 400);
    const info = await loadNumberCampaign(campaign as 'panettone' | 'cesta');
    const table = campaign === 'cesta' ? 'association_basket_numbers' : 'association_solidarity_numbers';
    const rows = await (await service(`/rest/v1/${table}?select=number&order=number`)).json() as { number: number }[];
    return reply({ assigned: info.status === 'archived' ? info.archived_numbers ?? rows.map(row => row.number) : rows.map(row => row.number), campaign: info });
  } catch { return reply({ error: 'Disponibilità temporaneamente non disponibile.' }, 503); }
}
export async function POST(request: Request) {
  try {
    const actor = await authorize(request, true);
    const body = await jsonBody(request);
    if (!uuid(body.id) || !Array.isArray(body.numbers) || body.confirmed !== true) throw new AssociationError('Conferma l’incasso in contanti e seleziona i numeri.');
    const campaign = body.campaign ?? 'panettone';
    if (campaign !== 'panettone' && campaign !== 'cesta') throw new AssociationError('Iniziativa non valida.');
    const info = await loadNumberCampaign(campaign);
    requireActiveCampaign(info);
    if (!validContributionPricing(info)) throw new AssociationError('Prezzo del numero non configurato.', 503);
    // Reject tabs left open at the old price before registering any cash movement.
    if (campaign === 'cesta' &&
      (body.expected_contribution_cents !== info.contribution_cents
        || body.expected_bundle_size !== info.bundle_size
        || body.expected_bundle_price_cents !== info.bundle_price_cents)) throw new AssociationError('Il contributo per numero è cambiato: aggiorna la pagina e ricontrolla il totale.', 409);
    const numbers = body.numbers as number[];
    if (!numbers.length || numbers.length > 90 || numbers.some(x => !Number.isInteger(x) || x < 1 || x > 90) || new Set(numbers).size !== numbers.length) throw new AssociationError('Seleziona numeri distinti tra 1 e 90.');
    const amountCents = contributionTotalCents(info, numbers.length);
    const message = solidarityTicketMessage({ name: String(body.name ?? ''), numbers, confirmedPaid: true, campaign, drawOn: info.draw_on, drawMethod: info.draw_method, contributionCents: info.contribution_cents, bundleSize: info.bundle_size, bundlePriceCents: info.bundle_price_cents, prize: info.prize });
    let data;
    try { data = receiptData({ type: 'fundraising', payment: 'cash', name: body.name, email: body.email, tax_code: '', address: '', reference: '', description: `${campaign === 'cesta' ? 'Numeri solidali - card Decò da 25 € e scatola con prodotti natalizi' : 'Numeri solidali'}: ${[...numbers].sort((a,b) => a-b).join(', ')}` }, { kind: 'income', cancelled: false, date: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(new Date()), account: 'cash', financial: false }); }
    catch (e) { throw new AssociationError((e as Error).message); }
    const issuerData = issuer();
    if (!contactMailConfig()) throw new AssociationError('Invio email non configurato.', 503);
    // Fail before creating any financial record if PDF generation is unavailable.
    await receiptPdf({ id: '', number: 0, issued_on: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(new Date()), movement_id: '', data, issuer: issuerData, amount_cents: amountCents, payment_date: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(new Date()), cancelled: false, cancellation_reason: null, mail_status: 'pending', sent_at: null }, true);
    const result = await (await service(campaign === 'cesta' ? '/rest/v1/rpc/association_basket_confirm_cash' : '/rest/v1/rpc/association_solidarity_confirm_cash', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ p_id: body.id, p_actor: actor.id, p_numbers: numbers, p_data: data, p_issuer: issuerData }) })).json();
    const receipt = (Array.isArray(result) ? result[0] : result) as Receipt & { pdf_base64: string | null };
    let pdf = receipt.pdf_base64 ? Buffer.from(receipt.pdf_base64, 'base64') : await receiptPdf(receipt);
    if (!receipt.pdf_base64) {
      await service(`/rest/v1/association_receipts?id=eq.${receipt.id}&pdf_base64=is.null`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pdf_base64: pdf.toString('base64'), updated_by: actor.id }) });
      const saved = await (await service(`/rest/v1/association_receipts?id=eq.${receipt.id}&select=pdf_base64`)).json() as {pdf_base64: string | null}[];
      if (!saved[0]?.pdf_base64) throw new AssociationError('Ricevuta registrata, ma PDF non archiviato. Riprova la stessa operazione.', 503);
      pdf = Buffer.from(saved[0].pdf_base64, 'base64');
    }
    const claimed = await (await service(`/rest/v1/association_receipts?id=eq.${receipt.id}&cancelled=eq.false&mail_status=eq.pending`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: JSON.stringify({ mail_status: 'sending', updated_by: actor.id }) })).json() as Receipt[];
    if (!claimed.length) return reply({ ok: true, id: receipt.id, number: receipt.number, mail_status: receipt.mail_status, message: 'Incasso e ricevuta già registrati. Verifica lo stato email prima di ulteriori invii.' });
    const config = contactMailConfig()!;
    const emailText = `${message.text}\n\nIn allegato trovi la ricevuta n. ${receipt.number}/${receipt.issued_on.slice(0,4)}.`;
    const escapedText = emailText.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    const htmlContent = `<html><body style="font-family:Arial,sans-serif;color:#263d30"><div style="max-width:620px;margin:auto"><img src="https://www.insiemeoltreischia.it/immagini/numeri-solidali-natale.webp" alt="Il gruppo di Insieme Oltre vi augura un sereno Natale" style="width:100%;height:auto;display:block"><div style="padding:20px;line-height:1.6">${escapedText.replace(/\n/g, '<br>')}</div></div></body></html>`;
    let response: Response;
    try { response = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(10000), headers: { 'api-key': config.apiKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ sender: { name: 'Insieme Oltre', email: config.from }, to: [{ email: data.email, name: data.name }], subject: message.subject, textContent: emailText, htmlContent, attachment: [{ name: `ricevuta-${receipt.number}.pdf`, content: pdf.toString('base64') }] }) }); }
    catch { await service(`/rest/v1/association_receipts?id=eq.${receipt.id}`, { method:'PATCH', headers: { 'Content-Type':'application/json' }, body:JSON.stringify({ mail_status:'unknown', updated_by:actor.id }) }); return reply({ ok: true, id: receipt.id, number: receipt.number, mail_status:'unknown', message:'Incasso e ricevuta salvati. Esito email incerto: verifica su Brevo prima di reinviare.' }); }
    const status = response.ok ? 'sent' : response.status >= 500 ? 'unknown' : 'pending';
    const provider = response.ok ? await response.json().catch(() => ({})) : {};
    await service(`/rest/v1/association_receipts?id=eq.${receipt.id}`, { method:'PATCH', headers: { 'Content-Type':'application/json' }, body:JSON.stringify({ mail_status:status, ...(status === 'sent' ? { sent_at:new Date().toISOString(), provider_id:provider.messageId ?? null } : {}), updated_by:actor.id }) });
    return reply({ ok:true, id:receipt.id, number:receipt.number, mail_status:status });
  } catch (e) { return reply({ error: e instanceof AssociationError ? e.message : 'Operazione non completata. Verifica le ricevute prima di riprovare con un nuovo identificativo.' }, e instanceof AssociationError ? e.status : 503); }
}
