"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { hasHardwareWebGL, isSoftwareWebGL, prefersSavingData, whenEngagedOrIdle, yieldToMain } from "../../lib/webgl";
import { introCovering } from "./CinematicIntro";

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
      // Il 3D arriva dopo il caricamento: prima si vede il PNG (che è l'immagine principale della pagina).
      if (prefersSavingData()) return;
      // Durante l'apertura cinematografica si prepara subito (il velo copre il lavoro), così il logo
      // si costruisce proprio mentre la scena si illumina; altrimenti al primo movimento del visitatore.
      if (!introCovering()) await whenEngagedOrIdle();
      if (disposed || !hasHardwareWebGL()) return; // senza scheda grafica niente 3D (e niente download)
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
      if (isSoftwareWebGL(renderer.getContext())) {
        renderer.dispose(); // senza scheda grafica il 3D bloccherebbe la pagina: resta il PNG
        return;
      }
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.NoToneMapping; // colori del logo fedeli, senza schiarirli
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.VSMShadowMap; // ombra morbida

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      scene.environmentIntensity = 0.35;

      const key = new THREE.DirectionalLight(0xfff4e6, 1.5);
      key.position.set(-0.6, 1, 1.4);
      key.castShadow = true;
      const rim = new THREE.DirectionalLight(0xffe2b8, 0.9);
      rim.position.set(1.2, 0.4, -0.8);
      scene.add(key, rim, new THREE.AmbientLight(0xffffff, 0.45));
      // All'ingresso una luce dorata attraversa il logo da sinistra a destra (riflesso sulle smussature),
      // mentre la luce principale si accende come un'alba. Poi resta solo l'illuminazione normale.
      const glint = new THREE.DirectionalLight(0xffd58a, 0);
      scene.add(glint);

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
      type Mat = InstanceType<typeof THREE.MeshPhysicalMaterial>;
      const matCache = new Map<string, [Mat, Mat]>();
      const meshes: InstanceType<typeof THREE.Mesh>[] = [];

      // Costruzione a piccoli blocchi, per non bloccare la pagina.
      for (const [i, path] of data.paths.entries()) {
        if (i % 4 === 3) {
          await yieldToMain();
          if (disposed) return;
        }
        const node = path.userData?.node as Element | undefined;
        const role = (node?.getAttribute("data-role") as Role) || "word";
        const color = path.color.getHexString();
        let mat = matCache.get(color);
        if (!mat) {
          const make = (c: InstanceType<typeof THREE.Color>) =>
            new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.38, metalness: 0, clearcoat: 0.45, clearcoatRoughness: 0.28 });
          // Fronte nel colore del logo, fianchi un po' più scuri: le lettere restano leggibili anche inclinate.
          mat = [make(path.color), make(path.color.clone().multiplyScalar(0.62))];
          matCache.set(color, mat);
          materials.push(...mat);
        }
        const cfg = EXTRUDE[role];
        const shapes = SVGLoader.createShapes(path);
        const geo = new THREE.ExtrudeGeometry(shapes, {
          depth: cfg.depth,
          bevelEnabled: true,
          bevelThickness: cfg.bevel,
          bevelSize: cfg.bevel * 0.7,
          bevelSegments: 3,
          curveSegments: role === "word" ? 8 : 12,
        });
        geo.computeBoundingBox();
        const bb = geo.boundingBox!;
        const cx = (bb.min.x + bb.max.x) / 2;
        const cy = (bb.min.y + bb.max.y) / 2;
        // Pivot al centro di ogni forma, così ognuna può muoversi da sola.
        geo.translate(-cx, -cy, -cfg.depth / 2);
        geometries.push(geo);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true;
        meshes.push(mesh);
        const holder = new THREE.Group();
        holder.add(mesh);
        holder.position.set(cx, cy, cfg.z); // y SVG: il gruppo è capovolto
        logo.add(holder);
        const small = role === "child" && cy < 340; // il cuoricino sopra il bimbo
        pieces.push({ obj: holder, role, order: i, cx, cy, small });
      }

      // Centra e capovolgi.
      const box = new THREE.Box3().setFromObject(logo);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      logo.scale.set(1, -1, 1);
      logo.position.set(-center.x, center.y, 0);

      // Parete invisibile dietro al logo che riceve solo l'ombra: resta ferma mentre il logo si inclina.
      const shadowGeo = new THREE.PlaneGeometry(size.x * 3, size.y * 3);
      const shadowMat = new THREE.ShadowMaterial({ color: 0x3a2a1c, opacity: 0.2 });
      const wall = new THREE.Mesh(shadowGeo, shadowMat);
      wall.position.z = -48;
      wall.receiveShadow = true;
      scene.add(wall);
      geometries.push(shadowGeo);
      materials.push(shadowMat);
      key.position.set(-0.35, 0.55, 1).multiplyScalar(size.x * 1.4);
      key.target.position.set(0, 0, 0);
      scene.add(key.target);
      // La lanterna: una luce calda che segue il mouse e accende i riflessi del logo dove passa.
      const lamp = new THREE.PointLight(0xffc27a, 0, 0, 0);
      scene.add(lamp);
      const lampAt = { x: 0, y: 0, tx: 0, ty: 0, on: 0, ton: 0 };
      const sc = key.shadow.camera;
      sc.left = -size.x * 0.75; sc.right = size.x * 0.75;
      sc.top = size.y * 0.8; sc.bottom = -size.y * 0.8;
      sc.near = 1; sc.far = size.x * 4;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.radius = 14;
      key.shadow.blurSamples = 16;
      key.shadow.bias = -0.0004;

      // Ordine delle lettere da sinistra a destra, per l'ingresso a onda.
      const words = pieces.filter((p) => p.role === "word").sort((a, b) => a.cx - b.cx);
      words.forEach((p, i) => (p.order = i / Math.max(1, words.length - 1)));

      // --- Dimensioni ---------------------------------------------------------------------
      let dirty = true; // va ridisegnato (dimensioni cambiate)
      const fit = () => {
        dirty = true;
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
        if (e.pointerType !== "mouse") return; // sul telefono comanda il giroscopio
        pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
        pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
        const r = wrap.getBoundingClientRect();
        lampAt.tx = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
        lampAt.ty = ((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1;
        lampAt.ton = Math.abs(lampAt.tx) < 1.8 && Math.abs(lampAt.ty) < 1.8 ? 1 : 0; // vicino al logo
      };
      if (!reduce) window.addEventListener("pointermove", onPointer, { passive: true });

      // Telefono: il logo segue l'inclinazione del dispositivo.
      let tiltBase: number | null = null;
      const onTilt = (e: DeviceOrientationEvent) => {
        if (e.beta == null || e.gamma == null) return;
        if (tiltBase == null) tiltBase = e.beta;
        pointer.tx = Math.max(-1, Math.min(1, e.gamma / 25));
        pointer.ty = Math.max(-1, Math.min(1, (e.beta - tiltBase) / 25));
      };
      let tiltOn = false;
      const enableTilt = () => {
        if (tiltOn || reduce) return;
        tiltOn = true;
        window.addEventListener("deviceorientation", onTilt);
      };
      type DOE = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };
      const needsPermission = typeof (window.DeviceOrientationEvent as DOE | undefined)?.requestPermission === "function";
      if (!needsPermission && matchMedia("(pointer: coarse)").matches) enableTilt();

      // Tocco / clic sul logo: il cuore batte e il bimbo salta di gioia.
      const raycaster = new THREE.Raycaster();
      const ndc = new THREE.Vector2();
      const hit = (e: PointerEvent) => {
        const r = canvas.getBoundingClientRect();
        ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        raycaster.setFromCamera(ndc, camera);
        return raycaster.intersectObjects(meshes, false).length > 0;
      };
      let joyAt = -10;
      let clock = 0;
      const onDown = (e: PointerEvent) => {
        if (!hit(e)) return;
        joyAt = clock;
        if (needsPermission && !tiltOn) {
          (window.DeviceOrientationEvent as DOE).requestPermission!()
            .then((res) => res === "granted" && enableTilt())
            .catch(() => {});
        }
      };
      const onHover = (e: PointerEvent) => {
        if (e.pointerType === "mouse") canvas.style.cursor = hit(e) ? "pointer" : "";
      };
      canvas.addEventListener("pointerdown", onDown);
      canvas.addEventListener("pointermove", onHover, { passive: true });
      /** Battito: due colpi ravvicinati, poi si ferma. */
      const beat = (d: number) => (d < 0 || d > 0.9 ? 0 : Math.max(0, Math.sin(d * 14) * Math.exp(-d * 4.5)));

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
        const d = clock - joyAt;
        if (d >= 0 && d < 1.2) {
          if (p.role === "figure") s *= 1 + beat(d) * 0.08;
          else if (p.role === "child" && p.small) s *= 1 + beat(d) * 0.5;
          else if (p.role === "child") {
            const jump = Math.sin(Math.min(1, d / 0.7) * Math.PI); // salto
            dy -= jump * 48;
            s *= 1 + jump * 0.06;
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
      // Si disegna solo quando qualcosa cambia: ingresso, mouse/telefono che si muove,
      // tocco o ridimensionamento. A logo fermo non si consuma niente.
      const INTRO_END = 3.6;
      let lastT = -2;
      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        if (!visible || document.hidden) return;
        if (start < 0 && warm && !introCovering()) start = now;
        const t = start < 0 ? -1 : (now - start) / 1000 - 0.6;
        clock = t;
        const moving = Math.abs(pointer.tx - pointer.x) + Math.abs(pointer.ty - pointer.y) > 0.0005
          || Math.abs(lampAt.ton - lampAt.on) > 0.003;
        const busy = t < INTRO_END || moving || clock - joyAt < 1.3 || dirty || lastT < 0;
        if (!busy) return;
        dirty = false;
        lastT = t;
        pointer.x += (pointer.tx - pointer.x) * 0.08;
        pointer.y += (pointer.ty - pointer.y) * 0.08;
        lampAt.x += (lampAt.tx - lampAt.x) * 0.15;
        lampAt.y += (lampAt.ty - lampAt.y) * 0.15;
        lampAt.on += (lampAt.ton - lampAt.on) * 0.08;
        lamp.intensity = 1.1 * lampAt.on;
        lamp.position.set(lampAt.x * size.x * 0.6, -lampAt.y * size.y * 0.6, size.x * 0.45);
        for (const p of pieces) pose(p, t);
        if (!reduce) {
          const dawn = clamp01((t + 0.4) / 1.6);
          key.intensity = 1.5 * (0.4 + 0.6 * dawn * dawn * (3 - 2 * dawn));
          const g = clamp01((t - 1.2) / 2.2);
          glint.intensity = g > 0 && g < 1 ? 1.7 * Math.sin(g * Math.PI) : 0;
          glint.position.set(-1.3 + 2.6 * g, 0.55, 0.9);
          // Bagliore morbido sopra il logo, che segue il riflesso (vedi .logo-3d::after in home-cinema.css).
          const bloom = g > 0 && g < 1 ? Math.sin(g * Math.PI) : 0;
          if (bloom > 0 || wrap.style.getPropertyValue("--glint")) {
            wrap.style.setProperty("--glint", bloom > 0.001 ? bloom.toFixed(3) : "");
            wrap.style.setProperty("--glint-x", `${(8 + 84 * g).toFixed(1)}%`);
          }
        }
        if (reduce) {
          root.rotation.set(0.06, -0.22, 0);
        } else {
          // Leggera angolazione di riposo (si vede che è 3D) più l'inclinazione verso il mouse.
          const rest = clamp01((t - 2.4) / 1.2);
          const amp = canvas.clientWidth < 480 ? 0.55 : 1; // sul telefono il logo si inclina meno
          root.rotation.y = amp * (rest * -0.14 + pointer.x * 0.28);
          root.rotation.x = 0.05 + amp * (rest * 0.03 + pointer.y * 0.14);
        }
        renderer.render(scene, camera);
      };
      // Primo fotogramma subito, poi il canvas può comparire.
      // Shader compilati in parallelo (senza bloccare la pagina), poi il primo fotogramma.
      try {
        await renderer.compileAsync(scene, camera);
      } catch {
        /* se non è supportato, si compilano al primo fotogramma */
      }
      raf = requestAnimationFrame((now) => {
        frame(now);
        warm = true;
        if (!disposed) setReady(true);
      });

      cleanup = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        io.disconnect();
        window.removeEventListener("pointermove", onPointer);
        window.removeEventListener("deviceorientation", onTilt);
        canvas.removeEventListener("pointerdown", onDown);
        canvas.removeEventListener("pointermove", onHover);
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
