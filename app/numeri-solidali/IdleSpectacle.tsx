'use client';
import type { CSSProperties } from 'react';
import './IdleSpectacle.css';

/**
 * Pre-show pubblico: non sceglie, non estrae e non annuncia alcun numero.
 * La sfera 3D sottostante usa il motore esistente; in assenza di WebGL si usano effetti CSS.
 */
export default function IdleSpectacle({
  three, paused, connection, onShowBoard,
}: {
  three: boolean;
  paused: boolean;
  connection: 'loading' | 'ok' | 'error';
  onShowBoard: () => void;
}) {
  return <div className={'idle-show' + (three ? ' idle-three' : '') + (paused ? ' paused' : '')} data-testid="numbers-idle-show" aria-label="Pre-show Numeri Solidali in attesa di un numero">
    <div className="aurora" aria-hidden="true" />
    <div className="ambience" aria-hidden="true">
      {Array.from({ length: 36 }, (_, i) => <i key={i} style={{
        left: ((i * 73 + 17) % 100) + '%',
        top: ((i * 43 + 11) % 95) + '%',
        width: (2 + (i % 5) * 2) + 'px',
        height: (2 + (i % 5) * 2) + 'px',
        animationDelay: '-' + ((i * 23) % 39) / 3 + 's',
        animationDuration: (6 + i % 8) + 's',
      }} />)}
    </div>
    {!three && <div className="fallback-arena" aria-hidden="true">
      <div className="fallback-halo" />
      <div className="fallback-ring ring-a" />
      <div className="fallback-ring ring-b" />
      <div className="fallback-ring ring-c" />
      {Array.from({ length: 18 }, (_, i) => <span className="orb" key={i} style={{
        '--angle': ((i * 137.5) % 360) + 'deg',
        '--radius': (75 + (i % 4) * 20) + 'px',
        '--delay': '-' + i * 0.63 + 's',
      } as CSSProperties} />)}
    </div>}
    <div className="sweep" aria-hidden="true" />
    <div className="logo">
      <div className="logo-aura" aria-hidden="true" />
      <img src="/insieme-oltre-logo.png" alt="Logo Insieme Oltre ODV" />
    </div>
    <div className="masthead">
      <span className="line" aria-hidden="true" />
      <strong>INSIEME OLTRE</strong>
      <span className="line" aria-hidden="true" />
      <p>NUMERI SOLIDALI</p>
    </div>
    <div className="captions" aria-live="off">
      <div className="phrase phrase-one"><small>OGNI GESTO ACCENDE UNA LUCE</small><span>La magia è <em>esserci.</em></span></div>
      <div className="phrase phrase-two"><small>UN NUMERO, UN SORRISO IN PIÙ</small><span>Insieme, <em>ogni numero vale di più.</em></span></div>
      <div className="phrase phrase-three"><small>UN PICCOLO GESTO PUÒ FARE LA DIFFERENZA</small><span>Scegli il tuo numero. <em>Vivi l&apos;emozione.</em></span></div>
    </div>
    <div className="ambient-footer">
      <div className="status"><i className={connection === 'error' ? 'offline' : ''} />
        {connection === 'error' ? 'CONNESSIONE DA VERIFICARE' : connection === 'loading' ? 'VERIFICA CONNESSIONE…' : 'IN ATTESA DEL PROSSIMO NUMERO'}
      </div>
      <button type="button" onClick={onShowBoard} aria-label="Esci dal pre-show e mostra il tabellone">Mostra tabellone</button>
    </div>
  </div>;
}