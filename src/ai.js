/**
 * StudyLoop hybrid inference engine.
 *
 * Every AI feature in the app funnels through `runHybrid()`, which builds a
 * Firebase AI Logic *hybrid* model (`getGenerativeModel` with `HybridParams`):
 *
 *   - `mode`           — an `InferenceMode` chosen by the router below
 *   - `inCloudParams`  — the cloud model (Gemini) used for in-cloud inference
 *   - `onDeviceParams` — options for Chrome's built-in Gemini Nano model
 *
 * Routing policy
 * ──────────────
 *   User picks:  Auto | On-device | Cloud
 *   Auto:        input < ON_DEVICE_CHAR_LIMIT  → PREFER_ON_DEVICE
 *                input ≥ ON_DEVICE_CHAR_LIMIT  → ONLY_IN_CLOUD
 *   On-device:   ONLY_ON_DEVICE  (fails loudly if Nano is unavailable —
 *                                 never silently reroutes)
 *   Cloud:       ONLY_IN_CLOUD
 *
 * Truth in labelling: the route badge shown to the user is NOT the requested
 * route — it is `result.response.inferenceSource`, the SDK's own report of
 * where inference actually ran ("on_device" | "in_cloud").
 */
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode } from 'firebase/ai';
import { app, demoShell } from './firebase.js';

/** Inputs shorter than this prefer the on-device model in Auto mode. */
export const ON_DEVICE_CHAR_LIMIT = 1500;

/** Cloud model used for in-cloud inference. */
export const CLOUD_MODEL = 'gemini-3.8-flash';

export class DemoShellError extends Error {
  constructor() {
    super(
      'Demo shell: add your Firebase config in src/firebase-config.js to enable AI features.',
    );
    this.name = 'DemoShellError';
  }
}

// ---------------------------------------------------------------------------
// AI instance + device-model status
// ---------------------------------------------------------------------------

let aiInstance = null;
function getAiInstance() {
  if (demoShell) throw new DemoShellError();
  if (!aiInstance) {
    aiInstance = getAI(app, { backend: new GoogleAIBackend() });
  }
  return aiInstance;
}

/**
 * On-device status, as reported by the SDK:
 *   'unknown'     — not probed yet
 *   'preparing'   — initializeDeviceModel() in flight (may be downloading)
 *   'ready'       — SDK initialized the on-device model successfully
 *   'unavailable' — SDK could not initialize an on-device model on this device
 */
let deviceStatus = 'unknown';
let deviceProbePromise = null;
const deviceStatusListeners = new Set();

export function getDeviceStatus() {
  return deviceStatus;
}

export function onDeviceStatusChanged(fn) {
  deviceStatusListeners.add(fn);
  fn(deviceStatus);
  return () => deviceStatusListeners.delete(fn);
}

function setDeviceStatus(next) {
  if (deviceStatus === next) return;
  deviceStatus = next;
  deviceStatusListeners.forEach((fn) => fn(next));
}

const modelCache = new Map();
function getHybridModel(inferenceMode) {
  if (!modelCache.has(inferenceMode)) {
    modelCache.set(
      inferenceMode,
      getGenerativeModel(getAiInstance(), {
        mode: inferenceMode,
        inCloudParams: { model: CLOUD_MODEL },
        onDeviceParams: {},
      }),
    );
  }
  return modelCache.get(inferenceMode);
}

/**
 * Ask the SDK to initialize the on-device model (this can trigger the Gemini
 * Nano download on first use, which is why Chrome requires a user gesture).
 * Resolves true when the on-device model is ready, false when unavailable.
 * The outcome doubles as our availability probe — it is the SDK itself
 * reporting whether on-device inference can run here.
 */
export function prepareOnDeviceModel(onDownloadProgress) {
  if (demoShell) return Promise.resolve(false);
  if (deviceStatus === 'ready') return Promise.resolve(true);
  if (deviceProbePromise) return deviceProbePromise;

  setDeviceStatus('preparing');
  deviceProbePromise = (async () => {
    try {
      const model = getHybridModel(InferenceMode.PREFER_ON_DEVICE);
      await model.initializeDeviceModel((progress) => {
        if (typeof onDownloadProgress === 'function') onDownloadProgress(progress);
      });
      setDeviceStatus('ready');
      return true;
    } catch (err) {
      console.info('[StudyLoop] On-device model unavailable:', err?.message || err);
      setDeviceStatus('unavailable');
      return false;
    } finally {
      deviceProbePromise = null;
    }
  })();
  return deviceProbePromise;
}

// ---------------------------------------------------------------------------
// Routing
// ---------------------------------------------------------------------------

/**
 * Decide the InferenceMode for a request.
 * @param {'auto'|'device'|'cloud'} userMode
 * @param {number} charCount length of the study material
 * @returns {{ inferenceMode: string, label: string, reason: string }}
 */
export function resolveRoute(userMode, charCount) {
  if (userMode === 'device') {
    return {
      inferenceMode: InferenceMode.ONLY_ON_DEVICE,
      label: 'On-device',
      reason: 'You forced on-device inference.',
    };
  }
  if (userMode === 'cloud') {
    return {
      inferenceMode: InferenceMode.ONLY_IN_CLOUD,
      label: 'Cloud',
      reason: 'You forced cloud inference.',
    };
  }
  // Auto
  if (charCount < ON_DEVICE_CHAR_LIMIT) {
    return {
      inferenceMode: InferenceMode.PREFER_ON_DEVICE,
      label: 'Auto → On-device preferred',
      reason: `Short input (${charCount} chars < ${ON_DEVICE_CHAR_LIMIT}) — Gemini Nano is faster and private.`,
    };
  }
  return {
    inferenceMode: InferenceMode.ONLY_IN_CLOUD,
    label: 'Auto → Cloud',
    reason: `Long input (${charCount} chars ≥ ${ON_DEVICE_CHAR_LIMIT}) — cloud Gemini handles the heavier reasoning.`,
  };
}

// ---------------------------------------------------------------------------
// Core call
// ---------------------------------------------------------------------------

/**
 * Run one hybrid inference call.
 * @returns {Promise<{ text: string, inferenceSource: string|null,
 *                     route: object, latencyMs: number }>}
 *   `inferenceSource` is the SDK-reported actual route:
 *   'on_device' | 'in_cloud' | null (older responses may omit it).
 */
export async function runHybrid(prompt, { userMode, charCount, onDownloadProgress } = {}) {
  if (demoShell) throw new DemoShellError();
  const route = resolveRoute(userMode, charCount ?? prompt.length);
  const model = getHybridModel(route.inferenceMode);

  // Warm the on-device model first whenever the route can use it, so a
  // PREFER_ON_DEVICE call doesn't silently fall back just because Nano was
  // still downloading. (No-op cost when the route is cloud-only.)
  if (route.inferenceMode !== InferenceMode.ONLY_IN_CLOUD) {
    await prepareOnDeviceModel(onDownloadProgress);
    if (
      route.inferenceMode === InferenceMode.ONLY_ON_DEVICE &&
      deviceStatus !== 'ready'
    ) {
      throw new Error(
        'On-device inference is not available on this device/browser, and On-device mode never falls back to the cloud. Try Auto or Cloud mode. (Gemini Nano needs a recent Chrome on a capable device.)',
      );
    }
  }

  const started = performance.now();
  const result = await model.generateContent(prompt);
  const latencyMs = Math.round(performance.now() - started);
  const response = result.response;
  return {
    text: response.text(),
    inferenceSource: response.inferenceSource ?? null,
    route,
    latencyMs,
  };
}

// ---------------------------------------------------------------------------
// JSON extraction — the models are asked for JSON; parse defensively because
// on-device models occasionally wrap output in prose or code fences.
// ---------------------------------------------------------------------------

export function parseModelJSON(raw) {
  if (typeof raw !== 'string') throw new Error('Model returned a non-text response.');
  let text = raw.trim();
  // Strip markdown code fences if present.
  text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  try {
    return JSON.parse(text);
  } catch {
    // Fall back to the outermost JSON object/array in the text.
    const starts = [text.indexOf('{'), text.indexOf('[')].filter((i) => i >= 0);
    const ends = [text.lastIndexOf('}'), text.lastIndexOf(']')].filter((i) => i >= 0);
    if (starts.length && ends.length) {
      const slice = text.slice(Math.min(...starts), Math.max(...ends) + 1);
      return JSON.parse(slice);
    }
    throw new Error('The model did not return valid JSON. Please try again.');
  }
}

// ---------------------------------------------------------------------------
// Study actions
// ---------------------------------------------------------------------------

function studyContext(text) {
  return `Here is the study material:\n\n"""\n${text}\n"""`;
}

/** Summarize → { tldr, summary, keyPoints[] } */
export async function summarize(text, options) {
  const prompt = `${studyContext(text)}

Summarize this study material for a student revising for an exam.
Respond with ONLY a JSON object in exactly this shape, no markdown fences:
{"tldr": "one sentence, max 25 words", "summary": "a clear summary paragraph of 80-140 words", "keyPoints": ["4 to 6 short bullet points, each under 20 words"]}`;
  const { text: raw, ...meta } = await runHybrid(prompt, {
    ...options,
    charCount: text.length,
  });
  const data = parseModelJSON(raw);
  return {
    ...meta,
    result: {
      tldr: String(data.tldr || ''),
      summary: String(data.summary || ''),
      keyPoints: Array.isArray(data.keyPoints) ? data.keyPoints.map(String) : [],
    },
  };
}

/** Flashcards → [{ front, back }] */
export async function makeFlashcards(text, options) {
  const prompt = `${studyContext(text)}

Create flashcards that test the most important facts and concepts in this study material.
Respond with ONLY a JSON array in exactly this shape, no markdown fences:
[{"front": "a question or term", "back": "the answer or definition, 1-2 sentences"}]
Create between 6 and 10 cards. Fronts must be questions or prompts, never statements copied verbatim.`;
  const { text: raw, ...meta } = await runHybrid(prompt, {
    ...options,
    charCount: text.length,
  });
  const data = parseModelJSON(raw);
  const cards = (Array.isArray(data) ? data : data.cards || [])
    .filter((c) => c && (c.front || c.question) && (c.back || c.answer))
    .map((c) => ({
      front: String(c.front || c.question),
      back: String(c.back || c.answer),
    }));
  if (!cards.length) throw new Error('The model returned no usable flashcards. Please try again.');
  return { ...meta, result: cards };
}

/** Quiz → [{ question, options[4], answerIndex, explanation }] */
export async function makeQuiz(text, options) {
  const prompt = `${studyContext(text)}

Write a multiple-choice quiz that tests understanding of this study material.
Respond with ONLY a JSON object in exactly this shape, no markdown fences:
{"questions": [{"question": "...", "options": ["...", "...", "...", "..."], "answerIndex": 0, "explanation": "why the correct answer is right, 1 sentence"}]}
Write exactly 5 questions. Each question must have exactly 4 options and exactly one correct answer. Vary which option is correct.`;
  const { text: raw, ...meta } = await runHybrid(prompt, {
    ...options,
    charCount: text.length,
  });
  const data = parseModelJSON(raw);
  const questions = (Array.isArray(data) ? data : data.questions || [])
    .filter(
      (q) =>
        q &&
        typeof q.question === 'string' &&
        Array.isArray(q.options) &&
        q.options.length >= 2 &&
        Number.isInteger(q.answerIndex) &&
        q.answerIndex >= 0 &&
        q.answerIndex < q.options.length,
    )
    .map((q) => ({
      question: String(q.question),
      options: q.options.map(String),
      answerIndex: q.answerIndex,
      explanation: String(q.explanation || ''),
    }));
  if (!questions.length) throw new Error('The model returned no usable quiz questions. Please try again.');
  return { ...meta, result: questions };
}
