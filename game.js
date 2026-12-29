// --- Canvas & Context Setup ---
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const CANVAS_WIDTH = 960;
const CANVAS_HEIGHT = 540;
canvas.width = CANVAS_WIDTH;
canvas.height = CANVAS_HEIGHT;

// --- DOM Elements ---
const scoreDisplay = document.getElementById("scoreDisplay");
const healthDisplay = document.getElementById("healthDisplay");
const healthBarFill = document.getElementById("healthBarFill");
const waveDisplay = document.getElementById("waveDisplay");
const enemiesDisplay = document.getElementById("enemiesDisplay");
const ammoDisplay = document.getElementById("ammoDisplay");
const timerDisplay = document.getElementById("timerDisplay");
const startOverlay = document.getElementById("startOverlay");
const gameOverOverlay = document.getElementById("gameOverOverlay");
const gameOverTitle = document.getElementById("gameOverTitle");
const winOverlay = document.getElementById("winOverlay");
const winScore = document.getElementById("winScore");
const finalScore = document.getElementById("finalScore");
const startBtn = document.getElementById("startBtn");
const restartBtn = document.getElementById("restartBtn");
const winRestartBtn = document.getElementById("winRestartBtn");
const gameOverMenuBtn = document.getElementById("gameOverMenuBtn");
const winMenuBtn = document.getElementById("winMenuBtn");

// --- Game State ---
let gameState = "menu"; // "menu" | "playing" | "gameover" | "win"
let lastTime = 0;
let score = 0;
let night = 1;
let survivalTime = 0;
let spawnTimer = 0;
let waveBannerTimer = 0;
let waveEnemiesToSpawn = 4; // Easy Wave 1 tutorial quota
let waveBreakTimer = 0;
let waveDropsRemaining = 3; // Strict supply drop limit per wave (Wave 2+)
const WAVE_BREAK_DURATION = 4.0; // Seconds break between waves
const REQUIRED_WAVES = 3;
let extractionActive = false;
let extractionTimer = 25;
const extractionZone = { x: 805, y: 210, radius: 46 };
// Interactive environmental switch (toggles outpost floodlight + light barrier)
const powerSwitch = {
  x: 345,
  y: 252,
  radius: 18,
  active: false,
  toggleCooldown: 0,
  pulseCooldown: 0,
  promptVisible: false,
  barrier: { x1: 365, y1: 120, x2: 365, y2: 260 },
};
const tutorial = {
  moved: false,
  shot: false,
  defeatedAlien: false,
};

// --- Input State ---
const keys = {};
const mouse = { x: CANVAS_WIDTH / 2, y: CANVAS_HEIGHT / 2, down: false };
let shootCooldown = 0;
let muzzleFlash = 0;
const FIRE_RATE = 0.16; // Seconds between shots

// --- Entities ---
const player = {
  x: CANVAS_WIDTH / 2,
  y: CANVAS_HEIGHT / 2,
  vx: 0,
  vy: 0,
  radius: 15,
  speed: 260,
  accel: 1800,
  friction: 1400,
  hp: 100,
  maxHp: 100,
  ammo: 30,
  maxAmmo: 30,
  angle: 0,
  isMoving: false,
  walkTime: 0,
  hitFlash: 0,
};

let bullets = [];
let aliens = [];
let particles = [];
let deathEffects = [];
let pickups = [];
let screenFlash = { alpha: 0, color: "#ff5c7a" };
let screenShake = 0;
const MAX_PARTICLES = 120;

// --- Web Audio API Sound Engine (no external files required) ---
let audioCtx = null;
let ambienceNode = null;

function ensureAudio() {
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    audioCtx = new AudioContext();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function startNightAmbience() {
  const ctxAudio = ensureAudio();
  if (!ctxAudio || ambienceNode) return;
  try {
    const osc = ctxAudio.createOscillator();
    const lfo = ctxAudio.createOscillator();
    const lfoGain = ctxAudio.createGain();
    const gain = ctxAudio.createGain();

    osc.type = "triangle";
    osc.frequency.value = 54; // Low eerie night drone
    lfo.frequency.value = 0.18;
    lfoGain.gain.value = 6;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.value = 0.035;
    osc.connect(gain);
    gain.connect(ctxAudio.destination);

    osc.start();
    lfo.start();
    ambienceNode = { osc, lfo, gain };
  } catch (_) {}
}

function playShootSound() {
  const ctxAudio = ensureAudio();
  if (!ctxAudio) return;
  try {
    const osc = ctxAudio.createOscillator();
    const gain = ctxAudio.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(680, ctxAudio.currentTime);
    osc.frequency.exponentialRampToValueAtTime(160, ctxAudio.currentTime + 0.09);
    gain.gain.setValueAtTime(0.08, ctxAudio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctxAudio.currentTime + 0.09);
    osc.connect(gain);
    gain.connect(ctxAudio.destination);
    osc.start();
    osc.stop(ctxAudio.currentTime + 0.1);
  } catch (_) {}
}

function playAlienAttackSound() {
  const ctxAudio = ensureAudio();
  if (!ctxAudio) return;
  try {
    const osc = ctxAudio.createOscillator();
    const gain = ctxAudio.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(140, ctxAudio.currentTime);
    osc.frequency.exponentialRampToValueAtTime(55, ctxAudio.currentTime + 0.16);
    gain.gain.setValueAtTime(0.11, ctxAudio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctxAudio.currentTime + 0.17);
    osc.connect(gain);
    gain.connect(ctxAudio.destination);
    osc.start();
    osc.stop(ctxAudio.currentTime + 0.18);
  } catch (_) {}
}

function playExplosionSound() {
  const ctxAudio = ensureAudio();
  if (!ctxAudio) return;
  try {
    const osc = ctxAudio.createOscillator();
    const gain = ctxAudio.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(180, ctxAudio.currentTime);
    osc.frequency.exponentialRampToValueAtTime(38, ctxAudio.currentTime + 0.22);
    gain.gain.setValueAtTime(0.09, ctxAudio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctxAudio.currentTime + 0.23);
    osc.connect(gain);
    gain.connect(ctxAudio.destination);
    osc.start();
    osc.stop(ctxAudio.currentTime + 0.24);
  } catch (_) {}
}

function playVictoryMusic() {
  const ctxAudio = ensureAudio();
  if (!ctxAudio) return;
  const notes = [392.0, 493.88, 587.33, 783.99]; // G4, B4, D5, G5
  notes.forEach((freq, i) => {
    try {
      const start = ctxAudio.currentTime + i * 0.14;
      const osc = ctxAudio.createOscillator();
      const gain = ctxAudio.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.1, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
      osc.connect(gain);
      gain.connect(ctxAudio.destination);
      osc.start(start);
      osc.stop(start + 0.58);
    } catch (_) {}
  });
}

function triggerScreenFlash(color, alpha = 0.28) {
  screenFlash.color = color;
  screenFlash.alpha = Math.max(screenFlash.alpha, alpha);
}
const stars = createStars(110);
const craters = createCraters(14);
const rocks = createRocks();
const alienTrees = createAlienTrees();
const fogWisps = createFogWisps(8);
const spores = createSpores(35);

// Abandoned outpost structure (single-screen landmark)
const structure = {
  x: 150,
  y: 120,
  w: 190,
  h: 120,
  beaconX: 315,
  beaconY: 142,
};

function createStars(count) {
  const list = [];
  for (let i = 0; i < count; i++) {
    list.push({
      x: Math.random() * CANVAS_WIDTH,
      y: Math.random() * CANVAS_HEIGHT,
      size: Math.random() * 1.8 + 0.4,
      alpha: Math.random() * 0.65 + 0.2,
      twinkleSpeed: Math.random() * 2 + 1,
    });
  }
  return list;
}

function createCraters(count) {
  const list = [];
  for (let i = 0; i < count; i++) {
    list.push({
      x: 50 + Math.random() * (CANVAS_WIDTH - 100),
      y: 60 + Math.random() * (CANVAS_HEIGHT - 120),
      rx: 22 + Math.random() * 38,
      ry: 12 + Math.random() * 20,
      rot: Math.random() * Math.PI,
    });
  }
  return list;
}

function createRocks() {
  return [
    { x: 95, y: 390, r: 24, angle: 0.4, shade: "#1d2638" },
    { x: 128, y: 412, r: 15, angle: 1.2, shade: "#172030" },
    { x: 430, y: 95, r: 20, angle: 0.8, shade: "#1b2436" },
    { x: 640, y: 455, r: 26, angle: 2.1, shade: "#1c2536" },
    { x: 678, y: 468, r: 14, angle: 0.2, shade: "#151e2e" },
    { x: 845, y: 290, r: 22, angle: 1.7, shade: "#1a2334" },
    { x: 760, y: 120, r: 18, angle: 2.6, shade: "#1d2739" },
    { x: 355, y: 445, r: 19, angle: 0.9, shade: "#192233" },
  ];
}

function createAlienTrees() {
  return [
    { x: 68, y: 170, trunkH: 48, canopyR: 28, glow: "#3be8b0", swayOffset: 0.2 },
    { x: 88, y: 260, trunkH: 40, canopyR: 22, glow: "#4ecdc4", swayOffset: 1.5 },
    { x: 520, y: 82, trunkH: 44, canopyR: 24, glow: "#3be8b0", swayOffset: 2.4 },
    { x: 875, y: 130, trunkH: 52, canopyR: 30, glow: "#7b6dff", swayOffset: 0.9 },
    { x: 895, y: 415, trunkH: 46, canopyR: 26, glow: "#3be8b0", swayOffset: 3.1 },
    { x: 810, y: 455, trunkH: 38, canopyR: 21, glow: "#7b6dff", swayOffset: 1.9 },
    { x: 240, y: 475, trunkH: 42, canopyR: 25, glow: "#4ecdc4", swayOffset: 0.6 },
    { x: 560, y: 480, trunkH: 36, canopyR: 20, glow: "#3be8b0", swayOffset: 2.8 },
  ];
}

function createFogWisps(count) {
  const list = [];
  for (let i = 0; i < count; i++) {
    list.push({
      x: Math.random() * CANVAS_WIDTH,
      y: Math.random() * CANVAS_HEIGHT,
      rx: 140 + Math.random() * 140,
      ry: 45 + Math.random() * 45,
      speed: 8 + Math.random() * 14,
      alpha: 0.04 + Math.random() * 0.045,
    });
  }
  return list;
}

function createSpores(count) {
  const list = [];
  for (let i = 0; i < count; i++) {
    list.push({
      x: Math.random() * CANVAS_WIDTH,
      y: Math.random() * CANVAS_HEIGHT,
      size: 1 + Math.random() * 2,
      vy: -6 - Math.random() * 12,
      vx: (Math.random() - 0.5) * 10,
      phase: Math.random() * Math.PI * 2,
      color: Math.random() > 0.35 ? "#6ef2c5" : "#9c8cff",
    });
  }
  return list;
}

// --- Event Listeners ---
window.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
    e.preventDefault();
  }
  keys[key] = true;
});

window.addEventListener("keyup", (e) => {
  keys[e.key.toLowerCase()] = false;
});

// Clear stuck keys if the browser tab loses focus
window.addEventListener("blur", () => {
  for (const key in keys) {
    keys[key] = false;
  }
});

canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  const scaleX = CANVAS_WIDTH / rect.width;
  const scaleY = CANVAS_HEIGHT / rect.height;
  mouse.x = (e.clientX - rect.left) * scaleX;
  mouse.y = (e.clientY - rect.top) * scaleY;
});

canvas.addEventListener("mousedown", () => {
  mouse.down = true;
  if (gameState === "playing" && shootCooldown <= 0) {
    fireBullet();
  }
});

window.addEventListener("mouseup", () => {
  mouse.down = false;
});

startBtn.addEventListener("click", startGame);
restartBtn.addEventListener("click", startGame);
winRestartBtn.addEventListener("click", startGame);
gameOverMenuBtn.addEventListener("click", returnToMenu);
winMenuBtn.addEventListener("click", returnToMenu);

// --- Core Controls ---
function startGame() {
  score = 0;
  night = 1;
  survivalTime = 0;
  spawnTimer = 0;
  waveBannerTimer = 2.2;
  waveEnemiesToSpawn = 4;
  waveBreakTimer = 0;
  waveDropsRemaining = 4;
  player.maxAmmo = 30;
  extractionActive = false;
  extractionTimer = 25;
  powerSwitch.active = false;
  powerSwitch.toggleCooldown = 0;
  powerSwitch.pulseCooldown = 0;
  powerSwitch.promptVisible = false;
  tutorial.moved = false;
  tutorial.shot = false;
  tutorial.defeatedAlien = false;
  player.x = CANVAS_WIDTH / 2;
  player.y = CANVAS_HEIGHT / 2;
  player.vx = 0;
  player.vy = 0;
  player.hp = player.maxHp;
  player.ammo = player.maxAmmo;
  player.hitFlash = 0;
  bullets = [];
  aliens = [];
  particles = [];
  deathEffects = [];
  pickups = [];
  shootCooldown = 0;
  muzzleFlash = 0;
  screenFlash.alpha = 0;
  screenShake = 0;
  startNightAmbience();
  gameState = "playing";
  startOverlay.classList.add("hidden");
  gameOverOverlay.classList.add("hidden");
  winOverlay.classList.add("hidden");
  gameOverTitle.textContent = "YOU FELL TO THE NIGHT";
  updateHud();
}

function endGame(reason = "YOU FELL TO THE NIGHT") {
  gameState = "gameover";
  gameOverTitle.textContent = reason;
  finalScore.textContent = `Score: ${score}  |  Wave Reached: ${night}`;
  gameOverOverlay.classList.remove("hidden");
}

function winGame() {
  gameState = "win";
  playVictoryMusic();
  triggerScreenFlash("#6ef2c5", 0.35);
  winScore.textContent = `Score: ${score}  |  Time: ${formatTime(survivalTime)}  |  HP Left: ${Math.max(0, Math.ceil(player.hp))}`;
  winOverlay.classList.remove("hidden");
}

function returnToMenu() {
  gameState = "menu";
  gameOverOverlay.classList.add("hidden");
  winOverlay.classList.add("hidden");
  startOverlay.classList.remove("hidden");
}

function formatTime(totalSeconds) {
  const secs = Math.floor(totalSeconds);
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function updateHud() {
  const hp = Math.max(0, Math.ceil(player.hp));
  const pct = Math.max(0, Math.min(100, (player.hp / player.maxHp) * 100));
  const remaining = waveEnemiesToSpawn + aliens.length;
  scoreDisplay.textContent = `SCORE: ${score}`;
  healthDisplay.textContent = `HP: ${hp}`;
  ammoDisplay.textContent = `AMMO: ${player.ammo}/${player.maxAmmo}`;
  ammoDisplay.style.color = player.ammo <= 5 ? "#ff5c7a" : "#b7c9e2";
  timerDisplay.textContent = `TIME: ${formatTime(survivalTime)}`;
  waveDisplay.textContent = `WAVE: ${night}`;
  enemiesDisplay.textContent = extractionActive ? "EXTRACT" : waveBreakTimer > 0 ? "BREAK" : `LEFT: ${remaining}`;

  healthBarFill.style.width = `${pct}%`;
  if (pct > 50) {
    healthBarFill.style.background = "linear-gradient(90deg, #3be8b0, #6ef2c5)";
  } else if (pct > 25) {
    healthBarFill.style.background = "linear-gradient(90deg, #f4a261, #ffd166)";
  } else {
    healthBarFill.style.background = "linear-gradient(90deg, #d93b5a, #ff5c7a)";
  }
}

function fireBullet() {
  if (player.ammo <= 0) {
    shootCooldown = 0.22;
    return;
  }
  player.ammo -= 1;
  tutorial.shot = true;
  updateHud();
  const angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
  const speed = 600;
  bullets.push({
    x: player.x + Math.cos(angle) * (player.radius + 9),
    y: player.y + Math.sin(angle) * (player.radius + 9),
    prevX: player.x + Math.cos(angle) * (player.radius + 9),
    prevY: player.y + Math.sin(angle) * (player.radius + 9),
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius: 4.5,
    damage: 10,
    life: 1.4,
  });
  shootCooldown = FIRE_RATE;
  muzzleFlash = 0.08;
  playShootSound();
}

function spawnAlien() {
  const edge = Math.floor(Math.random() * 4);
  let x, y;
  const margin = 34;

  if (edge === 0) {
    x = Math.random() * CANVAS_WIDTH;
    y = -margin;
  } else if (edge === 1) {
    x = CANVAS_WIDTH + margin;
    y = Math.random() * CANVAS_HEIGHT;
  } else if (edge === 2) {
    x = Math.random() * CANVAS_WIDTH;
    y = CANVAS_HEIGHT + margin;
  } else {
    x = -margin;
    y = Math.random() * CANVAS_HEIGHT;
  }

  // Wave 1 tutorial: only spawn slower, beginner-friendly Stalkers
  const roll = Math.random();
  let type = "stalker";
  if (night >= 2) {
    if (roll > 0.72) {
      type = "brute";
    } else if (roll > 0.42) {
      type = "drone";
    }
  }

  const baseStats = {
    stalker: {
      radius: 14,
      hp: night === 1 ? 10 : 20,
      speed: night === 1 ? 62 : 95 + night * 10,
      damage: night === 1 ? 10 : 15,
      score: 10,
      color: "#ff4c78",
      glow: "#ff4c78",
    },
    drone: {
      radius: 16,
      hp: 30,
      speed: 78 + night * 8,
      damage: 18,
      score: 15,
      color: "#a86bff",
      glow: "#c59bff",
    },
    brute: {
      radius: 22,
      hp: 65 + night * 5,
      speed: 48 + night * 5,
      damage: 28,
      score: 25,
      color: "#ff9b42",
      glow: "#ffbe73",
    },
  };

  const s = baseStats[type];
  aliens.push({
    type,
    x,
    y,
    radius: s.radius,
    hp: s.hp,
    maxHp: s.hp,
    speed: s.speed + Math.random() * 16,
    damage: s.damage,
    scoreValue: s.score,
    color: s.color,
    glow: s.glow,
    angle: 0,
    pulseOffset: Math.random() * Math.PI * 2,
    hitFlash: 0,
    attackCooldown: 0,
    orbitDir: Math.random() > 0.5 ? 1 : -1,
  });
}

function spawnBurst(x, y, color, count = 8) {
  const allowed = Math.min(count, Math.max(0, MAX_PARTICLES - particles.length));
  for (let i = 0; i < allowed; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 50 + Math.random() * 140;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: Math.random() * 3 + 1.5,
      color,
      life: 0.4 + Math.random() * 0.25,
      maxLife: 0.65,
    });
  }
}

// --- Update Step ---
function update(dt) {
  // Drift atmospheric fog & spores even on the title screen
  for (const w of fogWisps) {
    w.x += w.speed * dt;
    if (w.x - w.rx > CANVAS_WIDTH) {
      w.x = -w.rx;
    }
  }
  for (const s of spores) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (s.y < -10) {
      s.y = CANVAS_HEIGHT + 10;
      s.x = Math.random() * CANVAS_WIDTH;
    }
    if (s.x < -10) s.x = CANVAS_WIDTH + 10;
    if (s.x > CANVAS_WIDTH + 10) s.x = -10;
  }

  if (gameState !== "playing") return;

  // Interactive outpost power switch (toggleable ON/OFF from Wave 2+)
  if (night >= 2) {
    if (powerSwitch.toggleCooldown > 0) {
      powerSwitch.toggleCooldown = Math.max(0, powerSwitch.toggleCooldown - dt);
    }
    const distToSwitch = Math.hypot(player.x - powerSwitch.x, player.y - powerSwitch.y);
    powerSwitch.promptVisible = distToSwitch < 75;
    if (distToSwitch < 52 && keys["e"] && powerSwitch.toggleCooldown <= 0) {
      powerSwitch.active = !powerSwitch.active;
      powerSwitch.toggleCooldown = 0.45;
      spawnBurst(powerSwitch.x, powerSwitch.y, powerSwitch.active ? "#7afcff" : "#ffd166", 14);
      if (powerSwitch.active) {
        deathEffects.push({
          x: powerSwitch.x,
          y: powerSwitch.y,
          radius: 18,
          maxRadius: 195,
          color: "#7afcff",
          life: 0.45,
          maxLife: 0.45,
        });
      }
    }
    if (powerSwitch.active) {
      powerSwitch.pulseCooldown -= dt;
      const b = powerSwitch.barrier;
      if (powerSwitch.pulseCooldown <= 0) {
        powerSwitch.pulseCooldown = 0.35;
        for (const a of aliens) {
          // Slow aliens in the floodlight zone
          if (Math.hypot(a.x - powerSwitch.x, a.y - powerSwitch.y) < 165) {
            a.speed = Math.max(36, a.speed * 0.96);
          }
          // Light barrier hazard damages & knocks back aliens touching the beam
          if (Math.abs(a.x - b.x1) < a.radius + 8 && a.y >= b.y1 - 8 && a.y <= b.y2 + 8) {
            a.hp -= 12;
            a.hitFlash = 1;
            a.x += a.x < b.x1 ? -14 : 14;
            spawnBurst(a.x, a.y, "#7afcff", 6);
          }
        }
      }
    }
  } else {
    powerSwitch.promptVisible = false;
  }

  // Player smooth movement with acceleration, deceleration & diagonal normalization
  let inputX = 0;
  let inputY = 0;
  if (keys["w"] || keys["arrowup"]) inputY -= 1;
  if (keys["s"] || keys["arrowdown"]) inputY += 1;
  if (keys["a"] || keys["arrowleft"]) inputX -= 1;
  if (keys["d"] || keys["arrowright"]) inputX += 1;

  if (inputX !== 0 || inputY !== 0) {
    const len = Math.hypot(inputX, inputY);
    const dirX = inputX / len;
    const dirY = inputY / len;
    player.vx += dirX * player.accel * dt;
    player.vy += dirY * player.accel * dt;

    // Clamp max speed
    const currentSpeed = Math.hypot(player.vx, player.vy);
    if (currentSpeed > player.speed) {
      player.vx = (player.vx / currentSpeed) * player.speed;
      player.vy = (player.vy / currentSpeed) * player.speed;
    }
  } else {
    // Apply smooth friction when no movement key is held
    const currentSpeed = Math.hypot(player.vx, player.vy);
    const drop = player.friction * dt;
    if (currentSpeed <= drop) {
      player.vx = 0;
      player.vy = 0;
    } else {
      const scale = (currentSpeed - drop) / currentSpeed;
      player.vx *= scale;
      player.vy *= scale;
    }
  }

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  const speedNow = Math.hypot(player.vx, player.vy);
  player.isMoving = speedNow > 12;
  if (player.isMoving) {
    tutorial.moved = true;
    player.walkTime += dt * (6 + (speedNow / player.speed) * 6);
  }

  if (player.hitFlash > 0) {
    player.hitFlash = Math.max(0, player.hitFlash - dt * 3);
  }

  // Resolve collision with rocks (circle vs circle)
  for (const rock of rocks) {
    const rx = player.x - rock.x;
    const ry = player.y - rock.y;
    const dist = Math.hypot(rx, ry);
    const minDist = player.radius + rock.r * 0.85;
    if (dist > 0 && dist < minDist) {
      const push = minDist - dist;
      player.x += (rx / dist) * push;
      player.y += (ry / dist) * push;
    }
  }

  // Resolve collision with abandoned structure (circle vs rect)
  const closestX = Math.max(structure.x, Math.min(player.x, structure.x + structure.w));
  const closestY = Math.max(structure.y, Math.min(player.y, structure.y + structure.h));
  const sx = player.x - closestX;
  const sy = player.y - closestY;
  const sDist = Math.hypot(sx, sy);
  if (sDist > 0 && sDist < player.radius) {
    const push = player.radius - sDist;
    player.x += (sx / sDist) * push;
    player.y += (sy / sDist) * push;
  }

  // Keep player inside canvas bounds
  player.x = Math.max(player.radius, Math.min(CANVAS_WIDTH - player.radius, player.x));
  player.y = Math.max(player.radius, Math.min(CANVAS_HEIGHT - player.radius, player.y));
  player.angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);

  // Wave-based survival progression with short breaks between waves
  survivalTime += dt;
  timerDisplay.textContent = `TIME: ${formatTime(survivalTime)}`;
  if (waveBannerTimer > 0) {
    waveBannerTimer = Math.max(0, waveBannerTimer - dt);
  }

  if (extractionActive) {
    extractionTimer -= dt;
    if (extractionTimer <= 0) {
      endGame("EXTRACTION MISSED");
      return;
    }
    // Check if player safely reached the extraction zone
    if (
      Math.hypot(player.x - extractionZone.x, player.y - extractionZone.y) <
      extractionZone.radius
    ) {
      winGame();
      return;
    }
    // Light pressure: occasional alien spawns during extraction
    spawnTimer += dt;
    if (spawnTimer >= 2.2 && aliens.length < 6) {
      spawnTimer = 0;
      spawnAlien();
    }
  } else if (waveBreakTimer > 0) {
    waveBreakTimer -= dt;
    if (waveBreakTimer <= 0) {
      waveBreakTimer = 0;
      night += 1;
      waveEnemiesToSpawn = 5 + night * 3;
      // Strict ammunition & supply limits starting in Level 2+
      if (night >= 2) {
        player.maxAmmo = 20;
        player.ammo = Math.min(player.ammo, player.maxAmmo);
        waveDropsRemaining = 3;
      }
      spawnTimer = 0;
      waveBannerTimer = 2.2;
      updateHud();
    }
  } else if (waveEnemiesToSpawn > 0) {
    const spawnInterval = Math.max(0.45, 1.55 - night * 0.12);
    spawnTimer += dt;
    if (spawnTimer >= spawnInterval) {
      spawnTimer = 0;
      const batchSize = Math.min(waveEnemiesToSpawn, Math.min(3, 1 + Math.floor((night - 1) / 2)));
      for (let i = 0; i < batchSize; i++) {
        spawnAlien();
        waveEnemiesToSpawn -= 1;
      }
      updateHud();
    }
  } else if (aliens.length === 0) {
    if (night >= REQUIRED_WAVES) {
      // Required waves complete -> start extraction countdown!
      extractionActive = true;
      extractionTimer = 25;
      spawnTimer = 0;
      updateHud();
    } else {
      // All aliens in this wave defeated -> start short break
      waveBreakTimer = WAVE_BREAK_DURATION;
      updateHud();
    }
  }

  // Shooting cooldown & hold-to-fire (Mouse or Space)
  if (shootCooldown > 0) {
    shootCooldown = Math.max(0, shootCooldown - dt);
  }
  if (muzzleFlash > 0) {
    muzzleFlash = Math.max(0, muzzleFlash - dt);
  }
  if ((mouse.down || keys[" "]) && shootCooldown <= 0) {
    fireBullet();
  }

  // Update bullets & obstacle collisions
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.prevX = b.x;
    b.prevY = b.y;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;

    let hitObstacle = false;
    // Rock collision
    for (const rock of rocks) {
      if (Math.hypot(b.x - rock.x, b.y - rock.y) < b.radius + rock.r * 0.85) {
        spawnBurst(b.x, b.y, "#9dffde", 5);
        hitObstacle = true;
        break;
      }
    }
    // Structure collision
    if (
      !hitObstacle &&
      b.x > structure.x &&
      b.x < structure.x + structure.w &&
      b.y > structure.y &&
      b.y < structure.y + structure.h
    ) {
      spawnBurst(b.x, b.y, "#ffd166", 5);
      hitObstacle = true;
    }

    if (
      hitObstacle ||
      b.life <= 0 ||
      b.x < -20 ||
      b.x > CANVAS_WIDTH + 20 ||
      b.y < -20 ||
      b.y > CANVAS_HEIGHT + 20
    ) {
      bullets.splice(i, 1);
    }
  }

  // Update aliens & collisions (with basic per-type AI)
  for (let i = aliens.length - 1; i >= 0; i--) {
    const a = aliens[i];
    const toPlayerX = player.x - a.x;
    const toPlayerY = player.y - a.y;
    const dist = Math.hypot(toPlayerX, toPlayerY) || 1;
    const baseAngle = Math.atan2(toPlayerY, toPlayerX);

    if (a.hitFlash > 0) {
      a.hitFlash = Math.max(0, a.hitFlash - dt * 5);
    }
    if (a.attackCooldown > 0) {
      a.attackCooldown = Math.max(0, a.attackCooldown - dt);
    }

    // Target detection & chasing AI
    const detectionRange = night >= 2 ? 999 : 460;
    const targetDetected = dist <= detectionRange;
    let moveAngle = baseAngle;
    if (targetDetected) {
      if (a.type === "drone") {
        // Drone strafes around the player while closing in
        const strafe = dist < 170 ? 0.95 : 0.4;
        moveAngle = baseAngle + strafe * a.orbitDir;
      } else if (a.type === "stalker") {
        // Stalker weaves slightly while rushing directly
        moveAngle = baseAngle + Math.sin(performance.now() * 0.005 + a.pulseOffset) * 0.25;
      }
      a.angle = moveAngle;
      a.x += Math.cos(moveAngle) * a.speed * dt;
      a.y += Math.sin(moveAngle) * a.speed * dt;
    }

    // Environment collision: rocks (circle vs circle)
    for (const rock of rocks) {
      const rx = a.x - rock.x;
      const ry = a.y - rock.y;
      const rDist = Math.hypot(rx, ry);
      const minDist = a.radius + rock.r * 0.85;
      if (rDist > 0 && rDist < minDist) {
        const push = minDist - rDist;
        a.x += (rx / rDist) * push;
        a.y += (ry / rDist) * push;
      }
    }

    // Environment collision: abandoned structure (circle vs rect)
    const acX = Math.max(structure.x, Math.min(a.x, structure.x + structure.w));
    const acY = Math.max(structure.y, Math.min(a.y, structure.y + structure.h));
    const asx = a.x - acX;
    const asy = a.y - acY;
    const asDist = Math.hypot(asx, asy);
    if (asDist > 0 && asDist < a.radius) {
      const push = a.radius - asDist;
      a.x += (asx / asDist) * push;
      a.y += (asy / asDist) * push;
    }

    // Bullet vs alien
    let destroyed = false;
    for (let j = bullets.length - 1; j >= 0; j--) {
      const b = bullets[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) < a.radius + b.radius) {
        bullets.splice(j, 1);
        a.hp -= 10;
        a.hitFlash = 1;
        spawnBurst(b.x, b.y, a.glow, 4);
        if (a.hp <= 0) {
          tutorial.defeatedAlien = true;
          playExplosionSound();
          triggerScreenFlash(a.glow, 0.14);
          screenShake = Math.max(screenShake, 4);
          spawnBurst(a.x, a.y, a.color, 16);
          deathEffects.push({
            x: a.x,
            y: a.y,
            radius: a.radius * 0.6,
            maxRadius: a.radius * 2.8,
            color: a.glow,
            life: 0.35,
            maxLife: 0.35,
          });
          // Strict supply limit: only drop if wave still has allowed drops left
          const dropChance = night >= 2 ? 0.3 : 0.45;
          if (waveDropsRemaining > 0 && Math.random() < dropChance) {
            waveDropsRemaining -= 1;
            const type = player.hp < player.maxHp * 0.65 && Math.random() < 0.55 ? "health" : "ammo";
            pickups.push({
              x: a.x,
              y: a.y,
              type,
              radius: 12,
              life: 16,
              phase: Math.random() * Math.PI * 2,
            });
          }
          score += a.scoreValue;
          destroyed = true;
          updateHud();
        }
        break;
      }
    }
    if (destroyed) {
      aliens.splice(i, 1);
      continue;
    }

    // Alien attack with cooldown & knockback (stays alive until killed)
    if (Math.hypot(a.x - player.x, a.y - player.y) < a.radius + player.radius) {
      if (a.attackCooldown <= 0) {
        player.hp -= a.damage;
        player.hitFlash = 1;
        a.attackCooldown = 0.85;
        playAlienAttackSound();
        triggerScreenFlash("#ff5c7a", 0.3);
        screenShake = Math.max(screenShake, 7);
        spawnBurst(player.x, player.y, "#ff5c7a", 12);
        updateHud();
        if (player.hp <= 0) {
          endGame();
          return;
        }
      }
      // Push alien back slightly after contact so it doesn't overlap the player
      const kx = a.x - player.x;
      const ky = a.y - player.y;
      const kDist = Math.hypot(kx, ky) || 1;
      a.x += (kx / kDist) * 18;
      a.y += (ky / kDist) * 18;
    }
  }

  // Update & collect supply pickups (ammo / health)
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    p.life -= dt;
    if (p.life <= 0) {
      pickups.splice(i, 1);
      continue;
    }
    if (Math.hypot(player.x - p.x, player.y - p.y) < player.radius + p.radius + 4) {
      if (p.type === "ammo") {
        const amount = night >= 2 ? 8 : 12;
        player.ammo = Math.min(player.maxAmmo, player.ammo + amount);
        spawnBurst(p.x, p.y, "#ffd166", 10);
      } else {
        const heal = night >= 2 ? 20 : 25;
        player.hp = Math.min(player.maxHp, player.hp + heal);
        spawnBurst(p.x, p.y, "#6ef2c5", 10);
      }
      updateHud();
      pickups.splice(i, 1);
    }
  }

  // Update death shockwave effects
  for (let i = deathEffects.length - 1; i >= 0; i--) {
    const d = deathEffects[i];
    d.life -= dt;
    const progress = 1 - Math.max(0, d.life / d.maxLife);
    d.radius = d.maxRadius * (0.25 + 0.75 * progress);
    if (d.life <= 0) {
      deathEffects.splice(i, 1);
    }
  }

  // Update screen flash & shake decay
  if (screenFlash.alpha > 0) {
    screenFlash.alpha = Math.max(0, screenFlash.alpha - dt * 1.4);
  }
  if (screenShake > 0) {
    screenShake = Math.max(0, screenShake - dt * 24);
  }

  // Update particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
    }
  }
}

// --- Environment Drawing Helpers ---
function drawAlienGround() {
  // Base dark alien soil gradient
  const groundGrad = ctx.createRadialGradient(
    CANVAS_WIDTH * 0.72,
    CANVAS_HEIGHT * 0.2,
    40,
    CANVAS_WIDTH / 2,
    CANVAS_HEIGHT / 2,
    CANVAS_WIDTH * 0.85
  );
  groundGrad.addColorStop(0, "#101a2e");
  groundGrad.addColorStop(0.55, "#0a111f");
  groundGrad.addColorStop(1, "#050810");
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Subtle ringed moon glow in the upper right corner (ambient night light)
  const moonGlow = ctx.createRadialGradient(840, 68, 12, 840, 68, 220);
  moonGlow.addColorStop(0, "rgba(130, 175, 255, 0.22)");
  moonGlow.addColorStop(0.45, "rgba(75, 110, 180, 0.08)");
  moonGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = moonGlow;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Twinkling stars peeking through thin alien haze
  for (const s of stars) {
    const twinkle = 0.65 + 0.35 * Math.sin(performance.now() * 0.001 * s.twinkleSpeed + s.x);
    ctx.fillStyle = `rgba(195, 220, 255, ${s.alpha * twinkle * 0.55})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
    ctx.fill();
  }

  // Alien craters / basin patches
  for (const c of craters) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = "rgba(4, 7, 14, 0.45)";
    ctx.beginPath();
    ctx.ellipse(0, 0, c.rx, c.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(72, 105, 145, 0.14)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }
}

function drawRock(rock) {
  ctx.save();
  ctx.translate(rock.x, rock.y);

  // Ground shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  ctx.beginPath();
  ctx.ellipse(-4, 7, rock.r * 1.1, rock.r * 0.65, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(rock.angle);

  // Angular alien boulder polygon
  ctx.fillStyle = rock.shade;
  ctx.beginPath();
  const sides = 7;
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const rad = rock.r * (0.78 + ((i * 37) % 10) * 0.032);
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // Moonlight rim highlight
  ctx.strokeStyle = "rgba(130, 175, 225, 0.28)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.restore();
}

function drawAbandonedStructure(timeSec) {
  const { x, y, w, h, beaconX, beaconY } = structure;

  ctx.save();

  // Cast shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.52)";
  ctx.fillRect(x - 10, y + 12, w + 8, h + 6);

  // Concrete / steel foundation pad
  ctx.fillStyle = "#161f2f";
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = "#2b3c56";
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);

  // Ruined inner roof panels
  ctx.fillStyle = "#1d293d";
  ctx.fillRect(x + 12, y + 12, 95, h - 24);
  ctx.fillStyle = "#121a28";
  ctx.fillRect(x + 118, y + 18, 56, h - 36);

  // Broken roof gap revealing dark interior floor
  ctx.fillStyle = "#0a0f18";
  ctx.fillRect(x + 126, y + 32, 38, 42);

  // Diagonal hazard stripes on bay doorway
  ctx.fillStyle = "#b88a28";
  ctx.globalAlpha = 0.65;
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(x + 28 + i * 16, y + h - 8, 9, 8);
  }
  ctx.globalAlpha = 1;

  // Cracked wall lines
  ctx.strokeStyle = "#0b1019";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 42, y + 12);
  ctx.lineTo(x + 54, y + 40);
  ctx.lineTo(x + 46, y + 68);
  ctx.stroke();

  // Subtle moonlight rim on top-right edge
  ctx.strokeStyle = "rgba(140, 185, 255, 0.25)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h);
  ctx.stroke();

  // Pulsing warning beacon on the structure corner
  const pulse = 0.55 + 0.45 * Math.sin(timeSec * 3.5);
  const beaconGlow = ctx.createRadialGradient(beaconX, beaconY, 2, beaconX, beaconY, 85);
  beaconGlow.addColorStop(0, `rgba(255, 110, 72, ${0.5 * pulse})`);
  beaconGlow.addColorStop(0.5, `rgba(255, 90, 55, ${0.14 * pulse})`);
  beaconGlow.addColorStop(1, "rgba(255, 90, 55, 0)");
  ctx.fillStyle = beaconGlow;
  ctx.beginPath();
  ctx.arc(beaconX, beaconY, 85, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#ff6e48";
  ctx.beginPath();
  ctx.arc(beaconX, beaconY, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawAlienTree(tree, timeSec) {
  const sway = Math.sin(timeSec * 1.4 + tree.swayOffset) * 3;

  ctx.save();
  ctx.translate(tree.x, tree.y);

  // Ground shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  ctx.beginPath();
  ctx.ellipse(-6, 4, tree.canopyR * 0.9, tree.canopyR * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();

  // Twisted alien trunk
  ctx.strokeStyle = "#182233";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.quadraticCurveTo(sway * 0.5, -tree.trunkH * 0.45, sway, -tree.trunkH);
  ctx.stroke();

  // Bioluminescent canopy glow
  const glowGrad = ctx.createRadialGradient(
    sway,
    -tree.trunkH,
    4,
    sway,
    -tree.trunkH,
    tree.canopyR * 2.1
  );
  glowGrad.addColorStop(0, tree.glow + "44");
  glowGrad.addColorStop(1, tree.glow + "00");
  ctx.fillStyle = glowGrad;
  ctx.beginPath();
  ctx.arc(sway, -tree.trunkH, tree.canopyR * 2.1, 0, Math.PI * 2);
  ctx.fill();

  // Layered alien foliage dome
  ctx.fillStyle = "#112432";
  ctx.beginPath();
  ctx.arc(sway, -tree.trunkH, tree.canopyR, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = tree.glow;
  ctx.globalAlpha = 0.28;
  ctx.beginPath();
  ctx.arc(sway + 4, -tree.trunkH - 4, tree.canopyR * 0.68, 0, Math.PI * 2);
  ctx.fill();

  // Glowing spore nodes on canopy
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.arc(sway - 8, -tree.trunkH + 3, 2.5, 0, Math.PI * 2);
  ctx.arc(sway + 9, -tree.trunkH - 6, 2.2, 0, Math.PI * 2);
  ctx.arc(sway + 1, -tree.trunkH + 9, 1.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawAtmosphere(timeSec) {
  // Drifting night mist wisps
  for (const w of fogWisps) {
    const grad = ctx.createRadialGradient(w.x, w.y, 10, w.x, w.y, w.rx);
    grad.addColorStop(0, `rgba(95, 140, 195, ${w.alpha})`);
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(w.x, w.y, w.rx, w.ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Floating bioluminescent spores
  for (const s of spores) {
    const flicker = 0.45 + 0.55 * Math.sin(timeSec * 3 + s.phase);
    ctx.globalAlpha = flicker * 0.7;
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawHumanSurvivor(timeSec) {
  const walkSwing = player.isMoving ? Math.sin(player.walkTime) : 0;
  const bob = player.isMoving ? Math.abs(Math.sin(player.walkTime)) * 2.2 : Math.sin(timeSec * 3) * 0.8;

  ctx.save();
  ctx.translate(player.x, player.y);

  // Ground shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.48)";
  ctx.beginPath();
  ctx.ellipse(0, 7, 15, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rotate survivor toward aim direction
  ctx.save();
  ctx.rotate(player.angle);
  ctx.translate(0, -bob * 0.35);

  // Striding boots / legs
  const leftFootX = walkSwing * 7;
  const rightFootX = -walkSwing * 7;
  ctx.fillStyle = "#2b3648";
  ctx.beginPath();
  ctx.ellipse(leftFootX, -7, 5.5, 3.8, 0, 0, Math.PI * 2);
  ctx.ellipse(rightFootX, 7, 5.5, 3.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Survival backpack
  ctx.fillStyle = "#3a4961";
  ctx.strokeStyle = "#1c2533";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-15, -9, 9, 18, 3);
  ctx.fill();
  ctx.stroke();

  // Torso / armored jacket
  ctx.fillStyle = player.hitFlash > 0 ? "#ff6b81" : "#4a6fa5";
  ctx.beginPath();
  ctx.ellipse(-2, 0, 10, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Shoulder pads
  ctx.fillStyle = "#2c3e58";
  ctx.beginPath();
  ctx.arc(-2, -10.5, 4.5, 0, Math.PI * 2);
  ctx.arc(-2, 10.5, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Arms reaching forward to hold plasma blaster
  ctx.strokeStyle = "#3d5a80";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(12, -3);
  ctx.moveTo(0, 10);
  ctx.lineTo(11, 3);
  ctx.stroke();

  // Plasma blaster
  ctx.fillStyle = "#c9d6e8";
  ctx.fillRect(8, -2.8, 15, 5.6);
  ctx.fillStyle = "#6ef2c5";
  ctx.fillRect(19, -1.6, 5, 3.2);

  // Helmet / head
  ctx.fillStyle = player.hitFlash > 0 ? "#ffc2cb" : "#dce6f2";
  ctx.beginPath();
  ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
  ctx.fill();

  // Glowing tactical visor
  ctx.fillStyle = "#6ef2c5";
  ctx.shadowColor = "#6ef2c5";
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(4.2, 0, 3.4, -Math.PI * 0.48, Math.PI * 0.48);
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.restore();

  // Overhead compact health bar
  const barW = 36;
  const barH = 5;
  const hpRatio = Math.max(0, player.hp / player.maxHp);
  ctx.fillStyle = "rgba(5, 8, 16, 0.85)";
  ctx.fillRect(-barW / 2, -26, barW, barH);
  ctx.fillStyle = hpRatio > 0.5 ? "#6ef2c5" : hpRatio > 0.25 ? "#ffd166" : "#ff5c7a";
  ctx.fillRect(-barW / 2 + 1, -25, (barW - 2) * hpRatio, barH - 2);

  ctx.restore();
}

function drawAlien(a, timeSec) {
  const pulse = 1 + 0.08 * Math.sin(timeSec * 5 + a.pulseOffset);

  ctx.save();
  ctx.translate(a.x, a.y);

  // Outer bioluminescent aura so aliens pop clearly against the dark terrain
  ctx.fillStyle = a.glow + "33";
  ctx.beginPath();
  ctx.arc(0, 0, a.radius + 9, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.rotate(a.angle);
  ctx.scale(pulse, pulse);

  const bodyColor = a.hitFlash > 0 ? "#ffffff" : a.color;

  if (a.type === "stalker") {
    // Scuttling legs
    const legSwing = Math.sin(timeSec * 14 + a.pulseOffset) * 4;
    ctx.strokeStyle = "#ff85a3";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-4, -10);
    ctx.lineTo(-10 + legSwing, -17);
    ctx.moveTo(-4, 10);
    ctx.lineTo(-10 - legSwing, 17);
    ctx.moveTo(4, -9);
    ctx.lineTo(12 - legSwing, -15);
    ctx.moveTo(4, 9);
    ctx.lineTo(12 + legSwing, 15);
    ctx.stroke();

    // Sleek predator body
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.ellipse(0, 0, a.radius, a.radius * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glowing eyes
    ctx.fillStyle = "#fff1a8";
    ctx.beginPath();
    ctx.arc(6, -4, 2.6, 0, Math.PI * 2);
    ctx.arc(6, 4, 2.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (a.type === "drone") {
    // Orbiting hover ring
    ctx.strokeStyle = "#d4b5ff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, a.radius + 3, timeSec * 3, timeSec * 3 + Math.PI * 1.3);
    ctx.stroke();

    // Trailing tentacles
    const wag = Math.sin(timeSec * 9 + a.pulseOffset) * 4;
    ctx.strokeStyle = "#9d63ff";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-a.radius + 4, -5);
    ctx.quadraticCurveTo(-a.radius - 6, -5 + wag, -a.radius - 12, -2 - wag);
    ctx.moveTo(-a.radius + 4, 5);
    ctx.quadraticCurveTo(-a.radius - 6, 5 - wag, -a.radius - 12, 2 + wag);
    ctx.stroke();

    // Bio-dome body
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.arc(0, 0, a.radius * 0.85, 0, Math.PI * 2);
    ctx.fill();

    // Bright single cyclops eye
    ctx.fillStyle = "#7afcff";
    ctx.beginPath();
    ctx.arc(5, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#080b12";
    ctx.beginPath();
    ctx.arc(6.2, 0, 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Brute: heavy armored carapace + horns + stomping sway
    ctx.fillStyle = "#5c2b12";
    ctx.beginPath();
    ctx.moveTo(8, -12);
    ctx.lineTo(24, -18);
    ctx.lineTo(14, -4);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(8, 12);
    ctx.lineTo(24, 18);
    ctx.lineTo(14, 4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = "#ffd18c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, a.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glowing angry eyes
    ctx.fillStyle = "#fff5cc";
    ctx.beginPath();
    ctx.arc(9, -6, 3.2, 0, Math.PI * 2);
    ctx.arc(9, 6, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  // Compact health bar when damaged
  if (a.hp < a.maxHp) {
    const barW = a.radius * 1.9;
    const barH = 4;
    const ratio = Math.max(0, a.hp / a.maxHp);
    ctx.fillStyle = "rgba(5, 8, 16, 0.85)";
    ctx.fillRect(-barW / 2, -a.radius - 11, barW, barH);
    ctx.fillStyle = a.color;
    ctx.fillRect(-barW / 2 + 1, -a.radius - 10, (barW - 2) * ratio, barH - 2);
  }

  ctx.restore();
}

// --- Render Step ---
function render(timeSec) {
  ctx.save();
  if (screenShake > 0.2) {
    const sx = (Math.random() - 0.5) * screenShake;
    const sy = (Math.random() - 0.5) * screenShake;
    ctx.translate(sx, sy);
  }
  drawAlienGround();

  // Ground props
  drawAbandonedStructure(timeSec);
  for (const rock of rocks) {
    drawRock(rock);
  }

  // Interactive environmental power switch (Wave 2+)
  if (night >= 2) {
    ctx.save();
    const sw = powerSwitch;
    if (sw.active) {
      // Floodlight safe-zone illumination
      const lightGrad = ctx.createRadialGradient(sw.x, sw.y, 12, sw.x, sw.y, 185);
      lightGrad.addColorStop(0, "rgba(122, 252, 255, 0.24)");
      lightGrad.addColorStop(0.65, "rgba(110, 242, 197, 0.08)");
      lightGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = lightGrad;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, 185, 0, Math.PI * 2);
      ctx.fill();

      // Active crackling light barrier between pylons
      const b = sw.barrier;
      ctx.save();
      ctx.strokeStyle = "#7afcff";
      ctx.shadowColor = "#7afcff";
      ctx.shadowBlur = 14;
      ctx.lineWidth = 4 + Math.sin(timeSec * 18) * 1.2;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      ctx.restore();
    }

    // Barrier pylons (always visible)
    const b = sw.barrier;
    ctx.fillStyle = "#2b3c56";
    ctx.beginPath();
    ctx.arc(b.x1, b.y1, 6, 0, Math.PI * 2);
    ctx.arc(b.x2, b.y2, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = sw.active ? "#7afcff" : "#ff5c7a";
    ctx.beginPath();
    ctx.arc(b.x1, b.y1, 2.5, 0, Math.PI * 2);
    ctx.arc(b.x2, b.y2, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Switch console body
    ctx.fillStyle = "#162235";
    ctx.strokeStyle = sw.active ? "#7afcff" : "#ffd166";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(sw.x - 13, sw.y - 13, 26, 26, 5);
    ctx.fill();
    ctx.stroke();

    // Glowing indicator node
    ctx.fillStyle = sw.active ? "#7afcff" : "#ffd166";
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, 5, 0, Math.PI * 2);
    ctx.fill();

    if (sw.promptVisible) {
      ctx.textAlign = "center";
      ctx.font = "700 12px 'Segoe UI', Tahoma, sans-serif";
      ctx.fillStyle = sw.active ? "#7afcff" : "#ffd166";
      ctx.fillText(sw.active ? "[E] BARRIER OFF" : "[E] BARRIER ON", sw.x, sw.y - 22);
    }
    ctx.restore();
  }

  // Player flashlight cone
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.angle);
  const beamGrad = ctx.createRadialGradient(0, 0, 10, 0, 0, 260);
  beamGrad.addColorStop(0, "rgba(110, 242, 197, 0.25)");
  beamGrad.addColorStop(1, "rgba(110, 242, 197, 0)");
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 260, -0.35, 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Glowing plasma projectiles with motion trails
  ctx.shadowColor = "#6ef2c5";
  ctx.shadowBlur = 12;
  for (const b of bullets) {
    ctx.strokeStyle = "rgba(110, 242, 197, 0.55)";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(b.prevX, b.prevY);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    ctx.fillStyle = "#eafff7";
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;

  // Supply pickups (glowing ammo crates & medkits)
  for (const p of pickups) {
    const bob = Math.sin(timeSec * 4 + p.phase) * 2.5;
    const isAmmo = p.type === "ammo";
    const glowColor = isAmmo ? "rgba(255, 209, 102, 0.35)" : "rgba(110, 242, 197, 0.35)";
    const mainColor = isAmmo ? "#ffd166" : "#6ef2c5";

    ctx.save();
    ctx.translate(p.x, p.y + bob);

    // Aura glow
    ctx.fillStyle = glowColor;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius + 8, 0, Math.PI * 2);
    ctx.fill();

    // Crate body
    ctx.fillStyle = "#111a2a";
    ctx.strokeStyle = mainColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-9, -9, 18, 18, 4);
    ctx.fill();
    ctx.stroke();

    // Icon
    ctx.fillStyle = mainColor;
    if (isAmmo) {
      ctx.fillRect(-5, -4, 3, 8);
      ctx.fillRect(-1.5, -5, 3, 9);
      ctx.fillRect(2, -4, 3, 8);
    } else {
      ctx.fillRect(-2, -5.5, 4, 11);
      ctx.fillRect(-5.5, -2, 11, 4);
    }

    ctx.restore();
  }

  // Alien death shockwave animations
  for (const d of deathEffects) {
    const alpha = Math.max(0, d.life / d.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = d.color;
    ctx.lineWidth = 3 * alpha + 1;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Aliens
  for (const a of aliens) {
    drawAlien(a, timeSec);
  }

  // Main human survivor character
  drawHumanSurvivor(timeSec);

  // Particles
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Alien trees (drawn slightly over ground/entities for depth)
  for (const tree of alienTrees) {
    drawAlienTree(tree, timeSec);
  }

  // Drifting mist & bioluminescent spores
  drawAtmosphere(timeSec);

  // Dark night vignette
  const vignette = ctx.createRadialGradient(
    player.x,
    player.y,
    130,
    player.x,
    player.y,
    CANVAS_WIDTH * 0.68
  );
  vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
  vignette.addColorStop(1, "rgba(0, 0, 0, 0.7)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Wave banner / extraction objective & zone
  if (gameState === "playing" && extractionActive) {
    const { x, y, radius } = extractionZone;
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 5);

    // Glowing landing pad on the alien ground
    ctx.save();
    const padGlow = ctx.createRadialGradient(x, y, 8, x, y, radius + 30);
    padGlow.addColorStop(0, `rgba(110, 242, 197, ${0.42 + pulse * 0.2})`);
    padGlow.addColorStop(1, "rgba(110, 242, 197, 0)");
    ctx.fillStyle = padGlow;
    ctx.beginPath();
    ctx.arc(x, y, radius + 30, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#6ef2c5";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, radius * (0.75 + pulse * 0.18), 0, Math.PI * 2);
    ctx.stroke();

    ctx.font = "700 12px 'Segoe UI', Tahoma, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#eafff7";
    ctx.fillText("EXTRACT", x, y + 4);
    ctx.restore();

    // Top countdown banner
    ctx.save();
    ctx.textAlign = "center";
    ctx.font = "700 28px 'Segoe UI', Tahoma, sans-serif";
    ctx.fillStyle = extractionTimer <= 8 ? "#ff5c7a" : "#6ef2c5";
    ctx.shadowColor = extractionTimer <= 8 ? "#ff5c7a" : "#6ef2c5";
    ctx.shadowBlur = 14;
    ctx.fillText(`EXTRACTION: ${Math.ceil(extractionTimer)}s`, CANVAS_WIDTH / 2, 56);
    ctx.shadowBlur = 0;
    ctx.font = "600 13px 'Segoe UI', Tahoma, sans-serif";
    ctx.fillStyle = "#ffd166";
    ctx.fillText("OBJECTIVE: REACH THE GLOWING EXTRACT ZONE!", CANVAS_WIDTH / 2, 78);
    ctx.restore();
  } else if (gameState === "playing" && waveBreakTimer > 0) {
    ctx.save();
    ctx.textAlign = "center";
    ctx.font = "700 30px 'Segoe UI', Tahoma, sans-serif";
    ctx.fillStyle = "#6ef2c5";
    ctx.shadowColor = "#6ef2c5";
    ctx.shadowBlur = 16;
    ctx.fillText(`WAVE ${night} CLEARED!`, CANVAS_WIDTH / 2, 74);
    ctx.shadowBlur = 0;
    ctx.font = "500 14px 'Segoe UI', Tahoma, sans-serif";
    ctx.fillStyle = "#ffd166";
    ctx.fillText(`NEXT WAVE IN ${Math.ceil(waveBreakTimer)}...`, CANVAS_WIDTH / 2, 98);
    ctx.restore();
  } else if (gameState === "playing" && waveBannerTimer > 0) {
    const alpha = Math.min(1, waveBannerTimer);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = "center";
    ctx.font = "700 32px 'Segoe UI', Tahoma, sans-serif";
    ctx.fillStyle = "#6ef2c5";
    ctx.shadowColor = "#6ef2c5";
    ctx.shadowBlur = 16;
    ctx.fillText(`WAVE ${night}`, CANVAS_WIDTH / 2, 74);
    ctx.shadowBlur = 0;
    ctx.font = "500 13px 'Segoe UI', Tahoma, sans-serif";
    ctx.fillStyle = "#c9d9f0";
    ctx.fillText(`${waveEnemiesToSpawn + aliens.length} ALIENS INCOMING`, CANVAS_WIDTH / 2, 96);
    ctx.restore();
  }

  // Guided tutorial overlay during Wave 1
  if (gameState === "playing" && night === 1 && waveBreakTimer <= 0) {
    const steps = [
      { done: tutorial.moved, text: "MOVE: WASD / Arrow Keys" },
      { done: tutorial.shot, text: "SHOOT: Click or Space" },
      { done: tutorial.defeatedAlien, text: "DEFEAT ALIENS & Watch HP / Drops" },
    ];
    const boxW = 300;
    const boxH = 82;
    const boxX = (CANVAS_WIDTH - boxW) / 2;
    const boxY = CANVAS_HEIGHT - boxH - 14;

    ctx.save();
    ctx.fillStyle = "rgba(5, 10, 20, 0.78)";
    ctx.strokeStyle = "rgba(110, 242, 197, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.font = "600 12px 'Segoe UI', Tahoma, sans-serif";
    ctx.textAlign = "left";
    steps.forEach((step, idx) => {
      const y = boxY + 24 + idx * 22;
      ctx.fillStyle = step.done ? "#6ef2c5" : "#ffd166";
      ctx.fillText(step.done ? "✓" : "○", boxX + 16, y);
      ctx.fillStyle = step.done ? "rgba(183, 201, 226, 0.65)" : "#e4eefa";
      ctx.fillText(step.text, boxX + 36, y);
    });
    ctx.restore();
  }

  // Screen flash overlay (damage / explosion / victory feedback)
  if (screenFlash.alpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = screenFlash.alpha;
    ctx.fillStyle = screenFlash.color;
    ctx.fillRect(-10, -10, CANVAS_WIDTH + 20, CANVAS_HEIGHT + 20);
    ctx.restore();
  }

  ctx.restore(); // End screen shake transform
}

// --- Game Loop ---
function gameLoop(timestamp) {
  if (!lastTime) lastTime = timestamp;
  const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
  lastTime = timestamp;

  update(dt);
  render(timestamp / 1000);

  requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
