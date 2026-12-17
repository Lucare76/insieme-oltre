'use client';
import { useEffect, useRef, useState } from 'react';
import { subscribeToNumberChoices } from '../../../lib/numberDisplayChannel';

const REFRESH_MS = 15000;

export default function SchermoNumeriSolidali() {
  const [numbers, setNumbers] = useState<number[] | null>(null);
  const [connection, setConnection] = useState<'loading' | 'ok' | 'error'>('loading');
  const [group, setGroup] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const previous = useRef<number[] | null>(null);
  const recentlyShown = useRef(new Map<number, number>());
  const [animationQueue, setAnimationQueue] = useState<number[]>([]);
  const [displayVisible, setDisplayVisible] = useState(true);
  useEffect(() => {
    const update = () => setDisplayVisible(document.visibilityState === 'visible');
    update();
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  useEffect(() => subscribeToNumberChoices('cesta', number => {
    recentlyShown.current.set(number, Date.now());
    setAnimationQueue(queue => [...queue, number]);
  }), []);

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
    if (!animationQueue.length || !displayVisible) return;
    const timer = window.setTimeout(() => setAnimationQueue(queue => queue.slice(1)), 10000);
    return () => window.clearTimeout(timer);
  }, [animationQueue, displayVisible]);

  const assigned = new Set(numbers ?? []);
  const visible = Array.from({ length: showAll ? 90 : 30 }, (_, index) => index + 1 + (showAll ? 0 : group * 30));
  const status = connection === 'ok' ? 'Disponibilità aggiornata' : connection === 'loading' ? 'Caricamento disponibilità…' : 'Connessione assente: disponibilità da verificare';
  return <main className="screen">
    {animationQueue.length > 0 && <div className={`celebration ${displayVisible ? "" : "paused"}`} role="status" aria-live="polite"><div className="closing-logo" aria-hidden="true"><img src="/insieme-oltre-logo.png" alt="" /></div><div className="flash" aria-hidden="true" /><div className="rays" aria-hidden="true" /><div className="halo" aria-hidden="true" /><div className="orbit orbit-one" aria-hidden="true"><i /></div><div className="orbit orbit-two" aria-hidden="true"><i /></div>{Array.from({ length: 24 }, (_, i) => <i key={`confetti-${i}`} className="confetti" style={{ left: `${(i * 43) % 100}%`, animationDelay: `${(i % 12) * -.5}s`, backgroundColor: ["#ffd56d", "#fff4cf", "#ed635c", "#91c29e"][i % 4] }} aria-hidden="true" />)}{Array.from({ length: 18 }, (_, i) => <i key={i} className="spark" style={{ left: `${5 + (i * 37) % 90}%`, top: `${8 + (i * 53) % 80}%`, animationDelay: `${(i % 6) * .2}s` }} aria-hidden="true" />)}<div className="celebration-card" key={animationQueue[0]}><div className="brand"><img src="/insieme-oltre-logo.png" alt="Insieme Oltre ODV" /></div><span>✦ NUMERO SCELTO ✦</span><strong className="assembled-number" aria-label={`Numero ${animationQueue[0]}`}>{String(animationQueue[0]).padStart(2, "0").split("").map((value, index) => <span className={`digit digit-${index}`} key={index} aria-hidden="true"><span className="reel" style={{ "--stop": 30 + Number(value) } as React.CSSProperties}>{Array.from({ length: 31 + Number(value) }, (_, n) => <b key={n}>{n % 10}</b>)}</span></span>)}<span className="burst-ring" aria-hidden="true" />{Array.from({ length: 32 }, (_, i) => <span className="burst-ray" key={i} style={{ transform: `translate(-50%, -50%) rotate(${i * 11.25}deg)` }} aria-hidden="true"><i /></span>)}</strong><small>Un numero, un sorriso in più!</small><em>Grazie per il tuo sostegno</em></div></div>}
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
      @keyframes assembleLeft{0%,4%{opacity:0;transform:translate3d(-60vw,-24vh,-400px) rotateY(-160deg) rotateZ(-45deg) scale(.3)}15%{opacity:1;transform:translate3d(12px,0,70px) rotateY(12deg) scale(1.12)}20%{transform:translate3d(-4px,0,50px) scale(.97)}25%,84%{opacity:1;transform:translate3d(0,0,65px) rotateY(0) scale(1)}100%{opacity:1;transform:translate3d(0,0,65px)}}
      @keyframes assembleRight{0%,4%{opacity:0;transform:translate3d(60vw,24vh,-400px) rotateY(160deg) rotateZ(45deg) scale(.3)}15%{opacity:1;transform:translate3d(-12px,0,70px) rotateY(-12deg) scale(1.12)}20%{transform:translate3d(4px,0,50px) scale(.97)}25%,84%{opacity:1;transform:translate3d(0,0,65px) rotateY(0) scale(1)}100%{opacity:1;transform:translate3d(0,0,65px)}}
      @keyframes shockwave{0%,36%{opacity:0;transform:translate(-50%,-50%) scale(.1)}38%{opacity:1;transform:translate(-50%,-50%) scale(.35)}52%,100%{opacity:0;transform:translate(-50%,-50%) scale(9)}}
      @keyframes explode{0%,36%{opacity:0;transform:translateY(0) scale(.1)}38%{opacity:1;transform:translateY(-25px) scale(1.6)}53%,100%{opacity:0;transform:translateY(clamp(-700px,-60vw,-300px)) scale(.25)}}
      @keyframes reveal{0%{opacity:0;transform:rotateY(-140deg) rotateX(18deg) scale(.15) translateZ(-350px)}8%{opacity:1;transform:rotateY(18deg) rotateX(-4deg) scale(1.08)}14%{transform:rotateY(-8deg) scale(.98)}20%,88%{opacity:1;transform:rotateY(0) scale(1)}100%{opacity:0;transform:scale(1.15)}}
      @keyframes numberFlight{0%{opacity:0;transform:translateZ(-600px) rotateY(-200deg) rotateX(35deg) scale(.25)}12%{opacity:1;transform:translateZ(150px) rotateY(20deg) rotateX(-8deg) scale(1.08)}20%{transform:translateZ(70px) rotateY(-8deg) scale(.98)}28%,52%{transform:translateZ(95px) rotateY(0) rotateX(0) scale(1)}62%{transform:translateZ(140px) rotateY(20deg) rotateX(-5deg) scale(1.03)}72%,88%{transform:translateZ(95px) rotateY(0) rotateX(0) scale(1)}100%{transform:translateZ(140px) scale(1.08)}}@keyframes spin{to{transform:rotate(360deg)}}@keyframes twinkle{from{opacity:.2;transform:rotate(45deg) scale(.6)}to{opacity:1;transform:rotate(135deg) scale(1.3)}}
      .paused *{animation-play-state:paused!important}@media(prefers-reduced-motion:reduce){.celebration-card,.digit,.reel,.brand,.halo,.confetti,.rays,.spark,.orbit,.burst-ring,.burst-ray i,.flash{animation:none}.closing-logo{display:none}}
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
