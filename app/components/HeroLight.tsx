"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { introCovering } from "./CinematicIntro";

/**
 * Pulviscolo di luce calda nell'apertura della homepage (canvas 2D, niente WebGL).
 * All'arrivo i granelli salgono piano per qualche secondo, poi rallentano fino a fermarsi:
 * dopo l'ingresso si muovono solo con lo scorrimento e col mouse, a profondità diverse.
 * Con "riduci movimento" restano fermi; senza JavaScript non c'è e la pagina è identica.
 */

type Mote = { x: number; y: number; z: number; r: number; hue: 0 | 1 | 2; tw: number };

// Oro, corallo e crema del logo, schiariti perché sembrino luce.
const COLORS = ["251, 186, 82", "241, 120, 98", "255, 226, 160"] as const;
/** Secondi di salita all'arrivo, poi il pulviscolo si posa. */
const DRIFT = 6;

/** L'apertura vale solo per il primo caricamento: tornando in homepage dal sito, niente attese. */
let mountedOnce = false;

export function HeroLight() {
  const ref = useRef<HTMLCanvasElement>(null);
  const returning = useRef(mountedOnce); // letto al primo render: regge anche il doppio effetto di React in sviluppo

  useLayoutEffect(() => {
    if (returning.current) document.documentElement.classList.remove("intro-play", "intro-open", "intro-skip", "intro-gone");
    mountedOnce = true;
  }, []);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const small = window.matchMedia("(max-width: 760px)").matches;

    // Granelli disposti a caso ma sempre uguali (niente salti tra un caricamento e l'altro).
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const motes: Mote[] = Array.from({ length: small ? 40 : 90 }, () => ({
      x: rand(),
      y: rand(),
      z: 0.25 + rand() * 0.75, // profondità: vicino = più grande, più veloce
      r: 1.4 + rand() * 3.4,
      hue: (rand() < 0.62 ? 0 : rand() < 0.5 ? 1 : 2) as Mote["hue"],
      tw: rand() * Math.PI * 2,
    }));

    // Un solo sprite morbido per colore, disegnato una volta.
    const sprites = COLORS.map((rgb) => {
      const s = document.createElement("canvas");
      s.width = s.height = 64;
      const g = s.getContext("2d")!;
      const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, `rgba(${rgb}, 1)`);
      grad.addColorStop(0.25, `rgba(${rgb}, .55)`);
      grad.addColorStop(1, `rgba(${rgb}, 0)`);
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
      return s;
    });

    let dirty = true;
    let visible = true;
    let start = -1;
    let raf = 0;
    let w = 1, h = 1;
    const fit = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = canvas.clientWidth || 1;
      h = canvas.clientHeight || 1;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dirty = true;
    };

    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    // La lanterna: una piccola luce calda che segue il mouse (o si accende dove tocchi) e
    // fa brillare il pulviscolo vicino.
    const lantern = { x: 0, y: 0, tx: 0, ty: 0, on: 0, ton: 0, until: 0 };
    const place = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      lantern.tx = e.clientX - r.left;
      lantern.ty = e.clientY - r.top;
      if (lantern.on < 0.01) {
        lantern.x = lantern.tx;
        lantern.y = lantern.ty;
      }
      lantern.ton = inside ? 1 : 0;
    };
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
      place(e);
    };
    const onTouch = (e: PointerEvent) => {
      if (e.pointerType === "mouse") return;
      place(e);
      lantern.until = performance.now() + 1400; // sul telefono la luce resta un attimo e poi si spegne
    };
    const onScroll = () => { dirty = true; };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      const scroll = window.scrollY;
      // Salita dell'ingresso: veloce all'inizio, poi si ferma dolcemente.
      const k = Math.min(1, t / DRIFT);
      const rise = reduce ? 0 : (1 - (1 - k) * (1 - k) * (1 - k)) * 0.16;
      const fadeIn = reduce ? 1 : Math.min(1, t / 1.6);
      // I granelli si addensano verso il sole (a destra su desktop, in alto su telefono).
      const sunX = small ? 0.5 : 0.72;
      const sunY = small ? 0.62 : 0.42;
      const lit = lantern.on;
      if (lit > 0.01) {
        const R0 = small ? 150 : 230;
        const glow = ctx.createRadialGradient(lantern.x, lantern.y, 0, lantern.x, lantern.y, R0);
        glow.addColorStop(0, `rgba(255, 204, 128, ${0.55 * lit})`);
        glow.addColorStop(0.45, `rgba(255, 168, 86, ${0.2 * lit})`);
        glow.addColorStop(1, "rgba(255, 196, 110, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(lantern.x - R0, lantern.y - R0, R0 * 2, R0 * 2);
      }
      for (const m of motes) {
        const depth = m.z;
        let y = m.y - rise * (0.5 + depth) - (scroll / h) * 0.35 * depth;
        y = ((y % 1) + 1) % 1;
        const x = m.x + pointer.x * 0.012 * depth;
        const twinkle = reduce || t > DRIFT ? 1 : 0.75 + 0.25 * Math.sin(t * 2.2 + m.tw);
        const near = 1 - Math.min(1, Math.hypot(x - sunX, y - sunY) * 1.3);
        const byLantern = lit > 0.01 ? lit * Math.max(0, 1 - Math.hypot(x * w - lantern.x, y * h - pointer.y * 8 * depth - lantern.y) / (small ? 150 : 220)) : 0;
        const alpha = Math.min(1, ((0.32 + 0.75 * near) * (0.5 + 0.6 * depth) + byLantern) * twinkle * fadeIn);
        if (alpha < 0.02) continue;
        const size = m.r * (2 + depth * 5) * (1 + 0.6 * byLantern);
        ctx.globalAlpha = alpha;
        ctx.drawImage(sprites[m.hue], x * w - size, y * h - pointer.y * 8 * depth - size, size * 2, size * 2);
      }
      ctx.globalAlpha = 1;
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!visible || document.hidden) return;
      if (start < 0) {
        if (introCovering()) return; // il pulviscolo sale quando il velo dell'apertura si alza
        start = now;
      }
      const t = (now - start) / 1000;
      if (lantern.until && now > lantern.until) {
        lantern.ton = 0;
        lantern.until = 0;
      }
      const moving = Math.abs(pointer.tx - pointer.x) + Math.abs(pointer.ty - pointer.y) > 0.001
        || Math.abs(lantern.ton - lantern.on) > 0.005
        || (lantern.on > 0.01 && Math.abs(lantern.tx - lantern.x) + Math.abs(lantern.ty - lantern.y) > 0.5);
      pointer.x += (pointer.tx - pointer.x) * 0.06;
      pointer.y += (pointer.ty - pointer.y) * 0.06;
      lantern.x += (lantern.tx - lantern.x) * 0.18;
      lantern.y += (lantern.ty - lantern.y) * 0.18;
      lantern.on += (lantern.ton - lantern.on) * 0.08;
      // Si ridisegna solo quando qualcosa cambia: ingresso, scorrimento, mouse, dimensioni.
      if (!dirty && !moving && (reduce || t > DRIFT + 0.1)) return;
      dirty = false;
      draw(t);
    };

    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) dirty = true;
    });
    io.observe(canvas);
    if (!reduce) {
      window.addEventListener("pointermove", onPointer, { passive: true });
      window.addEventListener("pointerdown", onTouch, { passive: true });
      window.addEventListener("scroll", onScroll, { passive: true });
    }
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("pointerdown", onTouch);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  return <canvas ref={ref} className="hero-light" aria-hidden="true" />;
}
