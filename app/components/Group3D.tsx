"use client";

import { useEffect, useRef, useState } from "react";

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

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const spring = (t: number, k = 6, w = 9) => (t <= 0 ? 0 : 1 - Math.exp(-k * t) * Math.cos(w * t));

export function Group3D() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    let disposed = false;
    let cleanup = () => {};

    // Carica three.js e le immagini solo quando la sezione si avvicina.
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        start().catch(() => {
          /* resta il fallback */
        });
      },
      { rootMargin: "400px 0px" },
    );
    near.observe(wrap);

    async function start() {
      const THREE = await import("three");
      if (disposed || !canvas || !wrap) return;

      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
      } catch {
        return;
      }
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);

      // Immagini: texture per la scena + piccola copia per capire dove il tocco cade sul disegno.
      const images = await Promise.all(
        GROUP.map(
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
        alpha: { data: Uint8ClampedArray; w: number; h: number };
        jumpAt: number;
        hover: number;
        phase: number;
        m: Member;
      };
      const people: Person[] = GROUP.map((m, i) => {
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

        return { group, body, mat, blob, blobMat, alpha, jumpAt: -10, hover: 0, phase: i * 1.7, m };
      });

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

      // L'ordine da sinistra a destra, per l'onda di saluto.
      const rank = new Map(people.map((p) => [p, 0]));
      const ranked = () => [...people].sort((a, b) => a.group.position.x - b.group.position.x).forEach((p, i) => rank.set(p, i));

      // --- Camera e dimensioni -------------------------------------------------------------
      const target = new THREE.Vector3(0, 0.78, 0);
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
          p.group.position.x = p.m.x * (compact ? 0.66 : 1);
          p.group.position.z = p.m.z + (compact && p.m.height < 1.5 && p.m.height > 0.7 ? (i % 2 ? 0.28 : -0.18) : 0);
          p.body.renderOrder = 10 + Math.round(p.group.position.z * 10);
        });
        ranked();
        const needW = compact ? 3.05 : 3.9; // larghezza del gruppo con un po' di aria
        const needH = compact ? 1.95 : 1.95;
        dist = Math.max(needH / 2 / Math.tan(vFov / 2), needW / 2 / Math.tan(vFov / 2) / camera.aspect) + 0.6;
        camera.updateProjectionMatrix();
      };
      fit();
      const ro = new ResizeObserver(fit);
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
      const onDown = (e: PointerEvent) => {
        const p = pick(e);
        if (!p) return;
        if (!reduce) {
          p.jumpAt = clock;
          burst(p, clock + 0.12);
        }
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
      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        if (!visible || document.hidden) {
          last = -1;
          return;
        }
        // Orologio che avanza solo quando la sezione si vede.
        if (last >= 0) clock += Math.min(0.05, (now - last) / 1000);
        last = now;
        if (enteredAt < 0) enteredAt = clock;
        const t = clock - enteredAt;

        pointer.x += (pointer.tx - pointer.x) * 0.05;
        pointer.y += (pointer.ty - pointer.y) * 0.05;
        const a = reduce ? 0 : amp();
        camera.position.set(target.x + pointer.x * 0.55 * a, target.y + 0.32 - pointer.y * 0.22 * a, target.z + dist);
        camera.lookAt(target);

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
            p.group.rotation.y = baseYaw * (1 - p.hover) + pointer.x * 0.1;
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
          p.blob.scale.setScalar(1 - Math.min(0.35, y));
        });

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
      raf = requestAnimationFrame((now) => {
        renderer.compile(scene, camera);
        frame(now);
        if (!disposed) setReady(true);
      });

      cleanup = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        io.disconnect();
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("deviceorientation", onTilt);
        canvas.removeEventListener("pointerdown", onDown);
        canvas.removeEventListener("pointermove", onHover);
        canvas.removeEventListener("pointerleave", onLeave);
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
      <div className="group-3d-fallback" aria-hidden="true">
        {GROUP.map((m) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={m.src}
            src={m.src}
            alt=""
            width={m.w}
            height={m.h}
            loading="lazy"
            decoding="async"
            style={{ height: `${(m.height / 1.72) * 100}%` }}
          />
        ))}
      </div>
      <canvas ref={canvasRef} className="group-3d-canvas" aria-hidden="true" />
    </div>
  );
}
