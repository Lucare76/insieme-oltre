/**
 * Colonna sonora originale dello show, sintetizzata (nessun file audio, nessun servizio esterno).
 * Viene calcolata una volta sola con un OfflineAudioContext seguendo la timeline di timeline.ts:
 * apertura, colpi del countdown, rullo e rombo del vortice, battito della suspense, impatto
 * e accordo trionfale, campane del finale. Poi si riproduce da qualsiasi punto (ripresa dopo un
 * aggiornamento, versione breve) e si mette in pausa insieme alle immagini.
 *
 * Il browser permette l'audio solo dopo un gesto dell'utente: l'audio è spento finché qualcuno
 * non preme "Attiva audio"; la preferenza resta salvata sul dispositivo.
 */
import { rng, SHOW } from './timeline';
import { PRESHOW } from './preshow';

const SAMPLE_RATE = 32000;
const PREF_KEY = 'insieme-oltre-show-audio';

type Ctx = BaseAudioContext;

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

class Score {
  readonly out: GainNode;
  readonly verb: GainNode;
  private noise: AudioBuffer;
  private rand = rng(2212);

  /** `limit: false` per il brano d'attesa: senza limitatore la coda si può ripiegare sull'inizio. */
  constructor(private ctx: Ctx, limit = true) {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.knee.value = 6;
    limiter.ratio.value = 14;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.25;
    limiter.connect(ctx.destination);
    this.out = ctx.createGain();
    this.out.gain.value = 0.62;
    this.out.connect(limit ? limiter : ctx.destination);
    // Riverbero da arena: risposta all'impulso generata (rumore che decade in 3,2 s).
    const conv = ctx.createConvolver();
    const len = Math.floor(SAMPLE_RATE * 2.4);
    const ir = ctx.createBuffer(2, len, SAMPLE_RATE);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (this.rand() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    conv.buffer = ir;
    this.verb = ctx.createGain();
    this.verb.gain.value = 0.34;
    this.verb.connect(conv);
    conv.connect(this.out);
    this.noise = ctx.createBuffer(1, SAMPLE_RATE * 2, SAMPLE_RATE);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = this.rand() * 2 - 1;
  }

  /** Uscita con panorama e mandata di riverbero. */
  bus(pan = 0, wet = 0.4) {
    const g = this.ctx.createGain();
    const p = this.ctx.createStereoPanner();
    p.pan.value = pan;
    g.connect(p);
    p.connect(this.out);
    const send = this.ctx.createGain();
    send.gain.value = wet;
    g.connect(send);
    send.connect(this.verb);
    return g;
  }

  env(param: AudioParam, at: number, peak: number, attack: number, hold: number, release: number) {
    param.setValueAtTime(0.0001, at);
    param.linearRampToValueAtTime(peak, at + attack);
    param.setValueAtTime(peak, at + attack + hold);
    param.exponentialRampToValueAtTime(0.0001, at + attack + hold + release);
  }

  osc(type: OscillatorType, freq: number, at: number, dur: number, gain: number, opts: { to?: number; detune?: number; pan?: number; wet?: number; attack?: number; release?: number; filter?: number } = {}) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, at + dur);
    if (opts.detune) o.detune.value = opts.detune;
    const g = this.ctx.createGain();
    const attack = opts.attack ?? 0.005;
    const release = opts.release ?? dur;
    this.env(g.gain, at, gain, attack, Math.max(0, dur - attack - release), release);
    let node: AudioNode = o;
    if (opts.filter) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = opts.filter;
      o.connect(f);
      node = f;
    }
    node.connect(g);
    g.connect(this.bus(opts.pan ?? 0, opts.wet ?? 0.3));
    o.start(at);
    o.stop(at + dur + 0.05);
  }

  noiseBurst(at: number, dur: number, gain: number, opts: { type?: BiquadFilterType; freq?: number; to?: number; q?: number; pan?: number; wet?: number; attack?: number } = {}) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = opts.type ?? 'bandpass';
    f.frequency.setValueAtTime(opts.freq ?? 1200, at);
    if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to, at + dur);
    f.Q.value = opts.q ?? 0.8;
    const g = this.ctx.createGain();
    const attack = opts.attack ?? 0.004;
    this.env(g.gain, at, gain, attack, 0, Math.max(0.01, dur - attack));
    src.connect(f);
    f.connect(g);
    g.connect(this.bus(opts.pan ?? 0, opts.wet ?? 0.3));
    src.start(at, this.rand() * 1.5);
    src.stop(at + dur + 0.05);
  }

  /** Colpo basso da cinema: sinusoide che precipita + soffio. */
  boom(at: number, gain = 1) {
    this.osc('sine', 92, at, 1.6, 0.9 * gain, { to: 30, release: 1.5, wet: 0.15 });
    this.osc('triangle', 180, at, 0.35, 0.25 * gain, { to: 50, wet: 0.1 });
    this.noiseBurst(at, 1.4, 0.35 * gain, { type: 'lowpass', freq: 900, to: 80, wet: 0.5 });
  }

  whoosh(at: number, dur: number, gain: number, from: number, to: number, pan = 0) {
    this.noiseBurst(at, dur, gain, { type: 'bandpass', freq: from, to, q: 1.4, pan, wet: 0.45, attack: dur * 0.55 });
  }

  /** Campana: parziali inarmoniche come una campanella vera. */
  bell(at: number, note: number, gain: number, pan = 0) {
    const f = midi(note);
    this.osc('sine', f, at, 2.6, gain, { pan, wet: 0.6, release: 2.5 });
    this.osc('sine', f * 2.76, at, 1.2, gain * 0.35, { pan, wet: 0.6, release: 1.1 });
    this.osc('sine', f * 5.4, at, 0.5, gain * 0.15, { pan, wet: 0.6, release: 0.45 });
  }

  /** Accordo di ottoni sintetici con filtro che si apre. */
  brass(at: number, notes: number[], dur: number, gain: number) {
    for (const [i, n] of notes.entries()) {
      for (const det of [-9, 9]) {
        const o = this.ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = midi(n);
        o.detune.value = det;
        const f = this.ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.Q.value = 2;
        f.frequency.setValueAtTime(380, at);
        f.frequency.exponentialRampToValueAtTime(3600, at + 0.18);
        f.frequency.exponentialRampToValueAtTime(1300, at + dur);
        const g = this.ctx.createGain();
        this.env(g.gain, at, gain / notes.length, 0.05, dur * 0.35, dur * 0.65);
        o.connect(f);
        f.connect(g);
        g.connect(this.bus(((i % 3) - 1) * 0.35, 0.5));
        o.start(at);
        o.stop(at + dur + 0.1);
      }
    }
  }

  /** Tappeto morbido (sinusoidi e triangolari lente). */
  pad(at: number, notes: number[], dur: number, gain: number) {
    for (const [i, n] of notes.entries()) {
      this.osc('triangle', midi(n), at, dur, gain / notes.length, { detune: (i % 2 ? 6 : -6), attack: dur * 0.35, release: dur * 0.45, wet: 0.7, pan: ((i % 3) - 1) * 0.4, filter: 1800 });
    }
  }

  render() {
    const S = SHOW;
    // FASE 1 — apertura: colpo, tappeto che sale, fruscio quando la luce attraversa il logo, campana sul titolo.
    this.boom(0.15, 0.9);
    this.pad(0.2, [50, 57, 62, 64, 69], 4.4, 0.32);
    this.whoosh(0.6, 1.6, 0.18, 300, 2600, -0.4);
    this.whoosh(S.logoIn - 0.3, 1.0, 0.2, 400, 3000, 0.4);
    this.whoosh(S.logoSweep - 0.2, 0.9, 0.22, 1800, 7000);
    this.bell(S.title, 74, 0.28, -0.2);
    this.bell(S.title + 0.12, 81, 0.2, 0.25);
    this.osc('sine', midi(38), S.logoOut, 0.9, 0.25, { to: midi(50), attack: 0.6, release: 0.3 });

    // FASE 2 — countdown: colpi sempre più forti e acuti, con un crescendo continuo sotto.
    [57, 61, 64].forEach((note, i) => {
      const at = S.countdown + i * S.countdownStep;
      const k = 0.75 + i * 0.18;
      this.osc('sine', 150, at, 0.4, 0.95 * k, { to: 42, wet: 0.1 });
      this.osc('triangle', midi(note), at, 0.9, 0.3 * k, { wet: 0.5, release: 0.85 });
      this.osc('square', midi(note + 12), at, 0.25, 0.06 * k, { wet: 0.5, filter: 2600 });
      this.noiseBurst(at, 0.25, 0.3 * k, { type: 'highpass', freq: 3500, wet: 0.4 });
    });
    this.noiseBurst(S.countdown, 3.05, 0.24, { type: 'bandpass', freq: 300, to: 5200, q: 1.1, attack: 2.9, wet: 0.5 });
    this.osc('sawtooth', midi(45), S.countdown, 3.05, 0.1, { to: midi(57), attack: 2.9, release: 0.1, filter: 1400 });

    // FASE 3 — vortice: rombo che cresce con la velocità, rullo che accelera, folate a ogni giro.
    const rumble = this.ctx.createBufferSource();
    rumble.buffer = this.noise;
    rumble.loop = true;
    const rf = this.ctx.createBiquadFilter();
    rf.type = 'lowpass';
    rf.frequency.setValueAtTime(120, S.vortex);
    rf.frequency.exponentialRampToValueAtTime(900, S.suspense - 0.1);
    rf.frequency.exponentialRampToValueAtTime(90, S.suspense + 0.5);
    const rg = this.ctx.createGain();
    rg.gain.setValueAtTime(0.0001, S.vortex - 0.2);
    rg.gain.exponentialRampToValueAtTime(0.5, S.vortex + 1.5);
    rg.gain.linearRampToValueAtTime(0.85, S.suspense - 0.05);
    rg.gain.exponentialRampToValueAtTime(0.0001, S.suspense + 0.45);
    rumble.connect(rf);
    rf.connect(rg);
    rg.connect(this.bus(0, 0.2));
    rumble.start(S.vortex - 0.2);
    rumble.stop(S.suspense + 0.6);
    let t = S.vortex + 0.3;
    while (t < S.suspense - 0.02) {
      const k = (t - S.vortex) / (S.suspense - S.vortex);
      this.noiseBurst(t, 0.09, 0.06 + 0.2 * k, { type: 'bandpass', freq: 2200, q: 0.7, pan: (this.rand() - 0.5) * 0.5, wet: 0.25 });
      t += 0.17 - 0.125 * k;
    }
    for (let i = 0; i < 9; i++) {
      const at = S.vortex + 0.4 + i * (0.85 - i * 0.05);
      if (at < S.suspense - 0.3) this.whoosh(at, 0.7, 0.12 + i * 0.015, 500, 3500, i % 2 ? 0.6 : -0.6);
    }
    this.osc('sawtooth', midi(38), S.vortex, S.suspense - S.vortex, 0.12, { to: midi(50), attack: 6, release: 0.15, filter: 700 });

    // FASE 4 — suspense: crollo, battito che accelera, accordo teso in crescendo, poi un attimo di silenzio.
    this.boom(S.suspense, 0.65);
    this.osc('sine', 60, S.suspense, 1.2, 0.3, { to: 35 });
    [14.7, 15.4, 16.0, 16.5, 16.9, 17.2, 17.42].forEach((at, i) => {
      this.osc('sine', 62, at, 0.22, 0.55 + i * 0.05, { to: 40, wet: 0.08 });
      this.osc('sine', 58, at + 0.17, 0.2, 0.35 + i * 0.04, { to: 38, wet: 0.08 });
    });
    for (const [i, n] of [50, 57, 62, 63, 69].entries()) {
      const o = this.ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = midi(n);
      o.detune.value = i * 4 - 8;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(260, S.suspense + 0.3);
      f.frequency.exponentialRampToValueAtTime(2600, S.reveal - 0.16);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, S.suspense + 0.3);
      g.gain.exponentialRampToValueAtTime(0.06, S.reveal - 0.2);
      g.gain.linearRampToValueAtTime(0.0001, S.reveal - 0.15);
      o.connect(f);
      f.connect(g);
      g.connect(this.bus(((i % 3) - 1) * 0.5, 0.55));
      o.start(S.suspense + 0.3);
      o.stop(S.reveal);
    }
    this.noiseBurst(S.suspense + 1.5, S.reveal - S.suspense - 1.65, 0.18, { type: 'highpass', freq: 600, to: 9000, attack: 2.2, wet: 0.4 });

    // FASE 5 — rivelazione: impatto, schiocco, accordo trionfale, scintille e coriandoli.
    const R = S.reveal;
    this.boom(R, 1.25);
    this.noiseBurst(R, 2.6, 0.5, { type: 'highpass', freq: 2500, to: 6000, wet: 0.7 });
    this.noiseBurst(R, 0.12, 0.6, { type: 'bandpass', freq: 1800, q: 0.5, wet: 0.3 });
    this.brass(R + 0.05, [50, 54, 57, 62, 66, 69], 3.4, 0.62);
    this.brass(R + 1.7, [52, 55, 59, 64, 67, 71], 1.0, 0.3);
    this.brass(R + 2.25, [50, 54, 57, 62, 66, 69, 74], 1.9, 0.48);
    [74, 78, 81, 86, 90, 93].forEach((n, i) => this.bell(R + 0.25 + i * 0.09, n, 0.12, (i % 2 ? 0.5 : -0.5)));
    for (let i = 0; i < 26; i++) {
      const at = R + 0.15 + this.rand() * 2.4;
      this.noiseBurst(at, 0.05, 0.05 + this.rand() * 0.05, { type: 'bandpass', freq: 2500 + this.rand() * 5000, q: 3, pan: this.rand() * 2 - 1, wet: 0.5 });
    }

    // FASE 6 — gran finale: tappeto caldo, campane sul logo e sulla frase, chiusura morbida.
    this.pad(S.finale - 0.2, [43, 50, 59, 62, 66], 3.2, 0.3);
    this.pad(S.finale + 2.6, [50, 57, 62, 66, 69], 3.4, 0.32);
    this.whoosh(S.logoBack - 0.4, 1.2, 0.16, 600, 4200, 0.3);
    [69, 74, 78, 81].forEach((n, i) => this.bell(S.logoBack + 0.4 + i * 0.22, n, 0.16, i % 2 ? 0.3 : -0.3));
    [81, 79, 78, 74, 78, 81, 86].forEach((n, i) => this.bell(S.message + i * 0.28, n, 0.13, (i - 3) * 0.12));
    this.bell(S.fadeOut - 0.5, 62, 0.16);
    this.bell(S.fadeOut - 0.5, 74, 0.1);
  }
}

/**
 * Brano d'attesa originale: 12 misure in re maggiore a 72 battute al minuto (40 s esatti), la stessa
 * tonalità dello show. Tappeto e campane mentre la luce si accende, arpeggio e basso quando l'arena
 * prende vita, battito del cuore, crescendo prima del vortice, poi si distende e ricomincia.
 */
class IdleScore extends Score {
  constructor(ctx: Ctx) { super(ctx, false); }

  render() {
    const B = PRESHOW.beat, M = PRESHOW.bar;
    const chords = [
      [50, 57, 62, 66], [50, 57, 62, 69], [43, 55, 59, 66], [45, 57, 61, 64],
      [47, 54, 62, 66], [43, 55, 62, 67], [50, 57, 62, 66], [45, 57, 62, 64],
      [43, 55, 59, 66], [45, 57, 61, 64], [47, 59, 62, 66], [45, 57, 62, 64],
    ];
    const level = [0.5, 0.6, 0.7, 0.8, 0.9, 0.9, 0.75, 0.8, 0.95, 1.05, 0.85, 0.55];
    chords.forEach((c, m) => {
      const at = m * M, k = level[m];
      // Tappeto: ogni accordo sfuma dentro il successivo.
      this.pad(at, c.map(n => n + 12), M * 1.45, 0.3 * k);
      this.osc('sine', midi(c[0]), at, M * 1.2, 0.17 * k, { attack: 0.35, release: M * 0.7, wet: 0.15 });
      // Arpeggio di celesta: rado nella navata, fitto nell'arena.
      const notes = [c[1] + 12, c[2] + 12, c[3] + 12, c[2] + 24, c[3] + 12, c[2] + 12, c[1] + 24, c[3] + 12];
      const every = m < 3 || m === 11 ? 2 : 1;
      notes.forEach((n, i) => {
        if (i % every) return;
        const when = at + i * (B / 2);
        this.osc('triangle', midi(n), when, 0.9, 0.05 * k, { release: 0.88, wet: 0.65, pan: Math.sin(i * 1.7) * 0.45, filter: 3200 });
        this.osc('sine', midi(n + 12), when, 0.5, 0.022 * k, { release: 0.48, wet: 0.7, pan: -Math.sin(i * 1.7) * 0.45 });
      });
      // Accento di luce sul primo tempo.
      if (m >= 1) this.bell(at, c[2] + 24, 0.05 * k, m % 2 ? 0.3 : -0.3);
      if (m >= 4 && m < 11 && m !== 7 && m !== 8) for (const b of [0, 2]) this.osc('sine', 88, at + b * B, 0.34, 0.24 * k, { to: 44, wet: 0.08 });
    });
    // Melodia di campane: titolo, frasi, invito finale.
    const tune: [number, number][] = [[5.25, 78], [6, 81], [7, 86], [17.5, 74], [18, 78], [19, 81], [21, 79], [22, 78], [37.5, 81], [38, 83], [39, 86], [41, 85], [42, 81]];
    for (const [beat, n] of tune) this.bell(beat * B, n, 0.085, Math.sin(beat) * 0.35);
    // Il cuore batte: «tum-tum» ogni due battiti, insieme alle palline (24–30 s).
    for (let b = 29; b < 36; b += 1) if (b % 2 === 0) {
      this.osc('sine', 74, b * B, 0.26, 0.42, { to: 42, wet: 0.1 });
      this.osc('sine', 68, b * B + 0.36, 0.24, 0.3, { to: 40, wet: 0.1 });
    }
    // Fruscii della camera e crescendo verso il vortice.
    this.whoosh(10.2, 3.4, 0.07, 260, 2600, -0.3);
    this.whoosh(21.8, 2.4, 0.045, 500, 2400, 0.35);
    this.noiseBurst(29.4, 4.3, 0.1, { type: 'bandpass', freq: 380, to: 5200, q: 0.9, attack: 4, wet: 0.6 });
    this.brass(33.33, [50, 57, 62, 66, 69], 2.9, 0.17);
    this.whoosh(35.6, 3.6, 0.06, 2600, 240, 0.2);
  }
}

/** Il richiamo: un numero è arrivato. Salita di luce che si apre sull'inizio dello show. */
class CueScore extends Score {
  render() {
    const G = PRESHOW.gather;
    this.bell(0.01, 81, 0.3, -0.2);
    this.bell(0.13, 86, 0.24, 0.2);
    this.noiseBurst(0.05, G, 0.34, { type: 'bandpass', freq: 320, to: 7200, q: 0.9, attack: G * 0.92, wet: 0.5 });
    for (const [i, n] of [50, 57, 62, 66].entries()) this.osc('sawtooth', midi(n), 0.05, G, 0.06, { to: midi(n + 12), attack: G * 0.9, release: G * 0.08, filter: 2200, wet: 0.5, pan: (i - 1.5) * 0.3 });
  }
}

const toPeak = (buffer: AudioBuffer, target: number) => {
  let peak = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) for (const v of buffer.getChannelData(c)) peak = Math.max(peak, Math.abs(v));
  if (peak > 0) for (let c = 0; c < buffer.numberOfChannels; c++) { const d = buffer.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= target / peak; }
  return buffer;
};

let idleRendering: Promise<{ loop: AudioBuffer; cue: AudioBuffer }> | null = null;
/** Brano d'attesa e richiamo, calcolati una volta per pagina. La coda del riverbero rientra all'inizio: il giro non si sente. */
export function renderIdleTrack() {
  if (!idleRendering) {
    idleRendering = (async () => {
      const tail = 5;
      const ctx = new OfflineAudioContext(2, SAMPLE_RATE * (PRESHOW.loop + tail), SAMPLE_RATE);
      new IdleScore(ctx).render();
      const full = await ctx.startRendering();
      const n = SAMPLE_RATE * PRESHOW.loop;
      const loop = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: SAMPLE_RATE });
      for (let c = 0; c < 2; c++) {
        const from = full.getChannelData(c), to = loop.getChannelData(c);
        to.set(from.subarray(0, n));
        for (let i = n; i < from.length; i++) to[i - n] += from[i];
      }
      const cueCtx = new OfflineAudioContext(2, SAMPLE_RATE * 4, SAMPLE_RATE);
      new CueScore(cueCtx).render();
      // L'attesa resta più bassa della rivelazione: il colpo dello show deve arrivare come un evento.
      return { loop: toPeak(loop, 0.42), cue: toPeak(await cueCtx.startRendering(), 0.6) };
    })();
    idleRendering.catch(() => { idleRendering = null; });
  }
  return idleRendering;
}

let rendering: Promise<AudioBuffer> | null = null;

/** Calcola (una volta per pagina) la colonna sonora completa da 28 s. */
export function renderSoundtrack(): Promise<AudioBuffer> {
  if (!rendering) {
    rendering = (async () => {
      const ctx = new OfflineAudioContext(2, Math.ceil(SAMPLE_RATE * (SHOW.end + 0.5)), SAMPLE_RATE);
      new Score(ctx).render();
      const buffer = await ctx.startRendering();
      // Picco a -1 dBFS: abbastanza forte per un salone, senza distorsioni.
      let peak = 0;
      for (let c = 0; c < buffer.numberOfChannels; c++) {
        const d = buffer.getChannelData(c);
        for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
      }
      if (peak > 0) {
        const k = 0.89 / peak;
        for (let c = 0; c < buffer.numberOfChannels; c++) {
          const d = buffer.getChannelData(c);
          for (let i = 0; i < d.length; i++) d[i] *= k;
        }
      }
      return buffer;
    })();
    rendering.catch(() => { rendering = null; });
  }
  return rendering;
}

export const audioPreferred = () => {
  try { return localStorage.getItem(PREF_KEY) === '1'; } catch { return false; }
};

export function setAudioPreferred(on: boolean) {
  try { localStorage.setItem(PREF_KEY, on ? '1' : '0'); } catch { /* resta solo per questa visita */ }
}

/** Riproduzione: un solo contesto audio per pagina, sbloccato dal primo gesto. */
class ShowAudioPlayer {
  private ctx: AudioContext | null = null;
  private current: { src: AudioBufferSourceNode; gain: GainNode } | null = null;

  get unlocked() { return this.ctx?.state === 'running'; }

  /** Da chiamare dentro un gesto (clic, tocco, tasto). */
  async unlock(): Promise<boolean> {
    try {
      this.ctx ??= new AudioContext({ latencyHint: 'playback' });
      if (this.ctx.state !== 'running') await this.ctx.resume();
      void renderSoundtrack().then(() => renderIdleTrack()).catch(() => {});
      return this.ctx.state === 'running';
    } catch {
      return false;
    }
  }

  private request = 0;

  /**
   * Suona la colonna sonora dal punto in cui è lo show (`now()`, secondi della timeline) fino a `to`.
   * Se il calcolo della colonna sonora non è ancora finito, la musica parte appena pronta
   * dal punto raggiunto dalle immagini in quel momento: resta sempre sincronizzata.
   */
  async play(now: () => number, to: number) {
    this.stop();
    const id = ++this.request;
    if (!this.ctx || this.ctx.state === 'closed') return;
    const buffer = await renderSoundtrack();
    if (id !== this.request || this.ctx.state === 'suspended') return; // fermato nel frattempo o nessun gesto
    const from = now();
    if (from >= to - 0.3) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const gain = this.ctx.createGain();
    const at = this.ctx.currentTime;
    const len = Math.max(0.1, to - from);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(1, at + (from > 0.05 ? 0.25 : 0.01));
    gain.gain.setValueAtTime(1, at + Math.max(0.3, len - 0.6));
    gain.gain.linearRampToValueAtTime(0, at + len);
    src.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(at, from, len);
    this.current = { src, gain };
    src.onended = () => { if (this.current?.src === src) this.current = null; };
  }

  // --- Attesa ---
  private idle: { src: AudioBufferSourceNode; gain: GainNode; at: number; from: number } | null = null;
  private idleRequest = 0;

  /** Musica d'attesa dal secondo del ciclo in cui sono le immagini. Gira senza interruzioni finché non si ferma. */
  async startIdle(now: () => number) {
    const id = ++this.idleRequest;
    if (this.idle || !this.ctx) return;
    const { loop } = await renderIdleTrack();
    if (id !== this.idleRequest || this.idle || !this.ctx || this.ctx.state !== 'running') return;
    const src = this.ctx.createBufferSource();
    src.buffer = loop;
    src.loop = true;
    const gain = this.ctx.createGain();
    const at = this.ctx.currentTime + 0.05;
    const from = (now() + 0.05) % PRESHOW.loop;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(1, at + 1.6);
    src.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(at, from);
    this.idle = { src, gain, at, from };
  }

  stopIdle(fade = 1.1) {
    this.idleRequest++;
    const c = this.idle;
    this.idle = null;
    if (!c || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      c.gain.gain.cancelScheduledValues(now);
      c.gain.gain.setTargetAtTime(0, now, fade / 3.5);
      c.src.stop(now + fade * 1.6);
    } catch { /* già fermo */ }
  }

  /** Secondo del ciclo che si sta ascoltando ora: le immagini si riallineano a questo, anche dopo ore. */
  idlePhase(): number | null {
    if (!this.idle || !this.ctx || this.ctx.state !== 'running') return null;
    const heard = this.ctx.currentTime - (this.ctx.outputLatency || 0) - this.idle.at;
    return heard < 0 ? null : (this.idle.from + heard) % PRESHOW.loop;
  }

  /** Un numero è arrivato: richiamo sopra la musica che si ritira. */
  async cue() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const started = this.ctx.currentTime;
    const { cue } = await renderIdleTrack();
    if (!this.ctx || this.ctx.currentTime - started > 0.2) return; // troppo tardi per accompagnare le luci
    const src = this.ctx.createBufferSource();
    src.buffer = cue;
    src.connect(this.ctx.destination);
    src.start();
  }

  private pausedByShow = false;
  pause() { if (this.ctx?.state === 'running' && (this.current || this.idle)) { this.pausedByShow = true; void this.ctx.suspend(); } }
  resume() { if (this.pausedByShow && this.ctx) { this.pausedByShow = false; void this.ctx.resume(); } }

  stop() {
    this.request++;
    this.resume();
    const c = this.current;
    this.current = null;
    if (!c || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      c.gain.gain.cancelScheduledValues(now);
      c.gain.gain.setTargetAtTime(0, now, 0.05);
      c.src.stop(now + 0.3);
    } catch { /* già fermo */ }
  }

  /** Spegne l'audio senza chiudere il contesto (si può riaccendere senza un nuovo gesto). */
  mute() { this.stop(); this.stopIdle(0.3); }
}

export const showAudio = new ShowAudioPlayer();
