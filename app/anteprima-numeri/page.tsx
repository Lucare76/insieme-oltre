"use client";

import { useState } from "react";

export default function AnteprimaNumeri() {
  const [numeri, setNumeri] = useState<number[]>([]);
  function toggleNumero(n: number) {
    setNumeri(current => current.includes(n) ? current.filter(x => x !== n) : [...current, n].sort((a, b) => a - b));
  }
  return (
    <main className="lottery">
      <div className="preview">ANTEPRIMA · Simulazione: nessun numero viene prenotato, nessun pagamento o email viene inviato.</div>
      <header className="header"><a href="/" className="brand"><span>♥</span> Insieme <i>Oltre</i></a><span className="season">NATALE SOLIDALE ✦</span></header>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span>✦</span> UN PICCOLO GESTO, UNA GRANDE STORIA</div>
          <h1>Un numero.<br /><em>Un sorriso in più.</em></h1>
          <p>Questo Natale scegli uno o più numeri e aiutaci a costruire nuove occasioni di inclusione, insieme.</p>
          <a className="cta" href="#numeri">Scegli i tuoi numeri <span>↓</span></a>
          <div className="hero-note">✦ &nbsp; 90 numeri · Un solo grande cuore</div>
        </div>
        <div className="prize" aria-label="Il premio in palio è un panettone">
          <div className="stars" aria-hidden="true">✦ <span>✧</span> ✦</div>
          <div className="prize-badge">IL PREMIO</div>
          <div className="gift" aria-hidden="true">🎁</div>
          <h2>Un Natale<br /><em>ancora più dolce.</em></h2>
          <p>Un panettone da condividere<br />con chi vuoi tu.</p>
          <div className="prize-bottom"><span>♥</span> Fatto con il cuore</div>
        </div>
      </section>
      <section className="details" aria-label="Dettagli della simulazione">
        <div><span className="detail-icon">✦</span><p><small>CONTRIBUTO PREVISTO</small><strong>1 € a numero</strong></p></div>
        <div><span className="detail-icon">◷</span><p><small>DATA PROPOSTA</small><strong>22 dicembre 2026</strong></p></div>
        <div><span className="detail-icon">✧</span><p><small>NUMERO PROPOSTO</small><strong>Primo estratto · Napoli</strong></p></div>
      </section>
      <section className="choose" id="numeri">
        <div className="choose-head"><div><p className="eyebrow">IL TUO NUMERO FORTUNATO</p><h2>Scegli quello <em>che ti chiama.</em></h2><p>Seleziona uno o più numeri; toccali di nuovo per deselezionarli.</p></div><div className="count"><strong>90</strong><span>numeri<br />da scoprire</span></div></div>
        <div className="grid">
          {Array.from({ length: 90 }, (_, i) => i + 1).map(n => (
            <button key={n} type="button" aria-label={`Numero ${n}`} aria-pressed={numeri.includes(n)} onClick={() => toggleNumero(n)} className={numeri.includes(n) ? "number selected" : "number"}>{String(n).padStart(2, "0")}</button>
          ))}
        </div>
        <p className="legend"><span /> Numeri dimostrativi · disponibilità non reale</p>
        {numeri.length > 0 && <section className="form-card" aria-live="polite">
          <div><p className="eyebrow">LE TUE SCELTE</p><h3>I tuoi numeri: <em>{numeri.map(n => String(n).padStart(2, "0")).join(", ")}</em></h3><p>{numeri.length} {numeri.length === 1 ? "numero selezionato" : "numeri selezionati"} · Totale previsto: <strong>{numeri.length},00 €</strong></p><p>È prevista una sola email riepilogativa con tutti i numeri selezionati.</p></div>
          <form onSubmit={e => e.preventDefault()}>
            <div className="fields"><label>Nome<input placeholder="Il tuo nome" disabled /></label><label>Cognome<input placeholder="Il tuo cognome" disabled /></label></div>
            <label>Email<input type="email" placeholder="La tua email" disabled /></label>
            <button type="button" className="form-button" disabled>Prenotazione non attiva</button>
            <small>Questa è una simulazione grafica: i dati non vengono raccolti e nessuna email viene inviata.</small>
          </form>
        </section>}
      </section>
      <footer><span>♥</span> Insieme Oltre ODV <small>L’amore non si misura in cromosomi.</small></footer>
      <style jsx>{`
        .lottery{background:#faf8f2;color:#23392e;min-height:100vh;font-family:Arial,sans-serif}.preview{background:#f7e9c9;color:#654b24;text-align:center;padding:11px 20px;font-size:13px;line-height:1.5}.header{max-width:1160px;margin:auto;padding:25px 24px;display:flex;justify-content:space-between;align-items:center}.brand{text-decoration:none;color:#243b30;font:700 24px Georgia,serif}.brand span,footer span{color:#c84e48}.brand i{color:#c84e48;font-weight:400}.season,.eyebrow{font-size:11px;font-weight:800;letter-spacing:.17em}.season{color:#a34842}.hero{max-width:1160px;margin:10px auto 0;padding:40px 24px 70px;display:grid;grid-template-columns:1.1fr .9fr;gap:72px;align-items:center}.eyebrow{color:#af4f48}.eyebrow span{color:#e4aa45}.hero h1{font:400 clamp(49px,6.2vw,86px)/1.02 Georgia,serif;letter-spacing:-.04em;margin:22px 0}.hero h1 em,.choose h2 em,.form-card h3 em{font-weight:400;color:#be514b}.hero-copy>p{max-width:490px;font-size:18px;line-height:1.75;color:#59695e}.cta{display:inline-flex;align-items:center;gap:24px;margin-top:18px;padding:17px 22px;background:#b94a45;color:white;text-decoration:none;border-radius:10px;font-weight:700;box-shadow:0 10px 24px #a4424030}.cta span{font-size:20px}.hero-note{margin-top:30px;font-size:13px;color:#7a877d}.prize{position:relative;text-align:center;overflow:hidden;padding:38px 28px 30px;background:#234b39;color:#fff8e8;border-radius:24px;box-shadow:0 25px 55px #22463125}.prize:before,.prize:after{content:"";position:absolute;border:1px solid #fff3;border-radius:50%;width:320px;height:320px;top:-150px;left:-125px}.prize:after{top:auto;left:auto;bottom:-170px;right:-110px}.stars{color:#f3c874;font-size:24px;display:flex;justify-content:space-around}.stars span{font-size:32px}.prize-badge{display:inline-block;margin:4px 0;background:#f4d18c;color:#5a4322;border-radius:999px;padding:8px 14px;font-size:10px;font-weight:bold;letter-spacing:.16em}.gift{font-size:78px;line-height:1.2;margin:16px 0}.prize h2{font:400 35px/1.1 Georgia,serif;margin:12px 0}.prize h2 em{color:#f4d18c}.prize p{font-size:15px;line-height:1.6;color:#e3eadf}.prize-bottom{border-top:1px solid #ffffff36;margin-top:26px;padding-top:20px;color:#e9e9d8;font-size:12px;letter-spacing:.1em}.prize-bottom span{color:#eaae62}.details{max-width:1112px;margin:0 auto;background:#f0eadc;border:1px solid #e8dfce;border-radius:17px;display:grid;grid-template-columns:repeat(3,1fr);padding:22px 28px}.details>div{display:flex;align-items:center;gap:14px;padding:0 20px;border-right:1px solid #dcd1bd}.details>div:last-child{border:0}.detail-icon{font-size:25px;color:#bb514c}.details p{display:grid;gap:7px;margin:0}.details small{font-size:10px;letter-spacing:.12em;color:#8a8e7c}.details strong{font-size:15px}.choose{max-width:1112px;margin:0 auto;padding:85px 0}.choose-head{display:flex;justify-content:space-between;align-items:end;gap:25px}.choose h2{font:400 clamp(36px,4vw,52px)/1.1 Georgia,serif;margin:12px 0}.choose-head p:not(.eyebrow){color:#728076;line-height:1.6}.count{display:flex;align-items:center;gap:10px;color:#b24c46}.count strong{font:400 48px Georgia,serif}.count span{font-size:12px;line-height:1.4}.grid{display:grid;grid-template-columns:repeat(10,1fr);gap:10px;margin-top:30px}.number{aspect-ratio:1;border:1px solid #dedfd3;border-radius:11px;background:white;color:#314c3b;font:600 16px Georgia,serif;cursor:pointer;transition:transform .18s,background .18s,border-color .18s}.number:hover{transform:translateY(-3px);border-color:#b94a45;color:#b94a45}.number.selected{background:#b94a45;color:white;border-color:#b94a45;box-shadow:0 6px 16px #b94a4544}.number:focus-visible,.cta:focus-visible{outline:3px solid #e5b354;outline-offset:3px}.legend{color:#7b887e;font-size:13px;margin:18px 0}.legend span{display:inline-block;background:#e7dfd0;width:10px;height:10px;border-radius:50%;margin-right:7px}.form-card{margin-top:36px;border-radius:20px;background:#f0eadc;padding:35px;display:grid;grid-template-columns:1fr 1fr;gap:40px}.form-card h3{font:400 32px Georgia,serif;margin:15px 0}.form-card p:not(.eyebrow){color:#68786c;line-height:1.6}.form-card form{display:grid;gap:14px}.fields{display:grid;grid-template-columns:1fr 1fr;gap:12px}.form-card label{font-size:12px;font-weight:700;display:grid;gap:7px}.form-card input{width:100%;box-sizing:border-box;padding:13px;border:1px solid #d8d6ca;border-radius:8px;background:#faf9f5}.form-button{background:#b94a45;color:white;border:0;border-radius:8px;padding:15px;opacity:.65}.form-card small{line-height:1.5;color:#718075}footer{text-align:center;border-top:1px solid #e5e3d8;padding:35px;font:700 19px Georgia,serif}footer small{display:block;color:#9aa59b;font:12px Arial,sans-serif;margin-top:8px}
        @media(max-width:760px){.hero{grid-template-columns:1fr;gap:35px;padding-top:20px}.hero h1{font-size:54px}.details{margin:0 20px;grid-template-columns:1fr;gap:18px}.details>div{border:0;padding:0}.choose{padding:60px 20px}.grid{grid-template-columns:repeat(6,1fr);gap:7px}.form-card{grid-template-columns:1fr;gap:10px;padding:25px}.season{font-size:9px}.choose-head{align-items:center}.count strong{font-size:36px}}
        @media(max-width:400px){.grid{grid-template-columns:repeat(5,1fr)}.fields{grid-template-columns:1fr}.hero h1{font-size:46px}}
      `}</style>
    </main>
  );
}
