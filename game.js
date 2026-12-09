'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

// Visual skins. Each skin's colors[1..7] is indexed by the PIECES type values, so every
// palette must stay in sync with PIECES. boardBg must be opaque: draw() paints it instead of
// clearing the canvas. drawBlock(ctx, px, py, size, color, alpha) paints one cell whose
// top-left corner is (px, py); drawBlock() below has already set globalAlpha.
const SKINS = {
  retro: {
    label: 'Retro',
    colors: [
      null,
      '#4dd0e1', // I - cyan
      '#ffd54f', // O - yellow
      '#ba68c8', // T - purple
      '#81c784', // S - green
      '#e57373', // Z - red
      '#7986cb', // J - indigo
      '#ffb74d', // L - orange
    ],
    boardBg: '#1a1a25',
    gridColor: '#22222e',
    drawBlock(c, px, py, size, color) {
      c.fillStyle = color;
      c.fillRect(px + 1, py + 1, size - 2, size - 2);
      // highlight
      c.fillStyle = 'rgba(255,255,255,0.12)';
      c.fillRect(px + 1, py + 1, size - 2, 4);
    },
  },
  neon: {
    label: 'Neón',
    //       I          O          T          S          Z          J          L
    colors: [null, '#00f0ff', '#fff200', '#d400ff', '#39ff14', '#ff1744', '#2979ff', '#ff9100'],
    boardBg: '#000000',
    gridColor: '#10101c',
    drawBlock(c, px, py, size, color, alpha) {
      // dim core
      c.fillStyle = color;
      c.globalAlpha = alpha * 0.3;
      c.fillRect(px + 3, py + 3, size - 6, size - 6);
      // glowing tube
      c.globalAlpha = alpha;
      c.shadowColor = color;
      c.shadowBlur = 12;
      c.strokeStyle = color;
      c.lineWidth = 2;
      c.strokeRect(px + 3, py + 3, size - 6, size - 6);
      c.shadowBlur = 0; // keep the glow from leaking into the grid and later drawing
      // bright center of the tube
      c.strokeStyle = 'rgba(255,255,255,0.75)';
      c.lineWidth = 1;
      c.strokeRect(px + 3.5, py + 3.5, size - 7, size - 7);
    },
  },
  pastel: {
    label: 'Pastel',
    //       I          O          T          S          Z          J          L
    colors: [null, '#a0e7e5', '#fff1a8', '#d7b8f3', '#b9eacb', '#ffb3c1', '#b4c8f5', '#ffd3a8'],
    boardBg: '#fbf7fd',
    gridColor: '#efe7f4',
    drawBlock(c, px, py, size, color, alpha) {
      roundRectPath(c, px + 2, py + 2, size - 4, size - 4, size * 0.25);
      c.fillStyle = color;
      c.fill();
      // The outline stays opaque even on the ghost so it still reads on the light board.
      c.globalAlpha = 1;
      c.strokeStyle = 'rgba(110,90,140,0.35)';
      c.lineWidth = 1;
      c.stroke();
      c.globalAlpha = alpha;
      // soft shine
      roundRectPath(c, px + 6, py + 5, size * 0.4, size * 0.16, size * 0.08);
      c.fillStyle = 'rgba(255,255,255,0.55)';
      c.fill();
    },
  },
  pixel: {
    label: 'Pixel art',
    //       I          O          T          S          Z          J          L
    colors: [null, '#29adff', '#ffec27', '#a64dff', '#00e436', '#ff004d', '#3f5fe0', '#ffa300'],
    boardBg: '#1d2b53',
    gridColor: '#25366a',
    drawBlock(c, px, py, size, color) {
      c.fillStyle = color;
      c.fillRect(px, py, size, size);
      const u = size / PIXEL_GRID;
      for (const [style, rects] of PIXEL_TEXTURE) {
        c.fillStyle = style;
        for (const [x, y, w, h] of rects) c.fillRect(px + x * u, py + y * u, w * u, h * u);
      }
    },
  },
};

// Texture painted over every pixel-art block, as [x, y, w, h] rects in 1/PIXEL_GRID-cell
// units: light bevel top-left, dark bevel bottom-right, a shine pixel and a diagonal dither.
const PIXEL_GRID = 6;
const PIXEL_TEXTURE = [
  ['rgba(255,255,255,0.45)', [[0, 0, 6, 1], [0, 1, 1, 5]]],
  ['rgba(0,0,0,0.4)',        [[1, 5, 5, 1], [5, 1, 1, 4]]],
  ['rgba(255,255,255,0.7)',  [[1, 1, 1, 1]]],
  ['rgba(255,255,255,0.2)',  [[3, 1, 1, 1], [2, 2, 1, 1], [1, 3, 1, 1]]],
  ['rgba(0,0,0,0.2)',        [[4, 3, 1, 1], [3, 4, 1, 1]]],
];

let activeSkin = SKINS.retro;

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

// Rounded-rectangle path built with arcTo, which every canvas supports (unlike ctx.roundRect).
function roundRectPath(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const a = alpha ?? 1;
  context.globalAlpha = a;
  activeSkin.drawBlock(context, x * size, y * size, size, activeSkin.colors[colorIndex], a);
  context.globalAlpha = 1;
}

function drawGrid() {
  ctx.strokeStyle = activeSkin.gridColor;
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
  ctx.fillStyle = activeSkin.boardBg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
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
  nextCtx.fillStyle = activeSkin.boardBg;
  nextCtx.fillRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

// ---- Skin selector: persistence, page chrome and live switching ----
const SKIN_STORAGE_KEY = 'tetris.skin';
const skinSelect = document.getElementById('skin-select');

// Falls back to retro for unknown keys. Returns the key that was applied.
function applySkin(key) {
  if (!Object.prototype.hasOwnProperty.call(SKINS, key)) key = 'retro';
  activeSkin = SKINS[key];
  document.body.dataset.skin = key; // drives the [data-skin] custom properties in style.css
  skinSelect.value = key;
  return key;
}

function loadSkin() {
  let saved = null;
  try { saved = localStorage.getItem(SKIN_STORAGE_KEY); } catch { /* storage unavailable */ }
  applySkin(saved);
}

for (const [key, skin] of Object.entries(SKINS)) skinSelect.add(new Option(skin.label, key));

skinSelect.addEventListener('change', () => {
  const key = applySkin(skinSelect.value);
  try { localStorage.setItem(SKIN_STORAGE_KEY, key); } catch { /* not persisted */ }
  // The loop is stopped while paused or after game over, so repaint right away.
  if (current) {
    draw();
    drawNext();
  }
  skinSelect.blur(); // hand the arrow keys back to the game
});

// The game's own keys (see the document keydown handler) must not reach a focused select:
// arrows and type-ahead would switch skins mid-game. Drop focus and let the event bubble on
// to the game. Other keys (Tab, Alt+↓, letters, shortcuts) keep working on the select, and
// while paused or after game over the game ignores arrows and Space, so the select keeps them.
const GAME_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyP', 'KeyX']);
const SELECT_NAV_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']);
skinSelect.addEventListener('keydown', e => {
  if (!GAME_KEYS.has(e.code) || e.ctrlKey || e.altKey || e.metaKey) return;
  if ((paused || gameOver) && SELECT_NAV_KEYS.has(e.code)) return;
  e.preventDefault();
  skinSelect.blur();
});

loadSkin(); // before init() draws the first frame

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
  animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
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

init();
