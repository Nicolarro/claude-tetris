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
- **One integer has three roles.** A piece's type index (1–7) is the value inside its shape matrix in `PIECES`. It is also the value written into `board` cells when the piece locks, and the index into each skin's `colors` array in `SKINS`. If you add or reorder pieces, keep `PIECES`, every skin's `colors` and the hardcoded `* 7` in `randomPiece()` in sync.
- `collide(shape, x, y)` alone decides whether a move is legal. A piece may sit above the board (`y < 0`) but may not go past the side walls or the floor.
- **Rotation:** `rotateCW` transposes a copy of the matrix and reverses its rows. `tryRotate` then tries horizontal kicks `[0, -1, 1, -2, 2]`. There are no vertical kicks and no SRS kick tables.
- **Locking:** `lockPiece()` → `merge()` → `clearLines()` (updates score, level and `dropInterval`) → `spawn()`. `spawn()` moves `next` into `current`. If the new piece collides right away, it calls `endGame()`.
- **Game loop:** `loop` runs on `requestAnimationFrame`. It adds each frame's time to `dropAccum` and moves the piece down one row once `dropAccum` reaches `dropInterval`. It redraws the whole board every frame: the skin's `boardBg`, grid, locked cells, ghost piece at `globalAlpha` 0.2, then the current piece. Pausing and game over stop the loop with `cancelAnimationFrame(animId)`. Resuming calls `loop()` directly.
- **Skins:** `SKINS` maps a key (`retro`, `neon`, `pastel`, `pixel`) to `{ label, colors, boardBg, gridColor, drawBlock }`, and `activeSkin` holds the current one. `drawBlock()` sets `globalAlpha` and delegates to `activeSkin.drawBlock(ctx, px, py, size, color, alpha)`. A skin that uses `shadowBlur` must reset it to 0 before returning, or the glow leaks into the grid. `applySkin()` sets `activeSkin` and `body[data-skin]`, which switches the CSS custom properties in `style.css`. The `#skin-select` options are generated from `SKINS`. The choice is saved in `localStorage` under `tetris.skin`, and unknown values fall back to `retro`. The loop is stopped while paused or after game over, so a skin change calls `draw()` and `drawNext()` itself. The `.skin-picker` section has `z-index: 1` so it stays clickable above `#overlay`. While the select has focus during play, the game's keys (`GAME_KEYS`) blur it and go on to the game, so arrows never change the skin mid-game. While paused or after game over, arrows and Space stay with the select for keyboard navigation.
- **Input:** one `keydown` listener on `document`, matching on `e.code`, calls `updateHUD()` after every key.
- **Overlay:** pause ("PAUSA") and game over share the single `#overlay` element. JS swaps its title and score text.

## Things that must stay in sync

- The `width`/`height` of the `#board` canvas in `index.html` must equal `COLS*BLOCK` × `ROWS*BLOCK` (currently 300×600).
- The `#next-canvas` (120×120) holds a 4×4 grid of 30px cells. That size is hardcoded in `drawNext()` (`NB = 30` and the `4 - shape...` centering).
- Controls appear in three places: the `keydown` handler, the `.controls` list in `index.html`, and the controls table in `README.md`. A game key that could change a focused `<select>` (arrows, Space, letters) also belongs in `GAME_KEYS`. The scoring and speed formulas and the constant defaults are also repeated in the README.
- Each `SKINS` key should have a `body[data-skin="…"]` block in `style.css` for the page colors. Without one, the page keeps the Retro defaults from `:root`.
- Player-facing text is in Spanish (`lang="es"`, "PAUSA", "Puntuación", "Reiniciar"). Write new UI strings in Spanish too.
