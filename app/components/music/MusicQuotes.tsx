import { activeCueIndex, musicTimeline } from "../../../lib/musicTimeline";

/** Le parole si accendono un attimo prima di essere cantate, così l'occhio arriva insieme alla voce. */
const WORD_LEAD = 0.08;

// Tutte le righe restano impilate nello stesso punto: cambia solo quale è visibile, così entrano ed escono in dissolvenza.
// Nella riga visibile ogni parola si accende quando viene cantata.
export function MusicQuotes({ time, active }: { time: number; active: boolean }) {
  const current = active ? activeCueIndex(time) : -1;

  return musicTimeline.map((cue, index) => {
    const isCurrent = index === current;
    return (
      <p
        key={`${cue.startTime}-${cue.text}`}
        className={`music-quote music-quote-${cue.effect}${isCurrent ? " is-active" : ""}`}
        aria-hidden={!isCurrent}
      >
        {cue.text.split(" ").map((word, w) => (
          <span key={w} className={isCurrent && time >= cue.words[w] - WORD_LEAD ? "is-sung" : undefined}>
            {w > 0 ? " " : ""}{word}
          </span>
        ))}
      </p>
    );
  });
}
