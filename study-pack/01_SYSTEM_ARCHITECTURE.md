# 01 — System Architecture & Request Lifecycle

## Tech Stack
- **Frontend (`client/`):** React 19 + TypeScript + Vite 6 + Tailwind CSS v4 (PWA: `manifest.json`, `sw.js`, icons, Web Audio recorder, WebGL OKLab shader).
- **Backend (`server/`):** Node.js + Express + `sarvamai` SDK + `node:sqlite` (`DatabaseSync`, with atomic JSON file fallback in `server/data/nudgezero-data.json`).
- **Hosting:** Single Railway web service (`NODE_ENV=production`) — Express serves both `/api/*` and the built `client/dist/` static SPA.

---

## Primary Voice Flow (`POST /api/nudge`)

```mermaid
flowchart LR
    U["User (Voice / Text)"] --> A["1. Saaras v4\n(STT, max 30s)"]
    A --> B["2. Mayura / Translate\n(LID + Indic->EN normalize)"]
    B --> C["3. Sarvam Prism\n(Blocker + Mode + Shrink + Friction)"]
    C --> D["4. Sarvam 105B\n(Structured JSON artifact + script)"]
    D --> E["5. Sarvam TTS\n(Spoken audio in target language)"]
    E --> F["SQLite + Client Move Tab"]
```

Why **step 2** runs *before* **step 3**: Prism classifies English text much more accurately than raw Kannada/Tamil/Hindi script. Normalizing Indic input to English first pushed Kannada book-vs-gym accuracy up sharply (to ~95% in testing).

---

## Secondary Flow: Books PDF / Photo (`POST /api/books/analyze-stream`)
1. Client uploads a PDF or photo (max 10 MB, capped at **3 pages**).
2. Backend streams Server-Sent Events (`progress` → `done` / `error`) so `CloudLoader` shows real step updates:
   - Uploading → **Document AI** extract (polling >= 5s) → **Sarvam 105B** 60s recap + 1 active-recall question → **Sarvam TTS** spoken audio.
3. User can then speak or type their recall answer (`POST /api/books/recall`), graded by **Sarvam 105B** with a score % and feedback.

---

## All Backend API Endpoints (`server/index.js`)

| Method & Path | Purpose | Guard / Limit |
| :--- | :--- | :--- |
| `GET /api/health` | Status, storage engine, 6 products, limits (zero secrets) | Public |
| `GET /api/languages` | Supported 10 Indian languages + `en-IN` | Public |
| `GET /api/credits` | Spend telemetry + Credit Shield status | **Admin-only (`ADMIN_TOKEN`, 403 publicly)** |
| `GET /api/stats` | `movesStartedToday` + `totalCompleted` | Public |
| `GET /api/sessions` | Recent saved moves (cost fields stripped) | Public |
| `PATCH /api/sessions/:id/complete` | Toggle move done/undone | Public |
| `DELETE /api/sessions` | Clear history (client supports Undo toast) | Public |
| `POST /api/sessions/restore` | Restore cleared history for Undo | Public |
| `POST /api/nudge` | Main voice/text loop (Saaras → LID/Translate → Prism → 105B → TTS) | `nudgeLimit` + demo cache + `spendGuard` |
| `POST /api/nudge/shrink` | Cuts an existing Gym/Skill/General plan down to 2 min | `utilityLimit` + `spendGuard` |
| `POST /api/books/analyze` | Non-streaming book upload | `bookLimit` + `spendGuard` |
| `POST /api/books/analyze-stream` | SSE-streaming book upload (used by UI) | `bookLimit` + `spendGuard` |
| `POST /api/books/recall` | Voice/text active recall grading | `nudgeLimit` + `spendGuard` |
| `POST /api/translate` | Translate text across 10 languages (resolves `'auto'` via LID!) | `utilityLimit` + `spendGuard` |
| `POST /api/tts` | On-demand speech synthesis | `utilityLimit` + `spendGuard` |

---

## Key Frontend Components (`client/src/components/`)

| File | Responsibility |
| :--- | :--- |
| `App.tsx` | 4-tab shell (`Speak`, `Move`, `History`, `Settings`), URL-synced `?tab=` & `?design=`, `⌘K` listener, live `GradientBackdrop` mount |
| `VoiceOrb.tsx` | Tactile mic button + 60fps canvas waveform + `MediaRecorder` MIME detection + 30s countdown + writes live audio energy into `energyRef` |
| `GradientBackdrop.tsx` | WebGL OKLab fragment shader (`Silk` on mic/loading/focus, `Ribbon` on `aurora`), pauses completely when idle/hidden |
| `ActionArtifactCard.tsx` | Renders Gym checklist, Books recall studio, Skill 3-step drill, Post X/LinkedIn editor, `Make it smaller`, `Translate` (mobile bottom sheet via `createPortal`) |
| `AudioStrip.tsx` | Single play/pause toggle + animated equalizer bars + readable spoken quote |
| `FocusTimer.tsx` | Work/Rest countdown timer + portaled full-screen Focus mode with SVG radial arc + `GradientBackdrop` |
| `BookPageUploader.tsx` | Compact clip button (in composer) + Books dropzone with SSE step list + `CloudLoader` |
| `CloudLoader.tsx` | Scoped Uiverse SVG gooey cloud animation (`useId()`-namespaced IDs) |
| `PipelineTraceDrawer.tsx` | Portaled `role="dialog"` showing Prism probabilities + per-step latency (`ms` only, zero cost fields) |
| `DesignStudio.tsx` | 8 live-switchable editions (`obsidian`, `editorial`, `hardware`, `swiss`, `wabisabi`, `aurora`, `monolith`, `terminal`) |
| `QuickPalette.tsx` | `⌘K` / `Ctrl+K` quick jump modal |
| `LanguagePill.tsx` | Dropdown selector for `Auto mix` + 10 Indian languages |
