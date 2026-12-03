import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import gsap from 'gsap';

const ROSE_COLORS = [0xc9214c, 0xe0577c, 0xffd9de, 0xa8153d, 0xf2a7b8, 0xe74f72, 0xfff0f0];
const FLOWER_COUNT = 11;
const TOTAL_ROSES = FLOWER_COUNT + 1;
const PETALS_PER_ROSE = 30;
const SEED = 20251203;
const GOLDEN_ANGLE = 2.399963229728653;
const FLOWER_UP = new THREE.Vector3(0, 0, 1);

/* A seeded generator: the garden is arranged by hand but never reshuffles. */
function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* A petal is a real sheet: a narrow claw at the base, a broad blade, cupped
   across its width, curling forward along its length and reflexed at the tip. */
function petalGeometry() {
  const cols = 10;
  const rows = 18;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    const width = 0.42 * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.74)), 0.62);
    for (let i = 0; i <= cols; i++) {
      const u = i / cols;
      const across = 1 - Math.pow(u * 2 - 1, 2);
      const cup = -0.3 * Math.pow(v, 1.6) * across;
      const reflex = 0.3 * Math.pow(Math.max(0, v - 0.55) / 0.45, 2.1);
      const edge = 0.12 * across * Math.pow(v, 0.8);
      positions.push((u * 2 - 1) * width, v, cup + reflex + edge);
      uvs.push(u, v);
    }
  }

  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i;
      const b = a + 1;
      const c = a + cols + 1;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function leafGeometry() {
  const cols = 8;
  const rows = 14;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    const width = 0.24 * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.62)), 0.7);
    for (let i = 0; i <= cols; i++) {
      const u = i / cols;
      const across = 1 - Math.pow(u * 2 - 1, 2);
      const fold = -0.11 * across * Math.pow(v, 0.7);
      const curl = 0.16 * Math.pow(v, 2.2);
      positions.push((u * 2 - 1) * width, v, fold + curl);
      uvs.push(u, v);
    }
  }

  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i;
      const b = a + 1;
      const c = a + cols + 1;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function stemGeometry() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -2.15, 0),
    new THREE.Vector3(0.06, -1.5, 0.04),
    new THREE.Vector3(-0.05, -0.78, -0.04),
    new THREE.Vector3(0, 0, 0),
  ]);
  return new THREE.TubeGeometry(curve, 26, 0.026, 8, false);
}

function canvasTexture(canvas, srgb) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

/* The pale gradient, the veins and the faint mottling that turn a sheet of
   geometry into something that reads as soft and alive. */
function petalTextures() {
  const S = 256;
  const albedo = document.createElement('canvas');
  albedo.width = albedo.height = S;
  const a = albedo.getContext('2d');

  const base = a.createLinearGradient(0, 0, 0, S);
  base.addColorStop(0, '#fff8f5');
  base.addColorStop(0.5, '#ffeff3');
  base.addColorStop(1, '#f0ced9');
  a.fillStyle = base;
  a.fillRect(0, 0, S, S);

  a.strokeStyle = 'rgba(255,255,255,0.3)';
  a.lineWidth = 0.9;
  for (let i = 0; i < 26; i++) {
    const t = i / 25;
    a.beginPath();
    a.moveTo(S * (0.5 + (t - 0.5) * 0.05), S);
    a.bezierCurveTo(
      S * (0.5 + (t - 0.5) * 0.5), S * 0.68,
      S * (0.5 + (t - 0.5) * 0.9), S * 0.34,
      S * (0.5 + (t - 0.5) * 1.02), 0,
    );
    a.stroke();
  }

  for (let i = 0; i < 600; i++) {
    a.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`;
    a.beginPath();
    a.arc(Math.random() * S, Math.random() * S, Math.random() * 5 + 0.5, 0, Math.PI * 2);
    a.fill();
  }

  const edge = a.createLinearGradient(0, 0, 0, S);
  edge.addColorStop(0.55, 'rgba(120,40,60,0)');
  edge.addColorStop(1, 'rgba(110,32,54,0.18)');
  a.fillStyle = edge;
  a.fillRect(0, 0, S, S);

  const bump = document.createElement('canvas');
  bump.width = bump.height = S;
  const b = bump.getContext('2d');
  b.fillStyle = '#808080';
  b.fillRect(0, 0, S, S);
  b.strokeStyle = '#b4b4b4';
  b.lineWidth = 1.3;
  for (let i = 0; i < 26; i++) {
    const t = i / 25;
    b.beginPath();
    b.moveTo(S * (0.5 + (t - 0.5) * 0.05), S);
    b.bezierCurveTo(
      S * (0.5 + (t - 0.5) * 0.5), S * 0.68,
      S * (0.5 + (t - 0.5) * 0.9), S * 0.34,
      S * (0.5 + (t - 0.5) * 1.02), 0,
    );
    b.stroke();
  }

  return { map: canvasTexture(albedo, true), bump: canvasTexture(bump, false) };
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,245,248,0.95)');
  g.addColorStop(0.3, 'rgba(255,190,210,0.3)');
  g.addColorStop(1, 'rgba(255,130,165,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/* A studio painted into a canvas and prefiltered: a warm key, a pink rim and a
   dark floor. It is what turns flat plastic into a lit, reflective petal, and it
   costs no download at all. */
function studioEnvironment(renderer) {
  const W = 1024;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#f4d6cd');
  sky.addColorStop(0.35, '#6d3040');
  sky.addColorStop(0.62, '#2a1119');
  sky.addColorStop(1, '#0d070a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  const soft = (x, y, rx, ry, color) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  soft(W * 0.26, H * 0.22, 190, 150, 'rgba(255,246,236,0.95)');
  soft(W * 0.72, H * 0.3, 150, 110, 'rgba(255,178,200,0.55)');
  soft(W * 0.52, H * 0.08, 260, 90, 'rgba(255,225,232,0.5)');

  const texture = canvasTexture(canvas, true);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const env = pmrem.fromEquirectangular(texture).texture;
  texture.dispose();
  pmrem.dispose();
  return env;
}

/* One InstancedMesh per plant part: the whole garden becomes a handful of draw
   calls instead of three hundred and fifty, which is what a phone needs. */
function instanced(geo, mat, count) {
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return mesh;
}

export function createScene(canvas, { reducedMotion = false } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
  } catch (error) {
    return null;
  }

  const coarse = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 820;
  let tier = coarse ? 1 : 0;
  const dprFor = (t) => Math.min(window.devicePixelRatio || 1, t === 0 ? 2 : t === 1 ? 1.5 : 1.2);

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = !coarse;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x160b12, 0.011);

  let envMap = null;
  try {
    envMap = studioEnvironment(renderer);
    scene.environment = envMap;
  } catch (error) {
    envMap = null;
  }

  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 160);
  const cameraState = { y: 0, z: 10.5, baseZ: 10.5 };

  scene.add(new THREE.AmbientLight(0xffe4ee, 0.55));

  const key = new THREE.DirectionalLight(0xffd9bd, 1.9);
  key.position.set(4.5, 7.5, 7);
  key.castShadow = !coarse;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -8;
  key.shadow.camera.right = 8;
  key.shadow.camera.top = 8;
  key.shadow.camera.bottom = -8;
  key.shadow.bias = -0.0012;
  scene.add(key);

  const rim = new THREE.DirectionalLight(0xff8fb4, 1.35);
  rim.position.set(-5.5, 1.5, -5);
  scene.add(rim);

  const softFill = new THREE.DirectionalLight(0xffc9d6, 0.35);
  softFill.position.set(0, -3, 6);
  scene.add(softFill);

  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(0.8, 32, 32),
    new THREE.MeshBasicMaterial({ color: 0xffeff3 }),
  );
  moon.position.set(3.9, 5.2, -8);
  scene.add(moon);

  const haloTexture = glowTexture();
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: haloTexture,
    color: 0xffc6d9,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.6,
  }));
  halo.scale.set(5.5, 5.5, 1);
  halo.position.copy(moon.position);
  scene.add(halo);

  const starCount = 700;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const r = 24 + Math.random() * 32;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    starPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    starPos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th);
    starPos[i * 3 + 2] = r * Math.cos(ph);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0xffe9f0,
    size: 0.13,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
  }));
  scene.add(stars);

  const dustCount = 170;
  const dustPos = new Float32Array(dustCount * 3);
  const dustSpeed = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 18;
    dustPos[i * 3 + 1] = (Math.random() - 0.5) * 13;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 8;
    dustSpeed[i] = 0.1 + Math.random() * 0.35;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
    color: 0xffd9a8,
    size: 0.07,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  scene.add(dust);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(11, 48),
    new THREE.ShadowMaterial({ opacity: 0.2 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -2.3;
  ground.receiveShadow = true;
  scene.add(ground);

  const textures = petalTextures();

  const petalMat = new THREE.MeshPhysicalMaterial({
    map: textures.map,
    bumpMap: textures.bump,
    bumpScale: 0.012,
    color: 0xffffff,
    roughness: 0.62,
    metalness: 0,
    sheen: 1,
    sheenRoughness: 0.48,
    sheenColor: new THREE.Color(0xffc9d8),
    clearcoat: 0.16,
    clearcoatRoughness: 0.72,
    emissive: new THREE.Color(0x3d0817),
    emissiveIntensity: 0.07,
    envMapIntensity: 1.35,
    side: THREE.DoubleSide,
  });

  const leafMat = new THREE.MeshPhysicalMaterial({
    color: 0x2f6b4b,
    roughness: 0.55,
    metalness: 0,
    sheen: 0.55,
    sheenColor: new THREE.Color(0x9fd6b4),
    clearcoat: 0.3,
    envMapIntensity: 1.1,
    side: THREE.DoubleSide,
  });

  const sepalMat = new THREE.MeshPhysicalMaterial({
    color: 0x2b6042,
    roughness: 0.6,
    sheen: 0.4,
    sheenColor: new THREE.Color(0x8fc9a3),
    side: THREE.DoubleSide,
  });

  const stemMat = new THREE.MeshStandardMaterial({ color: 0x2d6046, roughness: 0.72 });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xffd98c,
    emissive: 0xc98a3c,
    emissiveIntensity: 0.35,
    roughness: 0.5,
  });
  const receptacleMat = new THREE.MeshStandardMaterial({ color: 0x2a5c40, roughness: 0.7 });

  const petalGeo = petalGeometry();
  const leafGeo = leafGeometry();

  const petals = instanced(petalGeo, petalMat, TOTAL_ROSES * PETALS_PER_ROSE);
  const leaves = instanced(leafGeo, leafMat, TOTAL_ROSES * 2);
  const sepals = instanced(leafGeo, sepalMat, TOTAL_ROSES * 5);
  const stems = instanced(stemGeometry(), stemMat, TOTAL_ROSES);
  const cores = instanced(new THREE.SphereGeometry(0.11, 14, 12), coreMat, TOTAL_ROSES);
  const receptacles = instanced(new THREE.SphereGeometry(0.17, 14, 12), receptacleMat, TOTAL_ROSES);

  scene.add(petals, leaves, sepals, stems, cores, receptacles);

  const roses = [];
  for (let r = 0; r < TOTAL_ROSES; r++) {
    roses.push({
      index: r,
      special: r === FLOWER_COUNT,
      visible: r !== FLOWER_COUNT,
      position: new THREE.Vector3(),
      scale: 1,
      open: r === FLOWER_COUNT ? 0.35 : 0.88,
      pulse: 0,
      bloomed: false,
      phase: r * 0.77,
    });
  }

  if (petals.instanceColor) petals.instanceColor.needsUpdate = true;

  // Local transforms, one per plant part, in each rose's own space.
  const petalBases = [];
  const leafBases = [];
  const sepalBases = [];
  const coreBases = [];
  const receptacleBases = [];

  for (let r = 0; r < TOTAL_ROSES; r++) {
    const rand = makeRng(SEED + r * 977);

    for (let i = 0; i < PETALS_PER_ROSE; i++) {
      const t = i / (PETALS_PER_ROSE - 1);
      const angle = i * GOLDEN_ANGLE + r * 0.41;
      const radius = 0.31 * Math.pow(1 - t, 1.25) + 0.008;
      const tilt = THREE.MathUtils.lerp(0.2, 1.3, Math.pow(t, 0.9)) + (rand() - 0.5) * 0.09;
      const size = THREE.MathUtils.lerp(1, 0.4, Math.pow(t, 0.75)) * (0.94 + rand() * 0.12);

      const aHat = new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0);
      const dir = new THREE.Vector3(
        aHat.x * Math.cos(tilt),
        aHat.y * Math.cos(tilt),
        Math.sin(tilt),
      ).normalize();

      const xAxis = new THREE.Vector3().crossVectors(dir, FLOWER_UP);
      if (xAxis.lengthSq() < 1e-6) xAxis.set(1, 0, 0);
      xAxis.normalize();
      const zAxis = new THREE.Vector3().crossVectors(xAxis, dir).normalize();

      const m = new THREE.Matrix4().makeBasis(xAxis, dir, zAxis);
      m.multiply(new THREE.Matrix4().makeRotationY((rand() - 0.5) * 0.62));
      m.scale(new THREE.Vector3(size, size * (0.9 + rand() * 0.2), size));

      const pos = aHat.clone().multiplyScalar(radius);
      pos.z = -0.19 + 0.36 * Math.pow(t, 1.15) + (rand() - 0.5) * 0.025;
      m.setPosition(pos);
      petalBases.push(m);

      const tint = new THREE.Color(ROSE_COLORS[r % ROSE_COLORS.length]);
      tint.lerp(new THREE.Color(0xffffff), rand() * 0.14);
      petals.setColorAt(r * PETALS_PER_ROSE + i, tint);
    }

    for (let k = 0; k < 2; k++) {
      const side = k === 0 ? 1 : -1;
      const m = new THREE.Matrix4();
      m.makeRotationFromEuler(new THREE.Euler(0.42, side * 0.7, side * 1.15));
      m.scale(new THREE.Vector3(1.05, 1.15, 1.05));
      m.setPosition(side * 0.05, side > 0 ? -1.15 : -1.55, 0.04);
      leafBases.push(m);
    }

    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + r;
      const m = new THREE.Matrix4();
      m.makeRotationFromEuler(new THREE.Euler(1.05, Math.PI * 0.5, -a));
      m.scale(new THREE.Vector3(0.34, 0.4, 0.34));
      m.setPosition(Math.cos(a) * 0.12, Math.sin(a) * 0.12, -0.16);
      sepalBases.push(m);
    }
    coreBases.push(new THREE.Matrix4().makeTranslation(0, 0, 0.11));
    receptacleBases.push(
      new THREE.Matrix4()
        .makeTranslation(0, 0, -0.2)
        .multiply(new THREE.Matrix4().makeScale(0.86, 0.86, 0.72)),
    );
  }
  if (petals.instanceColor) petals.instanceColor.needsUpdate = true;

  // A slow drift of petals that never lands on the same pixel twice.
  const fallingCount = coarse ? 34 : 52;
  const falling = new THREE.InstancedMesh(petalGeo, new THREE.MeshBasicMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.8,
  }), fallingCount);
  falling.frustumCulled = false;
  falling.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(falling);

  const fallingPieces = [];
  for (let i = 0; i < fallingCount; i++) {
    fallingPieces.push({
      pos: new THREE.Vector3(
        (Math.random() - 0.5) * 16,
        Math.random() * 10 - 3,
        (Math.random() - 0.5) * 6,
      ),
      rot: new THREE.Euler(Math.random() * 3, Math.random() * 3, Math.random() * 3),
      speed: 0.3 + Math.random() * 0.5,
      spin: (Math.random() - 0.5) * 1.2,
      size: 0.06 + Math.random() * 0.05,
    });
    falling.setColorAt(i, new THREE.Color(ROSE_COLORS[i % ROSE_COLORS.length]));
  }
  if (falling.instanceColor) falling.instanceColor.needsUpdate = true;

  let composer = null;
  let bloomPass = null;
  try {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth * 0.5, window.innerHeight * 0.5),
      reducedMotion ? 0.1 : 0.24,
      0.62,
      0.84,
    );
    composer.addPass(bloomPass);
  } catch (error) {
    composer = null;
  }

  function applyQuality() {
    renderer.setPixelRatio(dprFor(tier));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    if (composer) {
      composer.setPixelRatio(Math.min(renderer.getPixelRatio(), tier === 0 ? 2 : 1.5));
      composer.setSize(window.innerWidth, window.innerHeight);
    }
    if (bloomPass) bloomPass.enabled = tier < 2 && !reducedMotion;
  }

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const pointerTarget = { x: 0 };
  const clock = new THREE.Clock();
  const dummy = new THREE.Object3D();
  const tmpMatrix = new THREE.Matrix4();
  const tmpMatrix2 = new THREE.Matrix4();
  const projected = new THREE.Vector3();

  let frame = 0;
  let running = true;
  let celebration = 0;
  let groupOffsetY = 0;
  let opened = false;
  let sampledFrames = 0;
  let sampledTime = 0;
  let qualityChecked = false;

  const layout = { span: 8.6, baseY: -2.1, zScale: 1.5 };

  function layoutRoses(aspect) {
    const portrait = aspect < 0.85;
    layout.span = portrait ? 3.6 : 8.6;
    layout.baseY = portrait ? -1.95 : -2.1;
    layout.zScale = portrait ? 0.9 : 1.5;

    for (let r = 0; r < FLOWER_COUNT; r++) {
      const t = FLOWER_COUNT === 1 ? 0 : r / (FLOWER_COUNT - 1);
      const rose = roses[r];
      rose.position.set(
        (t - 0.5) * layout.span,
        layout.baseY + Math.sin(t * Math.PI) * 0.3 + (r % 3) * 0.05,
        Math.sin(t * Math.PI) * layout.zScale - 0.5,
      );
      rose.scale = (0.72 + Math.sin(t * Math.PI) * 0.22) * (portrait ? 0.94 : 1);
    }

    const special = roses[FLOWER_COUNT];
    special.position.set(0, layout.baseY + 0.05, 1.6);
    special.scale = 1.12;
  }

  function updateRoses(t) {
    for (let r = 0; r < TOTAL_ROSES; r++) {
      const rose = roses[r];

      const wind = Math.sin(t * 0.55 + rose.phase) * 0.045 + pointerTarget.x * 0.05;
      dummy.position.set(
        rose.position.x,
        rose.position.y + groupOffsetY + Math.sin(t * 0.7 + rose.phase) * 0.012,
        rose.position.z,
      );
      dummy.rotation.set(Math.cos(t * 0.42 + rose.phase) * 0.022, 0, wind);
      const breathe = 1 + Math.sin(t * 1.1 + rose.phase) * 0.006;
      const s = rose.visible ? rose.scale * rose.open * (1 + rose.pulse * 0.14) * breathe : 0;
      dummy.scale.setScalar(s);
      dummy.updateMatrix();

      const start = r * PETALS_PER_ROSE;
      for (let i = 0; i < PETALS_PER_ROSE; i++) {
        tmpMatrix.multiplyMatrices(dummy.matrix, petalBases[start + i]);
        petals.setMatrixAt(start + i, tmpMatrix);
      }

      for (let k = 0; k < 2; k++) {
        tmpMatrix.multiplyMatrices(dummy.matrix, leafBases[r * 2 + k]);
        leaves.setMatrixAt(r * 2 + k, tmpMatrix);
      }

      for (let k = 0; k < 5; k++) {
        tmpMatrix.multiplyMatrices(dummy.matrix, sepalBases[r * 5 + k]);
        sepals.setMatrixAt(r * 5 + k, tmpMatrix);
      }

      stems.setMatrixAt(r, dummy.matrix);

      tmpMatrix.multiplyMatrices(dummy.matrix, coreBases[r]);
      cores.setMatrixAt(r, tmpMatrix);

      tmpMatrix2.multiplyMatrices(dummy.matrix, receptacleBases[r]);
      receptacles.setMatrixAt(r, tmpMatrix2);
    }

    petals.instanceMatrix.needsUpdate = true;
    leaves.instanceMatrix.needsUpdate = true;
    sepals.instanceMatrix.needsUpdate = true;
    stems.instanceMatrix.needsUpdate = true;
    cores.instanceMatrix.needsUpdate = true;
    receptacles.instanceMatrix.needsUpdate = true;
  }

  function animate() {
    if (!running) return;
    frame = requestAnimationFrame(animate);

    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.getElapsedTime();

    if (!document.hidden) {
      if (!reducedMotion) {
        stars.rotation.y += dt * 0.008;
        dust.rotation.y += dt * 0.004;
        halo.material.opacity = 0.58 + Math.sin(t * 0.7) * 0.06 + celebration * 0.12;

        for (let i = 0; i < dustCount; i++) {
          dustPos[i * 3 + 1] += dustSpeed[i] * dt;
          if (dustPos[i * 3 + 1] > 6.5) dustPos[i * 3 + 1] = -6.5;
        }
        dustGeo.attributes.position.needsUpdate = true;
      }

      if (petals.visible) updateRoses(reducedMotion ? 0 : t);

      if (!reducedMotion) {
        for (let i = 0; i < fallingCount; i++) {
          const p = fallingPieces[i];
          p.pos.y -= p.speed * dt;
          p.rot.z += p.spin * dt;
          p.rot.x += p.spin * dt * 0.5;
          if (p.pos.y < -3.6) {
            p.pos.y = 7 + Math.random() * 3;
            p.pos.x = (Math.random() - 0.5) * 16;
          }
          dummy.position.copy(p.pos);
          dummy.rotation.copy(p.rot);
          dummy.scale.setScalar(p.size);
          dummy.updateMatrix();
          falling.setMatrixAt(i, dummy.matrix);
        }
        falling.instanceMatrix.needsUpdate = true;
      }

      camera.position.set(pointerTarget.x * 0.22, cameraState.y, cameraState.z);
      camera.lookAt(0, -0.25, 0);

      if (composer && bloomPass && bloomPass.enabled) composer.render();
      else renderer.render(scene, camera);
    }

    // Listen to the phone instead of arguing with it.
    if (!qualityChecked && !reducedMotion && t > 1.2) {
      sampledFrames += 1;
      sampledTime += dt;
      if (sampledFrames >= 90) {
        const avg = sampledTime / sampledFrames;
        qualityChecked = true;
        if (avg > 0.022 && tier < 2) {
          tier += 1;
          applyQuality();
        }
      }
    }
  }

  applyQuality();
  onResize();
  animate();

  function onPointerMove(event) {
    pointerTarget.x = (event.clientX / window.innerWidth - 0.5) * 2;
  }
  window.addEventListener('pointermove', onPointerMove, { passive: true });

  function onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // A narrow window means a phone: adopt the lighter tier instead of waiting.
    if (tier === 0 && (window.matchMedia('(pointer: coarse)').matches || w < 820)) tier = 1;
    applyQuality();
    layoutRoses(w / h);
    cameraState.baseZ = w / h < 0.85 ? 11.4 : 10.5;
    cameraState.z = cameraState.baseZ;
  }
  window.addEventListener('resize', onResize);

  function setScreen(id) {
    const showRoses = ['garden', 'gallery', 'letter', 'finale'].includes(id);
    petals.visible = showRoses;
    leaves.visible = showRoses;
    sepals.visible = showRoses;
    stems.visible = showRoses;
    cores.visible = showRoses;
    receptacles.visible = showRoses;
    falling.visible = showRoses;
    ground.visible = showRoses;

    const targetOffset = id === 'finale' ? -1 : 0;
    const offsetState = { y: groupOffsetY };
    gsap.to(offsetState, {
      y: targetOffset,
      duration: reducedMotion ? 0 : 1.4,
      ease: 'power2.inOut',
      onUpdate() {
        groupOffsetY = offsetState.y;
      },
    });

    if (showRoses && !opened && id === 'garden') {
      opened = true;
      gsap.to(roses.slice(0, FLOWER_COUNT), {
        open: 1,
        duration: reducedMotion ? 0 : 1.8,
        stagger: 0.1,
        ease: 'power2.out',
        delay: reducedMotion ? 0 : 0.4,
      });
    }

    const bz = cameraState.baseZ;
    const states = {
      intro: { y: 0, z: bz },
      garden: { y: -0.1, z: bz + 0.4 },
      gallery: { y: 0, z: bz + 1.0 },
      letter: { y: 0, z: bz + 1.4 },
      finale: { y: 0, z: bz - 0.6 },
    };
    const s = states[id] || states.intro;
    gsap.to(cameraState, {
      y: s.y,
      z: s.z,
      duration: reducedMotion ? 0 : 1.7,
      ease: 'power2.inOut',
    });
    if (id === 'finale') celebrate();
  }

  function pickRose(clientX, clientY) {
    if (!petals.visible) return -1;
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    const hits = raycaster.intersectObjects([petals, leaves, stems], false);
    for (const hit of hits) {
      if (hit.instanceId === undefined) continue;
      if (hit.object === petals) return Math.floor(hit.instanceId / PETALS_PER_ROSE);
      if (hit.object === leaves) return Math.floor(hit.instanceId / 2);
      if (hit.object === stems) return hit.instanceId;
    }

    // Fingers are not cursors: accept the nearest flower head within a thumb.
    const limit = Math.max(52, Math.min(rect.width, rect.height) * 0.11);
    let best = -1;
    let bestDistance = limit;
    for (let r = 0; r < TOTAL_ROSES; r++) {
      const rose = roses[r];
      if (!rose.visible) continue;
      projected.set(rose.position.x, rose.position.y + groupOffsetY, rose.position.z + 0.15);
      projected.project(camera);
      const sx = rect.left + (projected.x * 0.5 + 0.5) * rect.width;
      const sy = rect.top + (-projected.y * 0.5 + 0.5) * rect.height;
      const d = Math.hypot(sx - clientX, sy - clientY);
      if (d < bestDistance) {
        bestDistance = d;
        best = r;
      }
    }
    return best;
  }

  function bloomRose(index) {
    const rose = roses[index];
    if (!rose) return false;
    const duration = reducedMotion ? 0 : 0.55;
    gsap.killTweensOf(rose);
    gsap.fromTo(rose, { pulse: 0 }, {
      pulse: 1,
      duration,
      ease: 'back.out(2.4)',
      onComplete() {
        gsap.to(rose, { pulse: 0, duration: duration * 1.3, ease: 'power2.out' });
      },
    });
    if (!rose.bloomed) {
      rose.bloomed = true;
      gsap.to(rose, { open: 1, duration: reducedMotion ? 0 : 1.1, ease: 'power2.out' });
    }
    return true;
  }

  function revealSpecialRose() {
    const rose = roses[FLOWER_COUNT];
    rose.visible = true;
    rose.open = 0.35;
    gsap.to(rose, { open: 1, duration: reducedMotion ? 0 : 3.2, ease: 'power2.out' });
  }

  function celebrate() {
    celebration = 1;
    revealSpecialRose();
    if (bloomPass && !reducedMotion) {
      gsap.killTweensOf(bloomPass);
      gsap.fromTo(bloomPass, { strength: 0.24 }, {
        strength: 0.62,
        duration: 2.2,
        yoyo: true,
        repeat: -1,
      });
    }
  }

  function reset() {
    celebration = 0;
    opened = false;
    groupOffsetY = 0;
    roses.forEach((rose) => {
      rose.bloomed = false;
      rose.pulse = 0;
      rose.open = rose.special ? 0.35 : 0.88;
      rose.visible = !rose.special;
    });
    if (bloomPass) {
      gsap.killTweensOf(bloomPass);
      bloomPass.strength = 0.24;
    }
  }

  function dispose() {
    running = false;
    cancelAnimationFrame(frame);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('pointermove', onPointerMove);
    scene.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.material) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((m) => m.dispose());
      }
    });
    textures.map.dispose();
    textures.bump.dispose();
    haloTexture.dispose();
    if (envMap) envMap.dispose();
    if (composer) composer.dispose();
    renderer.dispose();
  }

  if (import.meta.env && import.meta.env.DEV) {
    window.__kamla = {
      renderer,
      scene,
      camera,
      get calls() {
        return renderer.info.render.calls;
      },
      get tier() {
        return tier;
      },
      get roses() {
        return roses.map((rose) => ({
          x: rose.position.x,
          y: rose.position.y + groupOffsetY,
          z: rose.position.z,
          visible: rose.visible,
        }));
      },
    };
  }

  return { setScreen, pickRose, bloomRose, revealSpecialRose, celebrate, reset, resize: onResize, dispose };
}
