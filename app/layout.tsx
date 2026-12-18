import type { Metadata } from "next";
import { Atkinson_Hyperlegible_Next, Newsreader } from "next/font/google";
import { homeDescription, homeSocialDescription, homeSocialTitle, homeTitle, socialMetadata } from "../lib/seo";
import { siteUrl } from "../lib/siteUrl";
import "./globals.css";
import "./logo-fix.css";
import "./music-experience.css";
import "./site-cinema.css";
import { PageTransition } from "./components/PageTransition";

// Font self-hosted da next/font: nessuna richiesta a servizi esterni durante la navigazione.
// Newsreader per i titoli (editoriale, caldo, con un corsivo vero); Atkinson Hyperlegible Next per i testi,
// disegnato per chi ha difficoltà di lettura: lettere che non si confondono tra loro.
const display = Newsreader({
  subsets: ["latin"],
  style: ["normal", "italic"],
  // Senza l'asse "opsz": i file scendono di circa metà e la differenza a schermo è minima.
  variable: "--font-display",
  display: "swap",
  // Niente preload: su rete lenta il logo dell'hero (LCP) arriva prima; il testo appare subito col font di riserva.
  preload: false,
});
const body = Atkinson_Hyperlegible_Next({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
  preload: false,
});

// Il canonical sta nelle singole pagine: qui verrebbe ereditato anche da /admin e dalle 404.
export const metadata: Metadata = {
  title: homeTitle,
  description: homeDescription,
  metadataBase: new URL(siteUrl),
  ...socialMetadata({ title: homeSocialTitle, description: homeSocialDescription }),
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // La homepage aggiunge a <html> la classe delle animazioni d'ingresso prima che React parta (vedi ScrollReveal).
    <html lang="it" className={`${display.variable} ${body.variable}`} suppressHydrationWarning>
      <body><PageTransition>{children}</PageTransition></body>
    </html>
  );
}
