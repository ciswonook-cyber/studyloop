/**
 * StudyLoop UI wiring.
 *
 * All AI work is delegated to src/ai.js (real Firebase AI Logic hybrid calls);
 * persistence to src/library.js (Firestore). This file only owns DOM state:
 * the mode toggle, result rendering, flashcard/quiz interaction, the header
 * status pills and the Library sidebar.
 */
import './styles.css';
import { LONG_SAMPLE, SHORT_SAMPLE } from './samples.js';
import { demoShell, onUserChanged } from './firebase.js';
import {
  DemoShellError,
  getDeviceStatus,
  makeFlashcards,
  makeQuiz,
  onDeviceStatusChanged,
  prepareOnDeviceModel,
  resolveRoute,
  summarize,
} from './ai.js';
import { deleteSession, saveSession, subscribeSessions } from './library.js';

// ---------------------------------------------------------------------------
// DOM handles
// ---------------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const els = {
  input: $('study-input'),
  charCount: $('char-count'),
  routeHint: $('route-hint'),
  modeHelp: $('mode-help'),
  segBtns: [...document.querySelectorAll('.seg-btn')],
  busyLine: $('busy-line'),
  busyText: $('busy-text'),
  errorLine: $('error-line'),
  emptyState: $('empty-state'),
  hybridPill: $('hybrid-pill'),
  hybridPillText: $('hybrid-pill-text'),
  firebasePill: $('firebase-pill'),
  firebasePillText: $('firebase-pill-text'),
  warmupBtn: $('warmup-btn'),
  demoBanner: $('demo-banner'),
  libraryList: $('library-list'),
  libraryEmpty: $('library-empty'),
  libraryStatus: $('library-status'),
  toast: $('toast'),
};

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
let userMode = 'auto';
let busy = false;
let quizState = null; // { questions, answered: Map<qIdx, chosenIdx> }
let lastQuizSource = null; // route of the last quiz, kept for retakes
let toastTimer = null;

const MODE_HELP = {
  auto: 'Auto routes short material to the on-device model and long material to the cloud.',
  device:
    'On-device forces Gemini Nano on this device. No fallback: if it is unavailable, the action reports an error.',
  cloud: 'Cloud always runs Gemini via Firebase AI Logic.',
};

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------
function toast(message, ms = 3400) {
  els.toast.textContent = message;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (els.toast.hidden = true), ms);
}

function showError(message) {
  els.errorLine.textContent = message;
  els.errorLine.hidden = !message;
}

function setBusy(on, text) {
  busy = on;
  els.busyLine.hidden = !on;
  if (text) els.busyText.textContent = text;
  document
    .querySelectorAll('.action-row .btn')
    .forEach((b) => (b.disabled = on));
}

function escapeHTML(s) {
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/** Text + styling for a route badge, from the SDK-reported inference source. */
function badgeInfo(inferenceSource, routeLabel, latencyMs) {
  let cls = '';
  let main = '';
  if (inferenceSource === 'on_device') {
    cls = 'device';
    main = '⚡ On-device · Gemini Nano';
  } else if (inferenceSource === 'in_cloud') {
    cls = 'cloud';
    main = '☁ Cloud · Gemini';
  } else {
    main = `Route: ${routeLabel || '—'}`;
  }
  const bits = [main];
  if (routeLabel && inferenceSource) bits.push(`requested: ${routeLabel}`);
  if (typeof latencyMs === 'number') bits.push(`${latencyMs} ms`);
  return { cls, text: bits.join(' · ') };
}

function applyBadge(viewEl, inferenceSource, routeLabel, latencyMs) {
  const badge = viewEl.querySelector('[data-route-badge]');
  const { cls, text } = badgeInfo(inferenceSource, routeLabel, latencyMs);
  badge.className = `route-badge ${cls}`;
  badge.textContent = text;
}

function showOnly(viewId) {
  ['summary-view', 'flashcards-view', 'quiz-view'].forEach((id) => {
    $(id).hidden = id !== viewId;
  });
  els.emptyState.hidden = Boolean(viewId);
}

// ---------------------------------------------------------------------------
// Header status pills
// ---------------------------------------------------------------------------
function renderDevicePill(status, extra = '') {
  const pill = els.hybridPill;
  pill.className = 'pill';
  if (demoShell) {
    pill.classList.add('pill-bad');
    els.hybridPillText.textContent = 'On-device: needs Firebase config';
    els.warmupBtn.hidden = true;
    return;
  }
  switch (status) {
    case 'ready':
      pill.classList.add('pill-ready');
      els.hybridPillText.textContent = 'On-device: Ready · Gemini Nano';
      els.warmupBtn.hidden = true;
      break;
    case 'preparing':
      pill.classList.add('pill-busy');
      els.hybridPillText.textContent = extra || 'On-device: preparing model…';
      els.warmupBtn.hidden = true;
      break;
    case 'unavailable':
      pill.classList.add('pill-bad');
      els.hybridPillText.textContent = 'On-device: unavailable — cloud fallback';
      els.warmupBtn.hidden = false;
      els.warmupBtn.textContent = 'Retry on-device setup';
      break;
    default:
      els.hybridPillText.textContent = 'On-device: not prepared yet';
      els.warmupBtn.hidden = false;
      els.warmupBtn.textContent = 'Prepare on-device model';
  }
}

function renderFirebasePill() {
  if (demoShell) {
    els.firebasePill.className = 'pill pill-bad';
    els.firebasePillText.textContent = 'Firebase: demo shell';
    els.libraryStatus.textContent = 'Not connected';
    return;
  }
  els.firebasePill.className = 'pill pill-busy';
  els.firebasePillText.textContent = 'Firebase: connecting…';
}

onDeviceStatusChanged((status) => renderDevicePill(status));
renderFirebasePill();
if (demoShell) {
  els.demoBanner.hidden = false;
} else {
  onUserChanged((user) => {
    if (user) {
      els.firebasePill.className = 'pill pill-cloud';
      els.firebasePillText.textContent = 'Firebase: connected (anonymous)';
      els.libraryStatus.textContent = 'Synced';
    }
  });
}

els.warmupBtn.addEventListener('click', async () => {
  renderDevicePill('preparing');
  const ok = await prepareOnDeviceModel((progress) => {
    renderDevicePill(
      'preparing',
      `On-device: downloading model… ${Math.round(progress * 100)}%`,
    );
  });
  renderDevicePill(getDeviceStatus());
  toast(
    ok
      ? 'On-device model is ready — short tasks can now run fully on this device.'
      : 'On-device model is not available on this device/browser. Cloud routing still works.',
    4200,
  );
});

// ---------------------------------------------------------------------------
// Input, samples, mode toggle, route hint
// ---------------------------------------------------------------------------
function refreshInputMeta() {
  const len = els.input.value.length;
  els.charCount.textContent = `${len.toLocaleString()} character${len === 1 ? '' : 's'}`;
  if (!len) {
    els.routeHint.textContent = '';
    return;
  }
  const route = resolveRoute(userMode, len);
  els.routeHint.textContent = `Next run: ${route.label}`;
}

els.input.addEventListener('input', refreshInputMeta);

$('sample-short-btn').addEventListener('click', () => {
  els.input.value = SHORT_SAMPLE;
  refreshInputMeta();
  els.input.focus();
});
$('sample-long-btn').addEventListener('click', () => {
  els.input.value = LONG_SAMPLE;
  refreshInputMeta();
  els.input.focus();
});

function setMode(mode) {
  userMode = mode;
  els.segBtns.forEach((btn) => {
    const active = btn.dataset.mode === mode;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', String(active));
  });
  els.modeHelp.textContent = MODE_HELP[mode];
  refreshInputMeta();
}
els.segBtns.forEach((btn) =>
  btn.addEventListener('click', () => setMode(btn.dataset.mode)),
);
setMode('auto');

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------
const ACTIONS = {
  summary: { fn: summarize, view: 'summary-view', busy: 'Summarizing…' },
  flashcards: { fn: makeFlashcards, view: 'flashcards-view', busy: 'Building flashcards…' },
  quiz: { fn: makeQuiz, view: 'quiz-view', busy: 'Writing quiz questions…' },
};

async function runAction(kind) {
  if (busy) return;
  const text = els.input.value.trim();
  showError('');
  if (!text) {
    showError('Add some study material first — paste text or use a sample.');
    els.input.focus();
    return;
  }
  if (demoShell) {
    showError(new DemoShellError().message);
    return;
  }

  const action = ACTIONS[kind];
  setBusy(true, action.busy);
  try {
    const outcome = await action.fn(text, {
      userMode,
      onDownloadProgress: (progress) => {
        els.busyText.textContent = `Downloading on-device model… ${Math.round(progress * 100)}%`;
      },
    });
    renderResult(kind, outcome);
    showOnly(action.view);

    // Persist to the Library (best-effort; never blocks the result).
    const savedId = await saveSession({
      sourceText: text,
      mode: userMode,
      kind,
      result: outcome.result,
      routeLabel: outcome.route.label,
      inferenceSource: outcome.inferenceSource,
    });
    if (savedId) toast('Saved to My Library.');
  } catch (err) {
    console.error(`[StudyLoop] ${kind} failed:`, err);
    showError(err?.message || 'Something went wrong. Please try again.');
  } finally {
    setBusy(false);
  }
}

$('summarize-btn').addEventListener('click', () => runAction('summary'));
$('flashcards-btn').addEventListener('click', () => runAction('flashcards'));
$('quiz-btn').addEventListener('click', () => runAction('quiz'));

// ---------------------------------------------------------------------------
// Result rendering
// ---------------------------------------------------------------------------
function renderResult(kind, outcome, { savedBadge = false } = {}) {
  if (kind === 'summary') renderSummary(outcome, savedBadge);
  if (kind === 'flashcards') renderFlashcards(outcome, savedBadge);
  if (kind === 'quiz') renderQuiz(outcome, savedBadge);
}

function renderSummary(outcome, savedBadge) {
  const view = $('summary-view');
  const { tldr, summary, keyPoints } = outcome.result;
  $('summary-tldr').textContent = tldr || '—';
  $('summary-body').textContent = summary || '';
  $('summary-points').innerHTML = keyPoints
    .map((p) => `<li>${escapeHTML(p)}</li>`)
    .join('');
  applyBadge(
    view,
    outcome.inferenceSource,
    savedBadge ? 'Saved session' : outcome.route?.label,
    savedBadge ? undefined : outcome.latencyMs,
  );
}

function renderFlashcards(outcome, savedBadge) {
  const view = $('flashcards-view');
  const cards = outcome.result;
  $('flash-count').textContent = `${cards.length} cards`;
  const grid = $('flash-grid');
  grid.innerHTML = '';
  cards.forEach((card, i) => {
    const el = document.createElement('div');
    el.className = 'flashcard';
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', `Flashcard ${i + 1}. Activate to flip.`);
    el.innerHTML = `
      <div class="flashcard-inner">
        <div class="flash-face flash-front">
          <span class="flash-tag">Question ${i + 1}</span>
          <span class="flash-text">${escapeHTML(card.front)}</span>
        </div>
        <div class="flash-face flash-back">
          <span class="flash-tag">Answer</span>
          <span class="flash-text">${escapeHTML(card.back)}</span>
        </div>
      </div>`;
    const flip = () => el.classList.toggle('flipped');
    el.addEventListener('click', flip);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        flip();
      }
    });
    grid.appendChild(el);
  });
  applyBadge(
    view,
    outcome.inferenceSource,
    savedBadge ? 'Saved session' : outcome.route?.label,
    savedBadge ? undefined : outcome.latencyMs,
  );
}

$('flash-shuffle').addEventListener('click', () => {
  const grid = $('flash-grid');
  const cards = [...grid.children];
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  cards.forEach((c) => {
    c.classList.remove('flipped');
    grid.appendChild(c);
  });
});
$('flash-flip-all').addEventListener('click', () => {
  document
    .querySelectorAll('#flash-grid .flashcard')
    .forEach((c) => c.classList.toggle('flipped'));
});

function renderQuiz(outcome, savedBadge) {
  const view = $('quiz-view');
  lastQuizSource = outcome.inferenceSource ?? lastQuizSource;
  quizState = { questions: outcome.result, answered: new Map() };
  const list = $('quiz-list');
  list.innerHTML = '';
  $('quiz-final').hidden = true;
  $('quiz-restart').hidden = true;

  outcome.result.forEach((q, qi) => {
    const block = document.createElement('div');
    block.className = 'quiz-q';
    block.innerHTML = `
      <h4>${qi + 1}. ${escapeHTML(q.question)}</h4>
      <div class="quiz-options">
        ${q.options
          .map(
            (opt, oi) =>
              `<button class="quiz-option" data-q="${qi}" data-o="${oi}">${escapeHTML(opt)}</button>`,
          )
          .join('')}
      </div>
      <p class="quiz-explain" hidden><strong>Why:</strong> ${escapeHTML(q.explanation)}</p>`;
    list.appendChild(block);
  });

  list.querySelectorAll('.quiz-option').forEach((btn) => {
    btn.addEventListener('click', () => answerQuestion(btn));
  });
  updateQuizScore();
  applyBadge(
    view,
    outcome.inferenceSource,
    savedBadge ? 'Saved session' : outcome.route?.label,
    savedBadge ? undefined : outcome.latencyMs,
  );
}

function answerQuestion(btn) {
  if (!quizState) return;
  const qi = Number(btn.dataset.q);
  const oi = Number(btn.dataset.o);
  if (quizState.answered.has(qi)) return;
  quizState.answered.set(qi, oi);

  const q = quizState.questions[qi];
  const block = btn.closest('.quiz-q');
  block.querySelectorAll('.quiz-option').forEach((opt) => {
    const idx = Number(opt.dataset.o);
    opt.disabled = true;
    if (idx === q.answerIndex) opt.classList.add('correct');
    else if (idx === oi) opt.classList.add('wrong');
  });
  block.querySelector('.quiz-explain').hidden = false;
  updateQuizScore();

  if (quizState.answered.size === quizState.questions.length) {
    const score = currentScore();
    const total = quizState.questions.length;
    const final = $('quiz-final');
    final.textContent =
      score === total
        ? `Perfect score — ${score} / ${total}. You know this material cold. 🏆`
        : score >= Math.ceil(total / 2)
          ? `You scored ${score} / ${total}. Solid — review the explanations above and retake to lock it in.`
          : `You scored ${score} / ${total}. Worth another pass over the material — flip the flashcards and try again.`;
    final.hidden = false;
    $('quiz-restart').hidden = false;
  }
}

function currentScore() {
  if (!quizState) return 0;
  let score = 0;
  quizState.answered.forEach((chosen, qi) => {
    if (chosen === quizState.questions[qi].answerIndex) score++;
  });
  return score;
}

function updateQuizScore() {
  if (!quizState) return;
  const total = quizState.questions.length;
  const answered = quizState.answered.size;
  $('quiz-score-line').textContent = `Score: ${currentScore()} / ${total} · Answered ${answered} of ${total}`;
  $('quiz-progress-bar').style.width = `${total ? (answered / total) * 100 : 0}%`;
}

$('quiz-restart').addEventListener('click', () => {
  if (!quizState) return;
  renderQuiz(
    { result: quizState.questions, inferenceSource: lastQuizSource, route: null },
    false,
  );
});

// ---------------------------------------------------------------------------
// Library sidebar
// ---------------------------------------------------------------------------
const KIND_LABEL = { summary: 'Summary', flashcards: 'Flashcards', quiz: 'Quiz' };

function formatDate(createdAt) {
  try {
    const date =
      createdAt && typeof createdAt.toDate === 'function'
        ? createdAt.toDate()
        : createdAt?.seconds
          ? new Date(createdAt.seconds * 1000)
          : null;
    return date ? date.toLocaleString() : '';
  } catch {
    return '';
  }
}

function renderLibrary(sessions) {
  els.libraryList.innerHTML = '';
  els.libraryEmpty.hidden = sessions.length > 0;
  if (demoShell) {
    els.libraryEmpty.hidden = false;
    els.libraryEmpty.textContent =
      'The Library activates once a real Firebase config is added.';
    return;
  }
  sessions.forEach((session) => {
    const li = document.createElement('li');
    li.className = 'library-item';
    const routeText =
      session.inferenceSource === 'on_device'
        ? '⚡ On-device'
        : session.inferenceSource === 'in_cloud'
          ? '☁ Cloud'
          : '';
    li.innerHTML = `
      <button class="library-open" title="Reopen this session">
        <span class="library-title">${escapeHTML(session.title || 'Untitled session')}</span>
        <span class="library-meta">${KIND_LABEL[session.kind] || 'Session'} · ${escapeHTML(formatDate(session.createdAt))}${routeText ? ` · ${routeText}` : ''}</span>
      </button>
      <button class="library-delete" title="Delete session" aria-label="Delete session">🗑</button>`;
    li.querySelector('.library-open').addEventListener('click', () =>
      reopenSession(session),
    );
    li.querySelector('.library-delete').addEventListener('click', async () => {
      await deleteSession(session.id);
      toast('Session deleted.');
    });
    els.libraryList.appendChild(li);
  });
}

function reopenSession(session) {
  if (!session || !session.result) return;
  els.input.value = session.sourceText || '';
  if (session.mode) setMode(session.mode);
  refreshInputMeta();
  renderResult(session.kind, {
    result: session.result,
    inferenceSource: session.inferenceSource ?? null,
    route: { label: session.routeLabel || '' },
  });
  showOnly(ACTIONS[session.kind]?.view || 'summary-view');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

subscribeSessions(renderLibrary, () => {
  els.libraryStatus.textContent = 'Sync error — check Firestore rules';
});

refreshInputMeta();
