import { authorize, service, jsonBody, privateHeaders, AssociationError, uuid } from "../../../../lib/associationServer";
import { validDate, parseCents } from "../../../../lib/accounting";
export const runtime = "nodejs";
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: privateHeaders });
const validProduct = (x: unknown): x is "panettone" | "candela" => x === "panettone" || x === "candela";
const validProject = (x: unknown): x is string =>
  typeof x === "string" && x.trim().length > 0 && x.length <= 120;
function validateProject(x: unknown) {
  if (!validProject(x)) throw new AssociationError("Seleziona un'iniziativa valida.");
  return x.trim();
}
async function handle(request: Request) {
  const write = request.method !== "GET";
  const user = await authorize(request, write, false, false, !write);
  if (request.method === "GET") {
    const params = new URL(request.url).searchParams;
    if (params.get("view") === "receipts") {
      await authorize(request, true);
      const response = await service("/rest/v1/association_receipts?cancelled=eq.false&data->>type=eq.fundraising&select=id,number,issued_on,amount_cents,data,movement_id&order=issued_on.desc,number.desc&limit=1000");
      const receipts = await response.json() as {id:string;number:number;issued_on:string;amount_cents:number;movement_id:string;data:{name?:string;description?:string;donation_amount_cents?:number}}[];
      return reply({receipts:receipts.filter(r=>!r.data?.donation_amount_cents).map(r=>({id:r.id,number:r.number,issued_on:r.issued_on,amount_cents:r.amount_cents,name:r.data?.name||"",description:r.data?.description||""}))});
    }
    const project = validateProject(params.get("project"));
    const p = encodeURIComponent(project);
    const [stocks, sales, adjustments] = await Promise.all([
      service(`/rest/v1/association_fundraising_stock?project=eq.${p}&select=project,product,total_units,min_price_cents,inventory_adjustment_units&order=product`),
      service(`/rest/v1/association_fundraising_sales?project=eq.${p}&select=id,product,quantity,amount_cents,volunteer,sale_date,account,cancelled_at,created_at,existing_income,movement_id&order=created_at.desc&limit=1000`),
      service(`/rest/v1/association_fundraising_inventory_adjustments?project=eq.${p}&select=id,product,before_units,counted_units,delta_units,reason,created_at&order=created_at.desc&limit=1000`),
    ]);
    return reply({ stock: await stocks.json(), sales: await sales.json(), adjustments: await adjustments.json() });
  }
  if (request.method !== "POST") throw new AssociationError("Metodo non consentito.", 405);
  const b = await jsonBody(request);
  const project = validateProject(b.project);
  if (b.action === "sell_mixed") {
    if (!uuid(b.id) || !Number.isInteger(b.panettoni) || !Number.isInteger(b.candele) ||
        Number(b.panettoni) < 1 || Number(b.panettoni) > 10000 ||
        Number(b.candele) < 1 || Number(b.candele) > 10000 || !validDate(b.date) ||
        !["cash", "bank"].includes(String(b.account)) ||
        typeof b.volunteer !== "string" || !b.volunteer.trim() || b.volunteer.length > 120)
      throw new AssociationError("Controlla quantità dei due prodotti, data, volontario e conto.");
    const panettoneAmount = parseCents(b.panettone_amount);
    const candelaAmount = parseCents(b.candela_amount);
    if (!panettoneAmount || !candelaAmount) throw new AssociationError("Controlla gli importi dei prodotti.");
    const result = await service("/rest/v1/rpc/association_fundraising_sell_mixed", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({p_id:b.id,p_project:project,p_panettoni:b.panettoni,p_candele:b.candele,
        p_panettone_amount:panettoneAmount,p_candela_amount:candelaAmount,
        p_volunteer:b.volunteer.trim(),p_date:b.date,p_account:b.account,p_actor:user.id}),
    });
    return reply({ok:true,movement_id:await result.json()});
  }
  if (!validProduct(b.product)) throw new AssociationError("Prodotto non valido.");
  if (b.action === "reconcile_stock") {
    if (!uuid(b.id) || !Number.isInteger(b.expected_available) || Number(b.expected_available) < 0 ||
        !Number.isInteger(b.counted) || Number(b.counted) < 0 || Number(b.counted) > 1000000 ||
        typeof b.reason !== "string" || b.reason.trim().length < 10 || b.reason.trim().length > 500 ||
        b.confirm !== true)
      throw new AssociationError("Indica la giacenza contata, una motivazione e conferma la rettifica.");
    const result = await service("/rest/v1/rpc/association_fundraising_reconcile_stock", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({p_id:b.id,p_project:project,p_product:b.product,
        p_expected_available:b.expected_available,p_counted:b.counted,p_reason:b.reason.trim(),p_actor:user.id}),
    });
    return reply({ok:true,id:await result.json()});
  }
  if (b.action === "stock") {
    if (!Number.isInteger(b.units) || Number(b.units) < 0 || Number(b.units) > 1000000)
      throw new AssociationError("Indica una quantità totale valida.");
    await service("/rest/v1/rpc/association_fundraising_stock_set", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ p_project: project, p_product: b.product, p_units: b.units, p_actor: user.id }),
    });
    return reply({ ok: true });
  }
  if (b.action === "sell") {
    if (!Number.isInteger(b.quantity) || Number(b.quantity) < 1 || Number(b.quantity) > 10000 ||
        !validDate(b.date) || !["cash", "bank"].includes(String(b.account)) ||
        typeof b.volunteer !== "string" || !b.volunteer.trim() || b.volunteer.length > 120)
      throw new AssociationError("Controlla quantità, data, volontario e conto.");
    const cents = parseCents(b.amount);
    if (!cents) throw new AssociationError("Importo non valido.");
    const res = await service("/rest/v1/rpc/association_fundraising_sell", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ p_project: project, p_product: b.product, p_quantity: b.quantity,
        p_amount: cents, p_volunteer: b.volunteer.trim(), p_date: b.date,
        p_account: b.account, p_actor: user.id }),
    });
    return reply({ ok: true, id: await res.json() });
  }
  if (b.action === "use_receipt" || b.action === "reconcile_receipt") {
    if (typeof b.sale_id !== "string" || !/^[a-f0-9-]{36}$/i.test(b.sale_id) ||
        typeof b.receipt_id !== "string" || !/^[a-f0-9-]{36}$/i.test(b.receipt_id) ||
        !Number.isInteger(b.quantity) || Number(b.quantity) < 1 ||
        !validDate(b.date) || typeof b.volunteer !== "string" || !b.volunteer.trim() ||
        b.volunteer.length > 120 || b.confirm !== true)
      throw new AssociationError("Controlla ricevuta, consegna e conferma.");
    const cents = parseCents(b.amount);
    if (!cents) throw new AssociationError("Importo non valido.");
    await service("/rest/v1/rpc/association_fundraising_use_receipt", {
      method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({p_sale_id:b.sale_id,p_receipt_id:b.receipt_id,p_project:project,
        p_product:b.product,p_quantity:b.quantity,p_amount:cents,p_volunteer:b.volunteer.trim(),
        p_date:b.date,p_actor:user.id,p_reconcile:b.action==="reconcile_receipt"})
    });
    return reply({ok:true});
  }
  if (b.action === "cancel") {
    if (typeof b.sale_id !== "string" || !/^[a-f0-9-]{36}$/i.test(b.sale_id) ||
        typeof b.reason !== "string" || b.reason.trim().length < 10 || b.reason.length > 500)
      throw new AssociationError("Per annullare indica una motivazione di almeno 10 caratteri.");
    // Verify the chosen sale belongs to the requested collection before mutating.
    const res = await service("/rest/v1/association_fundraising_sales?id=eq." +
      encodeURIComponent(b.sale_id) + "&project=eq." + encodeURIComponent(project) + "&product=eq." +
      encodeURIComponent(b.product) + "&select=id&limit=1");
    if (!(await res.json()).length) throw new AssociationError("Consegna non trovata.", 404);
    await service("/rest/v1/rpc/association_fundraising_cancel", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ p_id: b.sale_id, p_actor: user.id, p_reason: b.reason.trim() }),
    });
    return reply({ ok: true });
  }
  throw new AssociationError("Azione non valida.");
}
export async function GET(req: Request) {
  try { return await handle(req); } catch (e) { return fail(e); }
}
export async function POST(req: Request) {
  try { return await handle(req); } catch (e) { return fail(e); }
}
function fail(e: unknown) {
  if (e instanceof AssociationError) return reply({ error: e.message }, e.status);
  return reply({ error: "Errore imprevisto. Nessuna operazione confermata." }, 500);
}
