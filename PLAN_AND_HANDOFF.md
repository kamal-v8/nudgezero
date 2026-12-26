# PLAN_AND_HANDOFF.md: Sarvam Year-End Hackathon (Solo Build)

## 1. Locked Strategic Decisions & New Rules Alignment
* **Workspace:** `/home/kamal/Documents/1_Projects/2_Hackthons&stuff/sarvam-winter-hackathon` (existing files: `HACKATHON_BRIEF.md`, `PROGRESS_TRACKER.md`, `sarvam-hackathon-rank.png`).
* **Developer:** Solo dev (Kamal V).
* **Main Track:** Resolution 05 (Stop Procrastinating: "An agent that gets everyday tasks done for you").
* **Form Factor:** Minimalist, monochrome, native-feeling **Mobile-First Voice PWA** (desktop-compatible, zero-install live URL for judges, home-screen installable, tactile Hold-to-Talk button, Web Audio waveform, `navigator.vibrate` haptics). Optional Day 4 stretch goal: Telegram voice webhook hitting the same backend.
* **Confidentiality Rule (CRITICAL):**
  * Never commit, log, print, or mention the unreleased preview TTS model name or preview URL anywhere in the repo, git commit messages, README, UI, checkpoints, or social posts.
  * Load TTS config strictly from `.env` (`SARVAM_TTS_MODEL`, optional `SARVAM_TTS_BASE_URL`).
  * In `.env.example`, use only the public fallback `SARVAM_TTS_MODEL=bulbul:v4-flash`.
  * In all public docs, UI labels, and social posts, refer to it strictly as **"Sarvam's latest TTS model"** (or **Bulbul TTS**).

## 2. Updated Uncapped Leaderboard Scoring (Target: 250+ pts + Tie-Breaker Edge)
The 100-point cap has been removed. Same-score ties go to whoever submitted their first update or post earlier.

| Category | New Scoring Rule | Our Target |
| :--- | :--- | :--- |
| **Progress** | Started (10), Building (30), Shipped (50) | **50 pts** |
| **Sarvam Products** | 10 each for first 3, then 5 each after | **45 pts** (6 distinct products) |
| **Daily Commits** | 5/day + 15 bonus for all 5 days | **40 pts** (Dec 25 to 29) |
| **Indian Languages** | 2 each, up to 10 languages | **20 pts** (all 10 supported end-to-end) |
| **Live Link** | 10 pts | **10 pts** |
| **Demo Video** | 10 pts | **10 pts** |
| **Clear README** | 5 pts | **5 pts** |
| **Product Feedback** | 10 pts (`tally.so/r/EqK2bo`) | **10 pts** |
| **Social Posts** | 4 each, up to 5/day | **40 to 60+ pts** (2 to 3 high-signal posts/day) |
| **Project Score** | Up to 50 pts (reviewer quality score) | **Maximize via polish, real UX, & zero fluff** |
| **Daily Checkpoints** | 1/day until Dec 29 (bonus for final review) | **5/5 submitted** (Checkpoint 1 due Dec 25, 11:59 PM IST) |

## 3. Product Concept: "NudgeZero"
An anti-procrastination **execution agent** grounded in Pychyl & Sirois's mood-regulation model. Instead of showing guilt-inducing streaks, it converts a messy 15-second voice rant (in English or any of 10 Indian languages/code-mix) into:
1. A live **blocker diagnosis** with real calibrated probabilities (via Sarvam Prism).
2. A **10-to-20-second spoken voice nudge** in the user's chosen Indian language (via Sarvam's latest TTS model).
3. An **immediately executable artifact** so the user starts moving in under 10 seconds.

### The 4 Core Execution Modes (Unified Under One Voice Loop)
1. **Gym / Movement (Activation Dread):** Generates a shrunk 15-minute Minimum Viable Workout card (3 exercises, sets/reps) + arms an interactive countdown/rest timer on screen.
2. **Books / Reading (Delayed Reward / Restart Friction):** Upload a book chapter PDF/page photo (parsed via **Document AI**) or name a chapter; generates a 60-second spoken audio recap in the chosen language + 1 spoken active-recall question.
3. **Skill / Coding (Ambiguity):** Breaks vague goals into one concrete 10-minute micro-drill with a 3-step checklist and ticking focus timer.
4. **Post Online (Perfectionism / Blank Page):** Converts a raw voice rant into a crisp, zero-fluff X/LinkedIn draft with one-tap Copy and character count (used daily to dogfood our own social post points).

### 10 Indian Languages Supported End-to-End (+20 pts)
Expose a clean language selector pill in the main screen (defaulting to Auto/Code-Mix or user selection) wired through STT, Translation/LLM, and TTS:
1. Hindi (`hi-IN`)
2. Kannada (`kn-IN`)
3. Tamil (`ta-IN`)
4. Telugu (`te-IN`)
5. Malayalam (`ml-IN`)
6. Marathi (`mr-IN`)
7. Gujarati (`gu-IN`)
8. Bengali (`bn-IN`)
9. Punjabi (`pa-IN`)
10. Odia (`od-IN`)
*(Note: Odia uses `od-IN` on REST/Batch APIs. English `en-IN` is also supported as a base option.)*

## 4. Sarvam AI Architecture (6 Distinct Products = 45 Points, Zero Redundancy)
Every product lives in its own clean module under `server/services/sarvam/` so reviewers inspecting GitHub can verify real usage immediately:

| Step | Sarvam Product | Exact Role in NudgeZero | Cost Profile | Points |
| :--- | :--- | :--- | :--- | :--- |
| **1. Hear** | **Saaras v4** (`saaras:v4`, `codemix` / transcribe) | Transcribes 5-to-30s voice rants across English + 10 Indian languages into clean text. *(REST cap is 30s.)* | ₹0.49/min | +10 |
| **2. Diagnose** | **Sarvam Prism** (`sarvam-prism`) | Fast probabilistic classification: `blocker_type` (`ambiguity`, `activation_dread`, `perfectionism`, `delayed_reward`, `other`), `mode` (`gym`, `books`, `skill`, `post`, `other`), `should_shrink` (yes/no + confidence %), `friction_score`. | ₹4 / 1M in, ₹0 out | +10 |
| **3. Execute** | **Sarvam 105B** (`sarvam-105b`) | Generates strict JSON for the executable artifact (workout, 10-min drill, post draft, or book recap + recall question) + short spoken script (max 350 chars). | ₹10 in / ₹25 out per 1M | +10 |
| **4. Speak** | **Env-Configured TTS** (`SARVAM_TTS_MODEL`, fallback `bulbul:v4-flash`) | Synthesizes natural voice nudge / 60-sec book recap in the user's selected Indian language (base64 decoded to audio). | ₹2 / 1K chars (verify beta rate) | +5 |
| **5. Localize** | **Mayura / Sarvam Translate** | Language ID (`LID`) + translates artifacts, UI labels, or book recaps cleanly across all 10 Indian languages. | ₹2 / 1K chars (LID ₹0.35/1K) | +5 |
| **6. Read** | **Document AI** (Sarvam Vision) | Parses/extracts uploaded book pages/PDFs (hard-capped at 3 pages per upload) inside **Books Mode** so users never have to type excerpts. | ₹0.50–₹1.00/page | +5 |

## 5. Tech Stack, Guardrails & Repo Layout
* **Frontend:** React + Vite + Tailwind CSS (minimalist monochrome/high-contrast UI, single-column mobile-first layout, PWA `manifest.json` + service worker, Web Audio recorder + waveform, `navigator.vibrate` haptics).
* **Backend:** Node.js + Express + `sarvamai` SDK (plus verified REST calls with `api-subscription-key` header) + SQLite (`node:sqlite` built-in on Node 26 or `better-sqlite3`, persisting sessions, artifacts, completion history, and local credit-burn telemetry).
* **Credit & Error Guardrails (`server/middleware/guardrails.js`):**
  * Hard caps: max audio upload **30 seconds** (matches Saaras v4 REST limit); max TTS synthesis 500 chars (1,200 chars for book recap); max Document AI upload 3 pages per request; local estimated credit counter stored in SQLite and displayed subtly in settings.
  * Strict error handling: HTTP `402` stops immediately with clear notice (zero retries); HTTP `429`/`503` uses exponential backoff (max 2 retries); batch polling interval >= 5 seconds.
  * `.gitignore` strictly excludes `.env`, `*.db`, `*.db-*`, `node_modules`, `dist`, `sarvam-hackathon-rank.png`.

### Target Directory Structure
```text
sarvam-winter-hackathon/
├── .env                    # gitignored (SARVAM_API_KEY, SARVAM_TTS_MODEL, etc.)
├── .env.example            # safe placeholders only (bulbul:v4-flash fallback)
├── .gitignore
├── README.md               # clear setup steps, architecture diagram, live link, demo video, 10-language matrix
├── HACKATHON_BRIEF.md
├── PROGRESS_TRACKER.md
├── PLAN_AND_HANDOFF.md
├── client/                 # React + Vite mobile-first PWA
│   ├── public/manifest.json
│   └── src/
│       ├── components/     # LanguagePill, VoiceOrb, PrismDiagnosisBadge, ActionArtifactCard, FocusTimer, BookPageUploader
│       └── App.tsx
└── server/                 # Node.js + Express + SQLite
    ├── index.js
    ├── db.js
    ├── middleware/guardrails.js
    └── services/sarvam/
        ├── saaras.js       # STT (10 Indian langs + codemix)
        ├── prism.js        # Blocker + shrink probability classifier
        ├── llm105b.js      # Structured executable artifact generator
        ├── tts.js          # Env-driven TTS wrapper (confidentiality safe)
        ├── translate.js    # Mayura / Sarvam Translate + LID (10 langs)
        └── documentAi.js   # Book chapter/page parser (Books mode)
```

## 6. 5-Day Execution Roadmap (Dec 25–29 IST)
* **Day 1 (Dec 25 — Phase 1):** Save specs, update tracker, scaffold `server/` + `client/` PWA + all 6 Sarvam modules + guardrails, push **Commit #1** (public GitHub repo), submit Leaderboard **Started** update & **Checkpoint #1** (due Dec 25, 11:59 PM IST), publish Post #1.
* **Day 2 (Dec 26):** End-to-end voice pipeline live with real audio + Prism badge + TTS playback + all 10 languages wired + BookPageUploader live. Push Commit #2, **Checkpoint #2**, Posts.
* **Day 3 (Dec 27):** Polish monochrome PWA feel, offline shell/service worker, interactive Gym/Skill timers, Post copy-polish, credit telemetry UI, deploy live URL (**+10 pts**). Push Commit #3, **Checkpoint #3**, Posts.
* **Day 4 (Dec 28):** Real-world dogfooding across all 4 modes + optional Telegram webhook stretch goal + bug fixes + 10-language QA pass + record demo video (**+10 pts**). Push Commit #4, **Checkpoint #4**, Posts.
* **Day 5 (Dec 29):** Final README polish (**+5 pts**), Tally feedback form (**+10 pts**), submit **Shipped** update (**50 pts**), **Checkpoint #5**, final submission before Dec 30 12:00 AM IST.

## 8. Phase 2: Building Stage Sprint (50-Point Project Score Rubric)
Target rubric: **Does it work? (0-10)** · **Sarvam depth (0-10)** · **Usefulness (0-10)** · **Originality (0-10)** · **Polish (0-10)**.
* **Hosting (Updated Day 2):** Deployed on **Railway** (`https://nudgezero-production.up.railway.app`) via `railway.json` (single Node service serving `client/dist` + `/api/*`).
* **Social Sharing (Updated Day 2):** **Bluesky**, X, and LinkedIn (up to 5 posts/day on the hackathon wall).

- [ ] **Task 1: Repo Hygiene & Cross-Browser Voice Pipeline**
  - Untrack `client/tsconfig.tsbuildinfo` and add `*.tsbuildinfo` to `.gitignore`
  - Cross-browser `MediaRecorder` MIME detection (Chrome, Firefox, Safari) + clean backend normalization in `saaras.js`
  - Hard 30s recording cap with visual countdown ring
  - Unlock browser audio playback on user tap/release + clear Play/Replay button on every card
  - Graceful mic-denied handling that focuses text-input fallback
- [ ] **Task 2: Judge-Proof 1-Tap Multilingual Demo Pills**
  - 4 live sample rant chips under the orb (Gym `kn-IN` codemix, Post Hinglish, Skill English, Books `ta-IN` codemix) calling the real Sarvam pipeline
- [ ] **Task 3: End-to-End Document AI + 10-Language Translate Verification**
  - Books Mode PDF (max 3 pages) & image upload with live SSE step progress (`>=5s` polling)
  - 60s spoken recap audio + 1 active-recall question + "Reveal key points" + 15s spoken recall check
  - Live low-cost smoke test on a 1-page sample for Document AI
  - Live low-cost smoke test on Translate (`en-IN` -> `kn-IN` and `hi-IN`) + all 10 Indian language codes verified
- [ ] **Task 4: Real Execution Tool Upgrades (All 4 Artifacts)**
  - Gym: interactive exercise checkboxes + Work/Rest `FocusTimer` + completion button
  - Books: 60s audio player + active-recall question + "Check my recall" input/voice
  - Skill: interactive 3-step micro-drill checklist + 10-min `FocusTimer`
  - Post: X Post (`<=260` chars live counter) / LinkedIn toggle + 1-Tap Copy + direct "Post on X" intent link
  - "Too Heavy? Shrink Again" button (calls `Sarvam 105B` to cut Gym/Skill/General down to a 2-minute starter)
  - Zero-guilt "Moves Started Today" counter stored in SQLite
- [ ] **Task 5: Collapsible "Inspect Sarvam Pipeline ->" Trace Drawer**
  - Exact services fired, calibrated Prism probabilities, per-step latency (`ms`), and estimated credit cost (`Rs`)
  - Strictly excludes any unreleased model ID or private URL; TTS always labeled `"Sarvam TTS"`
- [ ] **Task 6: Verification & Commit Prep**
  - `client` production build + `server` syntax/health checks + secret scan (zero keys/preview strings)
  - Keep changes uncommitted until user tests in browser and chooses Day 1 vs Day 2 commit timing

