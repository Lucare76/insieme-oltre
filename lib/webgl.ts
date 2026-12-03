/**
 * Utilità per le scene three.js del sito (logo 3D, foto di gruppo).
 */

/** Per le prove: ?forza3d=1 accende il 3D anche senza scheda grafica. */
const forced3d = () => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("forza3d") === "1";

/**
 * true se WebGL gira in software (SwiftShader, llvmpipe…): niente scheda grafica,
 * ogni fotogramma pesa sul processore e blocca la pagina. In quel caso le scene 3D
 * non partono e restano le immagini, che su questi dispositivi sono la scelta giusta.
 */
export function isSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  if (forced3d()) return false;
  try {
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    return /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i.test(name);
  } catch {
    return false;
  }
}

/**
 * Controllo rapido, prima di scaricare three.js: c'è una scheda grafica vera?
 * Usa un canvas usa-e-getta e lo rilascia subito.
 */
export function hasHardwareWebGL(): boolean {
  if (forced3d()) return true;
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl2") || c.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return false;
    const ok = !isSoftwareWebGL(gl);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return ok;
  } catch {
    return false;
  }
}

/** Chi ha chiesto di risparmiare dati non scarica il motore 3D. */
export function prefersSavingData(): boolean {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return !!c?.saveData;
}

/**
 * Aspetta che la pagina abbia finito di caricare e che il browser sia libero,
 * così il 3D non rallenta la prima visualizzazione.
 */
export function whenIdleAfterLoad(timeout = 2500): Promise<void> {
  return new Promise((resolve) => {
    const idle = () => {
      const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number })
        .requestIdleCallback;
      if (ric) ric(() => resolve(), { timeout });
      else setTimeout(resolve, 300);
    };
    if (document.readyState === "complete") idle();
    else window.addEventListener("load", idle, { once: true });
  });
}

/**
 * Risolve al primo segno di attività del visitatore (mouse, tocco, scroll, tastiera)
 * oppure, se non succede niente, qualche secondo dopo il caricamento a browser libero.
 * Così le parti decorative pesanti non rubano tempo alla prima visualizzazione.
 */
export function whenEngagedOrIdle(fallbackMs = 6000): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const events = ["pointermove", "pointerdown", "touchstart", "wheel", "scroll", "keydown"] as const;
    const finish = () => {
      if (done) return;
      done = true;
      events.forEach((ev) => window.removeEventListener(ev, finish));
      resolve();
    };
    events.forEach((ev) => window.addEventListener(ev, finish, { once: true, passive: true }));
    whenIdleAfterLoad().then(() => setTimeout(finish, fallbackMs));
  });
}

/** Lascia respirare il browser tra un pezzo di lavoro e l'altro. */
export const yieldToMain = () => new Promise<void>((r) => setTimeout(r, 0));
