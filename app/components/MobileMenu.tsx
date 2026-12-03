"use client";

import { useEffect, useId, useRef, useState } from "react";

export type MenuLink = { href: string; label: string };

/**
 * Menù per telefono e tablet (sotto i 980px la barra di navigazione è nascosta).
 * Pulsante ☰ nella testata che apre un pannello con tutte le sezioni.
 */
export function MobileMenu({ links, cta }: { links: MenuLink[]; cta?: MenuLink }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panelRef.current?.contains(t) && !buttonRef.current?.contains(t)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    document.documentElement.classList.add("menu-open");
    panelRef.current?.querySelector("a")?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
      document.documentElement.classList.remove("menu-open");
    };
  }, [open]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="menu-toggle"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? "Chiudi il menù" : "Apri il menù"}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="menu-toggle-bars" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
      </button>
      <div
        ref={panelRef}
        id={panelId}
        className="mobile-menu"
        data-open={open || undefined}
        hidden={!open}
      >
        <nav aria-label="Menù">
          {links.map((l) => (
            <a key={l.href} href={l.href} onClick={() => setOpen(false)}>
              {l.label}
            </a>
          ))}
        </nav>
        {cta ? (
          <a className="mobile-menu-cta" href={cta.href} onClick={() => setOpen(false)}>
            {cta.label} <span aria-hidden="true">→</span>
          </a>
        ) : null}
      </div>
    </>
  );
}
