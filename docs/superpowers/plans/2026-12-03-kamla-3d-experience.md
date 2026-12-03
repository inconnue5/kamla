# Kamla 3D Experience Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the CSS-only 4-screen gift with a Vite + Three.js + GSAP 3D experience, add new chapters plus the official "All of Me" YouTube embed, and keep it live at `https://inconnue5.github.io/kamla/`.

**Architecture:** One persistent Three.js canvas sits behind semantic HTML screens; GSAP drives both DOM screen transitions and camera/scene states. Vite builds to `dist/`, and the existing Pages workflow publishes that folder. No backend, no runtime CDN.

**Tech Stack:** Vite, vanilla JS modules, Three.js (incl. `three/examples` postprocessing), GSAP, YouTube IFrame API.

**Spec:** `docs/superpowers/specs/2026-12-03-kamla-3d-experience-design.md`

## Global Constraints

- Original letter text preserved word-for-word.
- Include the exact line "maybe this can make your day" on the opening screen.
- Music plays only from the official YouTube embed after a user gesture; never autoplay with sound, never re-host the track.
- Must work at `/kamla/` (GitHub Pages project path) and on mobile.
- Respect `prefers-reduced-motion`; provide a non-WebGL CSS fallback.
- Deploy from `main` via `.github/workflows/pages.yml` using `npm ci && npm run build` and `path: ./dist`.

## Review Focus

- No WebGL / context loss: page still readable and navigable → CSS fallback test in browser with WebGL disabled.
- Reduced motion: particle/bloom motion off, screens still usable → emulate `prefers-reduced-motion: reduce` and verify no continuous animation.
- Sound autoplay policy: no console errors, audio starts only after the Play click → check console and network on first load.
- Deep link / reload at `/kamla/`: assets resolve, no blank page → verify built site at the Pages URL.
- Keyboard and small screens: every flower, reason card and button reachable and tappable → tab-through and 375px viewport check.

---

### Task 1: Toolchain and deployment

**Files:**
- Create: `package.json`, `vite.config.js`, `.gitignore`
- Modify: `.github/workflows/pages.yml`

**Interfaces:**
- Produces: `npm run dev`, `npm run build`, `npm run preview`; build output in `dist/` with `base: '/kamla/'`.

- [ ] **Step 1: Add package.json with pinned deps and scripts**
  Create `package.json` with `three`, `gsap` as dependencies and `vite` as devDependency; scripts: `dev`, `build`, `preview`.
- [ ] **Step 2: Add vite.config.js**
  Set `base: '/kamla/'` and `build.outDir: 'dist'`.
- [ ] **Step 3: Update pages.yml**
  Add `actions/setup-node@v4` (node 20, npm cache), `npm ci`, `npm run build`, and change artifact upload path to `./dist`. Keep `configure-pages@v5` and `deploy-pages@v4`.
- [ ] **Step 4: Verify build**
  Run `npm install` then `npm run build`; expect `dist/index.html` and hashed assets.
- [ ] **Step 5: Commit**
  `git add package.json package-lock.json vite.config.js .gitignore .github/workflows/pages.yml && git commit -m "feat: add Vite toolchain and Pages build"`

### Task 2: Markup and visual design system

**Files:**
- Modify: `index.html`
- Create: `src/style.css`

**Interfaces:**
- Produces: screens with ids `intro`, `universe`, `garden`, `music`, `reasons`, `letter`, `final`; buttons with `data-next`; flower buttons `.flower` (5); reason cards `.reason` (5); music button `#playSong`; iframe host `#songPlayer`.

- [ ] **Step 1: Rewrite index.html screens**
  Keep the original letter paragraphs unchanged. Add exact copy "maybe this can make your day" to `#intro`. Add screens per spec with semantic headings, `aria-label`s, and a `#webglFallback` element.
- [ ] **Step 2: Write src/style.css**
  Candlelit rose/gold palette, serif display type, frosted cards, glow buttons, screen transitions, flower/reason grid, responsive rules for <=720px height and <=600px width, `:focus-visible` rings, and `@media (prefers-reduced-motion: reduce)` disabling decorative animation.
- [ ] **Step 3: Verify in browser**
  Run `npm run dev`, open the local URL, check all seven screens render without overflow at 1280x800 and 375x667.
- [ ] **Step 4: Commit**

### Task 3: Three.js scene module

**Files:**
- Create: `src/scene.js`

**Interfaces:**
- Exports `createScene(canvas, { reducedMotion })` returning `{ setScreen(id), bloomFlower(index), resize(), dispose() }`.
- Consumes: screen id strings from Task 2.

- [ ] **Step 1: Implement renderer, camera, starfield and moon**
  Use `WebGLRenderer` with alpha, `PerspectiveCamera`, a Points starfield, and a soft glowing moon sprite/sphere; handle `resize()`.
- [ ] **Step 2: Add garden flowers and bloom effect**
  Five procedural flower meshes (stem + petals via `LatheGeometry`/`SphereGeometry`), initially dim; `bloomFlower(i)` animates scale/emissive with GSAP and sets a bloom trigger.
- [ ] **Step 3: Add EffectComposer + UnrealBloomPass**
  Import from `three/examples/jsm/...`; disable/lessen bloom when `reducedMotion`. Guard creation in try/catch for WebGL failure.
- [ ] **Step 4: Verify**
  In browser, confirm the canvas renders, all five `bloomFlower()` calls work, and no console errors.
- [ ] **Step 5: Commit**

### Task 4: App orchestration and music

**Files:**
- Create: `src/main.js`, `src/music.js`

**Interfaces:**
- Consumes: `createScene` from Task 3; DOM ids/classes from Task 2.
- Produces: working navigation, flower counter, reason reveal, music play, replay reset.

- [ ] **Step 1: Implement src/music.js**
  `createMusic({ host, videoId })` loads the YouTube IFrame API, creates a player in `#songPlayer` with the official embed (`450p7goxZqg`), and exposes `play()` and `pause()`; only called from a click handler.
- [ ] **Step 2: Implement src/main.js navigation**
  Screen switching via `data-next`, GSAP fade/slide transitions, scene state per screen, `chime()` via WebAudio (unchanged behaviour).
- [ ] **Step 3: Implement interactions**
  Flower taps (5 → reveal continue button), reason card taps (reveal message), `#playSong` calls `music.play()`, `#replay` resets all state and returns to `intro`.
- [ ] **Step 4: Verify end-to-end**
  Click through all seven screens, tap all flowers and reasons, play/pause the song, replay; check console is clean.
- [ ] **Step 5: Commit**

### Task 5: Deploy and verify live site

**Files:** none (repo state only)

- [ ] **Step 1: Push main**
  `git push origin main` and watch the Pages workflow to completion.
- [ ] **Step 2: Verify live**
  Fetch `https://inconnue5.github.io/kamla/` and confirm the new copy, screens and assets load.
- [ ] **Step 3: Report**
  Give the user the live URL and a short summary of what changed.
