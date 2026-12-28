# 04 — Honest Gaps & `/grill-me` Topics

Feed this file straight into `/grill-me` to decide what is worth shipping in the final ~32 hours before **Dec 30, 12:00 AM IST**.

## Honest Critique of NudgeZero Today

1. **First-glance clarity on `Speak` is too quiet:**
   - A stranger opening the site sees `"What are you putting off?"` + a mic icon + 4 cryptic labels (`Skip the gym`, `Blank page post`, ...). They don't immediately know *what happens after they click the mic*.
   - **Candidate fix:** Clearer verb-first headline (*"Rant your task. Get your first move."*) + compact 3-step visual flow hint (`Speak` → `Diagnose` → `Start in 10s`) or live interactive preview card.

2. **One-shot AI feels shallow ("2-line plan"):**
   - Today, saying *"I'm lazy to go to the gym"* immediately fires one `Sarvam 105B` call with zero context (no idea if you're at home vs gym, tired vs bored, injured, or only have 15 min).
   - **Candidate fix (High Impact!):** Add a **2-second smart clarifying step** powered by `Sarvam Prism` + quick tap chips (e.g. *At home / At gym?*, *Exhausted / Just bored?*, *10 / 20 / 40 min?*) before generating a **genuinely rich, step-by-step plan** (warm-up, exercises with sets/reps/rest/form cues, or full coding roadmap), **plus** a `"Talk back / adjust plan"` follow-up input right inside `Move`!

3. **No memory / personalization across rants:**
   - Today every rant starts fresh. Wiring **`embeddinggemma-2` (Embeddings)** to match past rants could resurface *"Last time you felt this way, doing X worked"* — AND earns **+5 pts** for a 7th distinct Sarvam product!

4. **Floating bottom dock (Twitter/X-style pill):**
   - Moving `Speak / Move / History / Settings` into a clean floating bottom capsule dock (matching X's sleek pill bar) frees the top bar for pure brand + language + theme — and keeps thumb reach effortless on both desktop and phone.

5. **Remove `Resume` history row from `Speak` home screen:**
   - Keeps `Speak` focused strictly on capturing a new rant (`History` tab already holds past moves).

## Questions to Grill Yourself On
1. Who is the #1 person using NudgeZero on Day 1 — **a tired student at 10 PM** or **a hackathon judge on desktop for 30 seconds**?
2. Should the AI **always** ask 1–2 quick tap-chip questions before making a plan, OR only when **Prism's `ambiguity` / `friction` score is high** (keeping fast instant output when the user was already specific)?
3. Which **1** new Sarvam API adds the most *real* user value in under 2 hours: **Embeddings** (remembering what worked), **Dictate** (cleaning messy rambling voice notes), or a **multi-turn Voice Coach loop**?
4. Is the 8-edition `Design Studio` helping judges score higher, or distracting from one unmistakable product identity?
5. If a judge asks *"Why didn't you just prompt ChatGPT?"* — can you answer in **one crisp sentence**?
   *(Hint: Calibrated Prism probabilities + Indic/code-mix voice pipeline + executable timers/recall + zero-guilt shrinking + low-latency cost guardrails.)*
