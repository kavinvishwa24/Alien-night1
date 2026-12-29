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
const waveDisplay = document.getElementById("waveDisplay");
const startOverlay = document.getElementById("startOverlay");
const gameOverOverlay = document.getElementById("gameOverOverlay");
const finalScore = document.getElementById("finalScore");
const startBtn = document.getElementById("startBtn");
const restartBtn = document.getElementById("restartBtn");

// --- Game State ---
let gameState = "menu"; // "menu" | "playing" | "gameover"
let lastTime = 0;
let score = 0;
let night = 1;
let spawnTimer = 0;

// --- Input State ---
const keys = {};
const mouse = { x: CANVAS_WIDTH / 2, y: CANVAS_HEIGHT / 2 };

// --- Entities ---
const player = {
  x: CANVAS_WIDTH / 2,
  y: CANVAS_HEIGHT / 2,
  radius: 14,
  speed: 240,
  hp: 100,
  maxHp: 100,
  angle: 0,
};

let bullets = [];
let aliens = [];
let particles = [];
const stars = createStars(90);

function createStars(count) {
  const list = [];
  for (let i = 0; i < count; i++) {
    list.push({
      x: Math.random() * CANVAS_WIDTH,
      y: Math.random() * CANVAS_HEIGHT,
      size: Math.random() * 1.8 + 0.4,
      alpha: Math.random() * 0.6 + 0.2,
      twinkleSpeed: Math.random() * 2 + 1,
    });
  }
  return list;
}

// --- Event Listeners ---
window.addEventListener("keydown", (e) => {
  keys[e.key.toLowerCase()] = true;
});

window.addEventListener("keyup", (e) => {
  keys[e.key.toLowerCase()] = false;
});

canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  const scaleX = CANVAS_WIDTH / rect.width;
  const scaleY = CANVAS_HEIGHT / rect.height;
  mouse.x = (e.clientX - rect.left) * scaleX;
  mouse.y = (e.clientY - rect.top) * scaleY;
});

canvas.addEventListener("mousedown", () => {
  if (gameState === "playing") {
    fireBullet();
  }
});

startBtn.addEventListener("click", startGame);
restartBtn.addEventListener("click", startGame);

// --- Core Controls ---
function startGame() {
  score = 0;
  night = 1;
  spawnTimer = 0;
  player.x = CANVAS_WIDTH / 2;
  player.y = CANVAS_HEIGHT / 2;
  player.hp = player.maxHp;
  bullets = [];
  aliens = [];
  particles = [];
  gameState = "playing";
  startOverlay.classList.add("hidden");
  gameOverOverlay.classList.add("hidden");
  updateHud();
}

function endGame() {
  gameState = "gameover";
  finalScore.textContent = `Score: ${score}  |  Night Reached: ${night}`;
  gameOverOverlay.classList.remove("hidden");
}

function updateHud() {
  scoreDisplay.textContent = `SCORE: ${score}`;
  healthDisplay.textContent = `HP: ${Math.max(0, Math.ceil(player.hp))}`;
  waveDisplay.textContent = `NIGHT: ${night}`;
}

function fireBullet() {
  const angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
  const speed = 560;
  bullets.push({
    x: player.x + Math.cos(angle) * (player.radius + 6),
    y: player.y + Math.sin(angle) * (player.radius + 6),
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius: 4,
    life: 1.4,
  });
}

function spawnAlien() {
  const edge = Math.floor(Math.random() * 4);
  let x, y;
  const margin = 30;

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

  aliens.push({
    x,
    y,
    radius: 15 + Math.random() * 6,
    speed: 65 + night * 10 + Math.random() * 25,
    pulseOffset: Math.random() * Math.PI * 2,
  });
}

function spawnBurst(x, y, color, count = 8) {
  for (let i = 0; i < count; i++) {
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
  if (gameState !== "playing") return;

  // Player movement
  let dx = 0;
  let dy = 0;
  if (keys["w"] || keys["arrowup"]) dy -= 1;
  if (keys["s"] || keys["arrowdown"]) dy += 1;
  if (keys["a"] || keys["arrowleft"]) dx -= 1;
  if (keys["d"] || keys["arrowright"]) dx += 1;

  if (dx !== 0 || dy !== 0) {
    const len = Math.hypot(dx, dy);
    player.x += (dx / len) * player.speed * dt;
    player.y += (dy / len) * player.speed * dt;
  }

  // Keep player inside canvas bounds
  player.x = Math.max(player.radius, Math.min(CANVAS_WIDTH - player.radius, player.x));
  player.y = Math.max(player.radius, Math.min(CANVAS_HEIGHT - player.radius, player.y));
  player.angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);

  // Night progression & alien spawning
  night = 1 + Math.floor(score / 100);
  const spawnInterval = Math.max(0.45, 1.6 - night * 0.12);
  spawnTimer += dt;
  if (spawnTimer >= spawnInterval) {
    spawnTimer = 0;
    spawnAlien();
  }

  // Update bullets
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (
      b.life <= 0 ||
      b.x < -20 ||
      b.x > CANVAS_WIDTH + 20 ||
      b.y < -20 ||
      b.y > CANVAS_HEIGHT + 20
    ) {
      bullets.splice(i, 1);
    }
  }

  // Update aliens & collisions
  for (let i = aliens.length - 1; i >= 0; i--) {
    const a = aliens[i];
    const angle = Math.atan2(player.y - a.y, player.x - a.x);
    a.x += Math.cos(angle) * a.speed * dt;
    a.y += Math.sin(angle) * a.speed * dt;

    // Bullet vs alien
    let hit = false;
    for (let j = bullets.length - 1; j >= 0; j--) {
      const b = bullets[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) < a.radius + b.radius) {
        bullets.splice(j, 1);
        spawnBurst(a.x, a.y, "#6ef2c5", 10);
        score += 10;
        hit = true;
        break;
      }
    }
    if (hit) {
      aliens.splice(i, 1);
      updateHud();
      continue;
    }

    // Alien vs player
    if (Math.hypot(a.x - player.x, a.y - player.y) < a.radius + player.radius) {
      player.hp -= 20;
      spawnBurst(player.x, player.y, "#ff5c7a", 12);
      aliens.splice(i, 1);
      updateHud();
      if (player.hp <= 0) {
        endGame();
        return;
      }
    }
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

// --- Render Step ---
function render(timeSec) {
  // Deep night sky background
  const bgGrad = ctx.createRadialGradient(
    CANVAS_WIDTH / 2,
    CANVAS_HEIGHT / 2,
    80,
    CANVAS_WIDTH / 2,
    CANVAS_HEIGHT / 2,
    CANVAS_WIDTH * 0.7
  );
  bgGrad.addColorStop(0, "#0b1426");
  bgGrad.addColorStop(1, "#03060c");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Twinkling stars
  for (const s of stars) {
    const twinkle = 0.65 + 0.35 * Math.sin(timeSec * s.twinkleSpeed + s.x);
    ctx.fillStyle = `rgba(200, 225, 255, ${s.alpha * twinkle})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle ground grid
  ctx.strokeStyle = "rgba(40, 75, 110, 0.14)";
  ctx.lineWidth = 1;
  const gridSize = 48;
  for (let x = 0; x <= CANVAS_WIDTH; x += gridSize) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, CANVAS_HEIGHT);
    ctx.stroke();
  }
  for (let y = 0; y <= CANVAS_HEIGHT; y += gridSize) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(CANVAS_WIDTH, y);
    ctx.stroke();
  }

  // Player flashlight cone
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.angle);
  const beamGrad = ctx.createRadialGradient(0, 0, 10, 0, 0, 240);
  beamGrad.addColorStop(0, "rgba(110, 242, 197, 0.22)");
  beamGrad.addColorStop(1, "rgba(110, 242, 197, 0)");
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 240, -0.35, 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Bullets
  ctx.fillStyle = "#9dffde";
  ctx.shadowColor = "#6ef2c5";
  ctx.shadowBlur = 10;
  for (const b of bullets) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;

  // Aliens
  for (const a of aliens) {
    const pulse = 1 + 0.08 * Math.sin(timeSec * 5 + a.pulseOffset);
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.scale(pulse, pulse);

    // Glow
    ctx.fillStyle = "rgba(255, 76, 120, 0.22)";
    ctx.beginPath();
    ctx.arc(0, 0, a.radius + 7, 0, Math.PI * 2);
    ctx.fill();

    // Body
    ctx.fillStyle = "#ff4c78";
    ctx.beginPath();
    ctx.arc(0, 0, a.radius, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    ctx.fillStyle = "#080b12";
    ctx.beginPath();
    ctx.arc(-5, -3, 3, 0, Math.PI * 2);
    ctx.arc(5, -3, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // Player
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.angle);

  ctx.fillStyle = "#6ef2c5";
  ctx.shadowColor = "#6ef2c5";
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.arc(0, 0, player.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  // Blaster barrel
  ctx.fillStyle = "#d7fff1";
  ctx.fillRect(6, -3, 14, 6);
  ctx.restore();

  // Particles
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Dark night vignette
  const vignette = ctx.createRadialGradient(
    player.x,
    player.y,
    120,
    player.x,
    player.y,
    CANVAS_WIDTH * 0.65
  );
  vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
  vignette.addColorStop(1, "rgba(0, 0, 0, 0.68)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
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
