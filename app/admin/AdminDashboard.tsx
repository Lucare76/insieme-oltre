"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { accountingReport } from "../../lib/accountingReports";
import { calculateFundraising } from "../../lib/fundraisingReport";
import { movementText } from "../../lib/movementText";
import { accessLabel, kindLabels, type AssociationRole, type Movement } from "../../lib/accounting";
import { NavIcon } from "./AdminSidebar";

type Api = (path: string, init?: RequestInit) => Promise<Response>;
type Advance = { id: string; kind: "deposit" | "expense"; person: string; date: string; amount_cents: number };
type Payment = { advance_id: string; amount_cents: number };
type EventItem = { id: string; title: string; eventDate: string; startTime?: string; location?: string; published?: boolean };
type Quote = { year: number; people: { paid: boolean }[]; count: number; total_cents: number };
type Reminder = { setting: { due_on: string; enabled: boolean } | null };
type Extras = {
  advances?: { open: number; due: number; oldest?: string };
  events?: EventItem[];
  quote?: Quote;
  reminder?: Reminder;
  volunteers?: number;
};

const money = (n: number) => (n / 100).toLocaleString("it-IT", { style: "currency", currency: "EUR" });
const shortDate = (v: string) => v.split("-").reverse().join("/");
const monthNames = ["Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"];
const romeToday = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome" }).format(new Date());

// I dati di contorno (anticipazioni, appuntamenti, quote) si leggono una volta ogni 10 minuti al massimo:
// tornare sulla dashboard non ripete le richieste.
let cache: { key: string; at: number; data: Extras } | null = null;
const CACHE_MS = 10 * 60 * 1000;

export function AdminDashboard({
  user, items, loaded, onLoad, api, pending, canWrite, onOpen, onNewMovement,
}: {
  user: { id: string; name: string; role: AssociationRole; psychologist?: boolean };
  items: Movement[];
  loaded: boolean;
  onLoad: () => void;
  api: Api;
  pending: number;
  canWrite: boolean;
  onOpen: (tab: string) => void;
  onNewMovement: (kind: "income" | "expense") => void;
}) {
  const owner = user.role === "owner";
  const books = owner || user.role === "president" || user.role === "accountant";
  const today = romeToday();
  const year = today.slice(0, 4);
  const [extras, setExtras] = useState<Extras>(() => (cache && cache.key === user.id + year && Date.now() - cache.at < CACHE_MS ? cache.data : {}));

  useEffect(() => { if (!loaded) onLoad(); }, [loaded, onLoad]);

  useEffect(() => {
    const key = user.id + year;
    if (cache && cache.key === key && Date.now() - cache.at < CACHE_MS) return;
    let active = true;
    const read = async <T,>(path: string) => { try { return (await (await api(path)).json()) as T; } catch { return undefined; } };
    void (async () => {
      const [adv, ev, quote, reminder, vol] = await Promise.all([
        read<{ advances: Advance[]; payments: Payment[] }>("anticipazioni"),
        owner ? read<{ items: EventItem[] }>("events") : undefined,
        books ? read<Quote>("libri-sociali/quote?year=" + year) : undefined,
        books ? read<Reminder>("libri-sociali/promemoria?year=" + year) : undefined,
        books ? read<{ items: { ended_on?: string | null }[] }>("libri-sociali?kind=volontari") : undefined,
      ]);
      const data: Extras = {};
      if (adv?.advances) {
        // Stesso criterio del pannello Anticipazioni: residuo = importo − rimborsi registrati.
        const open = adv.advances
          .map(a => ({ a, left: a.amount_cents - adv.payments.filter(p => p.advance_id === a.id).reduce((n, p) => n + p.amount_cents, 0) }))
          .filter(x => x.left > 0);
        data.advances = { open: open.length, due: open.reduce((n, x) => n + x.left, 0), oldest: open.map(x => x.a.date).sort()[0] };
      }
      if (ev?.items) data.events = ev.items;
      if (quote?.people) data.quote = quote;
      if (reminder) data.reminder = reminder;
      if (vol?.items) data.volunteers = vol.items.filter(v => !v.ended_on).length;
      cache = { key, at: Date.now(), data };
      if (active) setExtras(data);
    })();
    return () => { active = false; };
  }, [api, owner, books, user.id, year]);

  const report = accountingReport(items, year);
  const total = report.totals.cash + report.totals.bank;
  const fundraising = (() => {
    const names = [...new Set(items.filter(x => !x.cancelled).map(x => (x.fundraising_project ?? x.project).trim()).filter(x => /solidal|raccolta|natale|pasqua/i.test(x)))];
    return names
      .map(name => ({ name, ...calculateFundraising(items, name), last: items.filter(x => (x.fundraising_project ?? x.project).trim() === name).map(x => x.date).sort().at(-1) ?? "" }))
      .filter(x => x.income || x.expense)
      .sort((a, b) => b.last.localeCompare(a.last))
      .slice(0, 3);
  })();
  const fees = items.filter(x => !x.cancelled && x.kind === "income" && x.category === "Quote associative" && x.date.startsWith(year + "-")).reduce((n, x) => n + x.amount_cents, 0);
  const upcoming = (extras.events ?? []).filter(e => e.eventDate >= today).sort((a, b) => (a.eventDate + (a.startTime ?? "")).localeCompare(b.eventDate + (b.startTime ?? ""))).slice(0, 3);
  const month = Number(today.slice(5, 7)) - 1;
  const max = Math.max(1, ...report.monthly.flatMap(m => [m.income, m.expense]));
  const cashShare = total > 0 && report.totals.cash > 0 && report.totals.bank > 0 ? Math.round((report.totals.cash / total) * 100) : null;
  const paidPeople = extras.quote ? extras.quote.people.filter(p => p.paid).length : 0;
  const dueOn = extras.reminder?.setting?.due_on;
  const longDate = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());

  const deadlines: { date: string; title: string; note: string; action?: () => void; href?: string }[] = [];
  if (dueOn && extras.quote) deadlines.push({ date: dueOn, title: "Quote associative " + year, note: `${extras.quote.people.length - paidPeople} soci senza quota registrata`, href: "/admin/libri-sociali" });
  if (extras.advances?.open) deadlines.push({ date: extras.advances.oldest ?? "", title: "Anticipazioni da rimborsare", note: `${extras.advances.open} aperte, ${money(extras.advances.due)} in totale`, action: () => onOpen("register") });
  if (owner && pending > 0) deadlines.push({ date: "", title: pending === 1 ? "1 richiesta di accesso" : `${pending} richieste di accesso`, note: "In attesa di una decisione", action: () => onOpen("requests") });

  return (
    <section className="dash" aria-labelledby="dash-title">
      <header className="dash-head">
        <div>
          <p className="dash-date">{longDate}</p>
          <h2 id="dash-title">Panoramica</h2>
          <p className="dash-role">{user.name} · {accessLabel(user)}</p>
        </div>
        {canWrite && (
          <div className="dash-actions">
            <button type="button" className="primary" onClick={() => onNewMovement("income")}><NavIcon name="plus" size={16} /> Registra entrata</button>
            <button type="button" onClick={() => onNewMovement("expense")}><NavIcon name="minus" size={16} /> Registra uscita</button>
          </div>
        )}
      </header>

      {!loaded ? (
        <p className="dash-loading" role="status"><span aria-hidden="true" className="dash-spinner" /> Caricamento dei conti…</p>
      ) : (
        <>
          <div className="dash-figures">
            <article className="dash-funds" aria-labelledby="dash-funds-label">
              <p id="dash-funds-label" className="dash-label">Disponibilità</p>
              <strong className="dash-funds-total">{money(total)}</strong>
              {cashShare !== null && (
                <div className="dash-split" aria-hidden="true">
                  <span className="dash-split-bank" style={{ flexBasis: 100 - cashShare + "%" }} />
                  <span className="dash-split-cash" style={{ flexBasis: cashShare + "%" }} />
                </div>
              )}
              <dl className="dash-accounts">
                <div><dt><i className="dash-key dash-key-bank" aria-hidden="true" />Banca</dt><dd>{money(report.totals.bank)}</dd></div>
                <div><dt><i className="dash-key dash-key-cash" aria-hidden="true" />Cassa</dt><dd>{money(report.totals.cash)}</dd></div>
              </dl>
              <p className="dash-note">Saldo di tutti i movimenti attivi, annullati esclusi</p>
            </article>
            <article className="dash-stat">
              <p className="dash-label">Entrate {year}</p>
              <strong className="is-income">+ {money(report.period.income)}</strong>
              <p className="dash-note">Senza giroconti e saldi iniziali</p>
            </article>
            <article className="dash-stat">
              <p className="dash-label">Uscite {year}</p>
              <strong className="is-expense">− {money(report.period.expense)}</strong>
              <p className="dash-note">Differenza {money(report.period.income - report.period.expense)}</p>
            </article>
            <article className="dash-stat">
              <p className="dash-label">Da rimborsare</p>
              <strong>{extras.advances ? money(extras.advances.due) : "—"}</strong>
              <p className="dash-note">{extras.advances ? (extras.advances.open ? `${extras.advances.open} anticipazioni aperte` : "Nessuna anticipazione aperta") : "Dato non disponibile"}</p>
            </article>
          </div>

          <div className="dash-row">
            <section className="dash-panel dash-chart-panel" aria-labelledby="dash-chart-title">
              <div className="dash-panel-head">
                <h3 id="dash-chart-title">Entrate e uscite per mese</h3>
                <p className="dash-legend"><span><i className="dash-key dash-key-in" aria-hidden="true" />Entrate</span><span><i className="dash-key dash-key-out" aria-hidden="true" />Uscite</span></p>
              </div>
              <div className="dash-chart" role="img" aria-label={`Entrate e uscite ${year}: entrate ${money(report.period.income)}, uscite ${money(report.period.expense)}. Dettaglio mensile nella tabella che segue.`}>
                {report.monthly.map(m => (
                  <div key={m.month} className={"dash-month" + (m.month === month ? " is-now" : "") + (m.month > month ? " is-future" : "")}>
                    <div className="dash-bars">
                      <i className="dash-bar-in" style={{ height: (m.income / max) * 100 + "%" }} title={`${monthNames[m.month]}: entrate ${money(m.income)}`} />
                      <i className="dash-bar-out" style={{ height: (m.expense / max) * 100 + "%" }} title={`${monthNames[m.month]}: uscite ${money(m.expense)}`} />
                    </div>
                    <span>{monthNames[m.month]}</span>
                  </div>
                ))}
              </div>
              <details className="dash-chart-table">
                <summary>Leggi gli importi mensili</summary>
                <table>
                  <caption className="sr-only">Entrate e uscite per mese, {year}</caption>
                  <thead><tr><th scope="col">Mese</th><th scope="col" className="num">Entrate</th><th scope="col" className="num">Uscite</th></tr></thead>
                  <tbody>{report.monthly.map(m => <tr key={m.month}><th scope="row">{monthNames[m.month]}</th><td className="num">{money(m.income)}</td><td className="num">{money(m.expense)}</td></tr>)}</tbody>
                </table>
              </details>
            </section>

            <section className="dash-panel" aria-labelledby="dash-fund-title">
              <div className="dash-panel-head">
                <h3 id="dash-fund-title">Raccolte fondi</h3>
                <button type="button" className="dash-link" onClick={() => onOpen("fundraising")}>Apri</button>
              </div>
              {fundraising.length ? (
                <ul className="dash-funds-list">
                  {fundraising.map(f => (
                    <li key={f.name}>
                      <div><strong>{f.name}</strong><small>Incassi {money(f.income)} · Costi {money(f.expense)}</small></div>
                      <span className={f.net >= 0 ? "is-income" : "is-expense"}>{f.net >= 0 ? "+ " : "− "}{money(Math.abs(f.net))}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="dash-empty">Nessuna raccolta fondi registrata.</p>}
              <div className="dash-subfigure">
                <p className="dash-label">Quote associative incassate nel {year}</p>
                <strong>{money(fees)}</strong>
                {extras.quote && <p className="dash-note">{paidPeople} soci su {extras.quote.people.length} in regola</p>}
              </div>
            </section>
          </div>

          <div className="dash-row dash-row-3">
            {owner && (
              <section className="dash-panel" aria-labelledby="dash-events-title">
                <div className="dash-panel-head">
                  <h3 id="dash-events-title">Prossimi appuntamenti</h3>
                  <button type="button" className="dash-link" onClick={() => onOpen("events")}>Gestisci</button>
                </div>
                {upcoming.length ? (
                  <ul className="dash-events">
                    {upcoming.map(e => (
                      <li key={e.id}>
                        <span className="dash-day" aria-hidden="true"><b>{e.eventDate.slice(8, 10)}</b>{monthNames[Number(e.eventDate.slice(5, 7)) - 1]}</span>
                        <div><strong>{e.title}</strong><small>{shortDate(e.eventDate)}{e.startTime ? " · " + e.startTime : ""}{e.location ? " · " + e.location : ""}</small></div>
                        {e.published === false && <span className="dash-tag">Bozza</span>}
                      </li>
                    ))}
                  </ul>
                ) : <p className="dash-empty">{extras.events ? "Nessun appuntamento in programma." : "Caricamento…"}</p>}
              </section>
            )}
            <section className="dash-panel" aria-labelledby="dash-dead-title">
              <div className="dash-panel-head"><h3 id="dash-dead-title">Scadenze e attese</h3></div>
              {deadlines.length ? (
                <ul className="dash-deadlines">
                  {deadlines.map(d => (
                    <li key={d.title}>
                      <div><strong>{d.title}</strong><small>{d.date ? (d.title.startsWith("Quote") ? "Scadenza " : "Dal ") + shortDate(d.date) + " · " : ""}{d.note}</small></div>
                      {d.href ? <Link className="dash-link" href={d.href}>Apri</Link> : d.action ? <button type="button" className="dash-link" onClick={d.action}>Apri</button> : null}
                    </li>
                  ))}
                </ul>
              ) : <p className="dash-empty">Nessuna scadenza o attesa da segnalare.</p>}
            </section>
            {books && (
              <section className="dash-panel" aria-labelledby="dash-people-title">
                <div className="dash-panel-head">
                  <h3 id="dash-people-title">Soci e volontari</h3>
                  <Link className="dash-link" href="/admin/libri-sociali">Libri sociali</Link>
                </div>
                <dl className="dash-people">
                  <div><dt>Soci attivi nel {year}</dt><dd>{extras.quote ? extras.quote.people.length : "—"}</dd></div>
                  <div><dt>Volontari iscritti</dt><dd>{extras.volunteers ?? "—"}</dd></div>
                  <div><dt>Quote registrate</dt><dd>{extras.quote ? extras.quote.count : "—"}</dd></div>
                </dl>
              </section>
            )}
          </div>

          <section className="dash-panel" aria-labelledby="dash-recent-title">
            <div className="dash-panel-head">
              <h3 id="dash-recent-title">Operazioni recenti</h3>
              <button type="button" className="dash-link" onClick={() => onOpen("register")}>Tutti i movimenti</button>
            </div>
            {report.recent.length ? (
              <ul className="dash-recent">
                {report.recent.map(x => (
                  <li key={x.id}>
                    <time dateTime={x.date}>{shortDate(x.date)}</time>
                    <div><strong>{movementText(x.description)}</strong><small>{kindLabels[x.kind]} · {x.account === "cash" ? "Cassa" : "Banca"}{x.category ? " · " + x.category : ""}</small></div>
                    <span className={x.kind === "expense" ? "is-expense" : x.kind === "income" ? "is-income" : ""}>
                      {x.kind === "expense" ? "− " : x.kind === "income" ? "+ " : ""}{money(x.amount_cents)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : <p className="dash-empty">Ancora nessun movimento registrato.</p>}
          </section>
        </>
      )}
    </section>
  );
}
