import gsap from 'gsap';
import { createMusic } from './music.js';
import {
  FLOWER_MESSAGES, ROSE_MESSAGE, LETTER_PARAGRAPHS, LETTER_SIGNATURE,
  FINALE, GALLERY_CAPTIONS,
} from './letters.js';

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const FLOWER_COUNT = 11;
const screens = [...document.querySelectorAll('.screen')];
const petals = document.getElementById('petals');
const music = createMusic(() => updateSoundUI());

let scene = null;
let current = 'intro';
let photoIndex = 0;
let touchStartX = 0;

/* ---------- Loader: waits for the real 3D scene and the fonts ---------- */
const loader = document.getElementById('loader');
const loaderBar = document.getElementById('loaderBar');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
gsap.to(loaderBar, { width: '85%', duration: 2, ease: 'power2.out' });

async function load() {
  try {
    const { createScene } = await import('./scene.js');
    scene = createScene(document.getElementById('scene'), {
      reducedMotion,
      finaleTextEnd: () => document.querySelector('.final-content').getBoundingClientRect().bottom / window.innerHeight,
    });
  } catch (error) { /* the CSS sky takes over */ }
  if (!scene) document.body.classList.add('no-webgl');
  scene?.setScreen(current);
  await Promise.race([document.fonts.ready, wait(2500)]);
  gsap.to(loaderBar, { width: '100%', duration: .25, overwrite: true });
  await wait(reducedMotion ? 0 : 300);
  loader.classList.add('done');
  introReveal();
}

function introReveal() {
  const reveals = document.querySelectorAll('#intro .reveal');
  gsap.fromTo(reveals,
    { opacity: 0, y: 26 },
    { opacity: 1, y: 0, duration: reducedMotion ? 0 : 1.3, stagger: .32, ease: 'power2.out' });
  shower(10);
}

/* ---------- Sound ---------- */
const soundToggle = document.getElementById('soundToggle');
const soundLabel = document.getElementById('soundLabel');
function updateSoundUI() {
  if (music.hasFailed()) {
    soundLabel.textContent = 'Open our song';
    soundToggle.setAttribute('aria-label', 'Open our song on YouTube');
    soundToggle.classList.remove('on');
    return;
  }
  const on = music.isOn();
  soundToggle.classList.toggle('on', on);
  soundLabel.textContent = on ? 'Music on' : 'Play music';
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
// The first touch starts the song, unless it lands on the button, which decides for itself.
document.addEventListener('pointerdown', (event) => {
  if (soundToggle.contains(event.target)) return;
  music.enableSound();
  updateSoundUI();
}, { once: true });

/* ---------- Ambient petals ---------- */
function shower(n) {
  if (reducedMotion) return;
  for (let i = 0; i < n; i++) {
    const p = document.createElement('span');
    p.className = 'petal';
    p.style.left = `${Math.random() * 100}vw`;
    p.style.setProperty('--x', `${Math.random() * 220 - 110}px`);
    p.style.animationDuration = `${5 + Math.random() * 4}s`;
    p.style.animationDelay = `${Math.random() * 2}s`;
    petals.appendChild(p);
    setTimeout(() => p.remove(), 11000);
  }
}

let audio = null;
function chime(frequency = 660) {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    audio ??= new AudioContextClass();
    const ctx = audio;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'sine'; osc.frequency.value = frequency;
    gain.gain.setValueAtTime(.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(.04, ctx.currentTime + .02);
    gain.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + .5);
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + .51);
  } catch (error) { /* the song is enough */ }
}

/* ---------- Flower messages ---------- */
const flowerMessage = document.getElementById('flowerMessage');
const FLOWER_HINT = flowerMessage.textContent;
function showFlowerMessage(index) {
  flowerMessage.textContent = index === FLOWER_COUNT ? ROSE_MESSAGE : FLOWER_MESSAGES[index % FLOWER_MESSAGES.length];
  flowerMessage.classList.add('spoken');
  if (petals.childElementCount < 20) shower(5);
  chime(580 + (index % 7) * 80);
  if (!reducedMotion) gsap.fromTo(flowerMessage, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: .6, overwrite: true });
}

document.getElementById('scene').addEventListener('click', (event) => {
  if (current !== 'garden' || !scene) return;
  const index = scene.pickRose(event.clientX, event.clientY);
  if (index < 0) return;
  if (!scene.bloomRose(index)) return;
  showFlowerMessage(index);
});
document.getElementById('scene').addEventListener('pointermove', (event) => {
  const over = current === 'garden' && scene && scene.nearestRose(event.clientX, event.clientY) >= 0;
  event.currentTarget.style.cursor = over ? 'pointer' : '';
});
setInterval(() => { if (current === 'garden' && !document.hidden) scene?.invite(); }, 3500);
let fallbackFlower = 0;
document.getElementById('nextFlower').addEventListener('click', () => {
  showFlowerMessage(scene ? scene.bloomNext() : fallbackFlower++);
});

/* ---------- Gallery ---------- */
const photoCards = [...document.querySelectorAll('.photo-card')];
const dotsHost = document.getElementById('photoDots');
const lightbox = document.getElementById('lightbox');

photoCards.forEach((_, i) => {
  const dot = document.createElement('button');
  dot.className = 'photo-dot';
  dot.type = 'button';
  dot.setAttribute('aria-label', `Show photo ${i + 1}`);
  dot.addEventListener('click', () => turnTo(i));
  dotsHost.appendChild(dot);
});
const dots = [...dotsHost.querySelectorAll('.photo-dot')];

function showPhoto(index) {
  photoIndex = (index + photoCards.length) % photoCards.length;
  photoCards.forEach((card, i) => card.classList.toggle('active', i === photoIndex));
  photoCards.forEach((card, i) => { card.inert = i !== photoIndex; });
  dots.forEach((dot, i) => {
    dot.classList.toggle('active', i === photoIndex);
    dot.setAttribute('aria-current', i === photoIndex);
  });
  if (current === 'gallery') restartPhotoTimer();
}

/* Each photograph stays for five seconds, then the album turns by itself,
   until she turns a page: from then on it is hers. */
const PHOTO_INTERVAL_MS = 5000;
let photoTimer = null;
let autoTurn = !reducedMotion;
function turnTo(index) {
  autoTurn = false;
  showPhoto(index);
}
function stopPhotoTimer() {
  if (photoTimer) {
    clearInterval(photoTimer);
    photoTimer = null;
  }
}
function restartPhotoTimer() {
  stopPhotoTimer();
  if (current !== 'gallery' || !autoTurn) return;
  photoTimer = setInterval(() => {
    if (current !== 'gallery' || lightbox.open || gallery.matches(':has(:focus-visible)')) return;
    showPhoto(photoIndex + 1);
  }, PHOTO_INTERVAL_MS);
}

document.getElementById('photoPrev').addEventListener('click', () => turnTo(photoIndex - 1));
document.getElementById('photoNext').addEventListener('click', () => turnTo(photoIndex + 1));

const gallery = document.getElementById('gallery');
gallery.addEventListener('touchstart', (e) => { touchStartX = e.changedTouches[0].screenX; }, { passive: true });
gallery.addEventListener('touchend', (e) => {
  const dx = e.changedTouches[0].screenX - touchStartX;
  if (Math.abs(dx) > 50) turnTo(photoIndex + (dx < 0 ? 1 : -1));
}, { passive: true });

document.querySelectorAll('[data-expand]').forEach((button) => {
  const open = () => openLightbox(Number(button.dataset.expand));
  button.addEventListener('click', open);
  button.parentElement.querySelector('img').addEventListener('click', open);
});
function openLightbox(index) {
  stopPhotoTimer();
  const card = photoCards[index];
  const photo = card.querySelector('img');
  const large = document.getElementById('lightboxImg');
  large.src = photo.src;
  large.alt = photo.alt;
  document.getElementById('lightboxCaption').textContent = GALLERY_CAPTIONS[index];
  lightbox.showModal();
}
// <dialog> brings the focus trap, Escape and focus return with it.
lightbox.addEventListener('close', () => { if (current === 'gallery') restartPhotoTimer(); });
document.getElementById('lightboxClose').addEventListener('click', () => lightbox.close());
lightbox.addEventListener('click', (event) => { if (event.target === lightbox) lightbox.close(); });
document.addEventListener('keydown', (event) => {
  if (lightbox.open) return;
  if (current !== 'gallery') return;
  if (event.key === 'ArrowRight') turnTo(photoIndex + 1);
  if (event.key === 'ArrowLeft') turnTo(photoIndex - 1);
});

/* ---------- Letter ---------- */
const letterBody = document.getElementById('letterBody');
LETTER_PARAGRAPHS.forEach((text) => {
  const p = document.createElement('p');
  p.className = 'letter-line';
  p.textContent = text;
  letterBody.appendChild(p);
});
const signatureEl = document.getElementById('letterSignature');
signatureEl.textContent = LETTER_SIGNATURE;

const envelope = document.getElementById('envelope');
const letterPaper = document.getElementById('letterPaper');
const letterHint = document.getElementById('letterHint');
const toFinale = document.getElementById('toFinale');
let letterOpened = false;
function openEnvelope() {
  if (letterOpened) return;
  letterOpened = true;
  chime(720);
  envelope.classList.add('open');
  envelope.inert = true;
  letterHint.classList.add('hidden');
  setTimeout(() => {
    letterPaper.classList.add('open');
    letterPaper.inert = false;
    letterPaper.scrollTop = 0;
    letterPaper.focus({ preventScroll: true });
    if (!reducedMotion) {
      gsap.fromTo('.letter-line', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: .9, stagger: .18, ease: 'power2.out', delay: .8 });
      gsap.fromTo(signatureEl, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 1, delay: 1.7 });
    }
    document.getElementById('finalHeart').classList.add('show');
    setTimeout(() => toFinale.classList.remove('hidden'), reducedMotion ? 200 : 2600);
  }, reducedMotion ? 100 : 900);
}
envelope.addEventListener('click', openEnvelope);

/* ---------- Finale copy ---------- */
document.getElementById('finalNames').textContent = FINALE.names;
document.getElementById('finale-title').textContent = FINALE.second;
document.querySelector('.final-first').textContent = FINALE.first;

/* ---------- Navigation ---------- */
function go(id, { fromHistory = false } = {}) {
  if (!id || id === current) return;
  current = id;
  document.body.dataset.screen = id;
  if (lightbox.open) lightbox.close();
  if (!fromHistory) history.pushState({ screen: id }, '');
  scene?.setScreen(id);
  screens.forEach((screen) => {
    screen.classList.toggle('active', screen.id === id);
    screen.inert = screen.id !== id;
  });
  const active = screens.find((screen) => screen.id === id);
  if (active && !reducedMotion && id !== 'intro') {
    const animatedChildren = [...active.children].filter((el) => !el.classList.contains('hidden'));
    gsap.fromTo(animatedChildren,
      { opacity: 0, y: 18 },
      { opacity: 1, y: 0, duration: .9, stagger: .08, ease: 'power2.out', delay: .15, overwrite: true });
  }
  active?.querySelector('h1, h2')?.focus({ preventScroll: true });
  if (id === 'gallery') restartPhotoTimer();
  else stopPhotoTimer();

  if (id === 'finale') {
    shower(34);
    document.querySelectorAll('.final-content > *').forEach((node, i) => {
      if (reducedMotion) return;
      gsap.fromTo(node, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 1, delay: .6 + i * .25 });
    });
  }
}
document.querySelectorAll('[data-next]').forEach((button) => {
  button.addEventListener('click', () => { chime(); go(button.dataset.next); });
});

// The phone's back gesture turns back one page instead of closing the gift.
window.addEventListener('popstate', (event) => go(event.state?.screen || 'intro', { fromHistory: true }));

document.getElementById('replay').addEventListener('click', () => {
  stopPhotoTimer();
  petals.innerHTML = '';
  autoTurn = !reducedMotion;
  showPhoto(0);
  letterOpened = false;
  envelope.classList.remove('open');
  envelope.inert = false;
  letterHint.classList.remove('hidden');
  letterPaper.classList.remove('open');
  letterPaper.inert = true;
  document.getElementById('finalHeart').classList.remove('show');
  toFinale.classList.add('hidden');
  flowerMessage.classList.remove('spoken');
  flowerMessage.textContent = FLOWER_HINT;
  scene?.reset();
  go('intro');
  introReveal();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopPhotoTimer();
  else if (current === 'gallery' && !lightbox.open) restartPhotoTimer();
});

screens.forEach((screen) => { screen.inert = screen.id !== current; });
document.body.dataset.screen = current;
history.replaceState({ screen: current }, '');
showPhoto(0);
updateSoundUI();
load();
