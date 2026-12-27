'use client';
/**
 * Lo show dei Numeri Solidali sugli schermi pubblici (panettone e cesta).
 *
 * - useShowQueue: coda dei numeri da annunciare, salvata nella scheda (sessionStorage) così un
 *   aggiornamento della pagina riprende lo show dal punto in cui era.
 * - CinematicStage: lo show 3D (lib/cinematicShow/scene.ts) con colonna sonora e scritte; sui
 *   dispositivi senza scheda grafica o con "riduci movimento" resta l'animazione 2D leggera.
 * - IdleSpectacle: il pre-show in attesa di un numero (regia in lib/cinematicShow/preshow.ts). All'arrivo
 *   di un numero le luci convergono e una dissolvenza porta allo show; alla fine il pre-show riprende.
 * - ShowControls: audio, "Rivedi l'ultimo numero" e animazione classica per chi gestisce lo schermo.
 *
 * Modalità classica (emergenza): l'animazione 2D di prima, senza 3D né WebGL. Si attiva dal pulsante
 * "Usa animazione classica", con il tasto C o con ?classica=1, anche a show in corso; resta attiva
 * su quel dispositivo finché non la si spegne. Lo show passa da solo alla classica se il 3D non è
 * pronto in tempo o se il numero disegnato non coincide con quello ricevuto.
 *
 * Il numero mostrato è sempre quello ricevuto dal sistema (annuncio dell'amministrazione o
 * tabellone aggiornato): qui non si sceglie, non si estrae e non si modifica nulla.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ShowEngine } from '../../lib/cinematicShow/scene';
import IdleSpectacle, { type IdleDrive } from './IdleSpectacle';
import { PACES, PRESHOW, createGovernor, loopTime } from '../../lib/cinematicShow/preshow';
import { audioPreferred, renderIdleTrack, renderSoundtrack, setAudioPreferred, showAudio } from '../../lib/cinematicShow/audio';
import { SHOW, flashAt, numberDigits, showRange, window4, type ShowMode } from '../../lib/cinematicShow/timeline';
import { hasHardwareWebGL, prefersSavingData, whenIdleAfterLoad } from '../../lib/webgl';

type Campaign = 'panettone' | 'cesta';
export type ShowItem = { key: string; number: number; mode?: ShowMode; test?: boolean };
type Tier = 'high' | 'lite' | '2d' | 'reduced';

const FALLBACK_SECONDS = 10;
const RESUME_WINDOW_MS = 120000;
/** Se il 3D non è pronto entro questo tempo dall'arrivo del numero, il numero va in animazione classica. */
const ENGINE_WAIT_MS = 6000;
const validNumber = (n: unknown): n is number => Number.isInteger(n) && Number(n) >= 1 && Number(n) <= 90;
const newKey = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

// --- Coda ---------------------------------------------------------------------------------

export type ShowQueue = ReturnType<typeof useShowQueue>;

export function useShowQueue(campaign: Campaign) {
  const storageKey = `insieme-oltre-show-${campaign}`;
  const [items, setItems] = useState<ShowItem[]>([]);
  const [lastNumber, setLastNumber] = useState<number | null>(null);
  const [received, setReceived] = useState<{ number: number; at: number }[]>([]);
  const resumeRef = useRef<{ key: string; t: number } | null>(null);
  const progress = useRef<{ key: string; t: number } | null>(null);
  const snapshot = useRef<{ items: ShowItem[]; lastNumber: number | null }>({ items: [], lastNumber: null });
  const restored = useRef(false);

  const save = useCallback(() => {
    if (!restored.current) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({
        items: snapshot.current.items.filter(i => !i.test), progress: progress.current,
        lastNumber: snapshot.current.lastNumber, savedAt: Date.now(),
      }));
    } catch { /* memoria piena o disattivata */ }
  }, [storageKey]);

  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
      if (saved && Date.now() - Number(saved.savedAt) < RESUME_WINDOW_MS && Array.isArray(saved.items)) {
        const list = (saved.items as ShowItem[]).filter(i => i && typeof i.key === 'string' && validNumber(i.number)).slice(0, 30);
        if (list.length) {
          if (saved.progress?.key === list[0].key && Number.isFinite(saved.progress.t)) resumeRef.current = { key: list[0].key, t: Math.max(0, saved.progress.t - 0.6) };
          // eslint-disable-next-line react-hooks/set-state-in-effect -- ripristino una tantum dopo un aggiornamento della pagina
          setItems(q => [...list, ...q]);
        }
      }
      if (validNumber(saved?.lastNumber)) setLastNumber(saved.lastNumber);
    } catch { /* niente da riprendere */ }
    restored.current = true;
  }, [storageKey]);

  useEffect(() => {
    snapshot.current = { items, lastNumber };
    save();
  }, [items, lastNumber, save]);

  const enqueue = useCallback((numbers: number[], opts: { test?: boolean; mode?: ShowMode } = {}) => {
    const valid = numbers.filter(validNumber);
    if (!valid.length) return;
    setItems(q => [...q, ...valid.map(number => ({ key: newKey(), number, ...opts }))]);
    if (!opts.test && !opts.mode) setReceived(r => [...valid.map(number => ({ number, at: Date.now() })).reverse(), ...r].slice(0, 8));
  }, []);

  const finish = useCallback((key: string) => {
    progress.current = null;
    setItems(q => (q[0]?.key === key ? q.slice(1) : q));
  }, []);

  /** Lo show è partito: si fissa la versione (intera o breve) e si ricorda il numero per "Rivedi". */
  const started = useCallback((item: ShowItem, mode: ShowMode) => {
    setItems(q => q.map(i => (i.key === item.key && !i.mode ? { ...i, mode } : i)));
    if (!item.test) setLastNumber(item.number);
  }, []);

  const report = useCallback((key: string, t: number) => {
    progress.current = { key, t };
    save();
  }, [save]);

  const replay = useCallback(() => {
    if (lastNumber !== null) enqueue([lastNumber], { mode: 'full' });
  }, [enqueue, lastNumber]);

  return { items, enqueue, finish, started, report, replay, lastNumber, resumeRef, received };
}

// --- Audio (stato condiviso tra pulsanti e show) -----------------------------------------

const audioListeners = new Set<() => void>();
let audioState = { on: false, needsGesture: false };
const setAudioState = (next: Partial<typeof audioState>) => {
  audioState = { ...audioState, ...next };
  audioListeners.forEach(l => l());
};
const subscribeAudio = (l: () => void) => { audioListeners.add(l); return () => { audioListeners.delete(l); }; };
const useAudioState = () => useSyncExternalStore(subscribeAudio, () => audioState, () => audioState);
/** Lo show in corso, per far partire la musica dal punto giusto quando l'audio viene acceso a metà. */
const live = { t: 0, to: 0, running: false, sound: false };

async function toggleAudio() {
  if (audioState.on) {
    setAudioPreferred(false);
    showAudio.mute();
    setAudioState({ on: false, needsGesture: false });
    return;
  }
  setAudioPreferred(true);
  const ok = await showAudio.unlock();
  setAudioState({ on: ok, needsGesture: !ok });
  if (ok && live.running && live.sound) void showAudio.play(() => live.t, live.to);
}

function useAudioUnlockOnGesture() {
  useEffect(() => {
    if (!audioPreferred()) return;
    setAudioState({ on: false, needsGesture: true });
    // Colonna sonora calcolata in anticipo, a pagina ferma: pronta prima del primo numero.
    void whenIdleAfterLoad(3000).then(() => renderSoundtrack()).then(() => renderIdleTrack()).catch(() => {});
    const events = ['pointerdown', 'keydown', 'touchend'] as const;
    const unlock = async () => {
      const ok = await showAudio.unlock();
      if (!ok) return;
      setAudioState({ on: true, needsGesture: false });
      events.forEach(ev => window.removeEventListener(ev, unlock));
      if (live.running && live.sound) void showAudio.play(() => live.t, live.to);
    };
    events.forEach(ev => window.addEventListener(ev, unlock));
    return () => events.forEach(ev => window.removeEventListener(ev, unlock));
  }, []);
}

// --- Animazione classica (emergenza) ----------------------------------------------------

const CLASSIC_KEY = 'insieme-oltre-show-classica';
const classicListeners = new Set<() => void>();
const readClassic = () => { try { return localStorage.getItem(CLASSIC_KEY) === '1'; } catch { return false; } };
const subscribeClassic = (l: () => void) => {
  classicListeners.add(l);
  // Le altre schede dello stesso dispositivo seguono il cambio.
  const onStorage = (event: StorageEvent) => { if (event.key === CLASSIC_KEY) l(); };
  window.addEventListener('storage', onStorage);
  return () => { classicListeners.delete(l); window.removeEventListener('storage', onStorage); };
};
export function setClassicMode(on: boolean) {
  try { localStorage.setItem(CLASSIC_KEY, on ? '1' : '0'); } catch { /* resta solo per questa pagina */ }
  classicListeners.forEach(l => l());
}
export const useClassicMode = () => useSyncExternalStore(subscribeClassic, readClassic, () => false);

// Attesa in loop, disattivabile sul display senza influenzare gli altri dispositivi.
const IDLE_KEY = 'insieme-oltre-show-attesa';
const idleListeners = new Set<() => void>();
const readIdle = () => {
  try { return localStorage.getItem(IDLE_KEY) !== '0'; } catch { return true; }
};
const subscribeIdle = (listener: () => void) => {
  idleListeners.add(listener);
  const onStorage = (event: StorageEvent) => { if (event.key === IDLE_KEY) listener(); };
  window.addEventListener('storage', onStorage);
  return () => { idleListeners.delete(listener); window.removeEventListener('storage', onStorage); };
};
export function setIdleMode(on: boolean) {
  try { localStorage.setItem(IDLE_KEY, on ? '1' : '0'); } catch { /* dispositivo senza storage */ }
  idleListeners.forEach(listener => listener());
}
export const useIdleMode = () => useSyncExternalStore(subscribeIdle, readIdle, () => true);

export function ShowControls({ queue }: { queue: ShowQueue }) {
  const audio = useAudioState();
  const classic = useClassicMode();
  const idle = useIdleMode();
  const [diagnostics, setDiagnostics] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- dipende dall'indirizzo, letto dopo il montaggio
    setDiagnostics(new URLSearchParams(window.location.search).has('diagnostica'));
  }, []);
  return <>
    <button type="button" onClick={() => void toggleAudio()} aria-pressed={audio.on} disabled={classic}>{audio.on ? 'Audio show attivo' : 'Attiva audio show'}</button>
    <button type="button" onClick={() => setIdleMode(!idle)} aria-pressed={idle} title="Tasto I">{idle ? 'Nascondi pre-show' : 'Avvia pre-show'}</button>
    <button type="button" onClick={queue.replay} disabled={queue.lastNumber === null}>{queue.lastNumber === null ? 'Rivedi l’ultimo numero' : `Rivedi il ${String(queue.lastNumber).padStart(2, '0')}`}</button>
    <button type="button" onClick={() => setClassicMode(!classic)} aria-pressed={classic} title="Tasto C">{classic ? 'Animazione classica attiva' : 'Usa animazione classica'}</button>
    {audio.needsGesture && !classic && <span className="audio-hint" role="status">Tocca lo schermo per riattivare l’audio</span>}
    {diagnostics && <ShowDiagnostics queue={queue} classic={classic} audioOn={audio.on} />}
  </>;
}

/** ?diagnostica=1: cosa ha ricevuto questo schermo e quando, per il controllo tra dispositivi. */
function ShowDiagnostics({ queue, classic, audioOn }: { queue: ShowQueue; classic: boolean; audioOn: boolean }) {
  const time = (at: number) => new Date(at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  return <div className="show-diagnostics" role="status" style={{ flexBasis: '100%', marginTop: 8, padding: '8px 10px', border: '1px dashed #96ad9a', borderRadius: 8, background: '#f6faf6', color: '#173d2b', font: '600 13px/1.5 Arial, sans-serif' }}>
    <div>Show: {classic ? 'animazione classica' : 'show 3D'} · audio {audioOn ? 'attivo' : 'spento'} · in coda: {queue.items.length ? queue.items.map(i => String(i.number).padStart(2, '0')).join(', ') : 'nessuno'}</div>
    <div>Ultimi numeri ricevuti: {queue.received.length ? queue.received.map(r => `${String(r.number).padStart(2, '0')} alle ${time(r.at)}`).join(' · ') : 'nessuno da quando la pagina è aperta'}</div>
  </div>;
}

// --- Scelta della qualità ----------------------------------------------------------------

function pickTier(): Tier {
  const forced = new URLSearchParams(window.location.search).get('qualita');
  if (forced === 'alta') return 'high';
  if (forced === 'leggera') return 'lite';
  if (forced === '2d') return '2d';
  if (forced === 'ridotto' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'reduced';
  if (!hasHardwareWebGL()) return '2d';
  const nav = navigator as Navigator & { deviceMemory?: number };
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const small = Math.min(window.screen.width, window.screen.height) < 700;
  const weak = (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4;
  return coarse || small || weak || prefersSavingData() ? 'lite' : 'high';
}

// --- Palco --------------------------------------------------------------------------------

export function CinematicStage({ queue, visible, connection = 'ok' }: { queue: ShowQueue; visible: boolean; connection?: 'loading' | 'ok' | 'error' }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<ShowEngine | null>(null);
  const [tier, setTier] = useState<Tier | null>(null);
  const [engineState, setEngineState] = useState<'idle' | 'loading' | 'ready' | 'failed'>('idle');
  /** Numero (chiave) passato all'animazione classica perché il 3D non era pronto o non coincideva. */
  const [classicKey, setClassicKey] = useState<string | null>(null);
  const classic = useClassicMode();
  const idleMode = useIdleMode();
  const audio = useAudioState();
  useAudioUnlockOnGesture();

  // ?classica=1 / ?classica=0 dall'indirizzo, tasto C da tastiera: emergenza attivabile anche durante l'evento.
  useEffect(() => {
    const forced = new URLSearchParams(window.location.search).get('classica');
    if (forced === '1' || forced === '0') setClassicMode(forced === '1');
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'c' && event.key !== 'C') return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
      setClassicMode(!readClassic());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ?attesa=0 oppure tasto I: ritorno rapido al tabellone, senza disattivare gli annunci.
  useEffect(() => {
    const preference = new URLSearchParams(window.location.search).get('attesa');
    if (preference === '0' || preference === '1') setIdleMode(preference === '1');
    const onKey = (event: KeyboardEvent) => {
      if ((event.key !== 'i' && event.key !== 'I') || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || ['INPUT','TEXTAREA','SELECT'].includes(target.tagName))) return;
      setIdleMode(!readIdle());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Prova (?prova=NN): mostra lo show con un numero scritto a mano, marcato "PROVA". Solo su questo dispositivo.
  const { enqueue } = queue;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- la qualità dipende dal dispositivo: si sceglie dopo il montaggio
    setTier(pickTier());
    const test = Number(new URLSearchParams(window.location.search).get('prova'));
    if (validNumber(test)) {
      const id = window.setTimeout(() => enqueue([test], { test: true, mode: 'full' }), 600);
      return () => window.clearTimeout(id);
    }
  }, [enqueue]);

  // Motore 3D preparato in anticipo, a pagina caricata: quando arriva un numero lo show parte subito.
  useEffect(() => {
    // In modalità classica il 3D non si carica nemmeno: il dispositivo resta leggero.
    if ((tier !== 'high' && tier !== 'lite') || classic) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- il motore non serve
      setEngineState('idle');
      return;
    }
    let disposed = false;
    setEngineState('loading');
    const canvas = canvasRef.current!;
    const onLost = (event: Event) => { event.preventDefault(); engineRef.current = null; setEngineState('failed'); };
    canvas.addEventListener('webglcontextlost', onLost);
    (async () => {
      await whenIdleAfterLoad(1500);
      if (disposed) return;
      const { createShowEngine } = await import('../../lib/cinematicShow/scene');
      if (disposed) return;
      const engine = await createShowEngine(canvas, tier);
      if (disposed) { engine.dispose(); return; }
      engineRef.current = engine;
      setEngineState('ready');
    })().catch(() => { if (!disposed) setEngineState('failed'); });
    const onResize = () => engineRef.current?.resize();
    window.addEventListener('resize', onResize);
    return () => {
      disposed = true;
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('webglcontextlost', onLost);
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [tier, classic]);

  const current = queue.items[0] ?? null;
  const wants3d = (tier === 'high' || tier === 'lite') && !classic && engineState !== 'failed';
  const use3d = wants3d && classicKey !== current?.key;
  const ready = current !== null && tier !== null && (use3d ? engineState === 'ready' : true);
  const mode: ShowMode = current?.mode ?? (queue.items.length > 1 ? 'compact' : 'full');
  // Numero arrivato ma 3D non ancora pronto: resta il pre-show, non il tabellone.
  const idle = idleMode && tier !== null && (current === null || !ready);
  const idleThree = wants3d && engineState === 'ready';

  const outerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const messageRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const [announced, setAnnounced] = useState('');
  const visibleRef = useRef(visible);
  useEffect(() => {
    visibleRef.current = visible;
    if (!visible) showAudio.pause(); else showAudio.resume();
  }, [visible]);

  // --- Attesa ---
  const canvasLayer = useRef<HTMLCanvasElement>(null);
  const gateRef = useRef<HTMLDivElement>(null);
  const idleDrive = useRef<IdleDrive | null>(null);
  /** Secondi dall'inizio del pre-show: unico orologio di scena, scritte e musica. */
  const idleClock = useRef({ t: 0, three: false, at: -1e9 });
  /** Lo show precedente è finito in dissolvenza: il prossimo non riparte dal buio. */
  const chained = useRef(false);
  const continues = useRef({ idleMode, waiting: 0 });
  useEffect(() => { continues.current = { idleMode, waiting: queue.items.length - 1 }; }, [idleMode, queue.items.length]);

  /** Dissolvenza incrociata: l'ultimo fotogramma resta sopra la scena nuova e svanisce. Mai uno schermo nero. */
  /** Va chiamata subito dopo un render, nello stesso istante: poi il browser svuota l'immagine WebGL. */
  const holdFrame = useCallback((seconds: number = PRESHOW.crossfade) => {
    const from = canvasRef.current, to = canvasLayer.current;
    if (!from || !to || !from.width) return;
    if (to.width !== from.width || to.height !== from.height) { to.width = from.width; to.height = from.height; }
    to.getContext('2d')?.drawImage(from, 0, 0);
    to.getAnimations().forEach(a => a.cancel());
    to.animate([{ opacity: 1 }, { opacity: 0 }], { duration: seconds * 1000, easing: 'ease-in-out', fill: 'backwards' });
  }, []);

  // Orologio del pre-show. Non imposta numeri; si ferma appena uno show è pronto a partire.
  useEffect(() => {
    if (!idle || !visible) return;
    const engine = idleThree ? engineRef.current : null;
    const clock = idleClock.current;
    const still = tier === 'reduced';
    const params = new URLSearchParams(window.location.search);
    // Solo per controllo: ?attesa=1&scena=27 ferma il pre-show a quel secondo del ciclo.
    const frozen = params.has('scena') ? Number(params.get('scena')) : NaN;
    const governor = createGovernor(PACES[engine && tier === 'high' ? 'high' : 'lite']);
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const fps = still ? 4 : governor.pace.fps;
      // Margine di 4 ms: senza, a 60 Hz un fotogramma su due arriva "troppo presto" e il ritmo zoppica.
      if (last && now - last < 1000 / fps - 4) return;
      const ms = last ? now - last : 1000 / fps;
      last = now;
      let dt = Math.min(0.1, ms / 1000);
      const heard = showAudio.idlePhase();
      if (heard !== null) {
        // Piccola correzione verso la musica: dopo ore, luci e accenti coincidono ancora.
        const gap = ((heard - loopTime(clock.t) + PRESHOW.loop * 1.5) % PRESHOW.loop) - PRESHOW.loop / 2;
        dt += Math.max(-0.4 * dt, Math.min(0.4 * dt, gap * 0.04));
      }
      clock.t = Number.isFinite(frozen) ? frozen : clock.t + dt;
      clock.three = !!engine;
      clock.at = now;
      engine?.renderIdle(clock.t);
      idleDrive.current?.frame(clock.t, !engine, still);
      if (!still && governor.push(ms) && engine) engine.setPace(governor.pace.scale, governor.pace.bloom);
      if (outerRef.current) outerRef.current.dataset.pace = String(governor.level);
    };
    raf = requestAnimationFrame(tick);
    const onResize = () => idleDrive.current?.resize();
    window.addEventListener('resize', onResize);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', onResize); };
  }, [idle, idleThree, visible, tier]);

  // Musica d'attesa: solo dopo il gesto che ha acceso l'audio.
  useEffect(() => {
    if (!idle || !audio.on || classic) return;
    void showAudio.startIdle(() => loopTime(idleClock.current.t)).catch(() => {});
    return () => showAudio.stopIdle();
  }, [idle, audio.on, classic]);

  // Lo schermo del portatile non si spegne mentre la pagina è in mostra; il puntatore sparisce da solo.
  useEffect(() => {
    if (!visible || !idleMode) return;
    let lock: WakeLockSentinel | null = null;
    let done = false;
    navigator.wakeLock?.request('screen').then(l => { if (done) void l.release(); else lock = l; }).catch(() => {});
    let timer = 0;
    const root = document.documentElement;
    const awake = () => {
      root.classList.remove('show-quiet');
      window.clearTimeout(timer);
      timer = window.setTimeout(() => root.classList.add('show-quiet'), 4000);
    };
    awake();
    const events = ['pointermove', 'pointerdown', 'keydown'] as const;
    events.forEach(ev => window.addEventListener(ev, awake, { passive: true }));
    return () => {
      done = true;
      void lock?.release().catch(() => {});
      window.clearTimeout(timer);
      root.classList.remove('show-quiet');
      events.forEach(ev => window.removeEventListener(ev, awake));
    };
  }, [visible, idleMode]);

  const { finish, started, report, resumeRef } = queue;
  const currentKey = current?.key ?? null;
  const currentNumber = current?.number ?? null;
  const currentTest = !!current?.test;

  // Il 3D non è pronto in tempo: questo numero va subito in animazione classica, senza attese.
  useEffect(() => {
    if (!currentKey || !wants3d || engineState === 'ready') return;
    const id = window.setTimeout(() => setClassicKey(currentKey), ENGINE_WAIT_MS);
    return () => window.clearTimeout(id);
  }, [currentKey, wants3d, engineState]);

  // Orologio dello show: avanza solo con la pagina visibile; tutto il resto legge il tempo t.
  useEffect(() => {
    if (!ready || currentKey === null || currentNumber === null) return;
    const item: ShowItem = { key: currentKey, number: currentNumber, test: currentTest };
    const range = use3d ? showRange(mode) : { from: 0, to: FALLBACK_SECONDS };
    let t = resumeRef.current?.key === item.key ? Math.min(Math.max(resumeRef.current.t, range.from), range.to - 0.5) : range.from;
    const resumed = resumeRef.current?.key === item.key;
    resumeRef.current = null;
    started(item, mode);
    const engine = use3d ? engineRef.current : null;
    engine?.setNumber(item.number);
    // Controllo: la scena deve disegnare esattamente il numero ricevuto, cifre e pallina.
    const drawn = engine?.shown() ?? null;
    if (engine && (!drawn || drawn.digits !== numberDigits(item.number) || drawn.ball !== item.number)) {
      console.error('Show 3D: il numero disegnato non coincide con quello ricevuto, uso l’animazione classica.', { ricevuto: item.number, disegnato: drawn });
      setClassicKey(item.key);
      return;
    }
    const outer = outerRef.current;
    if (outer) outer.dataset.drawn = drawn ? `${drawn.digits}|${drawn.ball}` : `classica|${item.number}`;
    engine?.resize();
    setAnnounced(use3d ? '' : `Numero scelto: ${item.number}`);
    live.t = t; live.to = range.to; live.running = true; live.sound = use3d;
    // Solo nelle prove: ?prova=NN&istante=19 ferma lo show a quel secondo, per controllare un'inquadratura.
    const frozen = item.test ? Number(new URLSearchParams(window.location.search).get('istante')) : NaN;
    const isFrozen = Number.isFinite(frozen) && frozen > 0;
    // Dal pre-show 3D: prima le luci convergono (gather), poi lo show parte dal suo primo secondo.
    const clock = idleClock.current;
    const linked = !!engine && clock.three && performance.now() - clock.at < 500 && !resumed && !isFrozen;
    let lead = linked ? PRESHOW.gather : 0;
    const music = () => { if (use3d && audioState.on && showAudio.unlocked) void showAudio.play(() => live.t, range.to); };
    if (linked) { live.running = false; if (audioState.on) void showAudio.cue().catch(() => {}); } else music();
    let last = performance.now();
    let raf = 0;
    let lastReport = 0;
    let slowFrames = 0;
    let frames = 0;
    let said = false;
    const fadeIn = range.from + 0.6;
    const smoothIn = linked || chained.current;
    chained.current = false;
    const fadeOutFrom = mode === 'compact' ? range.to - 0.8 : SHOW.fadeOut;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!visibleRef.current) return;
      const stage = stageRef.current;
      const gate = gateRef.current;
      if (lead > 0 && engine) {
        lead -= dt;
        clock.t += dt;
        const k = 1 - Math.max(0, lead) / PRESHOW.gather;
        engine.renderIdle(clock.t, k);
        if (stage) stage.style.opacity = '1';
        if (gate) gate.style.opacity = String(0.9 * k ** 5);
        if (lead <= 0) { holdFrame(0.75); live.running = true; music(); }
        return;
      }
      t = isFrozen ? Math.min(frozen, range.to - 0.01) : t + dt;
      live.t = t;
      // Dopo questo numero riprende il pre-show o arriva il prossimo: si passa in dissolvenza, senza buio.
      const flowsOn = !!engine && (continues.current.idleMode || continues.current.waiting > 0);
      if (t >= range.to) {
        cancelAnimationFrame(raf);
        live.running = false;
        if (flowsOn) { engine.render(range.to - 0.001); holdFrame(); chained.current = true; }
        clock.t = 0;
        finish(item.key);
        return;
      }
      if (now - lastReport > 500) { lastReport = now; report(item.key, t); }
      if (!engine) return;
      engine.render(t);
      // Dispositivo in affanno: meno effetti, numero sempre leggibile.
      // 42 ms e non 34: su monitor a 30 Hz ogni fotogramma dura 33 ms e gli effetti si spegnevano senza motivo.
      if (dt > 0.042) slowFrames++;
      if (++frames % 60 === 0) {
        if (slowFrames > 30) engine.downgrade();
        slowFrames = 0;
      }
      const fade = window4(t, range.from - 0.01, fadeIn, fadeOutFrom, range.to + 0.0001);
      const textOut = t > fadeOutFrom ? fade : 1;
      if (stage) stage.style.opacity = String((t < fadeIn && smoothIn) || (t > fadeOutFrom && flowsOn) ? 1 : fade);
      if (gate) gate.style.opacity = String(linked ? 0.9 * Math.exp(-(t - range.from) * 2.3) : 0);
      const title = titleRef.current;
      if (title) {
        const k = window4(t, SHOW.title, SHOW.title + 0.45, SHOW.logoOut + 0.1, SHOW.countdown);
        title.style.opacity = String(k);
        title.style.transform = `translate(-50%, ${(1 - k) * 18}px)`;
        title.style.letterSpacing = `${0.32 - 0.1 * k}em`;
      }
      const label = labelRef.current;
      if (label) {
        const k = window4(t, SHOW.reveal + 0.5, SHOW.reveal + 1.0, SHOW.end, SHOW.end + 1);
        label.style.opacity = String(k * textOut);
        label.style.transform = `translate(-50%, ${(1 - k) * -14}px)`;
      }
      const message = messageRef.current;
      if (message) {
        const k = window4(t, SHOW.message, SHOW.message + 0.8, SHOW.end, SHOW.end + 1);
        message.style.opacity = String(k * textOut);
        message.style.transform = `translate(-50%, ${(1 - k) * 22}px) scale(${0.96 + 0.04 * k})`;
      }
      const flash = flashRef.current;
      if (flash) flash.style.opacity = String(flashAt(t));
      if (!said && t >= SHOW.reveal) { said = true; setAnnounced(`Numero scelto: ${item.number}`); }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      live.running = false;
      showAudio.stop();
    };
  }, [ready, currentKey, currentNumber, currentTest, use3d, mode, finish, started, report, resumeRef, holdFrame]);

  const skip = () => { if (current) finish(current.key); };
  const active = ready && current !== null;

  return <div ref={outerRef} className={`stage ${active ? 'on' : idle ? 'idle' : ''} ${use3d ? 'three' : 'flat'} ${idle && idleThree ? 'idle-three' : ''}`} data-number={active ? current.number : undefined} data-quality={tier ?? undefined} aria-hidden={!active && !idle}>
    <div ref={stageRef} className="stage-inner">
      <canvas key={classic ? 'classica' : 'show'} ref={canvasRef} className="stage-canvas" aria-hidden="true" />
      <canvas ref={canvasLayer} className="stage-canvas hold" aria-hidden="true" />
      <div ref={gateRef} className="gate" aria-hidden="true" />
      {active && use3d && <>
        <div className="vignette" aria-hidden="true" />
        <div ref={flashRef} className="flash" aria-hidden="true" />
        <div ref={titleRef} className="title" aria-hidden="true"><span>INSIEME OLTRE</span><i /><b>NUMERI SOLIDALI</b></div>
        <div ref={labelRef} className="label" aria-hidden="true">✦ NUMERO SCELTO ✦</div>
        <div ref={messageRef} className="message" aria-hidden="true">INSIEME, OGNI NUMERO VALE DI PIÙ</div>
      </>}
    </div>
    {idleMode && tier !== null && <IdleSpectacle driveRef={idleDrive} active={idle} three={idleThree} connection={connection} audioOn={audio.on} audioHint={audio.needsGesture && !classic} audioDisabled={classic} onAudio={() => void toggleAudio()} onShowBoard={() => setIdleMode(false)} />}
    {active && !use3d && <ShowFallback key={current.key} number={current.number} paused={!visible} />}
    {active && <div className="sr-only" role="status" aria-live="polite">{announced}</div>}
    {active && current.test && <div className="test-badge">PROVA · non è un numero registrato</div>}
    {active && <div className="stage-tools">
      {use3d && <button type="button" onClick={() => void toggleAudio()} aria-pressed={audio.on} aria-label={audio.on ? 'Disattiva audio dello show' : 'Attiva audio dello show'}>{audio.on ? '🔊' : '🔈'}</button>}
      <button type="button" onClick={() => setClassicMode(!classic)} aria-pressed={classic} title="Tasto C">{classic ? 'Show 3D' : 'Classica'}</button>
      <button type="button" onClick={skip}>Salta ›</button>
    </div>}
    <style jsx>{`
      .stage{position:fixed;inset:0;z-index:100;visibility:hidden;pointer-events:none;background:transparent}
      .stage.on,.stage.idle{visibility:visible;pointer-events:auto}
      :global(html:has(.stage.on,.stage.idle)){overflow:hidden}
      .stage.on.three,.stage.idle{background:#010b09}
      .stage-inner{position:absolute;inset:0;opacity:0}
      .stage.idle.idle-three .stage-inner{opacity:1!important}
      .stage.flat .stage-inner{display:none}
      .stage-canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
      .hold{opacity:0;pointer-events:none}
      .gate{position:absolute;inset:0;opacity:0;pointer-events:none;background:radial-gradient(circle at 50% 50%,#fffdf2 0%,#ffe9b0 14%,#ffc45c99 32%,#1f7a4d55 62%,transparent 88%);mix-blend-mode:screen}
      .vignette{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 50%,transparent 55%,#000a 100%);pointer-events:none}
      .flash{position:absolute;inset:0;opacity:0;background:radial-gradient(circle at 50% 50%,#fff 0%,#fff6d0 18%,#ffd36a99 40%,#5fd08a33 65%,transparent 85%);mix-blend-mode:screen;pointer-events:none}
      .title{position:absolute;left:50%;bottom:clamp(40px,13vh,150px);display:grid;justify-items:center;gap:clamp(4px,1vh,12px);opacity:0;text-align:center;white-space:nowrap;font-family:var(--font-body),Arial,sans-serif;color:#fff8e8;text-shadow:0 0 24px #ffcf6b88,0 2px 2px #0008}
      .title span{font-weight:800;font-size:clamp(22px,4.2vw,64px);background:linear-gradient(180deg,#fff8e1,#ffd36b 55%,#d08a1c);-webkit-background-clip:text;background-clip:text;color:transparent}
      .title i{display:block;width:clamp(60px,12vw,180px);height:2px;background:linear-gradient(90deg,transparent,#ffd36b,transparent)}
      .title b{font-weight:700;font-size:clamp(14px,2.1vw,32px);color:#bff5d2;letter-spacing:.4em}
      .label{position:absolute;left:50%;top:clamp(18px,7vh,80px);opacity:0;white-space:nowrap;font-family:var(--font-body),Arial,sans-serif;font-weight:800;font-size:clamp(16px,2.6vw,40px);letter-spacing:.22em;color:#ffe7a6;text-shadow:0 0 18px #ffc45c99,0 2px 3px #000,0 0 6px #000c}
      .message{position:absolute;left:50%;bottom:clamp(22px,7vh,90px);opacity:0;width:max-content;max-width:94vw;text-align:center;text-wrap:balance;font-family:var(--font-display),Georgia,serif;font-weight:700;font-size:clamp(20px,3.6vw,58px);line-height:1.15;color:#fff8e8;text-shadow:0 0 30px #ffcf6b77,0 2px 3px #000,0 0 8px #000c}
      .test-badge{position:absolute;left:12px;top:12px;padding:6px 12px;border-radius:999px;background:#a33138;color:#fff;font:700 13px/1.2 Arial,sans-serif;letter-spacing:.05em;z-index:200}
      .stage-tools{position:absolute;right:12px;bottom:12px;display:flex;gap:8px;z-index:200;pointer-events:auto;opacity:.4;transition:opacity .2s}
      .stage-tools:hover,.stage-tools:focus-within{opacity:1}
      .stage-tools button{padding:8px 12px;border:1px solid #ffffff55;border-radius:10px;background:#0009;color:#fff;font:600 14px Arial,sans-serif;cursor:pointer}
      .sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
      @media(max-width:600px){.title b{letter-spacing:.25em}.label{letter-spacing:.14em}}
    `}</style>
  </div>;
}

// --- Animazione classica: la stessa di prima dello show 3D ------------------------------
// Usata in modalità classica, senza scheda grafica adatta e con "riduci movimento".

function ShowFallback({ number, paused }: { number: number; paused: boolean }) {
  const digits = String(number).padStart(2, '0');
  return <div className={`celebration ${paused ? 'paused' : ''}`}>
    <div className="closing-logo" aria-hidden="true"><img src="/insieme-oltre-logo.png" alt="" /></div>
    <div className="flash" aria-hidden="true" /><div className="rays" aria-hidden="true" /><div className="halo" aria-hidden="true" />
    <div className="orbit orbit-one" aria-hidden="true"><i /></div><div className="orbit orbit-two" aria-hidden="true"><i /></div>
    {Array.from({ length: 24 }, (_, i) => <i key={`confetti-${i}`} className="confetti" style={{ left: `${(i * 43) % 100}%`, animationDelay: `${(i % 12) * -.5}s`, backgroundColor: ['#ffd56d', '#fff4cf', '#ed635c', '#91c29e'][i % 4] }} aria-hidden="true" />)}
    {Array.from({ length: 18 }, (_, i) => <i key={i} className="spark" style={{ left: `${5 + (i * 37) % 90}%`, top: `${8 + (i * 53) % 80}%`, animationDelay: `${(i % 6) * .2}s` }} aria-hidden="true" />)}
    <div className="celebration-card">
      <div className="brand"><img src="/insieme-oltre-logo.png" alt="Insieme Oltre ODV" /></div>
      <span>✦ NUMERO SCELTO ✦</span>
      <strong className="assembled-number" aria-label={`Numero ${number}`}>
        {digits.split('').map((value, index) => <span className={`digit digit-${index}`} key={index} aria-hidden="true"><span className="reel" style={{ '--stop': 30 + Number(value) } as React.CSSProperties}>{Array.from({ length: 31 + Number(value) }, (_, n) => <b key={n}>{n % 10}</b>)}</span></span>)}
        <span className="burst-ring" aria-hidden="true" />
        {Array.from({ length: 32 }, (_, i) => <span className="burst-ray" key={i} style={{ transform: `translate(-50%, -50%) rotate(${i * 11.25}deg)` }} aria-hidden="true"><i /></span>)}
      </strong>
      <small>Un numero, un sorriso in più!</small><em>Grazie per il tuo sostegno</em>
    </div>
    <style jsx>{`
      .celebration{position:fixed;inset:0;z-index:100;display:grid;place-items:center;overflow:hidden;background:radial-gradient(ellipse at 50% 50%,#135640 0%,#062d27 45%,#01130f 100%);perspective:1200px;pointer-events:none}
      .closing-logo{position:absolute;z-index:5;display:grid;place-items:center;width:clamp(210px,32vw,420px);aspect-ratio:1;border-radius:50%;background:#fffaf0;border:4px solid #ffdf88;box-shadow:0 0 70px #ffd867b0,0 20px 70px #0009;opacity:0;animation:closingLogo 10s ease both}
      .closing-logo img{width:88%;height:88%;object-fit:contain;filter:drop-shadow(0 4px 4px #123b2430)}
      @keyframes closingLogo{0%,74%{opacity:0;transform:scale(.5) rotateY(-100deg)}82%,94%{opacity:1;transform:scale(1) rotateY(0)}100%{opacity:0;transform:scale(1.08)}}
      .flash{position:absolute;inset:0;z-index:4;pointer-events:none;opacity:0;background:radial-gradient(circle,#fff 0%,#fff5bf 15%,#ffb934aa 35%,transparent 75%);animation:flash 10s ease-out both;mix-blend-mode:screen}
      @keyframes flash{0%,36%{opacity:0}38%{opacity:.95}44%,100%{opacity:0}}
      .rays{position:absolute;width:160vmax;height:160vmax;background:repeating-conic-gradient(from 0deg,transparent 0deg 12deg,#fbd57b18 13deg 22deg,transparent 23deg 30deg);animation:spin 24s linear infinite}
      .spark{position:absolute;width:clamp(7px,1vw,16px);aspect-ratio:1;background:#ffe69a;transform:rotate(45deg);box-shadow:0 0 18px 5px #f4c252aa;animation:twinkle 1.4s ease-in-out infinite alternate}
      .celebration-card{position:relative;display:grid;place-items:center;gap:clamp(5px,1vh,12px);padding:clamp(75px,9vw,115px) clamp(30px,5vw,70px) clamp(20px,3vw,40px);margin-top:clamp(24px,3vh,40px);border:1px solid #f9df8755;border-radius:32px;background:radial-gradient(ellipse at center,#28725666,#062e2788 70%,#041f1ae8);color:#fff7d4;transform-style:preserve-3d;box-shadow:0 24px 80px #0009,inset 0 0 60px #9ff1a012,0 0 65px #ffc94a33;animation:stageReveal 10s ease both}
      @keyframes stageReveal{0%{opacity:0;transform:scale(.92)}8%,70%{opacity:1;transform:scale(1)}78%,100%{opacity:0;transform:scale(1.05)}}
      .brand{position:absolute;top:0;left:50%;width:clamp(112px,14vw,180px);height:clamp(112px,14vw,180px);border:4px solid #f5d378;border-radius:50%;background:#fffaf0;display:grid;place-items:center;box-shadow:0 10px 24px #06362688,0 0 35px #fff3bb;transform:translate(-50%,-55%);animation:brandEnter 10s ease both}
      .brand img{width:88%;height:88%;object-fit:contain;filter:drop-shadow(0 3px 2px #123b2430)}
      .halo{position:absolute;width:min(78vw,750px);aspect-ratio:1;border:2px solid #ffe49688;border-radius:50%;box-shadow:0 0 0 20px #f4c25210,0 0 0 55px #f4c2520d,0 0 80px #ffdb7c88;animation:halo 3s ease-in-out infinite alternate}
      .confetti{position:absolute;top:-8%;width:clamp(7px,.8vw,13px);height:clamp(13px,1.7vw,24px);border-radius:2px;box-shadow:0 0 10px #ffe4a655;animation:fall 5.5s linear infinite}
      @keyframes brandEnter{0%{opacity:0;transform:translate(-50%,-55%) translateZ(100px) rotateY(-240deg) scale(.3)}15%{opacity:1;transform:translate(-50%,-55%) translateZ(100px) rotateY(20deg) scale(1.1)}25%,65%{opacity:1;transform:translate(-50%,-55%) translateZ(70px) rotateY(0) scale(1)}78%{transform:translate(-50%,-55%) translateZ(70px) rotateY(360deg) scale(1)}100%{opacity:1;transform:translate(-50%,-55%) translateZ(70px) rotateY(360deg) scale(1)}}
      .orbit{position:absolute;width:min(78vw,760px);height:min(32vw,300px);border:2px solid #ffd87360;border-radius:50%;transform-style:preserve-3d;animation:orbitTurn 9s linear infinite}
      .orbit-two{width:min(65vw,620px);height:min(25vw,230px);animation-duration:12s;animation-direction:reverse;opacity:.7}.orbit i{position:absolute;top:50%;left:-10px;width:clamp(16px,2.4vw,30px);aspect-ratio:1;border-radius:50%;background:radial-gradient(circle at 30% 25%,#fff8d2,#ffd052 38%,#9c630c 85%);box-shadow:0 0 25px #ffd85c}
      @keyframes orbitTurn{from{transform:rotateX(70deg) rotateZ(0deg)}to{transform:rotateX(70deg) rotateZ(360deg)}}
      @keyframes halo{from{transform:scale(.88);opacity:.5}to{transform:scale(1.08);opacity:1}}@keyframes fall{0%{transform:translateY(-5vh) rotate(0deg);opacity:0}10%{opacity:1}90%{opacity:1}100%{transform:translateY(115vh) rotate(720deg);opacity:0}}
      .celebration-card > span,.celebration-card small{font-weight:800;letter-spacing:.08em;font-size:clamp(17px,2.1vw,30px);text-align:center}.celebration-card em{font-size:clamp(14px,1.5vw,22px);font-style:normal;font-weight:700}
      .assembled-number{position:relative;display:flex;justify-content:center;line-height:1;font-size:clamp(150px,28vw,360px);font-weight:900;letter-spacing:-.06em;perspective:900px;transform-style:preserve-3d}
      .digit{position:relative;z-index:2;display:block;overflow:hidden;height:1.04em;width:.65em;line-height:1;text-align:center;color:#ffe485;text-shadow:1px 2px 0 #c99738,2px 4px 0 #b88120,3px 6px 0 #a96a16,4px 8px 0 #86500e,0 0 38px #ffcd4cb0;backface-visibility:hidden}
      .reel{display:block;transform:translateY(calc(var(--stop) * -1em));animation:reelRoll 3.7s cubic-bezier(.12,.72,.18,1) both}.digit-0 .reel{animation-duration:3.1s}.reel b{display:block;height:1em;font:inherit;line-height:1;font-weight:900}
      @keyframes reelRoll{from{transform:translateY(0)}to{transform:translateY(calc(var(--stop) * -1em))}}
      .burst-ring{position:absolute;z-index:1;top:50%;left:50%;width:35%;aspect-ratio:1;border:8px solid #fff9ce;border-radius:50%;box-shadow:0 0 25px 10px #ffe58d, inset 0 0 25px #fff3b6;opacity:0;animation:shockwave 10s ease-out both;pointer-events:none}
      .burst-ray{position:absolute;z-index:3;top:50%;left:50%;width:1px;height:1px;pointer-events:none}.burst-ray i{display:block;width:clamp(10px,1.6vw,22px);height:clamp(18px,2.5vw,36px);border-radius:50%;background:radial-gradient(circle,#fff 0%,#ffe25a 40%,#f28a2b 85%);box-shadow:0 0 18px #fff09b;opacity:0;animation:explode 10s ease-out both}
      @keyframes shockwave{0%,36%{opacity:0;transform:translate(-50%,-50%) scale(.1)}38%{opacity:1;transform:translate(-50%,-50%) scale(.35)}52%,100%{opacity:0;transform:translate(-50%,-50%) scale(9)}}
      @keyframes explode{0%,36%{opacity:0;transform:translateY(0) scale(.1)}38%{opacity:1;transform:translateY(-25px) scale(1.6)}53%,100%{opacity:0;transform:translateY(clamp(-700px,-60vw,-300px)) scale(.25)}}
      @keyframes spin{to{transform:rotate(360deg)}}@keyframes twinkle{from{opacity:.2;transform:rotate(45deg) scale(.6)}to{opacity:1;transform:rotate(135deg) scale(1.3)}}
      .paused *{animation-play-state:paused!important}
      @media(prefers-reduced-motion:reduce){.celebration-card,.digit,.reel,.brand,.halo,.confetti,.rays,.spark,.orbit,.burst-ring,.burst-ray i,.flash{animation:none}.closing-logo{display:none}}
    `}</style>
  </div>;
}
