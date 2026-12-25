# Sarvam Year-End Hackathon — Brief & Planning Tracker

> *"Build. Experiment. Ship."* — 5-day online hackathon by Sarvam AI.
> **Kickoff:** Dec 25, 2026, 12:00 AM IST (live now!)
> **Deadline:** Dec 30, 2026, 12:00 AM IST (**Dec 29 is the last full build day**)

---

## 1. Event Essentials

| Detail | Info |
|---|---|
| **Hosts** | Sarvam AI (Aditya Chaudhary & Vinayak Gavariya) |
| **Window (IST)** | Dec 25, 2026, 12:00 AM IST → Dec 30, 2026, 12:00 AM IST (`2026-12-24T18:30:00Z` – `2026-12-29T18:30:00Z`) |
| **Where** | Online — hosted on [Sarvam AI Discord](https://discord.com/invite/5rAsykttcs) |
| **Scale** | 6,427 builders registered (as of Dec 24, 9:54 AM). Luma registration is closed/sold out. |
| **Teams** | Solo or up to **4 people** total. Team registration form drops 1–2 days before the end. Until then, each teammate must be registered on Luma and use the **same team name** in leaderboard updates. Find teammates in `#find-a-teammate`. |
| **Credits** | **1,000 credits** per participant. Create API key on [Indus](https://indus.sarvam.ai/key-management?utm_source=devrel&utm_campaign=year-end-hackathon). |
| **Prizes** | **8 tracks, 8 winners.** No 1st/2nd/3rd overall — each track has 1 winner with a **mystery reward**. Each team can win **one** track. |

---

## 2. The 9 Tracks

Pick **1 main track** when submitting:

1. **Resolution 01 — Read More Books**: Help people read more and remember it.
2. **Resolution 02 — Hit the Gym**: A fitness or health habit app.
3. **Resolution 03 — Save More Money**: Help people spend smarter and save more.
4. **Resolution 04 — Learn a New Skill**: A tutor or practice app for learning something new.
5. **Resolution 05 — Stop Procrastinating**: An agent that gets everyday tasks done for you.
6. **Resolution 06 — Call Family More**: Keep people close to family and friends.
7. **Resolution 07 — Post More Online**: Share your hackathon build journey in the most engaging social post.
8. **Beta Testers (Special · Early Preview)**: Exclusive early access to unreleased Sarvam AI models before public launch (sent by email). Push them to the limit, build creative apps or wild test harnesses, and share hands-on feedback. *(Confidentiality: do NOT share the unreleased model's name or preview link publicly — refer to it as "Sarvam's latest TTS model".)*
9. **Open Initiative** *(newly added)*: Got an idea that doesn't fit any other track? Bring it here — build anything you like, as long as it uses at least one Sarvam product.

---

## 3. Scoring: Uncapped Leaderboard + Judges' Review

> **Update (Dec 25):** The 100-point leaderboard cap has been **removed**! Same-score ties go to whoever submitted their first update or post earlier.

* **Live Leaderboard (Uncapped — Target: 250+ pts):**

| Category | Rule | Target |
|---|---|---|
| **Progress** | `Started` (10 pts) → `Building` (30 pts) → `Shipped` (50 pts) | **50** |
| **Sarvam Products** | **10 pts** each for first 3 distinct products, then **5 pts** each after | **45** (6 products) |
| **Daily Commits** | **5 pts/day** + **15 pts bonus** for all 5 days (Dec 25–29) | **40** |
| **Indian Languages** | **2 pts each**, up to **10 languages** | **20** |
| **Live Link** | Working deployed URL | **10** |
| **Demo Video** | Clear demo video | **10** |
| **Clear README** | Setup steps, architecture & usage docs | **5** |
| **Product Feedback** | One-time detailed submission on [Tally feedback form](https://tally.so/r/EqK2bo) with **Luma-registered email** | **10** |
| **Social Posts** | **4 pts each**, up to **5/day** on X/LinkedIn/Instagram (tag `@SarvamAI` & `@SarvamForDevs`) | **40–60+** |
| **Project Score** | Up to **50 pts** reviewer quality score | **Up to 50** |
| **Daily Checkpoints** | **1/day** until Dec 29 (bonus for final review; Checkpoint 1 due Dec 25, 11:59 PM IST) | **5/5** |

> **Leaderboard note:** Opens Dec 25, 12 AM IST. Always use your **Luma-registered email**. Reviews take ~3 hours (no reviews from 12 AM – 8 AM IST). The update form is **only** for leaderboard points, *not* the final submission.

---

## 4. Sarvam AI Products, Pricing & Rate Limits (Pay-as-you-go, INR excl. GST)

> Free signup credits are listed as ₹100; confirm on Indus dashboard whether 1 credit = ₹1.

| Product | Details | Rate | Rate Limit |
|---|---|---|---|
| **Sarvam 105B** (`sarvam-105b`, `sarvam-105b-conversations`) | Flagship Indian-language reasoning/chat/tool-calling (128K ctx; 32K chat) | ₹10 in / ₹0.25 cached / ₹25 out per 1M tokens *(introductory)* | 60 req/min |
| **Sarvam Prism** (`sarvam-prism`) | Decisions API (yes/no, choice, score with probabilities) | ₹4 in / ₹0 out per 1M tokens | 120 req/min |
| **Token Factory** | Open-weight LLMs (OpenAI-compatible): `glm5.3-flash` (₹13.5/₹45), `deepseekv4.1-flash-1017` / `1214` (₹14/₹55), `gemma4` (₹35/₹90), `qwen38-27b` (₹18/₹230), `glm5.3` (₹126/₹390), `clef` (₹20 in), `embeddinggemma-2` (₹2 in) | Per 1M tokens | 50 req/min (`clef`/`embeddinggemma-2`: 120) |
| **Saaras** (STT, v4) | Modes: `transcribe`, `translate`, `verbatim`, `translit`, `codemix` | ₹0.49/min (₹0.59/min diarized) | 150 req/min (batch 20) |
| **Bulbul** (TTS) | Natural Indian-language TTS (REST, HTTP/WS stream) & Instant Voice Cloning | ₹2/1K chars (v4 Flash / Cloning), ₹3/1K chars (v3) | 150 req/min (cloning 60) |
| **Dictate** | Live/clip/job speech → clean text + structured JSON | ₹0.50/min (silence included) | 150 req/min (jobs 20) |
| **Mayura / Translate** | Translate, transliterate, language ID (22 Indian langs + EN) | ₹2/1K chars (LID: ₹0.35/1K) | 60 req/min |
| **Document AI** (Sarvam Vision) | Parse, Extract, Split, Classify PDFs/scans; Doc Translation | ₹0.50–₹2.50/page; Doc Translate ₹5/1K chars | 30–200 req/min |
| **Voice Agents (Samvaad)** / **Cowork** | Managed voice calling agents / deployable work agents | Platform-billed | — |
| **Content Studio (Dubbing)** | Video/audio dubbing *(avoid loops — burns credits fastest)* | ₹40/min (₹80/min editor flow) | 5 req/min |

*Errors:* `402` = exhausted credits (no retry fixes it); `429`/`503` = rate limit (exponential backoff).

---

## 5. Key Links

* Hub & Leaderboard: https://www.sarvam.ai/year-end-hackathon
* FAQ: https://www.sarvam.ai/year-end-hackathon/faq
* Community Wall: https://www.sarvam.ai/year-end-hackathon/wall
* Discord: https://discord.com/invite/5rAsykttcs
* Indus API Keys: https://indus.sarvam.ai/key-management?utm_source=devrel&utm_campaign=year-end-hackathon
* Docs: https://docs.sarvam.ai/?utm_source=devrel&utm_campaign=year-end-hackathon
* Pricing: https://docs.sarvam.ai/api/getting-started/pricing
* Rate Limits: https://docs.sarvam.ai/api/getting-started/rate-limits
* Feedback Form (+10 pts): https://tally.so/r/EqK2bo

---

## 6. One-by-One Planning Roadmap

1. **Setup & Track Selection** ← *(current step)*
   - Solo or team (how many + strengths)?
   - Beta Testers email received, or picking from the 7 resolution tracks?
   - Which 1–2 tracks interest you most + preferred build style (web, voice, mobile, CLI, AI pipeline)?
   - Joined Discord & created Indus API key?
2. **Pick a differentiated idea** (calling ≥3 distinct Sarvam products cleanly for 30/30 product pts)
3. **Architecture, tech stack & 1,000-credit budget**
4. **5-day execution schedule (Dec 25–29 IST)** (daily commit streak + 2 social posts + feedback form + final demo/submission)
5. **Scaffold & ship**
