import type { CSSProperties } from "react";

/**
 * Il filo di lucine delle locandine di Insieme Oltre: la stessa festa dei social, sul sito.
 * Solo decorazione (aria-hidden). Il filo si allunga con lo schermo, le lampadine restano tonde.
 * Le luci si accendono una volta all'ingresso e poi restano ferme (nessun movimento oltre
 * i 5 secondi, WCAG 2.2.2); con movimento ridotto sono già accese.
 */
const COLORS = ["var(--logo-gold)", "var(--logo-coral)", "#a9d0a2", "#fff1cf"];

export function Garland({ bulbs = 16, className = "" }: { bulbs?: number; className?: string }) {
  return (
    <div className={`garland ${className}`} aria-hidden="true">
      <svg viewBox="0 0 1000 40" preserveAspectRatio="none" focusable="false">
        <path d="M0 4 Q250 64 500 4 Q750 64 1000 4" />
      </svg>
      {Array.from({ length: bulbs }, (_, i) => {
        const t = (i + 0.5) / bulbs;
        const local = (t * 2) % 1;
        // Stessa curva del filo: quadratica con il controllo a metà festone, picco 34 su 40.
        const y = 4 + 120 * local * (1 - local);
        return (
          <span key={i} className="garland-bulb"
            style={{ left: `${t * 100}%`, top: `${(y / 40) * 100}%`, "--bulb": COLORS[i % COLORS.length], "--i": i } as CSSProperties} />
        );
      })}
    </div>
  );
}
