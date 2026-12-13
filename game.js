'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#90caf9', // J - pale blue
  '#ffb74d', // L - orange
];

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
];

const LINE_SCORES = [0, 100, 300, 500, 800];

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const themeToggle = document.getElementById('theme-toggle');

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;

// ---- Pause menu ----
const pauseMenu = document.getElementById('pause-menu');
const pauseMain = document.getElementById('pause-main');
const pauseControls = document.getElementById('pause-controls');
const resumeBtn = document.getElementById('resume-btn');
const controlsBtn = document.getElementById('controls-btn');
const controlsBackBtn = document.getElementById('controls-back-btn');
const levelControl = document.getElementById('level-control');
const startLevelEl = document.getElementById('start-level');
const levelDownBtn = document.getElementById('level-down-btn');
const levelUpBtn = document.getElementById('level-up-btn');
const START_LEVEL_KEY = 'tetris.startLevel';
const MAX_START_LEVEL = 10;
const menuHeldKeys = new Set(); // keys pressed while the menu was open; the game ignores them until keyup
let startLevel = loadStartLevel(); // level picked in the menu, used by the next init()
let gameStartLevel; // level the current game started at

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * 7) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = gameStartLevel + Math.floor(lines / 10);
    dropInterval = speedFor(level);
    updateHUD();
  }
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  merge();
  clearLines();
  spawn();
}

function spawn() {
  current = next;
  next = randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

let gridColor = '#22222e';
let highlightColor = 'rgba(255,255,255,0.12)';

function readThemeColors() {
  const style = getComputedStyle(document.body);
  gridColor = style.getPropertyValue('--grid').trim() || gridColor;
  highlightColor = style.getPropertyValue('--highlight').trim() || highlightColor;
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const color = COLORS[colorIndex];
  context.globalAlpha = alpha ?? 1;
  context.fillStyle = color;
  context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
  // highlight
  context.fillStyle = highlightColor;
  context.fillRect(x * size + 1, y * size + 1, size - 2, 4);
  context.globalAlpha = 1;
}

function drawGrid() {
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  overlay.classList.remove('hidden');
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    closePauseMenu();
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    openPauseMenu();
  }
}

function speedFor(lvl) {
  return Math.max(100, 1000 - (lvl - 1) * 90);
}

function loadStartLevel() {
  try {
    const n = Number(localStorage.getItem(START_LEVEL_KEY));
    if (Number.isInteger(n) && n >= 1 && n <= MAX_START_LEVEL) return n;
  } catch (e) { /* storage unavailable */ }
  return 1;
}

function changeStartLevel(delta) {
  const n = Math.min(MAX_START_LEVEL, Math.max(1, startLevel + delta));
  if (n === startLevel) return;
  startLevel = n;
  try { localStorage.setItem(START_LEVEL_KEY, String(n)); } catch (e) { /* storage unavailable */ }
  renderStartLevel();
}

function renderStartLevel() {
  startLevelEl.textContent = startLevel;
  levelDownBtn.disabled = startLevel <= 1;
  levelUpBtn.disabled = startLevel >= MAX_START_LEVEL;
}

function showPauseView(view, focusEl) {
  const active = document.activeElement;
  if (pauseMenu.contains(active) && !view.contains(active)) active.blur(); // don't leave focus on a hidden view
  pauseMain.classList.toggle('hidden', view !== pauseMain);
  pauseControls.classList.toggle('hidden', view !== pauseControls);
  if (focusEl) focusEl.focus();
}

function openPauseMenu() {
  renderStartLevel();
  pauseMenu.classList.remove('hidden');
  showPauseView(pauseMain, resumeBtn);
}

function closePauseMenu() {
  if (pauseMenu.contains(document.activeElement)) document.activeElement.blur();
  pauseMenu.classList.add('hidden');
  showPauseView(pauseMain);
}

function moveMenuFocus(dir) {
  const view = pauseControls.classList.contains('hidden') ? pauseMain : pauseControls;
  const items = [...view.querySelectorAll('.menu-item')];
  const i = items.indexOf(document.activeElement);
  const n = i === -1 ? (dir > 0 ? 0 : items.length - 1) : (i + dir + items.length) % items.length;
  items[n].focus();
}

function handlePauseMenuKey(e) {
  menuHeldKeys.add(e.code);
  const focused = document.activeElement;
  switch (e.code) {
    case 'KeyP':
    case 'Escape':
      if (e.repeat) break;
      if (e.code === 'Escape' && !pauseControls.classList.contains('hidden')) showPauseView(pauseMain, controlsBtn);
      else togglePause();
      break;
    case 'ArrowUp':
    case 'ArrowDown':
      e.preventDefault();
      moveMenuFocus(e.code === 'ArrowDown' ? 1 : -1);
      break;
    case 'Tab': // keep focus inside the menu
      e.preventDefault();
      moveMenuFocus(e.shiftKey ? -1 : 1);
      break;
    case 'ArrowLeft':
    case 'ArrowRight':
      e.preventDefault();
      if (focused === levelControl) changeStartLevel(e.code === 'ArrowRight' ? 1 : -1);
      break;
    case 'Enter':
    case 'NumpadEnter':
      e.preventDefault(); // we click it ourselves, once
      if (!e.repeat && focused instanceof HTMLButtonElement && pauseMenu.contains(focused)) focused.click();
      break;
    case 'Space':
      e.preventDefault();
      break;
  }
}

function onPauseMenuClick(e) {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  btn.blur(); // so a later Space can't re-trigger it
  const byKeyboard = e.detail === 0; // keyboard and .click() activations report detail 0
  switch (btn.dataset.action) {
    case 'resume': togglePause(); break;
    case 'restart': init(); break;
    case 'controls': showPauseView(pauseControls, byKeyboard ? controlsBackBtn : null); break;
    case 'back': showPauseView(pauseMain, byKeyboard ? controlsBtn : null); break;
    case 'level-down':
    case 'level-up':
      changeStartLevel(btn.dataset.action === 'level-up' ? 1 : -1);
      levelControl.focus(); // so ←/→ keep working after a click
      break;
  }
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  draw();
  animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  gameStartLevel = startLevel;
  level = startLevel;
  paused = false;
  gameOver = false;
  dropInterval = speedFor(level);
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  closePauseMenu();
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (paused) { handlePauseMenuKey(e); return; }
  if (menuHeldKeys.has(e.code)) {
    if (e.repeat) {
      // Still held from the menu: ignore it until keyup
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      return;
    }
    menuHeldKeys.delete(e.code); // a fresh press means its keyup was missed
  }
  if (e.code === 'KeyP' || e.code === 'Escape') { togglePause(); return; }
  if (paused || gameOver) return;
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

document.addEventListener('keyup', e => {
  menuHeldKeys.delete(e.code);
  if (e.code === 'Space' && pauseMenu.contains(e.target)) e.preventDefault(); // no Space-click on menu buttons
});

window.addEventListener('blur', () => menuHeldKeys.clear()); // keyups are lost while the window is unfocused

pauseMenu.addEventListener('click', onPauseMenuClick);

restartBtn.addEventListener('click', init);

themeToggle.addEventListener('click', () => {
  const light = document.body.classList.toggle('light');
  themeToggle.textContent = light ? 'Modo oscuro' : 'Modo claro';
  themeToggle.setAttribute('aria-pressed', String(light));
  readThemeColors();
  // El loop está detenido en pausa/game over: repintar explícitamente.
  draw();
  drawNext();
  // Evita que Space/Enter vuelvan a activar el botón mientras se juega.
  themeToggle.blur();
});

init();
