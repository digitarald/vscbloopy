// Constants & Colors
const COLORS = {
  bg: '#0f172a',
  bloopy: '#f43f5e',
  bloopyAim: '#e11d48',
  fish: '#fbbf24',
  fishPuffed: '#f59e0b',
  bubble: '#38bdf8',
  bubbleGlow: '#bae6fd',
  particle: '#fff'
};

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const uiLayer = document.getElementById('ui-layer');
const a11yLayer = document.getElementById('a11y-layer');
const a11yLive = document.getElementById('a11y-live');

let W, H;
let scale = 1;

// State
let score = 0;
let shotsLeft = 5;
let multiplier = 1;
let stage = 1;
let gameState = 'START'; // START, IDLE, AIMING, MOVING, GAMEOVER, TRANSITION
let freezeFrameTime = 0;
let lastTime = 0;
let prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let hasFoundGolden = false;

// Entities
let bloopy;
let fishes = [];
let bubbles = [];
let particles = [];
let floatingTexts = [];

// Input State
const input = {
  isDown: false,
  start: { x: 0, y: 0 },
  current: { x: 0, y: 0 },
  keyboardAiming: false,
  aimAngle: 0,
  aimPower: 0
};

// --- Math & Utils ---
const dist = (p1, p2) => Math.hypot(p2.x - p1.x, p2.y - p1.y);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (val, min, max) => Math.max(min, Math.min(max, val));
const announce = message => {
  a11yLive.textContent = '';
  requestAnimationFrame(() => { a11yLive.textContent = message; });
};

// Screen shake
function shakeScreen() {
  if (prefersReducedMotion) return;
  uiLayer.parentElement.classList.remove('shake');
  void uiLayer.parentElement.offsetWidth; // trigger reflow
  uiLayer.parentElement.classList.add('shake');
}

// --- Classes ---
class Bloopy {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.radius = 25;
    this.mass = 1;
    this.squish = 1;
    this.squash = 1;
    this.angle = 0;
    this.nearMisses = new Set();
  }

  update(dt) {
    if (gameState === 'MOVING') {
      this.x += this.vx * dt * 60;
      this.y += this.vy * dt * 60;

      // Friction (exponential damping, dt-correct)
      const damp = Math.exp(-0.015 * dt * 3600); // equivalent to 0.985^60 per second
      this.vx *= damp;
      this.vy *= damp;

      // Wall bounces
      if (this.x - this.radius < 0) { this.x = this.radius; this.vx *= -0.8; audio.sfxBounce(); }
      if (this.x + this.radius > W) { this.x = W - this.radius; this.vx *= -0.8; audio.sfxBounce(); }
      if (this.y - this.radius < 0) { this.y = this.radius; this.vy *= -0.8; audio.sfxBounce(); }
      if (this.y + this.radius > H) { this.y = H - this.radius; this.vy *= -0.8; audio.sfxBounce(); }

      const speed = Math.hypot(this.vx, this.vy);
      if (speed > 0.1) {
        this.angle = Math.atan2(this.vy, this.vx);
        this.squish = clamp(1 + speed * 0.02, 1, 1.5);
        this.squash = clamp(1 - speed * 0.01, 0.5, 1);
      } else {
        this.vx = 0;
        this.vy = 0;
        this.squish = lerp(this.squish, 1, 0.1);
        this.squash = lerp(this.squash, 1, 0.1);
        
        // Stop moving
        if (speed < 0.2) {
          gameState = 'IDLE';
          multiplier = 1;
          document.getElementById('multiplier-display').classList.add('hidden');
          shotsLeft--;
          updateUI();
          checkStageClearOrGameOver();
        }
      }
    } else {
      this.squish = lerp(this.squish, 1, 0.1);
      this.squash = lerp(this.squash, 1, 0.1);
    }
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);
    ctx.scale(this.squish, this.squash);
    
    // Body
    ctx.beginPath();
    ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.bloopy;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#9f1239';
    ctx.stroke();

    // Eyes
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(8, -8, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(8, 8, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.arc(10, -8, 2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(10, 8, 2, 0, Math.PI * 2); ctx.fill();

    ctx.restore();
  }
}

class Fish {
  constructor(id, x, y) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.baseRadius = 20;
    this.radius = 20;
    this.puffed = false;
    this.puffTimer = 0;
    this.mass = 10;
    this.wobble = 0;
  }

  puff() {
    if (!this.puffed) {
      this.puffed = true;
      this.puffTimer = 3; // seconds
      this.wobble = 1;
      audio.sfxPuff();
      spawnParticles(this.x, this.y, COLORS.fishPuffed, 10);
      announce('Fish puffed into a bumper for three seconds.');
    }
  }

  update(dt) {
    if (this.puffed) {
      this.puffTimer -= dt;
      this.radius = lerp(this.radius, this.baseRadius * 2, 0.2);
      if (this.puffTimer <= 0) {
        this.puffed = false;
      }
    } else {
      this.radius = lerp(this.radius, this.baseRadius, 0.1);
    }
    this.wobble = lerp(this.wobble, 0, 0.1);
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    
    // Wobble effect
    const w = (this.wobble > 0 && !prefersReducedMotion) ? Math.sin(Date.now() * 0.02) * this.wobble * 0.2 : 0;
    ctx.scale(1 + w, 1 - w);

    // Puff duration ring
    if (this.puffed) {
      const pct = Math.max(0, this.puffTimer / 3);
      ctx.beginPath();
      ctx.arc(0, 0, this.radius + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    // Body
    ctx.beginPath();
    ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
    ctx.fillStyle = this.puffed ? COLORS.fishPuffed : COLORS.fish;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#b45309';
    ctx.stroke();

    // Tail
    ctx.beginPath();
    ctx.moveTo(-this.radius + 5, 0);
    ctx.lineTo(-this.radius - 15, -15);
    ctx.lineTo(-this.radius - 15, 15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Face
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(10, -5, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#000';
    // Pupil looks at bloopy if near
    let ex = 10, ey = -5;
    if (dist(this, bloopy) < 150) {
      const angle = Math.atan2(bloopy.y - this.y, bloopy.x - this.x);
      ex += Math.cos(angle) * 2;
      ey += Math.sin(angle) * 2;
    }
    ctx.beginPath(); ctx.arc(ex, ey, 2, 0, Math.PI * 2); ctx.fill();

    // Mouth
    ctx.beginPath();
    if (this.puffed) {
      ctx.arc(10, 8, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#000';
      ctx.fill();
    } else if (dist(this, bloopy) < 100 && gameState === 'MOVING') {
      ctx.arc(10, 8, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#000';
      ctx.fill();
    } else {
      ctx.moveTo(5, 8);
      ctx.quadraticCurveTo(10, 12, 15, 8);
      ctx.stroke();
    }

    ctx.restore();
  }
}

class Bubble {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.radius = 15;
    this.active = true;
    this.floatOffset = Math.random() * Math.PI * 2;
  }

  update(dt) {
    this.y += Math.sin(Date.now() * 0.002 + this.floatOffset) * 0.5;
  }

  draw(ctx) {
    if (!this.active) return;
    ctx.save();
    ctx.translate(this.x, this.y);
    
    ctx.beginPath();
    ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.3)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = COLORS.bubble;
    ctx.stroke();

    // Shine
    ctx.beginPath();
    ctx.arc(-5, -5, 4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.fill();

    ctx.restore();
  }
}

class Particle {
  constructor(x, y, color) {
    this.x = x;
    this.y = y;
    const a = Math.random() * Math.PI * 2;
    const v = Math.random() * 5 + 2;
    this.vx = Math.cos(a) * v;
    this.vy = Math.sin(a) * v;
    this.life = 1;
    this.color = color;
    this.size = Math.random() * 4 + 2;
  }
  update(dt) {
    this.x += this.vx;
    this.y += this.vy;
    this.life -= dt * 2;
  }
  draw(ctx) {
    ctx.globalAlpha = Math.max(0, this.life);
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

class FloatingText {
  constructor(x, y, text, color, scale = 1) {
    this.x = x;
    this.y = y;
    this.text = text;
    this.color = color;
    this.life = 1;
    this.scale = prefersReducedMotion ? 1 : scale;
  }
  update(dt) {
    if (!prefersReducedMotion) this.y -= 50 * dt;
    this.life -= dt * 1.5;
  }
  draw(ctx) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, this.life);
    ctx.translate(this.x, this.y);
    ctx.scale(this.scale, this.scale);
    ctx.fillStyle = this.color;
    ctx.font = "24px 'Fredoka One'";
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 4;
    ctx.strokeText(this.text, 0, 0);
    ctx.fillText(this.text, 0, 0);
    ctx.restore();
  }
}

// --- Systems ---
function spawnParticles(x, y, color, count) {
  if (prefersReducedMotion) count = Math.ceil(count / 3); // Less particles
  for (let i = 0; i < count; i++) particles.push(new Particle(x, y, color));
}

function updateUI() {
  document.getElementById('score-display').innerText = score;
  document.getElementById('shots-display').innerText = shotsLeft;
  const multEl = document.getElementById('multiplier-display');
  if (multiplier > 1) {
    multEl.innerText = `x${multiplier}`;
    multEl.classList.remove('hidden');
    multEl.style.transform = `translateX(-50%) scale(1.5)`;
    setTimeout(() => multEl.style.transform = `translateX(-50%) scale(1)`, 100);
  }
}

function handleCollisions() {
  if (gameState !== 'MOVING') return;

  // Bloopy vs Bubbles
  bubbles.forEach(b => {
    if (!b.active) return;
    const d = dist(bloopy, b);
    if (d < bloopy.radius + b.radius) {
      // Hit!
      b.active = false;
      const pts = 100 * multiplier;
      score += pts;
      multiplier++;
      audio.sfxBubblePop(multiplier);
      spawnParticles(b.x, b.y, COLORS.bubble, 15);
      floatingTexts.push(new FloatingText(b.x, b.y, `+${pts}`, COLORS.bubble, 1 + multiplier * 0.1));
      updateUI();
    } else if (d < bloopy.radius + b.radius + 40) {
      // Near miss
      if (!bloopy.nearMisses.has(b)) {
        bloopy.nearMisses.add(b);
        score += 10;
        audio.sfxNearMiss();
        floatingTexts.push(new FloatingText(b.x, b.y - 20, "NEAR MISS!", '#a78bfa', 0.8));
        updateUI();
      }
    }
  });

  // Bloopy vs Fishes
  fishes.forEach(f => {
    const d = dist(bloopy, f);
    if (d < bloopy.radius + f.radius) {
      // Resolve overlap
      const overlap = (bloopy.radius + f.radius) - d;
      const nx = (bloopy.x - f.x) / d;
      const ny = (bloopy.y - f.y) / d;
      bloopy.x += nx * overlap;
      bloopy.y += ny * overlap;

      // Bounce
      const v_rel_n = bloopy.vx * nx + bloopy.vy * ny;
      if (v_rel_n < 0) {
        const restitution = f.puffed ? 1.2 : 0.6; // Reduced to prevent runaway energy
        const j = -(1 + restitution) * v_rel_n / (1/bloopy.mass + 1/f.mass);
        bloopy.vx += (j / bloopy.mass) * nx;
        bloopy.vy += (j / bloopy.mass) * ny;
        
        // Cap maximum speed to prevent pathological ping-pong
        const maxSpeed = f.puffed ? 35 : 25;
        const currentSpeed = Math.hypot(bloopy.vx, bloopy.vy);
        if (currentSpeed > maxSpeed) {
          bloopy.vx *= maxSpeed / currentSpeed;
          bloopy.vy *= maxSpeed / currentSpeed;
        }
      }
      
      if (f.puffed) {
        multiplier++;
        audio.sfxFishBounce();
        shakeScreen();
        f.wobble = 1.5;
        freezeFrameTime = prefersReducedMotion ? 0 : 0.05; // 50ms freeze frame if enabled
        floatingTexts.push(new FloatingText(bloopy.x, bloopy.y, "BOING!", COLORS.fishPuffed, 1.2));
        updateUI();
      } else {
        audio.sfxBounce();
      }
    } else if (d < bloopy.radius + f.radius + 30) {
      if (!bloopy.nearMisses.has(f)) {
        bloopy.nearMisses.add(f);
        score += 10;
        audio.sfxNearMiss();
        floatingTexts.push(new FloatingText(f.x, f.y - 20, "WHOOSH!", '#a78bfa', 0.8));
        updateUI();
      }
    }
  });
}

function generateStage() {
  const preserveStartScreen = gameState === 'START';
  fishes = [];
  bubbles = [];
  
  // Safe zone for bloopy spawn
  const safeY = H - 100;
  bloopy = new Bloopy(W / 2, safeY);
  bloopy.vx = 0; bloopy.vy = 0;
  
  const numFishes = Math.min(3 + stage, 10);
  for (let i = 0; i < numFishes; i++) {
    fishes.push(new Fish(
      `fish-${i}`,
      100 + Math.random() * (W - 200),
      100 + Math.random() * (H - 300)
    ));
  }

  const numBubbles = Math.min(5 + stage * 2, 20);
  for (let i = 0; i < numBubbles; i++) {
    bubbles.push(new Bubble(
      50 + Math.random() * (W - 100),
      50 + Math.random() * (H - 250)
    ));
  }

  buildA11yLayer();
  if (!preserveStartScreen) gameState = 'IDLE';
}

function checkStageClearOrGameOver() {
  const allClear = bubbles.every(b => !b.active);
  if (allClear) {
    gameState = 'TRANSITION'; // Prevent shooting during transition
    audio.sfxStageClear();
    stage++;
    shotsLeft += 2; // bonus shots
    announce(`Stage clear. Advancing to stage ${stage} with ${shotsLeft} shots.`);
    setTimeout(generateStage, 1500);
  } else if (shotsLeft <= 0) {
    gameState = 'GAMEOVER';
    audio.sfxGameOver();
    document.getElementById('final-score-display').innerText = score;
    document.getElementById('game-over-screen').classList.remove('hidden');
    announce(`Out of shots. Final score ${score}.`);
  }
}

// --- Input & A11y ---
function getPointerPos(e) {
  const rect = canvas.getBoundingClientRect();
  const clientX = e.touches ? e.touches[0].clientX : e.clientX;
  const clientY = e.touches ? e.touches[0].clientY : e.clientY;
  return {
    x: (clientX - rect.left) * (W / rect.width),
    y: (clientY - rect.top) * (H / rect.height)
  };
}

function handlePointerDown(e) {
  audio.init();
  if (gameState === 'GAMEOVER' || gameState === 'TRANSITION') return;
  if (gameState === 'START') gameState = 'IDLE';
  
  const pos = getPointerPos(e);
  
  // Check click on fish
  let clickedFish = false;
  fishes.forEach(f => {
    if (dist(pos, f) < f.radius * 1.5) {
      f.puff();
      clickedFish = true;
    }
  });

  // Only aim Bloopy if IDLE
  if (gameState === 'IDLE' && !clickedFish && dist(pos, bloopy) < bloopy.radius * 2) {
    if (!bloopy.clicks) bloopy.clicks = 0;
    bloopy.clicks++;
    if (!hasFoundGolden && bloopy.clicks === 5) {
      hasFoundGolden = true;
      COLORS.bloopy = '#fbbf24'; // Gold!
      audio.playTone(880, 'square', 0.5, 0.5, 1760);
      floatingTexts.push(new FloatingText(bloopy.x, bloopy.y - 40, "GOLDEN BLOOPY!", '#fbbf24', 1.5));
      score += 1000;
      updateUI();
    }
    input.isDown = true;
    input.start = pos;
    input.current = pos;
    gameState = 'AIMING';
  }
}

function handlePointerMove(e) {
  if (input.isDown && gameState === 'AIMING') {
    input.current = getPointerPos(e);
  }
}

function handlePointerUp(e) {
  if (input.isDown && gameState === 'AIMING') {
    input.isDown = false;
    shootBloopy();
  }
}

function shootBloopy() {
  let dx, dy;
  if (input.keyboardAiming) {
    const power = input.aimPower * 2; // scaled power (0 to 200)
    dx = Math.cos(input.aimAngle) * power;
    dy = Math.sin(input.aimAngle) * power;
    input.keyboardAiming = false;
  } else {
    dx = input.start.x - input.current.x;
    dy = input.start.y - input.current.y;
  }

  const dragDist = Math.hypot(dx, dy);
  if (dragDist > 10) {
    const clampedMag = Math.min(dragDist, 200); // Max drag magnitude
    const angle = Math.atan2(dy, dx);
    bloopy.vx = Math.cos(angle) * clampedMag * 0.15;
    bloopy.vy = Math.sin(angle) * clampedMag * 0.15;
    bloopy.nearMisses.clear();
    gameState = 'MOVING';
    audio.sfxShoot();
    announce(`Bloopy launched. ${shotsLeft} shots available.`);
  } else {
    gameState = 'IDLE';
  }
}

// A11y DOM elements overlaying the canvas
function buildA11yLayer() {
  a11yLayer.innerHTML = '';
  
  // Bloopy button
  const bBtn = document.createElement('button');
  bBtn.className = 'a11y-target';
  bBtn.id = 'a11y-bloopy';
  bBtn.setAttribute('aria-label', 'Bloopy (Player). Activate to start aiming, activate again to shoot. Use arrows to adjust angle and power.');
  bBtn.addEventListener('click', (e) => {
    // If triggered by our keydown Enter/Space, we already handled it
    if (!e.isTrusted && e.detail === 0 && e.clientX === 0) return; // heuristic for simulated click via keyboard sometimes
    audio.init();
    if (gameState === 'START') gameState = 'IDLE';
    else if (gameState === 'IDLE') {
      gameState = 'AIMING';
      input.keyboardAiming = true;
      input.aimAngle = -Math.PI / 2;
      input.aimPower = 50;
    } else if (gameState === 'AIMING') {
      shootBloopy();
    }
  });
  a11yLayer.appendChild(bBtn);

  // Fish buttons
  fishes.forEach(f => {
    const fBtn = document.createElement('button');
    fBtn.className = 'a11y-target';
    fBtn.id = `a11y-${f.id}`;
    fBtn.setAttribute('aria-label', 'Fish. Press Enter to puff.');
    fBtn.addEventListener('click', () => {
      audio.init();
      if (gameState === 'GAMEOVER' || gameState === 'TRANSITION') return;
      if (gameState === 'START') gameState = 'IDLE';
      f.puff();
    });
    a11yLayer.appendChild(fBtn);
  });
}

function updateA11yPositions() {
  const rect = canvas.getBoundingClientRect();
  const scaleX = rect.width / W;
  const scaleY = rect.height / H;

  const bBtn = document.getElementById('a11y-bloopy');
  if (bBtn && bloopy) {
    bBtn.style.left = `${bloopy.x * scaleX}px`;
    bBtn.style.top = `${bloopy.y * scaleY}px`;
    bBtn.style.width = `${bloopy.radius * 2 * scaleX}px`;
    bBtn.style.height = `${bloopy.radius * 2 * scaleY}px`;
  }

  fishes.forEach(f => {
    const fBtn = document.getElementById(`a11y-${f.id}`);
    if (fBtn) {
      fBtn.style.left = `${f.x * scaleX}px`;
      fBtn.style.top = `${f.y * scaleY}px`;
      fBtn.style.width = `${f.radius * 2 * scaleX}px`;
      fBtn.style.height = `${f.radius * 2 * scaleY}px`;
    }
  });
}

// Keyboard controls for Bloopy
window.addEventListener('keydown', (e) => {
  if (gameState !== 'IDLE' && gameState !== 'AIMING') return;

  if (gameState === 'AIMING' && input.keyboardAiming) {
    if (e.key === 'ArrowLeft') { input.aimAngle -= 0.1; e.preventDefault(); }
    if (e.key === 'ArrowRight') { input.aimAngle += 0.1; e.preventDefault(); }
    if (e.key === 'ArrowUp') { input.aimPower = Math.min(100, input.aimPower + 5); e.preventDefault(); }
    if (e.key === 'ArrowDown') { input.aimPower = Math.max(10, input.aimPower - 5); e.preventDefault(); }
  }
});

// Event Listeners
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  canvas.setPointerCapture(e.pointerId);
  handlePointerDown(e);
});
canvas.addEventListener('pointermove', handlePointerMove);
window.addEventListener('pointerup', (e) => {
  if (canvas.hasPointerCapture && canvas.hasPointerCapture(e.pointerId)) {
    canvas.releasePointerCapture(e.pointerId);
  }
  handlePointerUp(e);
});

document.getElementById('mute-btn').addEventListener('click', (e) => {
  const muted = audio.toggleMute();
  e.target.innerText = muted ? '🔇' : '🔊';
});

document.getElementById('restart-btn').addEventListener('click', () => {
  score = 0;
  shotsLeft = 5;
  stage = 1;
  multiplier = 1;
  hasFoundGolden = false;
  COLORS.bloopy = '#f43f5e'; // Reset color
  document.getElementById('game-over-screen').classList.add('hidden');
  updateUI();
  generateStage();
});

document.getElementById('play-again-btn').addEventListener('click', () => {
  document.getElementById('restart-btn').click();
});

document.getElementById('start-btn').addEventListener('click', () => {
  audio.init();
  gameState = 'IDLE';
  uiLayer.classList.remove('starting');
  document.getElementById('start-screen').classList.add('hidden');
  announce('Bellyshot started. Five shots available. Puff a fish or aim Bloopy.');
});

function resize() {
  const container = document.getElementById('game-container');
  W = canvas.width = container.clientWidth;
  H = canvas.height = container.clientHeight;
  if (!bloopy) generateStage();
}
window.addEventListener('resize', resize);

// --- Main Loop ---
function loop(time) {
  requestAnimationFrame(loop);
  const dt = Math.min((time - lastTime) / 1000, 0.05); // cap dt
  lastTime = time;

  if (freezeFrameTime > 0) {
    freezeFrameTime -= dt;
    return;
  }

  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, W, H);

  if (gameState === 'START') {
    ctx.fillStyle = '#fff';
    ctx.font = "48px 'Black Han Sans', sans-serif";
    ctx.textAlign = 'center';
    ctx.fillText("BELLYSHOT!", W/2, H/2 - 60);
    ctx.font = "20px 'Fredoka One', cursive";
    ctx.fillStyle = '#bae6fd';
    ctx.fillText("Pull Bloopy to shoot.", W/2, H/2 - 10);
    ctx.fillText("Feed fish to make soft bumpers.", W/2, H/2 + 20);
    ctx.fillText("Clear all bubbles to advance.", W/2, H/2 + 50);
    
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 0.005);
    ctx.fillStyle = COLORS.bloopy;
    ctx.font = "28px 'Fredoka One', cursive";
    ctx.fillText("CLICK TO START", W/2, H/2 + 110);
    ctx.globalAlpha = 1;
    return;
  }

  if (gameState === 'TRANSITION') {
    ctx.fillStyle = '#fff';
    ctx.font = "32px 'Fredoka One'";
    ctx.textAlign = 'center';
    ctx.fillText("STAGE CLEAR!", W/2, H/2);
  }

  // Updates
  if (bloopy) bloopy.update(dt);
  fishes.forEach(f => f.update(dt));
  bubbles.forEach(b => b.update(dt));
  particles.forEach(p => p.update(dt));
  particles = particles.filter(p => p.life > 0);
  floatingTexts.forEach(f => f.update(dt));
  floatingTexts = floatingTexts.filter(f => f.life > 0);

  handleCollisions();
  updateA11yPositions();

  // Draw
  bubbles.forEach(b => b.draw(ctx));
  fishes.forEach(f => f.draw(ctx));
  particles.forEach(p => p.draw(ctx));
  
  // Aiming Trajectory
  if (gameState === 'AIMING') {
    let dx, dy;
    if (input.keyboardAiming) {
      const power = input.aimPower * 2;
      dx = Math.cos(input.aimAngle) * power;
      dy = Math.sin(input.aimAngle) * power;
    } else {
      dx = input.start.x - input.current.x;
      dy = input.start.y - input.current.y;
    }
    const dragDist = Math.hypot(dx, dy);
    const clampedMag = Math.min(dragDist, 200);
    const angle = Math.atan2(dy, dx);
    
    let px = bloopy.x;
    let py = bloopy.y;
    let pvx = Math.cos(angle) * clampedMag * 0.15;
    let pvy = Math.sin(angle) * clampedMag * 0.15;
    
    ctx.beginPath();
    ctx.moveTo(px, py);
    const dtSim = 1/60;
    const dampSim = Math.exp(-0.015 * dtSim * 3600);
    for (let i = 0; i < 40; i++) {
      px += pvx * dtSim * 60;
      py += pvy * dtSim * 60;
      pvx *= dampSim;
      pvy *= dampSim;
      
      if (px < bloopy.radius) { px = bloopy.radius; pvx *= -0.8; }
      if (px > W - bloopy.radius) { px = W - bloopy.radius; pvx *= -0.8; }
      if (py < bloopy.radius) { py = bloopy.radius; pvy *= -0.8; }
      if (py > H - bloopy.radius) { py = H - bloopy.radius; pvy *= -0.8; }
      
      ctx.lineTo(px, py);
    }
    
    if (prefersReducedMotion) {
      ctx.setLineDash([15, 15]);
    } else {
      ctx.setLineDash([10, 10]);
      ctx.lineDashOffset = -time * 0.05;
    }
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (bloopy) bloopy.draw(ctx);
  floatingTexts.forEach(f => f.draw(ctx));
}

// Start
resize();
requestAnimationFrame(loop);
