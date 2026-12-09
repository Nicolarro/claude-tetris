# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

A Tetris-style game in vanilla JavaScript, drawn on an HTML5 Canvas. It has three source files (`index.html`, `style.css`, `game.js`) and no dependencies: no `package.json`, build step, linter or test suite. The README is in Spanish. It covers gameplay, scoring formulas and the constants you can tune.

## Running

Open `index.html` directly (`start index.html` on Windows), or serve the folder with any static server and visit http://localhost:8000:

```bash
python -m http.server 8000   # or: npx serve .
```

There are no automated tests. To check a change, play the game in a browser.

## Architecture (`game.js`)

- `game.js` is a classic script, not an ES module. It runs in `'use strict'` mode and loads at the end of `<body>`. All game state lives in top-level `let` variables (`board`, `current`, `next`, `score`, `lines`, `level`, `paused`, `gameOver`, `dropInterval`, `dropAccum`, `lastTime`, `animId`). `init()` resets all of them and also serves as the restart handler for `#restart-btn` and the pause menu's Reiniciar. Pause-menu state sits on its own lines below: `startLevel` (picked in the menu, saved in `localStorage` key `tetris.startLevel`), `gameStartLevel` (what `init()` copied from `startLevel`, so a change mid-game only affects the next game) and the `menuHeldKeys` set.
- **One integer has three roles.** A piece's type index (1–7) is the value inside its shape matrix in `PIECES`. It is also the value written into `board` cells when the piece locks, and the index into `COLORS`. If you add or reorder pieces, keep `PIECES`, `COLORS` and the hardcoded `* 7` in `randomPiece()` in sync.
- `collide(shape, x, y)` alone decides whether a move is legal. A piece may sit above the board (`y < 0`) but may not go past the side walls or the floor.
- **Rotation:** `rotateCW` transposes a copy of the matrix and reverses its rows. `tryRotate` then tries horizontal kicks `[0, -1, 1, -2, 2]`. There are no vertical kicks and no SRS kick tables.
- **Locking:** `lockPiece()` → `merge()` → `clearLines()` (updates score, level and `dropInterval`) → `spawn()`. Level is `gameStartLevel + floor(lines / 10)`. The speed formula lives only in `speedFor(level)`, which `init()` and `clearLines()` both call. `spawn()` moves `next` into `current`. If the new piece collides right away, it calls `endGame()`.
- **Game loop:** `loop` runs on `requestAnimationFrame`. It adds each frame's time to `dropAccum` and moves the piece down one row once `dropAccum` reaches `dropInterval`. It redraws the whole board every frame: grid, locked cells, ghost piece at `globalAlpha` 0.2, then the current piece. Pausing and game over stop the loop with `cancelAnimationFrame(animId)`. Resuming calls `loop()` directly.
- **Input:** one `keydown` listener, matching on `e.code`. While `paused`, every key goes to `handlePauseMenuKey()` and never reaches the game. Otherwise it handles the game keys and calls `updateHUD()` after every key. Keys pressed while the menu was open are added to `menuHeldKeys`, and the game ignores their auto-repeat keydowns until their `keyup`. A fresh non-repeat press, or a window `blur`, also clears them. This way a key held while closing the menu doesn't move the piece. Tab is trapped inside the menu.
- **Overlays:** game over uses `#overlay`, and JS sets its title and score text. Pause uses a separate `#pause-menu` (same `.overlay` / `.overlay-box` classes) that `togglePause()` opens and closes. It has two views: `#pause-main` (Reanudar, Reiniciar, Ver controles, Nivel inicial) and `#pause-controls`. Menu buttons dispatch on `data-action` in `onPauseMenuClick()`. ↑/↓ cycle focus over the visible view's `.menu-item` elements.

## Things that must stay in sync

- The `width`/`height` of the `#board` canvas in `index.html` must equal `COLS*BLOCK` × `ROWS*BLOCK` (currently 300×600).
- The `#next-canvas` (120×120) holds a 4×4 grid of 30px cells. That size is hardcoded in `drawNext()` (`NB = 30` and the `4 - shape...` centering).
- Controls appear in four places: the `keydown` handler, the `.controls` list in `index.html`, the `#pause-controls` list inside the pause menu, and the controls tables in `README.md`. The scoring and speed formulas and the constant defaults are also repeated in the README.
- Player-facing text is in Spanish (`lang="es"`, "PAUSA", "Puntuación", "Reiniciar"). Write new UI strings in Spanish too.
