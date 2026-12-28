# 04 — Remaining Trade-Offs & `/grill-me` Topics

Feed this file into `/grill-me` (or `/socratic-tutor`) as you prep your **Day 5 final `Shipped` pitch** before **Dec 30, 12:00 AM IST**.

## What We Already Fixed (Day 4)
- ✅ First-glance clarity on `Speak` (`"Rant it out. Move in ten."` + concise 1-line flow explanation + `"Rant in any language"`).
- ✅ Removed `Resume` clutter from `Speak`.
- ✅ Floating X/Twitter-style bottom pill dock (desktop + mobile).
- ✅ Added `Ask me` clarifying chips (`POST /api/nudge/clarify`) + deeper multi-exercise plans + voice/text **`Talk back`** adjuster (`POST /api/nudge/refine`).
- ✅ Added **`EmbeddingGemma 2`** memory recall (**7th API**) + **`Sarvam Dictate`** clean voice adjustments (**8th API**).
- ✅ Live WebGL OKLab `GradientBackdrop` (`Silk` on mic/loading/focus, `Ribbon` on `aurora`, 0 idle GPU).
- ✅ `createPortal` fix so `Trace`, `Focus` mode, and mobile `Translate` sheet always sit cleanly above `<header>` and `<nav>`.

## Honest Open Questions for Judges & Final Day 5 Polish
1. **Should `Ask me` clarify trigger automatically** when Prism sees high `ambiguity`, or stay optional (so judges testing quickly get instant 1-click results)?
2. **Does `node:sqlite` ephemeral storage on Railway hurt Memory Match?** Restarting the container clears past embeddings — worth attaching a Railway volume or documenting clearly as per-session/instance memory?
3. **Is the 8-edition `Design Studio` helping or distracting?** Should one unmistakable default (`obsidian`) lead the README/demo video while `Design Studio` stays a subtle bonus?
4. **30-second Judge Pitch:** *"Why didn't you just prompt ChatGPT?"*
   - Answer: NudgeZero chains **8 purpose-built Sarvam APIs** — raw Indic speech (`Saaras v4`), clean dictation (`Dictate`), language ID/normalization (`Mayura Translate`), calibrated psychological diagnosis (`Sarvam Prism`), past-win semantic memory (`EmbeddingGemma 2`), structured multi-turn coaching (`Sarvam 105B`), book page extraction (`Document AI`), and spoken Indian-language nudges (`Sarvam TTS`) — wrapped in executable timers, recall grading, and a 5-layer Credit Shield.
5. **Final Demo Video Check:** Confirm your YouTube demo (`https://youtu.be/coOXJLTJc7k`) reflects the final shipped build or record a quick 60s Day 5 addendum showing `Ask me`, `Talk back`, `EmbeddingGemma 2`, and the mic-reactive WebGL shader!
