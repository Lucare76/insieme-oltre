/**
 * Pre-show in 2D per i dispositivi senza scheda grafica adatta, in modalità classica e mentre il 3D
 * si prepara. Stessa regia (preshow.ts), stessa camera e stesse 90 palline numerate, disegnate su un
 * canvas con immagini già pronte: poche decine di operazioni per fotogramma.
 */
import { ARENA, ballPose, beamOn, makePose, preshowAt } from './preshow';
import { clamp01, lerp, needsUnderline } from './timeline';

const COLORS = ['#1f7a4d', '#e8a21f', '#c8323b', '#f3ead6', '#2d8f5c', '#d99316', '#b02a35', '#efe2c6', '#227f52'];
const FOV = Math.tan((36 / 2) * (Math.PI / 180));

function ballSprite(size: number, color: string, label: number | null) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const r = size / 2 - 1, m = size / 2;
  g.beginPath(); g.arc(m, m, r, 0, 7); g.clip();
  g.fillStyle = color; g.fillRect(0, 0, size, size);
  if (label !== null) {
    g.beginPath(); g.arc(m, m, r * 0.62, 0, 7); g.fillStyle = '#fffdf6'; g.fill();
    g.lineWidth = r * 0.06; g.strokeStyle = '#d9a43a'; g.stroke();
    g.fillStyle = '#123b2a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `800 ${Math.round(r * (label > 9 ? 0.72 : 0.84))}px Arial, Helvetica, sans-serif`;
    g.fillText(String(label), m, m + r * 0.04);
    if (needsUnderline(label)) g.fillRect(m - r * 0.26, m + r * 0.37, r * 0.52, r * 0.07);
  }
  const shade = g.createRadialGradient(m * 0.7, m * 0.55, r * 0.1, m, m, r * 1.02);
  shade.addColorStop(0, '#ffffff66'); shade.addColorStop(0.35, '#ffffff00'); shade.addColorStop(0.72, '#00140c22'); shade.addColorStop(1, '#000c08b8');
  g.fillStyle = shade; g.fillRect(0, 0, size, size);
  return c;
}

export type Preshow2d = { render(t: number): void; resize(): void };

export function createPreshow2d(canvas: HTMLCanvasElement): Preshow2d {
  const g = canvas.getContext('2d', { alpha: false })!;
  const numbered = Array.from({ length: 90 }, (_, i) => ballSprite(96, COLORS[Math.floor(i / 10)], i + 1));
  const plain = COLORS.map(c => ballSprite(96, c, null));
  let w = 1, h = 1;
  const resize = () => {
    const k = Math.min(1, 1366 / Math.max(1, canvas.clientWidth));
    w = canvas.width = Math.max(1, Math.round(canvas.clientWidth * k));
    h = canvas.height = Math.max(1, Math.round(canvas.clientHeight * k));
  };
  resize();
  const pose = makePose();
  const items = Array.from({ length: 90 }, (_, i) => ({ i, sx: 0, sy: 0, r: 0, d: 0, front: 0, tilt: 0 }));

  const render = (t: number) => {
    const s = preshowAt(t);
    const aspect = w / h;
    const fit = (hw: number, hh: number) => Math.max(hh / FOV, hw / (FOV * aspect));
    const idle = Math.max(fit(4.2, 4.85), 13);
    const far = idle + 6 + fit(2.7, 3.7) * 1.25;
    const d = lerp(far, idle * s.zoom, s.nave);
    const ca = Math.cos(s.azimuth), sa = Math.sin(s.azimuth), ce = Math.cos(s.elevation), se = Math.sin(s.elevation);
    const ty = lerp(-0.35, -0.85, s.nave), f = h / 2 / FOV;
    const project = (x: number, y: number, z: number) => {
      const yy = y - ty;
      const cx = x * ca - z * sa, cz = x * sa + z * ca;
      const vy = yy * ce - cz * se, depth = d - (cz * ce + yy * se);
      const k = f / Math.max(0.5, depth);
      return { x: w / 2 + cx * k, y: h / 2 - vy * k, k, depth };
    };
    const L = s.light, awake = clamp01(s.u < 36 ? (s.u - 0.6) / 6 : (40 - s.u) / 4) * 0.84 + 0.16;
    const o = project(0, 0, 0), ground = project(0, ARENA.floor, 0);
    const warm = s.coral > 0.01 ? `rgba(255,106,85,${0.2 * s.coral * L})` : `rgba(255,196,92,${0.1 * L})`;

    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.fillStyle = '#010f0b'; g.fillRect(0, 0, w, h);
    const back = g.createRadialGradient(o.x, o.y, 0, o.x, o.y, Math.max(w, h) * 0.62);
    back.addColorStop(0, `rgba(31,110,72,${0.35 + 0.5 * L})`); back.addColorStop(0.55, `rgba(8,56,42,${0.4 + 0.3 * L})`); back.addColorStop(1, 'rgba(1,15,11,0)');
    g.fillStyle = back; g.fillRect(0, 0, w, h);
    const halo = g.createRadialGradient(o.x, o.y, 0, o.x, o.y, o.k * 7);
    halo.addColorStop(0, warm); halo.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = halo; g.fillRect(0, 0, w, h);

    g.globalCompositeOperation = 'lighter';
    // Archi
    for (const [z, r] of [[-12.5, 15], [-9.5, 13.2], [-6.5, 11.4], [-3.5, 9.6], [9, 8.6], [16, 8.6], [23, 8.6]]) {
      if (z > d - 2) continue;
      g.beginPath();
      for (let i = 0; i <= 26; i++) {
        const a = (i / 26) * Math.PI, p = project(Math.cos(a) * r, ARENA.floor + Math.sin(a) * r, z);
        if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y);
      }
      const k = 0.5 + 0.5 * Math.cos(z * 0.44 + s.u * 2.67);
      g.lineWidth = Math.max(1, o.k * 0.05); g.setLineDash([o.k * 0.07, o.k * 0.13]);
      g.strokeStyle = `rgba(255,200,104,${(0.14 + 0.5 * k * (0.4 + 0.6 * s.energy)) * L * awake})`; g.stroke();
    }
    g.setLineDash([]);
    // Riflettori
    for (let i = 0; i < 6; i++) {
      const on = beamOn(i, s.u) * L; if (on < 0.02) continue;
      const x0 = w * (0.08 + 0.168 * i), end = project((i < 3 ? 1 : -1) * (1.5 + 4.5 * Math.sin(s.u * 0.3142 + i * 1.1)), ARENA.floor, 1.5);
      const grad = g.createLinearGradient(x0, 0, end.x, end.y);
      const c = i % 2 ? '255,196,92' : '95,208,138';
      grad.addColorStop(0, `rgba(${c},${0.3 * on})`); grad.addColorStop(1, `rgba(${c},0)`);
      const spread = o.k * 1.7;
      g.fillStyle = grad; g.beginPath(); g.moveTo(x0 - 4, -4); g.lineTo(x0 + 4, -4); g.lineTo(end.x + spread, end.y); g.lineTo(end.x - spread, end.y); g.fill();
    }
    // Intarsi del pavimento
    for (const r of [4.6, 7.6]) {
      g.beginPath();
      for (let i = 0; i <= 40; i++) { const a = (i / 40) * 6.2832, p = project(Math.cos(a) * r, ARENA.floor, Math.sin(a) * r); if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); }
      g.lineWidth = Math.max(1, ground.k * 0.03); g.strokeStyle = `rgba(255,196,92,${0.32 * L})`; g.stroke();
    }
    g.globalCompositeOperation = 'source-over';

    // Anelli d'oro: metà dietro e metà davanti alle palline.
    const spin = (s.u / 40) * Math.PI * 2, wide = ARENA.radius + 0.2;
    const rings = [[1.5, 0], [0.35, spin * 3], [-0.5, -spin * 2]] as const;
    const ring = (front: boolean) => {
      for (const [tilt, turn] of rings) {
        const c1 = Math.cos(tilt), s1 = Math.sin(tilt), c2 = Math.cos(turn), s2 = Math.sin(turn);
        g.lineWidth = o.k * 0.1; g.lineCap = 'round'; g.strokeStyle = front ? '#f2bd55' : '#8a6424';
        g.beginPath();
        let pen = false;
        for (let i = 0; i <= 72; i++) {
          const a = (i / 72) * 6.2832, x = Math.cos(a) * wide, y0 = Math.sin(a) * wide;
          const y = y0 * c1, z0 = y0 * s1, p = project(x * c2 + z0 * s2, y, z0 * c2 - x * s2);
          if ((p.depth < d) === front) { if (pen) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); pen = true; } else pen = false;
        }
        g.globalAlpha = (0.35 + 0.6 * Math.min(1, L)) * (1 - s.heart); g.stroke(); g.globalAlpha = 1;
      }
    };
    // Nel cuore gli anelli diventano il suo podio, come nella scena 3D.
    if (s.heart > 0.01) for (const r of [2.6, 3.6, 4.7]) {
      const c = project(0, -3.8, 0), tilt = Math.abs(Math.sin(s.elevation + 2.9 / d));
      g.globalAlpha = s.heart; g.lineWidth = o.k * 0.08; g.strokeStyle = '#e0aa48';
      g.beginPath(); g.ellipse(c.x, c.y, r * c.k, r * c.k * Math.max(0.05, tilt), 0, 0, 7); g.stroke(); g.globalAlpha = 1;
    }
    ring(false);
    for (const it of items) {
      ballPose(it.i, t, s, 0, pose);
      const p = project(pose.x, pose.y, pose.z);
      it.sx = p.x; it.sy = p.y; it.r = ARENA.ball * pose.scale * p.k; it.d = p.depth;
      it.front = pose.face > 0.5 ? Math.cos(pose.yaw - s.azimuth) * Math.cos(pose.pitch) : Math.cos(pose.spinY) * 0.5 + 0.5;
      it.tilt = (1 - pose.face) * Math.sin(pose.spinX) * 0.8;
    }
    items.sort((a, b) => b.d - a.d);
    for (const it of items) {
      const img = it.front > 0.25 ? numbered[it.i] : plain[Math.floor(it.i / 10)];
      g.setTransform(Math.cos(it.tilt), Math.sin(it.tilt), -Math.sin(it.tilt), Math.cos(it.tilt), it.sx, it.sy);
      g.drawImage(img, -it.r, -it.r, it.r * 2, it.r * 2);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    // Le palline in fondo restano in ombra quando le luci sono basse.
    if (L < 1) { g.globalAlpha = 0.55 * (1 - L); g.fillStyle = '#01120d'; g.beginPath(); g.arc(o.x, o.y, o.k * (ARENA.radius + 1.6), 0, 7); g.fill(); g.globalAlpha = 1; }
    ring(true);
  };
  return { render, resize };
}
