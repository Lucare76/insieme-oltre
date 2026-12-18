"use client";

import { usePathname } from "next/navigation";
import { ViewTransition, type ReactNode } from "react";
import { SoundToggle } from "./SoundToggle";

/**
 * Passaggio di luce tra una pagina e l'altra del sito pubblico: la pagina che lasci si sfuoca in una
 * luce calda, quella nuova emerge dalla stessa luce. Gli stili sono in site-cinema.css.
 * - I link "classici" del sito (menu, pulsanti) ricaricano la pagina: lì agisce la transizione tra
 *   documenti del browser, attivata da @view-transition solo sulle pagine pubbliche (serve su entrambe).
 * - I link di Next (<Link>) navigano senza ricaricare: lì agisce <ViewTransition> di React.
 * Senza supporto del browser, o con "riduci movimento", la navigazione resta quella di sempre.
 * Fuori dal sito pubblico (amministrazione, area soci, schermi della lotteria…) non cambia nulla.
 */
const PLAIN = /^\/(admin|area-soci|verifica-tessera|q\/|numeri-solidali|anteprima-numeri)/;
const CROSS_DOCUMENT = "@media (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }";

export function PageTransition({ children }: { children: ReactNode }) {
  const path = usePathname() ?? "/";
  if (PLAIN.test(path)) return <>{children}</>;
  return (
    <>
      <style>{CROSS_DOCUMENT}</style>
      {/* La luce della giornata che cambia con la lettura (site-cinema.css). */}
      <div className="day-light" aria-hidden="true" />
      <ViewTransition default="page-light">{children}</ViewTransition>
      <SoundToggle />
    </>
  );
}
