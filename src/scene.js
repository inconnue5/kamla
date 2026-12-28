import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import gsap from 'gsap';
import { roseHead, rosePlant } from './rose.js';

const ROSE_COLORS = [0xc4122f, 0xe8436b, 0xffc2cf, 0xa30d2b, 0xf58aa4, 0xd92550, 0xfff0e4];
const FLOWER_COUNT = 11;
const TOTAL_ROSES = FLOWER_COUNT + 1;
const BUD = 0.3; // how open a rose is before she touches it
const SEED = 20251203;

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
    // Broad and round at the tip: a pointed blade reads as a lotus, not a rose.
    const width = 0.5 * Math.pow(v, 0.6) * Math.sqrt(1 - Math.pow(v, 5)) + 0.02 * (1 - v);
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

/* Dusk, from indigo down to a rose horizon. */
function skyTexture() {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#1b1434');
  g.addColorStop(0.45, '#451a40');
  g.addColorStop(0.8, '#7a2a4a');
  g.addColorStop(1, '#5a1c36');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 512);
  return canvasTexture(c, true);
}

function moonTexture() {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S / 2 - 3, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#fff1e2';
  ctx.fillRect(0, 0, S, S);
  const blot = (x, y, r, inner, outer, start = 0) => {
    const g = ctx.createRadialGradient(x, y, start, x, y, r);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
  };
  const rand = makeRng(SEED);
  for (let i = 0; i < 34; i++) {
    blot(rand() * S, rand() * S, 16 + rand() * 62, 'rgba(190,140,150,0.3)', 'rgba(190,140,150,0)');
  }
  blot(S / 2, S / 2, S / 2, 'rgba(150,90,120,0)', 'rgba(150,90,120,0.3)', S * 0.3);
  return canvasTexture(c, true);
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

export function createScene(canvas, { reducedMotion = false, finaleTextEnd = () => 0.7, gardenTextEnd = () => 0.3 } = {}) {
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
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = !coarse;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const sky = skyTexture();
  scene.background = sky;
  scene.fog = new THREE.FogExp2(0x451a40, 0.011);

  let envMap = null;
  try {
    envMap = studioEnvironment(renderer);
    scene.environment = envMap;
  } catch (error) {
    envMap = null;
  }

  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 160);
  const cameraState = { y: 0, z: 10.5, baseZ: 10.5 };

  scene.add(new THREE.AmbientLight(0xffdfe8, 0.35));

  const key = new THREE.DirectionalLight(0xffe2c8, 2.6);
  key.position.set(4.5, 7.5, 7);
  key.castShadow = !coarse;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -8;
  key.shadow.camera.right = 8;
  key.shadow.camera.top = 8;
  key.shadow.camera.bottom = -8;
  key.shadow.bias = -0.0012;
  scene.add(key);

  const rim = new THREE.DirectionalLight(0xff9ac0, 2.4);
  rim.position.set(-5.5, 1.5, -5);
  scene.add(rim);

  const softFill = new THREE.DirectionalLight(0xffc9d6, 0.35);
  softFill.position.set(0, -3, 6);
  scene.add(softFill);

  // A sprite, not a sphere: perspective stretches a sphere near the screen edge.
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTexture(), alphaTest: 0.01 }));
  moon.renderOrder = 1;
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
    map: haloTexture,
    size: 0.24,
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
    color: 0xffd08a,
    map: haloTexture,
    size: 0.2,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  scene.add(dust);

  const textures = petalTextures();

  const petalMat = new THREE.MeshPhysicalMaterial({
    map: textures.map,
    bumpMap: textures.bump,
    bumpScale: 0.5,
    vertexColors: true,
    roughness: 0.58,
    sheen: 0.7,
    sheenRoughness: 0.4,
    sheenColor: new THREE.Color(0xffa9be),
    envMapIntensity: 0.9,
    side: THREE.DoubleSide,
  });
  // The petals themselves unfold: each vertex travels from its place in the bud to
  // its place in the bloom. Thin lips also let the light behind them through.
  petalMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 budPosition;
        attribute vec3 budNormal;
        attribute float bloom;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(mix(budNormal, normal, bloom));')
      .replace('#include <begin_vertex>', 'vec3 transformed = mix(budPosition, position, bloom);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float facing = abs(dot(normalize(normal), normalize(vViewPosition)));
        totalEmissiveRadiance += diffuseColor.rgb * (0.07 + 0.42 * pow(1.0 - facing, 2.5));`);
  };

  const plantMat = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.5,
    clearcoat: 0.25,
    clearcoatRoughness: 0.5,
    side: THREE.DoubleSide,
  });

  const petalGeo = petalGeometry();
  const headGeo = coarse ? roseHead(480, 12) : roseHead(640, 14);
  const bloomAttribute = new THREE.InstancedBufferAttribute(new Float32Array(TOTAL_ROSES), 1);
  bloomAttribute.setUsage(THREE.DynamicDrawUsage);
  headGeo.setAttribute('bloom', bloomAttribute);

  const heads = instanced(headGeo, petalMat, TOTAL_ROSES);
  const plants = instanced(rosePlant(), plantMat, TOTAL_ROSES);
  heads.receiveShadow = plants.receiveShadow = !coarse;
  scene.add(heads, plants);

  const roses = [];
  const headBases = [];
  for (let r = 0; r < TOTAL_ROSES; r++) {
    const special = r === FLOWER_COUNT;
    const rand = makeRng(SEED + r * 977);
    roses.push({
      special,
      visible: !special,
      position: new THREE.Vector3(),
      scale: 1,
      open: 0,
      pulse: 0,
      bloomed: false,
      phase: r * 0.77,
      turn: rand() * 0.9 - 0.45,
    });
    // Each head nods towards her, never quite the same way.
    headBases.push(new THREE.Matrix4()
      .makeRotationFromEuler(new THREE.Euler(special ? -0.5 : -0.62 - rand() * 0.28, (rand() - 0.5) * 0.7, rand() * 6.28))
      .setPosition(0, 0.04, 0));
    heads.setColorAt(r, new THREE.Color(special ? 0xd81f48 : ROSE_COLORS[r % ROSE_COLORS.length]));
  }

  // A slow drift of petals that never lands on the same pixel twice.
  const fallingCount = coarse ? 34 : 52;
  const falling = new THREE.InstancedMesh(petalGeo, new THREE.MeshStandardMaterial({
    side: THREE.DoubleSide,
    roughness: 0.6,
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

  // Her reward for opening every rose: petals leave the flowers and gather into a
  // heart around the moon.
  const HEART_PETALS = coarse ? 150 : 210;
  const heart = { t: 0, on: false, x: 0, y: 0, size: 1 };
  const heartMesh = new THREE.InstancedMesh(petalGeo, new THREE.MeshStandardMaterial({
    side: THREE.DoubleSide,
    roughness: 0.5,
    emissive: 0x5a1026,
    emissiveIntensity: 0.6,
  }), HEART_PETALS);
  heartMesh.frustumCulled = false;
  heartMesh.visible = false;
  heartMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(heartMesh);
  const heartPetals = [];
  {
    const rand = makeRng(SEED + 5);
    const outline = new THREE.CatmullRomCurve3(Array.from({ length: 80 }, (_, i) => {
      const a = (i / 80) * Math.PI * 2;
      return new THREE.Vector3(
        16 * Math.sin(a) ** 3 / 17,
        (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a) + 2.5) / 17,
        0,
      );
    }), true);
    for (let i = 0; i < HEART_PETALS; i++) {
      const at = outline.getPointAt(i / HEART_PETALS); // evenly spaced along the line
      const spread = 1 + (rand() - 0.5) * 0.16;
      heartPetals.push({
        rose: i % FLOWER_COUNT,
        x: at.x * spread,
        y: at.y * spread,
        z: (rand() - 0.5) * 0.3,
        delay: rand() * 0.45,
        bend: (rand() - 0.5) * 2.4,
        rot: [rand() * 6.28, rand() * 6.28, rand() * 6.28],
        size: 0.75 + rand() * 0.5,
      });
      heartMesh.setColorAt(i, new THREE.Color(ROSE_COLORS[i % ROSE_COLORS.length]));
    }
  }

  function updateHeart(t) {
    const beat = 1 + 0.035 * Math.max(0, Math.sin(t * 2.6)) ** 3;
    heartPetals.forEach((p, i) => {
      const from = roses[p.rose].position;
      const k = THREE.MathUtils.smootherstep((heart.t - p.delay) / (1 - 0.45), 0, 1);
      const arc = Math.sin(k * Math.PI);
      dummy.position.set(
        THREE.MathUtils.lerp(from.x, heart.x + p.x * heart.size * beat, k) + arc * p.bend,
        THREE.MathUtils.lerp(from.y + garden.y, heart.y + p.y * heart.size * beat, k),
        THREE.MathUtils.lerp(from.z, p.z, k) + arc * 0.8,
      );
      const spin = (1 - k) * 5 + Math.sin(t * 0.8 + i) * 0.16;
      dummy.rotation.set(p.rot[0] + spin, p.rot[1] + spin * 0.6, p.rot[2]);
      dummy.scale.setScalar(Math.min(1, k * 6) * p.size * heart.size * 0.21);
      dummy.updateMatrix();
      heartMesh.setMatrixAt(i, dummy.matrix);
    });
    heartMesh.instanceMatrix.needsUpdate = true;
  }

  let composer = null;
  let bloomPass = null;
  try {
    composer = new EffectComposer(renderer);
    // The canvas antialias flag does not reach the composer's own buffers.
    composer.renderTarget1.samples = composer.renderTarget2.samples = 4;
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth * 0.5, window.innerHeight * 0.5),
      reducedMotion ? 0.1 : 0.24,
      0.62,
      0.84,
    );
    composer.addPass(bloomPass);
    // Without this the composer skips tone mapping and sRGB, and the scene goes black.
    composer.addPass(new OutputPass());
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
  const pointerTarget = { x: 0, y: 0 };
  const look = { x: 0, y: 0 };
  const timer = new THREE.Timer();
  const dummy = new THREE.Object3D();
  const tmpMatrix = new THREE.Matrix4();
  const projected = new THREE.Vector3();

  let frame = 0;
  let running = true;
  let celebration = 0;
  const garden = { y: 0 };
  let gardenTop = 0;
  let opened = false;
  let sampledFrames = 0;
  let sampledTime = 0;
  let qualityChecked = false;

  let currentScreen = 'intro';

  const HALF_FOV = Math.tan(THREE.MathUtils.degToRad(22.5));

  // Staggered beds, spaced so that every flower can be seen and touched.
  function layoutRoses(aspect) {
    const portrait = aspect < 0.85;
    const beds = portrait ? [4, 3, 4] : [5, 6];
    const widest = Math.max(...beds);
    const spacing = Math.min(portrait ? 1.5 : 2.1, (2 * HALF_FOV * cameraState.baseZ * aspect * 0.94) / widest);
    const bedGap = spacing * (portrait ? 0.98 : 0.8);

    let r = 0;
    beds.forEach((count, bed) => {
      for (let i = 0; i < count; i++, r++) {
        const rose = roses[r];
        const x = i - (count - 1) / 2;
        rose.position.set(
          x * spacing,
          -2.05 + (beds.length - 1 - bed) * bedGap + Math.cos(x * 0.6) * 0.18 + (r % 3) * 0.07,
          bed * 0.55 - 0.6,
        );
        rose.scale = (spacing / 2.15) * (0.92 + (r % 4) * 0.045);
      }
    });

    gardenTop = Math.max(...roses.slice(0, FLOWER_COUNT).map((rose) => rose.position.y + rose.scale * 1.32));
    const special = roses[FLOWER_COUNT];
    special.scale = portrait ? 0.78 : 0.95;
    special.position.set(0, gardenTop - special.scale * 1.6, 1.4);
  }

  // The moon opens the story behind her name, then steps aside.
  function placeMoon(duration) {
    if (heart.on && currentScreen === 'garden') {
      // Same spot on screen as the heart, but much further away.
      const far = (cameraState.baseZ + 0.4 + 8) / (cameraState.baseZ + 0.4);
      const y = (heart.y + heart.size * 0.2) * far;
      gsap.to(moon.position, { x: 0, y, duration, ease: 'power2.inOut', overwrite: true });
      gsap.to(moon.scale, { x: heart.size * far * 0.66, y: heart.size * far * 0.66, duration, ease: 'power2.inOut', overwrite: true });
      return;
    }
    const aspect = window.innerWidth / window.innerHeight;
    const intro = currentScreen === 'intro';
    const portrait = aspect < 0.85;
    const halfH = HALF_FOV * (cameraState.baseZ + 8);
    const x = intro ? 0 : (portrait ? -0.74 : -0.78) * halfH * aspect;
    const y = (intro ? 0.52 : portrait ? 0.86 : 0.62) * halfH;
    const size = intro ? 2.8 : portrait ? 0.67 : 1.52;
    gsap.to(moon.position, { x, y, duration, ease: 'power2.inOut', overwrite: true });
    gsap.to(moon.scale, { x: size, y: size, duration, ease: 'power2.inOut', overwrite: true });
  }

  function updateRoses(t) {
    for (let r = 0; r < TOTAL_ROSES; r++) {
      const rose = roses[r];

      const wind = Math.sin(t * 0.55 + rose.phase) * 0.045 + look.x * 0.05;
      dummy.position.set(
        rose.position.x,
        rose.position.y + garden.y + Math.sin(t * 0.7 + rose.phase) * 0.012,
        rose.position.z,
      );
      dummy.rotation.set(Math.cos(t * 0.42 + rose.phase) * 0.022, rose.turn, wind);
      const breathe = 1 + Math.sin(t * 1.1 + rose.phase) * 0.006;
      dummy.scale.setScalar(rose.visible ? rose.scale * (1 + rose.pulse * 0.1) * breathe : 0);
      dummy.updateMatrix();

      plants.setMatrixAt(r, dummy.matrix);
      heads.setMatrixAt(r, tmpMatrix.multiplyMatrices(dummy.matrix, headBases[r]));
      bloomAttribute.setX(r, rose.open);
    }
    plants.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    bloomAttribute.needsUpdate = true;
  }

  function animate() {
    if (!running) return;
    frame = requestAnimationFrame(animate);

    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    const t = timer.getElapsed();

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

      if (heads.visible) updateRoses(reducedMotion ? 0 : t);
      heartMesh.visible = heart.t > 0.001;
      if (heartMesh.visible) updateHeart(reducedMotion ? 0 : t);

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

      halo.position.copy(moon.position);
      halo.scale.setScalar(3.25 * moon.scale.x);
      look.x = THREE.MathUtils.damp(look.x, pointerTarget.x, 3, dt);
      look.y = THREE.MathUtils.damp(look.y, pointerTarget.y, 3, dt);
      const sway = reducedMotion ? 0 : 0.7;
      camera.position.set(look.x * sway, cameraState.y - look.y * sway * 0.5, cameraState.z);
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
    pointerTarget.y = (event.clientY / window.innerHeight - 0.5) * 2;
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
    cameraState.baseZ = w / h < 0.85 ? 11.4 : 10.5;
    layoutRoses(w / h);
    frameScreen(0);
  }
  window.addEventListener('resize', onResize);

  // Camera, moon and garden height for the current screen; a resize reuses it at 0s.
  function frameScreen(duration) {
    const [y, dz] = {
      intro: [0, 0], garden: [-0.1, 0.4], gallery: [0, 1], letter: [0, 1.4], finale: [0, 0.2],
    }[currentScreen];
    gsap.to(cameraState, { y, z: cameraState.baseZ + dz, duration, ease: 'power2.inOut', overwrite: true });
    // World height, at the flowers' depth, of a point on the screen (0 top, 1 bottom).
    // The camera looks slightly down.
    const worldY = (f) => (1 - 2 * f) * HALF_FOV * (cameraState.baseZ - 0.6) - 0.35;
    let sink = 0;
    // The garden sinks until its highest petal clears the last words.
    if (currentScreen === 'finale') sink = worldY(Math.min(finaleTextEnd(), 0.88)) - gardenTop;
    if (currentScreen === 'garden' && heart.on) {
      const top = gardenTextEnd() + 0.02;
      const bottom = Math.max(top + 0.24, 0.66);
      sink = worldY(bottom) - gardenTop;
      const room = worldY(top) - worldY(bottom);
      const wide = HALF_FOV * cameraState.baseZ * (window.innerWidth / window.innerHeight);
      heart.size = Math.min(room / 2.2, wide * 0.78);
      heart.y = (worldY(top) + worldY(bottom)) / 2;
    }
    gsap.to(garden, { y: Math.min(0, sink), duration, ease: 'power2.inOut', overwrite: true });
    placeMoon(duration);
  }

  function gatherHeart(t, duration) {
    gsap.to(heart, { t, duration: reducedMotion ? 0 : duration, ease: 'none', overwrite: true });
  }

  function showHeart() {
    if (heart.on) return;
    heart.on = true;
    frameScreen(reducedMotion ? 0 : 2.4);
    gatherHeart(1, 4.5);
  }

  function setScreen(id) {
    currentScreen = id;
    const showRoses = ['garden', 'gallery', 'letter', 'finale'].includes(id);
    heads.visible = showRoses;
    plants.visible = showRoses;
    falling.visible = showRoses && !reducedMotion;

    frameScreen(reducedMotion ? 0 : 1.6);
    if (heart.on) gatherHeart(id === 'garden' ? 1 : 0, id === 'garden' ? 3 : 0.6);

    if (showRoses && !opened && id === 'garden') {
      opened = true;
      // One tween per rose: a tap must be able to cancel just its own.
      roses.slice(0, FLOWER_COUNT).forEach((rose, i) => gsap.to(rose, {
        open: BUD,
        duration: reducedMotion ? 0 : 1.8,
        ease: 'power2.out',
        delay: reducedMotion ? 0 : 0.4 + i * 0.1,
      }));
    }

    if (id === 'finale') celebrate();
  }

  function pickRose(clientX, clientY) {
    if (!heads.visible) return -1;
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    // Instances move every frame, so a cached bounding sphere would go stale.
    heads.computeBoundingSphere();
    const hit = raycaster.intersectObject(heads, false)[0];
    if (hit) return hit.instanceId;

    return nearestRose(clientX, clientY);
  }

  // Cheap enough to run on every pointer move.
  function nearestRose(clientX, clientY) {
    if (!heads.visible) return -1;
    const rect = canvas.getBoundingClientRect();
    // Fingers are not cursors: accept the nearest flower head within a thumb.
    const limit = Math.max(52, Math.min(rect.width, rect.height) * 0.11);
    let best = -1;
    let bestDistance = limit;
    for (let r = 0; r < TOTAL_ROSES; r++) {
      const rose = roses[r];
      if (!rose.visible) continue;
      projected.set(rose.position.x, rose.position.y + garden.y, rose.position.z + 0.15);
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

  // A closed rose stirs now and then, asking to be touched.
  function invite() {
    const closed = roses.filter((rose) => rose.visible && !rose.bloomed);
    const rose = closed[Math.floor(Math.random() * closed.length)];
    if (!rose || reducedMotion) return;
    gsap.to(rose, { pulse: 0.8, open: BUD + 0.18, duration: 0.9, yoyo: true, repeat: 1, ease: 'sine.inOut' });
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
    rose.bloomed = true;
    // Always resume: a second tap has just killed the tween that was opening it.
    gsap.to(rose, { open: 1, duration: reducedMotion ? 0 : 2.2 * (1 - rose.open), ease: 'power2.out' });
    return true;
  }

  // For keyboards and screen readers: the next flower that has not been opened yet.
  function bloomNext() {
    const closed = roses.findIndex((rose) => rose.visible && !rose.bloomed);
    const index = closed < 0 ? 0 : closed;
    bloomRose(index);
    return index;
  }

  function revealSpecialRose() {
    const rose = roses[FLOWER_COUNT];
    rose.visible = true;
    rose.open = 0;
    gsap.to(rose, { open: 1, duration: reducedMotion ? 0 : 3.2, ease: 'power2.out' });
  }

  function celebrate() {
    celebration = 1;
    revealSpecialRose();
    roses.slice(0, FLOWER_COUNT).forEach((rose, i) => gsap.to(rose, {
      open: 1, duration: reducedMotion ? 0 : 3, delay: reducedMotion ? 0 : i * 0.12, ease: 'power2.inOut',
    }));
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
    garden.y = 0;
    gsap.killTweensOf(heart);
    heart.on = false;
    heart.t = 0;
    roses.forEach((rose) => {
      rose.bloomed = false;
      rose.pulse = 0;
      gsap.killTweensOf(rose);
      rose.open = 0;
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
    sky.dispose();
    moon.material.map.dispose();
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
          y: rose.position.y + garden.y,
          z: rose.position.z,
          visible: rose.visible,
          open: rose.open,
        }));
      },
    };
  }

  return { setScreen, pickRose, nearestRose, invite, bloomRose, bloomNext, showHeart,
    bloomedCount: () => roses.filter((rose) => rose.bloomed && !rose.special).length,
    reset, dispose };
}
