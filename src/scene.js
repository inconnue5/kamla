import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import gsap from 'gsap';

const ROSE_COLORS = [0xc9214c, 0xe0577c, 0xffd9de, 0xa8153d, 0xf2a7b8, 0xe74f72, 0xfff0f0];
const FLOWER_COUNT = 11;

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

function rosePetalGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(.2, .04, .4, .2, .36, .52);
  s.bezierCurveTo(.33, .78, .14, .94, 0, .98);
  s.bezierCurveTo(-.14, .94, -.33, .78, -.36, .52);
  s.bezierCurveTo(-.4, .2, -.2, .04, 0, 0);
  const geo = new THREE.ShapeGeometry(s, 20);
  const pos = geo.attributes.position;
  const colors = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const t = THREE.MathUtils.clamp(y / .98, 0, 1);
    // Cup the petal and curl the upper edge backwards.
    pos.setZ(i, -.24 * t * t + .09 * Math.abs(x) + (t > .7 ? (t - .7) * .2 : 0));
    const shade = .62 + .38 * t;
    colors.push(shade, shade * .94, shade * .96);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function leafGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(.14, .1, .24, .32, 0, .56);
  s.bezierCurveTo(-.24, .32, -.14, .1, 0, 0);
  const geo = new THREE.ShapeGeometry(s, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setZ(i, .05 * Math.sin(pos.getX(i) * 8));
  }
  geo.computeVertexNormals();
  return geo;
}

function makeRose(index, shared) {
  const group = new THREE.Group();
  group.userData.index = index;
  const color = ROSE_COLORS[index % ROSE_COLORS.length];

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -2.1, 0),
    new THREE.Vector3(.06, -1.4, .05),
    new THREE.Vector3(-.05, -.7, -.04),
    new THREE.Vector3(0, 0, 0),
  ]);
  const stem = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 26, .024, 8, false),
    new THREE.MeshStandardMaterial({ color: 0x356d4e, roughness: .78 }),
  );
  stem.castShadow = true;
  group.add(stem);

  [-1, 1].forEach((side) => {
    const leaf = new THREE.Mesh(shared.leaf, new THREE.MeshStandardMaterial({
      color: side > 0 ? 0x3f8b5e : 0x2f704c, roughness: .8, side: THREE.DoubleSide,
    }));
    leaf.scale.setScalar(side > 0 ? 1 : .8);
    leaf.position.set(side * .04, side > 0 ? -1.25 : -1.55, .03);
    leaf.rotation.set(.35, side > 0 ? -.6 : .6, side > 0 ? -1 : 1);
    leaf.castShadow = true;
    group.add(leaf);
  });

  const petalMat = new THREE.MeshStandardMaterial({
    color, vertexColors: true, side: THREE.DoubleSide,
    roughness: .58, metalness: 0,
    emissive: new THREE.Color(color), emissiveIntensity: .04,
  });
  const petals = [];
  const layers = [
    { count: 8, scale: .6, z: -.06, offset: 0 },
    { count: 7, scale: .47, z: .06, offset: .38 },
    { count: 6, scale: .34, z: .15, offset: .72 },
    { count: 5, scale: .23, z: .23, offset: 1.1 },
  ];
  layers.forEach((layer) => {
    for (let i = 0; i < layer.count; i++) {
      const petal = new THREE.Mesh(shared.petal, petalMat);
      petal.rotation.z = (i / layer.count) * Math.PI * 2 + layer.offset + index * .1;
      petal.rotation.x = (layer.scale - .3) * .35;
      petal.scale.setScalar(layer.scale);
      petal.position.z = layer.z;
      petal.castShadow = true;
      group.add(petal);
      petals.push(petal);
    }
  });

  const core = new THREE.Mesh(
    new THREE.SphereGeometry(.1, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xffd98c, emissive: 0xc98a3c, emissiveIntensity: .3, roughness: .5 }),
  );
  core.position.z = .28;
  group.add(core);

  return { group, petals, petalMat, phase: index * .77, bloomed: false, baseScale: 1 };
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
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x160b12, .012);
  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, .1, 150);
  const cameraState = { y: 0, z: 10 };

  scene.add(new THREE.AmbientLight(0xffe4ee, 1.3));
  const key = new THREE.DirectionalLight(0xffd8b4, 2.2);
  key.position.set(4, 8, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -8; key.shadow.camera.right = 8;
  key.shadow.camera.top = 8; key.shadow.camera.bottom = -8;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xff8fb4, 1.1);
  rim.position.set(-5, 2, -4);
  scene.add(rim);

  const moon = new THREE.Mesh(new THREE.SphereGeometry(.85, 40, 40), new THREE.MeshBasicMaterial({ color: 0xffeff3 }));
  moon.position.set(3.9, 5.2, -8);
  scene.add(moon);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: 0xffc6d9, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, opacity: .7,
  }));
  halo.scale.set(6, 6, 1);
  halo.position.copy(moon.position);
  scene.add(halo);

  // Stars
  const starCount = 850;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const r = 22 + Math.random() * 34;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    starPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    starPos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th);
    starPos[i * 3 + 2] = r * Math.cos(ph);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0xffe9f0, size: .14, transparent: true, opacity: .75, depthWrite: false,
  }));
  scene.add(stars);

  // Golden dust
  const dustCount = 220;
  const dustPos = new Float32Array(dustCount * 3);
  const dustSpeed = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - .5) * 18;
    dustPos[i * 3 + 1] = (Math.random() - .5) * 13;
    dustPos[i * 3 + 2] = (Math.random() - .5) * 8;
    dustSpeed[i] = .12 + Math.random() * .4;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
    color: 0xffd9a8, size: .075, transparent: true, opacity: .6,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  scene.add(dust);

  // Ground for soft shadows
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(11, 48),
    new THREE.ShadowMaterial({ opacity: .22 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -2.25;
  ground.receiveShadow = true;
  scene.add(ground);

  const shared = { petal: rosePetalGeometry(), leaf: leafGeometry() };
  const roseGroup = new THREE.Group();
  const roses = [];
  for (let i = 0; i < FLOWER_COUNT; i++) {
    const rose = makeRose(i, shared);
    const t = i / (FLOWER_COUNT - 1);
    rose.group.position.set(
      (t - .5) * 8.6,
      -2.2 + Math.sin(t * Math.PI) * .35 + (i % 3) * .06,
      Math.sin(t * Math.PI) * 1.4 - .5,
    );
    rose.baseScale = .72 + Math.sin(t * Math.PI) * .22;
    rose.group.scale.setScalar(rose.baseScale);
    roseGroup.add(rose.group);
    roses.push(rose);
  }
  scene.add(roseGroup);

  // The special rose, centred and slightly larger.
  const special = makeRose(FLOWER_COUNT, shared);
  special.group.userData.index = FLOWER_COUNT;
  special.group.position.set(0, -2.15, 1.6);
  special.baseScale = 1.05;
  special.group.scale.setScalar(.35);
  special.group.visible = false;
  roseGroup.add(special.group);
  roses.push(special);

  // Falling petals
  const fallingCount = 42;
  const falling = [];
  const fallingGeo = shared.petal;
  for (let i = 0; i < fallingCount; i++) {
    const m = new THREE.Mesh(fallingGeo, new THREE.MeshBasicMaterial({
      color: ROSE_COLORS[i % ROSE_COLORS.length], side: THREE.DoubleSide,
      transparent: true, opacity: .75,
    }));
    m.scale.setScalar(.06 + Math.random() * .05);
    m.position.set((Math.random() - .5) * 16, Math.random() * 10 - 3, (Math.random() - .5) * 6);
    m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    falling.push({ mesh: m, speed: .3 + Math.random() * .5, spin: (Math.random() - .5) * 1.2 });
    scene.add(m);
  }

  let composer = null;
  let bloomPass = null;
  try {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      reducedMotion ? .16 : .45, .5, .7,
    );
    composer.addPass(bloomPass);
  } catch (error) {
    composer = null;
  }

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const pointerTarget = { x: 0 };
  const clock = new THREE.Clock();
  let frame = 0;
  let running = true;
  let celebration = 0;

  function animate() {
    if (!running) return;
    frame = requestAnimationFrame(animate);
    const t = clock.getElapsedTime();
    const delta = Math.min(clock.getDelta(), .05);

    if (!reducedMotion) {
      stars.rotation.y += delta * .01;
      dust.rotation.y += delta * .004;
      halo.material.opacity = .64 + Math.sin(t * .7) * .07 + celebration * .12;
      roses.forEach((rose, i) => {
        const wind = Math.sin(t * .6 + rose.phase) * .05 + pointerTarget.x * .045;
        rose.group.rotation.z = wind;
        rose.group.rotation.x = Math.cos(t * .45 + rose.phase) * .025;
        if (rose.bloomed) rose.group.scale.setScalar(rose.baseScale * (1 + Math.sin(t * 1.5 + i) * .012));
      });
      falling.forEach((p) => {
        p.mesh.position.y -= p.speed * delta;
        p.mesh.rotation.z += p.spin * delta;
        p.mesh.rotation.x += p.spin * delta * .5;
        if (p.mesh.position.y < -3.5) {
          p.mesh.position.y = 7 + Math.random() * 3;
          p.mesh.position.x = (Math.random() - .5) * 16;
        }
      });
      for (let i = 0; i < dustCount; i++) {
        dustPos[i * 3 + 1] += dustSpeed[i] * delta;
        if (dustPos[i * 3 + 1] > 6.5) dustPos[i * 3 + 1] = -6.5;
      }
      dustGeo.attributes.position.needsUpdate = true;
    }
    camera.position.set(pointerTarget.x * .25, cameraState.y, cameraState.z);
    camera.lookAt(0, -.2, 0);
    if (composer) composer.render();
    else renderer.render(scene, camera);
  }
  animate();

  function onPointerMove(event) {
    pointerTarget.x = (event.clientX / window.innerWidth - .5) * 2;
  }
  window.addEventListener('pointermove', onPointerMove, { passive: true });

  function onResize() {
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    if (composer) composer.setSize(w, h);
  }
  window.addEventListener('resize', onResize);

  function setScreen(id) {
    const showRoses = ['garden', 'gallery', 'letter', 'finale'].includes(id);
    roseGroup.visible = showRoses;
    roseGroup.position.y = id === 'finale' ? -1.15 : 0;
    falling.forEach((p) => { p.mesh.visible = showRoses; });
    ground.visible = showRoses;
    const states = {
      intro: { y: 0, z: 10 },
      garden: { y: -.1, z: 10.5 },
      gallery: { y: 0, z: 11.5 },
      letter: { y: 0, z: 12 },
      finale: { y: 0, z: 9.5 },
    };
    const s = states[id] || states.intro;
    gsap.to(cameraState, { y: s.y, z: s.z, duration: reducedMotion ? 0 : 1.7, ease: 'power2.inOut' });
    if (id === 'finale') celebrate();
  }

  function pickRose(clientX, clientY) {
    if (!roseGroup.visible) return -1;
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(roseGroup.children, true);
    for (const hit of hits) {
      let node = hit.object;
      while (node && node.userData.index === undefined) node = node.parent;
      if (node) return node.userData.index;
    }
    return -1;
  }

  function bloomRose(index) {
    const rose = roses[index];
    if (!rose || rose.bloomed) return false;
    rose.bloomed = true;
    const duration = reducedMotion ? 0 : 1.1;
    gsap.timeline()
      .to(rose.group.scale, { x: rose.baseScale * 1.16, y: rose.baseScale * 1.16, z: rose.baseScale * 1.16, duration: duration * .5, ease: 'back.out(2)' })
      .to(rose.group.scale, { x: rose.baseScale, y: rose.baseScale, z: rose.baseScale, duration: duration * .5, ease: 'power2.out' });
    gsap.to(rose.petalMat, { emissiveIntensity: .35, duration });
    rose.petals.forEach((petal, i) => {
      gsap.fromTo(petal.scale, { x: petal.scale.x * .6, y: petal.scale.y * .6, z: petal.scale.z * .6 },
        { x: petal.scale.x, y: petal.scale.y, z: petal.scale.z, duration, delay: i * .012, ease: 'back.out(2)' });
    });
    return true;
  }

  function revealSpecialRose() {
    const rose = special;
    rose.group.visible = true;
    gsap.to(rose.group.scale, {
      x: rose.baseScale, y: rose.baseScale, z: rose.baseScale,
      duration: reducedMotion ? 0 : 3.2, ease: 'power2.out',
    });
  }

  function celebrate() {
    celebration = 1;
    revealSpecialRose();
    if (bloomPass && !reducedMotion) {
      gsap.fromTo(bloomPass, { strength: .45 }, { strength: .95, duration: 2.2, yoyo: true, repeat: -1 });
    }
  }

  function reset() {
    celebration = 0;
    roseGroup.position.y = 0;
    roses.forEach((rose) => {
      if (rose === special) {
        rose.bloomed = false;
        rose.group.visible = false;
        rose.group.scale.setScalar(.35);
      } else {
        rose.bloomed = false;
        rose.group.scale.setScalar(rose.baseScale);
      }
      rose.petalMat.emissiveIntensity = .04;
    });
    if (bloomPass) gsap.killTweensOf(bloomPass);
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
    if (composer) composer.dispose();
    renderer.dispose();
  }

  return { setScreen, pickRose, bloomRose, revealSpecialRose, celebrate, reset, resize: onResize, dispose };
}
