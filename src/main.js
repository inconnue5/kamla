import gsap from 'gsap';
import { createMusic } from './music.js';
import {
  FLOWER_MESSAGES, HEART_MESSAGE, ROSE_MESSAGE, LETTER_PARAGRAPHS, LETTER_SIGNATURE,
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
      gardenTextEnd: () => document.querySelector('.garden-copy').getBoundingClientRect().bottom / window.innerHeight,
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
const gardenNote = document.getElementById('gardenNote');
const GARDEN_NOTE = gardenNote.textContent;
function say(text) {
  flowerMessage.textContent = text;
  flowerMessage.classList.add('spoken');
  if (!reducedMotion) gsap.fromTo(flowerMessage, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: .6, overwrite: true });
}
function showFlowerMessage(index) {
  say(index === FLOWER_COUNT ? ROSE_MESSAGE : FLOWER_MESSAGES[index % FLOWER_MESSAGES.length]);
  if (petals.childElementCount < 20) shower(5);
  chime(580 + (index % 7) * 80);
  const found = scene ? scene.bloomedCount() : Math.min(fallbackFlower, FLOWER_COUNT);
  gardenNote.textContent = `${found} of ${FLOWER_COUNT} secrets`;
  gardenNote.classList.add('counting');
  if (found === FLOWER_COUNT) waitForHeart();
}

/* The petals leave almost at once; the eleventh secret stays readable until the heart is whole. */
let heartTimer = null;
let heartShown = false;
function waitForHeart() {
  if (heartShown || heartTimer) return;
  heartTimer = setTimeout(() => {
    heartTimer = null;
    if (current !== 'garden') return;
    heartShown = true;
    // Lay the heart out around the last message, which is taller, before it appears.
    const secret = flowerMessage.textContent;
    flowerMessage.textContent = HEART_MESSAGE;
    scene?.showHeart();
    flowerMessage.textContent = secret;
    [523, 659, 784, 1047].forEach((note, i) => setTimeout(() => chime(note), i * 200));
    heartTimer = setTimeout(() => {
      heartTimer = null;
      gardenNote.textContent = GARDEN_NOTE;
      say(HEART_MESSAGE);
    }, 2600);
  }, 400);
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
  showFlowerMessage(scene ? scene.bloomNext() : fallbackFlower++ % FLOWER_COUNT);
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
  // One span per word, so the pen can write them one after the other.
  text.split(' ').forEach((word, i) => {
    const span = document.createElement('span');
    span.className = 'word';
    span.textContent = word;
    p.append(i ? ' ' : '', span);
  });
  letterBody.appendChild(p);
});
const signatureEl = document.getElementById('letterSignature');
signatureEl.textContent = LETTER_SIGNATURE;

const envelope = document.getElementById('envelope');
const letterPaper = document.getElementById('letterPaper');
const letterHint = document.getElementById('letterHint');
const toFinale = document.getElementById('toFinale');
const finalHeart = document.getElementById('finalHeart');
const envelopeScene = document.getElementById('envelopeScene');
const HINT_SEAL = letterHint.textContent;
let letterOpened = false;
let letterShow = null;

function finishLetter() {
  letterHint.classList.add('hidden');
  finalHeart.classList.add('show');
  toFinale.classList.remove('hidden');
}

function readLetter() {
  letterPaper.classList.add('open');
  letterPaper.inert = false;
  letterPaper.scrollTop = 0;
  letterPaper.focus({ preventScroll: true });
}

/* The seal cracks, the paper slides out, unfolds in three, and he writes. */
function openEnvelope() {
  if (letterOpened) return;
  letterOpened = true;
  envelope.inert = true;
  letterHint.classList.add('hidden');
  chime(720);
  if (reducedMotion) {
    envelopeScene.classList.add('opened');
    readLetter();
    finishLetter();
    return;
  }

  // The folded sheet is the real letter's size, shrunk until its middle third fits inside.
  const paper = { w: letterPaper.offsetWidth, h: letterPaper.offsetHeight, top: letterPaper.offsetTop };
  const env = { w: envelope.offsetWidth, h: envelope.offsetHeight };
  const inside = Math.min((env.w * .92) / paper.w, (env.h * .9) / (paper.h / 3));
  const home = envelope.offsetTop + env.h / 2 - (paper.top + paper.h / 2);
  gsap.set('#sheet', { width: paper.w, height: paper.h, top: paper.top, xPercent: -50, y: home, scale: inside, autoAlpha: 1, zIndex: 2 });

  const words = [...letterBody.querySelectorAll('.word')];
  const PEN = .065;
  let follow = true;
  const letGo = () => { follow = false; };
  letterPaper.addEventListener('wheel', letGo, { once: true, passive: true });
  letterPaper.addEventListener('touchmove', letGo, { once: true, passive: true });

  letterShow = gsap.timeline({ onComplete: finishLetter })
    .to('.env-seal', { keyframes: { x: [0, -3, 3, -2, 0] }, duration: .3 })
    .to('.wax-left', { x: -26, y: 70, rotation: -50, autoAlpha: 0, duration: .8, ease: 'power2.in' })
    .to('.wax-right', { x: 30, y: 80, rotation: 60, autoAlpha: 0, duration: .8, ease: 'power2.in' }, '<.06')
    .to('.env-flap', { rotationX: 180, duration: .9, ease: 'power2.inOut' }, '-=.45')
    .set('.env-flap', { zIndex: 1, filter: 'brightness(.86)' }, '-=.45')
    .to('#sheet', { y: home - env.h * .8, duration: 1, ease: 'power2.inOut' })
    .set('#sheet', { zIndex: 6 })
    .to('.env', { y: 160, autoAlpha: 0, duration: .7, ease: 'power2.in' })
    .to('#sheet', { y: 0, scale: 1, duration: .9, ease: 'power3.inOut' }, '<')
    .to('.fold-top', { rotationX: 0, duration: .8, ease: 'power2.inOut' }, '-=.15')
    .to('.fold-bottom', { rotationX: 0, duration: .8, ease: 'power2.inOut' }, '-=.45')
    .call(() => {
      readLetter();
      letterHint.textContent = 'Touch the letter to see it all';
      letterHint.classList.remove('hidden');
    })
    .set('#sheet', { autoAlpha: 0 }, '+=.05')
    .fromTo(words, { clipPath: 'inset(-20% 100% -30% 0%)' }, {
      clipPath: 'inset(-20% -10% -30% 0%)',
      duration: .16,
      stagger: PEN,
      ease: 'none',
      onUpdate() {
        // Keep the line being written in view, until she scrolls for herself.
        const word = words[Math.min(words.length - 1, Math.floor(this.time() / PEN))];
        const end = word.offsetTop + word.offsetHeight + 40;
        if (follow && end > letterPaper.scrollTop + letterPaper.clientHeight) {
          letterPaper.scrollTo({ top: end - letterPaper.clientHeight * .55, behavior: 'smooth' });
        }
      },
    })
    .fromTo(signatureEl, { clipPath: 'inset(-20% 100% -20% 0%)' }, { clipPath: 'inset(-20% -5% -20% 0%)', duration: 1.4, ease: 'none',
      onStart: () => { if (follow) letterPaper.scrollTo({ top: letterPaper.scrollHeight, behavior: 'smooth' }); } }, '+=.3');
}
envelope.addEventListener('click', openEnvelope);
letterPaper.addEventListener('click', () => { if (letterShow && letterShow.progress() < 1) letterShow.progress(1); });

function closeLetter() {
  letterShow?.kill();
  letterShow = null;
  letterOpened = false;
  gsap.set(['.env', '.wax', '.fold', '#sheet', '.word', signatureEl], { clearProps: 'all' });
  envelopeScene.classList.remove('opened');
  envelope.inert = false;
  letterPaper.classList.remove('open');
  letterPaper.inert = true;
  finalHeart.classList.remove('show');
  toFinale.classList.add('hidden');
  letterHint.textContent = HINT_SEAL;
  letterHint.classList.remove('hidden');
}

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
  if (id === 'garden' && scene?.bloomedCount() === FLOWER_COUNT) waitForHeart();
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
  closeLetter();
  clearTimeout(heartTimer);
  heartTimer = null;
  heartShown = false;
  fallbackFlower = 0;
  gardenNote.textContent = GARDEN_NOTE;
  gardenNote.classList.remove('counting');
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
