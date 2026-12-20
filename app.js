import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const YT_ID = 'jStNaVCW838'; // Andra & The Backbone - Sempurna

// Auto-detect mobile / low-end ("kentang") phones so WebGL stays smooth & cool
const IS_MOBILE = window.innerWidth <= 768 || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
const IS_LOW_END =
  IS_MOBILE ||
  (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) ||
  (navigator.deviceMemory && navigator.deviceMemory <= 4);
const FBM_OCTAVES = IS_LOW_END ? 3 : 5;
const SPHERE_SEG = IS_LOW_END ? 24 : 48;
const HERO_SEG = IS_LOW_END ? 32 : 64;
const HALO_SEG = IS_LOW_END ? 18 : 32;
const GALAXY_SCALE = IS_LOW_END ? 0.38 : 1.0;
const MAX_PR = IS_LOW_END ? 1.15 : Math.min(window.devicePixelRatio || 1, 2);

// Shared GLSL 3D Simplex-like value noise for realistic boiling Solar plasma
const GLSL_NOISE = `
  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float vnoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash31(i + vec3(0,0,0));
    float n100 = hash31(i + vec3(1,0,0));
    float n010 = hash31(i + vec3(0,1,0));
    float n110 = hash31(i + vec3(1,1,0));
    float n001 = hash31(i + vec3(0,0,1));
    float n101 = hash31(i + vec3(1,0,1));
    float n011 = hash31(i + vec3(0,1,1));
    float n111 = hash31(i + vec3(1,1,1));
    return mix(
      mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
      mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
      f.z
    );
  }
  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < ${FBM_OCTAVES}; i++) {
      v += a * vnoise(p);
      p = p * 2.07 + vec3(1.7, 9.2, 4.3);
      a *= 0.5;
    }
    return v;
  }
`;

function makeGlowSpriteTexture(stops) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(256, 256, 4, 256, 256, 256);
  for (const [offset, col] of stops) grad.addColorStop(offset, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);
  return new THREE.CanvasTexture(c);
}

// --- 1. Build Deep Space Three.js Scene (inspired by sanidhyy/space-portfolio) ---
const canvas = document.getElementById('webgl-sky');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !IS_LOW_END, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PR));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#030014');

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 520);
camera.position.set(0, 0, 20);

// Sun illuminates the NASA Moon realistically from upper-left!
scene.add(new THREE.AmbientLight('#7a88b8', 0.22));
const solarLight = new THREE.DirectionalLight('#fff2d2', 2.6);
solarLight.position.set(-18, 8, 10);
scene.add(solarLight);

// --- 2. Realistic Animated Astrophotography Starfield (2 GLSL draw calls) ---
// Weighted blackbody-inspired stellar colors (O/B blue-white, A/F white, G ivory, K amber, M soft orange)
function pickStarColor(isCore = false) {
  const r = Math.random();
  if (isCore) {
    if (r < 0.38) return new THREE.Color('#fff2dc'); // warm galactic core
    if (r < 0.70) return new THREE.Color('#ffdca8');
    if (r < 0.90) return new THREE.Color('#f7e8ff');
    return new THREE.Color('#d8e6ff');
  }
  if (r < 0.24) return new THREE.Color('#b8d4ff'); // B/A blue-white
  if (r < 0.56) return new THREE.Color('#f4f7ff'); // A/F crisp white
  if (r < 0.78) return new THREE.Color('#fff6e5'); // G ivory
  if (r < 0.93) return new THREE.Color('#ffd5a1'); // K pale gold
  return new THREE.Color('#ffb98a');               // M soft warm orange
}

const STAR_COUNT = IS_LOW_END ? 2600 : 7000;
const SHELL_END = Math.floor(STAR_COUNT * (3000 / 7000));
const MW_END = Math.floor(STAR_COUNT * (5500 / 7000));
const pos = new Float32Array(STAR_COUNT * 3);
const col = new Float32Array(STAR_COUNT * 3);
const siz = new Float32Array(STAR_COUNT);
const pha = new Float32Array(STAR_COUNT);
const spd = new Float32Array(STAR_COUNT);
const layerAttr = new Float32Array(STAR_COUNT); // 0 = deep shell, 1 = milky way, 2 = foreground fly-through

for (let i = 0; i < STAR_COUNT; i++) {
  const i3 = i * 3;
  // Power-law magnitude distribution: lots of tiny pinpoint stars, fewer bright ones
  const mag = Math.pow(Math.random(), 3.2);

  if (i < SHELL_END) {
    // Deep spherical star shell
    const u = Math.random();
    const v = Math.random();
    const theta = u * 2 * Math.PI;
    const phi = Math.acos(2 * v - 1);
    const r = 54 + Math.random() * 78;
    pos[i3] = r * Math.sin(phi) * Math.cos(theta);
    pos[i3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    pos[i3 + 2] = r * Math.cos(phi) - 18;
    siz[i] = 1.0 + mag * 4.4;
    const c = pickStarColor(false);
    col[i3] = c.r; col[i3 + 1] = c.g; col[i3 + 2] = c.b;
    layerAttr[i] = 0.0;
    spd[i] = 0.4 + Math.random() * 1.1;
  } else if (i < MW_END) {
    // Dense tilted Milky Way band with gaussian core clustering
    const x = (Math.random() - 0.5) * 140;
    const g1 = (Math.random() + Math.random() + Math.random()) / 3 - 0.5;
    const spread = g1 * (24 + Math.abs(x) * 0.14);
    const isNearCore = Math.abs(x) < 28 && Math.abs(spread) < 7;
    pos[i3] = x;
    pos[i3 + 1] = x * 0.44 + spread;
    pos[i3 + 2] = -60 + (Math.random() - 0.5) * 52;
    siz[i] = isNearCore ? (0.9 + mag * 3.8) : (0.85 + mag * 3.1);
    const c = pickStarColor(isNearCore);
    col[i3] = c.r; col[i3 + 1] = c.g; col[i3 + 2] = c.b;
    layerAttr[i] = 1.0;
    spd[i] = 0.6 + Math.random() * 1.4;
  } else {
    // Foreground corridor stars that wrap endlessly & glide past as you scroll
    pos[i3] = (Math.random() - 0.5) * 68;
    pos[i3 + 1] = (Math.random() - 0.5) * 56;
    pos[i3 + 2] = (Math.random() - 0.5) * 90;
    siz[i] = 1.2 + mag * 4.8;
    const c = pickStarColor(false);
    col[i3] = c.r; col[i3 + 1] = c.g; col[i3 + 2] = c.b;
    layerAttr[i] = 2.0;
    spd[i] = 0.9 + Math.random() * 2.2;
  }
  pha[i] = Math.random() * Math.PI * 20;
}

const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
starGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
starGeo.setAttribute('aSize', new THREE.BufferAttribute(siz, 1));
starGeo.setAttribute('aPhase', new THREE.BufferAttribute(pha, 1));
starGeo.setAttribute('aSpeed', new THREE.BufferAttribute(spd, 1));
starGeo.setAttribute('aLayer', new THREE.BufferAttribute(layerAttr, 1));

const starMat = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },
    uCamZ: { value: 20 },
    uVel: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, MAX_PR) }
  },
  vertexColors: true,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: `
    attribute float aSize;
    attribute float aPhase;
    attribute float aSpeed;
    attribute float aLayer;
    varying vec3 vColor;
    varying float vTwinkle;
    varying float vBright;
    uniform float uTime;
    uniform float uCamZ;
    uniform float uVel;
    uniform float uPixelRatio;

    void main() {
      vec3 p = position;

      // Noticeable alive forward drift + endless Z wrapping for foreground stars
      if (aLayer > 1.5) {
        float drift = uTime * (1.9 + aSpeed * 1.5);
        p.z = mod(p.z + drift - (uCamZ - 80.0), 90.0) + (uCamZ - 80.0);
        p.x += sin(uTime * 0.36 + aPhase) * 0.65;
        p.y += cos(uTime * 0.28 + aPhase * 0.7) * 0.5;
      }

      // Lively multi-frequency atmospheric scintillation (clearly visible on phone)
      float t1 = sin(uTime * (aSpeed * 1.65) + aPhase);
      float t2 = sin(uTime * (aSpeed * 3.4) + aPhase * 1.7);
      float t3 = sin(uTime * (aSpeed * 0.75) + aPhase * 0.3);
      float flick = 0.52 + 0.30 * t1 + 0.18 * t2 + 0.08 * t3;
      // Crisp sparkle burst on higher-magnitude stars
      float burst = smoothstep(0.82, 1.0, t1 * t2) * 0.95;
      vTwinkle = clamp(flick + burst, 0.18, 1.75);
      vBright = clamp((aSize - 1.0) / 4.2, 0.0, 1.0);

      // Slight cool/warm chromatic shimmer when twinkling strongly
      vec3 tint = mix(vec3(0.92, 0.96, 1.05), vec3(1.06, 0.97, 0.88), 0.5 + 0.5 * t2);
      vColor = color * mix(vec3(1.0), tint, 0.28 * vBright);

      vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
      float distScale = 46.0 / max(1.0, -mvPos.z);
      float velBoost = 1.0 + min(0.55, abs(uVel) * 0.9) * (aLayer > 1.5 ? 1.0 : 0.15);
      gl_PointSize = clamp(aSize * uPixelRatio * distScale * velBoost, 1.1, 22.0);
      gl_Position = projectionMatrix * mvPos;
    }
  `,
  fragmentShader: `
    varying vec3 vColor;
    varying float vTwinkle;
    varying float vBright;
    void main() {
      vec2 uv = gl_PointCoord - vec2(0.5);
      float d = length(uv);
      if (d > 0.5) discard;

      // Crisp pinpoint core + soft atmospheric bloom
      float core = exp(-d * d * 54.0);
      float halo = exp(-d * 6.5) * 0.52;

      // Subtle optical micro-cross on brighter stars only
      float spike = 0.0;
      if (vBright > 0.48) {
        float ax = exp(-abs(uv.y) * 28.0) * exp(-abs(uv.x) * 6.2);
        float ay = exp(-abs(uv.x) * 28.0) * exp(-abs(uv.y) * 6.2);
        spike = (ax + ay) * 0.36 * (vBright - 0.45);
      }

      float alpha = (core + halo + spike) * vTwinkle;
      vec3 col = vColor * (1.0 + core * 0.85);
      gl_FragColor = vec4(col, alpha);
    }
  `
});

const starField = new THREE.Points(starGeo, starMat);
scene.add(starField);

// Dedicated Hero Bright Stars with crisp 4-point diffraction spikes (Interstellar / JWST feel)
const HERO_COUNT = IS_LOW_END ? 48 : 110;
const hPos = new Float32Array(HERO_COUNT * 3);
const hCol = new Float32Array(HERO_COUNT * 3);
const hSize = new Float32Array(HERO_COUNT);
const hPhase = new Float32Array(HERO_COUNT);

for (let i = 0; i < HERO_COUNT; i++) {
  const i3 = i * 3;
  const theta = Math.random() * Math.PI * 2;
  const phi = Math.acos(2 * Math.random() - 1);
  const r = 42 + Math.random() * 52;
  hPos[i3] = r * Math.sin(phi) * Math.cos(theta);
  hPos[i3 + 1] = r * Math.sin(phi) * Math.sin(theta);
  hPos[i3 + 2] = r * Math.cos(phi) - 18;
  hSize[i] = 10.5 + Math.random() * 14.0;
  const c = pickStarColor(false);
  hCol[i3] = c.r; hCol[i3 + 1] = c.g; hCol[i3 + 2] = c.b;
  hPhase[i] = Math.random() * Math.PI * 20;
}

const heroGeo = new THREE.BufferGeometry();
heroGeo.setAttribute('position', new THREE.BufferAttribute(hPos, 3));
heroGeo.setAttribute('color', new THREE.BufferAttribute(hCol, 3));
heroGeo.setAttribute('aSize', new THREE.BufferAttribute(hSize, 1));
heroGeo.setAttribute('aPhase', new THREE.BufferAttribute(hPhase, 1));

const heroMat = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, MAX_PR) }
  },
  vertexColors: true,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: `
    attribute float aSize;
    attribute float aPhase;
    varying vec3 vColor;
    varying float vTwinkle;
    varying float vAngle;
    uniform float uTime;
    uniform float uPixelRatio;
    void main() {
      vColor = color;
      float s1 = sin(uTime * 1.15 + aPhase);
      float s2 = sin(uTime * 2.6 + aPhase * 1.9);
      vTwinkle = 0.72 + 0.22 * s1 + 0.14 * s2;
      vAngle = aPhase * 0.08 + uTime * 0.03;
      vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = clamp(aSize * uPixelRatio * (52.0 / max(1.0, -mvPos.z)) * (0.92 + 0.16 * vTwinkle), 8.0, 46.0);
      gl_Position = projectionMatrix * mvPos;
    }
  `,
  fragmentShader: `
    varying vec3 vColor;
    varying float vTwinkle;
    varying float vAngle;
    void main() {
      vec2 uv = gl_PointCoord - vec2(0.5);
      float d = length(uv);
      if (d > 0.5) discard;

      // Gently rotating diffraction spikes
      float ca = cos(vAngle), sa = sin(vAngle);
      vec2 ruv = vec2(ca * uv.x - sa * uv.y, sa * uv.x + ca * uv.y);

      float core = exp(-d * d * 120.0);
      float innerGlow = exp(-d * 10.0) * 0.65;
      float hSpike = exp(-abs(ruv.y) * 52.0) * exp(-abs(ruv.x) * 4.4);
      float vSpike = exp(-abs(ruv.x) * 52.0) * exp(-abs(ruv.y) * 4.4);
      float diag1 = exp(-abs(ruv.x - ruv.y) * 58.0) * exp(-d * 9.0) * 0.28;
      float diag2 = exp(-abs(ruv.x + ruv.y) * 58.0) * exp(-d * 9.0) * 0.28;

      float intensity = (core * 1.45 + innerGlow + (hSpike + vSpike) * 0.75 + diag1 + diag2) * vTwinkle;
      vec3 finalCol = mix(vColor, vec3(1.0), clamp(core * 1.15, 0.0, 1.0));
      gl_FragColor = vec4(finalCol, clamp(intensity, 0.0, 1.0));
    }
  `
});

const heroStars = new THREE.Points(heroGeo, heroMat);
scene.add(heroStars);

// Richer layered nebula dust clouds (deep violet, teal-blue, warm rose-amber core)
const nebViolet = makeGlowSpriteTexture([
  [0, 'rgba(112, 68, 240, 0.20)'],
  [0.35, 'rgba(58, 72, 182, 0.09)'],
  [1, 'rgba(0,0,0,0)']
]);
const nebWarm = makeGlowSpriteTexture([
  [0, 'rgba(232, 138, 92, 0.16)'],
  [0.38, 'rgba(148, 68, 128, 0.08)'],
  [1, 'rgba(0,0,0,0)']
]);
const nebTeal = makeGlowSpriteTexture([
  [0, 'rgba(56, 158, 208, 0.15)'],
  [0.4, 'rgba(34, 68, 132, 0.07)'],
  [1, 'rgba(0,0,0,0)']
]);
const nebConfigs = [
  { tex: nebViolet, x: -16, y: 10, z: -48, sx: 66, sy: 44 },
  { tex: nebWarm,   x: 12,  y: 4,  z: -54, sx: 62, sy: 38 },
  { tex: nebTeal,   x: -8,  y: -6, z: -42, sx: 58, sy: 36 },
  { tex: nebViolet, x: 18,  y: -9, z: -64, sx: 70, sy: 46 },
  { tex: nebWarm,   x: -14, y: 6,  z: -74, sx: 64, sy: 42 },
  { tex: nebTeal,   x: 6,   y: 12, z: -82, sx: 72, sy: 48 },
  { tex: nebViolet, x: -4,  y: -10,z: -92, sx: 78, sy: 50 },
  { tex: nebWarm,   x: 15,  y: 2,  z: -98, sx: 68, sy: 44 },
  { tex: nebTeal,   x: -18, y: -2, z: -108,sx: 74, sy: 46 }
];
for (const n of nebConfigs) {
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: n.tex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  sp.position.set(n.x, n.y, n.z);
  sp.scale.set(n.sx, n.sy, 1);
  scene.add(sp);
}

// --- 2b. REALISTIC 3D SPIRAL GALAXIES (procedural GLSL logarithmic arms) ---
const animatedGalaxies = [];
function createSpiralGalaxy({
  count = 1600,
  radius = 12,
  arms = 3,
  spin = 1.45,
  coreColor = '#fff0d2',
  midColor = '#a688ff',
  outerColor = '#4a7cff',
  thickness = 0.22,
  pointSize = 2.6,
  position = [0, 0, -50],
  rotation = [1.1, 0.2, 0.4],
  rotSpeed = 0.03
}) {
  count = Math.max(220, Math.round(count * GALAXY_SCALE));
  const gPos = new Float32Array(count * 3);
  const gCol = new Float32Array(count * 3);
  const gSiz = new Float32Array(count);

  const cCore = new THREE.Color(coreColor);
  const cMid = new THREE.Color(midColor);
  const cOut = new THREE.Color(outerColor);
  const tmp = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const isCore = i < count * 0.22;
    const r = isCore
      ? Math.pow(Math.random(), 2.2) * radius * 0.28
      : Math.pow(Math.random(), 1.35) * radius;
    const normR = r / radius;

    const branchAngle = ((i % arms) / arms) * Math.PI * 2;
    const spinAngle = r * spin * (1 / (radius * 0.22));
    const scatter = (Math.pow(Math.random(), 1.8) * (Math.random() < 0.5 ? 1 : -1)) * (0.28 + normR * 1.45) * (radius * 0.14);

    const x = Math.cos(branchAngle + spinAngle) * r + scatter;
    const z = Math.sin(branchAngle + spinAngle) * r + (Math.random() - 0.5) * radius * 0.14 * normR;
    const y = (Math.random() - 0.5) * radius * thickness * (isCore ? 0.9 : 1.0 - normR * 0.65);

    gPos[i3] = x;
    gPos[i3 + 1] = y;
    gPos[i3 + 2] = z;

    if (normR < 0.35) tmp.copy(cCore).lerp(cMid, normR / 0.35);
    else tmp.copy(cMid).lerp(cOut, (normR - 0.35) / 0.65);
    const bright = isCore ? 1.0 : 0.65 + Math.random() * 0.35;
    gCol[i3] = tmp.r * bright;
    gCol[i3 + 1] = tmp.g * bright;
    gCol[i3 + 2] = tmp.b * bright;
    gSiz[i] = isCore ? pointSize * (1.2 + Math.random() * 0.9) : pointSize * (0.55 + Math.random() * 1.15);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(gPos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(gCol, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(gSiz, 1));

  const mat = new THREE.ShaderMaterial({
    uniforms: { uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, MAX_PR) } },
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aSize;
      varying vec3 vColor;
      uniform float uPixelRatio;
      void main() {
        vColor = color;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * uPixelRatio * (52.0 / max(1.0, -mvPos.z)), 1.0, 14.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv);
        if (d > 0.5) discard;
        float glow = exp(-d * d * 24.0);
        gl_FragColor = vec4(vColor, glow * 0.85);
      }
    `
  });

  const points = new THREE.Points(geo, mat);
  const group = new THREE.Group();
  group.add(points);

  // Bright soft galactic bulge glow sprite
  const coreSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeGlowSpriteTexture([
        [0, coreColor],
        [0.18, midColor + '66'],
        [0.5, outerColor + '22'],
        [1, 'rgba(0,0,0,0)']
      ]),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.52
    })
  );
  coreSprite.scale.set(radius * 0.9, radius * 0.9, 1);
  group.add(coreSprite);

  group.position.set(...position);
  group.rotation.set(...rotation);
  scene.add(group);
  animatedGalaxies.push({ points, mat, rotSpeed });
  return group;
}

// 12 Spiral Galaxies widely scattered in 3D space (close & huge vs deep & tiny by camera POV)
const galaxySpecs = [
  // Near-ish hero Andromeda-style spiral (upper-center background)
  { count: 2200, radius: 14.5, arms: 2, spin: 1.85, coreColor: '#fff3d6', midColor: '#d99dff', outerColor: '#4c7dff', thickness: 0.16, pointSize: 2.9, position: [-6, 10, -48], rotation: [1.18, 0.28, -0.45], rotSpeed: 0.018 },
  // Distant tiny pinwheel upper-right
  { count: 900,  radius: 6.2,  arms: 3, spin: 1.55, coreColor: '#ffecd1', midColor: '#ff8ec8', outerColor: '#6d5cff', thickness: 0.20, pointSize: 2.2, position: [38, 22, -92], rotation: [0.95, -0.35, 0.6], rotSpeed: -0.025 },
  // Wide left-side cyan spiral you glide past
  { count: 1400, radius: 10.5, arms: 2, spin: 1.75, coreColor: '#e8f7ff', midColor: '#6cd2ff', outerColor: '#3658d9', thickness: 0.17, pointSize: 2.5, position: [-32, -8, -58], rotation: [1.32, 0.42, 0.25], rotSpeed: 0.022 },
  // Deep far amber-violet galaxy
  { count: 1100, radius: 8.8,  arms: 4, spin: 1.35, coreColor: '#fff4de', midColor: '#f5a96c', outerColor: '#8d48c4', thickness: 0.20, pointSize: 2.4, position: [24, -18, -118], rotation: [1.08, 0.2, -0.7], rotSpeed: -0.02 },
  // Closer violet-cyan edge-on galaxy passing right
  { count: 1500, radius: 11.0, arms: 2, spin: 1.95, coreColor: '#f5f0ff', midColor: '#a27bff', outerColor: '#38b2ff', thickness: 0.14, pointSize: 2.6, position: [28, 6, -78], rotation: [1.28, -0.22, 0.35], rotSpeed: 0.026 },
  // Very far tiny crimson-gold spiral
  { count: 800,  radius: 5.8,  arms: 3, spin: 1.6,  coreColor: '#ffebd6', midColor: '#ff9c78', outerColor: '#5c42b8', thickness: 0.22, pointSize: 2.0, position: [-42, 26, -152], rotation: [1.05, 0.18, -0.35], rotSpeed: 0.024 },
  // Mid-scroll deep background giant galaxy
  { count: 1800, radius: 16.0, arms: 2, spin: 1.7,  coreColor: '#fff6e3', midColor: '#8ad4ff', outerColor: '#6652e8', thickness: 0.15, pointSize: 2.8, position: [-14, -12, -138], rotation: [1.14, 0.3, -0.28], rotSpeed: 0.015 },
  // Tiny speck galaxy way far upper-center
  { count: 700,  radius: 4.5,  arms: 2, spin: 1.8,  coreColor: '#ffffff', midColor: '#b7ccff', outerColor: '#4c67c9', thickness: 0.18, pointSize: 1.9, position: [12, 30, -185], rotation: [0.85, 0.4, 0.2], rotSpeed: -0.02 },
  // Far right side rose-gold spiral
  { count: 1000, radius: 7.4,  arms: 3, spin: 1.45, coreColor: '#ffefd9', midColor: '#ff8fb8', outerColor: '#7a4de0', thickness: 0.20, pointSize: 2.3, position: [48, -6, -145], rotation: [1.22, -0.4, -0.5], rotSpeed: 0.022 },
  // Deep left horizon galaxy
  { count: 950,  radius: 8.0,  arms: 2, spin: 1.65, coreColor: '#e6f5ff', midColor: '#75b8ff', outerColor: '#3f3d99', thickness: 0.18, pointSize: 2.2, position: [-46, -24, -172], rotation: [1.1, 0.22, 0.65], rotSpeed: -0.018 },
  // Near end-of-journey soaring galaxy
  { count: 1600, radius: 13.0, arms: 3, spin: 1.75, coreColor: '#fff1d9', midColor: '#d094ff', outerColor: '#3d8bff', thickness: 0.16, pointSize: 2.7, position: [16, 12, -162], rotation: [1.25, 0.16, -0.4], rotSpeed: 0.02 },
  // Very distant backdrop galaxy
  { count: 900,  radius: 10.0, arms: 2, spin: 1.9,  coreColor: '#f7f2ff', midColor: '#90d8ff', outerColor: '#6d4aff', thickness: 0.16, pointSize: 2.2, position: [-6, 4, -215], rotation: [1.12, -0.2, 0.3], rotSpeed: 0.014 }
];
for (const g of galaxySpecs) createSpiralGalaxy(g);

// --- 2c. REALISTIC 3D PROCEDURAL PLANETS (GLSL FBM surfaces + directional sunlight + Fresnel rims) ---
const animatedPlanets = [];
function createProceduralPlanet({
  radius = 1.6,
  position = [0, 0, -25],
  colA = '#1c3b6e',
  colB = '#3b78b8',
  colC = '#eef6ff',
  rimColor = '#66b8ff',
  rimPower = 2.6,
  bandScale = 3.0,
  cloudMix = 0.4,
  rotSpeed = 0.06,
  hasRing = false,
  ringInner = 1.38,
  ringOuter = 2.35,
  ringColorA = '#d9c4a3',
  ringColorB = '#7a6352',
  ringTilt = [1.22, 0.25, 0.2]
}) {
  const group = new THREE.Group();
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColA: { value: new THREE.Color(colA) },
      uColB: { value: new THREE.Color(colB) },
      uColC: { value: new THREE.Color(colC) },
      uLightDir: { value: new THREE.Vector3(-0.78, 0.36, 0.5).normalize() },
      uBandScale: { value: bandScale },
      uCloudMix: { value: cloudMix },
      uRimColor: { value: new THREE.Color(rimColor) },
      uTime: { value: 0 }
    },
    vertexShader: `
      varying vec3 vPos;
      varying vec3 vNormalW;
      varying vec3 vView;
      void main() {
        vPos = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vView = normalize(cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColA;
      uniform vec3 uColB;
      uniform vec3 uColC;
      uniform vec3 uLightDir;
      uniform float uBandScale;
      uniform float uCloudMix;
      uniform vec3 uRimColor;
      uniform float uTime;
      varying vec3 vPos;
      varying vec3 vNormalW;
      varying vec3 vView;
      ${GLSL_NOISE}
      void main() {
        vec3 p = normalize(vPos);
        // Atmospheric bands warped with 3D FBM noise
        float warp = fbm(p * 2.8 + vec3(uTime * 0.015, 0.0, 0.0));
        float band = 0.5 + 0.5 * sin((p.y * uBandScale + warp * 1.6) * 3.14159);
        float detail = fbm(p * 4.5 + warp * 1.2);
        vec3 surf = mix(uColA, uColB, smoothstep(0.18, 0.82, band * 0.72 + detail * 0.45));
        float clouds = smoothstep(0.54, 0.82, fbm(p * 3.6 + vec3(-uTime * 0.025, uTime * 0.01, 0.4)));
        surf = mix(surf, uColC, clouds * uCloudMix);

        // Realistic terminator lighting + soft ambient starlight on dark side
        float diff = max(0.0, dot(vNormalW, uLightDir));
        float lit = 0.14 + 0.96 * pow(diff, 0.85);
        float fresnel = pow(1.0 - max(0.0, dot(vNormalW, vView)), 3.0);
        vec3 col = surf * lit + uRimColor * fresnel * (0.35 + 0.75 * diff);
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, SPHERE_SEG, SPHERE_SEG), mat);
  group.add(mesh);

  // Outer Fresnel atmospheric halo
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.09, HALO_SEG, HALO_SEG),
    new THREE.ShaderMaterial({
      uniforms: { uRimColor: { value: new THREE.Color(rimColor) }, uPower: { value: rimPower } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uRimColor;
        uniform float uPower;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          float i = pow(max(0.0, 0.65 - dot(vNormal, vView)), uPower);
          gl_FragColor = vec4(uRimColor, i * 0.85);
        }
      `
    })
  );
  group.add(halo);

  if (hasRing) {
    const rGeo = new THREE.RingGeometry(radius * ringInner, radius * ringOuter, 96);
    const rMat = new THREE.ShaderMaterial({
      uniforms: {
        uInner: { value: radius * ringInner },
        uOuter: { value: radius * ringOuter },
        uColA: { value: new THREE.Color(ringColorA) },
        uColB: { value: new THREE.Color(ringColorB) }
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec3 vLocal;
        void main() {
          vLocal = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uInner;
        uniform float uOuter;
        uniform vec3 uColA;
        uniform vec3 uColB;
        varying vec3 vLocal;
        void main() {
          float r = (length(vLocal.xy) - uInner) / max(0.001, uOuter - uInner);
          if (r < 0.0 || r > 1.0) discard;
          // Concentric ringlets + Cassini-style division gap
          float rings = 0.55 + 0.45 * sin(r * 62.0) * 0.6 + 0.25 * sin(r * 19.0);
          float cassini = 1.0 - smoothstep(0.56, 0.59, r) * (1.0 - smoothstep(0.64, 0.68, r)) * 0.88;
          float edgeFade = smoothstep(0.0, 0.08, r) * smoothstep(1.0, 0.88, r);
          vec3 col = mix(uColB, uColA, rings);
          // Subtle planet shadow behind right side
          float shadow = smoothstep(-0.3, 0.6, vLocal.x / max(0.001, uOuter) + 0.35);
          col *= mix(0.28, 1.0, shadow);
          gl_FragColor = vec4(col, clamp(rings * cassini * edgeFade * 0.76, 0.0, 0.85));
        }
      `
    });
    const ringMesh = new THREE.Mesh(rGeo, rMat);
    ringMesh.rotation.set(...ringTilt);
    group.add(ringMesh);
  }

  group.position.set(...position);
  scene.add(group);
  animatedPlanets.push({ group, mesh, mat, rotSpeed, baseY: position[1], phase: Math.random() * Math.PI * 2 });
  return group;
}

// 11 Planets widely scattered in 3D space (close fly-bys look huge, far ones look tiny by true POV)
// 1. Close Saturn / Interstellar-style Ringed Gas Giant (sweeps big past upper-right as you start scrolling)
const ringedGiant = createProceduralPlanet({
  radius: 2.35,
  position: [9.8, 2.2, -12],
  colA: '#6c543e', colB: '#d9bc8c', colC: '#f7e9cf',
  rimColor: '#ffdca8', bandScale: 5.5, cloudMix: 0.28,
  rotSpeed: 0.075, hasRing: true,
  ringInner: 1.38, ringOuter: 2.55,
  ringColorA: '#e8d5b2', ringColorB: '#856b53',
  ringTilt: [1.24, -0.32, 0.22]
});

// Tiny rocky moon orbiting the ringed giant
const orbitMoon = new THREE.Mesh(
  new THREE.SphereGeometry(0.28, 24, 24),
  new THREE.MeshStandardMaterial({ color: '#c4bfb8', roughness: 0.92, metalness: 0.05 })
);
ringedGiant.add(orbitMoon);

// 2. Tiny far silver-blue ice world upper-left opening sky
createProceduralPlanet({
  radius: 0.95,
  position: [-18.5, 11.2, -38],
  colA: '#1d3252', colB: '#5c8cb8', colC: '#edf7ff',
  rimColor: '#90d8ff', bandScale: 2.0, cloudMix: 0.55,
  rotSpeed: 0.09
});

// 3. Close Deep Ocean / Ice Exoplanet (sweeps big past lower-left)
createProceduralPlanet({
  radius: 2.4,
  position: [-10.2, -3.6, -28],
  colA: '#0b254f', colB: '#1f64ad', colC: '#e8f5ff',
  rimColor: '#6ad2ff', bandScale: 2.2, cloudMix: 0.62,
  rotSpeed: 0.085
});

// 4. Distant tiny dusty gold exoplanet far right
createProceduralPlanet({
  radius: 1.1,
  position: [26.0, -7.8, -56],
  colA: '#543b1e', colB: '#c99a54', colC: '#fff0cf',
  rimColor: '#ffd48a', bandScale: 4.0, cloudMix: 0.2,
  rotSpeed: 0.06
});

// 5. Close Rusty Terran / Mars-like World (sweeps past right mid-journey)
createProceduralPlanet({
  radius: 2.15,
  position: [11.2, -2.8, -46],
  colA: '#5c2614', colB: '#bd5a30', colC: '#f2ccb0',
  rimColor: '#ff9662', bandScale: 2.8, cloudMix: 0.22,
  rotSpeed: 0.065
});

// 6. Far violet exoplanet with thin ring tucked high left
createProceduralPlanet({
  radius: 1.25,
  position: [-24.5, 13.5, -72],
  colA: '#2b184a', colB: '#6d47a8', colC: '#e7d6ff',
  rimColor: '#b58cff', bandScale: 3.4, cloudMix: 0.35,
  rotSpeed: 0.05, hasRing: true,
  ringInner: 1.45, ringOuter: 2.15,
  ringColorA: '#cbb5ff', ringColorB: '#53387d',
  ringTilt: [1.05, -0.45, 0.3]
});

// 7. Huge Neptune-style Gas Giant (sweeps close on the left deep in scroll)
createProceduralPlanet({
  radius: 3.1,
  position: [-12.8, 3.4, -76],
  colA: '#13245e', colB: '#2a6bb8', colC: '#90e2ff',
  rimColor: '#64c6ff', bandScale: 4.8, cloudMix: 0.35,
  rotSpeed: 0.05
});

// 8. Tiny emerald-teal ocean speck far below-left
createProceduralPlanet({
  radius: 1.0,
  position: [-19.0, -14.0, -96],
  colA: '#0b383d', colB: '#248f8e', colC: '#d6fff9',
  rimColor: '#6effe7', bandScale: 2.5, cloudMix: 0.45,
  rotSpeed: 0.08
});

// 9. Medium-close Crimson/Amber Ringed Exoplanet (sweeps right)
createProceduralPlanet({
  radius: 2.5,
  position: [12.4, 4.2, -98],
  colA: '#4a1b2d', colB: '#b85046', colC: '#ffd1a8',
  rimColor: '#ff9472', bandScale: 3.6, cloudMix: 0.3,
  rotSpeed: 0.07, hasRing: true,
  ringInner: 1.42, ringOuter: 2.28,
  ringColorA: '#e0a496', ringColorB: '#6e3a42',
  ringTilt: [1.15, 0.38, -0.3]
});

// 10. Distant small frozen moon/world far right horizon
createProceduralPlanet({
  radius: 1.15,
  position: [28.0, 12.0, -124],
  colA: '#3a3e4d', colB: '#8992ad', colC: '#f2f6ff',
  rimColor: '#bdd2ff', bandScale: 2.2, cloudMix: 0.32,
  rotSpeed: 0.04
});

// 11. Grand twilight sapphire giant framing the end of the scroll
createProceduralPlanet({
  radius: 3.3,
  position: [-10.5, -2.5, -132],
  colA: '#0d1a3d', colB: '#2957a8', colC: '#a8d5ff',
  rimColor: '#75b8ff', bandScale: 5.2, cloudMix: 0.42,
  rotSpeed: 0.045, hasRing: true,
  ringInner: 1.4, ringOuter: 2.45,
  ringColorA: '#a6c8ff', ringColorB: '#38548c',
  ringTilt: [1.28, 0.2, -0.25]
});

// --- 3. REALISTIC 3D NASA MOON (1024px real NASA texture + bump craters + Fresnel rim glow) ---
const texLoader = new THREE.TextureLoader();
const moonMap = texLoader.load('assets/moon_1024.jpg');
moonMap.colorSpace = THREE.SRGBColorSpace;

const moonGroup = new THREE.Group();
const moonMesh = new THREE.Mesh(
  new THREE.SphereGeometry(3.2, HERO_SEG, HERO_SEG),
  new THREE.MeshStandardMaterial({
    map: moonMap,
    bumpMap: moonMap,
    bumpScale: 0.16,
    roughness: 0.94,
    metalness: 0.02
  })
);
moonGroup.add(moonMesh);

// Fresnel atmospheric silver rim around the Moon
const moonRim = new THREE.Mesh(
  new THREE.SphereGeometry(3.38, HALO_SEG, HALO_SEG),
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float intensity = pow(0.66 - dot(vNormal, vView), 2.8);
        gl_FragColor = vec4(0.84, 0.88, 1.0, max(0.0, intensity) * 0.72);
      }
    `
  })
);
moonGroup.add(moonRim);

const moonGlow = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: makeGlowSpriteTexture([
      [0, 'rgba(232, 236, 250, 0.34)'],
      [0.3, 'rgba(154, 174, 224, 0.12)'],
      [0.7, 'rgba(92, 108, 168, 0.03)'],
      [1, 'rgba(0,0,0,0)']
    ]),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  })
);
moonGlow.scale.set(17, 17, 1);
moonGroup.add(moonGlow);
scene.add(moonGroup);

// --- 4. REALISTIC 3D GLSL BOILING PLASMA SUN (FBM granulation + limb darkening + corona) ---
const sunGroup = new THREE.Group();
const sunUniforms = { uTime: { value: 0 } };
const sunMesh = new THREE.Mesh(
  new THREE.SphereGeometry(2.75, HERO_SEG, HERO_SEG),
  new THREE.ShaderMaterial({
    uniforms: sunUniforms,
    vertexShader: `
      varying vec3 vPos;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vPos = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vPos;
      varying vec3 vNormal;
      varying vec3 vView;
      ${GLSL_NOISE}
      void main() {
        vec3 p = normalize(vPos) * 3.1;
        float n1 = fbm(p + vec3(uTime * 0.08, -uTime * 0.05, uTime * 0.04));
        float n2 = fbm(p * 2.1 - vec3(uTime * 0.11, uTime * 0.07, -uTime * 0.06) + n1 * 0.8);
        float plasma = clamp(n1 * 0.55 + n2 * 0.55, 0.0, 1.0);

        // Solar palette: deep sunspot amber -> blazing orange -> gold -> white-hot granulation
        vec3 cDark = vec3(0.58, 0.15, 0.02);
        vec3 cMid  = vec3(0.96, 0.44, 0.08);
        vec3 cGold = vec3(1.00, 0.78, 0.28);
        vec3 cHot  = vec3(1.00, 0.97, 0.82);

        vec3 col = mix(cDark, cMid, smoothstep(0.18, 0.48, plasma));
        col = mix(col, cGold, smoothstep(0.45, 0.72, plasma));
        col = mix(col, cHot, smoothstep(0.72, 0.94, plasma));

        // Authentic limb darkening + bright glowing chromosphere edge
        float ndotv = max(0.0, dot(vNormal, vView));
        float limb = pow(1.0 - ndotv, 2.6);
        col = col * (0.72 + 0.45 * ndotv) + vec3(1.0, 0.55, 0.16) * limb * 0.95;

        gl_FragColor = vec4(col, 1.0);
      }
    `
  })
);
sunGroup.add(sunMesh);

// Volumetric Fresnel Corona shell
const sunCorona = new THREE.Mesh(
  new THREE.SphereGeometry(3.55, HALO_SEG, HALO_SEG),
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float rim = pow(0.68 - dot(vNormal, vView), 2.4);
        gl_FragColor = vec4(1.0, 0.62, 0.2, max(0.0, rim) * 1.15);
      }
    `
  })
);
sunGroup.add(sunCorona);

const sunGlow = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: makeGlowSpriteTexture([
      [0, 'rgba(255, 224, 152, 0.72)'],
      [0.2, 'rgba(248, 146, 56, 0.32)'],
      [0.52, 'rgba(204, 78, 32, 0.10)'],
      [1, 'rgba(0,0,0,0)']
    ]),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  })
);
sunGlow.scale.set(22, 22, 1);
sunGroup.add(sunGlow);
scene.add(sunGroup);

const MOON_DIST = 180;
const SUN_DIST = 190;
let celestialOffsetX = 24;
let celestialOffsetY = 34;

function placeCelestialsForViewport() {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  // Keep Moon & Sun cleanly separated high in the far background sky (no planet clipping)
  if (aspect < 0.75) {
    // Portrait Android phone: slightly higher & further apart so they never crowd or overlap
    celestialOffsetX = 21;
    celestialOffsetY = 38;
    moonGroup.scale.setScalar(3.3);
    sunGroup.scale.setScalar(3.35);
  } else if (aspect < 1.1) {
    celestialOffsetX = 34;
    celestialOffsetY = 36;
    moonGroup.scale.setScalar(4.4);
    sunGroup.scale.setScalar(4.45);
  } else {
    celestialOffsetX = 48;
    celestialOffsetY = 33;
    moonGroup.scale.setScalar(5.0);
    sunGroup.scale.setScalar(5.05);
  }
}
placeCelestialsForViewport();

// Luminous realistic shooting stars (tapered GLSL glowing head + fading ionized tail)
const shootingStars = [];
const meteorGeo = new THREE.PlaneGeometry(1, 1);
meteorGeo.translate(-0.5, 0, 0); // origin at bright head (x=0), tail stretches to x=-1

function makeMeteorMaterial(tintHex) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uOpacity: { value: 0 },
      uColor: { value: new THREE.Color(tintHex) }
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        // vUv.x: 1.0 at head, 0.0 at tail tip; vUv.y: 0.5 center line
        float along = pow(clamp(vUv.x, 0.0, 1.0), 1.9);
        float across = abs(vUv.y - 0.5) * 2.0;
        // Narrower glowing core along the streak + wider outer ionized aura
        float core = exp(-across * across * 26.0) * along;
        float glow = exp(-across * 4.6) * along * 0.45;
        // White-hot meteor head pinpoint
        float headDist = length(vec2((vUv.x - 0.96) * 5.0, (vUv.y - 0.5) * 2.0));
        float head = exp(-headDist * headDist * 14.0) * 1.4;
        float alpha = (core + glow + head) * uOpacity;
        vec3 col = mix(uColor, vec3(1.0, 0.99, 0.95), clamp(core * 0.8 + head, 0.0, 1.0));
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
      }
    `
  });
}

function spawnShootingStar() {
  const fromLeft = Math.random() > 0.3;
  const start = new THREE.Vector3(
    fromLeft ? -22 - Math.random() * 14 : 22 + Math.random() * 14,
    5 + Math.random() * 13,
    camera.position.z - (26 + Math.random() * 34)
  );
  const vx = fromLeft ? (0.86 + Math.random() * 0.25) : -(0.86 + Math.random() * 0.25);
  const vy = -(0.24 + Math.random() * 0.32);
  const dir = new THREE.Vector3(vx, vy, 0.04).normalize();
  const angle = Math.atan2(dir.y, dir.x);
  const len = 5.5 + Math.random() * 5.5;
  const thickness = 0.22 + Math.random() * 0.16;
  const tint = Math.random() > 0.35 ? '#fff2cf' : '#c9e4ff';

  const mat = makeMeteorMaterial(tint);
  const mesh = new THREE.Mesh(meteorGeo, mat);
  mesh.position.copy(start);
  mesh.rotation.z = angle;
  mesh.scale.set(len, thickness, 1);
  scene.add(mesh);

  shootingStars.push({
    mesh,
    mat,
    dir,
    speed: 22 + Math.random() * 14,
    life: 0,
    maxLife: 0.85 + Math.random() * 0.55
  });
}

const clock = new THREE.Clock();
let shootTimer = 1.4;
let camTargetZ = 20;
let camTargetX = 0;
let camTargetY = 0;
let prevCamZ = 20;
let smoothVel = 0;

let pageHidden = false;
document.addEventListener('visibilitychange', () => {
  pageHidden = document.hidden;
  if (!pageHidden) clock.getDelta();
});

function animate() {
  requestAnimationFrame(animate);
  if (pageHidden) return;
  const dt = Math.min(0.05, clock.getDelta());
  const t = clock.getElapsedTime();

  const bx = Math.sin(t * 0.32) * 0.65;
  const by = Math.cos(t * 0.24) * 0.42;
  camera.position.z += (camTargetZ - camera.position.z) * 0.07;
  camera.position.x += ((camTargetX + bx) - camera.position.x) * 0.07;
  camera.position.y += ((camTargetY + by) - camera.position.y) * 0.07;
  camera.lookAt(camera.position.x * 0.25, camera.position.y * 0.25 + 0.4, camera.position.z - 28);

  const instVel = (prevCamZ - camera.position.z) / Math.max(0.008, dt);
  prevCamZ = camera.position.z;
  smoothVel += (instVel - smoothVel) * 0.12;

  starMat.uniforms.uTime.value = t;
  starMat.uniforms.uCamZ.value = camera.position.z;
  starMat.uniforms.uVel.value = smoothVel * 0.08;
  heroMat.uniforms.uTime.value = t;

  starField.rotation.y = t * 0.022;
  starField.rotation.x = Math.sin(t * 0.08) * 0.032;
  heroStars.rotation.y = t * 0.028;
  heroStars.rotation.x = Math.sin(t * 0.08) * 0.032;

  sunUniforms.uTime.value = t * 2.2;
  moonMesh.rotation.y = t * 0.12;
  sunMesh.rotation.y = -t * 0.11;
  sunGlow.scale.setScalar(22 + Math.sin(t * 1.8) * 2.2);

  // Anchor Moon & Sun far behind ALL planets (180-190 units away) so nothing ever clips/penetrates them
  moonGroup.position.set(camera.position.x + celestialOffsetX, camera.position.y + celestialOffsetY, camera.position.z - MOON_DIST);
  sunGroup.position.set(camera.position.x - celestialOffsetX, camera.position.y + celestialOffsetY - 4, camera.position.z - SUN_DIST);

  // Animate spiral galaxies visibly
  for (const g of animatedGalaxies) {
    g.points.rotation.y = t * g.rotSpeed * 3.6;
  }

  // Animate 3D procedural planets + noticeable float + orbiting moon (outside ring radius 5.99!)
  for (const pl of animatedPlanets) {
    pl.mesh.rotation.y = t * pl.rotSpeed * 2.8;
    pl.mat.uniforms.uTime.value = t * 2.4;
    pl.group.position.y = pl.baseY + Math.sin(t * 0.72 + pl.phase) * 0.55;
  }
  orbitMoon.position.set(Math.cos(t * 0.95) * 6.9, Math.sin(t * 0.95) * 1.25, Math.sin(t * 0.95) * 6.9);

  shootTimer -= dt;
  if (shootTimer <= 0) {
    spawnShootingStar();
    // Frequent graceful double shooting star
    if (Math.random() < 0.44) setTimeout(spawnShootingStar, 220 + Math.random() * 240);
    shootTimer = 0.9 + Math.random() * 1.2;
  }
  for (let i = shootingStars.length - 1; i >= 0; i--) {
    const s = shootingStars[i];
    s.life += dt;
    s.mesh.position.addScaledVector(s.dir, dt * s.speed);
    const p = Math.min(1, s.life / s.maxLife);
    // Crisp bright fade-in, smooth long fade-out
    const env = p < 0.15 ? p / 0.15 : Math.pow(1 - (p - 0.15) / 0.85, 1.45);
    s.mat.uniforms.uOpacity.value = env * 0.95;
    if (s.life >= s.maxLife) {
      scene.remove(s.mesh);
      s.mat.dispose();
      shootingStars.splice(i, 1);
    }
  }

  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  const pr = Math.min(window.devicePixelRatio || 1, MAX_PR);
  renderer.setPixelRatio(pr);
  starMat.uniforms.uPixelRatio.value = pr;
  heroMat.uniforms.uPixelRatio.value = pr;
  for (const g of animatedGalaxies) g.mat.uniforms.uPixelRatio.value = pr;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  placeCelestialsForViewport();
});

// --- 5. GSAP ScrollTrigger ---
const progressFill = document.getElementById('progress-fill');
const scrollCue = document.getElementById('scroll-cue');

function initScrollAnimations() {
  if (!window.gsap || !window.ScrollTrigger) return;
  window.gsap.registerPlugin(window.ScrollTrigger);

  window.ScrollTrigger.create({
    trigger: '#journey',
    start: 'top top',
    end: 'bottom bottom',
    scrub: 1.1,
    onUpdate: (self) => {
      const p = self.progress;
      progressFill.style.width = `${(p * 100).toFixed(2)}%`;
      scrollCue.style.opacity = p > 0.04 ? '0' : '1';
      camTargetZ = 20 - p * 126;
      camTargetX = Math.sin(p * Math.PI * 3.0) * 4.6;
      camTargetY = Math.cos(p * Math.PI * 2.2) * 2.1;
    }
  });

  // 16 COMPLETELY UNIQUE scroll animations — no two scenes share the same motion!
  const scenes = Array.from(document.querySelectorAll('.scene'));
  const st = (trigger, start = 'top 92%', end = 'center 52%', scrub = 0.85) => ({
    trigger, start, end, scrub
  });

  const makeSceneAnim = (sec, from, to, extra = {}) => {
    const el = sec?.querySelector('.content-3d');
    if (!el) return;
    window.gsap.fromTo(el, from, {
      ...to,
      ease: extra.ease || 'power2.out',
      scrollTrigger: st(sec, extra.start, extra.end, extra.scrub)
    });
  };

  // 0. Text "aku minta maaf, sayang." — Focus blur rise
  makeSceneAnim(scenes[0],
    { opacity: 0, y: 58, filter: 'blur(12px)', scale: 0.94 },
    { opacity: 1, y: 0, filter: 'blur(0px)', scale: 1 }
  );

  // 1. Video 1 — 3D Left Door Swing Open
  if (scenes[1]) {
    const el = scenes[1].querySelector('.content-3d');
    if (el) {
      window.gsap.set(el, { transformOrigin: 'left center' });
      window.gsap.fromTo(el,
        { opacity: 0, x: -120, rotateY: -54, scale: 0.84 },
        { opacity: 1, x: 0, rotateY: 0, scale: 1, ease: 'power2.out', scrollTrigger: st(scenes[1]) }
      );
    }
  }

  // 2. Text "jujur aku malu sendiri..." — Slide from right + skew unwind
  makeSceneAnim(scenes[2],
    { opacity: 0, x: 130, skewX: -9 },
    { opacity: 1, x: 0, skewX: 0 }
  );

  // 3. Photo foto1 — Shooting-star diagonal glide from top-right
  makeSceneAnim(scenes[3],
    { opacity: 0, x: 190, y: -150, rotateZ: 24, scale: 0.62 },
    { opacity: 1, x: 0, y: 0, rotateZ: 1.5, scale: 1 },
    { ease: 'power3.out' }
  );

  // 4. Text "yang bikin salah..." — Deep zoom-out pull back into focus
  makeSceneAnim(scenes[4],
    { opacity: 0, scale: 1.42, filter: 'blur(10px)' },
    { opacity: 1, scale: 1, filter: 'blur(0px)' }
  );

  // 5. Video 2 — Top-hinge trapdoor 3D flip down
  if (scenes[5]) {
    const el = scenes[5].querySelector('.content-3d');
    if (el) {
      window.gsap.set(el, { transformOrigin: 'top center' });
      window.gsap.fromTo(el,
        { opacity: 0, y: -120, rotateX: -64, scale: 0.88 },
        { opacity: 1, y: 0, rotateX: 0, scale: 1, ease: 'power2.out', scrollTrigger: st(scenes[5]) }
      );
    }
  }

  // 6. Pair foto7 & foto8 — Opposing diagonal cross-converge
  if (scenes[6]) {
    const [a, b] = scenes[6].querySelectorAll('.pair-item');
    if (a) window.gsap.fromTo(a,
      { opacity: 0, x: -150, y: 120, rotateZ: -18, scale: 0.72 },
      { opacity: 1, x: 0, y: 0, rotateZ: 0, scale: 1, ease: 'power2.out', scrollTrigger: st(scenes[6]) }
    );
    if (b) window.gsap.fromTo(b,
      { opacity: 0, x: 150, y: -120, rotateZ: 18, scale: 0.72 },
      { opacity: 1, x: 0, y: 0, rotateZ: 0, scale: 1, ease: 'power2.out', scrollTrigger: st(scenes[6]) }
    );
  }

  // 7. Text "wajar banget..." — Soft pendulum swing up
  makeSceneAnim(scenes[7],
    { opacity: 0, y: 95, rotateZ: -8, rotateX: 30 },
    { opacity: 1, y: 0, rotateZ: 0, rotateX: 0 }
  );

  // 8. Photo foto2 — Full 3D Y-axis card flip reveal
  makeSceneAnim(scenes[8],
    { opacity: 0, rotateY: 168, scale: 0.72, z: -180 },
    { opacity: 1, rotateY: 0, scale: 1, z: 0 },
    { ease: 'power2.inOut', end: 'center 50%' }
  );

  // 9. Paper Scrap — Drifting sheet of paper landing on desk
  makeSceneAnim(scenes[9],
    { opacity: 0, y: -175, x: -70, rotateZ: -20, rotateX: 40, scale: 0.78 },
    { opacity: 1, y: 0, x: 0, rotateZ: -1.8, rotateX: 0, scale: 1 },
    { ease: 'power2.out', start: 'top 95%', end: 'center 50%' }
  );

  // 10. Video 3 — Right-side corkscrew orbit in
  makeSceneAnim(scenes[10],
    { opacity: 0, x: 160, rotateY: 50, rotateZ: 13, scale: 0.72 },
    { opacity: 1, x: 0, rotateY: 0, rotateZ: -1.5, scale: 1 }
  );

  // 11. Text "aku nggak mau cuma..." — Clean vertical clip-path wipe reveal
  makeSceneAnim(scenes[11],
    { opacity: 0, y: 40, clipPath: 'inset(100% 0% 0% 0%)' },
    { opacity: 1, y: 0, clipPath: 'inset(0% 0% 0% 0%)' }
  );

  // 12. Pair foto3 & foto4 — Stacked split-apart outward fan
  if (scenes[12]) {
    const [a, b] = scenes[12].querySelectorAll('.pair-item');
    if (a) window.gsap.fromTo(a,
      { opacity: 0, x: 88, scale: 0.65, rotateZ: 14 },
      { opacity: 1, x: 0, scale: 1, rotateZ: 0, ease: 'back.out(1.2)', scrollTrigger: st(scenes[12]) }
    );
    if (b) window.gsap.fromTo(b,
      { opacity: 0, x: -88, scale: 0.65, rotateZ: -14 },
      { opacity: 1, x: 0, scale: 1, rotateZ: 0, ease: 'back.out(1.2)', scrollTrigger: st(scenes[12]) }
    );
  }

  // 13. Video 4 — Rise from deep floor abyss (bottom pivot 3D)
  if (scenes[13]) {
    const el = scenes[13].querySelector('.content-3d');
    if (el) {
      window.gsap.set(el, { transformOrigin: 'bottom center' });
      window.gsap.fromTo(el,
        { opacity: 0, y: 155, z: -260, rotateX: 58, scale: 0.66 },
        { opacity: 1, y: 0, z: 0, rotateX: 0, scale: 1, ease: 'power3.out', scrollTrigger: st(scenes[13]) }
      );
    }
  }

  // 14. Pair foto5 & foto6 — Counter-spinning top/bottom orbit lock
  if (scenes[14]) {
    const [a, b] = scenes[14].querySelectorAll('.pair-item');
    if (a) window.gsap.fromTo(a,
      { opacity: 0, y: 155, rotateZ: -28, scale: 0.58 },
      { opacity: 1, y: 0, rotateZ: 0, scale: 1, ease: 'power2.out', scrollTrigger: st(scenes[14]) }
    );
    if (b) window.gsap.fromTo(b,
      { opacity: 0, y: -155, rotateZ: 28, scale: 0.58 },
      { opacity: 1, y: 0, rotateZ: 0, scale: 1, ease: 'power2.out', scrollTrigger: st(scenes[14]) }
    );
  }

  // 15. End — Slow soft unveil horizon rise
  makeSceneAnim(scenes[15],
    { opacity: 0, y: 60, scale: 0.85, filter: 'blur(7px)' },
    { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' },
    { start: 'top 90%', end: 'center 55%' }
  );
}

// --- 6. Music ---
const bgMusic = document.getElementById('bg-music');
const musicDock = document.getElementById('music-dock');
const musicToggle = document.getElementById('music-toggle');
const musicLabel = document.getElementById('music-label');
const ytWrap = document.getElementById('yt-wrap');
const ytPlayer = document.getElementById('yt-player');

let usingYoutube = false;
let ytLoaded = false;
let ytPlaying = false;

let hasLocalMp3 = false;
fetch('assets/sempurna.mp3', { method: 'HEAD' })
  .then((r) => { hasLocalMp3 = r.ok; })
  .catch(() => { hasLocalMp3 = false; });

function ytCmd(func) {
  ytPlayer.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args: [] }), '*');
}

function openYoutube() {
  usingYoutube = true;
  ytPlaying = true;
  if (!ytLoaded) {
    ytPlayer.src = `https://www.youtube.com/embed/${YT_ID}?autoplay=1&loop=1&playlist=${YT_ID}&rel=0&playsinline=1&enablejsapi=1`;
    ytLoaded = true;
  } else {
    ytCmd('unMute');
    ytCmd('playVideo');
  }
  ytWrap.classList.remove('hidden');
  musicToggle.classList.add('playing');
  musicLabel.textContent = 'Sempurna';
}

function startMusic() {
  // Trigger YouTube synchronously inside click gesture when no local MP3 exists
  if (!hasLocalMp3) {
    openYoutube();
    return;
  }
  bgMusic.volume = 0;
  bgMusic
    .play()
    .then(() => {
      musicToggle.classList.add('playing');
      let v = 0;
      const iv = setInterval(() => {
        v = Math.min(0.65, v + 0.04);
        bgMusic.volume = v;
        if (v >= 0.65) clearInterval(iv);
      }, 120);
    })
    .catch(openYoutube);
}

bgMusic.addEventListener('error', () => {
  if (!musicDock.classList.contains('hidden')) openYoutube();
});
musicToggle.addEventListener('click', () => {
  if (usingYoutube) {
    if (ytPlaying) {
      ytCmd('pauseVideo');
      ytPlaying = false;
      musicToggle.classList.remove('playing');
      musicLabel.textContent = 'Putar';
    } else {
      ytCmd('playVideo');
      ytPlaying = true;
      musicToggle.classList.add('playing');
      musicLabel.textContent = 'Sempurna';
    }
  } else if (bgMusic.paused) startMusic();
  else {
    bgMusic.pause();
    musicToggle.classList.remove('playing');
    musicLabel.textContent = 'Putar';
  }
});

// Enter
const opening = document.getElementById('opening');
const journey = document.getElementById('journey');
document.getElementById('btn-open').addEventListener('click', () => {
  musicDock.classList.remove('hidden');
  startMusic();
  opening.classList.add('leaving');
  setTimeout(() => {
    opening.classList.add('hidden');
    journey.classList.remove('hidden');
    window.scrollTo({ top: 0 });
    initScrollAnimations();
    window.ScrollTrigger?.refresh();
  }, 540);
});

// Play only the 1 GIF-mode video near the viewport (huge RAM/battery win on low-end Android)
const allVideos = Array.from(document.querySelectorAll('video'));
if ('IntersectionObserver' in window) {
  const vidObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const v = entry.target;
        if (entry.isIntersecting) v.play().catch(() => {});
        else v.pause();
      }
    },
    { rootMargin: '220px 0px' }
  );
  allVideos.forEach((v) => vidObserver.observe(v));
} else {
  allVideos.forEach((v) => v.play().catch(() => {}));
}

const lightbox = document.getElementById('lightbox');
const lightboxImg = document.getElementById('lightbox-img');
document.querySelectorAll('[data-lightbox]').forEach((el) => {
  el.addEventListener('click', () => {
    lightboxImg.src = el.getAttribute('data-lightbox');
    lightbox.classList.remove('hidden');
  });
});
document.getElementById('lightbox-close').addEventListener('click', () => lightbox.classList.add('hidden'));
lightbox.addEventListener('click', (e) => { if (e.target === lightbox) lightbox.classList.add('hidden'); });

const reply = document.getElementById('reply');
document.getElementById('btn-wait').addEventListener('click', () => {
  reply.textContent = 'nggak apa-apa, sayang. ambil waktu selama yang kamu butuh, aku tetap di sini.';
  reply.classList.remove('hidden');
});
document.getElementById('btn-talk').addEventListener('click', () => {
  reply.textContent = 'makasih ya udah mau baca. kapan pun kamu siap, kabari aku aja.';
  reply.classList.remove('hidden');
});
