# PRODUCTION WAR ROOM REPORT — VidyGuideAI

**Branch:** `fix/production-war-room` (created from `feature/ui-theme-accessibility-overhaul`, HEAD `c85bf58`)
**Date:** 2026-08-09
**Scope:** P0 data isolation, P0 resume-template PDF, P1 desktop homepage, P0/P1 intermittent 502s, P0/P1 AI provider fallback reliability.

---

## 1. Repository & Architecture Map

Monorepo (pnpm@10). **Note: `main` does NOT contain the reverse-proxy commits `2843274`/`7bbf073`; they exist only in the current branch lineage — do not deploy `main`.**

| Layer | Location | Notes |
|---|---|---|
| Web SPA | `apps/web` (Next.js 15.1.0 App Router) | Client-heavy; all API via `/api/*`; no middleware |
| Proxy | `apps/web/next.config.ts` rewrites `/api/:path*` → `API_PROXY_TARGET \|\| https://vidyguideai-api.onrender.com` | Same-origin cookie flow |
| API | `apps/api` (NestJS 11, Render `vidyguideai-api.onrender.com`) | Prisma + Postgres |
| PDF gen | `python/resume_pdf.py` (reportlab, repo `.venv`, invoked via spawn from `POST /resume/pdf`) | |
| AI | `apps/api/src/ai/` — ProviderFactory (Groq prio 1 → Gemini prio 2 → OpenRouter prio 3) + ProviderHealth circuit breaker | |

**Auth:** JWT in `accessToken` cookie (`jwt.strategy.ts`, cookie-first, Bearer fallback). All `req.user.userId` derivations verified in every data-touching controller.

---

## 2. P0 — Cross-User Data Isolation (client-side)

### Root cause
1. Unscoped localStorage keys reused the same storage for every user on the same browser:
   - `vidyguide-resume-data` (`components/resume/types.ts` `STORAGE_KEY`)
   - `vidyguide_memory` (`hooks/useMemory.ts` `MEMORY_KEY`)
   - `vidyguide_cache_<key>` (`lib/offlineCache.ts` — conversations, history, etc.)
2. `logout` only removed the `user` key; login/register/OTP-verify/guest flows wrote `user` without purging the previous user's scoped data. Result: a new user's client instantly rendered the previous user's resumes, chat history, and cached conversations.
3. `settings/page.tsx` had two `localStorage.clear()` calls (delete-account, logout-everywhere) that also wiped non-user prefs (`vidyguide_theme`, `vidyguide_accent`, `vidyguide_sidebar`).

### Fix (smallest, no schema changes)
- **NEW `apps/web/lib/userSession.ts`** — single source of truth:
  - `getUserFromStorage()` / `getCurrentUserId()` (parses `user`; supports `user.id` and legacy `user.userId`)
  - `purgeUserSession(userId)` / `purgeCurrentUserSession()` — removes only the scoped keys for that user (`vidyguide-resume-data`, `vidyguide_memory`, `vidyguide_cache_*`) plus the `user` key on logout
  - `scopedKey(userId, prefix)` — `vidyguide_resume:<userId>`, `vidyguide_memory:<userId>`, `vidyguide_cache_<userId>:<key>`
  - `hasLegacyData()` — detects pre-fix unscoped data for migration
- `types.ts` `saveResume`/`loadResume` scoped by user id; legacy draft migrated **only** when the stored draft's email matches the current user's email (prevents leaking the previous user's resume into the new user's view).
- `useMemory.ts`, `offlineCache.ts` scoped via `getCurrentUserId()`.
- `useAuth.tsx`: session init/refresh/login/guest/logout all call `applyUser()` which purges the *previous* user's session when the authenticated id differs (guest ↔ real user transitions handled). Definitive 4xx on `/auth/me` purges; 5xx/network keeps data (offline-safe).
- `settings/page.tsx`: logout-everywhere → `purgeCurrentUserSession()`; delete-account → `purgeCurrentUserSession()` + remove `user` key (line 183 `localStorage.clear()` removed).
- All other `localStorage.getItem('user')` reads replaced with `USER_STORAGE_KEY` (`profile`, `resume/builder`, `resume/review`, `interview-prep`, `career`, `auth` guest flow).

### Server-side audit (defense in depth)
Manually verified every Prisma query is scoped `where: { userId: req.user.userId }` or ownership-checked:
`conversations.service.ts` (findAll/findOne/create/update/remove/addMessage — all ownership-checked), `settings.service.ts`, `history.controller.ts` (delete checks `log.userId === userId`), `users.controller.ts` (profile/picture/account/export), `career`, `resume`, `mentor`, `ocr`, `translator` (stateless). **No unscoped server queries found.**

---

## 3. P0 — Resume Template Not Applied in PDF

### Root cause
Builder (`resume/builder/page.tsx` `handleDownloadPdf`) sent only `resume_text`/contact fields to `POST /resume/pdf`; the API forwarded only those to `python/resume_pdf.py`, which had **one hardcoded green layout** and ignored any template/color. Preview offered 5 templates + 6 color themes; PDF ignored them all.

### Fix
- Builder now sends `template` + `color_theme` (from `data.template`/`data.colorTheme`); falls back to `serializeResumeText(data)` when the AI-generated text is empty.
- API (`resume.controller.ts`): whitelist `professional|modern|minimal|google|microsoft` and `emerald|blue|purple|rose|amber|slate` (invalid → safe defaults), forwards to Python.
- `python/resume_pdf.py` rewritten: 6-color `THEMES`, section parser (ALL-CAPS headers + dash rule), 5 distinct renderers (`professional` two-column header, `modern` sidebar, `minimal` serif single-column, `google` banner, `microsoft` split layout), CLI reads JSON on stdin → PDF bytes on stdout.
- PDF subprocess hardened: settled-guard (`finish()` once), 60 s kill timer, `error` event handler, stderr capture; failed spawn/close → 500 JSON, never a hang.

### Verification
`scripts/test_resume_pdf.py` (regression script, kept) — all 5 templates × emerald/blue/slate produce valid `%PDF-` output via `.venv/bin/python`. Full `pnpm -r build` passes.

---

## 4. P1 — Desktop Homepage (was stretched mobile layout)

### Root cause
`apps/web/app/page.tsx` used mobile-only layout classes; on desktop the hero/feature sections stretched to full width.

### Fix
Rewritten: `GuestHome` — `max-w-6xl` container, `lg:grid-cols-2` hero with `ProductVisual` hidden below `lg`, quick-action grid, feature cards `md:grid-cols-3`; `AuthedHome` — greeting, streak/stats, progress, continue-chat, 6-tile quick actions. Styling via theme CSS vars (`--accent`, `--bg-card`, `--border-default`, `--text-primary/secondary/muted/tertiary`, `--bg-tertiary`). Verified with `tsc --noEmit`.

---

## 5. P0/P1 — Intermittent 502s & AI Fallback Reliability

### Root cause (confirmed in code)
1. **No timeouts anywhere in the AI call path.** Groq SDK default timeout is hours-scale; Gemini/OpenRouter `fetch` had no timeout. A hung upstream holds the Render request → proxy aborts → 502. This is the primary 502 source for `/mentor`, `/mentor/stream`, `/career`, `/resume/*` (all AI-backed).
2. **Error classification gaps:** 408/413/422/403/529 were unclassified → `UNKNOWN` → no cooldown → repeated hammering of a failing provider; 413 ("request too large" — the exact error observed in production logs) and `SyntaxError` JSON parse failures were neither classified nor handled.
3. **Circuit breaker never recovered:** `INVALID_KEY`/`MODEL_NOT_FOUND`/`CONFIG_ERROR` permanently `disable()`d a provider until process restart; and the per-provider retry loop (`MAX_RETRIES_PER_PROVIDER=2`) was dead code — the health check blocked in-request retries immediately after the first failure.
4. **Throttler was configured but never enforced** (`ThrottlerModule.forRoot` with no `ThrottlerGuard` anywhere; the `@Throttle` decorators on `/auth/*` were inert).
5. Streams had no idle protection (a mid-stream stall hung forever) and no heartbeat.

### Fixes (API)
- **`provider-factory.ts`**
  - `callWithTimeout`: every provider call races a timeout (`AI_PROVIDER_CALL_TIMEOUT_MS`, default 60 s) → `TIMEOUT`.
  - Classification: 408→TIMEOUT, 413→REQUEST_TOO_LARGE, 400/403/422→CONFIG_ERROR, 401→INVALID_KEY, 404→MODEL_NOT_FOUND, 429→RATE_LIMITED, 529/5xx→SERVER_ERROR; message-pattern matches for `aborted`/`too large`/`TPM`/`RATE_LIMIT`/`OVERLOADED`/`INTERNAL`; `SyntaxError`→MALFORMED_RESPONSE. Explicit `err.code` (set by timeouts/aborts) takes precedence over message sniffing.
  - Terminal (no in-request retry) set: RATE_LIMITED, CONFIG_ERROR, INVALID_KEY, MODEL_NOT_FOUND, HEALTH_CHECK, REQUEST_TOO_LARGE, MALFORMED_RESPONSE.
  - In-request retry restored: `tryProvider(..., skipHealthCheck = attempt > 1)` — one retry after 1 s for transient codes (TIMEOUT/SERVER_ERROR/NETWORK/UNKNOWN) before falling back to the next provider.
  - Structured `[AI]` logs with provider/model/latency/status (no keys).
- **`provider-health.ts`**
  - Cooldowns: RATE_LIMITED 15 m, SERVER_ERROR/TIMEOUT 2 m, NETWORK 1 m, REQUEST_TOO_LARGE 60 s, MALFORMED_RESPONSE 30 s, UNKNOWN 10 s.
  - Disabled providers now **auto-recover** after `AI_PROVIDER_DISABLED_RECOVERY_MS` (default 30 min, env-tunable); a success immediately clears cooldown/disabled state.
- **Provider adapters**
  - `gemini.provider.ts`: fetch `AbortController` 60 s timeout on all 3 methods + 30 s stream idle watchdog that aborts the upstream fetch; default model aligned to `gemini-2.5-flash` (matches `config-validator.ts`; `.env.example` updated).
  - `openrouter.provider.ts`: same timeout + idle watchdog.
  - `groq.provider.ts`: SDK `timeout: 60_000`; stream loop raced with 30 s idle guard (`response.controller.abort()`).
  - NEW `stream-guard.ts` shared idle-timeout helper.
- **`mentor.controller.ts`** SSE: `X-Accel-Buffering: no`, 15 s `: ping` heartbeat, `finally` cleanup.
- **`app.module.ts`**: global `ThrottlerGuard` (60 req/min, `/health*` skipped) — makes the intended rate limits real.
- **`app.controller.ts`**: `/health` now returns uptime + provider health summary; NEW `GET /health/providers` for ops.
- **`app.controller.spec.ts`** updated for the new `ProviderFactory` dependency.

### Fixes (Web)
- `lib/api.ts`: `fetchWithAuth(path, opts, timeoutMs?)` — 90 s default `AbortController` (stream calls pass none); `api()` retries GET once on 502/503/504; friendlier 502/504 error messages.

### Regression tests (NEW, all passing — 21 tests)
- `provider-factory.spec.ts`: primary success; single/multi fallback; all-fail → `AllProvidersFailedError`; 401 terminal (no retry, disabled); 413 terminal; 408 → TIMEOUT → 1 retry → fallback; cooldown skipping; disabled-provider auto-recovery; structured-JSON fallback; hung-call abort via call timeout.
- `provider-health.spec.ts`: cooldowns (429/413), disable+auto-recover (401/404), success clears state, stats.
- `app.controller.spec.ts`: root + health.

---

## 6. Build & Verification Status

| Check | Result |
|---|---|
| `apps/web` `tsc --noEmit` | PASS (clean) |
| `apps/api` `tsc --noEmit` | PASS (clean) |
| `pnpm test` (apps/api, 21 tests) | PASS (3 suites) |
| `bash install-build.sh && pnpm -r build` | PASS (web 21 routes, api `dist/main.js`) |
| PDF matrix (5 templates × 3 colors) | PASS (`scripts/test_resume_pdf.py`) |
| Server-side user scoping audit | PASS (no unscoped queries) |

**Not tested here (requires live env):** real Groq/Gemini/OpenRouter calls from prod (keys/models), Render proxy behavior end-to-end, visual desktop pass on a browser.

---

## 7. Env Vars (all optional, sane defaults)

| Var | Default | Purpose |
|---|---|---|
| `AI_PROVIDER_CALL_TIMEOUT_MS` | `60000` | Per-provider call timeout |
| `AI_PROVIDER_DISABLED_RECOVERY_MS` | `1800000` (30 m) | Disabled-provider auto-recovery window |
| `GROQ_MODEL` / `GEMINI_MODEL` / `OPENROUTER_MODEL` | `llama-3.3-70b-versatile` / `gemini-2.5-flash` / `openai/gpt-4o-mini` | Model selection |
| `API_PROXY_TARGET` | `https://vidyguideai-api.onrender.com` | Web→API rewrite target |

---

## 8. Remaining Risks / Recommendations (honest assessment)

1. **Model availability unverifiable from here.** `gemini-2.5-flash` and `llama-3.3-70b-versatile` are current defaults; if a provider 404s, the breaker now auto-recovers in 30 min instead of permanently disabling — verify live after deploy via `GET /health/providers`.
2. **Render instance resources.** 502s on non-AI routes (if any remain) would need Render-side inspection (memory/CPU, `compress` is NOT enabled — good). No compression middleware exists; do not add `compression` without excluding SSE.
3. **SSE fallback granularity.** Mid-stream provider failures send an error frame to the client (no mid-stream provider swap) — acceptable, documented.
4. **`scripts/test_resume_pdf.py`** kept as a regression script (repo-root safe paths; writes only to `/tmp`).
5. **Deploy ordering:** deploy this branch, not `main` (missing proxy commits). Run `npx prisma migrate deploy` (no schema changes were made; migrations not required, but harmless).
6. **Follow-up:** add an e2e browser check for the desktop homepage; consider a circuit-breaker dashboard using `/health/providers`.

**Readiness: PRODUCTION-DEPLOYABLE** for the scoped issues — every listed root cause has a fix verified by build + unit tests; the two live-only verifications are flagged above.
