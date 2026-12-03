import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import gsap from 'gsap';

const FLOWER_COUNT = 11;
const PETAL_COLORS = [0xf4749c, 0xffb3c6, 0xffe3e8, 0xdb4d77, 0xff9db4, 0xf7c8d4];

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,240,245,0.95)');
  g.addColorStop(0.25, 'rgba(255,180,205,0.32)');
  g.addColorStop(1, 'rgba(255,120,160,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function petalGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(.16, .06, .33, .24, .30, .54);
  shape.bezierCurveTo(.27, .76, .11, .90, 0, .96);
  shape.bezierCurveTo(-.11, .90, -.27, .76, -.30, .54);
  shape.bezierCurveTo(-.33, .24, -.16, .06, 0, 0);

  const geometry = new THREE.ShapeGeometry(shape, 18);
  const position = geometry.attributes.position;
  const colors = [];
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const t = THREE.MathUtils.clamp(y / .96, 0, 1);
    position.setZ(i, -.20 * t * t + .06 * Math.abs(x));
    const shade = .68 + .32 * t;
    colors.push(shade, shade * .96, shade * .98);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function leafGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(.12, .10, .20, .30, 0, .52);
  shape.bezierCurveTo(-.20, .30, -.12, .10, 0, 0);
  return new THREE.ShapeGeometry(shape, 12);
}

function makeFlower(index, shared) {
  const group = new THREE.Group();
  const color = PETAL_COLORS[index % PETAL_COLORS.length];

  const stemPoints = [
    new THREE.Vector3(0, -1.9, 0),
    new THREE.Vector3(.05, -1.2, .04),
    new THREE.Vector3(-.04, -.55, -.03),
    new THREE.Vector3(0, 0, 0),
  ];
  const curve = new THREE.CatmullRomCurve3(stemPoints);
  const stem = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 24, .022, 7, false),
    new THREE.MeshStandardMaterial({ color: 0x3e7f5a, roughness: .82 }),
  );
  group.add(stem);

  [-1, 1].forEach((side) => {
    const leaf = new THREE.Mesh(shared.leaf, new THREE.MeshStandardMaterial({
      color: side > 0 ? 0x468f63 : 0x397a54,
      roughness: .85,
      side: THREE.DoubleSide,
    }));
    leaf.scale.setScalar(side > 0 ? 1 : .82);
    leaf.position.set(side * .03, side > 0 ? -1.15 : -1.42, .02);
    leaf.rotation.set(.3, side > 0 ? -.5 : .5, side > 0 ? -.95 : .95);
    group.add(leaf);
  });

  const petalMaterial = new THREE.MeshStandardMaterial({
    color,
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: .62,
    metalness: 0,
    emissive: new THREE.Color(color),
    emissiveIntensity: .05,
  });

  const outerCount = 7;
  for (let i = 0; i < outerCount; i++) {
    const petal = new THREE.Mesh(shared.petal, petalMaterial);
    petal.rotation.z = (i / outerCount) * Math.PI * 2 + index * .13;
    petal.scale.setScalar(.62);
    petal.position.z = -.06;
    group.add(petal);
  }
  const innerCount = 5;
  for (let i = 0; i < innerCount; i++) {
    const petal = new THREE.Mesh(shared.petal, petalMaterial);
    petal.rotation.z = (i / innerCount) * Math.PI * 2 + .42 + index * .13;
    petal.scale.setScalar(.42);
    petal.position.z = .09;
    group.add(petal);
  }

  const center = new THREE.Mesh(
    new THREE.SphereGeometry(.12, 18, 14),
    new THREE.MeshStandardMaterial({ color: 0xffcf72, emissive: 0xd98b2b, emissiveIntensity: .35, roughness: .45 }),
  );
  center.position.z = .13;
  group.add(center);

  const stamenGeo = new THREE.CylinderGeometry(.004, .004, .17, 5);
  const stamenTipGeo = new THREE.SphereGeometry(.018, 7, 6);
  const stamenMat = new THREE.MeshStandardMaterial({ color: 0xffd98a, emissive: 0xc98a3c, emissiveIntensity: .3 });
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    const stamen = new THREE.Group();
    const rod = new THREE.Mesh(stamenGeo, stamenMat);
    rod.position.y = .085;
    const tip = new THREE.Mesh(stamenTipGeo, stamenMat);
    tip.position.y = .18;
    stamen.add(rod, tip);
    stamen.rotation.z = Math.cos(angle) * .55;
    stamen.rotation.x = Math.sin(angle) * .55;
    stamen.position.z = .13;
    group.add(stamen);
  }

  return { group, phase: index * .83 };
}

export function createScene(canvas, { reducedMotion = false } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  } catch (error) {
    return null;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, .1, 140);
  const cameraState = { x: 0, y: 0, z: 10 };

  scene.add(new THREE.AmbientLight(0xffe6ee, 1.4));
  const key = new THREE.PointLight(0xffd6ae, 65, 45);
  key.position.set(3, 5, 7);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xff9fc0, 1.5);
  rim.position.set(-5, 2, -4);
  scene.add(rim);

  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(.88, 48, 48),
    new THREE.MeshBasicMaterial({ color: 0xffeef3 }),
  );
  moon.position.set(3.9, 5.2, -7);
  scene.add(moon);

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: 0xffc4d8, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, opacity: .72,
  }));
  halo.scale.set(6, 6, 1);
  halo.position.copy(moon.position);
  scene.add(halo);

  const starCount = 1000;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const r = 20 + Math.random() * 34;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    starPositions[i * 3 + 2] = r * Math.cos(phi);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0xffe9f0, size: .14, transparent: true, opacity: .8, depthWrite: false,
  }));
  scene.add(stars);

  const dustCount = 300;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustSpeed = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3] = (Math.random() - .5) * 18;
    dustPositions[i * 3 + 1] = (Math.random() - .5) * 13;
    dustPositions[i * 3 + 2] = (Math.random() - .5) * 9;
    dustSpeed[i] = .12 + Math.random() * .45;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
    color: 0xffd9a8, size: .075, transparent: true, opacity: .65,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  scene.add(dust);

  const shared = { petal: petalGeometry(), leaf: leafGeometry() };
  const flowerGroup = new THREE.Group();
  const flowers = [];
  for (let i = 0; i < FLOWER_COUNT; i++) {
    const flower = makeFlower(i, shared);
    const t = i / (FLOWER_COUNT - 1);
    flower.group.position.set(
      (t - .5) * 8.4,
      -2.15 + Math.sin(t * Math.PI) * .42 + (i % 3) * .07,
      Math.sin(t * Math.PI) * 1.3 - .4,
    );
    flower.group.scale.setScalar(.78 + Math.sin(t * Math.PI) * .2);
    flowerGroup.add(flower.group);
    flowers.push(flower);
  }
  scene.add(flowerGroup);

  let composer = null;
  let bloomPass = null;
  try {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      reducedMotion ? .16 : .5, .5, .68,
    );
    composer.addPass(bloomPass);
  } catch (error) {
    composer = null;
  }

  const clock = new THREE.Clock();
  let frame = 0;
  let running = true;

  function animate() {
    if (!running) return;
    frame = requestAnimationFrame(animate);
    const t = clock.getElapsedTime();
    const delta = Math.min(clock.getDelta(), .05);

    if (!reducedMotion) {
      stars.rotation.y += delta * .012;
      stars.rotation.x += delta * .003;
      halo.material.opacity = .66 + Math.sin(t * .7) * .08;
      flowers.forEach((f) => {
        f.group.rotation.z = Math.sin(t * .65 + f.phase) * .045;
        f.group.rotation.x = Math.cos(t * .5 + f.phase) * .025;
      });
      for (let i = 0; i < dustCount; i++) {
        dustPositions[i * 3 + 1] += dustSpeed[i] * delta;
        if (dustPositions[i * 3 + 1] > 6.5) dustPositions[i * 3 + 1] = -6.5;
      }
      dustGeo.attributes.position.needsUpdate = true;
    }

    camera.position.set(cameraState.x, cameraState.y, cameraState.z);
    camera.lookAt(0, 0, 0);
    if (composer) composer.render();
    else renderer.render(scene, camera);
  }
  animate();

  function onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    if (composer) composer.setSize(w, h);
  }
  window.addEventListener('resize', onResize);

  function setScreen(id) {
    const showFlowers = id === 'garden' || id === 'final';
    flowerGroup.visible = showFlowers;
    flowerGroup.position.y = id === 'final' ? -1.05 : 0;
    const states = {
      intro: { y: 0, z: 10 },
      universe: { y: .4, z: 13 },
      memories: { y: 0, z: 11.5 },
      garden: { y: -.1, z: 10.5 },
      letter: { y: 0, z: 12 },
      final: { y: 0, z: 10 },
    };
    const s = states[id] || states.intro;
    gsap.to(cameraState, { y: s.y, z: s.z, duration: reducedMotion ? 0 : 1.6, ease: 'power2.inOut' });
    if (id === 'final' && bloomPass) {
      gsap.fromTo(bloomPass, { strength: .5 }, { strength: 1.1, duration: 1.5, yoyo: true, repeat: 1 });
    }
  }

  function dispose() {
    running = false;
    cancelAnimationFrame(frame);
    window.removeEventListener('resize', onResize);
    scene.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.material) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((m) => m.dispose());
      }
    });
    if (composer) composer.dispose();
    renderer.dispose();
  }

  return { setScreen, resize: onResize, dispose };
}
