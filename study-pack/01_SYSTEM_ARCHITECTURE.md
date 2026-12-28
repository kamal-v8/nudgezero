# 01 — System Architecture & Request Lifecycle

## Tech Stack
- **Frontend (`client/`):** React 19 + TypeScript + Vite 6 + Tailwind CSS v4 (PWA: `manifest.json`, `sw.js`, open-zero icons, Web Audio recorder, WebGL OKLab `GradientBackdrop` shader, floating X-style bottom pill dock).
- **Backend (`server/`):** Node.js + Express + `sarvamai` SDK + `node:sqlite` (`DatabaseSync`, with atomic JSON file fallback in `server/data/nudgezero-data.json`).
- **Hosting:** Single Railway web service (`NODE_ENV=production`) — Express serves both `/api/*` and the built `client/dist/` static SPA.

---

## Primary Voice & Memory Flow (`POST /api/nudge`)

```mermaid
flowchart LR
    U["User (Voice / Text)"] --> A["1. Saaras v4\n(STT, max 30s)"]
    A --> B["2. Mayura / Translate\n(LID + Indic->EN normalize)"]
    B --> C["3. Sarvam Prism\n(Blocker + Mode + Shrink + Friction)"]
    B --> M["4. EmbeddingGemma 2\n(256d Past-Win Memory Match)"]
    C --> D["5. Sarvam 105B\n(Tailored Plan + Script)"]
    M --> D
    D --> E["6. Sarvam TTS\n(Spoken audio in target language)"]
    E --> F["SQLite + Move Tab"]
```

Why **step 2** runs *before* **step 3**: Prism classifies English text far more accurately than raw Kannada/Tamil/Hindi script. Normalizing Indic input to English first pushed Kannada classification to ~95%.

---

## Interactive Follow-Up Flows
1. **Smart Clarifying Chips (`POST /api/nudge/clarify`):** Before building a plan for a vague rant (`"I'm too lazy to go to the gym"`), `Ask me` returns 2–3 tappable questions (`Where are you?`, `How do you feel?`, `How much time?`). Tapping chips sends `contextAnswers` into `POST /api/nudge` so `Sarvam 105B` generates a tailored, multi-exercise / multi-step plan.
2. **Talk Back / Adjust (`POST /api/nudge/refine`):** Inside `Move`, users type or **speak** (*"No dumbbells, 10 minutes only"*). Voice replies go through **Sarvam Dictate (`POST /v2/dictate`)** for clean, punctuated, filler-free text → `Sarvam 105B` updates the plan → `Sarvam TTS` speaks the new nudge → SQLite updates the session.
3. **Books PDF / Photo (`POST /api/books/analyze-stream`):** Uploads up to 3 pages (max 10 MB), streams SSE progress (`CloudLoader`) through **Document AI** → `Sarvam 105B` 60s recap + active-recall question → `Sarvam TTS`. Graded by `POST /api/books/recall`.

---

## All 18 Backend API Endpoints (`server/index.js`)

| Method & Path | Purpose | Guard / Limit |
| :--- | :--- | :--- |
| `GET /api/health` | Status, storage engine, **8 products**, limits (zero secrets) | Public |
| `GET /api/languages` | Supported 10 Indian languages + `en-IN` | Public |
| `GET /api/credits` | Spend telemetry + Credit Shield status | **Admin-only (`ADMIN_TOKEN`, 403 publicly)** |
| `GET /api/stats` | `movesStartedToday` + `totalCompleted` | Public |
| `GET /api/sessions` | Recent saved moves (cost fields stripped) | Public |
| `PATCH /api/sessions/:id/complete` | Toggle move done/undone | Public |
| `DELETE /api/sessions` | Clear history (client supports Undo toast) | Public |
| `POST /api/sessions/restore` | Restore cleared history for Undo | Public |
| `POST /api/nudge` | Main voice/text loop (Saaras → LID/Translate → Prism → EmbeddingGemma 2 → 105B → TTS) | `nudgeLimit` + demo cache + `spendGuard` |
| `POST /api/nudge/clarify` | Generates 2–3 fast tappable follow-up questions | `utilityLimit` + `spendGuard` |
| `POST /api/nudge/refine` | Multi-turn **Talk back** plan adjuster (**Dictate** for voice!) | `utilityLimit` + `spendGuard` |
| `POST /api/nudge/shrink` | Cuts Gym/Skill/General plan down to 2 min | `utilityLimit` + `spendGuard` |
| `POST /api/books/analyze` | Non-streaming book upload | `bookLimit` + `spendGuard` |
| `POST /api/books/analyze-stream` | SSE-streaming book upload (used by UI) | `bookLimit` + `spendGuard` |
| `POST /api/books/recall` | Voice/text active recall grading | `nudgeLimit` + `spendGuard` |
| `POST /api/dictate` | Standalone clean voice-to-text via `dictate-v1` | `utilityLimit` + `spendGuard` |
| `POST /api/translate` | Translate across 10 languages (resolves `'auto'` via LID!) | `utilityLimit` + `spendGuard` |
| `POST /api/tts` | On-demand speech synthesis | `utilityLimit` + `spendGuard` |

---

## Key Frontend Components (`client/src/components/`)

| File | Responsibility |
| :--- | :--- |
| `App.tsx` | 4-tab shell, floating X-style bottom pill dock, `"Rant it out. Move in ten."` hero, `Ask me` clarify chips, URL-synced `?tab=` & `?design=`, `⌘K` listener |
| `VoiceOrb.tsx` | Tactile mic orb (`"Rant in any language"`), 60fps canvas waveform, `MediaRecorder` MIME detection, 30s countdown, live `energyRef` feed |
| `GradientBackdrop.tsx` | Single-pass WebGL OKLab fragment shader (`Silk` on mic/loading/Focus mode, `Ribbon` on `aurora`), zero idle GPU/timers |
| `ActionArtifactCard.tsx` | Gym checklist, Books recall studio, Skill drill, Post X/LinkedIn editor, **Memory match** link, **Talk back** adjuster, `Make it smaller`, portaled mobile `Translate` sheet |
| `AudioStrip.tsx` | Single play/pause toggle + equalizer bars + readable quote |
| `FocusTimer.tsx` | Work/Rest timer + portaled full-screen Focus mode with SVG radial arc + `GradientBackdrop` |
| `BookPageUploader.tsx` | Compact clip button + Books dropzone with SSE steps + `CloudLoader` |
| `CloudLoader.tsx` | Scoped Uiverse SVG gooey cloud animation (`useId()`-namespaced IDs) |
| `PipelineTraceDrawer.tsx` | Portaled `role="dialog"` showing Prism probabilities + per-step latency (`ms` only, zero cost fields) |
| `DesignStudio.tsx` | 8 live editions (`obsidian`, `editorial`, `hardware`, `swiss`, `wabisabi`, `aurora`, `monolith`, `terminal`) |
| `QuickPalette.tsx` | `⌘K` / `Ctrl+K` quick jump modal (`role="dialog"`) |
| `LanguagePill.tsx` | Dropdown selector for `Auto mix` + 10 Indian languages |

*Important CSS lesson:* `animate-rise` keeps a `transform` on `ActionArtifactCard`, which traps child `position: fixed` modals underneath `<header>`/`<nav>`. Portaling `PipelineTraceDrawer`, `FocusTimer` overlay, and the mobile `Translate` sheet into `document.body` via `createPortal` solves it permanently.
