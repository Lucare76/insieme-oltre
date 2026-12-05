import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { BrandHeart } from "./SiteHeader";
import { InstitutionalLine } from "./InstitutionalLine";
import { LegalLinks } from "./LegalLinks";
import { SocialLinks } from "./SocialLinks";

const SLOGAN = "L’amore non si misura in cromosomi.";

/** Le stesse persone della foto di gruppo "Siamo noi", con le stesse proporzioni, in fila sul bordo del footer. */
const PEOPLE = [
  { src: "/gruppo/bimbo-3.webp", w: 370, h: 1.1 },
  { src: "/gruppo/bimbo-1.webp", w: 441, h: 0.98 },
  { src: "/gruppo/bimbo-6.webp", w: 341, h: 1.72 },
  { src: "/gruppo/bimbo-5.webp", w: 537, h: 0.6 },
  { src: "/gruppo/bimbo-4.webp", w: 474, h: 0.84 },
  { src: "/gruppo/bimbo-2.webp", w: 376, h: 0.92 },
];

/**
 * Footer unico per le pagine pubbliche: marchio e slogan, percorsi utili, dati istituzionali.
 * In homepage le ancore restano locali; altrove portano alle sezioni della homepage.
 */
export function SiteFooter({ onHome = false, slogan = SLOGAN, note, backTop }: {
  onHome?: boolean;
  slogan?: string;
  note?: string;
  /** Testo del link "torna su" (solo homepage). */
  backTop?: string;
}) {
  const home = onHome ? "" : "/";
  return (
    <footer className="site-footer">
      <div className="site-footer-people" aria-hidden="true">
        {PEOPLE.map((person) => (
          <Image key={person.src} src={person.src} alt="" width={person.w} height={900} sizes="96px" loading="lazy"
            style={{ "--h": person.h } as CSSProperties} />
        ))}
      </div>
      <div className="site-footer-brand">
        <a className="brand" href={onHome ? "#top" : "/"}>
          <BrandHeart className="brand-heart" />
          <span>Insieme <em>Oltre</em></span>
        </a>
        <p className="site-footer-slogan">{slogan}</p>
        {note && <p className="site-footer-note">{note}</p>}
        <SocialLinks />
      </div>
      <nav className="site-footer-nav" aria-label="Percorsi utili">
        <Link href="/appuntamenti">Appuntamenti</Link>
        <Link href="/domande-famiglie">Per le famiglie</Link>
        <Link href="/partecipa">Proponi un’attività</Link>
        <a href={`${home}#sostienici`}>Sostienici</a>
        <a href={`${home}#unisciti`}>Contatti</a>
        <Link href="/admin">Area soci</Link>
      </nav>
      <div className="site-footer-legal">
        <LegalLinks className="footer-legal" />
        {backTop && <a className="site-footer-top" href="#top">{backTop}</a>}
      </div>
      <InstitutionalLine className="footer-institutional" />
    </footer>
  );
}
