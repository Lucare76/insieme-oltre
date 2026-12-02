"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Logo di Insieme Oltre in 3D (three.js), costruito dal vettoriale ufficiale
 * (public/insieme-oltre-logo-3d.svg): ogni forma viene estrusa con i colori del logo.
 * Il PNG passato come children resta sotto come fallback: si vede finché il 3D non è pronto,
 * se il browser non ha WebGL, o se qualcosa va storto.
 */

const SVG_URL = "/insieme-oltre-logo-3d.svg";

type Role = "figure" | "child" | "word" | "swoosh";

/** Spessore e smusso per tipo di forma (unità del vettoriale, larghezza logo ≈ 590). */
const EXTRUDE: Record<Role, { depth: number; bevel: number; z: number }> = {
  figure: { depth: 22, bevel: 2.6, z: 0 },
  child: { depth: 24, bevel: 2.4, z: 8 },
  word: { depth: 12, bevel: 0.7, z: 0 },
  swoosh: { depth: 6, bevel: 0.6, z: 0 },
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Molla smorzata in forma chiusa: 0 → 1 con un piccolo rimbalzo, poi ferma. */
const spring = (t: number, k = 7, w = 9) => (t <= 0 ? 0 : 1 - Math.exp(-k * t) * Math.cos(w * t));

export function Logo3D({ children, className }: { children: ReactNode; className?: string }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    let disposed = false;
    let cleanup = () => {};

    (async () => {
      const [THREE, { SVGLoader }, { RoomEnvironment }, svgText] = await Promise.all([
        import("three"),
        import("three/addons/loaders/SVGLoader.js"),
        import("three/addons/environments/RoomEnvironment.js"),
        fetch(SVG_URL).then((r) => (r.ok ? r.text() : Promise.reject(new Error("svg")))),
      ]);
      if (disposed) return;

      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
      } catch {
        return; // niente WebGL: resta il PNG
      }
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.NoToneMapping; // colori del logo fedeli, senza schiarirli

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      scene.environmentIntensity = 0.35;

      const key = new THREE.DirectionalLight(0xfff4e6, 1.5);
      key.position.set(-0.6, 1, 1.4);
      const rim = new THREE.DirectionalLight(0xffe2b8, 0.9);
      rim.position.set(1.2, 0.4, -0.8);
      scene.add(key, rim, new THREE.AmbientLight(0xffffff, 0.45));

      const camera = new THREE.PerspectiveCamera(28, 1, 1, 6000);

      // --- Geometria dal vettoriale -------------------------------------------------------
      const data = new SVGLoader().parse(svgText);
      const root = new THREE.Group(); // rotazioni d'insieme
      const logo = new THREE.Group(); // centrato e capovolto (SVG ha la y verso il basso)
      root.add(logo);
      scene.add(root);

      type Piece = { obj: InstanceType<typeof THREE.Group>; role: Role; order: number; cx: number; cy: number; small: boolean };
      const pieces: Piece[] = [];
      const geometries: { dispose(): void }[] = [];
      const materials: { dispose(): void }[] = [];
      const matCache = new Map<string, InstanceType<typeof THREE.MeshPhysicalMaterial>>();

      data.paths.forEach((path, i) => {
        const node = path.userData?.node as Element | undefined;
        const role = (node?.getAttribute("data-role") as Role) || "word";
        const color = path.color.getHexString();
        let mat = matCache.get(color);
        if (!mat) {
          mat = new THREE.MeshPhysicalMaterial({
            color: path.color,
            roughness: 0.38,
            metalness: 0,
            clearcoat: 0.45,
            clearcoatRoughness: 0.28,
          });
          matCache.set(color, mat);
          materials.push(mat);
        }
        const cfg = EXTRUDE[role];
        const shapes = SVGLoader.createShapes(path);
        const geo = new THREE.ExtrudeGeometry(shapes, {
          depth: cfg.depth,
          bevelEnabled: true,
          bevelThickness: cfg.bevel,
          bevelSize: cfg.bevel * 0.7,
          bevelSegments: 4,
          curveSegments: role === "word" ? 10 : 18,
        });
        geo.computeBoundingBox();
        const bb = geo.boundingBox!;
        const cx = (bb.min.x + bb.max.x) / 2;
        const cy = (bb.min.y + bb.max.y) / 2;
        // Pivot al centro di ogni forma, così ognuna può muoversi da sola.
        geo.translate(-cx, -cy, -cfg.depth / 2);
        geometries.push(geo);
        const mesh = new THREE.Mesh(geo, mat);
        const holder = new THREE.Group();
        holder.add(mesh);
        holder.position.set(cx, cy, cfg.z); // y SVG: il gruppo è capovolto
        logo.add(holder);
        const small = role === "child" && cy < 340; // il cuoricino sopra il bimbo
        pieces.push({ obj: holder, role, order: i, cx, cy, small });
      });

      // Centra e capovolgi.
      const box = new THREE.Box3().setFromObject(logo);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      logo.scale.set(1, -1, 1);
      logo.position.set(-center.x, center.y, 0);

      // Ordine delle lettere da sinistra a destra, per l'ingresso a onda.
      const words = pieces.filter((p) => p.role === "word").sort((a, b) => a.cx - b.cx);
      words.forEach((p, i) => (p.order = i / Math.max(1, words.length - 1)));

      // --- Dimensioni ---------------------------------------------------------------------
      const fit = () => {
        const w = canvas.clientWidth || wrap.clientWidth || 1;
        const h = canvas.clientHeight || wrap.clientHeight || 1;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        const vFov = (camera.fov * Math.PI) / 180;
        const margin = 1.16;
        const distH = (size.y * margin) / 2 / Math.tan(vFov / 2);
        const distW = (size.x * margin) / 2 / Math.tan(vFov / 2) / camera.aspect;
        camera.position.set(0, 0, Math.max(distH, distW) + size.z);
        camera.lookAt(0, 0, 0);
        camera.updateProjectionMatrix();
      };
      fit();
      const ro = new ResizeObserver(fit);
      ro.observe(wrap);

      // --- Movimento ----------------------------------------------------------------------
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
      const onPointer = (e: PointerEvent) => {
        pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
        pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
      };
      if (!reduce) window.addEventListener("pointermove", onPointer, { passive: true });

      const W = size.x;
      /** Posa di ogni forma al tempo t (secondi dall'inizio): ingresso, poi quiete. */
      const pose = (p: Piece, t: number) => {
        const o = p.obj;
        const baseZ = EXTRUDE[p.role].z;
        let dx = 0, dy = 0, dz = 0, ry = 0, s = 1;
        if (!reduce) {
          if (p.role === "figure") {
            const left = p.cx < 300; // rosso a sinistra, verde a destra
            const k = spring(t - (p.cy < 290 ? 0.15 : 0), 3.6, 5.2);
            dx = (left ? -1 : 1) * W * 0.55 * (1 - k);
            dz = 260 * (1 - k);
            ry = (left ? -1 : 1) * 1.1 * (1 - k);
          } else if (p.role === "child") {
            const k = spring(t - (p.small ? 0.95 : 0.55), 6.5, 10);
            dy = (p.small ? -1 : 1) * 160 * (1 - k); // il bimbo sale, il cuoricino scende
            s = 0.2 + 0.8 * clamp01(k * 1.05);
            if (p.small && t > 1.6) dy += Math.sin((t - 1.6) * 2.2) * 3.5;
          } else if (p.role === "word") {
            const k = spring(t - 1.05 - p.order * 0.55, 8, 11);
            dy = 70 * (1 - k);
            dz = 120 * (1 - k);
            s = clamp01(k * 1.4);
          } else {
            const k = clamp01((t - 1.9) / 0.7);
            s = 1 - Math.pow(1 - k, 3);
          }
        }
        // Gruppo capovolto: dy positivo = verso il basso sullo schermo.
        o.position.set(p.cx + dx, p.cy + dy, baseZ + dz);
        o.rotation.set(0, ry, 0);
        if (p.role === "swoosh") o.scale.set(Math.max(0.001, s), 1, 1);
        else o.scale.setScalar(Math.max(0.001, s));
      };

      let visible = true;
      const io = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
      });
      io.observe(wrap);

      let start = -1; // l'orologio dell'ingresso parte dopo il primo fotogramma (shader compilati)
      let warm = false;
      let raf = 0;
      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        if (!visible || document.hidden) return;
        if (start < 0 && warm) start = now;
        const t = start < 0 ? -1 : (now - start) / 1000 - 0.6;
        pointer.x += (pointer.tx - pointer.x) * 0.06;
        pointer.y += (pointer.ty - pointer.y) * 0.06;
        for (const p of pieces) pose(p, t);
        if (reduce) {
          root.rotation.set(0.06, -0.22, 0);
        } else {
          const idle = clamp01((t - 2.4) / 1.5);
          root.rotation.y = idle * Math.sin(t * 0.45) * 0.2 + pointer.x * 0.28;
          root.rotation.x = 0.05 + idle * Math.sin(t * 0.33) * 0.04 + pointer.y * 0.14;
        }
        renderer.render(scene, camera);
      };
      // Primo fotogramma subito, poi il canvas può comparire.
      raf = requestAnimationFrame((now) => {
        renderer.compile(scene, camera);
        frame(now);
        warm = true;
        if (!disposed) setReady(true);
      });

      cleanup = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        io.disconnect();
        window.removeEventListener("pointermove", onPointer);
        geometries.forEach((g) => g.dispose());
        materials.forEach((m) => m.dispose());
        envTex.dispose();
        pmrem.dispose();
        renderer.dispose();
      };
      if (disposed) cleanup();
    })().catch(() => {
      /* in caso di errore resta il PNG */
    });

    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  return (
    <div ref={wrapRef} className={`logo-3d${className ? ` ${className}` : ""}`} data-ready={ready || undefined}>
      <div className="logo-3d-fallback">{children}</div>
      <canvas ref={canvasRef} className="logo-3d-canvas" aria-hidden="true" />
    </div>
  );
}
