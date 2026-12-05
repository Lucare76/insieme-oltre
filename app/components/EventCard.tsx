import Image from "next/image";
import Link from "next/link";
import { eventPath } from "../../lib/eventPages";
import { eventDateParts, formatEventDate, formatEventTime, type AssociationEvent } from "../../lib/events";

type Variant = "default" | "compact" | "archive";

/**
 * Tre forme per lo stesso appuntamento:
 * - default: la scheda grande dei prossimi appuntamenti;
 * - compact: l'anteprima in homepage;
 * - archive: la scheda piccola dei ricordi, in griglia.
 */
export function EventCard({ event, compact = false, variant }: { event: AssociationEvent; compact?: boolean; variant?: Variant }) {
  const kind: Variant = variant ?? (compact ? "compact" : "default");
  const date = eventDateParts(event.eventDate);
  const href = eventPath(event);
  const title = event.topicTitle || event.title;
  const fullDate = formatEventDate(event.eventDate);

  if (kind === "archive") {
    return (
      <article className="event-card event-card-archive">
        <div className="event-poster">
          {event.imagePath
            ? <Image src={event.imagePath} alt={event.title + " — locandina"} fill sizes="(max-width: 760px) 46vw, (max-width: 1180px) 45vw, 380px" />
            : <span className="event-poster-empty" aria-hidden="true">{date.day}</span>}
        </div>
        <p className="event-meta"><time dateTime={event.eventDate}>{fullDate}</time></p>
        <h3><Link href={href}>{title}</Link></h3>
        {event.topicTitle && <p className="event-meta">{event.title}</p>}
      </article>
    );
  }

  return (
    <article className={"event-card" + (kind === "compact" ? " event-card-compact" : "")}>
      <time className="event-date-block" dateTime={event.eventDate}>
        <span className="sr-only">{fullDate}</span>
        <span aria-hidden="true">{date.weekday}</span>
        <strong aria-hidden="true">{date.day}</strong>
        <em aria-hidden="true">{date.month}</em>
      </time>
      {event.imagePath && <div className="event-poster"><Image src={event.imagePath} alt={event.title + " — locandina"} fill sizes={kind === "compact" ? "(max-width: 760px) 90vw, 300px" : "(max-width: 760px) 90vw, 360px"} /></div>}
      <div className="event-card-copy">
        <p className="event-meta">{formatEventTime(event)} · {event.locationName}</p>
        {event.topicTitle && <p className="event-meta">{event.title}</p>}
        <h3><Link href={href}>{title}</Link></h3>
        <p>{event.shortDescription}</p>
        <div className="event-actions">
          <Link className="event-more" href={href}>Scopri l’appuntamento <span aria-hidden="true">→</span></Link>
          {event.externalUrl && <a className="button button-primary" href={event.externalUrl} target="_blank" rel="noreferrer">{event.linkLabel || "Scopri di più"} <span aria-hidden="true">↗</span></a>}
        </div>
      </div>
    </article>
  );
}
