# Stargazer game engine boundaries

The same voyage has five exercises, two workspace implementations, a film player and several routes back to the bridge. A change to one part should be understandable without tracing all of them. Keep the experience intact for players and describe where to work for agents.

## Approaches

The user chose the full game engine including the exercise board. Splitting only the entry point would leave state transitions inside the views. Moving every file into new directories would disrupt hundreds of imports, recording tools and independent scene work. Keep the public entry points and extract responsibilities behind them. Use the existing ES modules, no new framework.

## Ownership

* Keep startup, address handling and wiring in `game.mjs`. Separate the rules that select missions and passages from bridge rendering, the interview dialog, the interactive and printed log, and film transitions. Continue using the same player for direct links, replay, post-exercise clips and the full reel.
* Give the voyage a browser-independent session that owns the current exercise, interview, progress, check-ins and completion. The flow coordinates saving and lazy workspace lifetimes. Board and step/place workspaces share reference material and quality sheet setup. Preserve exercise-specific content and the lazy registry.
* Keep the board's public context and phase lifecycle stable. Give the Studio integration ownership of readiness, views, relocking, fit, highlights and the alternate stage. Keep simulation inputs separate from the editor design. Separate run selection, evidence playback, built-in actions, deck and focus behavior from phase assembly. Dispose listeners and deferred work with the phase that started them.
* Describe the wider dependencies in `docs/stargazer-architecture.md`, including exercise authoring, simulations, film and voice assets, storage, browser entry points and test commands. Link the guide at the source entry point.

## Preservation and verification

Keep query parameters, history and deep links, save format and fallback, load timing, voice consent, captions, reduced motion, keyboard order, focus recovery, print output and all exercise outcomes. Preserve ongoing localization work. Stay within Stargazer and its tests. The shared Architecture Studio simulator, independent scene renderers, lesson content and recordings keep their contracts. No redesign or media regeneration.

Pin engine rules with deterministic tests and use the existing browser scenarios as acceptance tests. Compare the complete Stargazer suites before and after, isolate failures under load and keep all thresholds intact. Let the implementer pick local names and helper shapes. Handle reproducible bugs separately from the structural changes.
