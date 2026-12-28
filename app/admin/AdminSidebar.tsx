"use client";

import Link from "next/link";
import type { AssociationRole } from "../../lib/accounting";

type Section = "home" | "register" | "fundraising" | "receipts" | "annual" | "fiscal" | "whatsapp" | "requests" | "contents" | "stories" | "events" | "volunteers" | "members" | "audit";
export type IconName = "home" | "wallet" | "heart" | "receipt" | "users" | "clipboard" | "chat" | "file" | "book" | "usercheck" | "shield" | "history" | "ideas" | "calendar" | "external" | "screen" | "close" | "story" | "menu" | "plus" | "minus" | "arrow";

/** Icone a tratto, 18px con tratto 1,5: un solo set in tutto il gestionale. */
export function NavIcon({ name, size = 18 }: { name: IconName; size?: number }) {
 const shapes: Record<IconName, React.ReactNode> = {
  home: <><path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9v11.5h13V9"/><path d="M10 20.5v-6h4v6"/></>,
  wallet: <><rect x="3" y="5.5" width="18" height="14" rx="2.5"/><path d="M3 10h18"/><path d="M16 15h2"/></>,
  heart: <path d="M20.5 9.2c0 4.6-8.5 10.3-8.5 10.3S3.5 13.8 3.5 9.2A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.5 2.2Z"/>,
  receipt: <><path d="M6 3h12v18l-2.5-1.6L13 21l-2.5-1.6L8 21l-2-1.3V3Z"/><path d="M9 8h6M9 12h6M9 16h3"/></>,
  users: <><circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16.5 5a3 3 0 0 1 0 6M18 14.2A5.5 5.5 0 0 1 21 19.5"/></>,
  clipboard: <><rect x="5" y="4.5" width="14" height="16.5" rx="2"/><path d="M9 4.5V3h6v1.5M9 11h6M9 15h4"/></>,
  chat: <><path d="M4 5h16v11.5H9.5L5 20V5Z"/><path d="M8 9.5h8M8 12.5h5"/></>,
  file: <><path d="M6.5 3h8l4 4v14h-12Z"/><path d="M14.5 3v4h4M9.5 12h6M9.5 16h6"/></>,
  book: <><path d="M12 6.5C9.5 5 7 4.8 3.5 5.2v13.6C7 18.4 9.5 18.6 12 20c2.5-1.4 5-1.6 8.5-1.2V5.2C17 4.8 14.5 5 12 6.5Z"/><path d="M12 6.5V20"/></>,
  usercheck: <><circle cx="9" cy="7.5" r="3.2"/><path d="M3 20a6 6 0 0 1 9.5-4.9"/><path d="m15 18 2 2 4-4.5"/></>,
  shield: <><path d="M12 3 19.5 6v5.5c0 4.6-3.3 7.7-7.5 9.5-4.2-1.8-7.5-4.9-7.5-9.5V6Z"/><path d="m9 12 2 2 4-4"/></>,
  history: <><path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3.5 4v4.5H8M12 7.5V12l3 2"/></>,
  ideas: <><path d="M9.5 18h5M10.5 21h3"/><path d="M8.5 14.5C6.8 13.3 6 11.7 6 9.8a6 6 0 1 1 12 0c0 1.9-.8 3.5-2.5 4.7L15 16H9Z"/></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M8 3v4M16 3v4M3.5 10h17"/></>,
  story: <><path d="M5 4.5h10.5A3.5 3.5 0 0 1 19 8v11.5H8.5A3.5 3.5 0 0 1 5 16Z"/><path d="M9 9h6M9 12.5h4"/></>,
  external: <><path d="M14 4h6v6M20 4l-8.5 8.5"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></>,
  screen: <><rect x="3" y="4.5" width="18" height="12.5" rx="2"/><path d="M8.5 20.5h7M12 17v3.5"/></>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  menu: <path d="M4 7h16M4 12h16M4 17h16"/>,
  plus: <path d="M12 5v14M5 12h14"/>,
  minus: <path d="M5 12h14"/>,
  arrow: <path d="M5 12h14m-5-5 5 5-5 5"/>,
 };
 return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{shapes[name]}</svg>;
}

function SideButton({ id, label, icon, badge, tab, onSelect }: { id: Section; label: string; icon: IconName; badge?: number; tab: string; onSelect: (id: Section) => void }) {
 return <button type="button" className="admin-side-item" aria-current={tab === id ? "page" : undefined} onClick={() => onSelect(id)}>
  <span className="admin-side-icon"><NavIcon name={icon}/></span>
  <span className="admin-side-label">{label}</span>
  {badge !== undefined && badge > 0 && <span className="admin-side-count" aria-label={badge + " richieste in attesa"}>{badge}</span>}
 </button>;
}

/** Sezioni che vivono in una pagina propria: stesso aspetto, con un segno discreto per il cambio di pagina. */
function SideLink({ href, label, icon, onDismiss }: { href: string; label: string; icon: IconName; onDismiss: () => void }) {
 return <Link className="admin-side-item" href={href} onClick={onDismiss}>
  <span className="admin-side-icon"><NavIcon name={icon}/></span><span className="admin-side-label">{label}</span>
  <span className="admin-side-link-mark" aria-hidden="true"><NavIcon name="arrow" size={14}/></span>
 </Link>;
}

/** Schermo pubblico: si apre in un'altra scheda, così il gestionale resta aperto per annunciare i numeri. */
function SideScreenLink({ href, label, onDismiss }: { href: string; label: string; onDismiss: () => void }) {
 return <a className="admin-side-item" href={href} target="_blank" rel="noopener noreferrer" onClick={onDismiss} aria-label={label + " (si apre in una nuova scheda)"}>
  <span className="admin-side-icon"><NavIcon name="screen"/></span><span className="admin-side-label">{label}</span>
  <span className="admin-side-link-mark" aria-hidden="true"><NavIcon name="external" size={14}/></span>
 </a>;
}

/** Un gruppo compare solo se contiene almeno una voce autorizzata. */
function Group({ label, children }: { label?: string; children: React.ReactNode }) {
 const items = (Array.isArray(children) ? children : [children]).filter(Boolean);
 if (!items.length) return null;
 return <div className="admin-side-group">
  {label && <p className="admin-side-group-label">{label}</p>}
  {items}
 </div>;
}

export function AdminSidebar({
 tab, onNavigate, role, psychologist, canWrite, whatsappAllowed, pending, mobileOpen, onDismiss,
}: {
 tab: string;
 onNavigate: (next: Section) => void;
 role: AssociationRole;
 psychologist: boolean;
 canWrite: boolean;
 whatsappAllowed: boolean;
 pending: number;
 mobileOpen: boolean;
 onDismiss: () => void;
}) {
 // Visibilità invariate: ogni voce compare solo per i ruoli che il server autorizza.
 const owner = role === "owner";
 const canManageBooks = owner || role === "president" || role === "accountant";
 const select = (name: Section) => { onDismiss(); onNavigate(name); };
 return <>
  {mobileOpen && <button type="button" className="admin-side-backdrop" aria-label="Chiudi menu di navigazione" onClick={onDismiss}/>}
  <aside className={"admin-sidebar" + (mobileOpen ? " is-open" : "")} id="admin-site-navigation" aria-label="Navigazione area riservata">
   <div className="admin-sidebar-head">
    <span className="admin-sidebar-title">Sezioni</span>
    <button type="button" className="admin-sidebar-close" onClick={onDismiss} aria-label="Chiudi menu"><NavIcon name="close"/></button>
   </div>
   <nav aria-label="Sezioni dell'amministrazione" className="admin-sidebar-navigation">
    <Group>
     <SideButton tab={tab} onSelect={select} id="home" label="Dashboard" icon="home"/>
    </Group>
    <Group label="Contabilità">
     <SideButton tab={tab} onSelect={select} id="register" label="Contabilità" icon="wallet"/>
     <SideButton tab={tab} onSelect={select} id="fundraising" label="Raccolte fondi" icon="heart"/>
     {canWrite && <SideButton tab={tab} onSelect={select} id="receipts" label="Ricevute" icon="receipt"/>}
     {canWrite && <SideButton tab={tab} onSelect={select} id="annual" label="Bilancio annuale" icon="book"/>}
     {canWrite && <SideButton tab={tab} onSelect={select} id="fiscal" label="Adempimenti fiscali" icon="file"/>}
    </Group>
    <Group label="Numeri Solidali">
     {canWrite && <SideLink onDismiss={onDismiss} href="/admin/card-spesa-solidale" label="Scegli i numeri" icon="heart"/>}
     {canWrite && <SideScreenLink onDismiss={onDismiss} href="/numeri-solidali/schermo-card-spesa?attesa=1" label="Schermo e pre-show"/>}
    </Group>
    <Group label="Vita associativa">
     {canManageBooks && <SideLink onDismiss={onDismiss} href="/admin/libri-sociali" label="Libri sociali" icon="book"/>}
     {owner && <SideButton tab={tab} onSelect={select} id="events" label="Appuntamenti" icon="calendar"/>}
     {owner && <SideButton tab={tab} onSelect={select} id="volunteers" label="Candidature volontari" icon="users"/>}
     {owner && <SideLink onDismiss={onDismiss} href="/admin/partecipazioni" label="Idee delle famiglie" icon="ideas"/>}
     {(owner || psychologist) && <SideLink onDismiss={onDismiss} href="/admin/questionari" label="Questionari" icon="clipboard"/>}
    </Group>
    <Group label="Sito e comunicazione">
     {owner && <SideButton tab={tab} onSelect={select} id="contents" label="Contenuti del sito" icon="file"/>}
     {owner && <SideButton tab={tab} onSelect={select} id="stories" label="Storie delle famiglie" icon="story"/>}
     {whatsappAllowed && <SideButton tab={tab} onSelect={select} id="whatsapp" label="WhatsApp" icon="chat"/>}
    </Group>
    <Group label="Accessi e controllo">
     {owner && <SideButton tab={tab} onSelect={select} id="requests" label="Richieste di accesso" icon="usercheck" badge={pending}/>}
     {owner && <SideButton tab={tab} onSelect={select} id="members" label="Utenti e permessi" icon="shield"/>}
     {owner && <SideButton tab={tab} onSelect={select} id="audit" label="Storico operazioni" icon="history"/>}
    </Group>
   </nav>
   <div className="admin-sidebar-footer">
    <Link href="/" className="admin-sidebar-website" onClick={onDismiss}><NavIcon name="external" size={16}/> Vai al sito</Link>
   </div>
  </aside>
 </>;
}
