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
  '#7986cb', // J - indigo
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

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
let combo = 0, maxCombo = 0, onStartScreen = true, pendingRecord = null, resetConfirmTimer = null, resetArmedAt = 0;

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
    level = Math.floor(lines / 10) + 1;
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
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
  const linesBefore = lines;
  clearLines();
  if (lines > linesBefore) maxCombo = Math.max(maxCombo, ++combo);
  else combo = 0;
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

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const color = COLORS[colorIndex];
  context.globalAlpha = alpha ?? 1;
  context.fillStyle = color;
  context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
  // highlight
  context.fillStyle = 'rgba(255,255,255,0.12)';
  context.fillRect(x * size + 1, y * size + 1, size - 2, 4);
  context.globalAlpha = 1;
}

function drawGrid() {
  ctx.strokeStyle = '#22222e';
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
  showGameOverRecords();
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    overlayTitle.textContent = 'PAUSA';
    overlayScore.textContent = '';
    overlay.classList.remove('hidden');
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
  // A gravity lock can end the game inside this frame; endGame()'s cancel can't stop a frame already running.
  if (!gameOver) animId = requestAnimationFrame(loop);
}

// ---- Récords ----
const RECORDS_KEY = 'tetris.records';
const LAST_NAME_KEY = 'tetris.lastName';
const MAX_RECORDS = 5;
const NAME_MAX_LENGTH = 12;
const DEFAULT_PLAYER_NAME = 'Jugador';
const RESET_CONFIRM_MS = 3000;
const RESET_MIN_CONFIRM_MS = 400; // a double-click must not arm and confirm in one go
const NAME_FOCUS_DELAY_MS = 600;  // let in-flight game keys (Space, X...) land before the name field takes focus

const startScreen = document.getElementById('start-screen');
const playBtn = document.getElementById('play-btn');
const resetRecordsBtn = document.getElementById('reset-records-btn');
const overlayRecords = document.getElementById('overlay-records');
const recordForm = document.getElementById('record-form');
const recordMsg = document.getElementById('record-msg');
const recordNameInput = document.getElementById('record-name');
const recordSaveBtn = document.getElementById('record-save-btn');

function defaultRecords() {
  return { top: [], bestCombo: 0, maxLines: 0 };
}

function toCount(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function sanitizeRecord(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const recordScore = toCount(entry.score);
  if (!recordScore) return null;
  return {
    name: String(entry.name ?? '').trim().slice(0, NAME_MAX_LENGTH) || DEFAULT_PLAYER_NAME,
    score: recordScore,
    lines: toCount(entry.lines),
    level: toCount(entry.level) || 1,
    date: typeof entry.date === 'string' ? entry.date : '',
  };
}

// Corrupt, missing or inaccessible storage falls back to empty records.
function loadRecords() {
  try {
    const data = JSON.parse(localStorage.getItem(RECORDS_KEY));
    if (!data || typeof data !== 'object') return defaultRecords();
    const top = (Array.isArray(data.top) ? data.top : [])
      .map(sanitizeRecord)
      .filter(Boolean)
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_RECORDS);
    return { top, bestCombo: toCount(data.bestCombo), maxLines: toCount(data.maxLines) };
  } catch {
    return defaultRecords();
  }
}

function saveRecords(records) {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  } catch {
    // Storage blocked or full: the game keeps working without persistence.
  }
}

function loadLastName() {
  try {
    return (localStorage.getItem(LAST_NAME_KEY) || '').slice(0, NAME_MAX_LENGTH);
  } catch {
    return '';
  }
}

function saveLastName(name) {
  try {
    localStorage.setItem(LAST_NAME_KEY, name);
  } catch {
    // Ignore: the name just won't be prefilled next time.
  }
}

function qualifiesForTop(value, top) {
  return value > 0 && (top.length < MAX_RECORDS || value > top[top.length - 1].score);
}

// Fills a `.records` block (start screen or game over). Names go through textContent only.
function renderRecords(container, records, highlightIndex = -1) {
  const body = container.querySelector('.records-body');
  body.replaceChildren();
  if (!records.top.length) {
    const cell = body.insertRow().insertCell();
    cell.colSpan = 5;
    cell.className = 'records-empty';
    cell.textContent = 'Aún no hay récords';
  }
  records.top.forEach((entry, i) => {
    const row = body.insertRow();
    if (i === highlightIndex) row.classList.add('record-highlight');
    for (const value of [i + 1, entry.name, entry.score.toLocaleString(), entry.lines, entry.level]) {
      row.insertCell().textContent = value;
    }
  });
  container.querySelector('.best-combo').textContent = records.bestCombo;
  container.querySelector('.max-lines').textContent = records.maxLines;
}

function showStartScreen() {
  onStartScreen = true;
  renderRecords(startScreen, loadRecords());
  startScreen.classList.remove('hidden');
}

function startGame() {
  onStartScreen = false;
  cancelResetConfirm();
  startScreen.classList.add('hidden');
  init();
}

function cancelResetConfirm() {
  clearTimeout(resetConfirmTimer);
  resetConfirmTimer = null;
  resetRecordsBtn.textContent = 'Borrar récords';
  resetRecordsBtn.classList.remove('confirming');
}

// Two-step inline confirm: first click arms the button for a few seconds, second click clears.
function onResetRecordsClick() {
  if (resetConfirmTimer === null) {
    resetRecordsBtn.textContent = '¿Confirmar?';
    resetRecordsBtn.classList.add('confirming');
    resetArmedAt = performance.now();
    resetConfirmTimer = setTimeout(cancelResetConfirm, RESET_CONFIRM_MS);
    return;
  }
  if (performance.now() - resetArmedAt < RESET_MIN_CONFIRM_MS) return; // double-click or key repeat
  cancelResetConfirm();
  try {
    localStorage.removeItem(RECORDS_KEY);
  } catch {
    // Nothing was persisted anyway.
  }
  renderRecords(startScreen, loadRecords());
}

function resetGameOverRecords() {
  pendingRecord = null;
  overlayRecords.hidden = true;
  // Drop focus from the clicked Jugar/Reiniciar/Guardar button so a later Space or Enter can't click it again.
  document.activeElement?.blur?.();
}

// Called by endGame(): updates best combo / max lines and offers to save a top-5 score.
function showGameOverRecords() {
  const records = loadRecords();
  const newCombo = maxCombo > records.bestCombo;
  const newLines = lines > records.maxLines;
  if (newCombo) records.bestCombo = maxCombo;
  if (newLines) records.maxLines = lines;
  if (newCombo || newLines) saveRecords(records);

  renderRecords(overlayRecords, records);
  overlayRecords.querySelector('.best-combo-new').hidden = !newCombo;
  overlayRecords.querySelector('.max-lines-new').hidden = !newLines;
  overlayRecords.hidden = false;

  const pending = qualifiesForTop(score, records.top) ? { score, lines, level } : null;
  pendingRecord = pending;
  recordForm.hidden = !pending;
  if (pending) {
    const position = records.top.filter(entry => entry.score >= score).length + 1;
    recordMsg.textContent = `¡Nuevo récord! Puesto #${position}`;
    recordNameInput.value = loadLastName();
    setTimeout(() => {
      if (pendingRecord !== pending || document.activeElement === recordNameInput) return;
      recordNameInput.focus();
      recordNameInput.select();
    }, NAME_FOCUS_DELAY_MS);
  }
}

function saveRecord() {
  if (!pendingRecord) return;
  const name = recordNameInput.value.trim().slice(0, NAME_MAX_LENGTH) || DEFAULT_PLAYER_NAME;
  const entry = { name, ...pendingRecord, date: new Date().toISOString() };
  const records = loadRecords();
  // Re-apply this game's stats in case the save in showGameOverRecords() failed (storage blocked/full).
  records.bestCombo = Math.max(records.bestCombo, maxCombo);
  records.maxLines = Math.max(records.maxLines, lines);
  records.top.push(entry);
  records.top.sort((a, b) => b.score - a.score);
  records.top.splice(MAX_RECORDS);
  saveRecords(records);
  saveLastName(name);
  pendingRecord = null;
  document.activeElement?.blur?.();
  recordForm.hidden = true;
  renderRecords(overlayRecords, records, records.top.indexOf(entry));
}

playBtn.addEventListener('click', startGame);
resetRecordsBtn.addEventListener('click', onResetRecordsClick);
recordSaveBtn.addEventListener('click', saveRecord);
recordNameInput.addEventListener('keydown', e => {
  e.stopPropagation(); // typing a name (Space, P, arrows...) must never reach the game controls
  if (e.repeat && e.key.length === 1) e.preventDefault(); // a game key held through game over must not type
  if (e.key === 'Enter' && !e.isComposing) saveRecord();
});

function init() {
  board = createBoard();
  combo = 0;
  maxCombo = 0;
  resetGameOverRecords();
  score = 0;
  lines = 0;
  level = 1;
  paused = false;
  gameOver = false;
  dropInterval = 1000;
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (onStartScreen) return; // no game yet (`current` is undefined)
  if (e.code === 'KeyP') { togglePause(); return; }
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

restartBtn.addEventListener('click', init);

showStartScreen();
