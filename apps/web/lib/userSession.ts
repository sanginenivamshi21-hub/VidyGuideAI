'use client';

/**
 * User-scoped client storage.
 *
 * Every piece of user-specific data (resume drafts, AI memory, offline
 * caches) MUST be namespaced by the authenticated user id so that a new user
 * on the same browser can never see the previous user's data.
 *
 * Layout:
 *   user                     -> active session snapshot (single active session)
 *   vidyguide-resume-data:<id>   -> resume draft for user <id>
 *   vidyguide_memory:<id>        -> AI memory for user <id>
 *   vidyguide_cache:<id>:<key>   -> offline cache for user <id>
 *   vidyguide_settings:<id>      -> per-user settings cache for user <id>
 *   vidyguide_subnotifs:<id>     -> per-user notification prefs for user <id>
 *   temp_ocr_text:<id>           -> OCR extraction handoff for user <id>
 *   (legacy unscoped keys are migrated on first read and purged)
 */

export const USER_STORAGE_KEY = 'user';

const SCOPED_PREFIXES = [
  'vidyguide-resume-data',
  'vidyguide_memory',
  'vidyguide_settings',
  'vidyguide_subnotifs',
  'temp_ocr_text',
] as const;

/** Legacy unscoped keys written by previous versions. */
const LEGACY_KEYS = [
  'vidyguide-resume-data',
  'vidyguide_memory',
  'vidyguide_cache_conversations',
  'vidyguide_settings',
  'vidyguide_subnotifs',
  'temp_ocr_text',
] as const;

export interface StoredUser {
  id: number | null;
  username?: string;
  fullName?: string;
  email?: string;
}

export function getUserFromStorage(): StoredUser | null {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && 'id' in parsed) return parsed as StoredUser;
    return null;
  } catch {
    return null;
  }
}

/** Current authenticated (or guest) user id, or null when signed out. */
export function getCurrentUserId(): number | null {
  const user = getUserFromStorage();
  return user ? (user.id ?? null) : null;
}

/**
 * Scope a storage key to a user. Guests (id null) share the unscoped key so
 * the signed-out experience keeps working; the guest draft is purged on login.
 */
export function scopedKey(base: string, userId: number | null): string {
  if (userId === null || userId === undefined) return base;
  return `${base}:${userId}`;
}

/**
 * Remove all user-specific client state for a session (previous user).
 * Theme/preferences keys are intentionally left untouched.
 */
export function purgeUserSession(userId: number | null | undefined, keepUserKey = false): void {
  try {
    const keysToRemove: string[] = [];
    const scoped = userId === null || userId === undefined ? null : userId;

    for (const prefix of SCOPED_PREFIXES) {
      const key = scopedKey(prefix, scoped);
      keysToRemove.push(key);
    }

    // Cache entries: vidyguide_cache_<id>:<rest>  (or legacy vidyguide_cache_<rest>)
    for (const k of Object.keys(localStorage)) {
      if (scoped === null) {
        if (k.startsWith('vidyguide_cache_') && !k.includes(':')) keysToRemove.push(k);
      } else if (k.startsWith(`vidyguide_cache_${scoped}:`)) {
        keysToRemove.push(k);
      }
    }

    // Legacy unscoped keys only belong to the previous session when the
    // previous session was a guest or signed-out user.
    if (scoped === null) {
      for (const legacy of LEGACY_KEYS) keysToRemove.push(legacy);
    }

    if (!keepUserKey) keysToRemove.push(USER_STORAGE_KEY);

    for (const key of keysToRemove) localStorage.removeItem(key);
  } catch {
    /* storage unavailable */
  }
}

/** Purge the session currently stored in the `user` key. */
export function purgeCurrentUserSession(keepUserKey = false): void {
  const user = getUserFromStorage();
  purgeUserSession(user ? user.id : null, keepUserKey);
}

/** Legacy unscoped resume draft, if present (migration source). */
export function hasLegacyData(base: string): boolean {
  try {
    return localStorage.getItem(base) !== null;
  } catch {
    return false;
  }
}
