import type { Metadata } from "next";
import Link from "next/link";
import { Garland } from "../components/Garland";
import { EventCard } from "../components/EventCard";
import { SiteHeader } from "../components/SiteHeader";
import { SiteFooter } from "../components/SiteFooter";
import { getAssociationEvents, splitEvents } from "../../lib/events";
import { socialMetadata } from "../../lib/seo";
import { eventJsonLd } from "../../lib/eventPages";
import "../events.css";

export const metadata: Metadata = {
  title: "Eventi e appuntamenti a Ischia | Insieme Oltre",
  description: "Scopri i prossimi appuntamenti di Insieme Oltre ODV a Ischia: incontri, attività e momenti per famiglie, ragazzi, volontari e comunità.",
  alternates: { canonical: "/appuntamenti" },
  ...socialMetadata({
    title: "Eventi e appuntamenti a Ischia | Insieme Oltre",
    description: "Scopri i prossimi appuntamenti di Insieme Oltre ODV a Ischia: incontri, attività e momenti per famiglie, ragazzi, volontari e comunità.",
    path: "/appuntamenti",
  }),
};

export default async function AppuntamentiPage() {
  const { upcoming, past } = splitEvents(await getAssociationEvents());
  const structuredEvents = upcoming.map(eventJsonLd);
  return (
    <>
    <SiteHeader current="/appuntamenti" />
    <main className="events-page" id="contenuto">
      {structuredEvents.length > 0 && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": structuredEvents,
            }).replace(/</g, "\\u003c"),
          }}
        />
      )}
      <Garland className="events-page-garland" bulbs={20} />
      <div className="events-page-inner">
        <header className="events-page-header">
          <p className="section-kicker">Calendario</p>
          <h1>Eventi e appuntamenti a Ischia</h1>
          <p className="events-page-intro">Momenti per incontrarci, conoscerci e costruire insieme qualcosa di bello. Qui trovi gli incontri, le attività e i prossimi appuntamenti di Insieme Oltre sull’isola d’Ischia.</p>
        </header>

        <section aria-labelledby="future-events-title">
          <div className="events-group-title">
            <h2 id="future-events-title">Prossimamente</h2>
            {upcoming.length > 0 && <span>{upcoming.length === 1 ? "1 appuntamento" : `${upcoming.length} appuntamenti`}</span>}
          </div>
          {upcoming.length
            ? <div className="events-list">{upcoming.map((event) => <EventCard key={event.id} event={event}/>)}</div>
            : <div className="events-empty">
                <div>
                  <h3>Il prossimo incontro è in preparazione</h3>
                  <p>Stiamo preparando i prossimi appuntamenti. Torna a trovarci presto.</p>
                </div>
                <div className="events-empty-actions">
                  <Link className="button button-primary" href="/partecipa">Proponi un’attività</Link>
                  <Link className="button button-ghost" href="/#unisciti">Scrivici</Link>
                </div>
              </div>}
        </section>

        {past.length > 0 && <section className="events-archive" aria-labelledby="past-events-title">
          <div className="events-group-title">
            <h2 id="past-events-title">Gli appuntamenti passati</h2>
            <span>{past.length === 1 ? "1 ricordo" : `${past.length} ricordi`}</span>
          </div>
          <div className="events-archive-grid">{past.map((event) => <EventCard key={event.id} event={event} variant="archive"/>)}</div>
        </section>}
      </div>
    </main>
    <SiteFooter />
    </>
  );
}
