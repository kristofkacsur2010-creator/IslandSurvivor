Optional headless checks (development only).

They drive the real game inside jsdom and need that package installed:

    npm install jsdom
    node tests/menu.test.cjs
    node tests/file-protocol.test.cjs
    node tests/release.test.cjs

jsdom is not needed to play the game and is not bundled.
