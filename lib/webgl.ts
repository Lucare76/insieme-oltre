/**
 * Utilità per le scene three.js del sito (logo 3D, foto di gruppo).
 */

/**
 * true se WebGL gira in software (SwiftShader, llvmpipe…): niente scheda grafica,
 * ogni fotogramma pesa sul processore e blocca la pagina. In quel caso le scene 3D
 * non partono e restano le immagini, che su questi dispositivi sono la scelta giusta.
 */
export function isSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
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
