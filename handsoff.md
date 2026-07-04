# AraSub — Development Roadmap

> Full plan covering API integration, training feature, error system, security, and monetization.

---

## Phase 1: API Integration + Error System

### 1A. Remove API from UI + Hardcode Key
- Remove the "Groq AI (Free)" card from Settings in `popup.html`
- Remove Groq key save/load handlers in `popup.js`
- In `background.js`, replace `chrome.storage.sync.get("groqApiKey")` with key embedded directly
- Key is split across 3-4 variables reassembled at runtime (basic anti-scrape)

### 1B. Structured Error System
Standardized error reporting across ALL JS files. Every `catch` block and failure branch gets an `Err()` call:

```
Error shape: { type: "ARA_ERROR", code, message, context, timestamp }
```

Prefix: `[file.module] CODE: message`
- `[bg.explain] AI_EXPLAIN_FAILED: Groq API returned an error`
- `[popup.download] DOWNLOAD_FAILED: Cannot access tabs`
- `[content.translate] TRANSLATE_BATCH_FAILED: Batch line mismatch`
- `[training.quiz] QUIZ_GENERATE_FAILED: Invalid AI response`

Files to instrument: `background.js`, `popup.js`, `content-isolated.js`, `content-main.js`, `training.js`

### 1C. Enhanced AI Prompt (multi-language)
The `EXPLAIN_WORD` and `GENERATE_QUIZ` prompts are dynamically constructed based on the user's target language. Prompt includes:
- Word meaning in English + translation to user's native language
- Usage example in context
- How to naturally use the word
- For quizzes: 3 similar difficult sentences, only 1 correct

Uses browser `speechSynthesis` (Google TTS on Chrome) for pronunciation.

---

## Phase 2: Training Feature

### New files: `src/training/training.html`, `src/training/training.js`, `src/training/training.css`

- Separate window (opened via `chrome.tabs.create`)
- Shows saved vocabulary words
- User selects a word → AI generates 3 sentences (only 1 correct)
- Duolingo-like system:
  - Correct: +10 XP, green pulse, checkmark, "ding" sound (200→400Hz)
  - Wrong: -1 heart, red shake, X icon, "buzz" sound (300→100Hz)
  - Streak: 3+ correct → +5 bonus XP, fire glow animation
  - Word mastery: 5 correct → level up, confetti animation
  - 0 hearts → game over
- Web Audio API for sounds (no external files)
- CSS `@keyframes` for animations
- Progress saved to `chrome.storage.local` under `trainingState`

### manifest.json updates:
- Add `src/training/training.html` to `web_accessible_resources`
- Add `GENERATE_QUIZ` message handler in `background.js`

---

## Phase 3: Security Hardening

### 3A. javascript-obfuscator Build Step
- `package.json` with `build` script
- Obfuscate all JS: control flow flattening, string array encoding, identifier renaming
- API key split across encoded string arrays

### 3B. Manifest Security
- Add `content_security_policy`: `"script-src 'self'; object-src 'self'"`
- Tighten `host_permissions` to required domains only

### 3C. Server-Side Proxy (long-term, replaces hardcoded key)

---

## Housekeeping
- **Icons**: Replaced all 4 icon sizes with single `logo.png` (2048×2048). Updated manifest.json references.
- Backend server holds the Groq key
- Extension calls your endpoint
- Prevents key extraction entirely

---

## Phase 4: Backend + Subscription System

### New `server/` directory
- Express.js server
- Firebase Auth or JWT for user accounts
- Stripe for payment processing
- SQLite/PostgreSQL for user data

### Subscription Tiers:

| Feature | Free | Pro ($4.99/mo) | Premium ($9.99/mo) |
|---|---|---|---|
| Bilingual subtitles | ✅ | ✅ | ✅ |
| Translation | ✅ | ✅ | ✅ |
| Vocabulary save limit | 20 words | Unlimited | Unlimited |
| AI word explanations | ❌ | ✅ | ✅ |
| AI training/practice | 5 quizzes/day | 50 quizzes/day | Unlimited |
| Anki export | ❌ | ✅ | ✅ |
| Priority AI (faster model) | ❌ | ❌ | ✅ |
| Progress statistics | ❌ | ✅ | ✅ |
| Custom themes | Basic | All | All |
| Early access | ❌ | ❌ | ✅ |

### Extension Auth Flow
1. Popup shows login/signup if not authenticated
2. Auth token in `chrome.storage.local`
3. Paid feature checks → server validates subscription
4. Free tier limits enforced by background script

---

## Phase 5: Long-Term Considerations

| Risk | Mitigation |
|---|---|
| **Groq API rate limits** | Upgrade to paid Groq plan or backend proxy with per-user limiting |
| **YouTube DOM breakage** | Weekly CI test; maintain changelog |
| **Chrome Web Store rejects obfuscated code** | Clean-source build for review, obfuscated for distribution |
| **`chrome.storage.local` 10MB quota** | Cloud sync (Pro feature) |
| **User loses progress** | Optional cloud backup (login required) |
| **Payment compliance** | Stripe Checkout (hosted — handles PCI) |
| **Privacy regulations** | Privacy policy, data deletion endpoint |
| **Obfuscation maintenance** | Automate build in CI/CD |
| **Cross-browser compatibility** | Document Firefox/Edge differences for future |

---

## Implementation Status

| Step | Description | Status |
|---|---|---|
| 1 | Phase 1A: Remove API from UI + embed key | ✅ Done |
| 2 | Phase 1B: Structured error system across all files | ✅ Done |
| 3 | Phase 2: Build training feature | ✅ Done |
| 4 | Phase 3A: Add build system + obfuscation | ✅ Done |
| 5 | Phase 3B: Manifest security (CSP + tighten permissions) | ✅ Done |
| 6 | Phase 4: Deploy backend + Stripe subscriptions | ✅ Done |
| 7 | Phase 3C: Migrate AI calls to backend proxy | ✅ Done (part of Phase 4) |
| 8 | Polish, testing, Chrome Web Store submission | ⏳ Pending |
