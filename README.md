# NudgeZero

> **Stop procrastinating in 10 seconds.** A minimalist, monochrome, mobile-first voice PWA that turns a messy 15-second voice rant (in English or any of **10 Indian languages**) into a real psychological blocker diagnosis, a spoken nudge, and an executable artifact.

Built solo for the **Sarvam AI Year-End Hackathon (Resolution 05 — Stop Procrastinating)**.

---

## Why NudgeZero?

Procrastination is rarely laziness — in mood-regulation psychology (Pychyl & Sirois), people stall because starting triggers **ambiguity**, **activation dread**, **perfectionism**, or **delayed reward**.

Instead of guilt-inducing streak trackers, NudgeZero removes friction immediately:
1. **Tap & rant** for up to 30 seconds (or type).
2. **Diagnose** *why* you're stalling with real calibrated probabilities from **Sarvam Prism**.
3. **Execute** right now — hear a short voice nudge in your language and get an immediately usable artifact:
   - **Gym / Movement** → 15-min Minimum Viable Workout + rest timer
   - **Books / Reading** → Upload up to 3 pages/PDF (Document AI) → 60-second spoken recap + 1 active-recall question
   - **Skill / Coding** → 10-min micro-drill with 3 checkable steps + focus timer
   - **Post Online** → Crisp X / LinkedIn draft from your raw voice rant + one-tap Copy

---

## Sarvam AI Stack (6 Distinct Products)

Each product lives in its own isolated module under `server/services/sarvam/`:

| Step | Product | Module | Purpose |
| :--- | :--- | :--- | :--- |
| 1. Hear | **Saaras v4** (`saaras:v4`) | `server/services/sarvam/saaras.js` | Voice rant STT (`codemix` mode, 30s REST cap, 10 Indian langs) |
| 2. Diagnose | **Sarvam Prism** (`sarvam-prism`) | `server/services/sarvam/prism.js` | Batched probabilistic classification (`blocker_type`, `mode`, `should_shrink`, `friction_score`) |
| 3. Execute | **Sarvam 105B** (`sarvam-105b`) | `server/services/sarvam/llm105b.js` | Strict JSON executable artifact + native-script spoken nudge |
| 4. Speak | **Sarvam's latest TTS model** | `server/services/sarvam/tts.js` | Env-configured TTS (`SARVAM_TTS_MODEL`, public default `bulbul:v4-flash`) |
| 5. Localize | **Mayura / Sarvam Translate** | `server/services/sarvam/translate.js` | Language ID (`/text-lid`) + on-demand translation across 10 Indian languages |
| 6. Read | **Document AI** (Sarvam Vision) | `server/services/sarvam/documentAi.js` | Books Mode schema extraction (PDF/image, hard-capped at 3 pages) |

---

## 10 Indian Languages Supported End-to-End

| # | Language | Code | Native Script |
|---|---|---|---|
| 1 | Hindi | `hi-IN` | हिन्दी |
| 2 | Kannada | `kn-IN` | ಕನ್ನಡ |
| 3 | Tamil | `ta-IN` | தமிழ் |
| 4 | Telugu | `te-IN` | తెలుగు |
| 5 | Malayalam | `ml-IN` | മലയാളം |
| 6 | Marathi | `mr-IN` | मराठी |
| 7 | Gujarati | `gu-IN` | ગુજરાતી |
| 8 | Bengali | `bn-IN` | বাংলা |
| 9 | Punjabi | `pa-IN` | ਪੰਜਾਬੀ |
| 10 | Odia | `od-IN` | ଓଡ଼ିଆ |

*(English `en-IN` and `Auto / Code-Mix` are also supported.)*

---

## Quick Start

### Prerequisites
- Node.js **22+** (uses built-in `node:sqlite`; tested on Node 26)
- A Sarvam AI API key from [Indus](https://indus.sarvam.ai/key-management)

### Setup
```bash
# 1. Install dependencies
npm run install:all

# 2. Configure environment
cp .env.example .env
# Add your SARVAM_API_KEY in .env

# 3. Run backend (port 3001) and frontend (port 5173) in two terminals
npm run dev:server
npm run dev:client
```

For production build & single-server hosting:
```bash
npm run build
npm start
```

---

## Credit & Reliability Guardrails

Built into `server/middleware/guardrails.js` and tracked in SQLite (`credit_events`):
- **Audio cap:** 30s (matches Saaras v4 REST limit)
- **TTS cap:** 500 chars standard / 1,200 chars book recap
- **Document AI cap:** 3 pages per upload; polling interval >= 5s
- **Error handling:** HTTP `402` stops immediately (zero retries); `429`/`503` retry with exponential backoff (max 2 retries)
- **Live telemetry:** Click the `₹` pill in the top bar to inspect estimated credit usage by Sarvam product

---

## Project Structure

```text
sarvam-winter-hackathon/
├── client/                  # React + Vite + Tailwind monochrome mobile-first PWA
│   ├── public/              # manifest.json, sw.js, icon.svg
│   └── src/
│       ├── components/      # LanguagePill, VoiceOrb, PrismDiagnosisBadge, ActionArtifactCard, FocusTimer, BookPageUploader
│       └── App.tsx
├── server/                  # Node.js + Express + built-in node:sqlite
│   ├── config/languages.js  # 10 Indian languages + en-IN persona mapping
│   ├── middleware/guardrails.js
│   ├── db.js
│   ├── index.js
│   └── services/sarvam/     # saaras.js, prism.js, llm105b.js, tts.js, translate.js, documentAi.js
├── .env.example
└── PLAN_AND_HANDOFF.md
```

---

## Links
- **Live Demo:** *TBD (Day 3 deploy)*
- **Demo Video:** *TBD (Day 4)*
- **License:** MIT
