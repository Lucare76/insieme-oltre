import { SocialLinks } from "./components/SocialLinks";
import { WhatsAppCta } from "./components/WhatsAppCta";
import { CopyIbanButton } from "./components/CopyIbanButton";
import { LazyContactForm } from "./components/LazyContactForm";
import { Logo3D } from "./components/Logo3D";
import { Group3D } from "./components/Group3D";
import { MobileMenu, type MenuLink } from "./components/MobileMenu";
import "./mobile-menu.css";

import "./group-3d.css";
import { contactNotice } from "../lib/legal";
import { contactMailConfig } from "../lib/contactMail";
import "./contact-form.css";
import { LegalLinks } from "./components/LegalLinks";
import { InstitutionalLine } from "./components/InstitutionalLine";
import { REVEAL_BOOT_SCRIPT, ScrollReveal } from "./components/ScrollReveal";
import { StoryCard, storyRowStyle } from "./components/StoryCard";
import { EventCard } from "./components/EventCard";
import { getAssociationEvents, splitEvents } from "../lib/events";
import "./events.css";
import { LazyMusicExperience } from "./components/LazyMusicExperience";
import { childAccent, isPublished, PHOTO_PATTERN, type ChildStory } from "../lib/children";
import { photoMoments } from "../lib/musicTimeline";
import { getHomeContent } from "../lib/siteContent";
import { homeSocialDescription, homeSocialTitle, organizationJsonLd, socialMetadata } from "../lib/seo";
import type { Metadata } from "next";
import { existsSync } from "node:fs";
import { join } from "node:path";
import Image, { getImageProps } from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";

const NAV_LINKS: MenuLink[] = [
  { href: "#siamo-noi", label: "Siamo noi" },
  { href: "#manifesto", label: "Chi siamo" },
  { href: "#cosa-facciamo", label: "Cosa facciamo" },
  { href: "/appuntamenti", label: "Appuntamenti" },
  { href: "/domande-famiglie", label: "Per le famiglie" },
  { href: "#storie", label: "Storie" },
  { href: "#futuro", label: "Il futuro" },
  { href: "#sostienici", label: "Sostienici" },
];
import "./home-motion.css";

const logoTopSrc = "/insieme-oltre-logo-top.png";
const logoFullSrc = "/insieme-oltre-logo.png";
const heroLogoSizes = "(max-width: 620px) 88vw, (max-width: 980px) 84vw, 42vw";
const { props: heroLogoProps } = getImageProps({
  src: logoTopSrc, alt: "", width: 1448, height: 1086, sizes: heroLogoSizes,
});

/** Al massimo una foto per bambino e solo quante ne servono alla canzone: le foto restano facoltative. */
function musicPhotos(children: ChildStory[]) {
  return children
    .map((child) => child.photos.find((photo) => PHOTO_PATTERN.test(photo) && existsSync(join(process.cwd(), "public", photo.slice(1)))))
    .filter((photo): photo is string => Boolean(photo))
    .slice(0, photoMoments.length);
}

/** Ritardo dell'animazione d'ingresso (vedi ScrollReveal). */
const delay = (ms: number) => ({ "--reveal-delay": `${ms}ms` }) as CSSProperties;

function HeartLine() {
  return (
    <svg className="heart-line" viewBox="0 0 160 70" aria-hidden="true" data-reveal="fade" style={delay(300)}>
      <path pathLength={1} d="M4 42C31 47 46 43 61 31c9-8 12-22 4-26-9-5-19 3-16 13 4 13 25 21 44 20 21-1 37-9 63-29" />
    </svg>
  );
}

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  ...socialMetadata({ title: homeSocialTitle, description: homeSocialDescription, path: "/" }),
};

export default async function Home() {
  const [content, events] = await Promise.all([getHomeContent(), getAssociationEvents()]);
  const children = content.children.filter((child) => child.name.trim());
  const nextEvent = splitEvents(events).upcoming[0];

  return (
    <main>
      {/* On mobile the LCP is the title; reserve logo preload priority for the desktop hero. */}
      <link rel="preload" as="image" media="(min-width: 761px)"
        imageSrcSet={heroLogoProps.srcSet} imageSizes={heroLogoProps.sizes} fetchPriority="high" />
      {/* Prima di disegnare la pagina: attiva le animazioni d'ingresso solo se possono partire davvero. */}
      <script dangerouslySetInnerHTML={{ __html: REVEAL_BOOT_SCRIPT }} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd).replace(/</g, "\\u003c") }}
      />
      <ScrollReveal />
      <header className="site-header">
        <a className="brand" href="#top" aria-label="Insieme Oltre, torna all'inizio">
          <span className="brand-dot" aria-hidden="true">♥</span>
          <span>Insieme <em>Oltre</em></span>
        </a>
        <nav aria-label="Navigazione principale">
          {NAV_LINKS.map((l) => (
            <a key={l.href} href={l.href}>{l.label}</a>
          ))}
        </nav>
        <a className="header-cta" href="#unisciti">{content.nav.cta}</a>
        <MobileMenu links={NAV_LINKS} cta={{ href: "#unisciti", label: content.nav.cta }} />
      </header>

      <section className="hero" id="top">
        <div className="hero-noise" aria-hidden="true" />
        <div className="hero-copy">
          <p className="eyebrow" data-reveal="fade-up">{content.hero.eyebrow}</p>
          <h1 data-reveal="title" style={delay(120)}>
            {content.hero.titleLine1}
            <span>{content.hero.titleLine2}</span>
          </h1>
          <p className="hero-lead" data-reveal="fade-up" style={delay(320)}>{content.hero.lead}</p>
          <div className="hero-actions" data-reveal="fade-up" style={delay(460)}>
            <a className="button button-primary" href="#manifesto">{content.hero.primaryCta} <span>→</span></a>
            <a className="button button-ghost" href="#storie">{content.hero.secondaryCta}</a>
          </div>
          <div className="hand-note" data-reveal="fade-up" style={delay(600)}>{content.hero.note}</div>
        </div>

        <div className="hero-art" aria-hidden="true">
          <div className="sun-orbit orbit-one" />
          <div className="sun-orbit orbit-two" />
          <div className="portrait-halo logo-frame">
            <Logo3D>
              <Image
                className="hero-logo-img"
                src={logoTopSrc}
                alt=""
                width="1448"
                height="1086"
                sizes={heroLogoSizes}
                loading="eager"
                fetchPriority="high"
              />
            </Logo3D>
          </div>
          <div className="hero-whisper">
            {content.hero.whisperLine1}<br/>{content.hero.whisperLine2}<br/><strong>{content.hero.whisperStrong}</strong>
          </div>
        </div>

        <a className="scroll-cue" href="#manifesto" aria-label="Scorri alla sezione successiva">
          <span>scorri</span><i>↓</i>
        </a>
      </section>

      <section className="group-photo section" id="siamo-noi" aria-labelledby="group-title">
        <div className="group-photo-head" data-reveal="fade-up">
          <p className="section-kicker">Insieme Oltre</p>
          <h2 id="group-title">Siamo noi. <em>Tutti insieme.</em></h2>
          <p className="group-photo-hint">Tocca qualcuno per salutarlo.</p>
        </div>
        <Group3D />
      </section>

      <section className="emotional-opening section" aria-label="Il senso di Insieme Oltre">
        <div className="emotional-opening-inner">
          <p className="section-kicker" data-reveal="fade-up">{content.emotionalOpening.kicker}</p>
          <h2 data-reveal="title" style={delay(120)}>{content.emotionalOpening.titleLine1}<br/><em>{content.emotionalOpening.titleLine2}</em></h2>
          <div className="emotional-opening-copy" data-reveal-stagger>
            {content.emotionalOpening.paragraphs.map((paragraph, index) => (
              <p key={index} data-reveal="fade-up" style={delay(300)}>{paragraph}</p>
            ))}
          </div>
        </div>
      </section>

      <section className="manifesto section" id="manifesto">
        <div className="section-kicker" data-reveal="fade-up">{content.manifesto.kicker}</div>
        <div className="manifesto-grid">
          <h2 data-reveal="fade-left" style={delay(100)}>{content.manifesto.titleLine1}<br/><em>{content.manifesto.titleLine2}</em></h2>
          <div className="manifesto-text" data-reveal-stagger>
            {content.manifesto.paragraphs.map((paragraph) => (
              <p key={paragraph} data-reveal="fade-right" style={delay(220)}>{paragraph}</p>
            ))}
            <HeartLine />
          </div>
        </div>
      </section>

      <section className="pillars section" id="cosa-facciamo">
        <div className="section-heading">
          <div data-reveal="fade-up">
            <p className="section-kicker">{content.pillars.kicker}</p>
            <h2>{content.pillars.titleLine1}<br/>{content.pillars.titleLine2}</h2>
          </div>
          <p className="section-intro" data-reveal="fade-up" style={delay(150)}>{content.pillars.intro}</p>
        </div>
        <div className="pillar-grid" data-reveal-stagger>
          {content.pillars.items.map((pillar) => (
            <article className="pillar-card" key={pillar.title} data-reveal="scale">
              <span className="pillar-number">{pillar.number}</span>
              <h3>{pillar.title}</h3>
              <p>{pillar.text}</p>
              <span className="card-arrow" aria-hidden="true">↗</span>
            </article>
          ))}
        </div>
        <p style={{ textAlign: "center", marginTop: 38 }}>
          <a className="button button-primary" href="/partecipa">Scopri le proposte e scegli con noi <span aria-hidden="true">→</span></a>
        </p>
      </section>

      {nextEvent && <section className="events-section section" id="appuntamenti" aria-labelledby="events-home-title">
        <div className="events-section-inner">
          <div className="events-heading" data-reveal="fade-up">
            <div>
              <p className="section-kicker">Ci vediamo presto</p>
              <h2 id="events-home-title">I nostri appuntamenti</h2>
            </div>
            <Link href="/appuntamenti">Tutti gli appuntamenti →</Link>
          </div>
          <div data-reveal="fade-up" style={delay(150)}>
            <EventCard event={nextEvent} compact />
          </div>
        </div>
      </section>}

      <section className="stories section" id="storie" aria-labelledby="stories-title">
        <div className="stories-title-wrap" data-reveal="fade-up">
          <p className="section-kicker">{content.stories.kicker}</p>
          <h2 id="stories-title">{content.stories.titleLine1}<br/>{content.stories.titleLine2}</h2>
        </div>
        <div className="story-window" aria-label="Storie delle persone dell’associazione"
          style={{ ...storyRowStyle(children), ...delay(200) }} data-reveal="fade-up">
          <div className="story-track" style={{ animationDuration: `${Math.max(45, children.length * 8)}s` }}>
            {[false, true].map((duplicate) => (
              <div className="story-row" key={String(duplicate)} aria-hidden={duplicate || undefined}>
                {children.map((child, index) => (
                  <StoryCard key={child.id} child={child} accent={childAccent(index)} duplicate={duplicate} />
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="music-threshold" aria-hidden="true" data-reveal="fade">
        <span className="music-threshold-line" />
        <span className="music-threshold-star">✦</span>
      </div>

      <LazyMusicExperience
        names={children.map((child) => ({
          id: child.id,
          name: child.name.trim(),
          href: isPublished(child) ? `/storie/${child.slug}` : null,
        }))}
        photos={musicPhotos(children)}
        slogan={content.footer.slogan}
        storiesHref="#storie"
        joinHref="#unisciti"
      />

      <section className="numbers" id="futuro">
        <div className="numbers-inner">
          <div className="numbers-big" aria-label={content.numbers.label} data-reveal="impact">
            <span>46</span><i>o</i><span>47</span>
          </div>
          <div className="numbers-copy" data-reveal="fade-up" style={delay(300)}>
            <h2>{content.numbers.titleLine1}<br/><em>{content.numbers.titleLine2}</em></h2>
            <p>{content.numbers.text}</p>
          </div>
        </div>
      </section>

      <section className="promise section">
        <p className="section-kicker" data-reveal="fade">{content.promise.kicker}</p>
        <h2>
          <span className="promise-line" data-reveal="fade-up" style={delay(100)}>{content.promise.titleLine1}</span>
          <span className="promise-line" data-reveal="fade-up" style={delay(260)}>{content.promise.titleLine2}</span>
          <span className="promise-accent" data-reveal="accent" style={delay(520)}>{content.promise.accent}</span>
        </h2>
        <p className="promise-note" data-reveal="fade" style={delay(300)}>{content.promise.note}</p>
      </section>

      <section className="support section" id="sostienici" aria-labelledby="support-title">
        <div className="support-inner">
          <div className="support-copy-block" data-reveal="fade-up">
            <p className="section-kicker">Sostienici</p>
            <h2 id="support-title">Un gesto concreto.<br/><em>Per andare oltre.</em></h2>
            <p>Puoi sostenere le attività di Insieme Oltre con un bonifico. Ogni contributo ci aiuta a costruire occasioni, relazioni e progetti sul territorio.</p>
          </div>
          <div className="support-card" data-reveal="fade-up" style={delay(150)}>
            <div className="support-row"><span>Intestatario</span><strong>Insieme Oltre ODV</strong></div>
            <div className="support-row"><span>Banca</span><strong>UniCredit</strong></div>
            <div className="support-row support-iban-row">
              <span>IBAN</span>
              <strong className="support-iban">IT76N0200839932000107493053</strong>
            </div>
            <div className="support-actions">
              <CopyIbanButton />
            </div>
            <p className="support-causale"><span>Causale consigliata</span><strong>Erogazione liberale – Insieme Oltre ODV</strong></p>
          </div>
        </div>
      </section>

      <section className="join section" id="unisciti" aria-labelledby="contact-title">
        <div className="join-symbol logo-frame-end" data-reveal="scale">
          <Image
            className="official-logo"
            src={logoFullSrc}
            alt="Insieme Oltre — L’amore non si misura in cromosomi"
            width="1448"
            height="1086"
            sizes="(max-width: 620px) 76vw, (max-width: 980px) 72vw, 36vw"
          />
        </div>
        <div className="join-copy" data-reveal-stagger>
          <p className="section-kicker" data-reveal="fade-up" style={delay(250)}>{content.join.kicker}</p>
          <h2 id="contact-title" data-reveal="fade-up" style={delay(250)}>Parla con noi</h2>
          <p className="join-future" data-reveal="fade-up" style={delay(250)}>Il futuro non si aspetta.<br/><em>Si costruisce insieme.</em></p>
          <p data-reveal="fade-up" style={delay(250)}>Se sei una famiglia, vuoi darci una mano o hai un’idea da costruire insieme, scrivici. Ti ricontatteremo per conoscerci e capire insieme il prossimo passo.</p>
          <div data-reveal="fade-up" style={delay(350)}>
            <LazyContactForm available={contactNotice.published && Boolean(contactMailConfig())} privacyHref={contactNotice.href} />
          </div>
          <p className="contact-direct" data-reveal="fade-up" style={delay(350)}>
            Preferisci scriverci direttamente? Puoi farlo via email.<br/>
            <a href="mailto:info@insiemeoltreischia.it">info@insiemeoltreischia.it</a>
          </p>
        </div>
      </section>

      <WhatsAppCta />
      <footer>
        <div className="footer-brand">
          <span>Insieme <em>Oltre</em></span>
          <small>{content.footer.slogan}</small>
          <SocialLinks />
          <LegalLinks className="footer-legal" />
          <InstitutionalLine className="footer-institutional" />
          <a href="/admin">Area soci</a>
        </div>
        <p>{content.footer.note}</p>
        <a href="#top">{content.footer.backTop}</a>
      </footer>
    </main>
  );
}



