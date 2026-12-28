# 02 — The 6 Sarvam Products & Real Gotchas

All 6 modules live cleanly under `server/services/sarvam/` so judges can verify real usage in seconds.

| # | Product | File | Role in NudgeZero | Real Gotcha We Found & Fixed |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Saaras v4** (STT) | `saaras.js` | Transcribes 5–30s voice rants across English, code-mix, and 10 Indian languages | REST cap is **30s** (not 45s). Odia is `od-IN` on REST (`or-IN` is realtime WS only). Must normalize Chrome/Firefox/Safari MIME types (`webm/opus`, `mp4`, `ogg`). |
| 2 | **Mayura / Translate + LID** | `translate.js` | Identifies language (`/text-lid`), normalizes Indic → EN before Prism, and powers the `Translate` button | `sarvam-translate:v1` **rejects `mode: "modern-colloquial"`** (HTTP 400 — only `"formal"` works) **AND rejects `source_language_code: "auto"`** (HTTP 400 — must resolve via `/text-lid` first!). |
| 3 | **Sarvam Prism** (Decisions) | `prism.js` | One batched call (`POST /v2/systemone`) returning calibrated probabilities for `blocker_type`, `mode`, `should_shrink`, `friction_score` | Always include an explicit `other` option. Gate on raw `probabilities[choice]` / `noul`, **not** rescaled `confidence`. Refine `post` criteria to exclude passive scrolling. |
| 4 | **Sarvam 105B** (Chat LLM) | `llm105b.js` | Generates strict JSON artifacts, 2-min `shrinkArtifactFurther`, and `checkBookRecall` grading | **Pass `reasoning_effort: null`** — otherwise tight `max_tokens` can return `message.content = null`! Also replaced literal `"Step 1 / 2 / 3"` schema examples with descriptive `<...>` cues so the model stops echoing placeholders. |
| 5 | **Sarvam TTS** | `tts.js` | Synthesizes natural spoken nudges & 60s book recaps (env-configured, public label strictly `"Sarvam TTS"`) | Public fallback `bulbul:v4-flash` requires `voice_language_style` persona IDs (short names fail). `ml-IN`/`od-IN` accept any valid v4 persona + explicit `language_code`. **Never commit private beta model names or preview URLs.** |
| 6 | **Document AI** | `documentAi.js` | Extracts text from uploaded book PDFs / page photos (hard-capped at 3 pages) | JS SDK expects `file` as an **array**, `schema` as a **JSON string**, `language` (not `language_code`), and **positional** `getStatus(job_id)` / `getResults(job_id)`. Keep polling `>= 5s`. |

---

## 10 Indian Languages Supported End-to-End
Hindi (`hi-IN`), Kannada (`kn-IN`), Tamil (`ta-IN`), Telugu (`te-IN`), Malayalam (`ml-IN`), Marathi (`mr-IN`), Gujarati (`gu-IN`), Bengali (`bn-IN`), Punjabi (`pa-IN`), Odia (`od-IN`) — plus English (`en-IN`) and Auto/Code-mix detection.

---

## Sarvam Products NOT Currently Used (for `/grill-me` Ideas)
- **Sarvam Dictate (`POST /v2/dictate`)** — Turns messy voice notes into clean structured text/JSON/action items (different from raw verbatim Saaras!).
- **Voice Agents (LiveKit / Pipecat)** — Real-time back-and-forth conversational voice coaching (vs our current 1-shot rant → response).
- **Dubbing / Instant Voice Cloning** — Localize video/audio or clone user's voice for self-nudges.
- **Embeddings (`embeddinggemma-2`)** — Semantic memory across past rants (*"Last Tuesday you beat this exact gym slump by doing 10 squats"*!).
- **Content Studio / Cowork** — Sarvam web workspace products (check whether they have public API endpoints before planning code around them).

*(Note: **Document AI IS already used** in Books Mode and credited on the leaderboard!)*
