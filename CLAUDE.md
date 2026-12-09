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

- `game.js` is a classic script, not an ES module. It runs in `'use strict'` mode and loads at the end of `<body>`. All game state lives in top-level `let` variables (`board`, `current`, `next`, `score`, `lines`, `level`, `paused`, `gameOver`, `dropInterval`, `dropAccum`, `lastTime`, `animId`). `init()` resets all of them and also serves as the restart handler for `#restart-btn`.
- **One integer has three roles.** A piece's type index (1–7) is the value inside its shape matrix in `PIECES`. It is also the value written into `board` cells when the piece locks, and the index into `COLORS`. If you add or reorder pieces, keep `PIECES`, `COLORS` and the hardcoded `* 7` in `randomPiece()` in sync.
- `collide(shape, x, y)` alone decides whether a move is legal. A piece may sit above the board (`y < 0`) but may not go past the side walls or the floor.
- **Rotation:** `rotateCW` transposes a copy of the matrix and reverses its rows. `tryRotate` then tries horizontal kicks `[0, -1, 1, -2, 2]`. There are no vertical kicks and no SRS kick tables.
- **Locking:** `lockPiece()` → `merge()` → `clearLines()` (updates score, level and `dropInterval`) → `spawn()`. `spawn()` moves `next` into `current`. If the new piece collides right away, it calls `endGame()`.
- **Game loop:** `loop` runs on `requestAnimationFrame`. It adds each frame's time to `dropAccum` and moves the piece down one row once `dropAccum` reaches `dropInterval`. It redraws the whole board every frame: grid, locked cells, ghost piece at `globalAlpha` 0.2, then the current piece. Pausing and game over stop the loop with `cancelAnimationFrame(animId)`. `loop` also skips scheduling the next frame once `gameOver` is set, because a gravity lock ends the game inside a running frame, where the cancel does nothing. Resuming calls `loop()` directly.
- **Input:** one document `keydown` listener, matching on `e.code`, calls `updateHUD()` after every key. The records name field (`#record-name`) has its own `keydown` listener: it stops propagation and saves on `e.key === 'Enter'`.
- **Overlay:** pause ("PAUSA") and game over share the single `#overlay` element. JS swaps its title and score text.
- **Start screen:** the last line of `game.js` is `showStartScreen()`, not `init()`. On page load `#start-screen` shows the records and no game loop runs. `current` is still undefined, so the `keydown` handler returns early while `onStartScreen` is true. **Jugar** calls `startGame()`, which hides the screen and calls `init()`.
- **Records (`// ---- Récords ----` section, just before `init()`):** extra state sits on its own `let` line (`combo`, `maxCombo`, `onStartScreen`, `pendingRecord`, `resetConfirmTimer`, `resetArmedAt`). `lockPiece()` compares `lines` before and after `clearLines()` to count the combo, meaning consecutive locks that each clear at least one line. `endGame()` calls `showGameOverRecords()`, which fills the `#overlay-records` block inside `#overlay`. `init()` hides that block through `resetGameOverRecords()`, so the pause overlay never shows it. The name `<input>` stops propagation of its own `keydown` events, so typing never reaches the game controls. Enter saves. Render player names with `textContent` only. Never use `alert`/`confirm`/`prompt`: "Borrar récords" asks for confirmation inside the button.
- **`localStorage` keys:** `tetris.records` holds `{ top: [{ name, score, lines, level, date }], bestCombo, maxLines }`, with the top 5 sorted by score. `tetris.lastName` holds the last name saved and prefills the field. Every storage access is wrapped in `try/catch`. Corrupt or missing data falls back to `defaultRecords()`.

## Things that must stay in sync

- The `width`/`height` of the `#board` canvas in `index.html` must equal `COLS*BLOCK` × `ROWS*BLOCK` (currently 300×600).
- The `#next-canvas` (120×120) holds a 4×4 grid of 30px cells. That size is hardcoded in `drawNext()` (`NB = 30` and the `4 - shape...` centering).
- Controls appear in three places: the `keydown` handler, the `.controls` list in `index.html`, and the controls table in `README.md`. The scoring and speed formulas and the constant defaults are also repeated in the README.
- Records constants in `game.js` are repeated elsewhere: `NAME_MAX_LENGTH` (12) matches `maxlength="12"` on `#record-name`. `NAME_MAX_LENGTH`, `MAX_RECORDS` (5) and `RESET_CONFIRM_MS` (3 s) are also spelled out in the README "Récords" section.
- Player-facing text is in Spanish (`lang="es"`, "PAUSA", "Puntuación", "Reiniciar"). Write new UI strings in Spanish too.
