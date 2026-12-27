/**
 * L'arena del pre-show: navata di archi luminosi, pavimento lucido con riflessi, lame di luce,
 * riflettori da terra e particelle. Esiste solo durante l'attesa (group.visible) e non aggiunge
 * luci alla scena: i materiali dello show restano quelli, già compilati.
 *
 * Le potenze hanno sempre base non negativa: ai bordi dei triangoli l'antialiasing estrapola i valori,
 * e un solo pixel non valido, passando dal bagliore, spegnerebbe l'intero quadro.
 *
 * Tutto si muove nello shader: per fotogramma cambiano solo pochi valori uniformi. uTime è il secondo
 * del ciclo (0–40), quindi ogni frequenza è un multiplo di 2π/40: a fine giro nulla salta.
 */
import * as THREE from 'three';
import { ARENA, beamOn, heartPoint, type PreshowState } from './preshow';
import { rng } from './timeline';

type Keep = <T extends { dispose(): void }>(x: T) => T;

/** Senza bagliori si disegna diretti sullo schermo: qui avvengono tono e colore (con i bagliori non hanno effetto). */
const OUTPUT = `    #include <tonemapping_fragment>
    #include <colorspace_fragment>
`;

const NOISE = /* glsl */ `
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }`;

const WORLD_VERTEX = /* glsl */ `
  varying vec2 vUv; varying vec3 vW;
  void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

// Archi: filo d'oro continuo e punti luce che si rincorrono dal pavimento alla chiave dell'arco.
const ARCH_FRAGMENT = /* glsl */ `
  uniform float uTime, uLevel, uEnergy, uPulse, uCoral; uniform vec3 uGold, uGreen, uCoralColor;
  varying vec2 vUv; varying vec3 vW;
  void main(){
    float side = abs(vUv.x - 0.5) * 2.0;
    float dots = 1.0 - smoothstep(0.10, 0.26, abs(fract(vUv.x * 132.0) - 0.5));
    float phase = side * 1.6 + uTime * 0.425 + vW.z * 0.07;
    float chase = pow(max(0.0, 0.5 + 0.5 * cos(phase * 6.2832)), 5.0);
    vec3 col = mix(mix(uGreen, uGold, 0.35 + 0.65 * chase), uCoralColor, uCoral * 0.75);
    float near = smoothstep(5.0, 11.0, distance(cameraPosition, vW));
    float a = uLevel * near * (0.07 + dots * (0.22 + chase * (0.9 + 1.5 * uEnergy)) + 0.3 * uPulse * dots);
    gl_FragColor = vec4(col * a, a);
${OUTPUT}  }`;

// Lame di luce in fondo all'arena: si alzano e si abbassano come un respiro.
const BLADE_VERTEX = /* glsl */ `
  attribute float aIndex; uniform float uTime, uEnergy, uPulse;
  varying vec2 vUv; varying float vI;
  void main(){
    vUv = uv; vI = aIndex;
    float h = 0.34 + 0.2 * sin(aIndex * 0.55 + uTime * 0.7854) + 0.16 * sin(aIndex * 1.3 - uTime * 1.0996);
    h = h * (0.55 + 0.75 * uEnergy) + 0.12 * uPulse;
    vec3 p = position; p.y = (p.y + 0.5) * max(0.06, h);
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
  }`;
const BLADE_FRAGMENT = /* glsl */ `
  uniform float uLevel, uCoral; uniform vec3 uGold, uGreen, uCoralColor; varying vec2 vUv; varying float vI;
  void main(){
    float x = 1.0 - abs(vUv.x - 0.5) * 2.0;
    float core = smoothstep(0.55, 1.0, x), soft = x * x;
    float up = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.4);
    vec3 col = mix(uGreen, uGold, smoothstep(0.15, 0.95, vUv.y + 0.25 * sin(vI * 0.8)));
    col = mix(col, uCoralColor, uCoral * 0.6);
    float a = uLevel * (soft * 0.22 + core * 0.75) * up;
    gl_FragColor = vec4(col * a, a);
${OUTPUT}  }`;

// Pavimento: lacca scura con intarsi d'oro; lascia intravedere i riflessi disegnati sotto.
const FLOOR_FRAGMENT = /* glsl */ `
  uniform float uTime, uLevel, uPulse, uGather, uCoral; uniform vec3 uGold, uGreen, uCoralColor; uniform vec4 uPools[6];
  varying vec2 vUv; varying vec3 vW;
  ${NOISE}
  float ringLine(float r, float at, float w){ return 1.0 - smoothstep(0.0, w, abs(r - at)); }
  void main(){
    float r = length(vW.xz);
    float d = distance(cameraPosition, vW);
    vec3 col = vec3(0.004, 0.026, 0.020);
    float px = 0.015 + d * 0.0016;
    float inlay = ringLine(r, 4.6, px) + 0.6 * ringLine(r, 4.95, px) + 0.8 * ringLine(r, 7.6, px * 1.3) + 0.5 * ringLine(r, 11.5, px * 1.6);
    float ang = atan(vW.x, vW.z);
    float spokes = smoothstep(0.985, 1.0, cos(ang * 24.0)) * smoothstep(7.6, 7.7, r) * (1.0 - smoothstep(11.5, 11.6, r));
    float run = pow(max(0.0, 0.5 + 0.5 * cos(ang * 2.0 - uTime * 0.9425)), 6.0);
    col += uGold * (inlay * (0.10 + 0.9 * run) + spokes * 0.09) * uLevel;
    // Onda di luce che parte dalla macchina a ogni misura.
    float wave = ringLine(r, 4.6 + (1.0 - uPulse) * 9.0, 0.9) * uPulse;
    col += mix(uGreen, uGold, 0.5) * wave * 0.22 * uLevel;
    // Guida centrale della navata.
    float lane = (1.0 - smoothstep(0.0, px, abs(abs(vW.x) - 2.1))) * smoothstep(7.6, 9.0, vW.z);
    col += uGold * lane * (0.12 + 0.75 * pow(max(0.0, 0.5 + 0.5 * cos(vW.z * 0.55 + uTime * 1.885)), 8.0)) * uLevel;
    vec3 warm = mix(uGreen, mix(uGold, uCoralColor, uCoral * 0.8), 0.55);
    col += warm * 0.16 * uLevel * exp(-r * r * 0.028);
    for (int i = 0; i < 6; i++) {
      vec2 q = vW.xz - uPools[i].xy;
      col += mix(uGreen, uGold, float(i - (i / 2) * 2)) * uPools[i].z * exp(-dot(q, q) * 0.32) * 0.34;
    }
    col *= 0.86 + 0.28 * noise(vW.xz * 1.7);
    float fade = 1.0 - smoothstep(16.0, 46.0, d);
    float graze = pow(clamp(1.0 - abs(normalize(cameraPosition - vW).y), 0.0, 1.0), 3.0);
    float cover = mix(0.9, 0.62, graze);
    gl_FragColor = vec4(col * fade, mix(1.0, cover, 1.0 - smoothstep(6.0, 13.0, r)) * fade);
${OUTPUT}  }`;

// Particelle: braci che salgono, anello attorno al logo, cintura attorno alla macchina, contorno del cuore.
const EMBER_VERTEX = /* glsl */ `
  attribute vec4 aSeed; attribute vec2 aHeart; attribute vec3 aColor;
  uniform float uTime, uScale, uLogo, uBelt, uHeart, uAz, uGather, uLevel, uSpin, uPulse; uniform vec3 uLogoPos; uniform float uLength;
  varying vec3 vColor; varying float vA;
  void main(){
    float rise = fract(aSeed.y + uTime * (1.0 + floor(aSeed.w * 3.0)) / 40.0);
    vec3 p = vec3((aSeed.x - 0.5) * 24.0, mix(-4.5, 7.5, rise), mix(-11.0, uLength, aSeed.z));
    p.x += sin(uTime * 0.4712 + aSeed.w * 40.0) * 0.7;
    float a = smoothstep(0.0, 0.12, rise) * (1.0 - smoothstep(0.7, 1.0, rise)) * 0.55;
    float pick = fract(aSeed.w * 17.31);
    float t1 = aSeed.x * 6.2832 + uSpin * (0.35 + 0.3 * aSeed.y);
    // Anello attorno al logo
    float rr = 2.75 + 0.55 * (aSeed.y - 0.3) * (aSeed.y + 0.2);
    vec3 ring = uLogoPos + vec3(cos(t1) * rr, sin(t1) * rr, (aSeed.z - 0.5) * 0.7);
    float kr = uLogo * step(pick, 0.42);
    p = mix(p, ring, kr); a = mix(a, 0.75 * (0.35 + 0.65 * pow(max(0.0, 0.5 + 0.5 * cos(t1 - uSpin * 1.7)), 3.0)), kr);
    // Cintura inclinata attorno alla macchina
    float br = 4.35 + 0.8 * aSeed.y * aSeed.y;
    vec3 belt = vec3(cos(t1) * br, sin(t1) * br * 0.26 + (aSeed.z - 0.5) * 0.35, sin(t1) * br);
    float kb = uBelt * step(pick, 0.72);
    p = mix(p, belt, kb); a = mix(a, 0.6, kb);
    // Contorno del cuore
    float hs = 1.2 + 0.05 * uPulse + (aSeed.z - 0.4) * (aSeed.y * 0.16);
    vec3 heart = vec3(aHeart.x * hs * cos(uAz), aHeart.y * hs, -aHeart.x * hs * sin(uAz) + (aSeed.x - 0.5) * 0.5);
    float kh = uHeart * step(pick, 0.9);
    p = mix(p, heart, kh); a = mix(a, 0.85, kh);
    float g = uGather * uGather * (3.0 - 2.0 * uGather);
    p *= 1.0 - 0.94 * g;
    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (0.7 + aSeed.w * aSeed.w * 2.3) * uScale / max(0.6, -mv.z);
    float tw = 0.6 + 0.4 * sin(uTime * (1.0996 + floor(aSeed.y * 5.0) * 0.4712) + aSeed.x * 60.0);
    vA = a * tw * (0.35 + 0.65 * uLevel) * smoothstep(0.8, 3.0, -mv.z);
    vColor = mix(aColor, vec3(1.0, 0.42, 0.34), kh * 0.45 * step(0.5, aSeed.x));
  }`;
const EMBER_FRAGMENT = /* glsl */ `
  varying vec3 vColor; varying float vA;
  void main(){
    float d = length(gl_PointCoord - 0.5);
    float a = 1.0 - smoothstep(0.0, 0.5, d); a = a * a * vA;
    if (a < 0.003) discard;
    gl_FragColor = vec4(vColor * a * (1.0 + 2.2 * (1.0 - smoothstep(0.0, 0.2, d))), a);
${OUTPUT}  }`;

export type ArenaColors = { gold: THREE.Color; goldLight: THREE.Color; green: THREE.Color; white: THREE.Color; red: THREE.Color };

export function createArena({ high, keep, colors, balls, ballMat, rings, ringMat, beamGeo, beamMat }: {
  high: boolean; keep: Keep; colors: ArenaColors; balls: THREE.InstancedMesh; ballMat: THREE.Material;
  rings: THREE.Mesh[]; ringMat: THREE.Material; beamGeo: THREE.BufferGeometry; beamMat: (c: THREE.Color) => THREE.ShaderMaterial;
}) {
  const group = new THREE.Group();
  const random = rng(77);
  const coral = new THREE.Color('#ff6a55');
  const palette = () => ({ uGold: { value: colors.gold }, uGreen: { value: colors.green }, uCoralColor: { value: coral } });
  const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;

  // Archi: davanti formano la navata che la camera attraversa, dietro incorniciano la macchina.
  const archMat = keep(new THREE.ShaderMaterial({
    uniforms: { ...palette(), uTime: { value: 0 }, uLevel: { value: 0 }, uEnergy: { value: 0 }, uPulse: { value: 0 }, uCoral: { value: 0 } },
    vertexShader: WORLD_VERTEX, fragmentShader: ARCH_FRAGMENT, ...additive,
  }));
  const archGeo = keep(new THREE.TorusGeometry(1, 0.0055, 6, high ? 120 : 64, Math.PI));
  const front = Array.from({ length: 7 }, () => new THREE.Mesh(archGeo, archMat));
  const back = [[-3.5, 9.6], [-6.5, 11.4], [-9.5, 13.2], [-12.5, 15]].map(([z, r]) => {
    const m = new THREE.Mesh(archGeo, archMat);
    m.position.set(0, ARENA.floor, z);
    m.scale.set(r, r * 0.98, r);
    return m;
  });
  group.add(...front, ...back);

  // Lame di luce
  const BLADES = high ? 76 : 44;
  const bladeGeo = keep(new THREE.PlaneGeometry(1, 1));
  bladeGeo.setAttribute('aIndex', new THREE.InstancedBufferAttribute(Float32Array.from({ length: BLADES }, (_, i) => i - BLADES / 2), 1));
  const bladeMat = keep(new THREE.ShaderMaterial({
    uniforms: { ...palette(), uTime: { value: 0 }, uLevel: { value: 0 }, uEnergy: { value: 0 }, uPulse: { value: 0 }, uCoral: { value: 0 } },
    vertexShader: BLADE_VERTEX, fragmentShader: BLADE_FRAGMENT, ...additive, side: THREE.DoubleSide,
  }));
  const blades = new THREE.InstancedMesh(bladeGeo, bladeMat, BLADES);
  blades.frustumCulled = false;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < BLADES; i++) {
    const a = ((i + 0.5) / BLADES - 0.5) * Math.PI * 1.25;
    m4.compose(new THREE.Vector3(Math.sin(a) * 17, ARENA.floor, -Math.cos(a) * 17 + 1), q.setFromAxisAngle(up, -a), new THREE.Vector3(0.85, 15, 1));
    blades.setMatrixAt(i, m4);
  }
  group.add(blades);

  // Riflessi: la macchina capovolta sotto il pavimento, con le stesse geometrie e le stesse matrici.
  const mirror = new THREE.Group();
  const mirrorBalls = new THREE.InstancedMesh(balls.geometry, ballMat, 90);
  mirrorBalls.instanceMatrix = balls.instanceMatrix;
  mirrorBalls.instanceColor = balls.instanceColor;
  mirrorBalls.frustumCulled = false;
  const mirrorRings = rings.map(r => new THREE.Mesh(r.geometry, ringMat));
  mirror.add(mirrorBalls, ...mirrorRings);
  mirror.matrixAutoUpdate = false;
  group.add(mirror);
  const flip = new THREE.Matrix4().makeScale(1, -1, 1).setPosition(0, ARENA.floor * 2, 0);

  const pools = Array.from({ length: 6 }, () => new THREE.Vector4());
  const floorMat = keep(new THREE.ShaderMaterial({
    uniforms: { ...palette(), uTime: { value: 0 }, uLevel: { value: 0 }, uPulse: { value: 0 }, uGather: { value: 0 }, uCoral: { value: 0 }, uPools: { value: pools } },
    vertexShader: WORLD_VERTEX, fragmentShader: FLOOR_FRAGMENT, transparent: true, depthWrite: true,
  }));
  const floor = new THREE.Mesh(keep(new THREE.CircleGeometry(70, 48)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = ARENA.floor;
  floor.renderOrder = -5; // prima dei fasci, che così si fermano a terra
  group.add(floor);

  // Riflettori da terra dietro la macchina
  const uplights = (high ? [-7.5, -4.6, 4.6, 7.5] : [-6, 6]).map((x, i) => {
    const m = new THREE.Mesh(beamGeo, beamMat(i % 2 ? colors.gold : colors.green));
    m.position.set(x, ARENA.floor, -5 - Math.abs(x) * 0.2);
    m.scale.set(0.55, 0.55, 0.7);
    group.add(m);
    return m;
  });

  // Particelle
  const EMBERS = high ? 2600 : 800;
  const emberGeo = keep(new THREE.BufferGeometry());
  {
    const seed = new Float32Array(EMBERS * 4), heart = new Float32Array(EMBERS * 2), color = new Float32Array(EMBERS * 3);
    const tones = [colors.gold, colors.goldLight, colors.gold, colors.green, colors.white];
    for (let i = 0; i < EMBERS; i++) {
      for (let k = 0; k < 4; k++) seed[i * 4 + k] = random();
      const [x, y] = heartPoint(random() * Math.PI * 2);
      heart[i * 2] = x * 0.225; heart[i * 2 + 1] = y * 0.225;
      tones[i % tones.length].toArray(color, i * 3);
    }
    emberGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(EMBERS * 3), 3));
    emberGeo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    emberGeo.setAttribute('aHeart', new THREE.BufferAttribute(heart, 2));
    emberGeo.setAttribute('aColor', new THREE.BufferAttribute(color, 3));
  }
  const emberMat = keep(new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uScale: { value: 40 }, uLogo: { value: 0 }, uBelt: { value: 0 }, uHeart: { value: 0 }, uAz: { value: 0 }, uGather: { value: 0 },
      uLevel: { value: 0 }, uSpin: { value: 0 }, uPulse: { value: 0 }, uLogoPos: { value: new THREE.Vector3() }, uLength: { value: 30 },
    },
    vertexShader: EMBER_VERTEX, fragmentShader: EMBER_FRAGMENT, ...additive,
  }));
  const embers = new THREE.Points(emberGeo, emberMat);
  embers.frustumCulled = false;
  embers.renderOrder = 4;
  group.add(embers);

  const target = new THREE.Vector3();
  return {
    group,
    /** Distribuisce gli archi tra la macchina e il punto più lontano della camera. */
    layout(far: number, pointScale: number) {
      front.forEach((m, i) => {
        m.position.set(0, ARENA.floor, 7.5 + ((far - 8.5) * i) / (front.length - 1));
        m.scale.set(8.4, 9.2, 8.4);
      });
      emberMat.uniforms.uScale.value = pointScale;
      emberMat.uniforms.uLength.value = far;
    },
    /** Dove cade a terra il fascio i, e con che forza. */
    pool(i: number, x: number, z: number, strength: number) { pools[i].set(x, z, strength, 0); },
    update(s: PreshowState, t: number, gather: number, logoPos: THREE.Vector3, machineMatrix: THREE.Matrix4, sources: THREE.Mesh[]) {
      const level = s.light * (1 + 0.35 * gather);
      const awake = 0.42 + 0.58 * Math.min(1, Math.max(0, s.u < 36 ? (s.u - 0.6) / 6 : (40 - s.u) / 4));
      const pulse = s.pulse * (1 - gather);
      for (const mat of [archMat, bladeMat]) {
        const f = mat.uniforms;
        f.uTime.value = s.u; f.uLevel.value = level * awake; f.uEnergy.value = Math.min(1.2, s.energy + gather * 0.6); f.uPulse.value = pulse; f.uCoral.value = s.coral * (1 - gather);
      }
      const f = floorMat.uniforms;
      f.uTime.value = s.u; f.uLevel.value = level; f.uPulse.value = pulse; f.uGather.value = gather; f.uCoral.value = s.coral;
      const e = emberMat.uniforms;
      e.uTime.value = s.u; e.uLevel.value = s.light; e.uLogo.value = s.logo * (1 - s.logoAway); e.uBelt.value = Math.max(s.globe, s.energy > 0.75 ? (s.energy - 0.75) * 4 : 0);
      e.uHeart.value = s.heart; e.uAz.value = s.azimuth * 0.85; e.uGather.value = gather; e.uSpin.value = (s.u / 40) * 6.283185 * 4; e.uPulse.value = pulse;
      (e.uLogoPos.value as THREE.Vector3).copy(logoPos);
      mirror.matrix.multiplyMatrices(flip, machineMatrix);
      mirror.matrixWorldNeedsUpdate = true;
      mirrorRings.forEach((r, i) => { r.position.copy(sources[i].position); r.quaternion.copy(sources[i].quaternion); r.scale.copy(sources[i].scale); });
      uplights.forEach((b, i) => {
        const k = (i / (uplights.length - 1)) * 2 - 1;
        target.set(k * 5 + Math.sin(s.u * 0.3142 + i * 1.9) * 3.2, 9, -2).multiplyScalar(1 - gather);
        b.lookAt(target);
        const mat = b.material as THREE.ShaderMaterial;
        mat.uniforms.uIntensity.value = (0.2 + 0.16 * s.energy + 0.12 * pulse + 0.5 * gather) * beamOn(6 + i, s.u) + 0.4 * gather;
        mat.uniforms.uTime.value = t;
      });
    },
  };
}
