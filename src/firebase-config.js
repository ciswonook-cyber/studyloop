/**
 * Firebase project configuration for StudyLoop.
 *
 * ┌──────────────────────────────────────────────────────────────────────┐
 * │  ACTION REQUIRED — replace every "YOUR_…" value below with the web   │
 * │  config of YOUR Firebase project:                                    │
 * │                                                                      │
 * │  Firebase console → Project settings → General → Your apps → Web app │
 * │                                                                      │
 * │  Also fill in `appCheckSiteKey` with your reCAPTCHA v3 site key if   │
 * │  you registered one under App Check → Apps → Web. Leave it as the    │
 * │  placeholder to run with App Check *debug tokens* instead (the       │
 * │  rules for this hackathon accept debug tokens — see src/firebase.js).│
 * └──────────────────────────────────────────────────────────────────────┘
 *
 * While any value still contains "YOUR_", StudyLoop boots in "demo shell"
 * mode: the full UI loads, but AI generation and the Firestore Library stay
 * paused and a banner explains why. Nothing is mocked — once a real config
 * is pasted in, every feature uses the live Firebase SDK.
 */
export const firebaseConfig = {
  apiKey: 'YOUR_API_KEY',
  authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
  projectId: 'YOUR_PROJECT_ID',
  storageBucket: 'YOUR_PROJECT_ID.firebasestorage.app',
  messagingSenderId: 'YOUR_MESSAGING_SENDER_ID',
  appId: 'YOUR_APP_ID',
  // Optional: reCAPTCHA v3 site key for App Check. Placeholder = debug tokens.
  appCheckSiteKey: 'YOUR_RECAPTCHA_V3_SITE_KEY',
};

/**
 * True only when the config looks like a real Firebase web config
 * (no placeholder markers left in the fields the SDK cannot work without).
 */
export function isFirebaseConfigured(config = firebaseConfig) {
  const required = ['apiKey', 'authDomain', 'projectId', 'appId'];
  return required.every(
    (key) =>
      typeof config[key] === 'string' &&
      config[key].length > 0 &&
      !config[key].includes('YOUR_'),
  );
}

/** True when a real reCAPTCHA v3 site key has been provided for App Check. */
export function hasRealAppCheckKey(config = firebaseConfig) {
  return (
    typeof config.appCheckSiteKey === 'string' &&
    config.appCheckSiteKey.length > 0 &&
    !config.appCheckSiteKey.includes('YOUR_')
  );
}
