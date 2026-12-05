import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "../components/SiteHeader";
import { SiteFooter } from "../components/SiteFooter";
import { socialMetadata } from "../../lib/seo";
import "../events.css";
import "./domande.css";

const title = "Domande delle famiglie | Insieme Oltre Ischia";
const description = "Scopri Insieme Oltre a Ischia: a chi si rivolge, come partecipare agli incontri, proporre idee e contattare l’associazione.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/domande-famiglie" },
  ...socialMetadata({ title, description, path: "/domande-famiglie" }),
};

export default function DomandeFamigliePage() {
  return (
    <>
    <SiteHeader current="/domande-famiglie" />
    <main className="events-page family-questions" id="contenuto">
      <div className="events-page-inner">
        <header className="events-page-header">
          <p className="section-kicker">Per le famiglie</p>
          <h1>Uno spazio per le famiglie</h1>
          <p className="events-page-intro">Hai domande su Insieme Oltre? Cominciamo da qui. Se vuoi raccontarci la tua situazione o conoscerci, siamo felici di ascoltarti.</p>
          <div className="family-questions-actions">
            <Link className="button button-primary" href="/#unisciti">Parla con noi</Link>
            <a className="text-link" href="mailto:info@insiemeoltreischia.it">info@insiemeoltreischia.it</a>
          </div>
        </header>

        <div className="family-questions-list">
          <section><h2>Che cos’è Insieme Oltre?</h2><p>Insieme Oltre ODV è un’associazione nata a Ischia dal desiderio di creare un punto di riferimento per le persone, le famiglie e la comunità: un luogo di ascolto, incontro e nuove possibilità.</p></section>
          <section><h2>A chi si rivolge l’associazione?</h2><p>Il progetto si rivolge alle persone con trisomia 21 e altre disabilità intellettive o relazionali e alle loro famiglie, in ogni fase della vita. Vogliamo costruire occasioni di incontro con amici, scuole e tutta la comunità.</p></section>
          <section><h2>Quali attività organizza Insieme Oltre?</h2><p>Organizziamo incontri e iniziative per conoscerci e condividere esperienze. Ascolto, autonomia, cultura e tempo libero sono anche direzioni di lavoro che vogliamo sviluppare insieme alle persone del territorio: le attività e le disponibilità possono cambiare nel tempo.</p><p><Link href="/appuntamenti">Scopri gli appuntamenti e gli incontri passati</Link></p></section>
          <section><h2>Come posso partecipare a un incontro?</h2><p>Consulta la pagina degli appuntamenti per conoscere le prossime iniziative e le informazioni disponibili su luogo, orario e partecipazione. Se hai esigenze particolari o vuoi saperne di più, scrivici: ti risponderemo per trovare insieme il modo migliore di partecipare.</p><p><Link href="/appuntamenti">Vai agli appuntamenti</Link></p></section>
          <section><h2>Posso proporre un’attività o un’idea?</h2><p>Sì. Puoi raccontarci quali attività vorresti trovare compilando il questionario: non è un’iscrizione e non richiede nome o email. Le risposte ci aiutano a conoscere desideri e priorità.</p><p><Link href="/partecipa">Condividi le tue idee</Link></p></section>
          <section><h2>Come posso contattarvi o dare una mano?</h2><p>Se sei una famiglia, vuoi collaborare o hai un’idea, puoi scriverci a <a href="mailto:info@insiemeoltreischia.it">info@insiemeoltreischia.it</a>. Puoi anche usare i contatti disponibili sul sito: ti ricontatteremo per conoscerci e capire insieme il prossimo passo.</p><p><Link href="/#unisciti">Tutti i contatti</Link></p></section>
        </div>
      </div>
    </main>
    <SiteFooter />
    </>
  );
}
