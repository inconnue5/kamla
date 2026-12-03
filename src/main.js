import gsap from 'gsap';
import { createScene } from './scene.js';
import { createMusic } from './music.js';

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const screens = [...document.querySelectorAll('.screen')];
const petals = document.getElementById('petals');
const counter = document.getElementById('counter');
const bouquetBtn = document.getElementById('bouquetBtn');
const music = createMusic({ host: document.getElementById('songPlayer') });
const scene = createScene(document.getElementById('scene'), { reducedMotion });

if (!scene) document.body.classList.add('no-webgl');

let current = 'intro';
let awakened = 0;

function shower(n) {
  if (reducedMotion) return;
  for (let i = 0; i < n; i++) {
    const p = document.createElement('span');
    p.className = 'petal';
    p.style.left = `${Math.random() * 100}vw`;
    p.style.setProperty('--x', `${Math.random() * 240 - 120}px`);
    p.style.animationDuration = `${4 + Math.random() * 4}s`;
    p.style.animationDelay = `${Math.random() * 1.5}s`;
    petals.appendChild(p);
    setTimeout(() => p.remove(), 9000);
  }
}

function chime(frequency = 660) {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(.05, context.currentTime + .02);
    gain.gain.exponentialRampToValueAtTime(.0001, context.currentTime + .45);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + .46);
  } catch (error) {
    /* audio is a bonus, never a blocker */
  }
}

function go(id) {
  if (!id || id === current) return;
  if (current === 'music' && id !== 'music') music.pause();
  current = id;
  scene?.setScreen(id);

  screens.forEach((screen) => {
    screen.classList.toggle('active', screen.id === id);
    screen.setAttribute('aria-hidden', screen.id === id ? 'false' : 'true');
  });

  const active = screens.find((screen) => screen.id === id);
  if (active && !reducedMotion) {
    gsap.fromTo(active.children,
      { opacity: 0, y: 22 },
      { opacity: 1, y: 0, duration: .7, stagger: .06, ease: 'power2.out', delay: .18, overwrite: true });
  }
  if (id === 'final') shower(28);
}

function awaken(index) {
  if (index < 0 || index > 4) return;
  const key = document.querySelector(`.flower-key[data-flower="${index}"]`);
  if (key?.dataset.awake === 'true') return;
  if (key) key.dataset.awake = 'true';
  chime(620 + index * 90);
  scene?.bloomFlower(index);
  awakened += 1;
  counter.textContent = `${awakened} / 5 flowers awakened`;
  if (awakened === 5) bouquetBtn.classList.remove('hidden');
}

document.querySelectorAll('[data-next]').forEach((button) => {
  button.addEventListener('click', () => {
    chime();
    go(button.dataset.next);
  });
});

document.querySelectorAll('.flower-key').forEach((button) => {
  button.addEventListener('click', () => awaken(Number(button.dataset.flower)));
});

document.getElementById('scene').addEventListener('click', (event) => {
  if (current !== 'garden' || !scene) return;
  awaken(scene.pickFlower(event.clientX, event.clientY));
});

document.querySelectorAll('.reason').forEach((card) => {
  card.addEventListener('click', () => {
    chime(520 + Number(card.dataset.reason) * 110);
    card.classList.toggle('open');
  });
});

document.getElementById('playSong').addEventListener('click', () => {
  chime(780);
  music.play();
});

document.getElementById('replay').addEventListener('click', () => {
  awakened = 0;
  counter.textContent = '0 / 5 flowers awakened';
  bouquetBtn.classList.add('hidden');
  document.querySelectorAll('.flower-key').forEach((key) => { key.dataset.awake = 'false'; });
  document.querySelectorAll('.reason').forEach((card) => card.classList.remove('open'));
  petals.innerHTML = '';
  scene?.resetFlowers();
  go('intro');
});

// Simple visible flowers when WebGL is unavailable.
if (!scene) {
  const host = document.getElementById('flowerKeys');
  host.classList.remove('sr-only');
  host.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px;justify-content:center';
  host.querySelectorAll('.flower-key').forEach((button) => {
    button.classList.remove('sr-only-focusable');
    button.style.cssText = 'border:1px solid #ffc4d4;background:rgba(199,62,104,.6);color:#fff;border-radius:999px;padding:10px 16px;cursor:pointer;font:12px Georgia,serif';
    button.textContent = '🌸';
  });
}

screens.forEach((screen) => {
  screen.setAttribute('aria-hidden', screen.id === current ? 'false' : 'true');
});
scene?.setScreen('intro');
shower(8);
