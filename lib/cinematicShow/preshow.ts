/**
 * Regia del pre-show dei Numeri Solidali: un ciclo di 40 secondi in quattro atti, ripetuto all'infinito.
 *
 *   ATTO I   (0–12 s)   La luce si accende: la navata si illumina, il logo emerge, il titolo.
 *   ATTO II  (12–23 s)  L'arena prende vita: la camera attraversa gli archi, le 90 palline formano un globo.
 *   ATTO III (23–36 s)  La magia dell'attesa: le palline diventano un cuore che batte, poi il vortice.
 *   ATTO IV  (36–40 s)  Ritorno: la camera indietreggia e le luci tornano al crepuscolo dell'inizio.
 *
 * Ogni curva è periodica (valore e velocità coincidono a 0 e a 40 s): il ciclo non ha un punto di
 * giunzione. Scena 3D, versione 2D, scritte e musica leggono gli stessi tempi da qui.
 *
 * Nessun numero viene scelto o messo in evidenza: le novanta palline sono sempre tutte presenti e uguali.
 */
import { clamp01, easeInOutCubic, lerp, progress, rng, smooth, window4 } from './timeline.ts';

export const PRESHOW = {
  loop: 40,
  /** 72 battute al minuto: 48 battiti, 12 misure da 4 in un ciclo. */
  beat: 40 / 48,
  bar: 40 / 12,
  /** Dall'arrivo del numero all'inizio dello show: le luci convergono al centro. */
  gather: 1.7,
  /** Dissolvenza incrociata tra pre-show e show, in entrambe le direzioni. */
  crossfade: 1.1,
} as const;

/** Scritte: una sola alla volta, con pause per lasciare spazio alle immagini. */
export const CAPTIONS = {
  title: [4.4, 10.6],
  one: [14.4, 21.6],
  two: [24.6, 29.9],
  three: [31.2, 37.2],
} as const;
export type CaptionId = keyof typeof CAPTIONS;

export function captionAt(u: number): CaptionId | null {
  for (const id of Object.keys(CAPTIONS) as CaptionId[]) if (u >= CAPTIONS[id][0] && u < CAPTIONS[id][1]) return id;
  return null;
}

export const loopTime = (t: number) => ((t % PRESHOW.loop) + PRESHOW.loop) % PRESHOW.loop;

/**
 * Curva periodica per fotogrammi chiave [secondo, valore]: cubica con velocità continua, senza
 * sovraelongazioni (ai massimi e ai minimi la velocità è zero, quindi la camera frena da sola).
 */
export function track(keys: readonly (readonly [number, number])[]): (u: number) => number {
  const n = keys.length;
  const L = PRESHOW.loop;
  const at = (i: number) => {
    const k = ((i % n) + n) % n;
    return [keys[k][0] + Math.floor(i / n) * L, keys[k][1]] as const;
  };
  const slope = keys.map((_, i) => {
    const [t0, v0] = at(i - 1), [t1, v1] = at(i), [t2, v2] = at(i + 1);
    const a = (v1 - v0) / (t1 - t0), b = (v2 - v1) / (t2 - t1);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (time: number) => {
    const u = loopTime(time);
    let i = n - 1;
    while (i >= 0 && keys[i][0] > u) i--;
    const [t0, v0] = at(i), [t1, v1] = at(i + 1);
    const h = t1 - t0, s = (u - t0) / h, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * v0 + (s3 - 2 * s2 + s) * h * slope[((i % n) + n) % n]
      + (3 * s2 - 2 * s3) * v1 + (s3 - s2) * h * slope[(i + 1) % n];
  };
}

/** Finestra periodica (sale a–b, scende c–d) dentro il ciclo. */
const win = (u: number, a: number, b: number, c: number, d: number) => window4(loopTime(u), a, b, c, d);

const light = track([[0, 0.36], [3, 0.5], [8, 0.8], [14, 1], [21, 0.95], [25, 0.78], [29.5, 0.85], [34, 1.12], [38, 0.5]]);
const nave = track([[0, 0], [5, 0.05], [9.5, 0.2], [15, 1], [33.6, 1], [37.4, 0.42]]);
const zoom = track([[0, 1.2], [15.5, 1.24], [20.5, 1.02], [25, 1.26], [29.5, 1.14], [33.8, 1.05], [37, 1.15]]);
const azimuth = track([[0, 0], [12, 0.02], [16.5, 0.46], [24.5, -0.3], [29.5, -0.06], [33.5, 0.34], [37.5, 0.03]]);
const elevation = track([[0, 0.03], [10, 0.015], [16.5, 0.2], [22, 0.05], [26, -0.02], [30, 0.06], [34, 0.27], [38, 0.06]]);
const roll = track([[0, 0], [14, 0.02], [18, -0.025], [25, 0], [32, 0.03], [35.5, -0.02]]);
const speed = track([[0, 0.3], [10, 0.6], [14, 1.0], [22, 0.6], [29, 0.9], [33.6, 5.4], [36.2, 2.4], [38.8, 0.55]]);
const energy = track([[0, 0.05], [5, 0.25], [14, 0.7], [20, 0.6], [25, 0.4], [30, 0.6], [34, 1], [37.8, 0.3]]);

export type PreshowState = {
  u: number;
  light: number;
  /** 0 = in fondo alla navata, 1 = davanti alla macchina. */
  nave: number;
  zoom: number;
  azimuth: number;
  elevation: number;
  roll: number;
  /** Angolo del vortice (cresce sempre) e sua velocità. */
  theta: number;
  omega: number;
  energy: number;
  /** Accento corallo: solo mentre le palline formano il cuore. */
  coral: number;
  globe: number;
  heart: number;
  /** Logo: presenza, quanto è girato (0 = di fronte), quanto è già volato via. */
  logo: number;
  logoTurn: number;
  logoAway: number;
  /** Battito: accento sul primo tempo di ogni misura; nel cuore, doppio battito. */
  pulse: number;
};

const TABLE = 4000;
const thetaTable = (() => {
  const out = new Float64Array(TABLE + 1);
  const h = PRESHOW.loop / TABLE;
  for (let i = 1; i <= TABLE; i++) out[i] = out[i - 1] + ((speed((i - 1) * h) + speed(i * h - 1e-9)) / 2) * h;
  return out;
})();
export function idleTheta(t: number): number {
  const u = loopTime(t);
  const x = (u / PRESHOW.loop) * TABLE;
  const i = Math.min(TABLE - 1, Math.floor(x));
  return Math.floor(t / PRESHOW.loop) * thetaTable[TABLE] + lerp(thetaTable[i], thetaTable[i + 1], x - i);
}

export function beatPulse(u: number): number {
  const bar = (u % PRESHOW.bar) / PRESHOW.bar;
  const attack = (k: number) => (k < 0 ? 0 : Math.min(1, k * 24) * Math.exp(-k * 7));
  const accent = Math.max(attack(bar), attack(bar - 1)) * 0.7;
  // «Tum-tum» del cuore, a ogni due battiti.
  const two = (u % (PRESHOW.beat * 2)) / (PRESHOW.beat * 2);
  const heart = attack(two * 1.2) + 0.75 * attack(two * 1.2 - 0.26);
  return lerp(accent, heart, win(u, 23.6, 24.6, 29, 30));
}

export function preshowAt(t: number): PreshowState {
  const u = loopTime(t);
  return {
    u,
    light: light(u), nave: nave(u), zoom: zoom(u), azimuth: azimuth(u), elevation: elevation(u), roll: roll(u),
    theta: idleTheta(t), omega: speed(u), energy: energy(u),
    coral: win(u, 23, 25.4, 28.8, 30.8),
    globe: win(u, 13.4, 16.6, 20.6, 23.2),
    heart: win(u, 22.6, 25, 29.2, 31.4),
    logo: win(u, 1.1, 3.4, 11.2, 12.6),
    logoTurn: 1 - easeInOutCubic(progress(u, 0.9, 4.6)),
    logoAway: smooth(progress(u, 9.6, 12.4)),
    pulse: beatPulse(u),
  };
}

/** Accensione dei riflettori: uno per battito all'inizio, poi restano accesi fino al ritorno. */
export const beamOn = (i: number, u: number) => {
  const at = 0.4 + i * PRESHOW.beat;
  return win(u, at, at + 0.7, 36.4 + (i % 6) * 0.25, 38.6 + (i % 6) * 0.2);
};

// --- Coreografia delle 90 palline -------------------------------------------------------

export const ARENA = { radius: 3.1, ball: 0.27, floor: -4.55 } as const;

type Orbit = { rho: number; ax: number; az: number; ca: number; sa: number; phase: number; w: number; bob: number; bobPhase: number; delay: number; sx: number; sy: number };
export const ORBITS: readonly Orbit[] = (() => {
  const random = rng(4711);
  return Array.from({ length: 90 }, (_, i) => {
    const bob = 0.12 + random() * 0.3;
    // Gusci di raggio crescente e inclinazioni ampie: la sfera si riempie anche sopra e sotto.
    const rho = 0.75 + Math.sqrt((i + 0.5) / 90) * (ARENA.radius - ARENA.ball - 0.95);
    const a = random() * Math.PI * 2;
    const tilt = (random() - 0.5) * 2.5;
    return { rho, ax: Math.cos(a), az: Math.sin(a), ca: Math.cos(tilt), sa: Math.sin(tilt), phase: random() * 6.2832, w: 0.65 + random() * 0.6, bob, bobPhase: random() * 6.2832, delay: random() * 0.9, sx: random() * 1.6 - 0.8, sy: 0.4 + random() };
  });
})();

/** Globo dei numeri: punti equidistanti sulla sfera (spirale aurea). */
const GLOBE: readonly (readonly [number, number, number])[] = Array.from({ length: 90 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 90;
  const r = Math.sqrt(1 - y * y);
  const a = i * 2.399963;
  return [Math.cos(a) * r, y, Math.sin(a) * r] as const;
});

export const heartPoint = (a: number): [number, number] => [
  16 * Math.sin(a) ** 3,
  13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a) + 2.5,
];
const HEART_SCALE = 0.225;
/** Cuore: tre contorni concentrici. Rosso e oro fuori, crema e verde dentro (colori delle decine). */
const HEART: readonly (readonly [number, number])[] = (() => {
  const ring = (count: number, k: number) => {
    const N = 720;
    const pts = Array.from({ length: N + 1 }, (_, i) => heartPoint((i / N) * Math.PI * 2).map(v => v * k * HEART_SCALE) as [number, number]);
    const len = [0];
    for (let i = 1; i <= N; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return Array.from({ length: count }, (_, c) => {
      const d = ((c + 0.5) / count) * len[N];
      const i = len.findIndex(l => l >= d);
      return pts[i];
    });
  };
  const slots = [...ring(42, 1), ...ring(29, 0.68), ...ring(19, 0.36)].map(p => [...p] as [number, number]);
  // Le palline vicine (incavo e punta del cuore) si allontanano finché non si toccano più.
  const gap = ARENA.ball * 2 * 0.98;
  for (let step = 0; step < 240; step++) for (let a = 0; a < 90; a++) for (let b = 0; b < a; b++) {
    const dx = slots[a][0] - slots[b][0], dy = slots[a][1] - slots[b][1];
    const d = Math.hypot(dx, dy) || 1e-4;
    if (d >= gap) continue;
    const k = ((gap - d) / d) * 0.25;
    slots[a][0] += dx * k; slots[a][1] += dy * k; slots[b][0] -= dx * k; slots[b][1] -= dy * k;
  }
  const decade = (d: number) => Array.from({ length: 10 }, (_, i) => d * 10 + i);
  const reds = [...decade(2), ...decade(6)], golds = [...decade(1), ...decade(5)];
  const outer = reds.flatMap((r, i) => [r, golds[i]]);
  const order = [...outer, ...decade(3), ...decade(7), ...decade(0), ...decade(4), ...decade(8)];
  const out: [number, number][] = [];
  order.forEach((ball, s) => { out[ball] = slots[s]; });
  return out;
})();

export type BallPose = {
  x: number; y: number; z: number;
  /** Grandezza rispetto alla pallina normale. */
  scale: number;
  /** Quanto il numero è rivolto verso l'esterno/il pubblico (1) invece di rotolare (0). */
  face: number;
  /** Direzione verso cui guarda il numero quando face = 1. */
  yaw: number; pitch: number;
  /** Rotolamento libero. */
  spinX: number; spinY: number;
};
export const makePose = (): BallPose => ({ x: 0, y: 0, z: 0, scale: 1, face: 0, yaw: 0, pitch: 0, spinX: 0, spinY: 0 });

/** Posizione sulla propria orbita, per il moto libero e per le scie. */
export function swirl(i: number, theta: number, t: number, out: { x: number; y: number; z: number }) {
  const o = ORBITS[i];
  const a = theta * o.w + o.phase;
  const x = Math.cos(a) * o.rho, y = Math.sin(t * 1.25 + o.bobPhase) * o.bob, z = Math.sin(a) * o.rho;
  // Rotazione attorno all'asse orizzontale (ax, 0, az).
  const dot = (x * o.ax + z * o.az) * (1 - o.ca);
  out.x = x * o.ca - o.az * y * o.sa + o.ax * dot;
  out.y = y * o.ca + (o.az * x - o.ax * z) * o.sa;
  out.z = z * o.ca + o.ax * y * o.sa + o.az * dot;
  return out;
}

const mix2 = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * Pallina i al tempo t: moto libero → globo → cuore → vortice. `gather` (0–1) è l'arrivo di un
 * numero: ogni figura si scioglie e tutte le palline, insieme, stringono verso il centro.
 */
export function ballPose(i: number, t: number, s: PreshowState, gather: number, out: BallPose): BallPose {
  const o = ORBITS[i];
  const free = 1 - smooth(clamp01(gather * 1.6));
  const theta = s.theta + 9 * gather ** 3;
  swirl(i, theta, t, out);
  // Ogni pallina parte con un piccolo ritardo: la figura si compone come uno stormo.
  const g = win(s.u - o.delay, 13.4, 16, 20.4, 22.4) * free;
  const h = win(s.u - o.delay * 0.7, 22.6, 24.6, 29.2, 31) * free;
  const spin = s.theta * 0.12 + 0.5 * Math.sin((t * Math.PI * 2) / PRESHOW.loop);
  const [gx, gy, gz] = GLOBE[i];
  const c = Math.cos(spin), n = Math.sin(spin);
  const wx = gx * c + gz * n, wz = gz * c - gx * n;
  const GR = 2.62;
  out.x = mix2(out.x, wx * GR, g); out.y = mix2(out.y, gy * GR, g); out.z = mix2(out.z, wz * GR, g);
  const [hx, hy] = HEART[i];
  const beat = 1 + 0.045 * s.pulse;
  const ha = s.azimuth * 0.85;
  out.x = mix2(out.x, hx * beat * Math.cos(ha), h); out.y = mix2(out.y, hy * beat, h);
  out.z = mix2(out.z, -hx * beat * Math.sin(ha) + 0.25 * Math.cos(hx * 0.5), h);
  const pull = 1 - 0.72 * easeInOutCubic(gather);
  out.x *= pull; out.y *= pull; out.z *= pull;
  out.scale = (1 + 0.3 * g + 0.06 * h) * (1 - 0.35 * gather);
  out.face = Math.max(g, h);
  out.yaw = mix2(Math.atan2(wx, wz), Math.abs(h) > 0 ? ha : 0, h);
  out.pitch = -Math.asin(gy) * (1 - h);
  out.spinX = o.sx * theta * 1.3 + o.phase;
  out.spinY = o.sy * theta * 1.1;
  return out;
}

// --- Fluidità ---------------------------------------------------------------------------

export type Pace = { fps: number; scale: number; bloom: boolean };
/**
 * Regolatore per ore di funzionamento: misura il tempo reale tra i fotogrammi e, solo se il computer
 * resta in ritardo per due controlli di fila, scende di un gradino. Un rallentamento isolato non conta.
 */
export function createGovernor(steps: readonly Pace[], window = 90) {
  let level = 0, count = 0, sum = 0, bad = 0;
  return {
    get pace() { return steps[level]; },
    get level() { return level; },
    /** Durata del fotogramma in ms; true se il gradino è cambiato. */
    push(ms: number): boolean {
      if (ms > 400) return false; // scheda nascosta o sospensione del computer
      sum += ms;
      if (++count < window) return false;
      const mean = sum / count;
      sum = 0; count = 0;
      bad = mean > (1000 / steps[level].fps) * 1.35 ? bad + 1 : 0;
      if (bad < 2 || level >= steps.length - 1) return false;
      bad = 0;
      level++;
      return true;
    },
  };
}
export const PACES: Record<'high' | 'lite', readonly Pace[]> = {
  high: [{ fps: 60, scale: 1, bloom: true }, { fps: 60, scale: 0.8, bloom: true }, { fps: 30, scale: 0.8, bloom: true }, { fps: 30, scale: 0.66, bloom: true }, { fps: 30, scale: 0.66, bloom: false }],
  lite: [{ fps: 30, scale: 1, bloom: false }, { fps: 30, scale: 0.8, bloom: false }, { fps: 24, scale: 0.65, bloom: false }],
};
