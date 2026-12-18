import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { CSSProperties } from "react";

/**
 * Il finale della homepage: i pezzi del logo (le due figure, il bambino, il cuore, la scritta, l'arco)
 * arrivano da punti diversi e si uniscono mentre scorri; quando il disegno è completo lascia il posto
 * al logo ufficiale (con lo slogan). È la stessa chiusura dei Reel di Insieme Oltre.
 * I pezzi vengono dal disegno vettoriale del logo 3D (public/insieme-oltre-logo-3d.svg), con i loro colori.
 * Gli stili e i tempi sono in home-cinema.css: senza scorrimento animato o con "riduci movimento"
 * questo disegno non si vede e resta solo il logo ufficiale.
 */
type Piece = { role: string; fill: string; d: string };

let cache: { viewBox: string; pieces: Piece[] } | null = null;

function readLogo() {
  if (cache) return cache;
  const svg = readFileSync(join(process.cwd(), "public", "insieme-oltre-logo-3d.svg"), "utf8");
  const viewBox = /viewBox="([^"]+)"/.exec(svg)?.[1] ?? "0 0 600 460";
  const pieces = [...svg.matchAll(/<path data-role="([a-z]+)" fill="(#[0-9A-Fa-f]{3,8})" d="([^"]+)"/g)].map((m) => ({
    role: m[1],
    fill: m[2],
    d: m[3],
  }));
  cache = { viewBox, pieces };
  return cache;
}

// Da dove arriva ogni tipo di pezzo (unità del disegno: il logo è largo circa 590).
const FROM: Record<string, (i: number, n: number) => [number, number, number]> = {
  figure: (i) => [(i % 2 ? 1 : -1) * (260 + i * 30), -120 + i * 30, (i % 2 ? 1 : -1) * 28],
  child: (i) => [0, 260 + i * 40, i % 2 ? 14 : -14],
  word: (i, n) => [(i - n / 2) * 34, 200 + (i % 3) * 30, (i % 2 ? 1 : -1) * 18],
  swoosh: () => [-320, 0, 0],
};

export function LogoCompose() {
  const { viewBox, pieces } = readLogo();
  if (!pieces.length) return null;
  const counters: Record<string, number> = {};
  const totals: Record<string, number> = {};
  for (const p of pieces) totals[p.role] = (totals[p.role] ?? 0) + 1;

  return (
    <svg className="logo-compose" viewBox={viewBox} aria-hidden="true" focusable="false">
      {pieces.map((p, index) => {
        const i = (counters[p.role] = (counters[p.role] ?? -1) + 1);
        const [dx, dy, r] = (FROM[p.role] ?? FROM.word)(i, totals[p.role]);
        return (
          <path
            key={index}
            className={`lc-piece lc-${p.role}`}
            fill={p.fill}
            d={p.d}
            style={{ "--dx": `${dx}px`, "--dy": `${dy}px`, "--r": `${r}deg` } as CSSProperties}
          />
        );
      })}
    </svg>
  );
}
