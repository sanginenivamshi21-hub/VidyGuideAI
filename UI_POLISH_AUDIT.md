# UI Polish Audit — VidyGuideAI

Tracking doc for the final UI polish pass (background integration, interaction states, surface hierarchy, light/dark contrast).

## Status legend
- [x] Done
- [~] Partial / caveat
- [ ] Not done

## Design tokens (globals.css)
- [x] `--bg-panel` (translucent), `--bg-hover`, `--border-strong`, `--bg-input` alpha (translucent), accent ring tokens
- [x] `--bg-card` / `--bg-input` redone as translucent glass; `.light` text-muted remap
- [x] Global cursor rule (buttons/selects get pointer)
- [x] `.icon-btn` / `.row-hover` / `.nav-item` / `.tab-btn` / `.card-hover` interaction classes
- [x] `.btn-primary` (accent-dark hover + shadow + active scale), `.btn-secondary` / `.btn-ghost` / `.btn-danger` / `.btn-soft`
- [x] `.input-field` / `.select-field` hover + focus ring; `.input-field-icon` / `.input-field-icon-sm` / `.input-field-sm` variants
- [x] `.builder-form` scoped input/placeholder overrides
- [x] `.surface-elevated` / `.surface-modal` backdrop-filter
- [x] Light mode: slate palette remap + targeted overrides (`.text-slate-*`, `.bg-slate-950/900`, `.bg-slate-900.text-white`)

## Shell / navigation
- [x] Sidebar: translucent panel + blur, collapse/logo icon buttons, nav items with hover
- [x] MobileShell: headers + drawer translucent, icon/nav buttons, accent swatch hover
- [x] Home (`app/page.tsx`): legacy chat-preview styling OK (self-contained dark, uses tokens)

## Mentor chat (mentor/*)
- [x] ChatComposer / ChatMessage / ChatHeader / ConversationDrawer / VoiceRecorder / ToolPalette: translucent surfaces, icon buttons, focus-within hover, token colors
- [x] Tool cards (Career/Interview/Ocr/ResumeReview tools): token classes, hover states, a11y
- [x] Streaming `setThinking(false)` moved into first content chunk (stale-closure fix)

## Career tool
- [x] Roadmap container, milestone cards, toggle, chevrons, progress bar, status pills → tokens
- [x] Step 1/2 selects → `.select-field`; all inputs → `.input-field`
- [x] Advanced params inputs → `.input-field-sm`; advanced toggle → accent + aria-expanded
- [x] Profiling Score pill + progress bar → accent tokens
- [x] Hint box / error box / Language select / Generate button → tokens
- [x] Roadmap milestone cards: removed card-hover (not clickable)

## Resume
- [x] Builder: removed opaque page wrapper; top/stepper bars, form card translucent; Back/Next → btn classes; Design sheet + swatches; QC modal tokens; generated-resume tokens
- [~] Builder input `slate-950` legacy classes left in place — covered by `.builder-form` scoped overrides
- [x] Review: h1/text-white headers → tokens; upload zone hover; textarea/select → input/select-field; Copy/PDF/Clear → btn classes; error → `.alert-error`

## Other pages
- [x] Dashboard: hero gradient `--bg-secondary` → `--bg-panel` (was opaque); cards already tokenized
- [x] OCR: upload zone hover border; rest already tokenized
- [x] Translator, Interview prep: clean (no legacy hardcodes)
- [x] Settings: theme cards `--bg-input` → `--bg-card`, tabs → `.tab-btn`, swatch hover, group header row-hover
- [x] History: rows → `.row-hover`; detail panel tokens
- [x] Auth: card → `var(--bg-panel)` glass; labels/inputs/buttons/links/error → tokens (light-mode readable)
- [x] Profile: stat tints intentional, no legacy surfaces
- [x] Roadmap page: milestone cards card-hover removed; surfaces already translucent
- [x] loading.tsx / error.tsx: text → tokens

## Verification
- [ ] `pnpm exec tsc --noEmit` passes
- [ ] `pnpm exec next build` passes
- [ ] All routes return 200 (curl sweep)
- [ ] Safari inspection dark + light (localhost:3000)
