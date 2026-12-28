# 02 — All 8 Sarvam Products & Real Gotchas

All 8 modules live cleanly under `server/services/sarvam/` so judges can verify real usage in seconds.

| # | Product | File | Role in NudgeZero | Real Gotcha We Found & Fixed |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Saaras v4** (STT) | `saaras.js` | Transcribes raw 5–30s voice rants across English, code-mix, and 10 Indian languages (keeps emotion for Prism!) | REST cap is **30s** (not 45s). Odia is `od-IN` on REST (`or-IN` is realtime WS only). Must normalize Chrome/Firefox/Safari MIME types (`webm/opus`, `mp4`, `ogg`). |
| 2 | **Sarvam Dictate** (`dictate-v1`) | `dictate.js` | Clean, punctuated, filler-free voice dictation (`POST /v2/dictate`) for **Talk back** voice adjustments & `/api/dictate` | **Odia is `or-IN`** (not `od-IN`). Always check `response.degraded` (degraded clips fall back to raw transcript and are **not billed**). Send `style` as a JSON string multipart part; no empty parts or trailing slash. |
| 3 | **Mayura / Translate + LID** | `translate.js` | Identifies language (`/text-lid`), normalizes Indic → EN before Prism, and powers `Translate` | `sarvam-translate:v1` **rejects `mode: "modern-colloquial"`** (HTTP 400 — only `"formal"` works) **AND rejects `source_language_code: "auto"`** (HTTP 400 — must resolve via `/text-lid` first!). |
| 4 | **Sarvam Prism** (Decisions) | `prism.js` | One batched call (`POST /v2/systemone`) returning calibrated probabilities for `blocker_type`, `mode`, `should_shrink`, `friction_score` | Always include an explicit `other` option. Gate on raw `probabilities[choice]` / `noul`, **not** rescaled `confidence`. Refine `post` criteria to exclude passive scrolling. |
| 5 | **EmbeddingGemma 2** (`Token Factory`) | `embeddings.js` | Semantic memory recall (`POST /v2/embeddings`) matching new rants against past completed wins | **Never send `dimensions`** (HTTP 400) — truncate client-side (768d → 256d) and re-normalize. Required task prefixes (`task: search result \| query:` vs `title: ... \| text:`). Tuned `minScore: 0.66` to reject unrelated topics. |
| 6 | **Sarvam 105B** (Chat LLM) | `llm105b.js` | Rich JSON plans, smart `Ask me` clarify chips, **Talk back** refinements, 2-min shrink, active-recall grading | **Pass `reasoning_effort: null`** — otherwise tight `max_tokens` can return `message.content = null`! Replaced literal `"Step 1 / 2 / 3"` examples with descriptive cues so the model stops echoing placeholders. |
| 7 | **Sarvam TTS** (`Bulbul`) | `tts.js` | Synthesizes natural spoken nudges & 60s book recaps (env-configured, public label strictly `"Sarvam TTS"`) | Public fallback `bulbul:v4-flash` requires `voice_language_style` persona IDs (short names fail). `ml-IN`/`od-IN` accept any valid v4 persona + explicit `language_code`. **Never commit private beta model names or preview URLs.** |
| 8 | **Document AI** | `documentAi.js` | Extracts text from uploaded book PDFs / page photos (hard-capped at 3 pages) | JS SDK expects `file` as an **array**, `schema` as a **JSON string**, `language` (not `language_code`), and **positional** `getStatus(job_id)` / `getResults(job_id)`. Keep polling `>= 5s`. |

---

## 10 Indian Languages Supported End-to-End
Hindi (`hi-IN`), Kannada (`kn-IN`), Tamil (`ta-IN`), Telugu (`te-IN`), Malayalam (`ml-IN`), Marathi (`mr-IN`), Gujarati (`gu-IN`), Bengali (`bn-IN`), Punjabi (`pa-IN`), Odia (`od-IN`) — plus English (`en-IN`) and Auto/Code-mix detection.

---

## Products Intentionally Left Out (and Why)
- **Voice Agents (LiveKit / Pipecat):** Full-duplex WebRTC needs a separate Python worker + room server. Our multi-turn **Talk back** voice loop (`Dictate` + `105B` + `TTS`) delivers 2-way coaching safely inside one Railway container.
- **Content Studio:** Sarvam's hosted browser UI for manually producing audio/video content — not a backend REST API.
- **Cowork:** Used externally during building/workflow, not called via runtime backend code.
