# 03 — Security, Privacy & Credit Guardrails

## Confidentiality Rules (Critical)
- `SARVAM_API_KEY`, `SARVAM_TTS_MODEL`, and optional `SARVAM_TTS_BASE_URL` live **only** in `.env` (gitignored) and Railway service variables.
- Never commit, log, return in API JSON, or show private beta model names or preview docs URLs.
- Public UI label is always **`"Sarvam TTS"`**.

## Private Credit Telemetry
- All spend tracking (`Rs` estimates per API call) lives server-side in SQLite (`credit_events`).
- Public endpoints (`GET /api/sessions`, `POST /api/nudge`, `POST /api/translate`, etc.) strip all `estimatedCostInr` / `credits` fields before responding.
- `GET /api/credits` returns **`HTTP 403`** in production unless the caller sends the secret `ADMIN_TOKEN` (via `x-admin-token` header or `?token=` query param).

## 5-Layer Credit Shield (`server/middleware/creditShield.js`)
1. **Sample-pill cache (12h TTL):** Repeated clicks on the 4 demo prompts return cached responses at **`Rs 0.00`**.
2. **Per-IP rate limits + 3s cooldown:** Uses `app.set('trust proxy', 1)` for real Railway client IPs.
   - Pre-Dec 30: `10` nudges/hr, `3` book PDFs/hr, `15` translates/hr.
   - Auto-relaxes on Dec 30, 2026 00:00 IST (`2026-12-29T18:30:00Z`) for judges: `30` nudges/hr, `10` book PDFs/hr, `40` translates/hr.
3. **Date-aware daily spend caps:** `DAILY_CREDIT_CAP_INR=30` (auto-raises to `JUDGING_DAILY_CAP_INR=150` on Dec 30 IST) + hard lifetime ceiling `HARD_SPEND_CAP_INR=250`.
4. **Optional judge bypass:** `JUDGE_PASSKEY` header (`x-judge-key`).
5. **Production same-origin check** on POST endpoints + strict `402` stop (zero retries) / `429`/`503` exponential backoff (max 2 retries) in `guardrails.js`.

## Known Storage Caveat
- Railway uses `node:sqlite` (`storage: "sqlite"`) on the container's ephemeral disk unless a persistent Railway volume is attached — so history & local spend counters reset on container restart. Setting hard caps in the **Sarvam Indus dashboard** is your ultimate backstop.
