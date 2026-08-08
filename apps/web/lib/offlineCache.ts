'use client';

import { getCurrentUserId } from '@/lib/userSession';

const CACHE_PREFIX = 'vidyguide_cache_';
const DEFAULT_TTL_MS = 30 * 60 * 1000;

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number;
}

function cacheKeyFor(entry: string): string {
  const userId = getCurrentUserId();
  return userId === null ? `${CACHE_PREFIX}${entry}` : `${CACHE_PREFIX}${userId}:${entry}`;
}

function isExpired(entry: CacheEntry<unknown>): boolean {
  return Date.now() - entry.timestamp > entry.ttl;
}

export function setCache<T>(key: string, data: T, ttl = DEFAULT_TTL_MS): void {
  try {
    const entry: CacheEntry<T> = { data, timestamp: Date.now(), ttl };
    localStorage.setItem(cacheKeyFor(key), JSON.stringify(entry));
  } catch {}
}

export function getCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(cacheKeyFor(key));
    if (!raw) return null;
    const entry: CacheEntry<T> = JSON.parse(raw);
    if (isExpired(entry)) {
      localStorage.removeItem(cacheKeyFor(key));
      return null;
    }
    return entry.data;
  } catch {
    return null;
  }
}

export function clearCache(key?: string): void {
  try {
    if (key) {
      localStorage.removeItem(cacheKeyFor(key));
    } else {
      const userId = getCurrentUserId();
      const scopedPrefix = userId === null ? CACHE_PREFIX : `${CACHE_PREFIX}${userId}:`;
      const keys = Object.keys(localStorage).filter((k) => k.startsWith(scopedPrefix));
      keys.forEach((k) => localStorage.removeItem(k));
    }
  } catch {}
}

export function getCacheAge(key: string): number | null {
  try {
    const raw = localStorage.getItem(cacheKeyFor(key));
    if (!raw) return null;
    const entry: CacheEntry<unknown> = JSON.parse(raw);
    return Date.now() - entry.timestamp;
  } catch {
    return null;
  }
}

export async function fetchWithCache<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttl = DEFAULT_TTL_MS,
): Promise<T> {
  const cached = getCache<T>(key);
  if (cached) return cached;
  const fresh = await fetcher();
  setCache(key, fresh, ttl);
  return fresh;
}
