<p align="center">
  <img src="client/public/icon-192.png" alt="NudgeZero icon" width="96" />
</p>

<h1 align="center">NudgeZero</h1>

<p align="center">
  <b>Rant it out. Break it down.</b><br/>
  Turn procrastination into a tailored action plan and spoken coach in any of 10 Indian languages.
</p>

<p align="center">
  <a href="https://nudgezero-production.up.railway.app"><img src="https://img.shields.io/badge/LIVE-Railway-e96c2f?style=for-the-badge&labelColor=0b0b0d&logo=railway&logoColor=white" alt="Live on Railway" /></a>
  <a href="https://youtu.be/lRhgiH-Ms2M"><img src="https://img.shields.io/badge/DEMO-YouTube-e96c2f?style=for-the-badge&labelColor=0b0b0d&logo=youtube&logoColor=white" alt="Demo video on YouTube" /></a>
  <img src="https://img.shields.io/badge/SARVAM%20APIs-8-f4f4f6?style=for-the-badge&labelColor=0b0b0d" alt="8 Sarvam APIs" />
  <img src="https://img.shields.io/badge/LANGUAGES-10%20Indic-1f9d55?style=for-the-badge&labelColor=0b0b0d" alt="10 Indian languages" />
  <img src="https://img.shields.io/badge/TRACK-05%20Stop%20Procrastinating-f4f4f6?style=for-the-badge&labelColor=0b0b0d" alt="Track 05" />
</p>

<p align="center">
  <a href="https://nudgezero-production.up.railway.app"><b>Live App</b></a> ·
  <a href="https://youtu.be/lRhgiH-Ms2M"><b>Demo Video (1:49)</b></a> ·
  <a href="#pipeline"><b>8-API Pipeline</b></a> ·
  <a href="#run-locally"><b>Run Locally</b></a>
</p>

---

| Speak (Matte Obsidian) | Aurora (WebGL OKLab Ribbon) |
| :---: | :---: |
| ![Speak](docs/screenshots/speak.png) | ![Aurora](docs/screenshots/aurora.png) |

| Move (Plan, Recall & Talk Back) |
| :---: |
| ![Move](docs/screenshots/move.png) |

---

## Pipeline

```mermaid
flowchart LR
    U["Voice / Text / PDF"] --> S["Saaras v4"]
    U --> D["Document AI"]
    S --> L["Mayura LID & Translate"]
    L --> P["Sarvam Prism"]
    L --> E["EmbeddingGemma 2"]
    D --> P
    P --> G["Sarvam 105B"]
    E --> G
    G --> V["Sarvam TTS"]
    G --> M["Move + Talk Back (Dictate)"]
```

| Product | Module | Role |
| :--- | :--- | :--- |
| **Saaras v4** | `server/services/sarvam/saaras.js` | Raw voice rant STT (30s cap, code-mix, cross-browser MIME) |
| **Sarvam Dictate** | `server/services/sarvam/dictate.js` | Clean punctuated voice adjustments (`POST /v2/dictate`, `or-IN` Odia, `degraded` check) |
| **Mayura / Translate** | `server/services/sarvam/translate.js` | Language ID + Indic-to-EN normalization before Prism + 10-language translate (`auto` resolved via LID) |
| **Sarvam Prism** | `server/services/sarvam/prism.js` | Calibrated `blocker_type`, `mode`, `should_shrink`, and `friction_score` in one call |
| **EmbeddingGemma 2** | `server/services/sarvam/embeddings.js` | 256d unit-vector memory matching rants against past completed wins |
| **Sarvam 105B** | `server/services/sarvam/llm105b.js` | Tailored plans, `Ask me` clarifying chips, `Talk back` refinements, 2-min shrink, recall grading (`reasoning_effort: null`) |
| **Document AI** | `server/services/sarvam/documentAi.js` | Book PDF / page photo extraction (3-page cap, SSE live progress) |
| **Sarvam TTS** | `server/services/sarvam/tts.js` | Env-configured spoken nudges & 60s book recaps (`bulbul:v4-flash` fallback) |

**Modes:** `Gym` (workout + work/rest timer) · `Books` (PDF/photo → 60s recap + active recall) · `Skill` (micro-drill + timer) · `Post` (X ≤260 chars + LinkedIn draft)

**Languages:** Hindi (`hi-IN`) · Kannada (`kn-IN`) · Tamil (`ta-IN`) · Telugu (`te-IN`) · Malayalam (`ml-IN`) · Marathi (`mr-IN`) · Gujarati (`gu-IN`) · Bengali (`bn-IN`) · Punjabi (`pa-IN`) · Odia (`od-IN`) · English (`en-IN`)

---

## Features That Matter

- **Ask me before planning:** Tap `Ask me` on vague rants to answer 2–3 quick chips (*Home/Gym, Tired/Bored, 10/20/40 min*) before building a tailored plan.
- **Talk back to adjust:** Refine any active plan by text or voice (*"No dumbbells, 10 minutes only"*).
- **Zero-guilt shrinking:** Hit **Make it smaller** to cut any workout or drill down to a 2-minute starter.
- **Memory of past wins:** `EmbeddingGemma 2` resurfaces similar completed moves right inside `Move`.
- **Mic-reactive WebGL shader:** Matte obsidian at rest; OKLab `Silk` folds bloom behind the orb while speaking or inside Focus mode (`Ribbon` on the `Aurora` edition).
- **8 live design editions:** Open the Palette icon (or press `⌘K`) to switch live between 8 themes.

---

## Security & Credit Shield

- API keys and TTS config live strictly in env vars; public UI shows **zero billing/credit info**.
- `GET /api/credits` is locked behind `ADMIN_TOKEN` (**HTTP `403`** publicly).
- Built-in 5-layer Credit Shield: 12h sample caching, per-IP rate limits + cooldown, same-origin POST checks, and date-aware daily spend caps (auto-relaxed on Dec 30 judging).

---

## Run Locally

```bash
cp .env.example .env          # add your SARVAM_API_KEY
npm run install:all && npm run build
npm start                     # http://localhost:3001
```

Built solo for the **Sarvam AI Year-End Hackathon 2026** (Track 05: Stop Procrastinating).
