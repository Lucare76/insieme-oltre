import { createHash } from "node:crypto";
import { AssociationError, authorize, jsonBody, privateHeaders, service } from "../../../../lib/associationServer";
import { contactMailConfig } from "../../../../lib/contactMail";
import { christmasCampaign, christmasRecipient, christmasSubject, christmasHtml, christmasText } from "../../../../lib/christmasEmail";

export const runtime = "nodejs";
export const maxDuration = 30;
const table = "/rest/v1/association_christmas_test_deliveries";
const query = `campaign=eq.${christmasCampaign}`;
const testRecipients = new Map([[christmasRecipient, "Luca"], ["annalisaileniaiacono@gmail.com", "Annalisa"]]);
type Delivery = { id: string; status: string; provider_message_id: string | null };
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: privateHeaders });

export async function GET(request: Request) {
  try {
    await authorize(request, true, true);
    const rows = await (await service(`${table}?${query}&recipient_email=eq.${encodeURIComponent(christmasRecipient)}&select=id,status,provider_message_id,created_at,completed_at`)).json();
    return reply({ recipient: christmasRecipient, subject: christmasSubject, html: christmasHtml, delivery: rows[0] ?? null, configured: Boolean(contactMailConfig()) });
  } catch (e) {
    return reply({ error: e instanceof AssociationError ? e.message : "Anteprima non disponibile." }, e instanceof AssociationError ? e.status : 503);
  }
}

export async function POST(request: Request) {
  try {
    const body = await jsonBody(request, 1500);
    if (body.action !== "send_test" || typeof body.confirm_recipient !== "string" || !testRecipients.has(body.confirm_recipient))
      throw new AssociationError("Conferma l’invio di prova all’indirizzo indicato.");
    const recipient = body.confirm_recipient as string;
    // La capability è monouso, scade e permette esclusivamente il test fisso già
    // autorizzato nel DB. Non concede accesso al gestionale, alle ricevute o ai contatti.
    let claimQuery = `${query}&recipient_email=eq.${encodeURIComponent(recipient)}&status=eq.queued`;
    if (typeof body.test_token === "string") {
      if (!/^[A-Za-z0-9_-]{43}$/.test(body.test_token)) throw new AssociationError("Autorizzazione di prova non valida.", 401);
      const hash = createHash("sha256").update(body.test_token).digest("hex");
      claimQuery += `&capability_hash=eq.${hash}&capability_expires_at=gt.${encodeURIComponent(new Date().toISOString())}`;
    } else {
      await authorize(request, true, true);
    }
    const config = contactMailConfig();
    if (!config) throw new AssociationError("Invio Brevo non configurato.", 503);
    // Compare-and-set durabile: richieste parallele, doppi clic e timeout non
    // possono produrre un secondo invio. Il destinatario deve essere consentito
    // e corrispondere alla specifica prenotazione sul database.
    const rows = await (await service(`${table}?${claimQuery}&select=id,status,provider_message_id`, {
      method: "PATCH", headers: { "Content-Type": "application/json", Prefer: "return=representation" },
      body: JSON.stringify({ status: "sending", attempted_at: new Date().toISOString(), capability_hash: null, capability_expires_at: null }),
    })).json() as Delivery[];
    if (rows.length !== 1) throw new AssociationError("Test già elaborato, non prenotato o autorizzazione scaduta. Nessun nuovo invio eseguito.", 409);
    const id = rows[0].id;
    let state: "accepted" | "failed" | "unknown" = "unknown";
    let messageId: string | null = null;
    try {
      const response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST", cache: "no-store", signal: AbortSignal.timeout(12000),
        headers: { "api-key": config.apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({ sender: { name: "Insieme Oltre ODV", email: config.from },
          to: [{ email: recipient, name: testRecipients.get(recipient)! }], subject: christmasSubject,
          htmlContent: christmasHtml, textContent: christmasText, tags: [christmasCampaign] }),
      });
      if (response.ok) {
        const result = await response.json().catch(() => ({}));
        messageId = typeof result.messageId === "string" ? result.messageId : null;
        state = "accepted";
      } else {
        state = response.status < 500 && response.status !== 408 ? "failed" : "unknown";
      }
    } catch { /* Timeout o rete: nessun reinvio automatico. */ }
    try {
      await service(`${table}?id=eq.${id}&status=eq.sending`, { method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: state, provider_message_id: messageId, completed_at: new Date().toISOString() }),
      });
    } catch {
      return reply({ error: "Invio tentato, ma stato non archiviato. Verifica Brevo prima di riprovare.", status: "unknown" }, 503);
    }
    if (state !== "accepted") return reply({ error: state === "failed" ? "Brevo ha rifiutato il test. Nessun reinvio automatico." : "Esito incerto: verifica Brevo prima di riprovare.", status: state }, 503);
    return reply({ ok: true, recipient, status: state, messageId });
  } catch (e) {
    return reply({ error: e instanceof AssociationError ? e.message : "Invio non eseguito o esito da verificare. Controlla lo stato prima di riprovare." }, e instanceof AssociationError ? e.status : 503);
  }
}
