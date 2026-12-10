# Island Survivor — 0.01v

A 2D top-down tropical island survival game. Vanilla HTML, CSS and JavaScript on an
HTML5 Canvas: no frameworks, no image files, no audio files, no network access.
Every sprite, icon and sound is generated in code, so the game is fully offline.

This folder is the complete project — playable single file **and** full source.

---

## 1. Play it (fastest)

Double-click **`island-survivor.html`**, or from a terminal:

```sh
./play.sh                      # opens your default browser
xdg-open island-survivor.html  # same thing
```

That one file contains the entire game: markup, styles, art, audio and logic.
No install, no server, no internet. Tested target: Chromium on Linux.

## 2. Run the development build

The dev version uses separate files (`index.html`, `css/`, `js/`) and ES modules.
Browsers block modules on `file://`, so serve the folder:

```sh
./serve.sh            # http://localhost:3000  (python3)
PORT=8080 ./serve.sh  # different port
```

Alternatives:

```sh
python3 -m http.server 3000
bun server.js                 # if you have Bun
npx serve .                   # if you have Node
```

Then open <http://localhost:3000>. Here the browser allows `localStorage`, so
saves persist between sessions.

## 3. Controls

| Action | Input |
| --- | --- |
| Move | `WASD` / arrow keys |
| Sprint | `Shift` |
| Interact, chop, mine, collect | `E` |
| Attack / use item | Left click |
| Inventory | `I` |
| Crafting | `C` |
| Equip tool | `1` `2` `3` |
| Eat / heal | `4` `5` |
| Place building | Left click (right click cancels) |
| Pause | `Esc` |

Touch controls appear automatically on touch screens.

---

## What is in the folder

```
island-survivor.html   complete game in one file (generated, play this offline)
index.html             development entry point
css/style.css          interface styling
js/
  config.js            ← VERSION + all tuning, items, recipes, objectives
  storage.js           localStorage wrapper with in-memory fallback
  main.js              boot
  game.js              loop, state, survival, crafting, combat, building
  world.js             procedural island generation
  render.js            camera, lighting, drawing
  sprites.js           pixel-art painters (no image files)
  icons.js             generated 16×16 item icons
  entities.js          player and creature behaviour
  ui.js                HUD, menus, inventory, crafting, settings
  audio.js             synthesised music and sound effects
  utils.js             maths and noise helpers
  game.bundle.js       classic-script build used by the single-file version
server.js              tiny zero-dependency static server (Bun)
play.sh                open the single-file build
serve.sh               serve the dev build over http
tools/
  make-standalone.cjs  rebuilds island-survivor.html from the sources
  bump-version.cjs     bumps VERSION and writes the changelog entry
tests/                 headless checks (boot, menus, save/load, file:// path)
CHANGELOG.md           version rules and every release
INSTALL.txt            short copy/run notes
```

There are **no image, font or audio assets** to copy: art is drawn with canvas
pixel painters and sound is synthesised with the Web Audio API.

## Versioning

`VERSION` in `js/config.js` is the only definition (currently `0.01v`) and is shown
on the main menu, in the pause menu and in Settings. It never changes on launch or
when starting a new game.

- Bug fix or small improvement → `+0.01`
- New items / recipe / building / animal / major system → `+0.1`

```sh
node tools/bump-version.cjs fix "Fixed campfire placement"
node tools/bump-version.cjs item "Added fishing rod"
```

Every bump gets an entry in `CHANGELOG.md`.

## Saving

Saves live in the browser under:

- `island-survivor.save.v1`
- `island-survivor.meta.v1`
- `island-survivor.settings.v1`

These keys are unchanged from earlier builds, so an existing journey still loads.
Chromium sometimes blocks `localStorage` for pages opened from disk. The game
detects that, keeps playing and warns that progress lasts only for the session.
Serving over `http://` (section 2) makes saves permanent.

## Rebuilding after a code change

Editing anything in `js/` does **not** update `island-survivor.html` by itself.

```sh
bun tools/make-standalone.cjs         # rebuild island-survivor.html
```

Rebuilding the bundle first is only needed if you changed the sources and want the
new code in the single file:

```sh
bun build js/main.js --format=iife --outfile js/game.bundle.js --minify-whitespace
bun tools/make-standalone.cjs
```

Bun is only a build tool here; the game itself needs no package manager.

## Optional: run the tests

The test suite drives the real game in a headless DOM and needs `jsdom`
(development-only, installs from npm):

```sh
npm install jsdom
npm test
```

Coverage: boot, menu, New Game, Continue, movement, crafting, inventory, pause,
manual save, save surviving a reload, version display, the `file://` fallback,
and the single-file build starting from a `file://` URL.

## Troubleshooting

**Double-clicking `index.html` shows an error panel.** Expected — browsers block
ES modules on `file://`. Use `island-survivor.html`, or serve the folder and open
`http://localhost:3000`.

**Saves vanish after closing the tab.** The page is running from `file://` and the
browser blocks storage. Play through `serve.sh`, or allow local storage for local
files in your browser settings.

**`./play.sh: Permission denied`.** Run `sh play.sh`, or `chmod +x play.sh serve.sh`.

**Port already in use.** `PORT=8080 ./serve.sh`.
