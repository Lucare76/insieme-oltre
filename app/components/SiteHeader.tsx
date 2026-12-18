import { MobileMenu, type MenuLink } from "./MobileMenu";
import "../mobile-menu.css";

/** Sezioni della homepage più le pagine dedicate. Sulle altre pagine le ancore puntano alla homepage. */
const SECTIONS: MenuLink[] = [
  { href: "#siamo-noi", label: "Siamo noi" },
  { href: "#manifesto", label: "Chi siamo" },
  { href: "#cosa-facciamo", label: "Cosa facciamo" },
  { href: "/appuntamenti", label: "Appuntamenti" },
  { href: "/domande-famiglie", label: "Per le famiglie" },
  { href: "#storie", label: "Storie" },
  { href: "#futuro", label: "Il futuro" },
  { href: "#sostienici", label: "Sostienici" },
];

/** Il cuore del logo, disegnato come segno piccolo e pieno: si legge anche a 20px. */
export function BrandHeart({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 22" aria-hidden="true" focusable="false">
      <path d="M12 21.2C5.4 16.4 1.5 12.6 1.5 7.6 1.5 4.2 4 1.7 7.2 1.7c2 0 3.7 1 4.8 2.7 1.1-1.7 2.8-2.7 4.8-2.7 3.2 0 5.7 2.5 5.7 5.9 0 5-3.9 8.8-10.5 13.6Z" />
    </svg>
  );
}

export function SiteHeader({ onHome = false, current, cta = "Unisciti a noi" }: {
  /** In homepage le ancore restano locali (#sezione), altrove tornano alla homepage. */
  onHome?: boolean;
  /** Percorso della pagina aperta, per aria-current. */
  current?: string;
  cta?: string;
}) {
  const links = SECTIONS.map((link) => ({
    ...link,
    href: link.href.startsWith("#") && !onHome ? `/${link.href}` : link.href,
  }));
  const ctaLink = { href: onHome ? "#unisciti" : "/#unisciti", label: cta };

  return (
    <header className="site-header">
      {/* Il filo della storia: una linea di luce che avanza con la lettura (vedi site-cinema.css). */}
      <div className="story-progress" aria-hidden="true" />
      <a className="brand" href={onHome ? "#top" : "/"} aria-label={onHome ? "Insieme Oltre, torna all'inizio" : "Insieme Oltre, vai alla homepage"}>
        <BrandHeart className="brand-heart" />
        <span>Insieme <em>Oltre</em></span>
      </a>
      <nav aria-label="Navigazione principale">
        {links.map((l) => (
          <a key={l.href} href={l.href} aria-current={current && l.href === current ? "page" : undefined}>{l.label}</a>
        ))}
      </nav>
      <a className="header-cta" href={ctaLink.href}>{ctaLink.label}</a>
      <MobileMenu links={links} cta={ctaLink} />
    </header>
  );
}
