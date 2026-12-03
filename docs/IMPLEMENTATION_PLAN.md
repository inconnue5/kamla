# Kamla — Implementation Plan (short)

## Current state
Vite static site, vanilla JS modules, Three.js + GSAP, GitHub Pages deploy from
`dist/`. Five local photos in `public/photos/`. Background YouTube audio (muted
autoplay + tap for sound) already works. Public repo `inconnue5/kamla`.

## Decisions
- Keep Vite + vanilla Three.js. React Three Fiber would require a full rewrite
  and adds weight without benefit for a linear experience.
- Web asset search was unavailable in this session, so roses will be carefully
  constructed procedural geometry (spiral layers, cupped petals, stems,
  leaves, stamens) — zero external dependencies and full control.
- Google Fonts (Cormorant Garamond + Caveat, both open-source) with local
  fallbacks. No paid libraries or backends.
- Copy rewritten with the `romantic-letter-writer` skill. No invented memories.

## Phases (in order)
1. Loading screen + cinematic intro with the requested copy.
2. Procedural rose garden: sway, wind, falling petals, pointer reaction, bloom
   on click revealing one-line romantic messages, one slowly opening rose.
3. Photo gallery: 3D depth, cinematic zoom, swipe, fullscreen, elegant captions.
4. Envelope → paper unfolds → handwritten letter appears gradually → heart.
5. Finale: brighter garden, glowing particles, rose heart, requested lines,
   infinity, replay.
6. UX: mobile-first, keyboard, touch, reduced motion, contrast, optional sound.
7. Performance: bounded particles, shared geometry, WebGL fallback, base paths.
8. QA: build, browser walkthrough, console, images, audio, reduced motion,
   Pages compatibility. No push without confirmation.
