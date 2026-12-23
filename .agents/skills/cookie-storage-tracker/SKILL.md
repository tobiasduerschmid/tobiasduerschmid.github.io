---
name: cookie-storage-tracker
description: >-
  Project rule for keeping the user-facing storage inventory at /cookies/ and the user preferences page at /settings/ in sync with the code. USE THIS SKILL EVERY SINGLE TIME you write, edit, review, OR delete code that reads from, writes to, registers, opens, or removes anything that persists in the user's browser — `document.cookie`, any `localStorage.*` (`setItem` / `getItem` / `removeItem` / `clear` / bracket access / `localStorage[k]`), any `sessionStorage.*`, `indexedDB.*` / `IDBDatabase` / `idb` / `idb-keyval` / `Dexie`, the Cache API (`caches.open`, `caches.put`, `caches.match`, `caches.delete`), `navigator.storage.persist()`, `navigator.serviceWorker.register()`, `BroadcastChannel`, `showDirectoryPicker` / `showSaveFilePicker` / File System Access API, `webkitRequestFileSystem`, legacy `openDatabase` (WebSQL), or any helper like `setCookie()` / `getCookie()` / `deleteCookie()` / `Cookies.set` / `Cookies.get` / `_storageKey()` / `STORAGE_KEY` / `*_KEY` / `*Storage*Key`. Trigger when you introduce a new storage key, rename one, change what is stored under an existing key, delete a feature that owned a key (the row must be removed too), change cookie expiry / scope / `SameSite` / `Secure` / `HttpOnly` / domain attributes, add or change a dynamic-key prefix template (e.g. `tutorial-progress-{id}`, `myfeature-{path}`), add or change any user-facing setting or preference, add or remove a Service Worker, add or remove a BroadcastChannel name, swap one storage backend for another (e.g. cookie → localStorage), introduce a third-party library that itself stores anything (`localforage`, `js-cookie`, `idb-keyval`, `Dexie`, `pouchdb`, an analytics SDK, an A/B testing SDK), or write any code that ends up calling one of these APIs even transitively. Also trigger on requests like "save this preference", "remember this across reloads", "persist user state", "store the user's choice", "cache this in the browser", "add an autosave for X", "track per-question stats", "remember which tab is open", "save my place", "checkpoint", "remember between sessions", or any feature that implicitly needs persistence. The site has a unified user-facing inventory at `/cookies/` (source: `cookies.html`) with trash-icon delete actions per entry — every storage key the site touches MUST appear there, or the privacy notice becomes a lie. The site also has a user-facing preferences page at `/settings/` (source: `settings.html`) — every setting users can change MUST appear there. NEVER inline a separate cookie notice on a single page; the unified notice in `_includes/cookie-notice.html` is the single source of truth.
---

# Cookie & Storage Tracker

## Why this skill exists

This site exposes a complete, user-managed inventory of every cookie and `localStorage` key it writes, at **`/cookies/`** (source: [`cookies.html`](../../../cookies.html)). It also exposes a user-facing preferences page at **`/settings/`** (source: [`settings.html`](../../../settings.html)) that gathers every setting users can intentionally change.

The privacy/cookie notice that appears at the bottom of every page links to the storage inventory and tells users:

> "Saved preferences and progress stay in your browser. This site has no
> analytics or advertising trackers. StackBlitz processes workspace files and
> commands for WebContainer-backed Node.js tutorials; do not enter secrets or
> confidential code there."

That promise only holds if **every** persisted entry is documented and deletable. If you introduce, rename, or remove a key in code without updating `cookies.html`, the user is silently misled and cannot delete the new entry. If you introduce, rename, or remove a user-facing setting without updating `settings.html`, users lose the central place where preferences are discoverable and controllable. **This is non-negotiable for this project.** Treat `cookies.html` as a privacy contract and `settings.html` as the preferences contract under version control, not as afterthought documentation.

## Storage APIs you must watch for

These are the APIs and patterns that the skill scans for in your changes. Anything in this list triggers the workflow below.

| Surface | Patterns / signals |
|---|---|
| **Cookies** | `document.cookie = ...`, `document.cookie.match`, `document.cookie.split(';')`, `setCookie(`, `getCookie(`, `deleteCookie(`, `Cookies.set(`, `Cookies.get(`, `Cookies.remove(` (any `js-cookie` import) |
| **`localStorage`** | `localStorage.setItem`, `localStorage.getItem`, `localStorage.removeItem`, `localStorage.clear`, `localStorage[k]`, `localStorage.key(i)`, helpers like `_storageKey()`, `STORAGE_KEY`, `STATS_KEY`, `*_KEY` constants |
| **`sessionStorage`** | same family, `sessionStorage.*` |
| **IndexedDB** | `indexedDB.open`, `IDBDatabase`, `IDBObjectStore`, `idb` / `idb-keyval` / `Dexie` / `pouchdb` imports |
| **Cache API** | `caches.open`, `caches.match`, `caches.put`, `caches.delete`, `caches.keys` |
| **Service Worker** | `navigator.serviceWorker.register`, any new file under `*-serviceworker.js` or `sw.js` |
| **`BroadcastChannel`** | `new BroadcastChannel(...)` — even ephemeral, the *name* must be documented |
| **File System Access** | `showDirectoryPicker`, `showSaveFilePicker`, `FileSystemDirectoryHandle`, `webkitRequestFileSystem` |
| **Persistent storage / quota** | `navigator.storage.persist`, `navigator.storage.estimate`, `navigator.storage.getDirectory` (OPFS) |
| **Legacy** | `openDatabase` (WebSQL — never reintroduce; remove on sight) |
| **Indirect / third-party** | new dependency in `package.json` named `js-cookie`, `idb`, `idb-keyval`, `localforage`, `Dexie`, `pouchdb`, an analytics or A/B SDK, anything advertising "persists across sessions" |

A *transitive* call counts. If you add a feature whose helper sits two function calls away from `localStorage.setItem`, that key is your responsibility too.

## What change requires what update

You MUST update `cookies.html` whenever any of the following happens. Use the table to pick the precise edit.

| Change in code | Required update in `cookies.html` |
|---|---|
| New `document.cookie = "FOO=...` or `setCookie('FOO', ...)` | Add a `<tr data-storage="cookie" data-key="FOO">` row in the right category. |
| New `localStorage.setItem('BAR', ...)` (or any equivalent helper) | Add a `<tr data-storage="localStorage" data-key="BAR">` row. |
| New `sessionStorage.setItem(...)` that *persists across visits or affects user state* | Add an entry to the bullet list under "Where else does this site store data?" and rewrite the existing `sessionStorage` bullet so it no longer says "not used persistently". |
| New `indexedDB.open(...)` or any IDB-backed library | Same: add a section, rewrite the IndexedDB bullet to describe what is stored, and add a delete action equivalent to the trash-icon UX. |
| New `caches.open(...)` (Cache API) | Same — rewrite the Cache API bullet, list the cache name(s), and add a way to clear them. |
| New Service Worker registration | Update the Service Worker bullet: name the SW file, what it does, and whether it caches *anything*. |
| New `BroadcastChannel` | Update the BroadcastChannel bullet with the new channel name. |
| New File System Access call | Add a section (the page currently asserts these aren't used). |
| Renamed key | Rename the row's `data-key` and the displayed `<td class="storage-key">`. |
| Removed key (feature deleted) | **Delete the row.** Stale entries in the inventory are also a privacy violation. Add the removed key or prefix to `retired` in [`js/profile-sync-catalog.js`](../../../js/profile-sync-catalog.js) so the Chrome profile sync extension deletes the old copy instead of restoring it. New keys do not need a catalog entry: the extension copies every cookie and `localStorage` item it finds. |
| New dynamic key pattern (e.g. `myfeature-{id}-...`) | Add it to the appropriate prefix array in the page's `<script>` (`DYNAMIC_PREFIXES` for tutorials, or a feature-specific array/table) and to the prefix legend AND to the relevant "Delete all" button's `data-clear-prefixes` so bulk-delete still wipes everything. |
| Changed cookie expiry / `path` / `SameSite` / `Secure` / `HttpOnly` / domain | Update the row's purpose blurb if the change is user-visible (session vs persistent, scope expansion, etc.). |
| Swapped backends (e.g. cookie → localStorage) | Move the row to the right table AND update its `data-storage` attribute. |

If the changed key is a user-facing setting, update `settings.html` too. That includes checkboxes, selects, sliders, color pickers, feature flags, URL-parameter preferences that persist, per-page layout preferences, and anything described to the user as "remembered", "saved", "enabled", "disabled", or "preferred".

## How to update `cookies.html`

1. **Find the right category.** The page is grouped by feature, not by storage type alone. Pick the table that the new key belongs to (UI & reading preferences, SE Book bookmarks, SE Gym, Accessibility & audio, SE Gym performance statistics, Tutorial progress & debugger state, Standalone tutorials). If none fits, add a new `<h3>` + `<table>` + bulk-delete button — copy the structure of an existing block.
2. **Add the row.** Use the exact format:
   ```html
   <tr data-storage="cookie|localStorage" data-key="THE_EXACT_KEY">
     <td class="storage-key">THE_EXACT_KEY</td>
     <td>One sentence on what it stores and when, plain English.</td>
     <td class="status-cell"></td>
     <td class="action-cell"></td>
   </tr>
   ```
   The trash button and "set / not set" badge are populated automatically by the page's JS — do not add them by hand.
3. **Dynamic keys (per-tutorial, per-path, etc.).** Do NOT add a row per id. Instead:
   - Add a new entry to the relevant prefix array in the page's `<script>` block (`DYNAMIC_PREFIXES` for tutorial data). Keep separate features in their own category, as `NARRATION_NOTES_PREFIXES`, `TOOL_PREFIXES`, and `UML_PREFIXES` do, using the common `renderPrefixedTable` helper:
     ```js
     { prefix: 'myfeature-',  label: 'Short description shown in the dynamic table' },
     ```
   - Add the new prefix and a brief description to the `<p class="cookies-prefix-note">` legend just below the dynamic table. Presentation belongs in the existing CSS module.
   - Add the prefix to the `data-clear-prefixes` attribute of the relevant "Delete all" button so bulk-delete still wipes everything.
4. **Be honest about scope.** If the value is conditional (e.g. only written when a toggle is on), say so in the purpose cell — users should know why a value might or might not be set.
5. **Re-check the "Where else does this site store data?" bullets** at the bottom for `sessionStorage`, `IndexedDB`, Cache API, Service Worker, BroadcastChannel, File System Access, third-party CDNs, and cross-origin cookies. The bullets currently read "not used" / "ephemeral only" for several of them — if your change makes any of those statements wrong, rewrite the bullet *and* (where it makes sense) add a delete action.
6. **Internal-only counts.** A key that no UI surface lets the user toggle still appears in the inventory if it persists across sessions. Privacy is about what's *stored*, not what's *exposed*.

## How to update `settings.html`

1. **Decide whether the key is a setting.** A setting is any value the user can intentionally change to affect site behavior or presentation. Examples: dark mode, reduced motion override, read-aloud voice, tutorial autosave, SE Gym performance tracking, editor split size, debugger collapsed panels, and accent colors. Progress records, bookmark contents, saved code, and stats are stored data; they belong in `cookies.html`, and only need `settings.html` when there is a user-facing control that governs them.
2. **Add or update the setting entry.** Use native controls wherever possible: checkbox for on/off, select for finite choices, range for numeric values, color input for color, and a button only for explicit actions such as reset. Every control needs a visible `<label>` and must update the same key documented in `cookies.html`.
3. **Name the storage key next to the setting.** Each entry on `/settings/` must expose the relevant cookie or `localStorage` key/prefix in visible text, so users can connect the preference to `/cookies/`.
4. **Represent per-page settings honestly.** Dynamic tutorial preferences such as editor split sizes or debugger panel collapse state may be changed inside the tutorial instead of centrally. They still need a row in `settings.html` that names the prefix and tells users where to change or delete them.
5. **Keep dark/light and WCAG requirements.** `settings.html` is browser-visible UI. Read the WCAG and light/dark skills before changing it, and prefer existing page patterns over decorative cards.

## When the unified notice itself needs updating

The text of the bottom-of-page notice lives in **one place**: [`_includes/cookie-notice.html`](../../../_includes/cookie-notice.html). The four layouts that show it (`default`, `blog`, `sebook`, `tutorial`) all `{% include %}` it. Edit the include — **never hand-edit the layouts** to change the notice text, **never duplicate the notice on individual pages** (the SE Gym page formerly had two; the inline copy was removed and replaced with `{% comment %}...{% endcomment %}` to make the rationale visible to future authors). The include uses `{% unless page.url contains '/cookies' %}` to suppress itself on the inventory page.

If you add a new layout, include `{% include cookie-notice.html %}` near the footer or you'll have a layout that lies by omission.

## Quick checklist before you finish a change

- [ ] Did I touch any storage API or helper from the table above? → ran the workflow.
- [ ] Did I add/rename/remove a key? → updated `cookies.html` (row added / renamed / **deleted**). A removed key or prefix is also added to `retired` in `js/profile-sync-catalog.js`. A new key is copied by the Chrome profile sync extension without a catalog entry.
- [ ] Did I add/rename/remove a user-facing setting? → updated `settings.html` with a visible label, control or explanatory row, and storage key/prefix.
- [ ] Did I touch a *dynamic* key pattern? → updated its prefix array and table rendering, the legend text, AND the `data-clear-prefixes` on the bulk-delete button.
- [ ] Did I introduce `sessionStorage` (persistent), `IndexedDB`, Cache API, Service Worker that caches, File System Access, or `BroadcastChannel` with a new name? → rewrote the corresponding bullet in "Where else does this site store data?"
- [ ] Did I add a third-party library that itself stores anything? → documented every key it touches.
- [ ] Did I change a cookie's expiry / scope / `SameSite` / `Secure`? → updated the purpose blurb if the change is user-visible.
- [ ] Did I want to add a per-feature notice? → don't. Edit `_includes/cookie-notice.html` instead, and let it apply everywhere.
- [ ] Does the new row's purpose explain it in plain English a non-developer can verify against their own data?

If you skipped any of these, go back and do them — the cookies page is a privacy contract, not an afterthought.

## Reference: known storage as of last skill update

This is a snapshot to help you spot duplicates and pick the right category — **`cookies.html` is the source of truth**, not this list.

**Cookies:**
- `dark-mode`, `show-highlights`, `highlights` (alias on blog index), `blog-show-citations`, `read-aloud`, `uml-accent-color`, `more-confetti`
- `sebook-narration-preferences` — all narration preferences: `captions` (true), `speed` (1), `finalCheckOnly` (false), `captionSize` (1), `landscape` (true), `predictions` (true), `motion` (null: follow system; explicit choices are booleans), `volume` (1), and `muted` (false). Shared by every narration player and `/settings/`; unsupported controls do not overwrite saved choices. Scene navigation stays lesson-specific. `finalCheckOnly` skips intermediate automatic/step-mode checks, retaining the last authored check and explicit review access. Written on a choice, with a one-year max-age, `Path=/`, `SameSite=Lax`, and `Secure` on HTTPS. `/cookies/` provides individual, UI-category, and global deletion. Players refresh on cookie-change events where supported and on returning to the tab.
- `sebook-code-language` — shared code language across SEBook selectors and narrated player/reading/print views. Python by default; unsupported choices use a fallback without overwriting the preference. Same one-year cookie attributes as narration preferences. The old localStorage choice migrates on load before the profile-sync retirement catalog runs; the legacy copy is removed after successful migration and remains deletable in the inventory if migration cannot complete.
- `se-bookmarks`, `se-bookmarks-active`
- `se-gym-workout-fullscreen` — optional fullscreen for workout launches; off by default
- `se-gym`, `se-gym-active`, `se-gym-timed-practice`, `se-gym-timer-mode`, `se-gym-timer-total-minutes`, `se-gym-timer-seconds-per-question`, `analyze-performance`, `se-gym-show-difficulty`, `se-gym-show-workout-hero`, `se-gym-active-difficulties`

**localStorage — static (14):**
- `architecture-studio-spending` — project titles, local spending estimates, message and unpriced request counts, project and global budgets and the optional stop setting. Managed in Assistant options and cleared on /cookies/.
- `prefersReducedMotion`
- `abbr-underlines`
- `cap_volume`, `cap_speed`
- `tts-voice-name`
- `se-gym-stats`
- `se-gym-skipped-questions` — question IDs grouped by deck, saved by Always skip and excluded from future practice; restored individually on the statistics page or all at once in My Settings or the storage inventory
- `se-gym-workout-progress` — active workout checkpoint including card order, optional selected deck IDs that preserve skip scope on resume, position, score, missed cards, and difficulty tally
- `tutorial-autosave`
- `tutorial-instructions-hidden` — `1` while the learner keeps tutorial instructions hidden to a rail (all tutorials); removed on Show
- `sebook-code-language` — legacy value read only for migration to the cookie of the same name; no new localStorage writes. Retired for the profile sync extension with `{area: 'local', key: 'sebook-code-language'}`.
- `regex-tutorial-progress`, `regex-tutorial-advanced-progress`

**localStorage — dynamic prefixes** (one entry per tutorial, lesson, or page path):
- `tutorial-progress-<id>` — saved code, current step, completion records, diagram challenge answers and active times (`diagramChallenges`), and optional progress version / ordered lesson keys for matching progress after tutorial updates; `tutorial-progress-architecture-studio-run-<fingerprint>` is the Python code of a design from Architecture Studio (its own label in the dynamic table), and the static `architecture-studio-run-designs` row (Architecture Studio table) lists those designs' names, last-opened times and component-type fingerprints for carrying code over to a changed design
- `tutorial-editor-split-<id>` — split-pane preference
- `tutorial-cooldown-<id>` — per-step "Test My Work" cooldown end times
- `tutorial-time-practice-<id>` — timed-practice deadlines and lockout windows
- `tutorial-popout-state-<path>-<session>` — tab-scoped detached editor crash-recovery snapshot
- `tutorial-debug-bps-<id>` — debugger breakpoints
- `tutorial-debug-excbps-<id>` — debugger exception breakpoints
- `tutorial-debug-watchpoint-remove-choice-<id>` — watchpoint removal preference
- `tutorial-debug-section-<id>-<name>` — debugger panel collapse
- `tutorial-debug-subsection-<id>-<name>` — debugger sub-panel collapse
- `architecture-studio-exercise-<id>` — one entry for each Architecture Studio exercise (`_data/studio_exercises/<id>.yml`): the student's project as the Studio's project text, the exercise file's version, and their progress (open step, predictions, written answers with self-checks, knowledge checks passed, and the verdicts of the last test run). Written by the editor's exercise session (`exerciseSession` in `js/architecture-studio/exercise-host.mjs`) on each change; nothing is written in instructor mode. `/cookies/#architecture-studio` lists one static row for each exercise file, generated by Liquid, so a new exercise file needs no edit there.
- `sebook-narration-notes-<topic>` — student-written cue notes and question reasoning, including safe rich-text formatting, saved on each input by `js/narration-notes.js`. Format: `{version: 2, entries: {"cue:scene/id": {html: "My <strong>note</strong>"}}}`; cue keys use stable scene/cue IDs, question keys use the scene and zero-based question position (`question:scene/0`). Version 1 plain strings load literally and upgrade on the first edit; the key prefix stays unchanged. Empty fields are removed; an empty lesson record is deleted. There is no autosave toggle. `/cookies/#narration-notes` discovers these keys in a separate category with per-entry and bulk deletion. The optional profile sync extension copies them under its existing localStorage rules. The notes page's code-language selection is temporary and does not write a preference.

**Adjacent surfaces:**
- `sessionStorage` — one-time migration of `prefersReducedMotion`; a tab-scoped `tutorial-popout-session-<path>` nonce that reconnects detached tutorial windows after reload without cross-tab channel sharing; plus the generated Python workspace's short-lived `archuml-generated-python-payload` reload bridge (also mirrored briefly in `window.name`); and Write and run in Python's `architecture-studio-run-payload`, the design the run page was opened with, kept for that tab's session so a reload rebuilds the tutorial (seeded once through `window.name`, cleared when read)
- IndexedDB — database `sebook-tutorial-vm-snapshots`, object store `snapshots`, stores compressed v86 reset snapshots; `/cookies/` provides a dedicated delete control and includes it in “Delete everything”
- Cache API — cache `vm-assets-v2` stores server-provided v86 VM assets; `/cookies/` provides a dedicated delete control and includes it in “Delete everything”
- File System Access and WebSQL — **not used**
- Service Worker — `coi-serviceworker.js` is registered for COOP/COEP header injection on isolated tutorial workspaces and for the v86 VM asset cache; it stores no per-user data
- `BroadcastChannel` — channel names `ttsync-<path>-<session>`, `uml-sync-<path>`, `studio-openrouter-<state>` (one-time Studio sign-in code), and `v86-inbrowser-<n>` (v86 VM networking). Messages are in-memory only.
- Third-party processing — the local `@webcontainer/api` wrapper opens StackBlitz's versioned cross-origin headless runtime and passes it WebContainer tutorial workspace files and commands; this boundary and StackBlitz's privacy policy are disclosed on `/cookies/` and in the site-wide notice
- Cross-origin storage/cookies — third-party frames (including StackBlitz's WebContainer runtime) may use storage scoped to their own origins; `/cookies/` directs users to browser site-data controls because this origin cannot inspect or delete it. Portfolio YouTube videos and SlideShare presentations use external links, so those services load only after following a link
- Optional Chrome profile sync extension — when installed, copies this origin's cookies and `localStorage` into `chrome.storage.sync` for the signed-in Chrome profile. New keys are copied without an extension update. Keys listed in `retired` inside `js/profile-sync-catalog.js` are deleted from the browser and from the profile copy. The extension does not add a site cookie or `localStorage` key. `sessionStorage`, the VM snapshot database, and the VM asset cache are not copied. `/cookies/` and `/settings/` describe it; the extension popup pauses or deletes the profile copy

**User-facing settings currently represented in `/settings/`:**
- Dark mode: `dark-mode`
- Text highlights: `show-highlights` plus legacy alias `highlights`
- Blog inline citations and References section: `blog-show-citations`
- Reduced motion override: `prefersReducedMotion`
- Glossary abbreviation underlines: `abbr-underlines`
- Read-aloud controls and voice: `read-aloud`, `tts-voice-name`
- Audio defaults: `cap_volume`, `cap_speed`
- All narration playback/display settings: `sebook-narration-preferences`
- Tutorial autosave: `tutorial-autosave`
- Tutorial instructions hidden by default: `tutorial-instructions-hidden`
- SE Book code language: `sebook-code-language` cookie (Python, Java, C++, TypeScript)
- UML accent color: `uml-accent-color`
- SEBook bookmarks enabled: `se-bookmarks-active`
- SE Gym enabled, timed practice, workout hero, difficulty visibility/filtering, and performance tracking: `se-gym-active`, `se-gym-timed-practice`, `se-gym-timer-mode`, `se-gym-timer-total-minutes`, `se-gym-timer-seconds-per-question`, `se-gym-show-workout-hero`, `se-gym-show-difficulty`, `se-gym-active-difficulties`, `analyze-performance`, `se-gym-stats`
- SE Gym questions marked Always skip, with a restore action: `se-gym-skipped-questions`
- Per-tutorial state and progress: `tutorial-progress-<id>`, `tutorial-editor-split-<id>`, `tutorial-cooldown-<id>`, `tutorial-time-practice-<id>`, `tutorial-popout-state-<path>-<session>`, `tutorial-debug-bps-<id>`, `tutorial-debug-excbps-<id>`, `tutorial-debug-watchpoint-remove-choice-<id>`, `tutorial-debug-section-<id>-<name>`, `tutorial-debug-subsection-<id>-<name>`, `regex-tutorial-progress`, `regex-tutorial-advanced-progress`
- Narration notes: explanatory row names `sebook-narration-notes-<topic>`, describes autosave in the lesson, and links to the inventory for deletion; it adds no new preference control.

If your change makes any line in this section wrong, edit `cookies.html` first, then update this snapshot.
