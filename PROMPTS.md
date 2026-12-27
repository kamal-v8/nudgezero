# NudgeZero Prompt Library

All reusable prompts for NudgeZero, sorted by category. Secrets, API keys, and private model identifiers are intentionally excluded.

---

## 1. UI Audit & Anti-Slop

### 1.1 Ten-Rule UI Audit (Audit-Only Before Editing)

```text
Audit my app's UI with the
10 rules below and Apply nothing until I approve.

PART 1: Rules
1. No colored left borders. If color has meaning,
   say it in text.
2. Delete helper text that repeats a label or button,
   unless users get it wrong without it.
3. Never nest modals. Do the sub-task inline.
4. Plain copy. Headings name the thing ("Backups"),
   buttons name the action ("Upload files").
5. Critique it, then delete more: welcome lines, spare
   filters, stat tiles. Keep numbers if they're the
   point of the page.
6. Badges are for exceptions: "Delayed", not "On time".
7. No layout shift. Reserve space for async content.
8. Make the full row clickable, as a real link with
   keyboard focus. No tiny "View" links.
9. Study real apps. Follow the pattern 2-3 good ones
   share for the same screen.
10. One skeleton shaped like the final layout. Never
    show an empty state while loading.

PART 2: Clean up
Run the app and screenshot every main screen. If you
can't, read the code and say so. For each problem:
screen, file and line, rule number, exact fix.
My design system wins if it conflicts with a rule.

PART 3: New workflows
Look at how I build and review UI today. Propose what
would stop slop from coming back, such as a rules file
or a screenshot check. Skip anything that saves under
~1h/month or doesn't catch real mistakes. For each:
- the task, and how I do it today
- the gain: time saved and/or errors caught
- the exact line, prompt or skill to add
- how you'll check your own result
- the effort level to use

Output: findings table, then every fix ranked by
impact. Mark the top 3 to try first, then ask which
one to start with.
```

### 1.2 Three-Pass Polish + 375px Mobile Check

*Source idea:* Separate surgical passes so each craft dimension gets full focus (from `@bateshkaaa`'s workflow).

```text
Pass 1 (typography only): Review every heading and body size.
Establish a strict type scale. Fix line-height and letter-spacing.
Touch nothing else.

Pass 2 (spacing only): Audit vertical rhythm section by section.
Fix cramped gaps and remove unnecessary scroll. Touch nothing else.

Pass 3 (motion only): Keep one authored moment and fast 150-240ms
feedback states. No bounce, no scattered section fades.

Mobile check: Inspect every main screen at 375px width and fix
every overflow, overlap, and truncation issue.
```

### 1.3 Anti-Slop Reference Repos (Read-Only Evaluation)

Curated from `@felixleezd`'s post (read rules as reference only; vet before installing anything):

- `pbakaus/impeccable` — Self-review (`craft-floor.md`, `distill.md`, `audit.md`)
- `emilkowalski/skills` — Motion engineering & tactile feedback rules
- `prathameshagrawal/design-anti-slop` — 25 visual/structural/conceptual slop patterns
- `LeoStehlik/no-slop-ui` — App/dashboard scanability checklist
- `flohoeller/affectui` — Agent UI components (traces, tool calls, handoffs)
- `anthropics/skills` — Official `frontend-design` skill
- `nextlevelbuilder/ui-ux-pro-max-skill` — UX rulebook

### 1.4 Strict Minimalist Design System Prompt

```text
Apply these UI/UX constraints across client/src/:
- Zero AI slop: no eyebrow labels, no uppercase section headers,
  no em-dashes, no middle dots, no sparkles icons.
- One display font + one clean sans + mono strictly for timers/data.
- Never nest borders or cards; use tonal surfaces and hairlines.
- One primary filled action button per view.
- Enforce 44x44px minimum touch targets, >= 4.5:1 contrast,
  keyboard focus states, and URL-synced tabs.
- Never expose private API billing/credit counters in public UI.
```

---

## 2. Product & Architecture Specs

### 2.1 Core Concept: NudgeZero (Track 05: Stop Procrastinating)

```text
Build NudgeZero as a voice-first anti-procrastination execution agent
grounded in Pychyl & Sirois's mood-regulation model.
Turn a messy 5-30s voice rant (English or 10 Indian languages/code-mix) into:
1. Calibrated blocker diagnosis (Sarvam Prism)
2. Short spoken nudge in the chosen Indian language (Sarvam TTS)
3. Immediately executable artifact across 4 modes:
   - Gym / Movement: shrunk workout + work/rest FocusTimer
   - Books / Reading: Document AI page parse + 60s audio recap + active recall
   - Skill / Coding: 3-step micro-drill + 10-minute FocusTimer
   - Post Online: editable X (<= 260 chars) and LinkedIn draft + copy/intent
```

### 2.2 Six-Service Sarvam AI Pipeline

1. **Hear:** Saaras v4 (`server/services/sarvam/saaras.js`) — 30s max REST STT + code-mix
2. **Normalize & Localize:** Mayura / Sarvam Translate (`server/services/sarvam/translate.js`) — LID + Indic→EN normalization before Prism + 10-language output
3. **Diagnose:** Sarvam Prism (`server/services/sarvam/prism.js`) — calibrated probabilities (`blocker_type`, `mode`, `should_shrink`, `friction_score`)
4. **Execute:** Sarvam 105B (`server/services/sarvam/llm105b.js`) — structured JSON artifact + 2-min shrink + recall check
5. **Speak:** Env-configured TTS (`server/services/sarvam/tts.js`) — public label strictly `"Sarvam TTS"`
6. **Read:** Document AI (`server/services/sarvam/documentAi.js`) — 3-page max PDF/page extraction for Books mode

---

## 3. Build Sprints & Verification

### 3.1 Phase 2 Building Sprint Checklist

```text
1. Repo hygiene & cross-browser MediaRecorder MIME handling + 30s orb countdown.
2. Judge-proof 1-tap multilingual live sample triggers (Kannada, Hinglish, Tamil, English).
3. End-to-end verification of Document AI (Books) and 10 Indian languages (Translate).
4. Make all 4 artifacts executable (checklists, FocusTimer, recall check, X/LinkedIn,
   "Make it smaller" 2-min shrink, zero-guilt "moves started today" history).
5. Progressive-disclosure "How this ran" pipeline trace (Prism probs + latency ms only).
6. Build check, secret scan, and credit-leak scan before commit/deploy.
```

### 3.2 Production Hardening & Credit Shield Prompt

```text
- Keep SARVAM_API_KEY and optional TTS config strictly in server env vars.
- Gate GET /api/credits behind ADMIN_TOKEN (403 in production without token).
- Strip cost/billing fields from all public API responses and UI components.
- Enforce sample-pill caching, per-IP sliding-window limits + cooldown,
  same-origin POST checks, and date-aware daily caps (auto-relaxed on judging day).
```

---

## 4. Deployment & Ops

### 4.1 Railway Deployment Prompt

```text
1. Bind Express to 0.0.0.0 and process.env.PORT || 3001.
2. Keep railway.json deterministic (buildCommand, startCommand, healthcheckPath: /api/health).
3. Keep Node >= 22.14.0 in package.json with JSON-store fallback if node:sqlite is absent.
4. Set SARVAM_API_KEY, NODE_ENV=production, and optional TTS vars as Railway service variables.
5. Verify GET https://<live-domain>/api/health returns ok: true and zero private model IDs.
```

### 4.2 Pre-Commit Safety Audit Command

```bash
grep -rnI -E "sk_[A-Za-z0-9_]{8,}|<private-model-token>|<private-preview-host>" \
  --exclude-dir=.git --exclude-dir=node_modules --exclude-dir=dist \
  --exclude-dir=.agents --exclude=".env" --exclude="*.db*" .
```

---

## 5. Social & Growth Templates

### 5.1 Bluesky Update Format (Under 300 Chars, Tagging Rules)

```text
<Short concrete update about one feature, metric, or UX decision>

Live: https://nudgezero-production.up.railway.app
Repo: https://github.com/kamal-v8/nudgezero

@SarvamAI @SarvamForDevs #SarvamYearEndHackathon
```
