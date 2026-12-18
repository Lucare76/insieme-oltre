import Link from "next/link";
import { BrandHeart } from "./SiteHeader";
import { InstitutionalLine } from "./InstitutionalLine";
import { LegalLinks } from "./LegalLinks";
import { SocialLinks } from "./SocialLinks";

const SLOGAN = "L’amore non si misura in cromosomi.";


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
      {/* Dopo il tramonto della pagina, la notte: stelle e qualche lucciola (site-cinema.css). */}
      <div className="footer-night" aria-hidden="true">
        {Array.from({ length: 9 }, (_, i) => <i key={i} />)}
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
