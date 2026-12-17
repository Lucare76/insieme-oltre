'use client';
import { useEffect, useRef, useState } from 'react';

const REFRESH_MS = 15000;

export default function SchermoNumeriSolidali() {
  const [numbers, setNumbers] = useState<number[] | null>(null);
  const [connection, setConnection] = useState<'loading' | 'ok' | 'error'>('loading');
  const [group, setGroup] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const previous = useRef<number[] | null>(null);
  const recentlyShown = useRef(new Map<number, number>());
  const [animationQueue, setAnimationQueue] = useState<number[]>([]);
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel('insieme-oltre-numeri-scelti');
    channel.onmessage = event => {
      const data = event.data as { campaign?: unknown; number?: unknown };
      if (data?.campaign === 'cesta' && Number.isInteger(data.number) && Number(data.number) >= 1 && Number(data.number) <= 90)
        { recentlyShown.current.set(Number(data.number), Date.now()); setAnimationQueue(queue => [...queue, Number(data.number)]); }
    };
    return () => channel.close();
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    async function refresh() {
      try {
        const response = await fetch('/api/numeri-solidali?campaign=cesta', { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error('Disponibilità non raggiungibile');
        const result = await response.json();
        if (!Array.isArray(result.assigned) || result.assigned.some((n: unknown) => !Number.isInteger(n) || Number(n) < 1 || Number(n) > 90) || new Set(result.assigned).size !== result.assigned.length) throw new Error('Dati non validi');
        if (active) {
          const next = result.assigned as number[];
          if (previous.current !== null) {
            const old = new Set(previous.current);
            const added = next.filter(number => !old.has(number) && Date.now() - (recentlyShown.current.get(number) ?? 0) > 120000);
            for (const number of next) recentlyShown.current.delete(number);
            if (added.length) setAnimationQueue(queue => [...queue, ...added]);
          }
          previous.current = next;
          setNumbers(next);
          setConnection('ok');
        }
      } catch {
        if (active) setConnection('error');
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, REFRESH_MS);
    return () => { active = false; controller.abort(); window.clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (showAll) return;
    const timer = window.setInterval(() => setGroup(value => (value + 1) % 3), 10000);
    return () => window.clearInterval(timer);
  }, [showAll]);

  useEffect(() => {
    if (!animationQueue.length) return;
    const timer = window.setTimeout(() => setAnimationQueue(queue => queue.slice(1)), 3500);
    return () => window.clearTimeout(timer);
  }, [animationQueue]);

  const assigned = new Set(numbers ?? []);
  const visible = Array.from({ length: showAll ? 90 : 30 }, (_, index) => index + 1 + (showAll ? 0 : group * 30));
  const status = connection === 'ok' ? 'Disponibilità aggiornata' : connection === 'loading' ? 'Caricamento disponibilità…' : 'Connessione assente: disponibilità da verificare';
  return <main className="screen">
    {animationQueue.length > 0 && <div className="celebration" role="status" aria-live="polite"><div className="celebration-card" key={animationQueue[0]}><span>NUMERO SCELTO</span><strong>{String(animationQueue[0]).padStart(2, "0")}</strong><small>Grazie per il tuo sostegno!</small></div></div>}
    <header>
      <div><p className="eyebrow">INSIEME OLTRE ODV · Estrazione cesta</p><h1>Un numero, un sorriso in più.</h1><p className="subtitle">Scegli un numero e sostieni le attività dell’associazione</p></div>
      <div className="price"><strong>1 €</strong><span>per numero</span></div>
    </header>
    <div className="layout">
      <section className="board" aria-label="Disponibilità dei numeri">
        <div className="board-header">
          <div><h2>{showAll ? 'Tutti i numeri' : `Numeri da ${group * 30 + 1} a ${group * 30 + 30}`}</h2><p>La scelta è confermata dopo il pagamento</p></div>
          <div className="remaining"><strong>{numbers === null || connection !== 'ok' ? '—' : 90 - numbers.length}</strong><span>numeri liberi</span></div>
        </div>
        <div className={`grid ${showAll ? 'all' : ''}`}>
          {visible.map(number => <div key={number} className={numbers === null || connection !== 'ok' ? 'unknown' : assigned.has(number) ? 'taken' : 'free'} aria-label={`Numero ${number}, ${numbers === null || connection !== 'ok' ? 'disponibilità da verificare' : assigned.has(number) ? 'assegnato' : 'libero'}`}>{String(number).padStart(2, '0')}{connection === 'ok' && assigned.has(number) && <span aria-hidden="true">×</span>}</div>)}
        </div>
        <div className="legend"><span><i className="free-dot" /> Libero</span><span><i className="taken-dot" /> Assegnato</span><span className={connection === 'error' ? 'error' : ''} role="status">{status}</span></div>
        <div className="controls"><a href="/numeri-solidali/schermo">Passa al panettone</a>
          <button type="button" onClick={() => setShowAll(value => !value)}>{showAll ? 'Mostra numeri grandi' : 'Mostra tutti i numeri'}</button>
          {!showAll && [0,1,2].map(value => <button key={value} type="button" onClick={() => setGroup(value)} aria-pressed={group === value}>{value*30+1}–{value*30+30}</button>)}
          <button type="button" onClick={() => { if (!document.fullscreenElement) void document.documentElement.requestFullscreen().catch(() => {}); else void document.exitFullscreen().catch(() => {}); }}>Schermo intero</button>
        </div>
      </section>
      <aside><div className="basket" role="img" aria-label="Cesta solidale">🧺</div><h2>Un piccolo gesto, insieme.</h2><p>Il premio è una cesta solidale.</p><p className="details">Estrazione il 22 dicembre 2026 sulla ruota di Napoli. Vince il primo numero assegnato nell’ordine dei numeri estratti.</p></aside>
    </div>
    <style jsx>{`
      .celebration{position:fixed;inset:0;z-index:100;display:grid;place-items:center;background:rgba(4,23,20,.78);perspective:1000px;pointer-events:none}
      .celebration-card{display:grid;place-items:center;gap:12px;padding:32px 55px;border-radius:32px;background:linear-gradient(145deg,#ffe897,#e9a932);color:#173b2c;box-shadow:0 24px 80px #0008,0 0 70px #ffc94a99;animation:reveal 3.5s ease both}
      .celebration-card span,.celebration-card small{font-weight:800;letter-spacing:.08em;font-size:clamp(16px,2vw,26px)}.celebration-card strong{font-size:clamp(110px,22vw,280px);line-height:1;text-shadow:0 8px 0 #b77525}
      @keyframes reveal{0%{opacity:0;transform:rotateY(-120deg) scale(.25) translateZ(-300px)}22%{opacity:1;transform:rotateY(15deg) scale(1.08)}38%,80%{opacity:1;transform:rotateY(0) scale(1)}100%{opacity:0;transform:scale(.75)}}
      @media(prefers-reduced-motion:reduce){.celebration-card{animation:none}}
      .screen{min-height:100vh;background:#092d27;color:#fff;padding:clamp(16px,2.2vw,32px);font-family:Arial,sans-serif;box-sizing:border-box}
      header{display:flex;justify-content:space-between;align-items:center;gap:20px;margin:0 auto 20px;max-width:1600px}
      .eyebrow{letter-spacing:.15em;font-weight:700;color:#f5ce70;margin:0 0 8px;font-size:clamp(13px,1.3vw,20px)}
      h1{font-size:clamp(27px,3.8vw,60px);line-height:1.04;margin:0;color:#fff}.subtitle{font-size:clamp(14px,1.5vw,23px);margin:8px 0 0;color:#ddede3}
      .price{background:#f8d679;color:#173b2c;border-radius:20px;padding:12px 22px;display:grid;text-align:center;min-width:105px}.price strong{font-size:clamp(36px,4vw,62px);line-height:1}.price span{font-weight:700}
      .layout{display:grid;grid-template-columns:minmax(0,2fr) minmax(220px,1fr);gap:20px;max-width:1600px;margin:auto}
      .board,aside{background:#f5f8ee;color:#173d2b;border-radius:24px;padding:clamp(16px,2vw,28px)}
      .board-header{display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:16px}.board h2{margin:0;font-size:clamp(20px,2.2vw,32px);color:#173d2b}.board-header p{margin:5px 0 0;color:#496759}
      .remaining{background:#dcebdd;padding:8px 14px;border-radius:14px;display:grid;text-align:center;min-width:95px}.remaining strong{font-size:clamp(28px,3vw,44px);line-height:1}.remaining span{font-size:14px}
      .grid{display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:7px}.grid div{position:relative;text-align:center;border-radius:10px;padding:10px 0;font-weight:800;font-size:clamp(19px,2.6vw,42px);border:2px solid #c9dbca}.grid div span{position:absolute;right:5px;top:2px;font-size:.45em}.grid .free{background:white;color:#173d2b}.grid .taken{background:#a33138;color:white;border-color:#a33138}.grid .unknown{background:#d8dfd8;color:#48574c}.grid.all{gap:4px}.grid.all div{font-size:clamp(12px,1.25vw,20px);padding:4px 0;border-radius:6px}
      .legend{display:flex;gap:18px;flex-wrap:wrap;align-items:center;margin-top:14px;font-weight:700;font-size:14px}.legend span{display:inline-flex;align-items:center;gap:6px}.legend i{width:13px;height:13px;border-radius:50%;display:inline-block}.free-dot{background:#fff;border:1px solid #9cac9d}.taken-dot{background:#a33138}.error{color:#a12727}
      .controls{display:flex;gap:6px;flex-wrap:wrap;margin-top:16px}.controls a{padding:8px 10px;border:1px solid #96ad9a;border-radius:8px;background:#fff;color:#173d2b;text-decoration:none}.controls button{padding:8px 10px;border:1px solid #96ad9a;border-radius:8px;background:#fff;color:#173d2b;cursor:pointer}.controls button[aria-pressed=true]{background:#173d2b;color:#fff}
      .basket{font-size:clamp(90px,14vw,200px);text-align:center;background:#e4efdc;border-radius:16px;padding:20px} aside{align-self:start}aside img{display:block;width:100%;height:auto;border-radius:16px}aside h2{color:#173d2b;margin:18px 0 8px;font-size:clamp(21px,2.3vw,36px)}aside p{font-size:clamp(15px,1.5vw,23px);line-height:1.35;margin:8px 0}.details{color:#496759;font-size:clamp(13px,1.1vw,17px)}
      @media(max-width:800px){.layout{grid-template-columns:1fr}aside{display:none}.grid{gap:4px}.grid div{font-size:clamp(14px,3.5vw,25px);padding:9px 0}.price{min-width:70px;padding:10px}.board-header p{font-size:13px}}
    `}</style>
  </main>;
}
