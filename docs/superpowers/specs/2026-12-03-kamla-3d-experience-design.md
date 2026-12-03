# Kamla — 3D Experience (design)

Date: 2026-12-03

## Intent

Turn the existing 4-screen Valentine's gift (`inconnue5/kamla`) into a polished,
immersive 3D experience for Kamla, from Amine. Keep the original love letter and
promise intact; make the journey feel like a little world rather than a slideshow,
add new interactive chapters, and include the song "All of Me" by John Legend.

## Goals

- Real 3D with open-source **Three.js**: moon, drifting starfield, floating
  particles, five procedural flowers that bloom on tap, and a heart/bouquet finale.
- A real toolchain: **Vite** + npm (`dev`, `build`, `preview`), pinned deps,
  deployed to GitHub Pages at the **same URL** (`https://inconnue5.github.io/kamla/`).
- **GSAP** for screen choreography and smooth transitions; considered, accessible
  UI (keyboard navigation, focus states, ARIA labels, `prefers-reduced-motion`).
- New chapters beyond the original four: a "little universe" opening, a music
  moment with the official YouTube embed, "reasons I love you" cards, then the
  original letter and finale.
- Tone must be unmistakably romantic: warm candlelit rose/gold palette, soft
  serif type, gentle motion, handwritten-feel details. Include the user's line
  "maybe this can make your day" on the opening screen.
- Mobile-friendly and fast: WebGL fallback to a CSS-only version, lazy 3D init.

## Non-goals / anti-goals

- No backend, accounts, analytics, or data collection.
- No downloading, ripping, or re-hosting the copyrighted song. It plays from
  YouTube's official embed after a user gesture.
- No React Three Fiber rewrite — plain Three.js is enough for a linear gift.
- No invented private memories or claims about Kamla and Amine. Personal copy
  stays limited to what is already in the letter (names, the promise).

## Constraints

- Must remain free and deployable on GitHub Pages from the `main` branch.
- Must degrade gracefully when WebGL is unavailable or motion is reduced.
- Existing letter text must be preserved word-for-word.

## Approaches considered

- **A — Vite + Three.js + GSAP (chosen).** Real 3D and a real toolchain without a
  framework rewrite. Requires updating `pages.yml` to publish `dist/`.
- **A− — same, original story only.** Rejected: user asked for new chapters.
- **B — React Three Fiber + Drei.** More advanced architecture, but a large
  rewrite and heavier bundle than a linear 4–7 screen gift warrants.
- **C — static page with Three.js from a CDN.** Rejected: no toolchain, runtime
  CDN dependency, contradicts "install all tools".

## How it will be built (decided)

- Vite project at repo root: `package.json`, `vite.config.js`, `index.html`,
  `src/main.js`, `src/style.css`, `src/scenes/*`, `src/music.js`.
- Three.js core + `three/examples` postprocessing (`EffectComposer`,
  `UnrealBloomPass`) — no extra paid or proprietary assets.
- Screens: `intro` → `universe` → `garden` → `music` → `reasons` → `letter` → `final`.
- Music: YouTube IFrame embed of `450p7goxZqg` behind a "Play our song" button
  (user gesture required for sound); no autoplay with audio.
- Accessibility: visible focus rings, `aria-label`s, keyboard activation of
  flowers, `prefers-reduced-motion` disables particle/bloom motion, semantic
  headings, and a CSS fallback scene if WebGL fails.
- Deployment: `pages.yml` builds with `npm ci && npm run build` and uploads
  `./dist`; Pages already enabled as `workflow` build type.

## Left to the builder

Final colour grading, easing values, 3D geometry detail, and responsive tweaks —
these are craft decisions within the chosen approach.
