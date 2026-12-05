import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "./components/SiteHeader";
import { SiteFooter } from "./components/SiteFooter";
import "./status-pages.css";

export const metadata: Metadata = {
  title: "Pagina non trovata | Insieme Oltre",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="status-page" id="contenuto">
        <p className="section-kicker">Errore 404</p>
        <h1>Questa pagina<br /><em>non c’è più.</em></h1>
        <p className="status-lead">Forse il link è cambiato, o l’indirizzo contiene un errore di battitura. Da qui puoi ripartire.</p>
        <div className="status-actions">
          <Link className="button button-primary" href="/">Vai alla homepage</Link>
          <Link className="button button-ghost" href="/appuntamenti">Vedi gli appuntamenti</Link>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
