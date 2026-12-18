import Image from "next/image";

/**
 * Apertura cinematografica della homepage (circa 3 secondi, una volta per scheda del browser).
 *
 * Buio caldo → si accende un sole → compare il logo con la frase d'apertura → la luce invade lo
 * schermo → il velo si dissolve sulla pagina, che intanto è già caricata sotto.
 * Tutto è CSS guidato da tre classi su <html>, messe da INTRO_BOOT_SCRIPT prima che la pagina
 * venga disegnata:
 *   intro-play  l'apertura è partita (resta: le animazioni della pagina contano da lì)
 *   intro-open  il velo si dissolve (anche il logo 3D e la luce partono da qui)
 *   intro-gone  il velo è sparito del tutto
 * Non parte con "riduci movimento", aprendo un'ancora (#storie…), con ?intro=0, o se è già stata
 * vista in questa scheda (?intro=1 la fa ripartire). Un tocco, un tasto o la rotella la saltano.
 * Senza JavaScript il velo non c'è: la pagina è quella di sempre.
 */

const OPEN_MS = 2500;
const GONE_MS = 3400;
const SEEN_KEY = "insieme-oltre-intro";

export const INTRO_BOOT_SCRIPT = `(function(){var d=document.documentElement,q=location.search;
try{if(!/[?&]intro=1/.test(q)&&(matchMedia("(prefers-reduced-motion: reduce)").matches||location.hash||/[?&]intro=0/.test(q)||sessionStorage.getItem("${SEEN_KEY}")))return;sessionStorage.setItem("${SEEN_KEY}","1")}catch(e){return}
d.classList.add("intro-play");
var ev=["pointerdown","keydown","wheel","touchstart"],t1,t2;
function off(){ev.forEach(function(e){removeEventListener(e,skip,true)})}
function open(){d.classList.add("intro-open")}
function gone(){d.classList.add("intro-gone");off()}
function skip(){clearTimeout(t1);clearTimeout(t2);off();d.classList.add("intro-open","intro-skip");setTimeout(gone,450)}
t1=setTimeout(open,${OPEN_MS});t2=setTimeout(gone,${GONE_MS});
ev.forEach(function(e){addEventListener(e,skip,{capture:true,passive:true})});})();`;

/** Vero se l'apertura sta ancora coprendo la pagina (per far partire 3D e luce al momento giusto). */
export function introCovering() {
  const c = document.documentElement.classList;
  return c.contains("intro-play") && !c.contains("intro-open");
}

export function CinematicIntro({ logoSrc, sizes, line }: { logoSrc: string; sizes: string; line: string }) {
  return (
    <div className="cine-intro" aria-hidden="true">
      <div className="cine-intro-rays" />
      <div className="cine-intro-sun" />
      <div className="cine-intro-mark">
        <Image className="cine-intro-logo" src={logoSrc} alt="" width="1448" height="1086" sizes={sizes} loading="eager" />
        <p className="cine-intro-line">{line}</p>
      </div>
      <div className="cine-intro-flood" />
    </div>
  );
}
