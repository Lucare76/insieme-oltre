'use client';
import { useEffect, useRef, type RefObject } from 'react';
import { captionAt, loopTime, type CaptionId } from '../../lib/cinematicShow/preshow';
import type { Preshow2d } from '../../lib/cinematicShow/preshow2d';
import './IdleSpectacle.css';

/**
 * Scritte, comandi e versione 2D del pre-show. Non sceglie, non estrae e non annuncia alcun numero.
 *
 * Il tempo lo dà il palco (CinematicStage) attraverso `drive`: scritte, scena 3D e musica leggono lo
 * stesso secondo del ciclo. Il componente resta montato anche durante lo show, invisibile, così le
 * scritte possono dissolversi mentre le luci convergono.
 */
export type IdleDrive = { frame(t: number, flat: boolean, still: boolean): void; resize(): void };

const words = (text: string, from = 0, gold = false) => text.split(' ').map((w, i) =>
  <span className="w" key={from + i}><span className={gold ? 'gold' : undefined} style={{ transitionDelay: `${(from + i) * 0.085}s` }}>{w}</span></span>);

export default function IdleSpectacle({
  driveRef, active, three, connection, audioOn, audioHint, audioDisabled, onAudio, onShowBoard,
}: {
  driveRef: RefObject<IdleDrive | null>;
  active: boolean;
  three: boolean;
  connection: 'loading' | 'ok' | 'error';
  audioOn: boolean;
  audioHint: boolean;
  audioDisabled: boolean;
  onAudio: () => void;
  onShowBoard: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let flatEngine: Preshow2d | null = null;
    let loading = false;
    let gone = false;
    let caption: CaptionId | null | undefined;
    driveRef.current = {
      frame(t, flat, still) {
        const u = loopTime(t);
        const next = captionAt(u);
        if (next !== caption && root.current) { caption = next; root.current.dataset.caption = next ?? ''; }
        if (!flat) return;
        if (flatEngine) { flatEngine.render(still ? 18 : t); return; }
        if (loading) return;
        loading = true;
        void import('../../lib/cinematicShow/preshow2d').then(m => { if (!gone && canvas.current) flatEngine = m.createPreshow2d(canvas.current); }).catch(() => { loading = false; });
      },
      resize() { flatEngine?.resize(); },
    };
    return () => { gone = true; driveRef.current = null; };
  }, [driveRef]);

  const status = connection === 'error' ? 'Connessione da verificare' : connection === 'loading' ? 'Verifica connessione…' : 'In attesa del prossimo numero';
  const fullscreen = () => {
    if (!document.fullscreenElement) void document.documentElement.requestFullscreen().catch(() => {});
    else void document.exitFullscreen().catch(() => {});
  };

  return <div ref={root} className={`idle-show${three ? ' idle-three' : ' idle-flat'}${active ? '' : ' off'}`} data-testid="numbers-idle-show" data-caption="" aria-hidden={!active} aria-label="Pre-show Numeri Solidali in attesa di un numero">
    <canvas ref={canvas} className="flat-canvas" aria-hidden="true" />
    <div className="flat-logo" aria-hidden="true"><img src="/insieme-oltre-logo.png" alt="" /></div>
    <div className="lens" aria-hidden="true" />
    <div className="corner" aria-hidden="true"><span className="corner-logo"><img src="/insieme-oltre-logo.png" alt="" /></span><span className="corner-name">Insieme Oltre<b>Numeri Solidali</b></span></div>
    <div className="captions">
      <div className="caption title" data-for="title"><strong>{words('INSIEME OLTRE', 0, true)}</strong><i className="rule" /><p>{words('Numeri Solidali', 4)}</p></div>
      <p className="caption phrase" data-for="one">{words('Ogni numero,')}<wbr />{words('un sorriso in più.', 2, true)}</p>
      <p className="caption phrase" data-for="two">{words('Insieme,')}<wbr />{words('ogni gesto vale di più.', 1, true)}</p>
      <p className="caption phrase" data-for="three">{words('Scegli il tuo numero.')}<wbr /><span className="turn">{words('Vivi l’emozione!', 7, true)}</span></p>
    </div>
    <div className="ambient-footer">
      <div className="status" role="status"><i className={connection} />{status}</div>
      <div className="tools">
        {audioHint && <span className="hint">Tocca lo schermo per riattivare l’audio</span>}
        <button type="button" tabIndex={active ? 0 : -1} disabled={audioDisabled} aria-pressed={audioOn} onClick={onAudio}>{audioOn ? 'Disattiva audio' : 'Attiva audio'}</button>
        <button type="button" tabIndex={active ? 0 : -1} onClick={fullscreen}>Schermo intero</button>
        <button type="button" tabIndex={active ? 0 : -1} onClick={onShowBoard} aria-label="Esci dal pre-show e mostra il tabellone">Mostra tabellone</button>
      </div>
    </div>
  </div>;
}
