/**
 * Regia dello show dei Numeri Solidali: tempi delle sei fasi e curve di movimento.
 * Tutto è funzione pura del tempo t (secondi sulla timeline intera da 28 s): la scena 3D,
 * le scritte e la colonna sonora leggono gli stessi numeri, così restano sincronizzate
 * anche dopo una pausa, un aggiornamento della pagina o una ripresa a metà.
 *
 * Il numero mostrato NON viene mai scelto qui: arriva dall'esterno (scelta registrata dal sistema).
 */

export const SHOW = {
  /** FASE 1 — The show begins */
  intro: 0,
  logoIn: 0.9,
  logoSweep: 2.0,
  title: 2.5,
  logoOut: 3.55,
  /** FASE 2 — Countdown: 3, 2, 1 */
  countdown: 4,
  countdownStep: 1,
  /** FASE 3 — Il vortice dei numeri */
  vortex: 7,
  vortexPeak: 12.6,
  /** FASE 4 — Suspense */
  suspense: 14,
  spotlight: 14.9,
  detach: 15.3,
  heroArrive: 17.4,
  /** FASE 5 — The big reveal */
  reveal: 18,
  numberSettled: 19.6,
  /** FASE 6 — Gran finale */
  finale: 22,
  frameFormed: 23.6,
  logoBack: 24.1,
  message: 25,
  fadeOut: 27.2,
  end: 28,
} as const;

export type ShowMode = 'full' | 'compact';

/**
 * Tratto di timeline da riprodurre. Con altri numeri in coda lo show salta apertura
 * e conto alla rovescia e accorcia il finale: la coda non si accumula durante l'evento.
 */
export function showRange(mode: ShowMode): { from: number; to: number } {
  return mode === 'compact' ? { from: 9.4, to: 25.8 } : { from: SHOW.intro, to: SHOW.end };
}

export const showDuration = (mode: ShowMode) => {
  const r = showRange(mode);
  return r.to - r.from;
};

export type Phase = 'intro' | 'countdown' | 'vortex' | 'suspense' | 'reveal' | 'finale' | 'done';

export function phaseAt(t: number): Phase {
  if (t < SHOW.countdown) return 'intro';
  if (t < SHOW.vortex) return 'countdown';
  if (t < SHOW.suspense) return 'vortex';
  if (t < SHOW.reveal) return 'suspense';
  if (t < SHOW.finale) return 'reveal';
  if (t < SHOW.end) return 'finale';
  return 'done';
}

/** Cifra del conto alla rovescia visibile al tempo t (3, 2, 1) e tempo locale dentro il suo secondo. */
export function countdownAt(t: number): { digit: 3 | 2 | 1; local: number } | null {
  const k = t - SHOW.countdown;
  if (k < 0 || k >= 3 * SHOW.countdownStep) return null;
  const i = Math.floor(k / SHOW.countdownStep);
  return { digit: (3 - i) as 3 | 2 | 1, local: k - i * SHOW.countdownStep };
}

/** Le due cifre (o una) del numero, con lo zero iniziale come sul tabellone: 7 → "07". */
export function numberDigits(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 90) throw new RangeError('Numero fuori dal tabellone');
  return String(n).padStart(2, '0');
}

/**
 * Casella del numero n nell'immagine delle 90 palline (10 colonne × 9 righe, la riga dei numeri
 * 1–10 in alto). Restituisce lo spostamento uv in basso a sinistra della casella.
 */
export function atlasCell(n: number): { u: number; v: number } {
  numberDigits(n);
  const i = n - 1;
  return { u: (i % 10) / 10, v: 1 - (Math.floor(i / 10) + 1) / 9 };
}

/** Inverso di atlasCell: il numero stampato nella casella che inizia in (u, v). */
export function numberAtCell(u: number, v: number): number {
  const col = Math.round(u * 10);
  const row = Math.round((1 - v) * 9) - 1;
  return row * 10 + col + 1;
}

// --- Curve ------------------------------------------------------------------------------

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** 0 → 1 mentre t va da a a b. */
export const progress = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const smooth = (k: number) => k * k * (3 - 2 * k);
export const easeOutCubic = (k: number) => 1 - Math.pow(1 - k, 3);
export const easeInCubic = (k: number) => k * k * k;
export const easeInOutCubic = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
export const easeOutExpo = (k: number) => (k >= 1 ? 1 : 1 - Math.pow(2, -10 * k));
/** Sovraelongazione per i "pop": supera 1 e torna. */
export const easeOutBack = (k: number, s = 1.70158) => 1 + (s + 1) * Math.pow(k - 1, 3) + s * Math.pow(k - 1, 2);
/** Molla smorzata in forma chiusa: 0 → 1 con rimbalzo, poi ferma. */
export const spring = (t: number, k = 6, w = 10) => (t <= 0 ? 0 : 1 - Math.exp(-k * t) * Math.cos(w * t));
/** Campana: sale tra a e b, scende tra c e d. */
export const window4 = (t: number, a: number, b: number, c: number, d: number) =>
  t <= a || t >= d ? 0 : t < b ? smooth(progress(t, a, b)) : t <= c ? 1 : 1 - smooth(progress(t, c, d));

/**
 * Velocità angolare del vortice (radianti al secondo): parte lenta, accelera fino al picco,
 * poi alle 14 s crolla di colpo (inizio suspense) e quasi si ferma.
 */
export function vortexSpeed(t: number): number {
  if (t < SHOW.vortex - 0.4) return 0;
  if (t < SHOW.suspense) {
    const k = progress(t, SHOW.vortex - 0.4, SHOW.vortexPeak);
    return lerp(0.35, 7.2, easeInCubic(k) * 0.75 + k * 0.25);
  }
  const d = t - SHOW.suspense;
  return 0.12 + 7.08 * Math.exp(-d * 4.2);
}

/** Angolo del vortice: integrale di vortexSpeed (Simpson a passi fissi, deterministico). */
export function vortexAngle(t: number): number {
  const a = SHOW.vortex - 0.4;
  if (t <= a) return 0;
  const steps = Math.max(2, Math.ceil((t - a) * 30) & ~1);
  const h = (t - a) / steps;
  let sum = vortexSpeed(a) + vortexSpeed(t);
  for (let i = 1; i < steps; i++) sum += vortexSpeed(a + i * h) * (i % 2 ? 4 : 2);
  return (sum * h) / 3;
}

/**
 * Intensità della scossa di camera (0-1) al tempo t, come "trauma" che decade:
 * colpi del conto alla rovescia sempre più forti, vibrazione nel vortice, impatto alla rivelazione.
 * Chi la usa la eleva al quadrato, come nella scossa a trauma classica.
 */
export function cameraTrauma(t: number): number {
  let trauma = 0;
  for (let i = 0; i < 3; i++) {
    const d = t - (SHOW.countdown + i * SHOW.countdownStep);
    if (d >= 0) trauma = Math.max(trauma, (0.32 + i * 0.12) * Math.exp(-d * 5));
  }
  if (t > SHOW.vortex && t < SHOW.suspense) trauma = Math.max(trauma, 0.16 * smooth(progress(t, SHOW.vortex, SHOW.vortexPeak)));
  const r = t - SHOW.reveal;
  if (r >= 0) trauma = Math.max(trauma, 0.85 * Math.exp(-r * 3.2));
  return clamp01(trauma);
}

/** Bagliore pieno schermo: un solo lampo forte alla rivelazione, impulsi leggeri nel countdown (≤ 1 al secondo). */
export function flashAt(t: number): number {
  const r = t - SHOW.reveal;
  let f = r >= 0 && r < 1.2 ? Math.exp(-r * 4.5) : 0;
  const c = countdownAt(t);
  if (c) f = Math.max(f, 0.22 * Math.exp(-c.local * 9));
  return clamp01(f);
}

/** Generatore pseudo-casuale con seme: scena e colonna sonora identiche a ogni esecuzione. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Livello generale delle luci: sale nell'apertura, crolla nella suspense, esplode alla rivelazione. */
export function lightLevel(t: number): number {
  const intro = smooth(progress(t, 0.15, 1.6));
  const dim = 1 - 0.72 * smooth(progress(t, SHOW.suspense, SHOW.suspense + 0.45));
  const back = smooth(progress(t, SHOW.reveal - 0.02, SHOW.reveal + 0.25));
  const level = t < SHOW.reveal ? intro * dim : lerp(0.28, 1, back) + 0.45 * Math.exp(-(t - SHOW.reveal) * 2.5);
  return level;
}

/** Numeri che capovolti diventano un altro numero del tabellone (6/9, 68/89…): vanno sottolineati sulle palline. */
export function needsUnderline(n: number): boolean {
  const flip: Record<string, string> = { '0': '0', '1': '1', '6': '9', '8': '8', '9': '6' };
  const s = String(n);
  if (![...s].every(d => d in flip)) return false;
  const rotated = Number([...s].reverse().map(d => flip[d]).join(''));
  return rotated !== n && rotated >= 1 && rotated <= 90;
}
