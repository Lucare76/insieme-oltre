// Regia dell'esperienza "Se ci sei tu": tempi, frasi e momenti visivi.
// Per regolare la sincronizzazione con la canzone basta cambiare i secondi qui sotto, senza toccare i componenti.

export const musicTrack = {
  title: "Se ci sei tu",
  artist: "Insieme Oltre",
  /** Solo file realmente presenti in /public/audio (es. aggiungere qui il .m4a quando ci sarà). */
  sources: [
    { src: "/audio/se-ci-sei-tu.mp3", type: "audio/mpeg" },
  ],
  /** Durata indicativa (3:20), mostrata finché il browser non legge quella reale. */
  duration: 200,
} as const;

/**
 * - whisper: frase delicata, più piccola
 * - rise: frase che sale piano dal basso
 * - hero: primo ritornello, grande e luminoso al centro (i nomi si abbassano)
 * - hero-sober: secondo ritornello, stesso linguaggio ma più asciutto
 * - hero-final: ritornello finale, più intimo ed emozionale
 * - together: tutti i nomi tornano insieme
 */
export type MusicCueEffect = "whisper" | "rise" | "hero" | "hero-sober" | "hero-final" | "together";

export type MusicCue = {
  startTime: number;
  endTime: number;
  text: string;
  effect: MusicCueEffect;
};

// Tempi in secondi misurati sulla traccia (in commento il momento in cui la frase viene cantata).
// Ogni frase entra ~0,3-0,5 s prima della voce; fra due frasi resta il tempo della dissolvenza di uscita (~0,8 s),
// così non sono mai visibili due frasi insieme.
export const musicTimeline: MusicCue[] = [
  // Prima strofa
  { startTime: 29.2, endTime: 32.4, text: "Dalla scuola fino al mare.", effect: "whisper" }, // 29,6–31,4
  { startTime: 35.3, endTime: 37.2, text: "Metti il tuo sogno vicino al mio.", effect: "rise" }, // 35,7–37,5
  // Primo ritornello
  { startTime: 38.0, endTime: 41.2, text: "Se ci sei tu.", effect: "hero" }, // 38,4–41
  { startTime: 47.9, endTime: 51.0, text: "Passaparola, io ci sto.", effect: "rise" }, // 48,3–50,5
  // Seconda strofa
  { startTime: 70.5, endTime: 73.4, text: "Prima il mio nome, poi tutto il resto.", effect: "rise" }, // 70,9–73,0
  { startTime: 80.7, endTime: 83.6, text: "Cose da dare, cose da imparare.", effect: "whisper" }, // 81,0–83,0
  { startTime: 90.4, endTime: 93.4, text: "Sono le cose di tutti i giorni.", effect: "rise" }, // 90,9–92,9
  // Secondo ritornello: più sobrio
  { startTime: 96.1, endTime: 99.4, text: "Se ci sei tu.", effect: "hero-sober" }, // 96,5–98,8
  { startTime: 104.4, endTime: 106.3, text: "Insieme Oltre.", effect: "whisper" }, // 104,8–106,1
  // Ponte
  { startTime: 128.1, endTime: 132.2, text: "A volte pesa pensare al domani.", effect: "whisper" }, // 128,5–131,7
  { startTime: 135.5, endTime: 138.7, text: "Famiglie, amici, la stessa voglia.", effect: "whisper" }, // 135,9–138,9
  { startTime: 139.5, endTime: 144.2, text: "Aprire porte e far entrare la vita.", effect: "rise" }, // 139,9–143,7
  // Ritornello finale
  { startTime: 151.4, endTime: 154.6, text: "Se ci sei tu.", effect: "hero-final" }, // 151,8–154,4
  { startTime: 162.1, endTime: 164.2, text: "Passaparola, io ci sto.", effect: "rise" }, // 162,5–163,9
  // Chiusura: "Vieni anche tu", con tutti i nomi insieme
  { startTime: 192.9, endTime: 196.9, text: "Vieni anche tu.", effect: "together" }, // 193,6–196,7
];

/**
 * Momenti in cui può comparire una foto: nelle pause strumentali e nei passaggi senza frase al centro.
 * Ogni foto finisce di sparire prima della frase successiva.
 */
export const photoMoments = [
  { startTime: 57.5, endTime: 65.5 }, // dopo il primo ritornello: "vieni anche tu" e lo strumentale
  { startTime: 84.2, endTime: 89.6 }, // "una partita, un pomeriggio…"
  { startTime: 113.0, endTime: 121.0 }, // dopo il secondo ritornello: "vieni anche tu… insieme oltre"
];

export const musicMoments = {
  /** I nomi entrano durante l'introduzione e la prima strofa... */
  namesStart: 1.5,
  /** ...e sono tutti comparsi prima della prima frase, qualunque sia il loro numero. */
  namesAllBy: 26,
  /** Dopo il ponte i nomi si attenuano, fino alla chiusura. */
  essentialFrom: 145,
  /** "Ognuno col suo nome…": tutti i nomi tornano insieme fino alla fine. */
  togetherFrom: 175,
  /** Dopo l'ultimo "vieni anche tu" (la voce finisce a 196,7 s): compare "Insieme Oltre"... */
  finaleBrandFrom: 197.1,
  /** ...poi lo slogan. I pulsanti arrivano solo a brano concluso. */
  finaleSloganFrom: 198.5,
} as const;

/** idle → intro → constellation ↔ phrase/chorus → essential → together → finale */
export type MusicScene = "idle" | "intro" | "constellation" | "phrase" | "chorus" | "essential" | "together" | "finale";

const HERO_EFFECTS: MusicCueEffect[] = ["hero", "hero-sober", "hero-final"];

export function activeCueIndex(time: number) {
  return musicTimeline.findIndex((cue) => time >= cue.startTime && time < cue.endTime);
}

export function activePhotoMoment(time: number) {
  const index = photoMoments.findIndex((moment) => time >= moment.startTime && time < moment.endTime);
  return index === -1 ? null : index;
}

export function musicSceneAt(time: number, started: boolean, ended: boolean): MusicScene {
  if (ended || (started && time >= musicMoments.finaleBrandFrom)) return "finale";
  if (!started) return "idle";
  if (time >= musicMoments.togetherFrom) return "together";
  const cue = musicTimeline[activeCueIndex(time)];
  if (cue && HERO_EFFECTS.includes(cue.effect)) return "chorus";
  if (time >= musicMoments.essentialFrom) return "essential";
  if (cue) return "phrase";
  if (time < musicMoments.namesStart + 4) return "intro";
  return "constellation";
}

/**
 * Il ritornello e la frase che lo segue subito (entro 1,5 s) sono un unico momento:
 * nella breve pausa fra i due e durante la seconda frase i nomi restano quasi fermi come nel ritornello.
 */
export function isChorusContinuation(time: number) {
  const index = musicTimeline.findIndex((cue, i) => {
    const previous = musicTimeline[i - 1];
    return previous && HERO_EFFECTS.includes(previous.effect) && !HERO_EFFECTS.includes(cue.effect)
      && cue.startTime - previous.endTime < 1.5 && time >= previous.endTime && time < cue.endTime;
  });
  return index !== -1;
}

/** Quanto del finale è visibile: 0 niente, 1 "Insieme Oltre", 2 anche lo slogan, 3 anche i pulsanti (brano finito). */
export function finaleStep(time: number, ended: boolean) {
  if (ended) return 3;
  if (time >= musicMoments.finaleSloganFrom) return 2;
  if (time >= musicMoments.finaleBrandFrom) return 1;
  return 0;
}

/** Secondo in cui compare il nome in posizione `index`: entrano uno alla volta, distribuiti nel tempo. */
export function nameRevealTime(index: number, count: number) {
  const span = musicMoments.namesAllBy - musicMoments.namesStart;
  const step = Math.min(6, span / Math.max(1, count - 1));
  return musicMoments.namesStart + index * step;
}

export function formatTime(seconds: number) {
  const safe = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}
