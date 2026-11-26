/**
 * "My Library" — study sessions persisted in Firestore.
 *
 * Data layout:
 *   users/{uid}/sessions/{sessionId}
 *     {
 *       title:        string  — first line of the material, trimmed
 *       sourceText:   string  — the study material
 *       mode:         'auto' | 'device' | 'cloud'
 *       kind:         'summary' | 'flashcards' | 'quiz'
 *       result:       object  — the generated summary / cards / questions
 *       routeLabel:   string  — requested route (router decision)
 *       inferenceSource: 'on_device' | 'in_cloud' | null — SDK-reported route
 *       createdAt:    server timestamp
 *     }
 *
 * Firestore security rules should restrict each user to their own subtree:
 *
 *   match /users/{uid}/sessions/{sessionId} {
 *     allow read, write: if request.auth != null && request.auth.uid == uid;
 *   }
 *
 * In demo shell (placeholder config) every function here is a safe no-op.
 */
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
} from 'firebase/firestore';
import { db, demoShell, waitForUser } from './firebase.js';

function sessionsCollection(uid) {
  return collection(db, 'users', uid, 'sessions');
}

function makeTitle(sourceText) {
  const firstLine = (sourceText || '').trim().split('\n')[0] || 'Untitled session';
  return firstLine.length > 60 ? `${firstLine.slice(0, 57)}…` : firstLine;
}

/**
 * Save a generated session. Returns the new document id, or null when the
 * session could not be saved (demo shell / signed-out) — saving must never
 * block the user from seeing their generated result.
 */
export async function saveSession({ sourceText, mode, kind, result, routeLabel, inferenceSource }) {
  if (demoShell) return null;
  const user = await waitForUser();
  if (!user) return null;
  try {
    const ref = await addDoc(sessionsCollection(user.uid), {
      title: makeTitle(sourceText),
      sourceText,
      mode,
      kind,
      result,
      routeLabel: routeLabel || '',
      inferenceSource: inferenceSource ?? null,
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    console.error('[StudyLoop] Failed to save session:', err);
    return null;
  }
}

/**
 * Subscribe to the current user's sessions, newest first.
 * Calls `fn` with an array of { id, ...data } whenever the list changes.
 * Returns an unsubscribe function.
 */
export function subscribeSessions(fn, onError) {
  if (demoShell) {
    fn([]);
    return () => {};
  }
  let unsubscribeSnapshot = () => {};
  let cancelled = false;

  waitForUser().then((user) => {
    if (cancelled || !user) return;
    const q = query(sessionsCollection(user.uid), orderBy('createdAt', 'desc'), limit(30));
    unsubscribeSnapshot = onSnapshot(
      q,
      (snap) => fn(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => {
        console.error('[StudyLoop] Library subscription failed:', err);
        if (onError) onError(err);
      },
    );
  });

  return () => {
    cancelled = true;
    unsubscribeSnapshot();
  };
}

/** Delete one saved session by id. */
export async function deleteSession(id) {
  if (demoShell) return;
  const user = await waitForUser();
  if (!user) return;
  await deleteDoc(doc(db, 'users', user.uid, 'sessions', id));
}
