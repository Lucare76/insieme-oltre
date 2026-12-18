"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { hasHardwareWebGL, isSoftwareWebGL, prefersSavingData, whenEngagedOrIdle } from "../../lib/webgl";

/**
 * "Foto di gruppo" in 3D (three.js): i ragazzi di Insieme Oltre in piedi su un piccolo palco,
 * con profondità vera (la camera si sposta col mouse o con l'inclinazione del telefono).
 * Entrano uno alla volta quando la sezione arriva sullo schermo; chi viene toccato fa un salto.
 * Le immagini restano visibili anche senza WebGL (fallback qui sotto).
 */

type Member = {
  src: string;
  /** Dimensioni del file, per le proporzioni. */
  w: number;
  h: number;
  /** Altezza in scena (metri, circa) e posizione sul palco. */
  height: number;
  x: number;
  z: number;
};

// Da sinistra a destra; il ragazzo più alto al centro, dietro; il bebè seduto davanti.
export const GROUP: Member[] = [
  { src: "/gruppo/bimbo-3.webp", w: 370, h: 900, height: 1.1, x: -1.62, z: -0.05 },
  { src: "/gruppo/bimbo-1.webp", w: 441, h: 900, height: 0.98, x: -0.9, z: 0.2 },
  { src: "/gruppo/bimbo-6.webp", w: 341, h: 900, height: 1.72, x: -0.05, z: -0.4 },
  { src: "/gruppo/bimbo-5.webp", w: 537, h: 900, height: 0.6, x: 0.2, z: 0.62 },
  { src: "/gruppo/bimbo-4.webp", w: 474, h: 900, height: 0.84, x: 0.92, z: 0.18 },
  { src: "/gruppo/bimbo-2.webp", w: 376, h: 900, height: 0.92, x: 1.62, z: -0.05 },
];

/** Periodo natalizio: dal 1° dicembre all'Epifania. Per provarlo in altri giorni: ?natale=1 */
// Natale: tutti e nove con maglione e cappello (illustrazioni apposite), su due file.
// Dietro i grandi, davanti i bimbi; in mezzo alla fila dietro c'è lo spazio per l'albero.
// L'altezza comprende il cappello.
export const GROUP_XMAS: Member[] = [
  { src: "/gruppo/natale/natale-1.webp", w: 375, h: 900, height: 1.7, x: -1.3, z: -0.5 },
  { src: "/gruppo/natale/natale-2.webp", w: 443, h: 900, height: 1.72, x: -0.52, z: -0.55 },
  { src: "/gruppo/natale/natale-8.webp", w: 340, h: 900, height: 1.86, x: 0.78, z: -0.55 },
  { src: "/gruppo/natale/natale-3.webp", w: 327, h: 900, height: 1.88, x: 1.48, z: -0.5 },
  { src: "/gruppo/natale/natale-9.webp", w: 369, h: 900, height: 1.2, x: -1.78, z: 0.3 },
  { src: "/gruppo/natale/natale-5.webp", w: 421, h: 900, height: 1.08, x: -0.98, z: 0.38 },
  { src: "/gruppo/natale/natale-4.webp", w: 539, h: 900, height: 0.7, x: 0.08, z: 0.7 },
  { src: "/gruppo/natale/natale-6.webp", w: 472, h: 900, height: 0.96, x: 0.95, z: 0.38 },
  { src: "/gruppo/natale/natale-7.webp", w: 377, h: 900, height: 1.02, x: 1.78, z: 0.3 },
];

function isChristmasTime(now = new Date()) {
  if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("natale") === "1") return true;
  const m = now.getMonth();
  const d = now.getDate();
  return m === 11 || (m === 0 && d <= 6);
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const spring = (t: number, k = 6, w = 9) => (t <= 0 ? 0 : 1 - Math.exp(-k * t) * Math.cos(w * t));
const smooth = (v: number) => v * v * (3 - 2 * v);

export function Group3D() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  // A Natale il gruppo è quello con i maglioni (scelto nel browser, così vale anche ?natale=1).
  const [members, setMembers] = useState<Member[]>(GROUP);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    let disposed = false;
    let cleanup = () => {};
    const xmasSet = isChristmasTime();
    const SET = xmasSet ? GROUP_XMAS : GROUP;

    // Carica three.js e le immagini solo quando la sezione si avvicina.
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        if (xmasSet) {
          setMembers(GROUP_XMAS); // anche le immagini di riserva diventano quelle di Natale
          wrap.closest("section")?.setAttribute("data-xmas", "");
        }
        // Ora la sezione è vicina all'apertura della pagina: il 3D aspetta il primo
        // movimento del visitatore (o qualche secondo), come il logo.
        whenEngagedOrIdle().then(() => (disposed ? undefined : start())).catch((err) => {
          console.warn("[Siamo noi] 3D non avviato, restano le immagini", err);
        });
      },
      { rootMargin: "400px 0px" },
    );
    near.observe(wrap);

    async function start() {
      if (prefersSavingData() || !hasHardwareWebGL()) return; // restano le immagini
      const THREE = await import("three");
      if (disposed || !canvas || !wrap) return;

      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
      } catch {
        return;
      }
      if (isSoftwareWebGL(renderer.getContext())) {
        renderer.dispose(); // senza scheda grafica restano le immagini
        return;
      }
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);

      // Immagini: texture per la scena + piccola copia per capire dove il tocco cade sul disegno.
      const images = await Promise.all(
        SET.map(
          (m) =>
            new Promise<HTMLImageElement>((resolve, reject) => {
              const img = new Image();
              img.decoding = "async";
              img.onload = () => resolve(img);
              img.onerror = reject;
              img.src = m.src;
            }),
        ),
      );
      if (disposed) {
        renderer.dispose();
        return;
      }

      const disposables: { dispose(): void }[] = [];

      // Ombra morbida sotto ai piedi (gradiente radiale disegnato una volta).
      const blobCanvas = document.createElement("canvas");
      blobCanvas.width = blobCanvas.height = 128;
      const bctx = blobCanvas.getContext("2d")!;
      const grad = bctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      grad.addColorStop(0, "rgba(58,42,28,0.55)");
      grad.addColorStop(0.55, "rgba(58,42,28,0.22)");
      grad.addColorStop(1, "rgba(58,42,28,0)");
      bctx.fillStyle = grad;
      bctx.fillRect(0, 0, 128, 128);
      const blobTex = new THREE.CanvasTexture(blobCanvas);
      blobTex.colorSpace = THREE.SRGBColorSpace;
      disposables.push(blobTex);

      type Person = {
        group: InstanceType<typeof THREE.Group>;
        body: InstanceType<typeof THREE.Mesh>;
        mat: InstanceType<typeof THREE.MeshBasicMaterial>;
        blob: InstanceType<typeof THREE.Mesh>;
        blobMat: InstanceType<typeof THREE.MeshBasicMaterial>;
        rim: InstanceType<typeof THREE.Mesh>;
        rimMat: InstanceType<typeof THREE.MeshBasicMaterial>;
        alpha: { data: Uint8ClampedArray; w: number; h: number };
        jumpAt: number;
        hover: number;
        phase: number;
        m: Member;
      };
      const people: Person[] = SET.map((m, i) => {
        const tex = new THREE.Texture(images[i]);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        tex.needsUpdate = true;
        const width = (m.height * m.w) / m.h;
        const geo = new THREE.PlaneGeometry(width, m.height);
        geo.translate(0, m.height / 2, 0); // perno ai piedi
        const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.02, depthWrite: false });
        const body = new THREE.Mesh(geo, mat);
        body.renderOrder = 10 + Math.round(m.z * 10);

        const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false });
        const blob = new THREE.Mesh(new THREE.PlaneGeometry(width * 1.05, 0.34), blobMat);
        blob.rotation.x = -Math.PI / 2;
        blob.position.y = 0.002;
        blob.renderOrder = 1;

        // Controluce: la sagoma, sfocata e color oro, appena più grande e dietro al disegno.
        // Si vede solo il bordo, come il sole alle spalle in una foto al tramonto.
        const sil = document.createElement("canvas");
        sil.width = 192;
        sil.height = Math.round((192 * m.h) / m.w);
        const sctx = sil.getContext("2d")!;
        sctx.filter = "blur(5px)";
        sctx.drawImage(images[i], 0, 0, sil.width, sil.height);
        sctx.filter = "none";
        sctx.globalCompositeOperation = "source-in";
        sctx.fillStyle = "#ffc46e";
        sctx.fillRect(0, 0, sil.width, sil.height);
        const rimTex = new THREE.CanvasTexture(sil);
        rimTex.colorSpace = THREE.SRGBColorSpace;
        const rimMat = new THREE.MeshBasicMaterial({ map: rimTex, transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending });
        const rim = new THREE.Mesh(geo, rimMat);
        rim.scale.set(1.05, 1.025, 1);
        rim.position.z = -0.03;
        rim.renderOrder = body.renderOrder - 1;
        body.add(rim);
        disposables.push(rimTex, rimMat);

        const group = new THREE.Group();
        group.position.set(m.x, 0, m.z);
        group.rotation.y = -m.x * 0.07; // leggermente rivolti verso il centro
        group.add(blob, body);
        scene.add(group);
        disposables.push(tex, geo, mat, blobMat, blob.geometry);

        const a = document.createElement("canvas");
        a.width = 48;
        a.height = Math.round((48 * m.h) / m.w);
        const actx = a.getContext("2d", { willReadFrequently: true })!;
        actx.drawImage(images[i], 0, 0, a.width, a.height);
        const alpha = { data: actx.getImageData(0, 0, a.width, a.height).data, w: a.width, h: a.height };

        return { group, body, mat, blob, blobMat, rim, rimMat, alpha, jumpAt: -10, hover: 0, phase: i * 1.7, m };
      });

      // --- Natale: neve che scende, alberello dietro al gruppo, prato innevato -------------------
      const xmas = isChristmasTime();
      // La sezione diventa una sera d'inverno (vedi group-3d.css), così la neve si vede.
      if (xmas) wrap.closest("section")?.setAttribute("data-xmas", "");
      type Snow = {
        points: InstanceType<typeof THREE.Points>;
        base: Float32Array;
        speed: Float32Array;
        phase: Float32Array;
      };
      let snow: Snow | null = null;
      if (xmas) {
        // Fiocco morbido disegnato una volta.
        const fc = document.createElement("canvas");
        fc.width = fc.height = 64;
        const fctx = fc.getContext("2d")!;
        const fg = fctx.createRadialGradient(32, 32, 0, 32, 32, 32);
        fg.addColorStop(0, "rgba(255,255,255,1)");
        fg.addColorStop(0.45, "rgba(255,255,255,0.85)");
        fg.addColorStop(1, "rgba(255,255,255,0)");
        fctx.fillStyle = fg;
        fctx.fillRect(0, 0, 64, 64);
        const flakeTex = new THREE.CanvasTexture(fc);
        disposables.push(flakeTex);

        const count = window.innerWidth < 620 ? 160 : 320;
        const base = new Float32Array(count * 3);
        const speed = new Float32Array(count);
        const phase = new Float32Array(count);
        for (let i = 0; i < count; i++) {
          base[i * 3] = (Math.random() - 0.5) * 5.6;
          base[i * 3 + 1] = Math.random() * 2.6;
          base[i * 3 + 2] = -1.4 + Math.random() * 2.6;
          speed[i] = 0.12 + Math.random() * 0.16;
          phase[i] = Math.random() * Math.PI * 2;
        }
        const sgeo = new THREE.BufferGeometry();
        sgeo.setAttribute("position", new THREE.BufferAttribute(base.slice(), 3));
        // Il fiocco bianco su sfondo crema si vede poco: un filo di ombra calda lo stacca.
        const smat = new THREE.PointsMaterial({
          map: flakeTex,
          size: 0.05,
          transparent: true,
          depthWrite: false,
          color: 0xffffff,
          opacity: 0.9,
        });
        const points = new THREE.Points(sgeo, smat);
        points.renderOrder = 40;
        scene.add(points);
        disposables.push(sgeo, smat);
        snow = { points, base, speed, phase };

        // Prato innevato sotto al gruppo.
        const gc = document.createElement("canvas");
        gc.width = gc.height = 128;
        const gctx = gc.getContext("2d")!;
        const gg = gctx.createRadialGradient(64, 64, 0, 64, 64, 64);
        gg.addColorStop(0, "rgba(255,255,255,0.95)");
        gg.addColorStop(0.6, "rgba(255,255,255,0.6)");
        gg.addColorStop(1, "rgba(255,255,255,0)");
        gctx.fillStyle = gg;
        gctx.fillRect(0, 0, 128, 128);
        const groundTex = new THREE.CanvasTexture(gc);
        const groundMat = new THREE.MeshBasicMaterial({ map: groundTex, transparent: true, depthWrite: false });
        const groundGeo = new THREE.PlaneGeometry(4.4, 1.9);
        const ground = new THREE.Mesh(groundGeo, groundMat);
        ground.rotation.x = -Math.PI / 2;
        ground.position.set(0, 0.001, 0.1);
        ground.renderOrder = 0;
        ground.name = "ground";
        scene.add(ground);
        disposables.push(groundTex, groundMat, groundGeo);

        // Alberello stilizzato nei colori del logo, dietro al gruppo.
        scene.add(new THREE.HemisphereLight(0xfff6e8, 0xd8c4a8, 1.6));
        const sun = new THREE.DirectionalLight(0xffffff, 1.4);
        sun.position.set(-2, 3, 3);
        scene.add(sun);
        const tree = new THREE.Group();
        const needles = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
        const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a4e33, roughness: 0.95 });
        const gold = new THREE.MeshStandardMaterial({ color: 0xf8a41f, roughness: 0.3, metalness: 0.35, emissive: 0xf8a41f, emissiveIntensity: 0.35 });
        const ballRed = new THREE.MeshPhysicalMaterial({ color: 0xf1474e, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 });
        const ballGold = new THREE.MeshPhysicalMaterial({ color: 0xf8a41f, roughness: 0.2, metalness: 0.4, clearcoat: 1 });
        const ballWhite = new THREE.MeshPhysicalMaterial({ color: 0xfdf8f0, roughness: 0.25, clearcoat: 1 });
        disposables.push(needles, trunkMat, gold, ballRed, ballGold, ballWhite);

        const trunkGeo = new THREE.CylinderGeometry(0.055, 0.075, 0.24, 12);
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.y = 0.12;
        tree.add(trunk);
        disposables.push(trunkGeo);

        // Piani di rami: coni con il bordo frastagliato (punte dei rami) e colore più scuro all'interno.
        const dark = new THREE.Color(0x2f5536);
        const light = new THREE.Color(0x6a9b5e);
        const snowTint = new THREE.Color(0xf4f7f2);
        const makeTier = (r: number, h: number) => {
          const g = new THREE.ConeGeometry(r, h, 36, 4, true);
          const pos = g.getAttribute("position");
          const colors = new Float32Array(pos.count * 3);
          const c = new THREE.Color();
          for (let v = 0; v < pos.count; v++) {
            const x = pos.getX(v);
            const y = pos.getY(v);
            const z = pos.getZ(v);
            const t = (h / 2 - y) / h; // 0 in cima, 1 sul bordo
            const ang = Math.atan2(z, x);
            const tip = Math.max(0, Math.sin(ang * 18)); // 18 punte per piano
            const out = 1 + t * t * (tip * 0.16 - 0.04);
            pos.setXYZ(v, x * out, y - t * t * tip * 0.05, z * out);
            c.copy(dark).lerp(light, 0.25 + 0.75 * t * (0.5 + 0.5 * tip));
            // Un filo di neve sulle punte più alte di ogni piano.
            if (t > 0.35 && t < 0.7 && tip > 0.85) c.lerp(snowTint, 0.55);
            colors.set([c.r, c.g, c.b], v * 3);
          }
          g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
          g.computeVertexNormals();
          disposables.push(g);
          return new THREE.Mesh(g, needles);
        };
        const tiers: [number, number, number][] = [
          [0.6, 0.5, 0.42],
          [0.52, 0.46, 0.66],
          [0.44, 0.42, 0.88],
          [0.36, 0.38, 1.08],
          [0.27, 0.34, 1.26],
          [0.17, 0.3, 1.42],
        ];
        const ballGeo = new THREE.SphereGeometry(0.038, 18, 12);
        disposables.push(ballGeo);
        const balls = [ballRed, ballGold, ballWhite];
        tiers.forEach(([r, h, y], ti) => {
          const tier = makeTier(r, h);
          tier.position.y = y;
          tier.rotation.y = ti * 0.7;
          tree.add(tier);
          // Palline appese al bordo di ogni piano.
          const n = Math.max(3, Math.round(r * 13));
          for (let b = 0; b < n; b++) {
            const ang = (b / n) * Math.PI * 2 + ti * 0.9;
            const ball = new THREE.Mesh(ballGeo, balls[(b + ti) % 3]);
            ball.position.set(Math.cos(ang) * r * 0.9, y - h * 0.46, Math.sin(ang) * r * 0.9);
            ball.scale.setScalar(0.85 + ((b * 7 + ti * 3) % 5) * 0.08);
            tree.add(ball);
          }
        });

        // Festone d'oro a spirale.
        const spiral = (turns: number, offset: number, lift = 0) => {
          const pts: InstanceType<typeof THREE.Vector3>[] = [];
          for (let i = 0; i <= 160; i++) {
            const t = i / 160;
            const y = 0.28 + t * 1.25 + lift;
            const r = Math.max(0.04, 0.58 * (1 - (y - 0.2) / 1.42)); // appoggiato sui rami
            const a = t * turns * Math.PI * 2 + offset;
            pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
          }
          return pts;
        };
        const garlandGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spiral(3.2, 0)), 220, 0.008, 6, false);
        disposables.push(garlandGeo);
        tree.add(new THREE.Mesh(garlandGeo, gold));

        // Lucine che si accendono e spengono, lungo un'altra spirale.
        const bulbGeo = new THREE.SphereGeometry(0.018, 10, 8);
        disposables.push(bulbGeo);
        const bulbColors = [0xfff1c4, 0xffc45c, 0xff7a6e];
        const bulbMats = bulbColors.map((col) => new THREE.MeshBasicMaterial({ color: col }));
        disposables.push(...bulbMats);
        const bulbPts = spiral(4.2, 1.6, 0.03);
        const bulbs: InstanceType<typeof THREE.Mesh>[] = [];
        for (let i = 0; i < 44; i++) {
          const pnt = bulbPts[Math.round((i / 43) * (bulbPts.length - 1))];
          const bulb = new THREE.Mesh(bulbGeo, bulbMats[i % 3]);
          bulb.position.set(pnt.x * 1.05, pnt.y, pnt.z * 1.05);
          bulb.userData.phase = (i * 2.399) % (Math.PI * 2);
          tree.add(bulb);
          bulbs.push(bulb);
        }
        tree.userData.bulbs = bulbs;

        // Stella: il cuoricino del logo, in oro, in cima, con un alone caldo.
        const starShape = new THREE.Shape();
        starShape.moveTo(0, -0.5);
        starShape.bezierCurveTo(-0.15, -0.32, -0.55, -0.12, -0.55, 0.18);
        starShape.bezierCurveTo(-0.55, 0.42, -0.36, 0.55, -0.2, 0.55);
        starShape.bezierCurveTo(-0.08, 0.55, 0, 0.45, 0, 0.36);
        starShape.bezierCurveTo(0, 0.45, 0.08, 0.55, 0.2, 0.55);
        starShape.bezierCurveTo(0.36, 0.55, 0.55, 0.42, 0.55, 0.18);
        starShape.bezierCurveTo(0.55, -0.12, 0.15, -0.32, 0, -0.5);
        const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 3 });
        starGeo.center();
        disposables.push(starGeo);
        const star = new THREE.Mesh(starGeo, gold);
        star.scale.setScalar(0.17);
        star.position.y = 1.66;
        star.name = "star";
        tree.add(star);
        const glowCanvas = document.createElement("canvas");
        glowCanvas.width = glowCanvas.height = 64;
        const glctx = glowCanvas.getContext("2d")!;
        const glg = glctx.createRadialGradient(32, 32, 0, 32, 32, 32);
        glg.addColorStop(0, "rgba(255,210,120,0.75)");
        glg.addColorStop(1, "rgba(255,210,120,0)");
        glctx.fillStyle = glg;
        glctx.fillRect(0, 0, 64, 64);
        const glowTex = new THREE.CanvasTexture(glowCanvas);
        const glowMat = new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false });
        disposables.push(glowTex, glowMat);
        const glow = new THREE.Sprite(glowMat);
        glow.scale.setScalar(0.42);
        glow.position.y = 1.66;
        tree.add(glow);

        // Pacchetti regalo ai piedi dell'albero, nei colori del logo.
        const boxGeo = new THREE.BoxGeometry(1, 1, 1);
        disposables.push(boxGeo);
        const giftMats = [0xf1474e, 0x537a51, 0xf8a41f].map((col) => new THREE.MeshStandardMaterial({ color: col, roughness: 0.55 }));
        const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xfdf8f0, roughness: 0.4 });
        disposables.push(...giftMats, ribbonMat);
        const gifts: [number, number, number, number, number, number][] = [
          [-0.42, 0.34, 0.2, 0.22, 0.18, 0],
          [0.38, 0.3, 0.26, 0.18, 0.22, 1],
          [-0.05, 0.48, 0.16, 0.14, 0.16, 2],
        ];
        for (const [gx, gz, w, hgt, d, mi] of gifts) {
          const box = new THREE.Group();
          const body = new THREE.Mesh(boxGeo, giftMats[mi]);
          body.scale.set(w, hgt, d);
          const r1 = new THREE.Mesh(boxGeo, ribbonMat);
          r1.scale.set(w * 1.02, hgt * 1.02, d * 0.18);
          const r2 = new THREE.Mesh(boxGeo, ribbonMat);
          r2.scale.set(w * 0.18, hgt * 1.02, d * 1.02);
          box.add(body, r1, r2);
          box.position.set(gx, hgt / 2, gz);
          box.rotation.y = gx * 1.4;
          tree.add(box);
        }

        tree.scale.setScalar(0.86);
        // Col gruppo di Natale l'albero sta nel varco della fila dietro.
        tree.position.set(xmasSet ? 0.13 : 0.62, 0, xmasSet ? -1.05 : -1.05);
        tree.name = "tree";
        scene.add(tree);
      }

      // --- Cuoricini (la stessa forma del cuoricino del logo, nei tre colori del marchio) -----------
      const heartShape = new THREE.Shape();
      heartShape.moveTo(0, -0.5);
      heartShape.bezierCurveTo(-0.15, -0.32, -0.55, -0.12, -0.55, 0.18);
      heartShape.bezierCurveTo(-0.55, 0.42, -0.36, 0.55, -0.2, 0.55);
      heartShape.bezierCurveTo(-0.08, 0.55, 0, 0.45, 0, 0.36);
      heartShape.bezierCurveTo(0, 0.45, 0.08, 0.55, 0.2, 0.55);
      heartShape.bezierCurveTo(0.36, 0.55, 0.55, 0.42, 0.55, 0.18);
      heartShape.bezierCurveTo(0.55, -0.12, 0.15, -0.32, 0, -0.5);
      const heartGeo = new THREE.ExtrudeGeometry(heartShape, {
        depth: 0.18, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 3, curveSegments: 12,
      });
      heartGeo.center();
      disposables.push(heartGeo);
      const HEART_COLORS = [0xf1474e, 0xf8a41f, 0x537a51];
      type Heart = { mesh: InstanceType<typeof THREE.Mesh>; mat: InstanceType<typeof THREE.MeshBasicMaterial>; born: number; x: number; y: number; z: number; vx: number; spin: number; size: number };
      const hearts: Heart[] = Array.from({ length: 30 }, (_, i) => {
        const mat = new THREE.MeshBasicMaterial({ color: HEART_COLORS[i % 3], transparent: true, opacity: 0, depthWrite: false });
        const mesh = new THREE.Mesh(heartGeo, mat);
        mesh.visible = false;
        mesh.renderOrder = 30;
        scene.add(mesh);
        disposables.push(mat);
        return { mesh, mat, born: -10, x: 0, y: 0, z: 0, vx: 0, spin: 0, size: 0.1 };
      });
      let heartCursor = 0;
      const HEART_LIFE = 1.5;
      const burst = (p: Person, at: number) => {
        for (let n = 0; n < 6; n++) {
          const h = hearts[heartCursor++ % hearts.length];
          h.born = at + n * 0.07;
          h.x = p.group.position.x + (Math.random() - 0.5) * 0.25;
          h.y = p.m.height * 0.75 + Math.random() * 0.15;
          h.z = p.group.position.z + 0.1;
          h.vx = (Math.random() - 0.5) * 0.5;
          h.spin = (Math.random() - 0.5) * 5;
          h.size = 0.07 + Math.random() * 0.06;
        }
      };

      // --- Luce calda dietro al gruppo e lucciole a profondità diverse -------------------------
      // Quando la sezione entra si accende un alone dorato alle spalle dei ragazzi e intorno
      // compaiono piccole luci sospese: davanti, in mezzo e dietro, così la camera che si muove
      // fa sentire la profondità. Non intercettano il tocco (non sono nel raycast).
      const glowCanvas = document.createElement("canvas");
      glowCanvas.width = glowCanvas.height = 256;
      const gctx2 = glowCanvas.getContext("2d")!;
      const glowGrad = gctx2.createRadialGradient(128, 128, 0, 128, 128, 128);
      glowGrad.addColorStop(0, "rgba(255,214,140,0.85)");
      glowGrad.addColorStop(0.35, "rgba(255,190,110,0.36)");
      glowGrad.addColorStop(0.92, "rgba(255,190,110,0)");
      gctx2.fillStyle = glowGrad;
      gctx2.fillRect(0, 0, 256, 256);
      const glowTex = new THREE.CanvasTexture(glowCanvas);
      glowTex.colorSpace = THREE.SRGBColorSpace;
      const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, opacity: 0 });
      const glowGeo = new THREE.PlaneGeometry(5, 2.7);
      const glow = new THREE.Mesh(glowGeo, glowMat);
      glow.position.set(0, xmasSet ? 1.05 : 0.95, -1.7);
      glow.renderOrder = -1;
      scene.add(glow);
      disposables.push(glowTex, glowMat, glowGeo);

      const moteCanvas = document.createElement("canvas");
      moteCanvas.width = moteCanvas.height = 64;
      const mctx = moteCanvas.getContext("2d")!;
      const moteGrad = mctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      moteGrad.addColorStop(0, "rgba(255,236,180,1)");
      moteGrad.addColorStop(0.22, "rgba(255,196,100,0.75)");
      moteGrad.addColorStop(1, "rgba(255,206,120,0)");
      mctx.fillStyle = moteGrad;
      mctx.fillRect(0, 0, 64, 64);
      const moteTex = new THREE.CanvasTexture(moteCanvas);
      disposables.push(moteTex);
      // Due nuvole di luci: una dietro al gruppo e una davanti. I ragazzi non scrivono la profondità,
      // quindi l'ordine di disegno decide chi sta davanti: dietro prima di loro, davanti dopo.
      type Motes = { points: InstanceType<typeof THREE.Points>; mat: InstanceType<typeof THREE.PointsMaterial>; base: Float32Array; phase: Float32Array; n: number };
      const few = window.innerWidth < 620;
      const makeMotes = (n: number, zMin: number, zMax: number, order: number, size: number): Motes => {
        const base = new Float32Array(n * 3);
        const phase = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          base[i * 3] = (Math.random() - 0.5) * 5.4;
          base[i * 3 + 1] = 0.15 + Math.random() * 2.3;
          base[i * 3 + 2] = zMin + Math.random() * (zMax - zMin);
          phase[i] = Math.random() * Math.PI * 2;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(base.slice(), 3));
        const mat = new THREE.PointsMaterial({ map: moteTex, size, transparent: true, depthWrite: false, opacity: 0 });
        const points = new THREE.Points(geo, mat);
        points.renderOrder = order;
        scene.add(points);
        disposables.push(geo, mat);
        return { points, mat, base, phase, n };
      };
      const moteSets = [makeMotes(few ? 20 : 40, -1.7, -0.75, 2, 0.22), makeMotes(few ? 8 : 16, 0.85, 1.5, 45, 0.36)];

      // L'ordine da sinistra a destra, per l'onda di saluto.
      const rank = new Map(people.map((p) => [p, 0]));
      const ranked = () => [...people].sort((a, b) => a.group.position.x - b.group.position.x).forEach((p, i) => rank.set(p, i));

      // --- Camera e dimensioni -------------------------------------------------------------
      const target = new THREE.Vector3(0, xmasSet ? 0.9 : 0.78, 0);
      let dist = 6;
      const fit = () => {
        const w = canvas.clientWidth || 1;
        const h = canvas.clientHeight || 1;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        const vFov = (camera.fov * Math.PI) / 180;
        // Sul telefono il gruppo si stringe e si sfalsa in profondità, così i ragazzi restano grandi.
        const compact = camera.aspect < 1.4;
        people.forEach((p, i) => {
          p.group.position.x = p.m.x * (compact ? (xmasSet ? 0.54 : 0.66) : 1);
          p.group.position.z = p.m.z + (compact && p.m.height < 1.5 && p.m.height > 0.7 ? (i % 2 ? 0.28 : -0.18) : 0);
          p.body.renderOrder = 10 + Math.round(p.group.position.z * 10);
          p.rim.renderOrder = p.body.renderOrder - 1;
        });
        ranked();
        scene.getObjectByName("ground")?.scale.set(compact ? 0.72 : 1, 1, 1);
        const needW = xmasSet ? (compact ? 2.7 : 4.35) : compact ? 3.05 : 3.9; // larghezza del gruppo con un po' di aria
        const needH = xmasSet ? 2.2 : 1.95;
        dist = Math.max(needH / 2 / Math.tan(vFov / 2), needW / 2 / Math.tan(vFov / 2) / camera.aspect) + 0.6;
        camera.updateProjectionMatrix();
      };
      // Il palcoscenico (vedi home-cinema.css) resta fermo mentre la sezione scorre: quanto ne hai
      // attraversato guida la camera. Senza palcoscenico fermo la scena resta frontale e illuminata.
      const section = wrap.closest("section");
      const stage = wrap.closest(".group-stage");
      let pinned = false;
      const checkPinned = () => {
        pinned = !!stage && getComputedStyle(stage).position === "sticky";
      };
      fit();
      checkPinned();
      const ro = new ResizeObserver(() => {
        fit();
        checkPinned();
      });
      ro.observe(canvas);

      // --- Input ----------------------------------------------------------------------------
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
      const onMove = (e: PointerEvent) => {
        if (e.pointerType !== "mouse") return;
        pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
        pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
      };
      let tiltBase: number | null = null;
      const onTilt = (e: DeviceOrientationEvent) => {
        if (e.beta == null || e.gamma == null) return;
        if (tiltBase == null) tiltBase = e.beta;
        pointer.tx = Math.max(-1, Math.min(1, e.gamma / 25));
        pointer.ty = Math.max(-1, Math.min(1, (e.beta - tiltBase) / 25));
      };
      type DOE = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };
      const needsPermission = typeof (window.DeviceOrientationEvent as DOE | undefined)?.requestPermission === "function";
      let tiltOn = false;
      const enableTilt = () => {
        if (tiltOn || reduce) return;
        tiltOn = true;
        window.addEventListener("deviceorientation", onTilt);
      };
      if (!reduce) {
        window.addEventListener("pointermove", onMove, { passive: true });
        if (!needsPermission && matchMedia("(pointer: coarse)").matches) enableTilt();
      }

      const raycaster = new THREE.Raycaster();
      const ndc = new THREE.Vector2();
      /** La persona sotto al dito, guardando la trasparenza del disegno (non il rettangolo). */
      const pick = (e: PointerEvent) => {
        const r = canvas.getBoundingClientRect();
        ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        raycaster.setFromCamera(ndc, camera);
        const hits = raycaster.intersectObjects(people.map((p) => p.body), false);
        for (const h of hits) {
          const p = people.find((q) => q.body === h.object);
          if (!p || !h.uv) continue;
          const px = Math.min(p.alpha.w - 1, Math.floor(h.uv.x * p.alpha.w));
          const py = Math.min(p.alpha.h - 1, Math.floor((1 - h.uv.y) * p.alpha.h));
          if (p.alpha.data[(py * p.alpha.w + px) * 4 + 3] > 60) return p;
        }
        return null;
      };
      let clock = 0;
      let story = 0.5;
      const onDown = (e: PointerEvent) => {
        const p = pick(e);
        if (!p) return;
        if (!reduce) {
          p.jumpAt = clock;
          burst(p, clock + 0.12);
        }
        // Campanella (solo se il suono del sito è acceso, vedi SoundToggle): una nota diversa per ciascuno.
        window.dispatchEvent(new CustomEvent("io:chime", { detail: rank.get(p) ?? 0 }));
        if (needsPermission && !tiltOn) {
          (window.DeviceOrientationEvent as DOE).requestPermission!()
            .then((res) => res === "granted" && enableTilt())
            .catch(() => {});
        }
      };
      let hovered: Person | null = null;
      const onHover = (e: PointerEvent) => {
        if (e.pointerType !== "mouse") return;
        hovered = pick(e);
        canvas.style.cursor = hovered ? "pointer" : "";
      };
      const onLeave = () => {
        hovered = null;
      };
      canvas.addEventListener("pointerleave", onLeave);
      canvas.addEventListener("pointerdown", onDown);
      canvas.addEventListener("pointermove", onHover, { passive: true });

      // --- Animazione -----------------------------------------------------------------------
      let visible = false;
      let enteredAt = -1; // l'ingresso parte la prima volta che la sezione è davvero sullo schermo
      const io = new IntersectionObserver(
        ([entry]) => {
          visible = entry.isIntersecting;
        },
        { threshold: 0.25 },
      );
      io.observe(wrap);

      const amp = () => (canvas.clientWidth < 520 ? 0.6 : 1);
      let last = -1;
      let raf = 0;
      let shown = false; // il canvas compare solo dopo un fotogramma disegnato davvero
      let failed = false;
      const fail = (err: unknown) => {
        if (failed) return;
        failed = true;
        cancelAnimationFrame(raf);
        console.warn("[Siamo noi] 3D non disponibile, mostro le immagini", err);
        if (!disposed) setReady(false); // torna visibile il fallback
      };
      const frame = (now: number) => {
        if (failed) return;
        raf = requestAnimationFrame(frame);
        // Il primo fotogramma si disegna comunque, anche se la sezione non è ancora "visibile".
        if (shown && (!visible || document.hidden)) {
          last = -1;
          return;
        }
        try {
          draw(now);
        } catch (err) {
          fail(err);
          return;
        }
        if (!shown) {
          if (renderer.getContext().isContextLost()) return fail("context lost");
          shown = true;
          if (!disposed) setReady(true);
        }
      };
      const draw = (now: number) => {
        // Orologio che avanza solo quando la sezione si vede.
        if (last >= 0) clock += Math.min(0.05, (now - last) / 1000);
        last = now;
        if (enteredAt < 0) enteredAt = clock;
        const t = clock - enteredAt;

        pointer.x += (pointer.tx - pointer.x) * 0.05;
        pointer.y += (pointer.ty - pointer.y) * 0.05;
        const a = reduce ? 0 : amp();
        // Ingresso: la camera arriva da più lontano e un po' più in alto, poi si posa.
        const come = reduce ? 1 : clamp01(t / 2.6);
        const settle = 1 - Math.pow(1 - come, 3);
        // Avanzamento nella sezione (0 = arriva, 1 = se ne va), morbido.
        let goal = 0.5;
        if (pinned && section && !reduce) {
          const r = section.getBoundingClientRect();
          goal = clamp01(-r.top / Math.max(1, r.height - window.innerHeight));
        }
        story += (goal - story) * 0.1;
        // La camera gira piano intorno al gruppo (±20°) e si avvicina a metà percorso.
        const orbit = (story - 0.5) * 0.7;
        const d = dist * (1 + 0.24 * (1 - settle)) * (1 - 0.1 * Math.sin(story * Math.PI));
        camera.position.set(
          target.x + Math.sin(orbit) * d + pointer.x * 0.55 * a,
          target.y + 0.32 + 0.16 * (1 - settle) - pointer.y * 0.22 * a,
          target.z + Math.cos(orbit) * d,
        );
        camera.lookAt(target);
        // La luce si accende sui ragazzi man mano che entri nella scena.
        const spot = reduce ? 1 : smooth(clamp01(story / 0.42));
        const tone = 0.8 + 0.2 * spot;
        for (const p of people) p.mat.color.setRGB(tone, tone * 0.985, tone * 0.95);

        // La luce dietro al gruppo si accende, le lucciole compaiono e salgono piano.
        const lightUp = reduce ? 1 : clamp01((t - 0.3) / 1.8);
        glowMat.opacity = (xmas ? 0.72 : 0.6) * lightUp * lightUp * (3 - 2 * lightUp) * (0.7 + 0.3 * spot);
        for (const set of moteSets) {
          // Le luci davanti sono "fuori fuoco": più grandi e più tenui, come in una fotografia.
          set.mat.opacity = (set === moteSets[1] ? 0.5 : 0.85) * lightUp;
          const pos = set.points.geometry.getAttribute("position") as InstanceType<typeof THREE.BufferAttribute>;
          const arr = pos.array as Float32Array;
          for (let i = 0; i < set.n; i++) {
            const ph = set.phase[i];
            const rise = reduce ? 0 : clock * 0.05 * (0.6 + (i % 5) * 0.12);
            let y = set.base[i * 3 + 1] + rise;
            y = 0.15 + ((((y - 0.15) % 2.3) + 2.3) % 2.3);
            arr[i * 3] = set.base[i * 3] + (reduce ? 0 : Math.sin(clock * 0.5 + ph) * 0.06);
            arr[i * 3 + 1] = y;
            arr[i * 3 + 2] = set.base[i * 3 + 2] + (reduce ? 0 : Math.cos(clock * 0.4 + ph) * 0.05);
          }
          pos.needsUpdate = true;
        }

        people.forEach((p, i) => {
          let y = 0;
          let s = 1;
          let opacity = 1;
          let rz = 0;
          if (!reduce) {
            const order = [2, 1, 4, 0, 5, 3].indexOf(i); // prima il più grande, il bebè per ultimo
            const k = spring(t - 0.15 - order * 0.16, 5.5, 8);
            y = -0.35 * (1 - k);
            s = 0.86 + 0.14 * k;
            opacity = clamp01(k * 1.6);
            // Respiro e piccolo dondolio.
            const breathe = Math.sin(clock * 1.6 + p.phase) * 0.008;
            p.body.scale.set(1 - breathe * 0.5, 1 + breathe, 1);
            rz = Math.sin(clock * 0.9 + p.phase) * 0.012;
            // Onda di saluto: dopo l'ingresso e poi ogni 14 secondi, da sinistra a destra.
            const WAVE_FIRST = 2.4;
            const WAVE_EVERY = 14;
            if (t > WAVE_FIRST) {
              const w = ((t - WAVE_FIRST) % WAVE_EVERY) - (rank.get(p) ?? 0) * 0.13;
              if (w > 0 && w < 0.45) y += Math.sin((w / 0.45) * Math.PI) * p.m.height * 0.09;
            }
            // Si girano un poco verso il mouse; chi sta sotto il mouse si fa avanti.
            const baseYaw = -p.group.position.x * 0.07;
            const lift = hovered === p ? 1 : 0;
            p.hover += (lift - p.hover) * 0.15;
            // Si girano anche verso la camera che gira, così restano rivolti a chi guarda.
            p.group.rotation.y = baseYaw * (1 - p.hover) + pointer.x * 0.1 + orbit * 0.8;
            y += p.hover * p.m.height * 0.035;
            s *= 1 + p.hover * 0.045;
            // Salto quando viene toccato.
            const d = clock - p.jumpAt;
            if (d >= 0 && d < 0.75) {
              const jump = Math.sin((d / 0.6) * Math.PI);
              if (d < 0.6) y += jump * p.m.height * 0.22;
              else p.body.scale.set(1.04, 0.95, 1); // piccolo atterraggio
              rz += Math.sin(d * 18) * 0.03 * (1 - d / 0.75);
            }
          }
          p.group.scale.setScalar(s);
          p.body.position.y = y;
          p.body.rotation.z = rz;
          p.mat.opacity = opacity;
          p.blobMat.opacity = opacity * (1 - Math.min(0.6, y / Math.max(0.01, p.m.height * 0.3)));
          p.rimMat.opacity = opacity * (xmas ? 0.5 : 0.42) * spot;
          p.blob.scale.setScalar(1 - Math.min(0.35, y));
        });

        if (snow) {
          const pos = snow.points.geometry.getAttribute("position") as InstanceType<typeof THREE.BufferAttribute>;
          const arr = pos.array as Float32Array;
          const n = snow.speed.length;
          for (let i = 0; i < n; i++) {
            const fall = reduce ? 0 : clock * snow.speed[i];
            let y = snow.base[i * 3 + 1] - fall;
            y = ((y % 2.6) + 2.6) % 2.6; // ricomincia dall'alto
            const sway = reduce ? 0 : Math.sin(clock * 0.8 + snow.phase[i]) * 0.08;
            arr[i * 3] = snow.base[i * 3] + sway;
            arr[i * 3 + 1] = y;
            arr[i * 3 + 2] = snow.base[i * 3 + 2];
          }
          pos.needsUpdate = true;
          const treeObj = scene.getObjectByName("tree");
          if (treeObj && !reduce) {
            treeObj.rotation.y = clock * 0.16; // gira piano, così si vede che è in 3D
            for (const bulb of treeObj.userData.bulbs as InstanceType<typeof THREE.Mesh>[]) {
              const on = 0.5 + 0.5 * Math.sin(clock * 2.2 + bulb.userData.phase * 3);
              bulb.scale.setScalar(0.6 + on * 0.7);
            }
          }
          const star = scene.getObjectByName("star");
          if (star && !reduce) {
            star.rotation.y = Math.sin(clock * 0.7) * 0.5;
            star.scale.setScalar(0.17 * (1 + Math.sin(clock * 2.4) * 0.05));
          }
        }
        for (const h of hearts) {
          const age = clock - h.born;
          if (age < 0 || age > HEART_LIFE) {
            h.mesh.visible = false;
            continue;
          }
          const k = age / HEART_LIFE;
          h.mesh.visible = true;
          const pop = Math.min(1, age / 0.18);
          h.mesh.position.set(h.x + h.vx * k + Math.sin(age * 5 + h.spin) * 0.04, h.y + 0.6 * (1 - (1 - k) * (1 - k)), h.z);
          h.mesh.rotation.set(0, age * h.spin, Math.sin(age * 4) * 0.25);
          h.mesh.scale.setScalar(h.size * (0.4 + 0.6 * pop) * (1 + 0.15 * Math.sin(age * 12) * (1 - k)));
          h.mat.opacity = Math.min(1, age / 0.12) * (1 - k * k);
        }
        renderer.render(scene, camera);
      };
      const onLost = (e: Event) => {
        e.preventDefault();
        fail("context lost");
      };
      canvas.addEventListener("webglcontextlost", onLost);
      // Stato iniziale: la sezione è già sullo schermo?
      const r0 = wrap.getBoundingClientRect();
      visible = r0.top < window.innerHeight && r0.bottom > 0;
      try {
        await renderer.compileAsync(scene, camera); // shader in parallelo, senza bloccare
      } catch {
        /* si compilano al primo fotogramma */
      }
      raf = requestAnimationFrame((now) => frame(now));

      cleanup = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        io.disconnect();
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("deviceorientation", onTilt);
        canvas.removeEventListener("pointerdown", onDown);
        canvas.removeEventListener("pointermove", onHover);
        canvas.removeEventListener("pointerleave", onLeave);
        canvas.removeEventListener("webglcontextlost", onLost);
        disposables.forEach((d) => d.dispose());
        renderer.dispose();
      };
      if (disposed) cleanup();
    }

    return () => {
      disposed = true;
      near.disconnect();
      cleanup();
    };
  }, []);

  return (
    <div
      ref={wrapRef}
      className="group-3d"
      data-ready={ready || undefined}
      role="img"
      aria-label="I bambini e i ragazzi di Insieme Oltre, tutti insieme"
    >
      <div className="group-3d-fallback" aria-hidden="true" style={{ "--n": members.length } as CSSProperties}>
        {members.map((m) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={m.src}
            src={m.src}
            alt=""
            width={m.w}
            height={m.h}
            loading="lazy"
            decoding="async"
            style={{ height: `${(m.height / Math.max(...members.map((q) => q.height))) * 100}%` }}
          />
        ))}
      </div>
      <canvas ref={canvasRef} className="group-3d-canvas" aria-hidden="true" />
    </div>
  );
}
