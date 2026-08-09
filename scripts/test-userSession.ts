// Regression test for user-data isolation purge engine (apps/web/lib/userSession.ts).
// Run: node --experimental-strip-types scripts/test_user_session.ts
// (Node >=22.6 with type stripping, no build step required)

const store = new Map<string, string>();
const stub: Record<string, unknown> = {};
globalThis.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => { store.set(k, String(v)); stub[k] = String(v); },
    removeItem: (k) => { store.delete(k); delete stub[k]; },
    clear: () => { store.clear(); for (const k of Object.keys(stub)) delete stub[k]; },
    key: (i) => Array.from(store.keys())[i] ?? null,
    get length() { return store.size; },
} as unknown as Storage;
// Real localStorage exposes its own keys via Object.keys; replicate that
stub.__keys = () => null;
Object.defineProperty(stub, '__keys', { get: () => [] });
globalThis.localStorage = new Proxy(localStorage, {
    ownKeys: () => Array.from(store.keys()).map(String),
    getOwnPropertyDescriptor: (target, key) =>
        store.has(key as string)
            ? { configurable: true, enumerable: true, writable: true, value: store.get(key as string) }
            : undefined,
    get: (target, key) =>
        typeof key === 'string' && typeof (target as any)[key] === 'function'
            ? (target as any)[key]
            : (store.get(key as string) ?? null),
    set: (target, key, value) => {
        if (typeof key === 'string' && key in target && typeof (target as any)[key] === 'function') {
            (target as any)[key] = value; return true;
        }
        store.set(key as string, String(value)); return true;
    },
    deleteProperty: (target, key) => {
        store.delete(key as string); return true;
    },
} as typeof localStorage);
localStorage.clear();

const mod = await import('../apps/web/lib/userSession.ts');

let failures = 0;
function check(name: string, cond: boolean) {
    if (cond) console.log(`PASS ${name}`);
    else { failures++; console.log(`FAIL ${name}`); }
}

const seed = (key: string, value: string) => store.set(key, value);

// Device-level prefs must survive user switches
seed('vidyguide_theme', 'dark');
seed('vidyguide_accent', 'emerald');
seed('vidyguide_language', 'hi');

// --- Scenario A: registered user A -> login as B purges A's scoped data ---
seed('user', JSON.stringify({ id: 1, username: 'a' }));
seed(mod.scopedKey('vidyguide-resume-data', 1), 'A resume PII');
seed(mod.scopedKey('vidyguide_memory', 1), 'A memory');
seed(mod.scopedKey('vidyguide_settings', 1), 'A settings');
seed(mod.scopedKey('vidyguide_subnotifs', 1), 'A notif prefs');
seed(mod.scopedKey('temp_ocr_text', 1), 'A ocr text');
seed('vidyguide_cache_1:conversations', 'A conversation cache');

mod.purgeUserSession(1, true);
check('A scoped resume purged', store.get('vidyguide-resume-data:1') === undefined);
check('A memory purged', store.get('vidyguide_memory:1') === undefined);
check('A settings purged', store.get('vidyguide_settings:1') === undefined);
check('A subnotifs purged', store.get('vidyguide_subnotifs:1') === undefined);
check('A ocr purged', store.get('temp_ocr_text:1') === undefined);
check('A cache purged', store.get('vidyguide_cache_1:conversations') === undefined);
check('user key kept when flagged', store.get('user') !== undefined);
check('theme pref survives switch', store.get('vidyguide_theme') === 'dark');
check('language pref survives switch', store.get('vidyguide_language') === 'hi');

// --- Scenario B: guest -> login (purge null scope + legacy keys) ---
seed('user', JSON.stringify({ id: null, username: 'Guest' }));
seed('vidyguide-resume-data', 'guest draft PII');
seed('vidyguide_memory', 'guest memory');
seed('vidyguide_cache_conversations', 'guest cache');
seed('vidyguide_settings', 'guest settings');
seed('vidyguide_subnotifs', 'guest prefs');
seed('temp_ocr_text', 'guest ocr');

mod.purgeUserSession(1); // purge previous registered A; guest keys must stay OR be wiped on next login
// simulate login from guest: purge null session
mod.purgeUserSession(null);
check('guest resume draft purged on login', store.get('vidyguide-resume-data') === undefined);
check('guest memory purged on login', store.get('vidyguide_memory') === undefined);
check('legacy cache purged on login', store.get('vidyguide_cache_conversations') === undefined);
check('guest settings purged on login', store.get('vidyguide_settings') === undefined);
check('guest ocr purged on login', store.get('temp_ocr_text') === undefined);
check('guest user key removed', store.get('user') === undefined);

// --- Scenario C: guest scope never collides with registered scope ---
seed('user', JSON.stringify({ id: null }));
seed('vidyguide-resume-data', 'guest-only');
const guestKey = mod.scopedKey('vidyguide-resume-data', null);
check('guest scopedKey is bare key (design)', guestKey === 'vidyguide-resume-data');
const userKey = mod.scopedKey('vidyguide-resume-data', 7);
check('registered scopedKey is namespaced', userKey === 'vidyguide-resume-data:7');
check('different users different scopes', mod.scopedKey('vidyguide_resume', 7) !== mod.scopedKey('vidyguide_resume', 8));

console.log(failures === 0 ? 'ALL PASS' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);