import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import gsap from 'gsap';

const FLOWER_POSITIONS = [
  [-2.6, -1.5, 0],
  [-1.35, -0.75, 0.6],
  [0, -1.7, 1],
  [1.35, -0.75, 0.6],
  [2.6, -1.5, 0],
];

const PETAL_COLORS = [0xff7fa4, 0xffa8c0, 0xfff0f2, 0xf4749c, 0xffc0cf];

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,240,245,0.95)');
  g.addColorStop(0.25, 'rgba(255,180,205,0.35)');
  g.addColorStop(1, 'rgba(255,120,160,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function makeFlower(index) {
  const group = new THREE.Group();
  group.userData.index = index;
  const color = PETAL_COLORS[index];

  const stemMat = new THREE.MeshStandardMaterial({ color: 0x2f7a55, roughness: .75, metalness: 0 });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(.022, .035, 1.5, 8), stemMat);
  stem.position.y = -.75;
  group.add(stem);

  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f9a68, roughness: .8, side: THREE.DoubleSide });
  [-1, 1].forEach((side) => {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(.26, 10, 8), leafMat);
    leaf.scale.set(1, .22, .45);
    leaf.position.set(side * .22, -.62, 0);
    leaf.rotation.z = side * -.45;
    group.add(leaf);
  });

  const petalMat = new THREE.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: .08, roughness: .45, metalness: .05,
  });
  const petalGeo = new THREE.SphereGeometry(1, 12, 10);
  const petals = [];
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const petal = new THREE.Mesh(petalGeo, petalMat);
    petal.position.set(Math.cos(angle) * .42, Math.sin(angle) * .42, 0);
    petal.scale.set(.42, .26, .1);
    petal.rotation.z = angle;
    group.add(petal);
    petals.push(petal);
  }

  const centerMat = new THREE.MeshStandardMaterial({
    color: 0xffd47c, emissive: 0xffb347, emissiveIntensity: .25, roughness: .4,
  });
  const center = new THREE.Mesh(new THREE.SphereGeometry(.27, 16, 16), centerMat);
  center.position.z = .08;
  group.add(center);

  group.scale.setScalar(.6);
  return { group, petalMat, centerMat, petals };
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

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, .1, 120);
  const cameraState = { x: 0, y: 0, z: 10 };

  scene.add(new THREE.AmbientLight(0xffe4ec, 1.1));
  const key = new THREE.PointLight(0xffd9b0, 55, 40);
  key.position.set(2, 4, 6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xff9fc0, 1.2);
  rim.position.set(-4, 2, -3);
  scene.add(rim);

  // Moon and its soft halo
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(.9, 48, 48),
    new THREE.MeshBasicMaterial({ color: 0xffeef3 }),
  );
  moon.position.set(3.4, 4.2, -7);
  scene.add(moon);

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: 0xffc4d8, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, opacity: .8,
  }));
  halo.scale.set(6, 6, 1);
  halo.position.copy(moon.position);
  scene.add(halo);

  // Starfield
  const starCount = 900;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const r = 18 + Math.random() * 30;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    starPositions[i * 3 + 2] = r * Math.cos(phi);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0xffe9f0, size: .13, transparent: true, opacity: .85,
    sizeAttenuation: true, depthWrite: false,
  }));
  scene.add(stars);

  // Floating golden dust
  const dustCount = 260;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustSpeed = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3] = (Math.random() - .5) * 16;
    dustPositions[i * 3 + 1] = (Math.random() - .5) * 12;
    dustPositions[i * 3 + 2] = (Math.random() - .5) * 8;
    dustSpeed[i] = .15 + Math.random() * .5;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
    color: 0xffd9a8, size: .07, transparent: true, opacity: .7,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  scene.add(dust);

  // Flowers
  const flowerGroup = new THREE.Group();
  const flowers = FLOWER_POSITIONS.map((pos, i) => {
    const flower = makeFlower(i);
    flower.group.position.set(...pos);
    flowerGroup.add(flower.group);
    return flower;
  });
  scene.add(flowerGroup);

  // Post-processing
  let composer = null;
  let bloomPass = null;
  try {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      reducedMotion ? .18 : .55,
      .5,
      .65,
    );
    composer.addPass(bloomPass);
  } catch (error) {
    composer = null;
  }

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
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
      stars.rotation.x += delta * .004;
      flowerGroup.rotation.y = Math.sin(t * .18) * .12;
      halo.material.opacity = .72 + Math.sin(t * .8) * .1;
      for (let i = 0; i < dustCount; i++) {
        dustPositions[i * 3 + 1] += dustSpeed[i] * delta;
        if (dustPositions[i * 3 + 1] > 6) dustPositions[i * 3 + 1] = -6;
      }
      dustGeo.attributes.position.needsUpdate = true;
    }

    camera.position.set(
      cameraState.x + (reducedMotion ? 0 : Math.sin(t * .22) * .08),
      cameraState.y + (reducedMotion ? 0 : Math.cos(t * .28) * .05),
      cameraState.z,
    );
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
    const states = {
      intro: { x: 0, y: 0, z: 10, flowerScale: .6, halo: .8, flowers: false },
      universe: { x: 0, y: .4, z: 13, flowerScale: .45, halo: 1, flowers: false },
      garden: { x: 0, y: -.2, z: 9, flowerScale: 1, halo: .7, flowers: true },
      music: { x: 0, y: .2, z: 12, flowerScale: .6, halo: .8, flowers: false },
      reasons: { x: 0, y: 0, z: 11, flowerScale: .6, halo: .75, flowers: false },
      letter: { x: 0, y: 0, z: 12, flowerScale: .4, halo: .7, flowers: false },
      final: { x: 0, y: 0, z: 10, flowerScale: 1, halo: 1, flowers: false },
    };
    const s = states[id] || states.intro;
    flowerGroup.visible = s.flowers !== false;
    gsap.to(cameraState, { x: s.x, y: s.y, z: s.z, duration: reducedMotion ? 0 : 1.6, ease: 'power2.inOut' });
    gsap.to(halo.material, { opacity: s.halo, duration: reducedMotion ? 0 : 1.2 });
    flowers.forEach((f) => {
      if (!f.bloomed) gsap.to(f.group.scale, { x: s.flowerScale, y: s.flowerScale, z: s.flowerScale, duration: reducedMotion ? 0 : 1, ease: 'power2.out' });
    });
    if (id === 'final' && bloomPass) {
      gsap.fromTo(bloomPass, { strength: .85 }, { strength: 1.45, duration: 1.4, yoyo: true, repeat: 1 });
    }
  }

  function bloomFlower(index) {
    const f = flowers[index];
    if (!f || f.bloomed) return false;
    f.bloomed = true;
    const duration = reducedMotion ? 0 : .85;
    gsap.timeline()
      .to(f.group.scale, { x: 1.15, y: 1.15, z: 1.15, duration: duration * .55, ease: 'back.out(2)' })
      .to(f.group.scale, { x: 1, y: 1, z: 1, duration: duration * .45, ease: 'power2.out' });
    gsap.to(f.petalMat, { emissiveIntensity: .65, duration });
    gsap.to(f.centerMat, { emissiveIntensity: .9, duration });
    f.petals.forEach((petal, i) => {
      gsap.fromTo(petal.scale,
        { x: .3, y: .18 },
        { x: .42, y: .26, duration, delay: i * .015, ease: 'back.out(2)' });
    });
    gsap.fromTo(f.group.position, { y: f.group.position.y - .12 }, { y: f.group.position.y, duration, ease: 'elastic.out(1,.4)' });
    return true;
  }

  function pickFlower(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(flowerGroup.children, true);
    for (const hit of hits) {
      let node = hit.object;
      while (node && node.userData.index === undefined) node = node.parent;
      if (node) return node.userData.index;
    }
    return -1;
  }

  function resetFlowers() {
    flowers.forEach((f) => {
      f.bloomed = false;
      gsap.to(f.group.scale, { x: .6, y: .6, z: .6, duration: reducedMotion ? 0 : .5 });
      gsap.to(f.petalMat, { emissiveIntensity: .08, duration: .4 });
      gsap.to(f.centerMat, { emissiveIntensity: .25, duration: .4 });
    });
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

  return { setScreen, bloomFlower, pickFlower, resetFlowers, resize: onResize, dispose };
}
