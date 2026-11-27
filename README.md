# StudyLoop — Hybrid AI Study Companion

**Paste your notes. Get a summary, flashcards, and a quiz — generated on-device when the material is short, in the cloud when it's long.**

**▶ Live demo: https://studyloop-289ff.web.app** — open it in Chrome, load the
short sample and press **Summarize** to see the ⚡ on-device route badge, then
load the long sample to see the ☁ cloud badge.

StudyLoop is a web app built for **#BuildHybridAI 2026**. It turns any study
material into three revision tools — a structured **summary**, a deck of
**flashcards**, and a scored **multiple-choice quiz** — using **Firebase AI
Logic hybrid inference**: Chrome's built-in **Gemini Nano** model on-device,
and **Gemini** in the cloud, behind one SDK.

🔀 **The hybrid routing is the product.** A mode toggle (Auto / On-device /
Cloud) controls routing, an on-device status pill in the header reports what
the SDK says about Gemini Nano on your machine, and every single result
carries a **route badge** read from the SDK's own `inferenceSource` — where
the model *actually* ran, not where the app hoped it would.

---

## Features

- **Summarize** — TL;DR, a revision-grade summary paragraph, and key points.
- **Make Flashcards** — 6–10 flip cards (click to flip, shuffle, flip all).
- **Quiz Me** — 5 multiple-choice questions with instant marking, per-question
  explanations, a live score, and a final verdict.
- **Hybrid routing, genuinely implemented** with the Firebase web SDK
  (`firebase/ai`): `getAI` + `getGenerativeModel` with `HybridParams`
  (`InferenceMode`), `inCloudParams` (Gemini) and `onDeviceParams` (Gemini
  Nano via Chrome's Prompt API).
- **Auto routing policy** — input under **1,500 characters** prefers
  on-device (`PREFER_ON_DEVICE`); longer input goes to the cloud
  (`ONLY_IN_CLOUD`). *On-device* mode is `ONLY_ON_DEVICE` and fails loudly
  rather than silently rerouting; *Cloud* mode is `ONLY_IN_CLOUD`.
- **On-device warm-up** — the header pill tracks the SDK's device-model
  state (not prepared / preparing + download % / ready / unavailable), and
  the model is initialized via `initializeDeviceModel()` before on-device
  calls so a first run doesn't silently fall back while Nano downloads.
- **My Library** — every generated session is saved to **Firestore** under
  your **anonymous Firebase Auth** account; reopen or delete past sessions
  from the sidebar.
- **App Check** — reCAPTCHA v3 when a site key is configured; the official
  **debug-token** pattern otherwise, so local runs work with no site key.
- **Demo shell** — with the placeholder config the app still loads fully and
  explains itself; nothing is mocked, features simply wait for a real config.
- Two built-in samples (short = routes on-device, long = routes to cloud in
  Auto mode) demonstrate the router in under a minute.

## Tech stack

- Vite + vanilla JavaScript (no framework)
- `firebase` v13 web SDK — AI Logic (`firebase/ai`), Auth, Firestore, App Check
- On-device: Gemini Nano via Chrome's built-in Prompt API (through the SDK)
- Cloud: Gemini (`gemini-3.8-flash`) via the Gemini Developer API backend

## Quick start

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build into dist/
```

The app boots immediately, connected to the StudyLoop demo project whose web
config ships in `src/firebase-config.js`. To run it against your **own**
Firebase project instead, follow the next section.

## Setup — connect your Firebase project

1. **Create a project** at [console.firebase.google.com](https://console.firebase.google.com)
   (no billing plan required for the free tiers used here).
2. **Add a Web app** (Project settings → General → Your apps → `</>`), then
   paste its config object into [`src/firebase-config.js`](src/firebase-config.js),
   replacing the demo project's values that ship with this repo.
3. **Enable Anonymous Auth**: Firebase console → Authentication → Sign-in
   method → **Anonymous** → Enable.
4. **Create Firestore**: Firebase console → Firestore Database → Create
   database (start in production mode), and set these rules so each user can
   only touch their own Library:

   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /users/{uid}/sessions/{sessionId} {
         allow read, write: if request.auth != null && request.auth.uid == uid;
       }
     }
   }
   ```

5. **Enable AI Logic**: Firebase console → **AI Logic** → Get started, and
   choose the **Gemini Developer API** backend (free tier is fine). This is
   what the app's `GoogleAIBackend` talks to.
6. **App Check** (required by AI Logic):
   - *Fast path (debug tokens, accepted for this hackathon):* leave
     `appCheckSiteKey` as the placeholder in `firebase-config.js`. The app
     then uses a fixed App Check debug token (set in `src/firebase.js`) —
     already registered for the demo project, so the live demo just works.
     For your own project, register that same token under Firebase console →
     App Check → Apps → your web app → ⋮ → Manage debug tokens. (Debug
     tokens are not secrets; production deployments should use reCAPTCHA v3.)
   - *Production path:* register the web app with the **reCAPTCHA v3**
     provider in App Check, then paste the site key into
     `appCheckSiteKey` in `firebase-config.js`.
7. Reload the app — the header pill switches to "Firebase: connected
   (anonymous)" and generation + Library light up.

### Trying the on-device route

On-device inference uses Gemini Nano built into Chrome. You need a recent
Chrome on a capable desktop (see Chrome's
[built-in AI requirements](https://developer.chrome.com/docs/ai/built-in)).
Click **Prepare on-device model** in the header (first run may download the
model — that needs a user gesture, which is why it's a button), then run the
**Short sample** in Auto mode and watch for the green
**⚡ On-device · Gemini Nano** badge.

## Project structure

```
index.html               Page shell: header, input panel, results, library
src/
  firebase-config.js     👈 paste your Firebase web config here
  firebase.js            App / App Check / Auth (anonymous) / Firestore init
  ai.js                  Hybrid routing engine + Summarize/Flashcards/Quiz
  library.js             Firestore sessions ("My Library")
  samples.js             Built-in short & long sample texts
  main.js                UI wiring (mode toggle, rendering, quiz/flash logic)
  styles.css             Design system
```

## How the routing works (design notes)

Every action calls `runHybrid()` in `src/ai.js`, which resolves an
`InferenceMode` from the user's mode + input length, builds (and caches) a
hybrid model with `getGenerativeModel(ai, { mode, inCloudParams, onDeviceParams })`,
warms the device model when the route can use it, and calls
`generateContent()`. The displayed badge comes from
`result.response.inferenceSource`, the SDK's per-response report.

Flashcards and quiz answers are requested as JSON in the prompt and parsed
defensively (fence-stripping + outermost-JSON fallback), because on-device
models don't reliably honor strict response schemas — the same code path
therefore works identically on both routes.

## License

Apache-2.0 — see [LICENSE](LICENSE).
