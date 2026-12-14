/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const DISABLED_KEY_PREFIX = 'notomee_tutorial_disabled_';
const SESSION_SIG_KEY_PREFIX = 'notomee_tutorial_session_sig_';
const NOTOMEE_DONE_KEY_PREFIX = 'notomee_tutorial_done_';
const NOTOMEDIA_DONE_KEY_PREFIX = 'notomedia_tutorial_done_';
export const SETTINGS_MODULES_SPOTLIGHT_KEY = 'notomee_settings_modules_spotlight_seen_v1';

export function hashSessionToken(token?: string | null): string {
  if (!token) return '';
  let hash = 2166136261;
  for (let i = 0; i < token.length; i += 1) {
    hash ^= token.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `tok_${(hash >>> 0).toString(16)}`;
}

export function isTutorialPermanentlyDisabled(
  userId?: string | null,
  metadataDisabled?: boolean
): boolean {
  if (metadataDisabled === true) return true;
  if (!userId) return false;
  try {
    if (metadataDisabled === false) {
      return localStorage.getItem(`${DISABLED_KEY_PREFIX}${userId}`) === '1';
    }
    return localStorage.getItem(`${DISABLED_KEY_PREFIX}${userId}`) === '1';
  } catch {
    return false;
  }
}

export function persistTutorialDisabledLocal(userId: string, disabled: boolean): void {
  try {
    if (disabled) {
      localStorage.setItem(`${DISABLED_KEY_PREFIX}${userId}`, '1');
    } else {
      localStorage.removeItem(`${DISABLED_KEY_PREFIX}${userId}`);
    }
  } catch {
    // ignore storage errors
  }
}

export function isTutorialPortalDone(
  userId: string,
  portal: 'notomee' | 'notomedia'
): boolean {
  try {
    const prefix = portal === 'notomee' ? NOTOMEE_DONE_KEY_PREFIX : NOTOMEDIA_DONE_KEY_PREFIX;
    return sessionStorage.getItem(`${prefix}${userId}`) === '1';
  } catch {
    return false;
  }
}

export function markTutorialPortalDone(
  userId: string,
  portal: 'notomee' | 'notomedia'
): void {
  try {
    const prefix = portal === 'notomee' ? NOTOMEE_DONE_KEY_PREFIX : NOTOMEDIA_DONE_KEY_PREFIX;
    sessionStorage.setItem(`${prefix}${userId}`, '1');
  } catch {
    // ignore storage errors
  }
}

export function isSettingsModulesSpotlightDone(userId?: string | null): boolean {
  try {
    if (userId) {
      const userVal = localStorage.getItem(`${SETTINGS_MODULES_SPOTLIGHT_KEY}_${userId}`);
      if (userVal === '1') return true;
    }
    return localStorage.getItem(SETTINGS_MODULES_SPOTLIGHT_KEY) === '1';
  } catch {
    return false;
  }
}

export function markSettingsModulesSpotlightDone(userId?: string | null): void {
  try {
    localStorage.setItem(SETTINGS_MODULES_SPOTLIGHT_KEY, '1');
    if (userId) {
      localStorage.setItem(`${SETTINGS_MODULES_SPOTLIGHT_KEY}_${userId}`, '1');
    }
  } catch {
    // ignore storage errors
  }
}

export function resetSettingsModulesSpotlight(userId?: string | null): void {
  try {
    localStorage.removeItem(SETTINGS_MODULES_SPOTLIGHT_KEY);
    if (userId) {
      localStorage.removeItem(`${SETTINGS_MODULES_SPOTLIGHT_KEY}_${userId}`);
    } else {
      for (let i = localStorage.length - 1; i >= 0; i -= 1) {
        const key = localStorage.key(i);
        if (key && key.startsWith(`${SETTINGS_MODULES_SPOTLIGHT_KEY}_`)) {
          localStorage.removeItem(key);
        }
      }
    }
  } catch {
    // ignore storage errors
  }
}

export function resetTutorialSessionProgress(userId: string): void {
  try {
    sessionStorage.removeItem(`${NOTOMEE_DONE_KEY_PREFIX}${userId}`);
    sessionStorage.removeItem(`${NOTOMEDIA_DONE_KEY_PREFIX}${userId}`);
    resetSettingsModulesSpotlight(userId);
  } catch {
    // ignore storage errors
  }
}

export function clearAllTutorialSessionState(userId?: string | null): void {
  if (!userId) return;
  try {
    sessionStorage.removeItem(`${SESSION_SIG_KEY_PREFIX}${userId}`);
    sessionStorage.removeItem(`${NOTOMEE_DONE_KEY_PREFIX}${userId}`);
    sessionStorage.removeItem(`${NOTOMEDIA_DONE_KEY_PREFIX}${userId}`);
    resetSettingsModulesSpotlight(userId);
  } catch {
    // ignore storage errors
  }
}

export function resetAllTutorialFlagsForUser(userId: string): void {
  if (!userId) return;
  try {
    sessionStorage.removeItem(`${SESSION_SIG_KEY_PREFIX}${userId}`);
    sessionStorage.removeItem(`${NOTOMEE_DONE_KEY_PREFIX}${userId}`);
    sessionStorage.removeItem(`${NOTOMEDIA_DONE_KEY_PREFIX}${userId}`);
    localStorage.removeItem(`${DISABLED_KEY_PREFIX}${userId}`);
    resetSettingsModulesSpotlight(userId);
  } catch {
    // ignore storage errors
  }
}

export function evaluateAndConsumeLoginTutorialTrigger(params: {
  userId: string;
  sessionToken?: string | null;
  authEvent?: string | null;
  disabled: boolean;
}): boolean {
  const { userId, sessionToken, authEvent, disabled } = params;
  const sigKey = `${SESSION_SIG_KEY_PREFIX}${userId}`;
  const currentSig = hashSessionToken(sessionToken) || `session_${userId}`;

  try {
    const storedSig = sessionStorage.getItem(sigKey);

    if (authEvent === 'TOKEN_REFRESHED') {
      if (storedSig) {
        sessionStorage.setItem(sigKey, currentSig);
      }
      return false;
    }

    if (disabled) {
      if (!storedSig) {
        sessionStorage.setItem(sigKey, currentSig);
      }
      return false;
    }

    if (authEvent === 'SIGNED_IN' && !isTutorialPortalDone(userId, 'notomee')) {
      sessionStorage.setItem(sigKey, currentSig);
      sessionStorage.removeItem(`${NOTOMEE_DONE_KEY_PREFIX}${userId}`);
      sessionStorage.removeItem(`${NOTOMEDIA_DONE_KEY_PREFIX}${userId}`);
      return true;
    }

    // Same login session across page refresh (F5) or redundant focus emission
    if (storedSig === currentSig) {
      return false;
    }

    // If a session signature already exists in this tab and this isn't a fresh SIGNED_IN with a new token
    if (storedSig && authEvent !== 'SIGNED_IN') {
      return false;
    }

    // New login session detected! Record signature and reset session progress for Notomee & Notomedia
    sessionStorage.setItem(sigKey, currentSig);
    sessionStorage.removeItem(`${NOTOMEE_DONE_KEY_PREFIX}${userId}`);
    sessionStorage.removeItem(`${NOTOMEDIA_DONE_KEY_PREFIX}${userId}`);
    return true;
  } catch {
    return false;
  }
}
