import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  SHOW, atlasCell, cameraTrauma, countdownAt, flashAt, lightLevel, needsUnderline, numberAtCell, numberDigits, phaseAt, showDuration, showRange, vortexAngle, vortexSpeed,
} from '../lib/cinematicShow/timeline.ts';

test('le sei fasi seguono la regia (0-4-7-14-18-22-28 s)', () => {
  assert.equal(phaseAt(0), 'intro');
  assert.equal(phaseAt(3.99), 'intro');
  assert.equal(phaseAt(4), 'countdown');
  assert.equal(phaseAt(7), 'vortex');
  assert.equal(phaseAt(14), 'suspense');
  assert.equal(phaseAt(18), 'reveal');
  assert.equal(phaseAt(22), 'finale');
  assert.equal(phaseAt(28), 'done');
  assert.equal(showDuration('full'), 28);
  const compact = showRange('compact');
  assert.ok(compact.from > SHOW.countdown + 3 && compact.from < SHOW.suspense, 'la versione breve parte nel vortice');
  assert.ok(compact.to > SHOW.message, 'la versione breve mostra la frase finale');
});

test('countdown 3, 2, 1 un secondo ciascuno', () => {
  assert.equal(countdownAt(3.9), null);
  assert.deepEqual(countdownAt(4.25), { digit: 3, local: 0.25 });
  assert.equal(countdownAt(5.5).digit, 2);
  assert.equal(countdownAt(6.99).digit, 1);
  assert.equal(countdownAt(7), null);
});

test('il vortice accelera, poi alla suspense rallenta di colpo e quasi si ferma', () => {
  assert.equal(vortexSpeed(5), 0);
  assert.ok(vortexSpeed(8) < vortexSpeed(11));
  assert.ok(vortexSpeed(11) < vortexSpeed(13.9));
  assert.ok(vortexSpeed(14.6) < vortexSpeed(13.9) / 3, 'crollo improvviso');
  assert.ok(vortexSpeed(17) < 0.25, 'palline quasi ferme');
  // L'angolo è l'integrale della velocità: cresce sempre e non salta.
  let prev = 0;
  for (let t = 6; t <= 18; t += 0.05) {
    const a = vortexAngle(t);
    assert.ok(a >= prev - 1e-9);
    assert.ok(a - prev < 0.5, `salto a t=${t.toFixed(2)}`);
    prev = a;
  }
});

test('luci basse nella suspense, piene alla rivelazione', () => {
  assert.ok(lightLevel(0) < 0.05, 'lo schermo parte scuro');
  assert.ok(lightLevel(10) > 0.95);
  assert.ok(lightLevel(16) < 0.35);
  assert.ok(lightLevel(18.4) > 1);
});

test('lampi entro il limite di sicurezza: al massimo uno forte, mai più di 3 al secondo', () => {
  let peaks = 0;
  let strong = 0;
  let prev = 0;
  let rising = false;
  for (let t = 0; t <= 28; t += 1 / 120) {
    const f = flashAt(t);
    if (f > prev + 1e-6) rising = true;
    else if (rising && f < prev) { peaks++; if (prev > 0.5) strong++; rising = false; }
    prev = f;
  }
  assert.ok(peaks <= 4, `${peaks} lampi`);
  assert.equal(strong, 1);
  assert.ok(cameraTrauma(18) > cameraTrauma(6) && cameraTrauma(6) > cameraTrauma(4), 'scosse crescenti fino alla rivelazione');
  assert.ok(cameraTrauma(27) < 0.01, 'la scossa torna a zero');
});

test('il numero mostrato è sempre quello ricevuto, con lo zero come sul tabellone', () => {
  assert.equal(numberDigits(7), '07');
  assert.equal(numberDigits(42), '42');
  assert.equal(numberDigits(90), '90');
  for (const bad of [0, 91, 1.5, -3, NaN]) assert.throws(() => numberDigits(bad), RangeError);
  assert.ok(needsUnderline(6) && needsUnderline(9) && needsUnderline(68) && needsUnderline(89));
  assert.ok(!needsUnderline(8) && !needsUnderline(11) && !needsUnderline(69) && !needsUnderline(42) && !needsUnderline(86));
});

test('lo show non sceglie mai il numero: lo riceve dalla coda alimentata dal sistema', async () => {
  const stage = await readFile(new URL('../app/numeri-solidali/CinematicShow.tsx', import.meta.url), 'utf8');
  const scene = await readFile(new URL('../lib/cinematicShow/scene.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(scene, /Math\.random/, 'la scena usa solo casualità decorativa con seme');
  assert.match(stage, /engine\?\.setNumber\(item\.number\)/);
  assert.equal((stage.match(/setNumber\(/g) ?? []).length, 1, 'un solo punto imposta il numero');
  for (const page of ['schermo', 'schermo-cesta']) {
    const src = await readFile(new URL(`../app/numeri-solidali/${page}/page.tsx`, import.meta.url), 'utf8');
    // In coda entrano solo gli annunci ricevuti e i numeri appena assegnati nel tabellone.
    const calls = src.match(/enqueue\([^)]*\)/g) ?? [];
    assert.deepEqual(calls, ['enqueue([number])', 'enqueue(added)']);
    assert.match(src, /subscribeToNumberChoices\('(panettone|cesta)', number =>/);
  }
});

test('per tutti i 90 numeri cifre e pallina protagonista riportano esattamente il numero ricevuto', () => {
  const seen = new Set();
  for (let n = 1; n <= 90; n++) {
    assert.equal(Number(numberDigits(n)), n, `cifre del ${n}`);
    const { u, v } = atlasCell(n);
    assert.ok(u >= 0 && u < 1 && v >= 0 && v < 1, `casella del ${n} dentro l'immagine`);
    assert.equal(numberAtCell(u, v), n, `la pallina del ${n} mostra il ${n}`);
    seen.add(`${u}|${v}`);
  }
  assert.equal(seen.size, 90, 'ogni numero ha la sua casella');
});

test('il numero disegnato viene ricontrollato e, se non coincide, si passa all’animazione classica', async () => {
  const stage = await readFile(new URL('../app/numeri-solidali/CinematicShow.tsx', import.meta.url), 'utf8');
  const scene = await readFile(new URL('../lib/cinematicShow/scene.ts', import.meta.url), 'utf8');
  assert.match(stage, /drawn\.digits !== numberDigits\(item\.number\) \|\| drawn\.ball !== item\.number/);
  assert.match(stage, /setClassicKey\(item\.key\)/);
  // La scena usa una sola mappa numero → casella, sia per le palline sia per la protagonista.
  assert.equal((scene.match(/atlasCell\(/g) ?? []).length, 2);
  // L'animazione classica riceve il numero della coda, come prima.
  assert.match(stage, /<ShowFallback key=\{current\.key\} number=\{current\.number\}/);
});
