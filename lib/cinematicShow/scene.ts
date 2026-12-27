/**
 * Scena 3D dello show dei Numeri Solidali (three.js, caricata solo sugli schermi pubblici).
 *
 * La scena è una funzione pura del tempo: render(t) disegna il fotogramma al secondo t della
 * timeline (timeline.ts), senza stato che dipende dai fotogrammi precedenti. Per questo si può
 * mettere in pausa, riprendere dopo un aggiornamento o saltare all'inizio della versione breve.
 *
 * Il numero rivelato è quello passato a setNumber(): la scena non sceglie e non estrae nulla.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { DIGIT_FONT, DIGIT_GLYPHS } from './digitGlyphs';
import {
  SHOW, cameraTrauma, countdownAt, easeInOutCubic, easeOutBack, easeOutCubic, easeOutExpo, lerp,
  atlasCell, lightLevel, needsUnderline, numberAtCell, numberDigits, progress, rng, smooth, spring, vortexAngle, vortexSpeed, window4,
} from './timeline';
import { ARENA, ballPose, beamOn, makePose, preshowAt, swirl } from './preshow';
import { createArena } from './arena';

export type Quality = 'high' | 'lite';

export type ShowEngine = {
  readonly quality: Quality;
  setNumber(n: number): void;
  /**
   * Rilegge dalla scena ciò che verrà disegnato: le cifre costruite in 3D e il numero stampato
   * sulla pallina protagonista. Serve a controllare che coincidano con il numero ricevuto.
   */
  shown(): { digits: string; ball: number } | null;
  /**
   * Pre-show (regia in preshow.ts): nessun numero scelto, nessuna pallina isolata.
   * `gather` (0–1) è la risposta all'arrivo di un numero: luci, palline e camera stringono al centro.
   */
  renderIdle(t: number, gather?: number): void;
  /** Risoluzione interna (1 = piena) e bagliori: i gradini del regolatore di fluidità del pre-show. */
  setPace(scale: number, bloom: boolean): void;
  render(t: number): void;
  resize(): void;
  /** Rinuncia a bloom e risoluzione piena se il dispositivo non regge i 30 fotogrammi al secondo. */
  downgrade(): boolean;
  dispose(): void;
};

// Colori dell'associazione su fondo scuro.
const C = {
  gold: new THREE.Color('#ffc45c'),
  goldDeep: new THREE.Color('#d08a1c'),
  goldLight: new THREE.Color('#ffe7a6'),
  green: new THREE.Color('#5fd08a'),
  greenDeep: new THREE.Color('#2f7d4f'),
  white: new THREE.Color('#fff8e8'),
  red: new THREE.Color('#f1474e'),
};
const BALL_COLORS = ['#1f7a4d', '#e8a21f', '#c8323b', '#f3ead6', '#2d8f5c', '#d99316', '#b02a35', '#efe2c6', '#227f52'];

const R = 3.1; // raggio della sfera
const BALL_R = 0.27;
const NUMBER_HEIGHT = 3.3;
const GLYPH_SCALE = NUMBER_HEIGHT / DIGIT_FONT.top;

type Orbit = { rho: number; tilt: THREE.Quaternion; phase: number; w: number; bob: number; bobPhase: number; rest: THREE.Vector3; delay: number; spin: THREE.Vector3 };

function fitDistance(camera: THREE.PerspectiveCamera, halfW: number, halfH: number) {
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  return Math.max(halfH / tan, halfW / (tan * camera.aspect));
}

/** Luce che attraversa le superfici (logo, numero): banda diagonale emissiva in spazio mondo. */
function makeSweep() {
  const uniforms = { uSweepPos: { value: -99 }, uSweepStrength: { value: 0 } };
  const apply = (mat: THREE.MeshPhysicalMaterial) => {
    mat.onBeforeCompile = sh => {
      sh.uniforms.uSweepPos = uniforms.uSweepPos;
      sh.uniforms.uSweepStrength = uniforms.uSweepStrength;
      sh.vertexShader = 'varying vec3 vSweepW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSweepW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'uniform float uSweepPos;\nuniform float uSweepStrength;\nvarying vec3 vSweepW;\n' + sh.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n{ float band = (vSweepW.x + vSweepW.y * 0.55) - uSweepPos; totalEmissiveRadiance += vec3(1.0, 0.92, 0.72) * uSweepStrength * exp(-band * band * 5.0); }',
      );
    };
    mat.customProgramCacheKey = () => 'sweep';
    return mat;
  };
  return { uniforms, apply };
}

/** Atlante delle 90 palline: per ognuna una mappa equirettangolare con due dischi numerati. */
function makeBallAtlas(cellW: number) {
  const cw = cellW;
  const ch = cellW / 2;
  const canvas = document.createElement('canvas');
  canvas.width = cw * 10;
  canvas.height = ch * 9;
  const g = canvas.getContext('2d')!;
  for (let i = 0; i < 90; i++) {
    const n = i + 1;
    const x0 = (i % 10) * cw;
    const y0 = Math.floor(i / 10) * ch;
    const base = BALL_COLORS[Math.floor(i / 10)];
    const grad = g.createLinearGradient(0, y0, 0, y0 + ch);
    grad.addColorStop(0, base);
    grad.addColorStop(0.5, base);
    grad.addColorStop(1, base);
    g.fillStyle = grad;
    g.fillRect(x0, y0, cw, ch);
    // Fascia sottile all'equatore: fa leggere la rotazione delle palline.
    g.fillStyle = 'rgba(255,255,255,0.16)';
    g.fillRect(x0, y0 + ch * 0.47, cw, ch * 0.06);
    for (const u of [0.25, 0.75]) {
      const cx = x0 + cw * u;
      const cy = y0 + ch / 2;
      const r = ch * 0.3;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fillStyle = '#fffdf6';
      g.fill();
      g.lineWidth = ch * 0.03;
      g.strokeStyle = '#d9a43a';
      g.stroke();
      g.fillStyle = '#123b2a';
      g.font = `800 ${Math.round(ch * (n > 9 ? 0.3 : 0.34))}px Arial, Helvetica, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(n), cx, cy + ch * 0.015);
      if (needsUnderline(n)) g.fillRect(cx - r * 0.42, cy + r * 0.58, r * 0.84, ch * 0.03);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Morbido disco luminoso per aloni e bagliori (falso volume, costa pochissimo). */
function makeGlowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.2, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.12)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const beamVertex = /* glsl */ `
  varying vec2 vUv; varying vec3 vN; varying vec3 vW;
  void main() {
    vUv = uv;
    vN = normalize(mat3(modelMatrix) * normal);
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const beamFragment = /* glsl */ `
  uniform vec3 uColor; uniform float uIntensity; uniform float uTime; uniform float uPow;
  varying vec2 vUv; varying vec3 vN; varying vec3 vW;
  void main() {
    vec3 v = normalize(cameraPosition - vW);
    float edge = pow(min(1.0, abs(dot(normalize(vN), v))), 1.7);
    float along = pow(clamp(vUv.y, 0.0, 1.0), uPow);
    float shimmer = 0.85 + 0.15 * sin(vUv.y * 22.0 - uTime * 2.3 + vUv.x * 9.0);
    float a = uIntensity * edge * along * shimmer;
    gl_FragColor = vec4(uColor * a, a);
  }`;

const pointsVertex = /* glsl */ `
  attribute float aSize; attribute float aAlpha; attribute vec3 aColor;
  uniform float uScale;
  varying float vAlpha; varying vec3 vColor;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uScale / max(0.1, -mv.z);
    vAlpha = aAlpha; vColor = aColor;
  }`;
const pointsFragment = /* glsl */ `
  varying float vAlpha; varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    a = a * a * vAlpha;
    if (a < 0.003) discard;
    gl_FragColor = vec4(vColor * a * (1.0 + 1.5 * smoothstep(0.18, 0.0, d)), a);
  }`;

const dustVertex = /* glsl */ `
  attribute float aSeed; attribute vec3 aColor;
  uniform float uTime; uniform float uSwirl; uniform float uScale;
  varying float vTw; varying vec3 vColor;
  void main() {
    vec3 p = position;
    float s = uSwirl * (0.25 + 0.75 * fract(aSeed * 7.13)) / (1.0 + 0.04 * dot(p.xz, p.xz));
    float c = cos(s), si = sin(s);
    p.xz = mat2(c, -si, si, c) * p.xz;
    p += vec3(sin(uTime * 0.31 + aSeed * 11.0), sin(uTime * 0.23 + aSeed * 5.0) * 0.8, cos(uTime * 0.27 + aSeed * 3.0)) * 0.45;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (0.6 + fract(aSeed * 3.7) * 1.6) * uScale / max(0.1, -mv.z);
    vTw = 0.55 + 0.45 * sin(uTime * (1.5 + fract(aSeed * 13.0) * 3.0) + aSeed * 40.0);
    vColor = aColor;
  }`;
const dustFragment = /* glsl */ `
  uniform float uOpacity; varying float vTw; varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d); a = a * a * uOpacity * vTw;
    if (a < 0.003) discard;
    gl_FragColor = vec4(vColor * a, a);
  }`;

const backdropFragment = /* glsl */ `
  uniform float uLight; uniform float uTime; uniform float uWarm; uniform vec2 uAspect;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * uAspect;
    float r = length(p);
    vec3 deep = vec3(0.002, 0.018, 0.014);
    vec3 mid = mix(vec3(0.02, 0.11, 0.08), vec3(0.13, 0.09, 0.025), uWarm);
    vec3 col = mix(mid, deep, smoothstep(0.0, 0.85, r));
    float haze = 0.5 + 0.5 * sin(p.x * 3.1 + uTime * 0.21) * sin(p.y * 2.3 - uTime * 0.17);
    col += vec3(0.03, 0.07, 0.05) * haze * (1.0 - smoothstep(0.1, 0.9, r)) * 0.6;
    col += vec3(0.16, 0.11, 0.02) * pow(max(0.0, 1.0 - length(p - vec2(0.0, 0.62))), 3.0) * 0.5;
    gl_FragColor = vec4(col * (0.25 + 0.85 * uLight), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export async function createShowEngine(canvas: HTMLCanvasElement, quality: Quality): Promise<ShowEngine> {
  const high = quality === 'high';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false });
  renderer.setClearColor(0x010b09, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  let maxDpr = high ? 1.75 : 1.25;
  let renderScale = 1;
  /** Tetto di pixel disegnati: su uno schermo 4K il costo resta quello di un Full HD abbondante. */
  const maxPixels = high ? 2.4e6 : 1.3e6;
  let bloomOn = high;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;

  const disposables: { dispose(): void }[] = [envTex, pmrem];
  const keep = <T extends { dispose(): void }>(x: T) => { disposables.push(x); return x; };
  const random = rng(9022);
  const sweep = makeSweep();
  const glowTex = keep(makeGlowTexture());

  // --- Fondale, luci ----------------------------------------------------------------------
  const backdropMat = keep(new THREE.ShaderMaterial({
    uniforms: { uLight: { value: 0 }, uTime: { value: 0 }, uWarm: { value: 0 }, uAspect: { value: new THREE.Vector2(1, 1) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }',
    fragmentShader: backdropFragment,
    depthWrite: false,
    depthTest: false,
  }));
  const backdrop = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2)), backdropMat);
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -10;
  scene.add(backdrop);

  const hemi = new THREE.HemisphereLight(0xfff1d6, 0x0d3a26, 1.1);
  const key = new THREE.DirectionalLight(0xfff0d8, 2.4);
  key.position.set(-4, 7, 9);
  const rim = new THREE.DirectionalLight(0x8ff0b0, 1.6);
  rim.position.set(6, 3, -6);
  const orbitA = new THREE.PointLight(0x6fe39a, 30, 0, 1.6);
  const orbitB = new THREE.PointLight(0xffc45c, 30, 0, 1.6);
  const heroLight = new THREE.PointLight(0xfff1c4, 0, 4.5, 2);
  scene.add(hemi, key, rim, orbitA, orbitB, heroLight);

  // --- Fasci di luce volumetrici ----------------------------------------------------------
  const beamGeo = keep(new THREE.ConeGeometry(2.4, 24, 40, 1, true));
  beamGeo.translate(0, -12, 0);
  beamGeo.rotateX(-Math.PI / 2);
  const makeBeamMat = (color: THREE.Color) => keep(new THREE.ShaderMaterial({
    uniforms: { uColor: { value: color.clone() }, uIntensity: { value: 0 }, uTime: { value: 0 }, uPow: { value: 1.6 } },
    vertexShader: beamVertex, fragmentShader: beamFragment,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  }));
  const beamSpots = [[-8, 9, -4], [8, 9, -4], [-4.5, 10, -7], [4.5, 10, -7], [-11, 6, -8], [11, 6, -8]];
  const beams = beamSpots.map(([x, y, z], i) => {
    const m = new THREE.Mesh(beamGeo, makeBeamMat(i % 2 ? C.gold : C.green));
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  });
  const spotGeo = keep(new THREE.ConeGeometry(1.6, 16, 40, 1, true));
  spotGeo.translate(0, -8, 0);
  spotGeo.rotateX(-Math.PI / 2);
  const spotBeam = new THREE.Mesh(spotGeo, makeBeamMat(C.goldLight));
  (spotBeam.material as THREE.ShaderMaterial).uniforms.uPow.value = 0.45;
  scene.add(spotBeam);

  // --- Polvere luminosa -------------------------------------------------------------------
  const DUST = high ? 1500 : 520;
  const dustGeo = keep(new THREE.BufferGeometry());
  {
    const pos = new Float32Array(DUST * 3);
    const seed = new Float32Array(DUST);
    const col = new Float32Array(DUST * 3);
    const palette = [C.gold, C.green, C.white, C.goldLight];
    for (let i = 0; i < DUST; i++) {
      pos[i * 3] = (random() * 2 - 1) * 14;
      pos[i * 3 + 1] = (random() * 2 - 1) * 8;
      pos[i * 3 + 2] = -12 + random() * 15;
      seed[i] = random() * 10;
      palette[i % 4].toArray(col, i * 3);
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    dustGeo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  }
  const dustMat = keep(new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uSwirl: { value: 0 }, uScale: { value: 40 }, uOpacity: { value: 0 } },
    vertexShader: dustVertex, fragmentShader: dustFragment,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  scene.add(dust);

  // --- Logo ufficiale in 3D su medaglione -------------------------------------------------
  const medallion = new THREE.Group();
  scene.add(medallion);
  {
    const disc = new THREE.Mesh(
      keep(new THREE.CylinderGeometry(2.05, 2.05, 0.3, high ? 96 : 56)),
      sweep.apply(keep(new THREE.MeshPhysicalMaterial({ color: 0xd9cfb6, roughness: 0.55, clearcoat: 0.5, clearcoatRoughness: 0.3, envMapIntensity: 0.6 }))),
    );
    disc.rotation.x = Math.PI / 2;
    const rimMesh = new THREE.Mesh(
      keep(new THREE.TorusGeometry(2.07, 0.11, 20, high ? 128 : 72)),
      sweep.apply(keep(new THREE.MeshPhysicalMaterial({ color: C.gold, metalness: 1, roughness: 0.22, emissive: C.goldDeep, emissiveIntensity: 0.15 }))),
    );
    medallion.add(disc, rimMesh);
    const svgText = await fetch('/insieme-oltre-logo-3d.svg').then(r => (r.ok ? r.text() : Promise.reject(new Error('logo'))));
    const data = new SVGLoader().parse(svgText);
    const logo = new THREE.Group();
    const mats = new Map<string, THREE.MeshPhysicalMaterial[]>();
    for (const path of data.paths) {
      const role = (path.userData?.node as Element | undefined)?.getAttribute('data-role') ?? 'word';
      const hex = path.color.getHexString();
      let m = mats.get(hex);
      if (!m) {
        const make = (c: THREE.Color) => sweep.apply(keep(new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.25 })));
        m = [make(path.color), make(path.color.clone().multiplyScalar(0.6))];
        mats.set(hex, m);
      }
      const depth = role === 'figure' ? 22 : role === 'child' ? 24 : role === 'word' ? 12 : 6;
      const geo = keep(new THREE.ExtrudeGeometry(path.toShapes(), {
        depth, bevelEnabled: true, bevelThickness: role === 'word' ? 0.7 : 2.2, bevelSize: role === 'word' ? 0.5 : 1.6,
        bevelSegments: high ? 3 : 1, curveSegments: high ? 10 : 5,
      }));
      logo.add(new THREE.Mesh(geo, m));
    }
    const box = new THREE.Box3().setFromObject(logo);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const s = 3.05 / size.x;
    logo.scale.set(s, -s, s);
    logo.position.set(-center.x * s, center.y * s + 0.05, 0.16);
    medallion.add(logo);
    const halo = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowTex, color: C.gold, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending })));
    halo.scale.setScalar(6.2);
    halo.position.z = -0.6;
    medallion.add(halo);
  }

  // --- Cifre 3D (countdown e numero) ------------------------------------------------------
  const digitGeos = new Map<string, THREE.ExtrudeGeometry>();
  const loader = new SVGLoader();
  const digitGeo = (ch: string) => {
    let geo = digitGeos.get(ch);
    if (geo) return geo;
    const glyph = DIGIT_GLYPHS[ch];
    const shapes = loader.parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${glyph.d}"/></svg>`).paths.flatMap(p => p.toShapes());
    geo = keep(new THREE.ExtrudeGeometry(shapes, {
      depth: 0.5 / GLYPH_SCALE, bevelEnabled: true, bevelThickness: 0.07 / GLYPH_SCALE, bevelSize: 0.045 / GLYPH_SCALE,
      bevelSegments: high ? 4 : 2, curveSegments: high ? 12 : 6,
    }));
    geo.scale(GLYPH_SCALE, GLYPH_SCALE, GLYPH_SCALE);
    // Centro: metà dell'avanzamento in orizzontale, metà altezza delle cifre in verticale.
    geo.translate(-(glyph.advance / 2) * GLYPH_SCALE, -(DIGIT_FONT.top / 2) * GLYPH_SCALE, -0.25);
    geo.computeVertexNormals();
    digitGeos.set(ch, geo);
    return geo;
  };
  const numberFace = sweep.apply(keep(new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#ffc94d'), metalness: 0.9, roughness: 0.4, envMapIntensity: 0.6, clearcoat: 0.15, clearcoatRoughness: 0.35, emissive: new THREE.Color('#e08a10'), emissiveIntensity: 0.18 })));
  const numberSide = sweep.apply(keep(new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#b36a12'), metalness: 1, roughness: 0.32, emissive: new THREE.Color('#6a3a05'), emissiveIntensity: 0.2 })));
  const countFace = keep(new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#e9f7ec'), metalness: 0.2, roughness: 0.3, clearcoat: 1, emissive: C.green, emissiveIntensity: 0.2, envMapIntensity: 0.7, transparent: true }));
  const countSide = keep(new THREE.MeshPhysicalMaterial({ color: C.greenDeep, metalness: 0.8, roughness: 0.3, emissive: C.greenDeep, emissiveIntensity: 0.4, transparent: true }));
  const countdownDigits = (['3', '2', '1'] as const).map(ch => {
    const m = new THREE.Mesh(digitGeo(ch), [countFace, countSide]);
    m.visible = false;
    scene.add(m);
    return m;
  });
  const numberRoot = new THREE.Group();
  const numberGroup = new THREE.Group();
  numberRoot.add(numberGroup);
  scene.add(numberRoot);
  const numberGlow = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowTex, color: C.gold, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })));
  numberGlow.position.z = -1.2;
  numberRoot.add(numberGlow);
  // Ombra morbida dietro le cifre: stacca il numero dallo sfondo luminoso, anche sui proiettori.
  const numberShade = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowTex, color: 0x000000, transparent: true, opacity: 0, depthWrite: false })));
  numberShade.position.z = -0.7;
  numberRoot.add(numberShade);
  let numberWidth = NUMBER_HEIGHT * 1.9;
  let digitMeshes: THREE.Mesh[] = [];

  // --- La macchina: sfera di vetro, anelli d'oro, 90 palline ------------------------------
  const machine = new THREE.Group();
  scene.add(machine);
  const glassSeg = high ? 72 : 40;
  const glass = new THREE.Mesh(keep(new THREE.SphereGeometry(R, glassSeg, glassSeg / 2)), keep(new THREE.MeshPhysicalMaterial({
    color: 0xdff8ea, roughness: 0.05, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.05, transparent: true, opacity: 0.035, depthWrite: false, envMapIntensity: 0.22,
  })));
  glass.renderOrder = 2;
  const rimGlass = new THREE.Mesh(glass.geometry, keep(new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color('#bff5d2') }, uIntensity: { value: 1 } },
    vertexShader: 'varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'uniform vec3 uColor; uniform float uIntensity; varying vec3 vN; varying vec3 vW; void main(){ float f = clamp(1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vW))), 0.0, 1.0); float a = pow(f, 3.5) * 0.6 * uIntensity; gl_FragColor = vec4(uColor * a, a); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })));
  rimGlass.renderOrder = 3;
  const goldMetal = keep(new THREE.MeshPhysicalMaterial({ color: C.gold, metalness: 1, roughness: 0.2, emissive: C.goldDeep, emissiveIntensity: 0.12 }));
  const ringA = new THREE.Mesh(keep(new THREE.TorusGeometry(R + 0.12, 0.07, 16, high ? 160 : 90)), goldMetal);
  ringA.rotation.x = Math.PI / 2;
  const ringB = new THREE.Mesh(keep(new THREE.TorusGeometry(R + 0.22, 0.05, 12, high ? 160 : 90)), goldMetal);
  const ringC = new THREE.Mesh(keep(new THREE.TorusGeometry(R + 0.32, 0.035, 12, high ? 160 : 90)), goldMetal);
  const machineGlow = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowTex, color: C.green, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending })));
  machineGlow.scale.setScalar(R * 4.2);
  machineGlow.position.z = -R - 0.5;
  machine.add(machineGlow, glass, rimGlass, ringA, ringB, ringC);

  const atlas = keep(makeBallAtlas(high ? 384 : 224));
  const ballSeg = high ? 28 : 16;
  const ballGeo = keep(new THREE.SphereGeometry(BALL_R, ballSeg, Math.round(ballSeg * 0.66)));
  const ballMat = keep(new THREE.MeshPhysicalMaterial({ map: atlas, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, metalness: 0, envMapIntensity: 0.55 }));
  ballMat.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute vec2 aCell;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = uv * vec2(0.1, 1.0 / 9.0) + aCell;\n#endif');
  };
  ballMat.customProgramCacheKey = () => 'ball-atlas';
  const cells = new Float32Array(180);
  for (let i = 0; i < 90; i++) {
    const cell = atlasCell(i + 1);
    cells[i * 2] = cell.u;
    cells[i * 2 + 1] = cell.v;
  }
  ballGeo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2));
  const balls = new THREE.InstancedMesh(ballGeo, ballMat, 90);
  balls.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  balls.frustumCulled = false;
  // Tinta per pallina: bianca (nessun effetto) nello show, colorata mentre formano il cuore.
  const white = new THREE.Color(1, 1, 1);
  const heartTint = BALL_COLORS.map(c => new THREE.Color(c).lerp(white, 0.12));
  for (let i = 0; i < 90; i++) balls.setColorAt(i, white);
  balls.instanceColor!.setUsage(THREE.DynamicDrawUsage);
  let tinted = 0;
  const tintBalls = (k: number) => {
    if (k === tinted) return;
    tinted = k;
    for (let i = 0; i < 90; i++) balls.setColorAt(i, tint.copy(white).lerp(heartTint[Math.floor(i / 10)], k));
    balls.instanceColor!.needsUpdate = true;
  };
  const tint = new THREE.Color();
  machine.add(balls);

  const orbits: Orbit[] = [];
  for (let i = 0; i < 90; i++) {
    const bob = 0.1 + random() * 0.35;
    const rho = 0.55 + Math.sqrt(random()) * (R - BALL_R - bob - 0.6);
    const axis = new THREE.Vector3(random() - 0.5, 0, random() - 0.5).normalize();
    const tilt = new THREE.Quaternion().setFromAxisAngle(axis, (random() - 0.5) * 1.5);
    // Riposo: mucchio sul fondo della sfera.
    const a = random() * Math.PI * 2;
    const rr = Math.sqrt(random()) * (R * 0.78);
    const y = -Math.sqrt(Math.max(0, (R - BALL_R) ** 2 - rr * rr)) + random() * 0.55;
    orbits.push({
      rho, tilt, bob, bobPhase: random() * 6.28, phase: random() * Math.PI * 2, w: 0.65 + random() * 0.7,
      rest: new THREE.Vector3(Math.cos(a) * rr, y, Math.sin(a) * rr), delay: random() * 0.7,
      spin: new THREE.Vector3(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1).normalize(),
    });
  }
  const orbitPos = (o: Orbit, theta: number, t: number, out: THREE.Vector3) => {
    const ang = theta * o.w + o.phase;
    out.set(Math.cos(ang) * o.rho, Math.sin(t * 1.4 + o.bobPhase) * o.bob, Math.sin(ang) * o.rho).applyQuaternion(o.tilt);
    return out;
  };

  // La pallina del numero scelto (esce dalla sfera durante la suspense).
  const heroTex = atlas.clone();
  keep(heroTex);
  heroTex.repeat.set(0.1, 1 / 9);
  const heroMat = keep(new THREE.MeshPhysicalMaterial({ map: heroTex, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.05, emissive: C.goldLight, emissiveIntensity: 0 }));
  const hero = new THREE.Mesh(ballGeo, heroMat);
  hero.geometry = keep(new THREE.SphereGeometry(BALL_R, 40, 28));
  const heroGlow = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: glowTex, color: C.goldLight, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })));
  scene.add(hero, heroGlow);
  let heroIndex = 0;
  const heroEnd = new THREE.Vector3(0, 0.15, R + 1.7);
  const HERO_SCALE = 3.1;

  // --- Scie luminose del vortice ----------------------------------------------------------
  const TRAILS = high ? 30 : 14;
  const SEG = high ? 26 : 16;
  const trailGeo = keep(new THREE.BufferGeometry());
  const trailPos = new Float32Array(TRAILS * SEG * 2 * 3);
  const trailAlpha = new Float32Array(TRAILS * SEG * 2);
  const trailColor = new Float32Array(TRAILS * SEG * 2 * 3);
  const trailIdx: number[] = [];
  for (let k = 0; k < TRAILS; k++) {
    const c = k % 3 === 0 ? C.green : k % 3 === 1 ? C.gold : C.white;
    for (let j = 0; j < SEG; j++) {
      const v = (k * SEG + j) * 2;
      c.toArray(trailColor, v * 3);
      c.toArray(trailColor, (v + 1) * 3);
      if (j < SEG - 1) trailIdx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    }
  }
  trailGeo.setIndex(trailIdx);
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3).setUsage(THREE.DynamicDrawUsage));
  trailGeo.setAttribute('aAlpha', new THREE.BufferAttribute(trailAlpha, 1).setUsage(THREE.DynamicDrawUsage));
  trailGeo.setAttribute('aColor', new THREE.BufferAttribute(trailColor, 3));
  const trails = new THREE.Mesh(trailGeo, keep(new THREE.ShaderMaterial({
    vertexShader: 'attribute float aAlpha; attribute vec3 aColor; varying float vA; varying vec3 vC; void main(){ vA = aAlpha; vC = aColor; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying float vA; varying vec3 vC; void main(){ gl_FragColor = vec4(vC * vA, vA); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  })));
  trails.frustumCulled = false;
  machine.add(trails);

  // --- Scintille (esplosioni del countdown, della rivelazione e cornice finale) -----------
  const COUNT_SPARKS = high ? 90 : 40;
  const REVEAL_SPARKS = high ? 950 : 380;
  const FRAME_SPARKS = high ? 380 : 200;
  const SPARKS = COUNT_SPARKS * 3 + REVEAL_SPARKS;
  const sp = {
    start: new Float32Array(SPARKS), life: new Float32Array(SPARKS), drag: new Float32Array(SPARKS),
    o: new Float32Array(SPARKS * 3), v: new Float32Array(SPARKS * 3), size: new Float32Array(SPARKS),
    frame: new Int32Array(SPARKS).fill(-1), seed: new Float32Array(SPARKS),
  };
  const sparkGeo = keep(new THREE.BufferGeometry());
  const sparkPos = new Float32Array(SPARKS * 3);
  const sparkAlpha = new Float32Array(SPARKS);
  const sparkSize = new Float32Array(SPARKS);
  const sparkColor = new Float32Array(SPARKS * 3);
  const dir = new THREE.Vector3();
  for (let i = 0; i < SPARKS; i++) {
    const count = i < COUNT_SPARKS * 3;
    const ev = count ? Math.floor(i / COUNT_SPARKS) : 3;
    sp.start[i] = count ? SHOW.countdown + ev * SHOW.countdownStep + 0.02 : SHOW.reveal + random() * 0.06;
    dir.set(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1);
    if (count) dir.z *= 0.3;
    dir.normalize();
    const speed = count ? 4 + random() * 6 : 3 + Math.pow(random(), 0.6) * 15;
    dir.multiplyScalar(speed).toArray(sp.v, i * 3);
    sp.life[i] = count ? 0.6 + random() * 0.5 : 1.6 + random() * 2.2;
    sp.drag[i] = count ? 3.2 : 1.6 + random() * 1.6;
    sp.size[i] = count ? 2 + random() * 3 : 1.6 + random() * 4.2;
    sp.seed[i] = random() * 100;
    const r = random();
    (r < 0.45 ? C.gold : r < 0.75 ? C.green : r < 0.92 ? C.white : C.goldLight).toArray(sparkColor, i * 3);
    if (!count && i - COUNT_SPARKS * 3 < FRAME_SPARKS) sp.frame[i] = i - COUNT_SPARKS * 3;
  }
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3).setUsage(THREE.DynamicDrawUsage));
  sparkGeo.setAttribute('aAlpha', new THREE.BufferAttribute(sparkAlpha, 1).setUsage(THREE.DynamicDrawUsage));
  sparkGeo.setAttribute('aSize', new THREE.BufferAttribute(sparkSize, 1).setUsage(THREE.DynamicDrawUsage));
  sparkGeo.setAttribute('aColor', new THREE.BufferAttribute(sparkColor, 3));
  const sparkMat = keep(new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 40 } }, vertexShader: pointsVertex, fragmentShader: pointsFragment,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  const sparks = new THREE.Points(sparkGeo, sparkMat);
  sparks.frustumCulled = false;
  scene.add(sparks);
  const frameTargets = new Float32Array(FRAME_SPARKS * 3);

  // --- Coriandoli -------------------------------------------------------------------------
  const CONFETTI = high ? 260 : 110;
  const confettiGeo = keep(new THREE.PlaneGeometry(0.13, 0.24));
  const confettiMat = keep(new THREE.MeshStandardMaterial({ metalness: 0.55, roughness: 0.32, side: THREE.DoubleSide }));
  const confetti = new THREE.InstancedMesh(confettiGeo, confettiMat, CONFETTI);
  confetti.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  confetti.frustumCulled = false;
  const cf = { side: new Float32Array(CONFETTI), v: new Float32Array(CONFETTI * 3), delay: new Float32Array(CONFETTI), spin: new Float32Array(CONFETTI * 3), sway: new Float32Array(CONFETTI) };
  const confettiPalette = [C.gold, C.goldLight, C.green, C.white, C.red, C.gold];
  for (let i = 0; i < CONFETTI; i++) {
    cf.side[i] = i % 2 ? 1 : -1;
    cf.v[i * 3] = -cf.side[i] * (2 + random() * 6.5);
    cf.v[i * 3 + 1] = 9 + random() * 9;
    cf.v[i * 3 + 2] = (random() - 0.3) * 5;
    cf.delay[i] = random() * 0.35;
    cf.spin[i * 3] = (random() - 0.5) * 14;
    cf.spin[i * 3 + 1] = (random() - 0.5) * 10;
    cf.spin[i * 3 + 2] = (random() - 0.5) * 8;
    cf.sway[i] = random() * 6.28;
    confetti.setColorAt(i, confettiPalette[i % confettiPalette.length]);
  }
  scene.add(confetti);

  // --- Onde d'urto ------------------------------------------------------------------------
  const ringGeo = keep(new THREE.RingGeometry(0.955, 1, high ? 128 : 72));
  const makeRing = (color: THREE.Color) => {
    const m = new THREE.Mesh(ringGeo, keep(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })));
    m.visible = false;
    scene.add(m);
    return m;
  };
  const shock1 = makeRing(C.white);
  const shock2 = makeRing(C.gold);
  const shock3 = makeRing(C.green);

  // --- Arena del pre-show -----------------------------------------------------------------
  const arena = createArena({
    high, keep, colors: C, balls, ballMat, rings: [ringA, ringB, ringC], ringMat: goldMetal,
    beamGeo, beamMat: makeBeamMat,
  });
  scene.add(arena.group);

  // --- Postproduzione ---------------------------------------------------------------------
  let composer: EffectComposer | null = null;
  let bloom: UnrealBloomPass | null = null;
  const setupComposer = () => {
    // Quattro campioni per pixel: senza, i bordi di anelli e cifre risultano seghettati.
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.5, 2.2);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  };
  if (bloomOn) setupComposer();

  // --- Inquadratura -----------------------------------------------------------------------
  let width = 1;
  let height = 1;
  let side = false; // finale affiancato (schermi larghi) o in colonna (telefoni)
  const dist = { intro: 12, vortex: 14, reveal: 14, finale: 16, idle: 15, logo: 12 };
  const finalePose = { numPos: new THREE.Vector3(0, 1.6, 0), numScale: 0.78, logoPos: new THREE.Vector3(0, -2.05, 0), logoScale: 0.82 };
  const viewHalf = { w: 8, h: 5 };

  const layout = () => {
    side = camera.aspect > 1.3;
    const nw = numberWidth;
    dist.intro = fitDistance(camera, 2.8, 3.4);
    dist.vortex = fitDistance(camera, R + 0.9, R + 0.8);
    dist.reveal = fitDistance(camera, nw / 2 + 0.9, NUMBER_HEIGHT / 2 + 1.25);
    if (side) {
      const s = 0.92;
      finalePose.numScale = s;
      finalePose.numPos.set(-(2.05 * 0.95 + 0.45), 0.15, 0);
      finalePose.numPos.x = -(nw * s) / 2 - 0.35 + 0.2;
      finalePose.logoScale = 0.95;
      finalePose.logoPos.set(2.05 * 0.95 + 0.55, 0.15, 0);
      const halfW = Math.max(-finalePose.numPos.x + (nw * s) / 2, finalePose.logoPos.x + 2.05) + 0.9;
      dist.finale = fitDistance(camera, halfW, 3.1);
    } else {
      finalePose.numScale = 0.78;
      finalePose.numPos.set(0, 1.75, 0);
      finalePose.logoScale = 0.8;
      finalePose.logoPos.set(0, -1.95, 0);
      dist.finale = fitDistance(camera, Math.max((nw * 0.78) / 2, 2.05 * 0.8) + 0.8, 4.3);
    }
    // Cornice di scintille attorno al numero (posa finale).
    const hw = (nw * finalePose.numScale) / 2 + 0.45;
    const hh = (NUMBER_HEIGHT * finalePose.numScale) / 2 + 0.4;
    const rad = 0.45;
    const straightW = 2 * (hw - rad);
    const straightH = 2 * (hh - rad);
    const perim = 2 * straightW + 2 * straightH + 2 * Math.PI * rad;
    for (let i = 0; i < FRAME_SPARKS; i++) {
      let d = (i / FRAME_SPARKS) * perim;
      let x = 0, y = 0;
      const corner = (cx: number, cy: number, a0: number, dd: number) => { const a = a0 + dd / rad; x = cx + Math.cos(a) * rad; y = cy + Math.sin(a) * rad; };
      const q = (Math.PI * rad) / 2;
      if ((d -= 0) < straightW) { x = -hw + rad + d; y = hh; }
      else if ((d -= straightW) < q) corner(hw - rad, hh - rad, Math.PI / 2, -d);
      else if ((d -= q) < straightH) { x = hw; y = hh - rad - d; }
      else if ((d -= straightH) < q) corner(hw - rad, -hh + rad, 0, -d);
      else if ((d -= q) < straightW) { x = hw - rad - d; y = -hh; }
      else if ((d -= straightW) < q) corner(-hw + rad, -hh + rad, -Math.PI / 2, -d);
      else if ((d -= q) < straightH) { x = -hw; y = -hh + rad + d; }
      else { d -= straightH; corner(-hw + rad, hh - rad, Math.PI, -d); }
      frameTargets[i * 3] = finalePose.numPos.x + x;
      frameTargets[i * 3 + 1] = finalePose.numPos.y + y;
      frameTargets[i * 3 + 2] = 0.3;
    }
    // Pre-show: il soggetto sta nei due terzi alti, le scritte in basso non lo coprono mai.
    dist.idle = Math.max(fitDistance(camera, R + 1.1, R + 1.75), 13);
    dist.logo = fitDistance(camera, 2.7, 3.7);
    arena.layout(dist.idle + 6 + dist.logo * 1.25, dustMat.uniforms.uScale.value);
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    viewHalf.h = tan * dist.reveal;
    viewHalf.w = viewHalf.h * camera.aspect;
  };

  let sized = '';
  const resize = () => {
    width = Math.max(1, canvas.clientWidth);
    height = Math.max(1, canvas.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr, Math.sqrt(maxPixels / (width * height))) * renderScale;
    // Stessa misura: non si riallocano le immagini interne e il canvas non si svuota per un fotogramma.
    const size = `${width}x${height}@${dpr.toFixed(4)}${composer ? 'b' : ''}`;
    if (size === sized) { layout(); return; }
    sized = size;
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    composer?.setPixelRatio(dpr);
    composer?.setSize(width, height);
    bloom?.resolution.set(width / 2, height / 2);
    const scale = height * dpr * 0.5 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * 0.05;
    dustMat.uniforms.uScale.value = scale;
    sparkMat.uniforms.uScale.value = scale;
    backdropMat.uniforms.uAspect.value.set(camera.aspect, 1);
    layout();
  };

  const setNumber = (n: number) => {
    const digits = numberDigits(n);
    for (const m of digitMeshes) numberGroup.remove(m);
    digitMeshes = [];
    const adv = DIGIT_GLYPHS['0'].advance * GLYPH_SCALE * 0.94;
    [...digits].forEach((ch, i) => {
      const m = new THREE.Mesh(digitGeo(ch), [numberFace, numberSide]);
      m.userData.digit = ch;
      m.position.x = (i - (digits.length - 1) / 2) * adv;
      numberGroup.add(m);
      digitMeshes.push(m);
    });
    numberWidth = adv * digits.length + 0.2;
    numberGlow.scale.set(numberWidth * 1.9, NUMBER_HEIGHT * 2.6, 1);
    numberShade.scale.set(numberWidth * 1.75, NUMBER_HEIGHT * 2.3, 1);
    heroIndex = n - 1;
    const cell = atlasCell(n);
    heroTex.offset.set(cell.u, cell.v);
    layout();
  };

  const shown = () => (digitMeshes.length
    ? { digits: digitMeshes.map(m => String(m.userData.digit)).join(''), ball: numberAtCell(heroTex.offset.x, heroTex.offset.y) }
    : null);

  // --- Fotogramma -------------------------------------------------------------------------
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const v3 = new THREE.Vector3();
  const trailPoint = new THREE.Vector3();
  const trailDir = new THREE.Vector3();
  const camTarget = new THREE.Vector3();
  const heroPos = new THREE.Vector3();
  const heroStart = new THREE.Vector3();

  /** Scie luminose: ogni nastro segue la posizione passata della sua pallina, portata sul vetro. */
  const drawTrails = (alpha: number, step: number, at: (ribbon: number, j: number) => THREE.Vector3) => {
    if (step <= 0) return;
    for (let k = 0; k < TRAILS; k++) {
      const head = trailPoint.copy(at(k, 0)).setLength(R - 0.12);
      for (let j = 0; j < SEG; j++) {
        const next = v2.copy(at(k, j + 1)).setLength(R - 0.12);
        trailDir.copy(next).sub(head).normalize();
        v3.copy(camera.position).sub(head).normalize().cross(trailDir).normalize();
        const w = 0.045 * (1 - j / SEG);
        const base = (k * SEG + j) * 2;
        trailPos[base * 3] = head.x + v3.x * w; trailPos[base * 3 + 1] = head.y + v3.y * w; trailPos[base * 3 + 2] = head.z + v3.z * w;
        trailPos[base * 3 + 3] = head.x - v3.x * w; trailPos[base * 3 + 4] = head.y - v3.y * w; trailPos[base * 3 + 5] = head.z - v3.z * w;
        trailAlpha[base] = trailAlpha[base + 1] = Math.pow(1 - j / SEG, 2) * 0.9 * alpha;
        head.copy(next);
      }
    }
    trailGeo.attributes.position.needsUpdate = true;
    trailGeo.attributes.aAlpha.needsUpdate = true;
  };

  /** Distanza della camera: fotogrammi chiave interpolati, sempre continui. */
  const camKeys = () => [
    [0, dist.intro * 1.18, 0.0], [3.9, dist.intro * 1.0, 0.02], [6.35, dist.intro * 1.02, 0.02],
    [7.3, dist.vortex * 1.5, 0.3], [13.9, dist.vortex * 0.86, 0.12], [15.2, dist.vortex * 0.9, 0.05],
    [17.7, dist.vortex * 0.98, 0.02], [18.0, dist.reveal * 0.82, 0.0], [19.2, dist.reveal, 0.0],
    [23.6, dist.reveal * 1.02, 0.0], [24.6, dist.finale, 0.0], [28, dist.finale * 1.05, 0.0],
  ];

  const render = (t: number) => {
    arena.group.visible = false;
    ringA.scale.setScalar(1); ringB.scale.setScalar(1); ringC.scale.setScalar(1);
    ringA.rotation.x = Math.PI / 2;
    (machineGlow.material as THREE.SpriteMaterial).color.copy(C.green);
    machineGlow.scale.setScalar(R * 4.2);
    machine.position.y = 0;
    ringA.position.y = ringB.position.y = ringC.position.y = 0;
    tintBalls(0);
    ballMat.clearcoat = 1;
    ballMat.roughness = 0.3;
    orbitA.color.setHex(0x6fe39a);
    const L = lightLevel(t);
    const theta = vortexAngle(t);
    const omega = vortexSpeed(t);
    const r = t - SHOW.reveal;

    // Fondale e luci
    backdropMat.uniforms.uLight.value = L;
    backdropMat.uniforms.uTime.value = t;
    backdropMat.uniforms.uWarm.value = smooth(progress(t, SHOW.reveal, SHOW.reveal + 1)) * 0.45 * (1 - 0.65 * smooth(progress(t, SHOW.reveal + 0.8, SHOW.numberSettled + 0.4)));
    hemi.intensity = 0.75 * L;
    key.intensity = 2.0 * L;
    rim.intensity = 1.6 * L;
    scene.environmentIntensity = 0.12 + 0.9 * L;
    goldMetal.emissiveIntensity = 0.12 * L;
    orbitA.position.set(Math.cos(theta * 0.5) * (R + 2), 1.2, Math.sin(theta * 0.5) * (R + 2));
    orbitB.position.set(Math.cos(theta * 0.5 + Math.PI) * (R + 2), -0.8, Math.sin(theta * 0.5 + Math.PI) * (R + 2));
    orbitA.intensity = orbitB.intensity = 14 * L * window4(t, 6.6, 7.6, SHOW.reveal, SHOW.reveal + 0.6) + 3 * L;

    // Fasci: entrano nell'apertura, pulsano col countdown, si spengono nella suspense.
    const countPulse = (() => { const c = countdownAt(t); return c ? Math.exp(-c.local * 4) : 0; })();
    const beamBase = smooth(progress(t, 0.3, 1.8)) * (1 - 0.85 * smooth(progress(t, SHOW.suspense, SHOW.suspense + 0.5))) + 0.8 * smooth(progress(t, SHOW.reveal, SHOW.reveal + 0.4)) * (1 - 0.4 * smooth(progress(t, SHOW.fadeOut, SHOW.end)));
    beams.forEach((b, i) => {
      const sweepSpeed = t < SHOW.vortex ? 0.55 : t < SHOW.suspense ? 0.9 : 0.35;
      v1.set(Math.sin(t * sweepSpeed + i * 1.7) * 5, -2.5 + Math.sin(t * 0.4 + i) * 1.5, Math.cos(t * 0.3 + i * 2.1) * 2.5);
      b.lookAt(v1);
      const mat = b.material as THREE.ShaderMaterial;
      mat.uniforms.uIntensity.value = (0.32 + 0.3 * countPulse) * beamBase * (high ? 1 : 1.25);
      mat.uniforms.uTime.value = t;
    });

    // Polvere luminosa
    dustMat.uniforms.uTime.value = t;
    dustMat.uniforms.uSwirl.value = theta * 0.18;
    dustMat.uniforms.uOpacity.value = smooth(progress(t, 0.4, 2.2)) * (0.45 + 0.55 * L) * (high ? 1 : 1.4);

    // Luce che attraversa logo e numero
    const sweepLogo = progress(t, SHOW.logoSweep, SHOW.logoSweep + 0.9);
    const sweepNum = progress(t, SHOW.numberSettled, SHOW.numberSettled + 0.9);
    const sweepFinal = progress(t, SHOW.logoBack + 1.5, SHOW.logoBack + 2.4);
    if (sweepLogo > 0 && sweepLogo < 1) { sweep.uniforms.uSweepPos.value = lerp(-4.5, 4.5, sweepLogo); sweep.uniforms.uSweepStrength.value = 0.9 * Math.sin(sweepLogo * Math.PI); }
    else if (sweepNum > 0 && sweepNum < 1) { sweep.uniforms.uSweepPos.value = lerp(-6, 6, sweepNum); sweep.uniforms.uSweepStrength.value = 0.7 * Math.sin(sweepNum * Math.PI); }
    else if (sweepFinal > 0 && sweepFinal < 1) { sweep.uniforms.uSweepPos.value = lerp(-8, 8, sweepFinal); sweep.uniforms.uSweepStrength.value = 0.45 * Math.sin(sweepFinal * Math.PI); }
    else sweep.uniforms.uSweepStrength.value = 0;

    // FASE 1 e 6 — medaglione col logo
    const logoIn = t < SHOW.countdown + 0.2;
    if (logoIn && t > SHOW.logoIn - 0.05) {
      const k = t - SHOW.logoIn;
      const out = easeInOutCubic(progress(t, SHOW.logoOut, SHOW.countdown + 0.15));
      medallion.visible = true;
      medallion.position.set(0, 0.8 + out * 0.4, lerp(-7, 0, easeOutCubic(progress(k, 0, 1.3))) - out * 9);
      medallion.rotation.set(0.08 * Math.sin(t * 0.7), -2.6 * (1 - spring(k, 3, 4.5)) + 0.22 * Math.sin(t * 0.8) + out * 2.2, 0);
      medallion.scale.setScalar(Math.max(0.001, lerp(0.55, 1, easeOutBack(progress(k, 0, 1.1))) * (1 - out * 0.7)));
    } else if (t > SHOW.logoBack) {
      const k = progress(t, SHOW.logoBack, SHOW.logoBack + 1.9);
      medallion.visible = true;
      medallion.position.copy(finalePose.logoPos);
      medallion.position.z = lerp(-4, 0, easeOutCubic(progress(t, SHOW.logoBack, SHOW.logoBack + 1.1)));
      medallion.rotation.set(0.05 * Math.sin(t * 0.9), Math.PI * 2 * (1 - easeInOutCubic(k)) + 0.12 * Math.sin(t * 0.7) * k, 0);
      medallion.scale.setScalar(finalePose.logoScale * Math.max(0.001, easeOutBack(progress(t, SHOW.logoBack, SHOW.logoBack + 0.8))));
    } else medallion.visible = false;

    // FASE 2 — countdown
    const cd = countdownAt(t);
    countdownDigits.forEach((m, i) => {
      if (!cd || cd.digit !== 3 - i) { m.visible = false; return; }
      const l = cd.local;
      m.visible = true;
      const pop = easeOutBack(progress(l, 0, 0.3), 2.2);
      const leave = easeOutCubic(progress(l, 0.68, 1));
      m.position.set(0, 0, lerp(-7, 0, pop) + leave * 7.5);
      m.scale.setScalar(Math.max(0.001, 0.68 * lerp(0.25, 1, pop) * (1 + 0.08 * Math.exp(-l * 8))));
      m.rotation.set(0, (1 - pop) * 0.9 + leave * -0.4, 0);
      countFace.opacity = countSide.opacity = 1 - leave;
      countFace.emissiveIntensity = 0.12 + 0.7 * Math.exp(-l * 7);
    });
    const ringOn = (m: THREE.Mesh, k: number, scale: number, alpha: number, pos: THREE.Vector3) => {
      m.visible = alpha > 0.002;
      if (!m.visible) return;
      m.position.copy(pos);
      m.quaternion.copy(camera.quaternion);
      m.scale.setScalar(scale);
      (m.material as THREE.MeshBasicMaterial).opacity = alpha;
    };
    if (cd) {
      ringOn(shock3, cd.local, 0.8 + 6.5 * easeOutExpo(progress(cd.local, 0, 0.7)), 0.55 * Math.pow(1 - progress(cd.local, 0, 0.7), 2), v3.set(0, 0, 0.2));
    } else shock3.visible = false;

    // FASE 3 — sfera e vortice
    const machineOn = t > 6.55 && r < 1.1;
    machine.visible = machineOn;
    let burst = 0;
    if (machineOn) {
      const appear = easeOutBack(progress(t, 6.6, 7.45), 1.4);
      burst = easeOutCubic(progress(r, 0, 0.75));
      machine.scale.setScalar(Math.max(0.001, appear * (1 + burst * 0.9)));
      machine.rotation.set(0.12, theta * 0.05, 0);
      (glass.material as THREE.MeshPhysicalMaterial).opacity = 0.035 * (1 - progress(r, 0, 0.45));
      (rimGlass.material as THREE.ShaderMaterial).uniforms.uIntensity.value = (0.2 + 0.8 * L + omega * 0.05) * (1 - progress(r, 0, 0.45));
      ringA.rotation.z = theta * 0.15;
      ringB.rotation.set(0.35, theta * 0.32, 0.2);
      ringC.rotation.set(-0.5, -theta * 0.24, 1.1);
      (machineGlow.material as THREE.SpriteMaterial).opacity = (0.07 + 0.015 * omega) * L * (1 - burst);
      ballMat.color.setScalar(lerp(0.82, 0.3, smooth(progress(t, SHOW.suspense, SHOW.suspense + 0.5))));
      const detached = t >= SHOW.detach;
      for (let i = 0; i < 90; i++) {
        const o = orbits[i];
        const lift = smooth(progress(t, 7.2 + o.delay, 8.4 + o.delay));
        orbitPos(o, theta, t, v1);
        v1.lerp(o.rest, 1 - lift);
        if (r > 0) v1.multiplyScalar(1 + burst * 4.5);
        e.set(o.spin.x * theta * 1.7 + o.phase, o.spin.y * theta * 2.1, o.spin.z * theta * 1.3);
        q.setFromEuler(e);
        const s = (i === heroIndex && detached) ? 0.0001 : Math.max(0.0001, 1 - progress(r, 0.15, 0.7));
        m4.compose(v1, q, v2.set(s, s, s));
        balls.setMatrixAt(i, m4);
      }
      balls.instanceMatrix.needsUpdate = true;

      // Scie: tratti d'orbita dietro alcune palline, lunghi quanto la velocità.
      const trailK = smooth(progress(omega, 1.2, 6.5)) * (1 - progress(r, 0, 0.3));
      trails.visible = trailK > 0.01;
      if (trails.visible) {
        const step = 0.014 * omega;
        drawTrails(trailK, step, (k, j) => orbitPos(orbits[(k * 7) % 90], theta - j * step, j ? t - j * 0.01 : t, v1));
      }
    }

    // FASE 4 — la pallina scelta si stacca e avanza (numero ancora girato di lato)
    const heroOn = t >= SHOW.detach && r < 0;
    hero.visible = heroOn;
    const heroGlowMat = heroGlow.material as THREE.SpriteMaterial;
    heroGlow.visible = heroOn;
    if (heroOn) {
      const o = orbits[heroIndex];
      orbitPos(o, vortexAngle(SHOW.detach), SHOW.detach, heroStart).multiplyScalar(machine.scale.x);
      heroStart.applyEuler(machine.rotation);
      const k = easeInOutCubic(progress(t, SHOW.detach, SHOW.heroArrive));
      heroPos.lerpVectors(heroStart, heroEnd, k);
      heroPos.y += Math.sin(k * Math.PI) * 1.1;
      const tremble = smooth(progress(t, SHOW.heroArrive - 0.2, SHOW.reveal)) * 0.05;
      heroPos.x += Math.sin(t * 67) * tremble;
      heroPos.y += Math.sin(t * 53 + 1) * tremble;
      hero.position.copy(heroPos);
      const s = lerp(1, HERO_SCALE, easeInOutCubic(progress(t, SHOW.detach + 0.2, SHOW.heroArrive))) * (1 - 0.06 * smooth(progress(t, SHOW.reveal - 0.25, SHOW.reveal)));
      hero.scale.setScalar(s);
      // Dischi col numero rivolti ai lati: si intuisce, non si legge.
      hero.rotation.set(0.3 * Math.sin(t * 1.9), Math.PI / 2 + 0.38 * Math.sin(t * 2.6), 0.5 * Math.sin(t * 1.3));
      const heat = smooth(progress(t, SHOW.heroArrive - 0.4, SHOW.reveal));
      heroMat.emissiveIntensity = 0.12 + 1.3 * heat;
      heroGlow.position.copy(heroPos);
      heroGlow.scale.setScalar(s * BALL_R * 7 * (1 + 0.25 * heat));
      heroGlowMat.opacity = 0.35 + 0.55 * heat;
      heroLight.position.copy(heroPos).add(v1.set(0.5, 1.4, 1.6));
      heroLight.intensity = 40 * smooth(progress(t, SHOW.spotlight, SHOW.detach + 0.4));
    } else heroLight.intensity = r >= 0 ? 60 * Math.exp(-r * 3) : 0;
    // Occhio di bue sulla pallina scelta
    const spotK = window4(t, SHOW.spotlight, SHOW.spotlight + 0.35, SHOW.reveal - 0.05, SHOW.reveal + 0.15);
    spotBeam.visible = spotK > 0.01;
    if (spotBeam.visible) {
      const target = t >= SHOW.detach ? heroPos : orbitPos(orbits[heroIndex], theta, t, v1).applyEuler(machine.rotation);
      spotBeam.position.set(target.x * 0.6, 9.5, target.z * 0.6 + 1.5);
      spotBeam.lookAt(target);
      (spotBeam.material as THREE.ShaderMaterial).uniforms.uIntensity.value = 1.1 * spotK;
      (spotBeam.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
    }

    // FASE 5 — il numero
    const numberOn = r >= 0;
    numberRoot.visible = numberOn;
    if (numberOn) {
      const toFinale = easeInOutCubic(progress(t, SHOW.frameFormed - 0.1, SHOW.frameFormed + 0.8));
      const appear = easeOutBack(progress(r, 0.02, 0.75), 1.9);
      v1.set(0, 0.15, lerp(-2.5, 0, easeOutCubic(progress(r, 0, 0.8))));
      numberRoot.position.lerpVectors(v1, finalePose.numPos, toFinale);
      numberRoot.scale.setScalar(Math.max(0.001, lerp(0.15, 1, appear) * lerp(1, finalePose.numScale, toFinale)));
      numberRoot.rotation.set(
        0.25 * (1 - spring(r, 3.4, 8)) + 0.03 * Math.sin(t * 0.9),
        1.5 * (1 - spring(r, 2.6, 6.5)) + 0.07 * Math.sin(t * 0.75),
        0,
      );
      digitMeshes.forEach((m, i) => {
        const d = r - 0.08 * i;
        m.position.y = 0.35 * Math.exp(-Math.max(0, d) * 5) * Math.sin(Math.max(0, d) * 14);
      });
      numberFace.emissiveIntensity = 0.18 + 1.2 * Math.exp(-r * 3.5);
      (numberGlow.material as THREE.SpriteMaterial).opacity = (0.1 + 0.4 * Math.exp(-r * 2)) * (1 - 0.2 * toFinale);
      (numberShade.material as THREE.SpriteMaterial).opacity = 0.72 * smooth(progress(r, 0.25, 1.1));
    }
    const shockAt = heroEnd;
    ringOn(shock1, r, 0.4 + 17 * easeOutCubic(progress(r, 0, 1.05)), r >= 0 ? 0.9 * Math.pow(1 - progress(r, 0, 1.05), 1.6) : 0, shockAt);
    ringOn(shock2, r, 0.4 + 13 * easeOutCubic(progress(r, 0.1, 1.3)), 0.7 * Math.pow(1 - progress(r, 0.1, 1.3), 1.6) * (r > 0.1 ? 1 : 0), shockAt);

    // Scintille
    const frameM = (i: number) => smooth(progress(t, SHOW.finale + (sp.frame[i] / FRAME_SPARKS) * 0.9, SHOW.frameFormed + (sp.frame[i] / FRAME_SPARKS) * 0.9 - 0.4));
    let anySpark = false;
    for (let i = 0; i < SPARKS; i++) {
      const isFrame = sp.frame[i] >= 0;
      const isReveal = i >= COUNT_SPARKS * 3;
      let rr = t - sp.start[i];
      if (rr < 0 || (!isFrame && rr > sp.life[i])) { sparkAlpha[i] = 0; continue; }
      anySpark = true;
      if (isFrame) rr = Math.min(rr, SHOW.finale - SHOW.reveal + 0.5);
      const k = sp.drag[i];
      const f = (1 - Math.exp(-k * rr)) / k;
      const ox = isReveal ? heroEnd.x : 0;
      const oy = isReveal ? heroEnd.y : 0;
      const oz = isReveal ? heroEnd.z : 0.3;
      let x = ox + sp.v[i * 3] * f;
      let y = oy + sp.v[i * 3 + 1] * f - 0.45 * (rr - f);
      let z = oz + sp.v[i * 3 + 2] * f;
      let a = Math.pow(1 - Math.min(1, rr / sp.life[i]), 1.4) * Math.min(1, rr / 0.04);
      let size = sp.size[i];
      if (isFrame) {
        const fi = sp.frame[i];
        const m = frameM(i);
        a = Math.max(a, 0.18 + 0.2 * Math.sin(t * 3 + sp.seed[i]));
        if (m > 0) {
          const tw = 0.78 + 0.22 * Math.sin(t * 5 + sp.seed[i]);
          x = lerp(x, frameTargets[fi * 3] + Math.sin(t * 1.3 + sp.seed[i]) * 0.04, m);
          y = lerp(y, frameTargets[fi * 3 + 1] + Math.cos(t * 1.1 + sp.seed[i]) * 0.04, m);
          z = lerp(z, frameTargets[fi * 3 + 2], m);
          a = lerp(a, tw, m);
          size = lerp(size, 2.6 + Math.sin(sp.seed[i]) * 0.8, m);
        }
      }
      sparkPos[i * 3] = x;
      sparkPos[i * 3 + 1] = y;
      sparkPos[i * 3 + 2] = z;
      sparkAlpha[i] = a;
      sparkSize[i] = size;
    }
    sparks.visible = anySpark;
    if (anySpark) {
      sparkGeo.attributes.position.needsUpdate = true;
      sparkGeo.attributes.aAlpha.needsUpdate = true;
      sparkGeo.attributes.aSize.needsUpdate = true;
    }

    // Coriandoli: due cannoni ai lati in basso, poi caduta lenta ondeggiando.
    confetti.visible = r > 0;
    if (confetti.visible) {
      for (let i = 0; i < CONFETTI; i++) {
        const rr = Math.max(0, r - cf.delay[i]);
        const k = 1.9;
        const f = (1 - Math.exp(-k * rr)) / k;
        const term = 1.25;
        v1.set(
          cf.side[i] * viewHalf.w * 0.95 + cf.v[i * 3] * f + Math.sin(rr * 2.2 + cf.sway[i]) * 0.35 * smooth(progress(rr, 0.8, 2)),
          -viewHalf.h * 1.05 + cf.v[i * 3 + 1] * f - term * (rr - f),
          -1 + cf.v[i * 3 + 2] * f,
        );
        e.set(cf.spin[i * 3] * rr + cf.sway[i], cf.spin[i * 3 + 1] * rr, cf.spin[i * 3 + 2] * rr);
        q.setFromEuler(e);
        const s = rr > 0 ? 1 : 0.0001;
        m4.compose(v1, q, v2.set(s, s, s));
        confetti.setMatrixAt(i, m4);
      }
      confetti.instanceMatrix.needsUpdate = true;
    }

    // Camera: fotogrammi chiave + movimento cinematografico + scossa a "trauma".
    const keys = camKeys();
    let d = keys[keys.length - 1][1];
    let el = keys[keys.length - 1][2];
    for (let i = 0; i < keys.length - 1; i++) {
      if (t >= keys[i][0] && t < keys[i + 1][0]) {
        const k = smooth(progress(t, keys[i][0], keys[i + 1][0]));
        d = lerp(keys[i][1], keys[i + 1][1], k);
        el = lerp(keys[i][2], keys[i + 1][2], k);
        break;
      }
    }
    const vortexMove = window4(t, 7, 8, 13.6, 14.6);
    const az = 0.45 * Math.sin((t - 7) * 0.42) * vortexMove + 0.05 * Math.sin(t * 0.27);
    el += 0.07 * Math.sin((t - 7) * 0.31) * vortexMove;
    const roll = 0.035 * Math.sin((t - 7) * 0.7) * vortexMove;
    camTarget.set(0, 0, 0);
    if (heroOn) camTarget.lerp(heroPos, 0.45 * smooth(progress(t, SHOW.detach, SHOW.heroArrive)));
    if (r >= 0) camTarget.set(0, lerp(0.15, finalePose.numPos.y * 0.35 + finalePose.logoPos.y * 0.35, smooth(progress(t, SHOW.frameFormed, SHOW.frameFormed + 1))), 0);
    if (side && r >= 0) camTarget.y = 0.15;
    camera.position.set(camTarget.x + Math.sin(az) * Math.cos(el) * d, camTarget.y + Math.sin(el) * d, camTarget.z + Math.cos(az) * Math.cos(el) * d);
    camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    camera.lookAt(camTarget);
    const tr = cameraTrauma(t);
    const shake = tr * tr;
    if (shake > 0.0005) {
      camera.position.x += Math.sin(t * 41) * Math.sin(t * 17.3) * 0.32 * shake;
      camera.position.y += Math.sin(t * 37 + 1.3) * 0.26 * shake;
      camera.rotateZ(Math.sin(t * 29) * 0.03 * shake);
    }

    if (composer && bloom) {
      // Dopo l'esplosione il bagliore si ritira: il numero resta netto, oro su fondo scuro.
      const settle = r >= 0 ? smooth(progress(r, 0.5, 1.6)) : 0;
      bloom.strength = lerp(0.42 + 0.9 * Math.exp(-Math.max(0, r) * 3) * (r >= 0 ? 1 : 0), 0.08, settle) + 0.35 * countPulse;
      composer.render();
    } else renderer.render(scene, camera);
  };

  const pose = makePose();
  const faceQ = new THREE.Quaternion();
  const flatQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
  const logoPos = new THREE.Vector3();
  const coral = new THREE.Color('#ff6a55');
  const swirlAt = { x: 0, y: 0, z: 0 };

  const renderIdle = (t: number, gather = 0) => {
    const s = preshowAt(t);
    const g = smooth(gather);
    const L = lerp(s.light, 1.1, g);
    const pulse = s.pulse * (1 - g);
    const calm = 1 - g;
    arena.group.visible = true;

    backdropMat.uniforms.uLight.value = 0.75 * L;
    backdropMat.uniforms.uTime.value = t;
    backdropMat.uniforms.uWarm.value = 0.12 + 0.25 * s.energy + 0.3 * g;
    hemi.intensity = 0.16 + 0.42 * L;
    key.intensity = 0.25 + 1.75 * L * L;
    rim.intensity = 0.7 + 1.5 * L;
    scene.environmentIntensity = 0.12 + 0.5 * L;
    goldMetal.emissiveIntensity = 0.1 + 0.12 * L + 0.18 * pulse;
    const oa = (s.u / 40) * Math.PI * 6;
    orbitA.position.set(Math.cos(oa) * (R + 1.8), 1.9, Math.sin(oa) * (R + 1.8));
    orbitB.position.set(-Math.cos(oa) * (R + 1.8), -1.2, -Math.sin(oa) * (R + 1.8));
    orbitA.color.setHex(0x6fe39a).lerp(coral, s.coral);
    orbitA.intensity = 16 * L + 14 * s.coral * pulse;
    orbitB.intensity = 14 * L;

    // Riflettori: si accendono uno per battito, disegnano incroci lenti, convergono all'arrivo del numero.
    beams.forEach((beam, i) => {
      const sideX = beam.position.x < 0 ? 1 : -1;
      v1.set(
        sideX * (1.5 + 4.5 * Math.sin(s.u * 0.3142 + i * 1.1)) * (1 - 0.7 * s.heart),
        ARENA.floor,
        2.5 * Math.cos(s.u * 0.4712 + i * 2.1) + 1.5,
      );
      const on = beamOn(i, s.u);
      arena.pool(i, v1.x, v1.z, on * L * calm);
      v1.multiplyScalar(calm);
      beam.lookAt(v1);
      const mat = beam.material as THREE.ShaderMaterial;
      mat.uniforms.uIntensity.value = (0.24 + 0.16 * s.energy + 0.12 * pulse) * lerp(on, 1, g) * (high ? 1 : 1.25) + 0.55 * g;
      mat.uniforms.uTime.value = t;
    });
    dustMat.uniforms.uTime.value = t;
    dustMat.uniforms.uSwirl.value = s.theta * 0.05;
    dustMat.uniforms.uOpacity.value = (high ? 0.32 : 0.5) * (0.4 + 0.6 * L);

    // Il logo ufficiale: affiora girando nella navata, poi vola oltre la camera che avanza.
    const near = dist.idle + 6;
    const logoK = s.logo * (1 - smooth(Math.min(1, gather * 2.5)));
    medallion.visible = logoK > 0.004;
    logoPos.set(0, 0.95 + s.logoAway * 6.5, near);
    if (medallion.visible) {
      medallion.position.copy(logoPos);
      medallion.position.z = near - (1 - Math.min(1, s.logo + s.logoAway)) * 5;
      medallion.rotation.set(0.07 * Math.sin(s.u * 0.9) - s.logoAway * 0.9, -s.logoTurn * Math.PI * 0.62 + 0.2 * Math.sin((s.u - 5) * 0.62), 0);
      medallion.scale.setScalar(Math.max(0.001, 0.35 + 0.65 * smooth(logoK)) * (logoK < 0.2 ? logoK * 5 : 1));
    }
    const pass = (from: number, dur: number) => { const k = progress(s.u, from, from + dur); return k > 0 && k < 1 ? k : 0; };
    const k1 = pass(4.6, 1.5), k2 = pass(8.2, 1.4);
    const k = k1 || k2;
    sweep.uniforms.uSweepPos.value = lerp(-4.5, 5.5, k);
    sweep.uniforms.uSweepStrength.value = 0.4 * Math.sin(k * Math.PI) * calm;

    // La macchina
    countdownDigits.forEach(m => { m.visible = false; });
    machine.visible = true;
    machine.position.y = 0;
    machine.scale.setScalar(1);
    machine.rotation.set(0, 0, 0);
    const open = smooth(s.heart) * calm;
    (glass.material as THREE.MeshPhysicalMaterial).opacity = 0.03 * (1 - open) * calm;
    (rimGlass.material as THREE.ShaderMaterial).uniforms.uIntensity.value = (0.35 + 0.65 * L + 0.4 * pulse) * (1 - 0.85 * open);
    // Per il cuore gli anelli scendono e diventano il suo podio; con l'arrivo del numero si stringono.
    tintBalls(Math.round(open * 50) / 50);
    // Nel cuore i numeri guardano la sala: palline satinate, o il riflesso cancella un tratto e il 68 sembra 63.
    ballMat.clearcoat = lerp(1, 0.04, open);
    ballMat.roughness = lerp(0.3, 0.72, open);
    const spin = (s.u / 40) * Math.PI * 2;
    const wide = 1 - 0.5 * g;
    ringA.rotation.set(Math.PI / 2 + 0.16 * Math.sin(spin), 0, spin * 2);
    ringB.rotation.set(0.35 + g * 3, spin * 3, 0.2);
    ringC.rotation.set(-0.5, -spin * 2 - g * 4, 1.1);
    [ringA, ringB, ringC].forEach((ring, i) => {
      ring.scale.setScalar(wide * (1 + open * (0.28 * i - 0.2)));
      ring.position.y = -open * (3.75 + 0.12 * i);
      if (open > 0) ring.quaternion.slerp(flatQ, open);
    });
    const glowMat = machineGlow.material as THREE.SpriteMaterial;
    glowMat.color.copy(C.green).lerp(C.gold, Math.min(1, s.energy * 0.8 + g)).lerp(coral, s.coral * 0.75 * calm);
    glowMat.opacity = (0.08 + 0.12 * L + 0.1 * pulse) * (1 - 0.35 * s.energy) + 0.55 * g;
    machineGlow.scale.setScalar(R * (3.5 + 0.2 * pulse)); // non arriva al pavimento, che lo taglierebbe di netto
    ballMat.color.setScalar(0.45 + 0.5 * L);
    for (let i = 0; i < 90; i++) {
      ballPose(i, t, s, gather, pose);
      q.setFromEuler(e.set(pose.spinX, pose.spinY, 0, 'XYZ'));
      if (pose.face > 0) q.slerp(faceQ.setFromEuler(e.set(pose.pitch, pose.yaw, 0, 'YXZ')), pose.face);
      m4.compose(v1.set(pose.x, pose.y, pose.z), q, v2.setScalar(pose.scale));
      balls.setMatrixAt(i, m4);
    }
    e.order = 'XYZ';
    balls.instanceMatrix.needsUpdate = true;

    // Camera: un solo piano sequenza, dalla navata alla macchina e ritorno.
    const far = near + dist.logo * 1.25;
    const d = lerp(lerp(far, dist.idle * s.zoom, s.nave), dist.idle * 0.8, easeInOutCubic(gather));
    const az = s.azimuth * calm;
    const el = lerp(s.elevation, 0.04, g);
    camTarget.set(0, lerp(lerp(-0.35, -0.85, s.nave), 0, g), 0);
    camera.position.set(Math.sin(az) * Math.cos(el) * d, Math.max(ARENA.floor + 0.8, camTarget.y + Math.sin(el) * d), Math.cos(az) * Math.cos(el) * d);
    // In fondo alla navata lo sguardo resta orizzontale, così il logo è centrato.
    camTarget.y = lerp(camera.position.y - 0.02 * d, camTarget.y, Math.max(s.nave, g));
    camera.up.set(Math.sin(s.roll * calm), Math.cos(s.roll * calm), 0);
    camera.lookAt(camTarget);

    // Scie del vortice, quando accelera
    const trailK = smooth(progress(s.omega, 1.8, 4.6)) * (1 - s.heart) * (1 - s.globe) * calm;
    trails.visible = trailK > 0.01;
    if (trails.visible) drawTrails(trailK, 0.012 * s.omega, (n, j) => {
      const at = swirl((n * 7) % 90, s.theta - j * 0.012 * s.omega, t - j * 0.01, swirlAt);
      return v1.set(at.x, at.y, at.z);
    });

    hero.visible = heroGlow.visible = spotBeam.visible = numberRoot.visible = sparks.visible = confetti.visible = false;
    shock1.visible = shock2.visible = shock3.visible = false;
    heroLight.position.set(0, 0, 0.5);
    heroLight.intensity = 60 * g;

    machine.updateMatrix();
    arena.update(s, t, g, logoPos, machine.matrix, [ringA, ringB, ringC]);

    if (composer && bloom && bloomOn) {
      bloom.strength = 0.32 + 0.12 * pulse + 0.5 * g;
      composer.render();
    } else renderer.render(scene, camera);
  };

  const setPace = (scale: number, withBloom: boolean) => {
    if (!withBloom && bloomOn) { bloomOn = false; composer?.dispose(); composer = null; bloom = null; }
    if (scale !== renderScale) { renderScale = scale; resize(); }
  };

  const downgrade = () => {
    if (bloomOn) {
      bloomOn = false;
      composer?.dispose();
      composer = null;
      bloom = null;
      maxDpr = 1;
      resize();
      return true;
    }
    if (maxDpr > 0.75) {
      maxDpr = 0.75;
      resize();
      return true;
    }
    return false;
  };

  resize();
  // Tutte le cifre pronte subito: nessuna costruzione di geometrie quando arriva il numero.
  for (const ch of '0123456789') { digitGeo(ch); await new Promise(r => setTimeout(r, 0)); }
  setNumber(1);
  // Shader compilati prima dello show: niente scatti al primo fotogramma.
  for (const o of [medallion, machine, hero, numberRoot, confetti, spotBeam, trails, sparks, ...countdownDigits, shock1]) o.visible = true;
  try { await renderer.compileAsync(scene, camera); } catch { /* si compilano al primo uso */ }
  // Un fotogramma di ciascuna modalità, fuori scena: nessuna compilazione quando arriva il primo numero.
  render(SHOW.reveal + 0.3);
  render(0);
  renderIdle(27);

  return {
    quality,
    setNumber,
    shown,
    render,
    renderIdle,
    setPace,
    resize,
    downgrade,
    dispose() {
      composer?.dispose();
      disposables.forEach(d => d.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
