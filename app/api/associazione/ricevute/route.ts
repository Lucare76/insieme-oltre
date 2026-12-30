import {
  authorize,
  AssociationError,
  jsonBody,
  privateHeaders,
  service,
  uuid,
} from "../../../../lib/associationServer";
import {
  receiptData,
  additionalDonation,
  receiptIncome,
  receiptTitle,
  type Issuer,
  type Receipt,
  type ReceiptIncome,
} from "../../../../lib/receipts";
import { receiptPdf } from "../../../../lib/receiptPdf";
import { contactMailConfig } from "../../../../lib/contactMail";
import type { Movement } from "../../../../lib/accounting";

export const runtime = "nodejs";
const fields =
  "id,number,issued_on,movement_id,data,issuer,amount_cents,payment_date,cancelled,cancellation_reason,mail_status,sent_at";
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: privateHeaders });
const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome" }).format(
    new Date(),
  );
function issuerConfig(): Issuer {
  const issuer = {
    name: process.env.RECEIPT_ISSUER_NAME?.trim() ?? "",
    tax_code: process.env.RECEIPT_ISSUER_TAX_CODE?.trim() ?? "",
    address: process.env.RECEIPT_ISSUER_ADDRESS?.trim() ?? "",
    representative: process.env.RECEIPT_ISSUER_REPRESENTATIVE?.trim() ?? "",
  };
  if (
    Object.values(issuer).some(
      (x) => !x || x.length > 240 || /[\u0000-\u001f]/.test(x),
    ) ||
    !/^\d{11}$/.test(issuer.tax_code)
  )
    throw new AssociationError(
      "Completa i dati dell’associazione nelle variabili RECEIPT_ISSUER_* prima di emettere ricevute.",
      503,
    );
  return issuer;
}
async function getReceipt(id: unknown) {
  if (!uuid(id)) throw new AssociationError("Ricevuta non valida.");
  const [r] = await (
    await service(`/rest/v1/association_receipts?id=eq.${id}&select=*`)
  ).json();
  if (!r) throw new AssociationError("Ricevuta non trovata.", 404);
  return r as Receipt & { pdf_base64: string | null };
}
async function pdfBytes(
  r: Receipt & { pdf_base64?: string | null },
  actor: string,
) {
  if (r.pdf_base64) return Buffer.from(r.pdf_base64, "base64");
  const pdf = await receiptPdf(r);
  await service(
    `/rest/v1/association_receipts?id=eq.${r.id}&pdf_base64=is.null`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pdf_base64: pdf.toString("base64"),
        updated_by: actor,
      }),
    },
  );
  // Another request may have won the race: always use the archived bytes.
  const saved = await getReceipt(r.id);
  if (!saved.pdf_base64)
    throw new AssociationError("PDF non archiviato. Riprova il download.", 503);
  return Buffer.from(saved.pdf_base64, "base64");
}
// L'archivio visibile è paginato (50 ricevute), ma il menu degli incassi
// deve escludere tutte le entrate con una ricevuta attiva, anche storiche.
// La query viene paginata per non dipendere dal limite di PostgREST.
async function issuedMovementIds(): Promise<string[]> {
  const ids = new Set<string>();
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const page = (await (
      await service(
        `/rest/v1/association_receipts?select=movement_id,data&cancelled=eq.false&order=number.asc&offset=${offset}&limit=${pageSize}`,
      )
    ).json()) as { movement_id: string; data?: {donation_movement_id?: string} }[];
    for (const receipt of page) {
      if (uuid(receipt.movement_id)) ids.add(receipt.movement_id);
      if (receipt.data?.donation_movement_id && uuid(receipt.data.donation_movement_id)) ids.add(receipt.data.donation_movement_id);
    }
    if (page.length < pageSize) break;
  }
  return [...ids];
}

async function handle(request: Request) {
  const user = await authorize(request, true);
  if (request.method === "GET") {
    const params = new URL(request.url).searchParams;
    if (params.has("id")) {
      const r = await getReceipt(params.get("id"));
      const pdf = r.cancelled
        ? await receiptPdf(r)
        : await pdfBytes(r, user.id);
      return new Response(new Uint8Array(pdf), {
        headers: {
          ...privateHeaders,
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="ricevuta-${r.number}-${r.issued_on.slice(0, 4)}${r.cancelled ? "-annullata" : ""}.pdf"`,
        },
      });
    }
    const offset = Math.max(
      0,
      Math.min(1000000, Math.floor(Number(params.get("offset")) || 0)),
    );
    const [items, issued_movement_ids] = await Promise.all([
      service(
        `/rest/v1/association_receipts?select=${fields}&order=number.desc&offset=${offset}&limit=50`,
      ).then((response) => response.json()),
      // Le pagine successive servono solo allo storico, non al selettore.
      offset === 0 ? issuedMovementIds() : Promise.resolve([] as string[]),
    ]);
    // Storico dei reinvii delle ricevute mostrate nella pagina corrente.
    // Se la migrazione non è ancora attiva (es. preview), gli elenchi esistenti
    // continuano a funzionare: l'endpoint di reinvio resta protetto.
    type Resend = {source_id:string;status:string;attempted_at:string};
    const ids=(items as Receipt[]).map(r=>r.id).filter(uuid);
    const attempts: Resend[] = ids.length
      ? await service("/rest/v1/association_receipt_resend_attempts?source=eq.general&source_id=in.("+
          ids.join(",")+")&select=source_id,status,attempted_at&order=attempted_at.desc&limit=2000")
          .then(r=>r.json()).catch(()=>[]) as Resend[]
      : [];
    const counts=new Map<string,number>();
    const latest=new Map<string,Resend>();
    for(const attempt of attempts){
      counts.set(attempt.source_id,(counts.get(attempt.source_id)||0)+1);
      if(!latest.has(attempt.source_id))latest.set(attempt.source_id,attempt);
    }
    const enriched=(items as Receipt[]).map(receipt=>({
      ...receipt,
      resend_count:counts.get(receipt.id)||0,
      resend_last_status:latest.get(receipt.id)?.status||null,
      resend_last_at:latest.get(receipt.id)?.attempted_at||null,
    }));
    let configured = true;
    try {
      issuerConfig();
    } catch {
      configured = false;
    }
    return reply({
      items: enriched,
      issued_movement_ids,
      configured,
      mail_ready: Boolean(contactMailConfig()),
    });
  }
  const body = await jsonBody(request);
  if (body.action === "preview" || body.action === "issue") {
    const source = body.source ?? "existing";
    if (source !== "new" && source !== "existing")
      throw new AssociationError("Scegli come registrare l’incasso.");
    let income: ReceiptIncome | undefined;
    let movement: Movement;
    if (source === "new") {
      try {
        income = receiptIncome({ ...body, project: body.project ?? "" });
      } catch (error) {
        throw new AssociationError((error as Error).message);
      }
      movement = {
        ...income,
        id: "",
        version: 1,
        cancelled: false,
        cancellation_reason: null,
      };
    } else {
      if (!uuid(body.movement_id))
        throw new AssociationError("Seleziona un incasso.");
      const [existing] = (await (
        await service(
          `/rest/v1/association_movements?id=eq.${body.movement_id}&select=*`,
        )
      ).json()) as Movement[];
      if (!existing)
        throw new AssociationError("Seleziona un’entrata già incassata.");
      movement = existing;
      if (body.version !== movement.version)
        throw new AssociationError(
          "Movimento cambiato. Aggiorna la contabilità.",
          409,
        );
    }
    if (movement.date > today())
      throw new AssociationError("Seleziona un’entrata già incassata.");
    // Una quota associativa non può essere emessa come donazione/raccolta fondi.
    // Il suo PDF usa esclusivamente la procedura collegata al Libro soci.
    if (movement.category === "Quote associative")
      throw new AssociationError("Per questa entrata seleziona Quota associativa nella schermata Ricevute.");
    if (movement.category === "Offerte anonime")
      throw new AssociationError("Le offerte anonime non prevedono ricevute nominative. Allega il conteggio al movimento.");
    if (movement.category === "Raccolta fondi" && body.type !== "fundraising")
      throw new AssociationError("Per questo incasso scegli Raccolta fondi con consegna di beni.");
    const issuer = issuerConfig();
    let data;
    let donation: number | undefined;
    let donationMovement: Movement | undefined;
    try {
      data = receiptData(body, movement);
      donation = additionalDonation(body, movement);
      if (body.donation_movement_id) {
        if (!donation || !uuid(body.donation_movement_id)) throw new Error("Seleziona la donazione registrata.");
        const [existing] = (await (await service(`/rest/v1/association_movements?id=eq.${body.donation_movement_id}&select=*`)).json()) as Movement[];
        if (!existing || existing.kind !== "income" || existing.cancelled || existing.financial || existing.category !== "Donazioni" || existing.date !== movement.date || existing.account !== movement.account || existing.amount_cents !== donation)
          throw new Error("La donazione già registrata deve avere la stessa data, conto e importo indicato.");
        donationMovement = existing;
      }
      if (donation) {
        if (body.donation_confirmed !== "on" && body.donation_confirmed !== true) throw new Error("Conferma la natura libera della donazione.");
        data = {...data, donation_amount_cents: donation};
      }
    } catch (e) {
      throw new AssociationError((e as Error).message);
    }
    if (body.confirmed !== true)
      throw new AssociationError(
        "Conferma che l’incasso e il tipo di ricevuta sono corretti.",
      );
    let pdf: Buffer;
    try {
      pdf = await receiptPdf(
        {
          id: "",
          number: 0,
          issued_on: today(),
          movement_id: movement.id,
          data,
          issuer,
          amount_cents: movement.amount_cents + (donation ?? 0),
          payment_date: movement.date,
          cancelled: false,
          cancellation_reason: null,
          mail_status: "pending",
          sent_at: null,
        },
        true,
      );
    } catch (error) {
      throw new AssociationError(
        error instanceof Error ? error.message : "PDF non generabile.",
      );
    }
    if (body.action === "preview") {
      return new Response(new Uint8Array(pdf), {
        headers: {
          ...privateHeaders,
          "Content-Type": "application/pdf",
          "Content-Disposition": 'inline; filename="anteprima-ricevuta.pdf"',
        },
      });
    }
    if (!uuid(body.id))
      throw new AssociationError("Identificativo richiesta mancante.");
    const result = await (
      await service(
        donation ? "/rest/v1/rpc/association_issue_mixed_receipt" : source === "new"
          ? "/rest/v1/rpc/association_issue_receipt_with_income"
          : "/rest/v1/rpc/association_issue_receipt",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            p_id: body.id,
            ...(source === "new"
              ? { p_income: income }
              : { p_movement: movement.id, p_version: movement.version }),
            ...(donation ? {p_donation: donationMovement?.id ?? null, p_donation_version: donationMovement?.version ?? null} : {}),
            p_actor: user.id,
            p_data: data,
            p_issuer: issuer,
          }),
        },
      )
    ).json();
    const r = (Array.isArray(result) ? result[0] : result) as Receipt;
    // Issuance succeeds independently of PDF/network failures; the download can resume later.
    return reply({
      ok: true,
      id: r.id,
      number: r.number,
      movement_id: r.movement_id,
    });
  }
  const r = await getReceipt(body.id);
  if (body.action === "cancel") {
    if (
      typeof body.reason !== "string" ||
      body.reason.trim().length < 10 ||
      body.reason.length > 500
    )
      throw new AssociationError("Indica una motivazione di 10–500 caratteri.");
    const changed = await (
      await service(
        `/rest/v1/association_receipts?id=eq.${r.id}&cancelled=eq.false&mail_status=neq.sending`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Prefer: "return=representation",
          },
          body: JSON.stringify({
            cancelled: true,
            cancellation_reason: body.reason.trim(),
            updated_by: user.id,
          }),
        },
      )
    ).json();
    if (!changed.length)
      throw new AssociationError(
        "Ricevuta già annullata o invio in corso.",
        409,
      );
    return reply({ ok: true });
  }
  if (body.action !== "send")
    throw new AssociationError("Operazione non valida.");
  if (r.cancelled || !r.data.email || body.confirm_email !== r.data.email)
    throw new AssociationError("Conferma l’indirizzo della ricevuta attiva.");
  const config = contactMailConfig();
  if (!config) throw new AssociationError("Invio email non configurato.", 503);
  const pdf = await pdfBytes(r, user.id);
  const claimed = await (
    await service(
      `/rest/v1/association_receipts?id=eq.${r.id}&cancelled=eq.false&mail_status=eq.pending`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Prefer: "return=representation",
        },
        body: JSON.stringify({ mail_status: "sending", updated_by: user.id }),
      },
    )
  ).json();
  if (!claimed.length)
    throw new AssociationError(
      "Email già accettata dal servizio, invio in corso o esito da verificare. Nessun nuovo invio eseguito.",
      409,
    );
  let response: Response;
  try {
    response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      cache: "no-store",
      headers: { "api-key": config.apiKey, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        sender: { name: "Insieme Oltre", email: config.from },
        to: [{ email: r.data.email, name: r.data.name }],
        subject: `Ricevuta ${r.number}/${r.issued_on.slice(0, 4)} - Insieme Oltre`,
        textContent: `Gentile ${r.data.name},\n\nin allegato trovi la ${receiptTitle(r.data.type, r.data.donation_amount_cents).toLowerCase()} n. ${r.number}/${r.issued_on.slice(0, 4)}.\n\nGrazie per il tuo sostegno.\n${r.issuer.name}`,
        attachment: [
          {
            name: `ricevuta-${r.number}-${r.issued_on.slice(0, 4)}.pdf`,
            content: pdf.toString("base64"),
          },
        ],
      }),
    });
  } catch {
    await service(`/rest/v1/association_receipts?id=eq.${r.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mail_status: "unknown", updated_by: user.id }),
    });
    throw new AssociationError(
      "Esito email incerto. Verifica su Brevo prima di qualsiasi nuovo invio; la ricevuta è salvata.",
      503,
    );
  }
  if (!response.ok) {
    await service(`/rest/v1/association_receipts?id=eq.${r.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mail_status: response.status >= 500 ? "unknown" : "pending",
        updated_by: user.id,
      }),
    });
    throw new AssociationError(
      "Brevo non ha confermato l’invio. La ricevuta è salvata. Verifica la configurazione e lo stato su Brevo.",
      503,
    );
  }
  const result = await response.json().catch(() => ({}));
  await service(`/rest/v1/association_receipts?id=eq.${r.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      mail_status: "sent",
      sent_at: new Date().toISOString(),
      provider_id: result.messageId ?? null,
      updated_by: user.id,
    }),
  });
  return reply({ ok: true });
}
async function dispatch(request: Request) {
  try {
    return await handle(request);
  } catch (e) {
    return reply(
      {
        error:
          e instanceof AssociationError
            ? e.message
            : "Operazione non riuscita. La ricevuta eventualmente emessa resta nell’archivio.",
      },
      e instanceof AssociationError ? e.status : 503,
    );
  }
}
export { dispatch as GET, dispatch as POST };
