import gsap from 'gsap';
import { createScene } from './scene.js';
import { createMusic } from './music.js';
import {
  FLOWER_MESSAGES, ROSE_MESSAGE, LETTER_PARAGRAPHS, LETTER_SIGNATURE,
  FINALE, GALLERY_CAPTIONS,
} from './letters.js';

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const screens = [...document.querySelectorAll('.screen')];
const petals = document.getElementById('petals');
const scene = createScene(document.getElementById('scene'), { reducedMotion });
const music = createMusic();

if (!scene) document.body.classList.add('no-webgl');

let current = 'intro';
let photoIndex = 0;
let touchStartX = 0;

/* ---------- Loader ---------- */
const loader = document.getElementById('loader');
const loaderBar = document.getElementById('loaderBar');
gsap.to(loaderBar, { width: '100%', duration: reducedMotion ? .2 : 1.4, ease: 'power1.inOut' });
gsap.to(loader, {
  opacity: 0, duration: reducedMotion ? .2 : 1, delay: reducedMotion ? .2 : 1.5,
  onComplete: () => {
    loader.classList.add('done');
    introReveal();
  },
});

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
    soundLabel.textContent = 'song ↗';
    soundToggle.classList.remove('on');
    return;
  }
  const on = music.isOn();
  soundToggle.classList.toggle('on', on);
  soundLabel.textContent = on ? 'sound on' : 'sound';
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
document.addEventListener('pointerdown', () => { music.enableSound(); updateSoundUI(); }, { once: true });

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

function chime(frequency = 660) {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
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
let messageTimer = null;
function showFlowerMessage(text) {
  flowerMessage.textContent = text;
  flowerMessage.classList.add('show');
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => flowerMessage.classList.remove('show'), 4200);
}

document.getElementById('scene').addEventListener('click', (event) => {
  if (current !== 'garden' || !scene) return;
  const index = scene.pickRose(event.clientX, event.clientY);
  if (index < 0) return;
  if (!scene.bloomRose(index)) return;
  chime(580 + (index % 7) * 80);
  showFlowerMessage(index === FLOWER_MESSAGES.length ? ROSE_MESSAGE : FLOWER_MESSAGES[index % FLOWER_MESSAGES.length]);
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
  dot.addEventListener('click', () => showPhoto(i));
  dotsHost.appendChild(dot);
});
const dots = [...dotsHost.querySelectorAll('.photo-dot')];

function showPhoto(index) {
  photoIndex = (index + photoCards.length) % photoCards.length;
  photoCards.forEach((card, i) => card.classList.toggle('active', i === photoIndex));
  dots.forEach((dot, i) => dot.classList.toggle('active', i === photoIndex));
  const caption = photoCards[photoIndex].querySelector('figcaption');
  if (!reducedMotion)
    gsap.fromTo(caption, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: .7 });
  if (current === 'gallery') restartPhotoTimer();
}

/* Each photograph stays for five seconds, then the album turns by itself. */
const PHOTO_INTERVAL_MS = 5000;
let photoTimer = null;
function stopPhotoTimer() {
  if (photoTimer) {
    clearInterval(photoTimer);
    photoTimer = null;
  }
}
function restartPhotoTimer() {
  stopPhotoTimer();
  if (current !== 'gallery') return;
  photoTimer = setInterval(() => {
    if (current !== 'gallery' || !lightbox.hidden) return;
    showPhoto(photoIndex + 1);
  }, PHOTO_INTERVAL_MS);
}

document.getElementById('photoPrev').addEventListener('click', () => showPhoto(photoIndex - 1));
document.getElementById('photoNext').addEventListener('click', () => showPhoto(photoIndex + 1));

const gallery = document.getElementById('gallery');
gallery.addEventListener('touchstart', (e) => { touchStartX = e.changedTouches[0].screenX; }, { passive: true });
gallery.addEventListener('touchend', (e) => {
  const dx = e.changedTouches[0].screenX - touchStartX;
  if (Math.abs(dx) > 50) showPhoto(photoIndex + (dx < 0 ? 1 : -1));
}, { passive: true });

document.querySelectorAll('[data-expand]').forEach((button) => {
  button.addEventListener('click', () => openLightbox(Number(button.dataset.expand)));
});
function openLightbox(index) {
  stopPhotoTimer();
  const card = photoCards[index];
  document.getElementById('lightboxImg').src = card.querySelector('img').src;
  document.getElementById('lightboxCaption').textContent = GALLERY_CAPTIONS[index];
  lightbox.hidden = false;
  document.getElementById('lightboxClose').focus();
}
function closeLightbox() {
  lightbox.hidden = true;
  if (current === 'gallery') restartPhotoTimer();
}
document.getElementById('lightboxClose').addEventListener('click', closeLightbox);
lightbox.addEventListener('click', (event) => { if (event.target === lightbox) closeLightbox(); });
document.addEventListener('keydown', (event) => {
  if (!lightbox.hidden) { if (event.key === 'Escape') closeLightbox(); return; }
  if (current !== 'gallery') return;
  if (event.key === 'ArrowRight') showPhoto(photoIndex + 1);
  if (event.key === 'ArrowLeft') showPhoto(photoIndex - 1);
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
const toFinale = document.getElementById('toFinale');
let letterOpened = false;
function openEnvelope() {
  if (letterOpened) return;
  letterOpened = true;
  chime(720);
  envelope.classList.add('open');
  envelope.setAttribute('aria-hidden', 'true');
  setTimeout(() => {
    letterPaper.classList.add('open');
    letterPaper.setAttribute('aria-hidden', 'false');
    if (!reducedMotion) {
      gsap.fromTo('.letter-line', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: .9, stagger: .18, ease: 'power2.out', delay: .8 });
      gsap.fromTo(signatureEl, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 1, delay: 1.7 });
      gsap.to('#finalHeart', { delay: 2.4, onStart: () => document.getElementById('finalHeart').classList.add('show') });
    }
    setTimeout(() => toFinale.classList.remove('hidden'), reducedMotion ? 200 : 2600);
  }, reducedMotion ? 100 : 900);
}
envelope.addEventListener('click', openEnvelope);

/* ---------- Finale copy ---------- */
document.getElementById('finalNames').textContent = FINALE.names;
document.getElementById('finale-title').textContent = FINALE.second;
document.querySelector('.final-first').textContent = FINALE.first;

/* ---------- Navigation ---------- */
function go(id) {
  if (!id || id === current) return;
  current = id;
  scene?.setScreen(id);
  screens.forEach((screen) => {
    screen.classList.toggle('active', screen.id === id);
    screen.setAttribute('aria-hidden', screen.id === id ? 'false' : 'true');
  });
  const active = screens.find((screen) => screen.id === id);
  if (active && !reducedMotion && id !== 'intro') {
    const animatedChildren = [...active.children].filter((el) => !el.classList.contains('hidden'));
    gsap.fromTo(animatedChildren,
      { opacity: 0, y: 18 },
      { opacity: 1, y: 0, duration: .9, stagger: .08, ease: 'power2.out', delay: .15, overwrite: true });
  }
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

document.getElementById('replay').addEventListener('click', () => {
  stopPhotoTimer();
  petals.innerHTML = '';
  photoIndex = 0; showPhoto(0);
  letterOpened = false;
  envelope.classList.remove('open');
  envelope.removeAttribute('aria-hidden');
  letterPaper.classList.remove('open');
  letterPaper.setAttribute('aria-hidden', 'true');
  document.getElementById('finalHeart').classList.remove('show');
  toFinale.classList.add('hidden');
  flowerMessage.classList.remove('show');
  scene?.reset();
  go('intro');
  introReveal();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopPhotoTimer();
  else if (current === 'gallery' && lightbox.hidden) restartPhotoTimer();
});

screens.forEach((screen) => screen.setAttribute('aria-hidden', screen.id === current ? 'false' : 'true'));
scene?.setScreen('intro');
showPhoto(0);
updateSoundUI();
