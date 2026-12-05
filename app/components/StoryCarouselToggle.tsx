"use client";

import { useState } from "react";

/**
 * Il carosello delle storie scorre da solo: WCAG 2.2.2 chiede un comando per fermarlo,
 * valido anche su touch (la pausa al passaggio del mouse non basta).
 */
export function StoryCarouselToggle({ targetId }: { targetId: string }) {
  const [paused, setPaused] = useState(false);

  function toggle() {
    const next = !paused;
    setPaused(next);
    document.getElementById(targetId)?.toggleAttribute("data-paused", next);
  }

  return (
    <button type="button" className="carousel-toggle" aria-controls={targetId} aria-pressed={paused} onClick={toggle}>
      <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        {paused
          ? <path d="M5 3.5v9l7-4.5-7-4.5Z" fill="currentColor" />
          : <path d="M5.5 3.5v9M10.5 3.5v9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />}
      </svg>
      <span>{paused ? "Riprendi lo scorrimento" : "Ferma lo scorrimento"}</span>
    </button>
  );
}
