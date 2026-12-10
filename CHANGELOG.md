# Changelog — Island Survivor

Current version: **0.01v**

The version is defined **only** in `VERSION` inside [`js/config.js`](js/config.js). Every change
below corresponds to one bump of that constant.

## Versioning rules

| Change                          | Increment | Example             |
| ------------------------------- | --------- | ------------------- |
| Bug fix                         | `+0.01`   | `0.01v` → `0.02v`   |
| Small improvement               | `+0.01`   | `0.02v` → `0.03v`   |
| New items                       | `+0.1`    | `0.03v` → `0.13v`   |
| New crafting recipe             | `+0.1`    | `0.13v` → `0.23v`   |
| New building                    | `+0.1`    | `0.23v` → `0.33v`   |
| New animal / enemy              | `+0.1`    | `0.33v` → `0.43v`   |
| New major gameplay system       | `+0.1`    | `0.43v` → `0.53v`   |

Rules:

- Never decrease the version.
- Never reset the version when starting a new game — it is independent of save data.
- Never bump the version just for launching the game.
- Bump only when an actual update is finished, and add an entry here in the same commit.

> Note: `version: 1` inside a save file is the **save format** version and is unrelated to the
> game version. Saves also record `appVersion` for diagnostics, but it is never used to reset or
> reject a save.

---

## 0.01v — 2026-12-10 — First tracked release

First numbered build, exported as a single-file offline game and an organized source project.

### Added

- Central `VERSION` constant (`js/config.js`) as the single source of truth.
- Version badge in the bottom-left of the main menu, in the pause menu, and in Settings.
- Version shown in the browser tab title.
- `CHANGELOG.md` with the permanent versioning rules.
- `js/storage.js`: safe storage layer. Uses `localStorage` when available and falls back to
  in-memory storage when a browser blocks storage for `file://` pages, with a clear warning.
- `tools/make-standalone.cjs` and `tools/bump-version.cjs` build/release helpers.
- Headless test suite covering boot, menus, New Game, Continue, saving, loading, crafting,
  inventory, version display and the `file://` fallback path.

### Fixed

- The game could stay stuck on the main menu when the `load` event had already fired before the
  module ran. Boot now runs on `DOMContentLoaded` or immediately when the document is ready.
- Button handlers are wrapped so a single failure shows a visible error panel instead of an
  inert menu.
- `ITEM_ORDER` was used in `getInventoryList()` without being imported, which broke the satchel.
- The render loop could be started more than once; it is now a single guarded
  `requestAnimationFrame` chain.
- An unreadable save could trap the player on the menu; it is now cleared with an explanation.
- Saving no longer throws when storage is unavailable; it degrades gracefully.

### Kept

- Procedural island generation, gathering, crafting, base building, combat, crabs, boars,
  night stalkers, hunger/stamina/health, day–night cycle, campfire cooking, sleeping, respawn,
  objectives, autosave, touch controls, and all audio.

---

<!--
TEMPLATE for the next release:

## 0.02v — YYYY-MM-DD — Short title

### Fixed
- …

### Changed
- …
-->
