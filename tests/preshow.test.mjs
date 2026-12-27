import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ARENA, CAPTIONS, PACES, PRESHOW, ballPose, beamOn, captionAt, createGovernor, idleTheta, makePose, preshowAt } from '../lib/cinematicShow/preshow.ts';

const L = PRESHOW.loop;
const pose = (i, t, g = 0) => ({ ...ballPose(i, t, preshowAt(t), g, makePose()) });

test('il ciclo non ha giunzione: valori e velocità coincidono a fine e inizio giro', () => {
  const e = 1e-3;
  const a0 = preshowAt(L - 2 * e), a = preshowAt(L - e), b = preshowAt(L + e), b1 = preshowAt(L + 2 * e);
  for (const k of ['light', 'nave', 'zoom', 'azimuth', 'elevation', 'roll', 'omega', 'energy', 'coral', 'globe', 'heart', 'logo']) {
    assert.ok(Math.abs(b[k] - a[k]) < 0.01, `${k} salta di ${b[k] - a[k]}`);
    assert.ok(Math.abs((b1[k] - b[k]) - (a[k] - a0[k])) / e < 0.02, `${k}: cambio brusco di velocità`);
  }
  assert.equal(b.logo, 0, 'il logo riparte da invisibile: il suo ritorno al centro non si vede');
  for (let i = 0; i < 12; i++) assert.ok(Math.abs(beamOn(i, L - e) - beamOn(i, e)) < 0.01);
});

test('camera e palline senza scatti in due cicli interi', () => {
  const dt = 1 / 60;
  let prev = preshowAt(0);
  const before = Array.from({ length: 90 }, (_, i) => pose(i, 0));
  for (let t = dt; t < 2 * L + 1; t += dt) {
    const s = preshowAt(t);
    assert.ok(Math.abs(s.azimuth - prev.azimuth) < 0.006 && Math.abs(s.zoom - prev.zoom) < 0.006 && Math.abs(s.nave - prev.nave) < 0.01, `camera a ${t.toFixed(2)}`);
    assert.ok(s.theta > prev.theta, 'il vortice non torna mai indietro');
    for (let i = 0; i < 90; i++) {
      const p = pose(i, t), q = before[i];
      const d = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
      assert.ok(d < 0.4, `pallina ${i + 1} salta di ${d.toFixed(2)} a ${t.toFixed(2)}`);
      before[i] = p;
    }
    prev = s;
  }
});

test('mai uno schermo nero: la luce non scende sotto un terzo', () => {
  for (let u = 0; u < L; u += 0.05) assert.ok(preshowAt(u).light > 0.33, `buio a ${u}`);
});

test('una scritta alla volta, leggibile almeno 5 secondi', () => {
  const spans = Object.values(CAPTIONS);
  spans.forEach(([a, b], i) => {
    assert.ok(b - a >= 5);
    if (i) assert.ok(a - spans[i - 1][1] >= 1, 'pausa tra due scritte');
  });
  assert.equal(captionAt(0), null);
  assert.equal(captionAt(39), null);
  assert.equal(captionAt(6), 'title');
});

test('novanta palline tutte uguali: nessuna viene scelta, in nessun momento', async () => {
  for (const t of [18, 27]) {
    const scales = Array.from({ length: 90 }, (_, i) => pose(i, t).scale);
    assert.ok(Math.max(...scales) - Math.min(...scales) < 0.02, `una pallina risalta a ${t}`);
    assert.ok(Array.from({ length: 90 }, (_, i) => pose(i, t).face).every(f => f > 0.98), 'numeri tutti rivolti al pubblico');
  }
  for (const file of ['preshow', 'arena', 'preshow2d']) {
    const src = await readFile(new URL(`../lib/cinematicShow/${file}.ts`, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /Math\.random|setNumber/, file);
  }
});

test('nelle figure le palline non si compenetrano', () => {
  for (const t of [18, 27]) {
    const p = Array.from({ length: 90 }, (_, i) => pose(i, t));
    let min = 9;
    for (let i = 0; i < 90; i++) for (let j = 0; j < i; j++) min = Math.min(min, Math.hypot(p[i].x - p[j].x, p[i].y - p[j].y, p[i].z - p[j].z) / (p[i].scale * ARENA.ball * 2));
    assert.ok(min > 0.8, `distanza minima ${min.toFixed(2)} diametri a ${t}`);
  }
});

test('all’arrivo di un numero le palline convergono, da qualunque punto del ciclo', () => {
  for (let t = 0; t < L; t += 2.5) for (let i = 0; i < 90; i++) {
    const p = pose(i, t, 1);
    assert.ok(Math.hypot(p.x, p.y, p.z) < 1.1);
  }
  assert.ok(idleTheta(3 * L + 1) > idleTheta(2 * L + 1));
});

test('il regolatore scende solo con ritardi continui e ignora i singoli intoppi', () => {
  const g = createGovernor(PACES.high);
  for (let i = 0; i < 1000; i++) g.push(i % 97 ? 16.7 : 120);
  assert.equal(g.level, 0);
  for (let i = 0; i < 180; i++) g.push(40);
  assert.equal(g.level, 1);
  for (let i = 0; i < 5000; i++) g.push(90);
  assert.equal(g.level, PACES.high.length - 1);
});
