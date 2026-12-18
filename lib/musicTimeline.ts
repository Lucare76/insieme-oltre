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
  /** Secondo in cui viene cantata ciascuna parola di `text` (stesso ordine delle parole separate da spazi). */
  words: number[];
};

// Il testo completo, riga per riga, con il momento in cui viene cantata ogni parola (misurato sulla traccia).
// La riga compare poco prima della voce e le parole si accendono mentre vengono cantate.
// Per correggere una parola basta cambiare il testo qui: il numero di parole deve restare uguale a quello dei tempi.
export const musicTimeline: MusicCue[] = [
  { startTime: 1.49, endTime: 5.90, text: "Vieni anche tu, Insieme Oltre.", effect: "whisper", words: [1.84, 2.44, 2.74, 3.48, 4.96] },
  { startTime: 5.90, endTime: 8.46, text: "Siamo di più.", effect: "whisper", words: [6, 6.56, 6.86] },
  { startTime: 9.91, endTime: 12.48, text: "Vieni anche tu.", effect: "whisper", words: [10.26, 10.58, 10.88] },
  { startTime: 15.05, endTime: 17.40, text: "Storie diverse da raccontare.", effect: "whisper", words: [15.4, 15.74, 16.16, 16.42] },
  { startTime: 17.40, endTime: 19.30, text: "Anche a casa succede così:", effect: "whisper", words: [17.44, 17.8, 17.94, 18.12, 18.64] },
  { startTime: 19.30, endTime: 21.96, text: "viene più facile parlare.", effect: "whisper", words: [19.57, 19.65, 19.88, 20.36] },
  { startTime: 25.21, endTime: 27.25, text: "Voglia di fare, di stare insieme", effect: "rise", words: [25.56, 25.84, 26, 26.34, 26.58, 26.84] },
  { startTime: 27.25, endTime: 29.30, text: "in un posto da costruire con te.", effect: "rise", words: [27.46, 27.54, 27.62, 28, 28.08, 28.78, 29.08] },
  { startTime: 29.30, endTime: 31.40, text: "Dalla scuola fino al mare,", effect: "rise", words: [29.34, 29.9, 30.44, 30.72, 31.02] },
  { startTime: 31.40, endTime: 33.45, text: "quante cose possiamo fare.", effect: "rise", words: [31.44, 31.92, 32.3, 32.7] },
  { startTime: 33.45, endTime: 35.50, text: "Tu cominci e poi provo anch'io,", effect: "rise", words: [33.52, 33.82, 34.12, 34.42, 34.6, 34.8] },
  { startTime: 35.50, endTime: 38.30, text: "metti il tuo sogno vicino al mio.", effect: "rise", words: [35.56, 35.98, 36.06, 36.16, 36.44, 37.02, 37.2] },
  { startTime: 38.30, endTime: 40.80, text: "Se ci sei tu, tu, tu,", effect: "hero", words: [38.34, 38.8, 39.04, 39.56, 40.28, 40.6] },
  { startTime: 40.80, endTime: 42.90, text: "questo mondo mi piace di più.", effect: "rise", words: [40.86, 41.38, 41.88, 42.06, 42.38, 42.6] },
  { startTime: 42.90, endTime: 44.90, text: "Con quel che sei, coi sogni che hai,", effect: "whisper", words: [42.96, 43.18, 43.38, 43.56, 43.82, 44.08, 44.4, 44.6] },
  { startTime: 44.90, endTime: 46.90, text: "c'è una strada che sceglierai.", effect: "whisper", words: [45.18, 45.26, 45.46, 45.92, 46.08] },
  { startTime: 46.90, endTime: 48.15, text: "Insieme Oltre,", effect: "rise", words: [46.96, 47.46] },
  { startTime: 48.15, endTime: 50.70, text: "passaparola: io ci sto.", effect: "rise", words: [48.22, 49.94, 50.22, 50.46] },
  { startTime: 50.70, endTime: 52.70, text: "Se ci sei tu, tu, tu,", effect: "hero", words: [50.8, 51.1, 51.32, 51.62, 52.24, 52.46] },
  { startTime: 52.70, endTime: 56.20, text: "il nostro giro si allarga di più.", effect: "rise", words: [52.8, 53.14, 53.42, 53.9, 54.04, 54.4, 54.6] },
  { startTime: 56.20, endTime: 58.86, text: "Vieni anche tu.", effect: "together", words: [56.34, 56.98, 57.26] },
  { startTime: 70.59, endTime: 73.05, text: "Prima il mio nome, poi tutto il resto.", effect: "rise", words: [70.94, 71.38, 71.5, 71.6, 72.02, 72.16, 72.42, 72.64] },
  { startTime: 73.05, endTime: 76.00, text: "Siediti un poco, te lo racconto.", effect: "rise", words: [73.12, 73.46, 73.66, 74.06, 74.18, 74.4] },
  { startTime: 76.61, endTime: 80.24, text: "Ma per conoscermi, vieni con me.", effect: "whisper", words: [76.96, 77.04, 77.34, 78.16, 78.32, 78.64] },
  { startTime: 80.69, endTime: 83.84, text: "Cose da dare, cose da imparare.", effect: "rise", words: [81.04, 81.34, 81.58, 81.94, 82.04, 82.24] },
  { startTime: 86.59, endTime: 89.45, text: "Una partita, un pomeriggio, un invito:", effect: "whisper", words: [86.94, 87.26, 87.9, 88.16, 88.96, 89.1] },
  { startTime: 89.45, endTime: 90.65, text: "ci vediamo là.", effect: "whisper", words: [89.5, 89.82, 89.98] },
  { startTime: 90.65, endTime: 92.90, text: "Sono le cose di tutti i giorni", effect: "rise", words: [90.74, 91.16, 91.52, 91.88, 92.1, 92.32, 92.54] },
  { startTime: 92.90, endTime: 96.10, text: "a farci dire: faccio parte anch'io.", effect: "rise", words: [92.94, 93.08, 93.46, 93.78, 94.06, 94.58] },
  { startTime: 96.10, endTime: 98.60, text: "Se ci sei tu, tu, tu,", effect: "hero-sober", words: [96.1, 96.7, 96.94, 97.44, 98, 98.46] },
  { startTime: 98.60, endTime: 100.70, text: "questo mondo mi piace di più.", effect: "rise", words: [98.78, 99.26, 99.72, 99.94, 100.22, 100.46] },
  { startTime: 100.70, endTime: 102.70, text: "Con quel che sei, coi sogni che hai,", effect: "whisper", words: [100.82, 101.08, 101.28, 101.46, 101.69, 101.92, 102.26, 102.46] },
  { startTime: 102.70, endTime: 104.70, text: "c'è una strada che sceglierai.", effect: "whisper", words: [103.02, 103.14, 103.32, 103.76, 103.92] },
  { startTime: 104.70, endTime: 105.95, text: "Insieme Oltre,", effect: "rise", words: [104.82, 105.34] },
  { startTime: 105.95, endTime: 108.50, text: "passaparola: io ci sto.", effect: "rise", words: [106.1, 107.9, 108.08, 108.28] },
  { startTime: 108.50, endTime: 110.50, text: "Se ci sei tu, tu, tu,", effect: "hero-sober", words: [108.66, 108.94, 109.14, 109.44, 110.04, 110.26] },
  { startTime: 110.50, endTime: 112.80, text: "il nostro giro si allarga di più.", effect: "rise", words: [110.58, 111.02, 111.26, 111.74, 111.86, 112.24, 112.4] },
  { startTime: 112.80, endTime: 115.50, text: "Vieni anche tu,", effect: "together", words: [114.44, 114.76, 115.14] },
  { startTime: 115.50, endTime: 118.68, text: "Insieme Oltre.", effect: "together", words: [116.5, 117.08] },
  { startTime: 127.94, endTime: 132.54, text: "A volte pesa pensare al domani.", effect: "whisper", words: [128.29, 128.88, 129.24, 129.88, 130.78, 130.94] },
  { startTime: 135.55, endTime: 139.75, text: "Famiglie, amici, la stessa voglia:", effect: "whisper", words: [135.9, 136.98, 138.16, 138.24, 138.82] },
  { startTime: 139.75, endTime: 143.55, text: "aprire porte e far entrare la vita.", effect: "rise", words: [139.8, 140.84, 141.52, 141.88, 142.04, 142.68, 143.08] },
  { startTime: 143.55, endTime: 148.54, text: "Da Ischia si sente, sempre più gente.", effect: "rise", words: [143.66, 144.38, 144.76, 144.96, 145.68, 146.62, 146.94] },
  { startTime: 148.73, endTime: 151.32, text: "Insieme Oltre.", effect: "rise", words: [149.08, 149.72] },
  { startTime: 151.43, endTime: 154.25, text: "Se ci sei tu, tu, tu,", effect: "hero-final", words: [151.78, 152.42, 152.64, 153.08, 153.78, 154.14] },
  { startTime: 154.25, endTime: 156.35, text: "questo mondo mi piace di più.", effect: "rise", words: [154.44, 154.92, 155.38, 155.6, 155.88, 156.12] },
  { startTime: 156.35, endTime: 158.35, text: "Con quel che sei, coi sogni che hai,", effect: "whisper", words: [156.46, 156.68, 156.92, 157.08, 157.23, 157.38, 157.54, 157.69] },
  { startTime: 158.35, endTime: 160.35, text: "c'è una strada che sceglierai.", effect: "whisper", words: [158.64, 158.74, 158.94, 159.4, 159.62] },
  { startTime: 160.35, endTime: 161.60, text: "Insieme Oltre,", effect: "rise", words: [160.38, 160.94] },
  { startTime: 161.60, endTime: 164.15, text: "passaparola: io ci sto.", effect: "rise", words: [161.72, 163.56, 163.64, 163.88] },
  { startTime: 164.15, endTime: 166.15, text: "Se ci sei tu, tu, tu,", effect: "hero-final", words: [164.16, 164.52, 164.72, 165, 165.36, 165.76] },
  { startTime: 166.15, endTime: 169.60, text: "il nostro giro si allarga di più.", effect: "rise", words: [166.1, 166.58, 166.86, 167.3, 167.42, 167.76, 168] },
  { startTime: 169.60, endTime: 171.00, text: "Vieni anche tu,", effect: "together", words: [169.7, 170.34, 170.64] },
  { startTime: 171.00, endTime: 175.00, text: "Insieme Oltre, siamo di più.", effect: "together", words: [171.64, 172.56, 173.7, 174.28, 174.66] },
  { startTime: 175.00, endTime: 179.30, text: "Ognuno col suo nome, ognuno coi sogni suoi:", effect: "together", words: [175.14, 175.81, 176.48, 176.7, 177.42, 177.88, 178.34, 178.68] },
  { startTime: 179.30, endTime: 182.40, text: "Insieme Oltre.", effect: "together", words: [179.36, 180.42] },
  { startTime: 192.71, endTime: 195.35, text: "Vieni anche tu.", effect: "together", words: [193.06, 194, 194.28] },
  { startTime: 195.35, endTime: 197.80, text: "Vieni anche tu.", effect: "together", words: [195.47, 195.94, 196.2] },
];

/**
 * Momenti in cui compare una foto dei ragazzi: solo negli strumentali, dove non si canta.
 * Ogni foto finisce di sparire prima della riga successiva.
 */
export const photoMoments = [
  { startTime: 58.4, endTime: 64.0 }, // strumentale dopo il primo ritornello
  { startTime: 64.6, endTime: 70.4 },
  { startTime: 118.4, endTime: 123.2 }, // strumentale dopo il secondo ritornello
  { startTime: 123.8, endTime: 128.0 },
  { startTime: 182.6, endTime: 192.4 }, // coda, prima dell'ultimo "Vieni anche tu"
];

export const musicMoments = {
  /** I nomi entrano durante l'introduzione e la prima strofa... */
  namesStart: 1.5,
  /** ...e sono tutti comparsi prima del primo ritornello, qualunque sia il loro numero. */
  namesAllBy: 26,
  /** Dal ponte i nomi si attenuano, fino alla chiusura. */
  essentialFrom: 128,
  /** "Ognuno col suo nome…": tutti i nomi tornano insieme fino alla fine. */
  togetherFrom: 175,
  /** Dopo l'ultimo "Vieni anche tu" (la voce finisce a 196,7 s): compare "Insieme Oltre"... */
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
