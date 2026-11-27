/**
 * Firebase project configuration for StudyLoop.
 *
 * ┌──────────────────────────────────────────────────────────────────────┐
 * │  This file ships wired to the StudyLoop demo project               │
 * │  (studyloop-289ff) — the values below are that project's standard   │
 * │  Firebase *web* config: client identifiers that are embedded in    │
 * │  every deployed web bundle, not secrets. Access is controlled by   │
 * │  Firestore security rules and App Check, not by hiding this object.│
 * │                                                                      │
 * │  To run StudyLoop against your OWN Firebase project instead,       │
 * │  replace the values with your web config:                          │
 * │  Firebase console → Project settings → General → Your apps → Web   │
 * │                                                                      │
 * │  Also fill in `appCheckSiteKey` with your reCAPTCHA v3 site key if │
 * │  you registered one under App Check → Apps → Web. Leave it as the  │
 * │  placeholder to run with App Check *debug tokens* instead (the     │
 * │  rules for this hackathon accept debug tokens — see src/firebase.js).│
 * └──────────────────────────────────────────────────────────────────────┘
 *
 * While any value still contains "YOUR_", StudyLoop boots in "demo shell"
 * mode: the full UI loads, but AI generation and the Firestore Library stay
 * paused and a banner explains why. Nothing is mocked — once a real config
 * is pasted in, every feature uses the live Firebase SDK.
 */
export const firebaseConfig = {
  apiKey: 'AIzaSyB40ouBO9roBc1M_Rakm98g1ebdXZWwFNY',
  authDomain: 'studyloop-289ff.firebaseapp.com',
  projectId: 'studyloop-289ff',
  storageBucket: 'studyloop-289ff.firebasestorage.app',
  messagingSenderId: '350303389951',
  appId: '1:350303389951:web:47017f9c700306514b24ca',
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
