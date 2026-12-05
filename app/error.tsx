"use client"; // I confini d'errore sono componenti client

import Link from "next/link";
import "./status-pages.css";

/** Errore imprevisto in una pagina: messaggio umano e un modo per riprovare, senza dettagli tecnici. */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="status-page" id="contenuto">
      <p className="section-kicker">Qualcosa non ha funzionato</p>
      <h1>Ci serve<br /><em>un momento.</em></h1>
      <p className="status-lead">La pagina non si è caricata come doveva. Riprova tra poco: se il problema resta, scrivici a <a href="mailto:info@insiemeoltreischia.it">info@insiemeoltreischia.it</a>.</p>
      <div className="status-actions">
        <button className="button button-primary" type="button" onClick={() => retry()}>Riprova</button>
        <Link className="button button-ghost" href="/">Torna alla homepage</Link>
      </div>
    </main>
  );
}
