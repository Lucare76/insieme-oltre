"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Musica di sottofondo facoltativa e suoni al tocco, per tutto il sito pubblico.
 * - Parte solo premendo il pulsante, mai da sola. La scelta vale finché la scheda resta aperta
 *   (sessionStorage): cambiando pagina riprende al primo tocco, perché il browser lo richiede.
 * - Tutto è generato nel browser con Web Audio (nessun file da scaricare): accordi morbidi in do maggiore
 *   e qualche nota di campanella sparsa, a volume basso.
 * - Toccando un ragazzo nella foto di gruppo suona una campanella (evento "io:chime" da Group3D).
 * - Se parte il brano "Non veniamo da Marte" (o qualsiasi altro audio della pagina) la musica si abbassa
 *   fino al silenzio e riprende quando il brano si ferma; si ferma anche quando la scheda è nascosta.
 */
const KEY = "insieme-oltre-suono";
export const CHIME_EVENT = "io:chime";

// Do maggiore: Do, La-, Fa, Sol (note in Hz, registro grave e medio).
const CHORDS = [
  [130.81, 196.0, 261.63, 329.63],
  [110.0, 164.81, 220.0, 261.63],
  [87.31, 174.61, 220.0, 261.63],
  [98.0, 146.83, 196.0, 246.94],
];
// Pentatonica di do, in alto: suona sempre bene sopra qualsiasi accordo.
const BELLS = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];

type Engine = {
  ctx: AudioContext;
  master: GainNode;
  music: GainNode;
  fx: GainNode;
  timer: number;
  next: number;
  chord: number;
  bellAt: number;
};

function createEngine(): Engine | null {
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  // Un'eco morbida per dare spazio alle campanelle.
  const delay = ctx.createDelay(1);
  delay.delayTime.value = 0.34;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.28;
  const tone = ctx.createBiquadFilter();
  tone.type = "lowpass";
  tone.frequency.value = 2400;
  delay.connect(tone).connect(feedback).connect(delay);
  tone.connect(master);
  const music = ctx.createGain(); // si abbassa quando suona il brano della pagina
  music.connect(master);
  const fx = ctx.createGain();
  fx.connect(master);
  fx.connect(delay);
  music.connect(delay);
  return { ctx, master, music, fx, timer: 0, next: 0, chord: 0, bellAt: 0 };
}

/** Un accordo che entra e sfuma lentamente (pad). */
function pad(e: Engine, at: number, notes: number[], length: number) {
  const { ctx } = e;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 900;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(0.05, at + 2.5);
  gain.gain.setValueAtTime(0.05, at + length - 1);
  gain.gain.linearRampToValueAtTime(0, at + length + 2.5);
  filter.connect(gain).connect(e.music);
  for (const f of notes) {
    for (const [type, detune] of [["sine", -6], ["triangle", 5]] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.detune.value = detune;
      o.connect(filter);
      o.start(at);
      o.stop(at + length + 2.6);
    }
  }
}

/** Una nota di campanella: attacco breve, coda lunga, con un'armonica sopra. */
function bell(e: Engine, at: number, f: number, level: number, out: GainNode) {
  const { ctx } = e;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(level, at + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 2.6);
  gain.connect(out);
  for (const [mult, amp] of [[1, 1], [2.76, 0.22], [5.4, 0.06]]) {
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = f * mult;
    const g = ctx.createGain();
    g.gain.value = amp;
    o.connect(g).connect(gain);
    o.start(at);
    o.stop(at + 2.7);
  }
}

export function SoundToggle() {
  const [on, setOn] = useState(false);
  const engine = useRef<Engine | null>(null);
  const onRef = useRef(false);

  useEffect(() => {
    onRef.current = on;
  }, [on]);

  useEffect(() => {
    const ensure = () => (engine.current ??= createEngine());

    const schedule = () => {
      const e = engine.current;
      if (!e) return;
      const now = e.ctx.currentTime;
      // Un accordo ogni 8 secondi, preparato con un po' d'anticipo.
      while (e.next < now + 1) {
        if (e.next < now) e.next = now + 0.1;
        pad(e, e.next, CHORDS[e.chord % CHORDS.length], 8);
        e.chord++;
        e.next += 8;
      }
      // Ogni tanto una campanella.
      if (now > e.bellAt) {
        bell(e, now + 0.05, BELLS[Math.floor(Math.random() * BELLS.length)], 0.035, e.music);
        e.bellAt = now + 2.4 + Math.random() * 3.6;
      }
    };

    const start = async () => {
      const e = ensure();
      if (!e) return;
      await e.ctx.resume().catch(() => {});
      const now = e.ctx.currentTime;
      e.master.gain.cancelScheduledValues(now);
      e.master.gain.setValueAtTime(e.master.gain.value, now);
      e.master.gain.linearRampToValueAtTime(1, now + 1.5);
      if (!e.timer) {
        e.next = now + 0.1;
        e.bellAt = now + 2;
        schedule();
        e.timer = window.setInterval(schedule, 400);
      }
    };
    const stop = () => {
      const e = engine.current;
      if (!e) return;
      const now = e.ctx.currentTime;
      e.master.gain.cancelScheduledValues(now);
      e.master.gain.setValueAtTime(e.master.gain.value, now);
      e.master.gain.linearRampToValueAtTime(0, now + 0.8);
      window.clearInterval(e.timer);
      e.timer = 0;
      window.setTimeout(() => {
        if (!onRef.current) e.ctx.suspend().catch(() => {});
      }, 900);
    };

    // Il pulsante comunica con questo effetto tramite un evento, così start/stop restano qui.
    const onToggle = (ev: Event) => ((ev as CustomEvent<boolean>).detail ? start() : stop());
    window.addEventListener("io:sound", onToggle);

    // Campanella al tocco su un ragazzo.
    const onChime = (ev: Event) => {
      const e = engine.current;
      if (!onRef.current || !e) return;
      const i = (ev as CustomEvent<number>).detail ?? 0;
      bell(e, e.ctx.currentTime + 0.01, BELLS[((i % BELLS.length) + BELLS.length) % BELLS.length], 0.12, e.fx);
    };
    window.addEventListener(CHIME_EVENT, onChime);

    // Il brano della pagina ha la precedenza.
    const duck = (down: boolean) => {
      const e = engine.current;
      if (!e) return;
      const now = e.ctx.currentTime;
      e.music.gain.cancelScheduledValues(now);
      e.music.gain.setValueAtTime(e.music.gain.value, now);
      e.music.gain.linearRampToValueAtTime(down ? 0 : 1, now + (down ? 0.6 : 2));
    };
    const onPlay = (ev: Event) => ev.target instanceof HTMLMediaElement && duck(true);
    const onPause = (ev: Event) => ev.target instanceof HTMLMediaElement && duck(false);
    document.addEventListener("play", onPlay, true);
    document.addEventListener("pause", onPause, true);
    document.addEventListener("ended", onPause, true);

    const onVisibility = () => {
      const e = engine.current;
      if (!e || !onRef.current) return;
      if (document.hidden) e.ctx.suspend().catch(() => {});
      else e.ctx.resume().catch(() => {});
    };
    document.addEventListener("visibilitychange", onVisibility);

    // Scelta già fatta in questa scheda: il pulsante risulta acceso e la musica riparte al primo tocco.
    let resumeOnce: (() => void) | null = null;
    if (sessionStorage.getItem(KEY) === "1") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- stato letto dal browser dopo l'idratazione
      setOn(true);
      onRef.current = true;
      resumeOnce = () => {
        window.removeEventListener("pointerdown", resumeOnce!);
        window.removeEventListener("keydown", resumeOnce!);
        if (onRef.current) start();
      };
      window.addEventListener("pointerdown", resumeOnce);
      window.addEventListener("keydown", resumeOnce);
    }

    return () => {
      window.removeEventListener("io:sound", onToggle);
      window.removeEventListener(CHIME_EVENT, onChime);
      document.removeEventListener("play", onPlay, true);
      document.removeEventListener("pause", onPause, true);
      document.removeEventListener("ended", onPause, true);
      document.removeEventListener("visibilitychange", onVisibility);
      if (resumeOnce) {
        window.removeEventListener("pointerdown", resumeOnce);
        window.removeEventListener("keydown", resumeOnce);
      }
      const e = engine.current;
      if (e) {
        window.clearInterval(e.timer);
        e.ctx.close().catch(() => {});
        engine.current = null;
      }
    };
  }, []);

  const toggle = () => {
    const next = !on;
    setOn(next);
    onRef.current = next;
    sessionStorage.setItem(KEY, next ? "1" : "0");
    window.dispatchEvent(new CustomEvent("io:sound", { detail: next }));
  };

  return (
    <button
      type="button"
      className="sound-toggle"
      aria-pressed={on}
      aria-label={on ? "Musica di sottofondo accesa: premi per spegnerla" : "Accendi la musica di sottofondo e i suoni"}
      onClick={toggle}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
        <path className="sound-waves" d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      <span className="sound-toggle-label">{on ? "Suono acceso" : "Ascolta"}</span>
    </button>
  );
}
