# NudgeZero

Turn what you are putting off into one small, doable move in under 10 seconds.
Built solo for the **Sarvam AI Year-End Hackathon** (Resolution 05: Stop Procrastinating).

| Link | Status |
| :--- | :--- |
| Live App | https://nudgezero-production.up.railway.app |
| Demo Video | [Watch on YouTube](https://youtu.be/coOXJLTJc7k) |
| Track | Resolution 05: Stop Procrastinating |
| Sarvam APIs | **8 distinct products** wired end-to-end |
| Languages | **10 Indian languages** + English and code-mix |

---

## Screenshots

| Speak (Matte Obsidian) | Speak (Aurora WebGL Ribbon) |
| :---: | :---: |
| ![Speak View](docs/screenshots/speak.png) | ![Aurora WebGL View](docs/screenshots/aurora.png) |

| Move (Execution & Recall) |
| :---: |
| ![Move View](docs/screenshots/move.png) |

---

## How It Works

Procrastination is rarely laziness. In mood-regulation psychology (Pychyl and Sirois), people stall because starting triggers ambiguity, activation dread, perfectionism, or delayed reward.

NudgeZero replaces guilt-inducing streak trackers with a calm, voice-first loop across four everyday goals (**Gym**, **Books**, **Skill**, **Post**):

1. Speak or type what you are avoiding in English or any of 10 Indian languages.
2. NudgeZero detects the language, normalizes Indic text for accurate classification, and diagnoses the real blocker with calibrated probabilities.
3. You get one calm spoken nudge and an immediately usable tool: a workout checklist and timer, a 60-second book recap with active recall, a 10-minute micro-drill, or a ready-to-copy X and LinkedIn post.
4. Still feels too heavy? Tap **Make it smaller** to cut the task down to a 2-minute starter.

---

## Architecture and 8-API Sarvam Pipeline

```mermaid
flowchart LR
    U["User (Voice / Text / PDF)"] --> S["Saaras v4 (STT)"]
    U --> D["Document AI (Books PDF/IMG)"]
    U --> L["Mayura LID (/text-lid)"]
    S --> L
    L --> T["Sarvam Translate (Indic to EN)"]
    T --> P["Sarvam Prism (Blocker + Shrink)"]
    T --> E["EmbeddingGemma 2 (Memory Match)"]
    D --> P
    P --> G["Sarvam 105B (Plan / Clarify / Refine)"]
    E --> G
    G --> V["Sarvam TTS (Spoken Nudge)"]
    G --> O["Move View (Checklist / Timer / Talk Back)"]
    V --> O
```

### Sarvam Products Deep Dive

| Product | Module | Responsibility | Observed Latency | Est. Cost |
| :--- | :--- | :--- | :--- | :--- |
| **Saaras v4** | `server/services/sarvam/saaras.js` | Voice codemix transcription (30s REST cap, cross-browser MIME normalization) | 700 to 1,000 ms | Rs 0.49 / min |
| **Sarvam Dictate** | `server/services/sarvam/dictate.js` | Clean punctuated voice dictation (`POST /v2/dictate`, `or-IN` for Odia, `degraded` check) powering voice plan adjustments & `/api/dictate` | ~600 to 1,100 ms | Rs 0.50 / min (unbilled if degraded) |
| **Mayura / Sarvam Translate** | `server/services/sarvam/translate.js` | Runs inside `/api/nudge`: language ID (`/text-lid`) + Indic-to-English normalization before Prism + on-demand 10-language translation (`mode: formal`, auto-LID resolution) | 799 to 1,256 ms | Rs 2 / 1K chars (LID Rs 0.35 / 1K) |
| **Sarvam Prism** | `server/services/sarvam/prism.js` | Single batched call returning `blocker_type`, `mode`, `should_shrink`, and `friction_score` probabilities | 140 to 182 ms | Rs 4 / 1M in, Rs 0 out |
| **EmbeddingGemma 2** | `server/services/sarvam/embeddings.js` | Semantic memory recall (`POST /v2/embeddings`, 256d client-truncated unit vectors) resurfacing past similar moves & completed wins | ~200 to 400 ms | Rs 2 / 1M in, Rs 0 out |
| **Sarvam 105B** | `server/services/sarvam/llm105b.js` | Deep JSON plans, smart clarifying chips (`/api/nudge/clarify`), multi-turn **Talk back** adjuster (`/api/nudge/refine`), 2-min shrink, and active-recall evaluation (`reasoning_effort: null`) | 594 to 699 ms | Rs 10 in / Rs 25 out per 1M |
| **Document AI** | `server/services/sarvam/documentAi.js` | Books Mode structured extraction (3-page cap, >=5s polling, SSE live progress) | 5 to 15 s (async) | Rs 1 / page (basic) |
| **Sarvam TTS** | `server/services/sarvam/tts.js` | Env-configured voice synthesis (`SARVAM_TTS_MODEL`, public fallback `bulbul:v4-flash`) | 400 to 900 ms | Rs 2 / 1K chars |

A full text-to-action run costs roughly **Rs 0.06** without audio or **Rs 0.24** with spoken audio. Across 27 live test calls during development, total estimated spend stayed around **Rs 2.19 / 1,000 credits**.

---

## 10 Indian Languages Supported End-to-End

| # | Language | Code | Native Script |
| :---: | :--- | :--- | :--- |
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

English (`en-IN`) and `Auto / Code-Mix` are also supported.

---

## Credit Guardrails and Reliability

Implemented in `server/middleware/guardrails.js` and tracked locally in `credit_events`:

- Audio recording and upload capped at **30 seconds** (matches Saaras v4 REST limit).
- TTS synthesis capped at **500 characters** (1,200 characters for book recaps).
- Document AI capped at **3 pages** per upload with **>= 5 second** polling.
- HTTP `402` (exhausted credits) stops immediately with zero retries.
- HTTP `429` / `502` / `503` retry with exponential backoff (max 2 retries).
- Storage uses built-in `node:sqlite` on Node 22.14+ and gracefully falls back to an atomic local JSON store if SQLite is unavailable on the host runtime.

---

## Local Setup (3 Steps)

```bash
# 1. Install server and client dependencies
npm run install:all

# 2. Add your Sarvam API key
cp .env.example .env

# 3. Build and run (single server on port 3001)
npm run build && npm start
```

For hot-reload development, run `npm run dev:server` (port `3001`) and `npm run dev:client` (port `5173`) in two terminals.

---

## Deploy on Railway

This repo ships with [railway.json](railway.json) so one Node service serves both the built PWA (`client/dist`) and `/api/*` with zero CORS configuration:

1. Create a **New Project** on Railway and connect `kamal-v8/nudgezero` (`main` branch).
2. Railway automatically reads `railway.json` (`npm run install:all && npm run build`, `npm start`, healthcheck `/api/health`).
3. Set `SARVAM_API_KEY`, `NODE_ENV=production`, and optional private `SARVAM_TTS_MODEL` / `SARVAM_TTS_BASE_URL` in Railway service variables.
4. Generate a public domain (`*.up.railway.app`).

Live deployment: https://nudgezero-production.up.railway.app

---

## License

MIT
