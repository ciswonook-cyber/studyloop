/**
 * Firebase bootstrap for StudyLoop.
 *
 * Initializes (only when a real config is present in firebase-config.js):
 *   - Firebase App
 *   - App Check   — reCAPTCHA v3 when a site key is configured; otherwise the
 *                   official *debug token* pattern, so the app runs locally
 *                   with no site key (hackathon rules accept debug tokens).
 *   - Auth        — anonymous sign-in; every user gets a stable uid that owns
 *                   their Library in Firestore.
 *   - Firestore   — the database behind "My Library".
 *
 * If the config is still placeholder, nothing here throws: the module exports
 * `demoShell: true` and null services, and the UI explains the state.
 */
import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import { getAuth, onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import {
  firebaseConfig,
  hasRealAppCheckKey,
  isFirebaseConfigured,
} from './firebase-config.js';

export const demoShell = !isFirebaseConfigured();

let app = null;
let auth = null;
let db = null;
let appCheck = null;
let currentUser = null;
const authListeners = new Set();

if (!demoShell) {
  app = initializeApp(firebaseConfig);

  // ---- App Check -----------------------------------------------------------
  // Debug-token pattern: when no real reCAPTCHA site key is configured, set
  // the global debug flag *before* initializeAppCheck. The SDK then mints a
  // debug token (printed to the browser console on first run — register it in
  // Firebase console → App Check → Apps → ⋮ → Manage debug tokens) and the
  // reCAPTCHA provider is never actually invoked. This keeps local/dev runs
  // fully functional without a site key, and the hackathon accepts it.
  try {
    if (hasRealAppCheckKey()) {
      appCheck = initializeAppCheck(app, {
        provider: new ReCaptchaV3Provider(firebaseConfig.appCheckSiteKey),
        isTokenAutoRefreshEnabled: true,
      });
    } else {
      // Fixed debug token (registered in Firebase console → App Check → Apps →
      // Manage debug tokens). A fixed value keeps every deployment on the same
      // registerable token; `true` would mint a random per-browser token that
      // can never be registered in advance. Debug tokens are not secrets.
      // eslint-disable-next-line no-restricted-globals
      self.FIREBASE_APPCHECK_DEBUG_TOKEN = 'e90fa79a-38bf-441f-8a31-93e244a7127c';
      appCheck = initializeAppCheck(app, {
        provider: new ReCaptchaV3Provider('debug-token-placeholder-key'),
        isTokenAutoRefreshEnabled: true,
      });
    }
  } catch (err) {
    // App Check must never take the whole app down with it.
    console.warn('[StudyLoop] App Check initialization skipped:', err);
    appCheck = null;
  }

  auth = getAuth(app);
  db = getFirestore(app);

  onAuthStateChanged(auth, (user) => {
    currentUser = user;
    authListeners.forEach((fn) => fn(user));
  });

  // Anonymous sign-in: no forms, no passwords — the uid scopes the Library.
  signInAnonymously(auth).catch((err) => {
    console.error('[StudyLoop] Anonymous sign-in failed:', err);
  });
}

/** Subscribe to auth state. Returns an unsubscribe function. */
export function onUserChanged(fn) {
  authListeners.add(fn);
  if (currentUser) fn(currentUser);
  return () => authListeners.delete(fn);
}

/** Resolves with the signed-in (anonymous) user, or null in demo shell. */
export function waitForUser(timeoutMs = 8000) {
  if (demoShell) return Promise.resolve(null);
  if (currentUser) return Promise.resolve(currentUser);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(currentUser), timeoutMs);
    const unsub = onUserChanged((user) => {
      if (user) {
        clearTimeout(timer);
        unsub();
        resolve(user);
      }
    });
  });
}

export { app, appCheck, auth, db };
