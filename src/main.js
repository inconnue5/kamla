import gsap from 'gsap';
import { createScene } from './scene.js';
import { createMusic } from './music.js';

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const screens = [...document.querySelectorAll('.screen')];
const petals = document.getElementById('petals');
const scene = createScene(document.getElementById('scene'), { reducedMotion });
const music = createMusic();

if (!scene) document.body.classList.add('no-webgl');

const soundToggle = document.getElementById('soundToggle');
const soundLabel = document.getElementById('soundLabel');
const slides = [...document.querySelectorAll('.slide')];
const dotsHost = document.getElementById('slideDots');
const progressBar = document.getElementById('slideProgress');
const letterWrap = document.getElementById('letterWrap');
const letterCard = document.querySelector('.letter-card');

let current = 'intro';
let slideIndex = 0;
let slideTimer = null;
let progressTween = null;

function updateSoundUI() {
  if (music.hasFailed()) {
    soundLabel.textContent = 'open song ↗';
    soundToggle.classList.remove('on');
    return;
  }
  const on = music.isOn();
  soundToggle.classList.toggle('on', on);
  soundLabel.textContent = on ? 'sound on' : 'tap for sound';
  soundToggle.setAttribute('aria-label', on ? 'Turn off the music' : 'Turn on the music');
}

soundToggle.addEventListener('click', (event) => {
  event.stopPropagation();
  if (music.hasFailed()) {
    window.open(music.fallbackUrl, '_blank', 'noopener,noreferrer');
    return;
  }
  music.toggleSound();
  updateSoundUI();
});

let firstGesture = true;
document.addEventListener('pointerdown', () => {
  if (!firstGesture) return;
  firstGesture = false;
  music.enableSound();
  updateSoundUI();
}, { once: false });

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
    gain.gain.exponentialRampToValueAtTime(.045, context.currentTime + .02);
    gain.gain.exponentialRampToValueAtTime(.0001, context.currentTime + .45);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + .46);
  } catch (error) {
    /* the song is enough */
  }
}

/* --- Photo diaporama --- */
slides.forEach((_, i) => {
  const dot = document.createElement('button');
  dot.className = 'slide-dot';
  dot.type = 'button';
  dot.setAttribute('aria-label', `Show photo ${i + 1}`);
  dot.addEventListener('click', () => showSlide(i));
  dotsHost.appendChild(dot);
});
const dots = [...dotsHost.querySelectorAll('.slide-dot')];

function scheduleNext() {
  clearTimeout(slideTimer);
  progressTween?.kill();
  if (current !== 'memories' || reducedMotion) return;
  progressTween = gsap.fromTo(progressBar, { width: '0%' }, { width: '100%', duration: 5, ease: 'none' });
  slideTimer = setTimeout(() => showSlide((slideIndex + 1) % slides.length), 5000);
}

function showSlide(index) {
  slideIndex = (index + slides.length) % slides.length;
  slides.forEach((slide, i) => slide.classList.toggle('active', i === slideIndex));
  dots.forEach((dot, i) => dot.classList.toggle('active', i === slideIndex));
  const caption = slides[slideIndex].querySelector('figcaption');
  if (caption && !reducedMotion) {
    gsap.fromTo(caption, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: .7, delay: .25 });
  }
  scheduleNext();
}

document.getElementById('slidePrev').addEventListener('click', () => showSlide(slideIndex - 1));
document.getElementById('slideNext').addEventListener('click', () => showSlide(slideIndex + 1));
document.addEventListener('keydown', (event) => {
  if (current !== 'memories') return;
  if (event.key === 'ArrowRight') showSlide(slideIndex + 1);
  if (event.key === 'ArrowLeft') showSlide(slideIndex - 1);
});

/* --- Navigation --- */
function go(id) {
  if (!id || id === current) return;
  current = id;
  scene?.setScreen(id);

  screens.forEach((screen) => {
    screen.classList.toggle('active', screen.id === id);
    screen.setAttribute('aria-hidden', screen.id === id ? 'false' : 'true');
  });

  const active = screens.find((screen) => screen.id === id);
  if (active && !reducedMotion) {
    gsap.fromTo(active.children,
      { opacity: 0, y: 20 },
      { opacity: 1, y: 0, duration: .75, stagger: .06, ease: 'power2.out', delay: .15, overwrite: true });
  }

  if (id === 'memories') {
    showSlide(slideIndex);
  } else {
    clearTimeout(slideTimer);
    progressTween?.kill();
  }

  if (id === 'letter' && !reducedMotion) {
    gsap.fromTo('.letter-line',
      { opacity: 0, y: 16, rotateX: -6 },
      { opacity: 1, y: 0, rotateX: 0, duration: .8, stagger: .12, ease: 'power2.out', delay: .35 });
  }

  if (id === 'final') shower(30);
}

document.querySelectorAll('[data-next]').forEach((button) => {
  button.addEventListener('click', () => {
    chime();
    go(button.dataset.next);
  });
});

/* --- Letter tilt --- */
letterWrap.addEventListener('pointermove', (event) => {
  if (reducedMotion || current !== 'letter') return;
  const rect = letterWrap.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width - .5;
  const y = (event.clientY - rect.top) / rect.height - .5;
  gsap.to(letterCard, {
    rotateY: x * 9,
    rotateX: -y * 7,
    transformPerspective: 1100,
    duration: .5,
    ease: 'power2.out',
    overwrite: true,
  });
});
letterWrap.addEventListener('pointerleave', () => {
  gsap.to(letterCard, { rotateY: 0, rotateX: 0, duration: .8, ease: 'power2.out', overwrite: true });
});

document.getElementById('replay').addEventListener('click', () => {
  petals.innerHTML = '';
  slideIndex = 0;
  dots.forEach((dot, i) => dot.classList.toggle('active', i === 0));
  go('intro');
});

screens.forEach((screen) => {
  screen.setAttribute('aria-hidden', screen.id === current ? 'false' : 'true');
});
scene?.setScreen('intro');
showSlide(0);
clearTimeout(slideTimer);
updateSoundUI();
shower(8);
