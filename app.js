const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const scoreText = document.getElementById("scoreText");
const bestScoreHud = document.getElementById("bestScoreHud");
const startOverlay = document.getElementById("startOverlay");
const gameOverOverlay = document.getElementById("gameOverOverlay");
const finalScoreText = document.getElementById("finalScoreText");
const bestScoreText = document.getElementById("bestScoreText");
const gameOverReason = document.getElementById("gameOverReason");
const startBtn = document.getElementById("startBtn");
const restartBtn = document.getElementById("restartBtn");
const dpadButtons = document.querySelectorAll(".dpad-btn");

const TILE_SIZE = 44;
const COLS = 9;
const ROWS_VISIBLE = 13;
const WRAP_MARGIN = 4;
const BEST_SCORE_KEY = "crossy_best_score";

canvas.width = COLS * TILE_SIZE;
canvas.height = ROWS_VISIBLE * TILE_SIZE;

const CAR_COLORS = ["#ff595e", "#ff924c", "#4ea8de", "#b5179e", "#f72585"];

// Web Audio API 효과음
let audioCtx = null;
function getAudioContext() {
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) audioCtx = new AudioCtx();
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  return audioCtx;
}

function playJumpSound() {
  const ctxAudio = getAudioContext();
  if (!ctxAudio) return;

  const now = ctxAudio.currentTime;
  const osc = ctxAudio.createOscillator();
  const gain = ctxAudio.createGain();

  osc.type = "triangle";
  osc.frequency.setValueAtTime(280, now);
  osc.frequency.exponentialRampToValueAtTime(560, now + 0.08);

  gain.gain.setValueAtTime(0.14, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

  osc.connect(gain);
  gain.connect(ctxAudio.destination);
  osc.start(now);
  osc.stop(now + 0.09);
}

function playGameOverSound() {
  const ctxAudio = getAudioContext();
  if (!ctxAudio) return;

  const now = ctxAudio.currentTime;
  const osc = ctxAudio.createOscillator();
  const gain = ctxAudio.createGain();

  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(240, now);
  osc.frequency.exponentialRampToValueAtTime(85, now + 0.25);

  gain.gain.setValueAtTime(0.12, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

  osc.connect(gain);
  gain.connect(ctxAudio.destination);
  osc.start(now);
  osc.stop(now + 0.26);
}

let lanes = new Map();
let maxGeneratedRow = -4;
let score = 0;
let bestScore = Number(localStorage.getItem(BEST_SCORE_KEY) || 0);
let gameState = "start";
let cameraRow = 0;
let targetCameraRow = 0;

const player = {
  col: Math.floor(COLS / 2),
  row: 0,
  fromCol: Math.floor(COLS / 2),
  fromRow: 0,
  jumping: false,
  jumpProgress: 0,
  jumpDuration: 120
};

bestScoreHud.textContent = `최고: ${bestScore}`;

function createLaneType(row) {
  if (row <= 2) return "grass";
  const r = Math.random();
  if (r < 0.35) return "grass";
  if (r < 0.7) return "road";
  return "river";
}

function createRoadVehicles() {
  const vehicles = [];
  const totalSpan = COLS + WRAP_MARGIN * 2;
  let cursor = Math.random() * 2;

  while (cursor < totalSpan - 2) {
    const widthTiles = Math.random() < 0.3 ? 1.8 : 1.3;
    const gap = 2.0 + Math.random() * 2.5;
    vehicles.push({
      x: cursor - WRAP_MARGIN,
      w: widthTiles,
      color: CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)]
    });
    cursor += widthTiles + gap;
  }

  return vehicles;
}

function createRiverLogs() {
  const logs = [];
  const totalSpan = COLS + WRAP_MARGIN * 2;
  let cursor = Math.random() * 1.5;

  while (cursor < totalSpan - 2.5) {
    const widthTiles = 2.0 + Math.random() * 1.6;
    const gap = 1.6 + Math.random() * 2.0;
    logs.push({
      x: cursor - WRAP_MARGIN,
      w: widthTiles
    });
    cursor += widthTiles + gap;
  }

  return logs;
}

function createGrassTrees(row) {
  const trees = new Set();
  if (row <= 1) return trees;

  for (let c = 0; c < COLS; c++) {
    if (Math.random() < 0.22 && trees.size < COLS - 3) {
      trees.add(c);
    }
  }
  return trees;
}

function createLane(row) {
  const type = createLaneType(row);
  const dir = Math.random() < 0.5 ? 1 : -1;

  if (type === "road") {
    const speedMultiplier = 1 + Math.min(Math.max(row, 0) * 0.015, 1.2);
    const speed = (1.6 + Math.random() * 2.0) * speedMultiplier * dir;
    return { row, type, dir, speed, items: createRoadVehicles(), trees: null };
  }

  if (type === "river") {
    const speed = (1.0 + Math.random() * 1.4) * dir;
    return { row, type, dir, speed, items: createRiverLogs(), trees: null };
  }

  return { row, type, dir: 0, speed: 0, items: [], trees: createGrassTrees(row) };
}

function ensureLanesUpTo(targetRow) {
  while (maxGeneratedRow < targetRow) {
    maxGeneratedRow++;
    lanes.set(maxGeneratedRow, createLane(maxGeneratedRow));
  }
  const minKeepRow = Math.floor(cameraRow) - 6;
  for (const key of lanes.keys()) {
    if (key < minKeepRow) {
      lanes.delete(key);
    }
  }
}

function initWorld() {
  lanes = new Map();
  maxGeneratedRow = -4;
  score = 0;
  cameraRow = 0;
  targetCameraRow = 0;

  player.col = Math.floor(COLS / 2);
  player.row = 0;
  player.fromCol = player.col;
  player.fromRow = 0;
  player.jumping = false;
  player.jumpProgress = 0;

  scoreText.textContent = "점수: 0";
  bestScoreHud.textContent = `최고: ${bestScore}`;
  ensureLanesUpTo(ROWS_VISIBLE + 8);
}

function startGame() {
  initWorld();
  gameState = "playing";
  startOverlay.classList.remove("visible");
  gameOverOverlay.classList.remove("visible");
}

function triggerGameOver(reason) {
  if (gameState !== "playing") return;
  gameState = "gameover";
  playGameOverSound();

  if (score > bestScore) {
    bestScore = score;
    localStorage.setItem(BEST_SCORE_KEY, String(bestScore));
    bestScoreHud.textContent = `최고: ${bestScore}`;
  }

  gameOverReason.textContent = reason;
  finalScoreText.innerHTML = `최종 점수: <strong>${score}</strong>`;
  bestScoreText.innerHTML = `최고 기록: <strong>${bestScore}</strong>`;
  gameOverOverlay.classList.add("visible");
}

function tryMove(dCol, dRow) {
  if (gameState !== "playing" || player.jumping) return;

  const nextRow = player.row + dRow;
  if (nextRow < Math.floor(cameraRow) - 2) return;

  const targetLane = lanes.get(nextRow);
  let nextCol = player.col + dCol;

  if (!targetLane || targetLane.type !== "river") {
    nextCol = Math.round(nextCol);
  }

  if (nextCol < -0.2 || nextCol > COLS - 0.8) return;
  if (!targetLane || targetLane.type !== "river") {
    if (nextCol < 0 || nextCol >= COLS) return;
  }

  if (targetLane && targetLane.type === "grass" && targetLane.trees && targetLane.trees.has(nextCol)) {
    return;
  }

  player.fromCol = player.col;
  player.fromRow = player.row;
  player.col = nextCol;
  player.row = nextRow;
  player.jumping = true;
  player.jumpProgress = 0;
  playJumpSound();

  if (player.row > score) {
    score = player.row;
    scoreText.textContent = `점수: ${score}`;
    targetCameraRow = score;
    ensureLanesUpTo(score + ROWS_VISIBLE + 8);
  }
}

startBtn.addEventListener("click", startGame);
restartBtn.addEventListener("click", startGame);

const dirMap = {
  up: [0, 1],
  down: [0, -1],
  left: [-1, 0],
  right: [1, 0]
};

dpadButtons.forEach((btn) => {
  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const dir = btn.dataset.dir;
    if (dir && dirMap[dir]) {
      tryMove(dirMap[dir][0], dirMap[dir][1]);
    }
  });
});

window.addEventListener("keydown", (e) => {
  if (gameState !== "playing" && (e.key === "Enter" || e.key === " ")) {
    e.preventDefault();
    startGame();
    return;
  }

  switch (e.key) {
    case "ArrowUp":
    case "w":
    case "W":
      e.preventDefault();
      tryMove(0, 1);
      break;
    case "ArrowDown":
    case "s":
    case "S":
      e.preventDefault();
      tryMove(0, -1);
      break;
    case "ArrowLeft":
    case "a":
    case "A":
      e.preventDefault();
      tryMove(-1, 0);
      break;
    case "ArrowRight":
    case "d":
    case "D":
      e.preventDefault();
      tryMove(1, 0);
      break;
  }
});

let touchStartX = 0;
let touchStartY = 0;
const SWIPE_THRESHOLD = 24;

canvas.addEventListener("touchstart", (e) => {
  if (e.touches.length > 0) {
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  }
}, { passive: true });

canvas.addEventListener("touchend", (e) => {
  if (gameState !== "playing" || e.changedTouches.length === 0) return;
  const dx = e.changedTouches[0].clientX - touchStartX;
  const dy = e.changedTouches[0].clientY - touchStartY;

  if (Math.abs(dx) < SWIPE_THRESHOLD && Math.abs(dy) < SWIPE_THRESHOLD) {
    tryMove(0, 1);
    return;
  }

  if (Math.abs(dx) > Math.abs(dy)) {
    tryMove(dx > 0 ? 1 : -1, 0);
  } else {
    tryMove(0, dy < 0 ? 1 : -1);
  }
}, { passive: true });

function rowToScreenY(row) {
  const anchorY = (ROWS_VISIBLE - 3) * TILE_SIZE;
  return anchorY - (row - cameraRow) * TILE_SIZE;
}

function updateLanes(dtSec) {
  const minX = -WRAP_MARGIN;
  const maxX = COLS + WRAP_MARGIN;
  const totalSpan = maxX - minX;

  for (const lane of lanes.values()) {
    if (lane.type !== "road" && lane.type !== "river") continue;
    for (const item of lane.items) {
      item.x += lane.speed * dtSec;
      if (lane.dir > 0 && item.x > maxX) {
        item.x -= totalSpan;
      } else if (lane.dir < 0 && item.x + item.w < minX) {
        item.x += totalSpan;
      }
    }
  }
}

function updatePlayerAndCollisions(dt, dtSec) {
  if (player.jumping) {
    player.jumpProgress += dt / player.jumpDuration;
    if (player.jumpProgress >= 1) {
      player.jumping = false;
      player.jumpProgress = 0;
    }
  }

  const t = player.jumping ? Math.min(player.jumpProgress, 1) : 1;
  const currentCol = player.jumping
    ? player.fromCol + (player.col - player.fromCol) * t
    : player.col;
  const currentRow = player.jumping
    ? player.fromRow + (player.row - player.fromRow) * t
    : player.row;

  const nearestRow = Math.round(currentRow);
  const lane = lanes.get(nearestRow);
  if (!lane) return;

  if (lane.type === "road" && Math.abs(currentRow - lane.row) < 0.35) {
    const playerLeft = currentCol + 0.22;
    const playerRight = currentCol + 0.78;
    for (const car of lane.items) {
      const carLeft = car.x + 0.08;
      const carRight = car.x + car.w - 0.08;
      if (playerRight > carLeft && playerLeft < carRight) {
        triggerGameOver("자동차에 부딪혔습니다!");
        return;
      }
    }
  }

  if (!player.jumping && lane.type === "river") {
    const playerCenter = player.col + 0.5;
    let onLog = false;

    for (const log of lane.items) {
      if (playerCenter >= log.x - 0.12 && playerCenter <= log.x + log.w + 0.12) {
        onLog = true;
        break;
      }
    }

    if (!onLog) {
      triggerGameOver("강물에 빠졌습니다!");
      return;
    }

    player.col += lane.speed * dtSec;

    if (player.col < -0.35 || player.col > COLS - 0.65) {
      triggerGameOver("화면 밖으로 밀려났습니다!");
      return;
    }
  }
}

function drawRoundedRect(x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.rect(x, y, w, h);
  }
}

function drawLane(lane, now) {
  const y = rowToScreenY(lane.row);
  if (y > canvas.height + TILE_SIZE || y < -TILE_SIZE * 2) return;

  for (let c = 0; c < COLS; c++) {
    const x = c * TILE_SIZE;
    const isAlt = (c + lane.row) % 2 === 0;

    if (lane.type === "grass") {
      ctx.fillStyle = isAlt ? "#58c958" : "#4eb84e";
      ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

      if ((c * 7 + lane.row * 13) % 5 === 0 && (!lane.trees || !lane.trees.has(c))) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
        ctx.fillRect(x + 12, y + 26, 4, 7);
        ctx.fillRect(x + 18, y + 24, 4, 9);
      }
    } else if (lane.type === "road") {
      ctx.fillStyle = isAlt ? "#565c68" : "#4e5460";
      ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

      ctx.fillStyle = "rgba(255, 255, 255, 0.32)";
      ctx.fillRect(x + 9, y + TILE_SIZE / 2 - 1.5, TILE_SIZE - 18, 3);
    } else if (lane.type === "river") {
      ctx.fillStyle = isAlt ? "#3898ff" : "#2f89eb";
      ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

      const waveOffset = Math.sin(now * 0.003 + c + lane.row) * 3;
      ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
      drawRoundedRect(x + 9 + waveOffset, y + 13, 14, 3, 2);
      ctx.fill();
      drawRoundedRect(x + 19 - waveOffset, y + 28, 12, 3, 2);
      ctx.fill();
    }
  }

  if (lane.type === "grass" && lane.trees) {
    for (const c of lane.trees) {
      const cx = c * TILE_SIZE + TILE_SIZE / 2;
      const baseY = y + TILE_SIZE;

      ctx.fillStyle = "rgba(0, 0, 0, 0.2)";
      ctx.beginPath();
      ctx.ellipse(cx, baseY - 6, 13, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#7a4b2a";
      drawRoundedRect(cx - 4, baseY - 16, 8, 11, 2);
      ctx.fill();

      ctx.fillStyle = "#247a37";
      ctx.beginPath();
      ctx.moveTo(cx, baseY - 34);
      ctx.lineTo(cx - 15, baseY - 14);
      ctx.lineTo(cx + 15, baseY - 14);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#2f9e44";
      ctx.beginPath();
      ctx.moveTo(cx, baseY - 41);
      ctx.lineTo(cx - 11, baseY - 24);
      ctx.lineTo(cx + 11, baseY - 24);
      ctx.closePath();
      ctx.fill();
    }
  }

  if (lane.type === "river") {
    for (const log of lane.items) {
      const lx = log.x * TILE_SIZE;
      const lw = log.w * TILE_SIZE;
      const lh = TILE_SIZE * 0.72;
      const ly = y + (TILE_SIZE - lh) / 2;

      ctx.fillStyle = "rgba(0, 0, 0, 0.18)";
      drawRoundedRect(lx + 2, ly + 4, lw, lh, 10);
      ctx.fill();

      ctx.fillStyle = "#8d5524";
      drawRoundedRect(lx, ly, lw, lh, 10);
      ctx.fill();

      ctx.fillStyle = "#a66a38";
      drawRoundedRect(lx + 5, ly + 4, lw - 10, lh * 0.35, 6);
      ctx.fill();

      ctx.fillStyle = "#6f3f17";
      drawRoundedRect(lx + 12, ly + lh * 0.62, lw * 0.28, 3, 2);
      ctx.fill();

      ctx.strokeStyle = "#5c3310";
      ctx.lineWidth = 2;
      drawRoundedRect(lx, ly, lw, lh, 10);
      ctx.stroke();
    }
  }

  if (lane.type === "road") {
    for (const car of lane.items) {
      const cx = car.x * TILE_SIZE;
      const cw = car.w * TILE_SIZE;
      const ch = TILE_SIZE * 0.68;
      const cy = y + (TILE_SIZE - ch) / 2;

      // 그림자
      ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
      drawRoundedRect(cx + 2, cy + 4, cw, ch, 8);
      ctx.fill();

      // 바퀴
      ctx.fillStyle = "#22262e";
      drawRoundedRect(cx + 6, cy - 2, 10, 4, 2);
      ctx.fill();
      drawRoundedRect(cx + cw - 16, cy - 2, 10, 4, 2);
      ctx.fill();
      drawRoundedRect(cx + 6, cy + ch - 2, 10, 4, 2);
      ctx.fill();
      drawRoundedRect(cx + cw - 16, cy + ch - 2, 10, 4, 2);
      ctx.fill();

      // 차체
      ctx.fillStyle = car.color;
      drawRoundedRect(cx, cy, cw, ch, 8);
      ctx.fill();

      // 지붕 및 앞유리
      ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
      drawRoundedRect(cx + cw * 0.22, cy + 4, cw * 0.46, ch - 8, 5);
      ctx.fill();

      ctx.fillStyle = "#d8f3ff";
      const winW = cw * 0.24;
      const winX = lane.dir > 0 ? cx + cw - winW - 7 : cx + 7;
      drawRoundedRect(winX, cy + 5, winW, ch - 10, 4);
      ctx.fill();

      // 전조등
      ctx.fillStyle = "#fff3b0";
      const lightX = lane.dir > 0 ? cx + cw - 4 : cx + 1;
      ctx.fillRect(lightX, cy + 5, 3, 5);
      ctx.fillRect(lightX, cy + ch - 10, 3, 5);
    }
  }
}

function drawPlayer() {
  let currentCol = player.col;
  let currentRow = player.row;
  let jumpHeight = 0;

  if (player.jumping) {
    const t = Math.min(player.jumpProgress, 1);
    currentCol = player.fromCol + (player.col - player.fromCol) * t;
    currentRow = player.fromRow + (player.row - player.fromRow) * t;
    jumpHeight = Math.sin(t * Math.PI) * 12;
  }

  const centerX = currentCol * TILE_SIZE + TILE_SIZE / 2;
  const centerY = rowToScreenY(currentRow) + TILE_SIZE / 2;
  const size = TILE_SIZE * 0.68;

  // 그림자
  ctx.fillStyle = "rgba(0, 0, 0, 0.26)";
  ctx.beginPath();
  ctx.ellipse(centerX, centerY + size * 0.42, size * 0.45, size * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();

  const scale = 1 + (jumpHeight / 40);
  const drawSize = size * scale;
  const px = centerX - drawSize / 2;
  const py = centerY - drawSize / 2 - jumpHeight;

  // 둥근 몸통
  ctx.fillStyle = "#ffdf3f";
  drawRoundedRect(px, py, drawSize, drawSize, 9 * scale);
  ctx.fill();

  ctx.strokeStyle = "#d99b00";
  ctx.lineWidth = 2;
  drawRoundedRect(px, py, drawSize, drawSize, 9 * scale);
  ctx.stroke();

  // 벼슬
  ctx.fillStyle = "#ff6b6b";
  drawRoundedRect(centerX - 4 * scale, py - 4 * scale, 8 * scale, 5 * scale, 3 * scale);
  ctx.fill();

  // 볼 터치
  ctx.fillStyle = "rgba(255, 107, 107, 0.45)";
  ctx.beginPath();
  ctx.arc(centerX - 8 * scale, centerY + 2 * scale - jumpHeight, 3 * scale, 0, Math.PI * 2);
  ctx.arc(centerX + 8 * scale, centerY + 2 * scale - jumpHeight, 3 * scale, 0, Math.PI * 2);
  ctx.fill();

  // 눈과 반짝임
  ctx.fillStyle = "#222222";
  ctx.beginPath();
  ctx.arc(centerX - 5 * scale, centerY - 4 * scale - jumpHeight, 2.5 * scale, 0, Math.PI * 2);
  ctx.arc(centerX + 5 * scale, centerY - 4 * scale - jumpHeight, 2.5 * scale, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(centerX - 5.8 * scale, centerY - 4.8 * scale - jumpHeight, 0.9 * scale, 0, Math.PI * 2);
  ctx.arc(centerX + 4.2 * scale, centerY - 4.8 * scale - jumpHeight, 0.9 * scale, 0, Math.PI * 2);
  ctx.fill();

  // 부리
  ctx.fillStyle = "#ff922b";
  drawRoundedRect(centerX - 3 * scale, centerY - 1 * scale - jumpHeight, 6 * scale, 4 * scale, 2 * scale);
  ctx.fill();
}

let lastTime = performance.now();

function loop(now) {
  const dt = Math.min(now - lastTime, 50);
  const dtSec = dt / 1000;
  lastTime = now;

  if (gameState !== "gameover") {
    updateLanes(dtSec);
  }

  if (gameState === "playing") {
    updatePlayerAndCollisions(dt, dtSec);
  }

  cameraRow += (targetCameraRow - cameraRow) * Math.min(1, dt * 0.01);

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const startRow = Math.floor(cameraRow) - 4;
  const endRow = Math.ceil(cameraRow) + ROWS_VISIBLE + 2;
  for (let r = startRow; r <= endRow; r++) {
    const lane = lanes.get(r);
    if (lane) drawLane(lane, now);
  }

  drawPlayer();

  requestAnimationFrame(loop);
}

initWorld();
requestAnimationFrame(loop);
