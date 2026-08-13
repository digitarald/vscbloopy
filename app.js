(() => {
  "use strict";

  const STORAGE_KEY = "bloopy-field-station";
  const tank = document.querySelector("#tank");
  const tankWrap = document.querySelector("#tankWrap");
  const ctx = tank.getContext("2d");
  const bloopy = document.querySelector("#bloopy");
  const live = document.querySelector("#liveRegion");
  const mood = document.querySelector("#mood");
  const motionToggle = document.querySelector("#motionToggle");
  const cards = [...document.querySelectorAll(".game-card")];
  const launchers = [...document.querySelectorAll("[data-launch]")];
  const eyes = [...bloopy.querySelectorAll(".eye i")];

  const readState = () => {
    try {
      return Object.assign({ streak: 0, revivable: 0, lastDay: null, plays: {} }, JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"));
    } catch {
      return { streak: 0, revivable: 0, lastDay: null, plays: {} };
    }
  };

  const state = readState();
  const today = Math.floor(new Date().setHours(0, 0, 0, 0) / 86400000);
  if (state.lastDay !== null && today - state.lastDay > 1 && state.streak > 0) {
    state.revivable = Math.max(state.revivable || 0, state.streak);
    state.streak = 0;
  }

  let reducedMotion =
    localStorage.getItem("bloopy-reduced-motion") === "true" ||
    (localStorage.getItem("bloopy-reduced-motion") === null && matchMedia("(prefers-reduced-motion: reduce)").matches);
  let pointer = { x: 0, y: 0 };
  let dragging = false;
  let dragPointer = null;
  let feeds = [];
  let ripples = [];
  let width = 0;
  let height = 0;
  let last = performance.now();

  const fish = Array.from({ length: 14 }, (_, index) => ({
    x: Math.random(),
    y: .18 + Math.random() * .7,
    vx: (20 + Math.random() * 34) * (Math.random() < .5 ? -1 : 1),
    phase: Math.random() * Math.PI * 2,
    size: 10 + Math.random() * 9,
    color: ["#d9ed72", "#ffbd49", "#80ead1", "#f2e9d8"][index % 4],
    panic: 0
  }));

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function renderStats() {
    const plays = Object.values(state.plays || {}).reduce((sum, value) => sum + value, 0);
    document.querySelector("#streakValue").textContent = state.streak || state.revivable || 0;
    document.querySelector("#playValue").textContent = plays;
    document.querySelector("#streakNote").textContent = state.streak
      ? `${state.streak} day${state.streak === 1 ? "" : "s"} cared for`
      : state.revivable
        ? `${state.revivable} parked - play to revive`
        : "begin with any expedition";
  }

  function recordLaunch(game) {
    const previous = state.streak || state.revivable || 0;
    if (state.lastDay !== today) {
      state.streak = previous + 1;
    } else if (!state.streak && state.revivable) {
      state.streak = state.revivable;
    }
    state.revivable = 0;
    state.lastDay = today;
    state.plays[game] = (state.plays[game] || 0) + 1;
    saveState();
  }

  function setMotion(next) {
    reducedMotion = next;
    document.body.classList.toggle("reduce-motion", reducedMotion);
    motionToggle.setAttribute("aria-pressed", String(reducedMotion));
    motionToggle.textContent = reducedMotion ? "MOTION: REDUCED" : "MOTION: FULL";
    localStorage.setItem("bloopy-reduced-motion", String(reducedMotion));
  }

  function resize() {
    const rect = tankWrap.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    width = rect.width;
    height = rect.height;
    tank.width = Math.round(width * dpr);
    tank.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function localPoint(event) {
    const rect = tankWrap.getBoundingClientRect();
    return {
      x: Math.max(45, Math.min(rect.width - 45, event.clientX - rect.left)),
      y: Math.max(70, Math.min(rect.height - 45, event.clientY - rect.top))
    };
  }

  function updateBloopy(point) {
    bloopy.style.setProperty("--x", `${point.x}px`);
    bloopy.style.setProperty("--y", `${point.y}px`);
    pointer = point;
    const nx = Math.max(-1, Math.min(1, (point.x - width / 2) / (width / 2)));
    const ny = Math.max(-1, Math.min(1, (point.y - height / 2) / (height / 2)));
    eyes.forEach(eye => {
      eye.style.setProperty("--px", `${Math.round(nx) * 3}px`);
      eye.style.setProperty("--py", `${Math.round(ny) * 3}px`);
    });
  }

  function feed(point) {
    feeds.push({ x: point.x, y: point.y, age: 0 });
    ripples.push({ x: point.x, y: point.y, age: 0 });
    fish.forEach(item => {
      const distance = Math.hypot(item.x * width - point.x, item.y * height - point.y);
      if (distance < 180) item.panic = .5;
    });
    mood.textContent = feeds.length % 7 === 0 ? "MOOD: SUSPICIOUSLY POWERFUL" : "MOOD: DELIGHTED";
  }

  function drawFish(item, time, dt) {
    item.panic = Math.max(0, item.panic - dt);
    const speed = item.panic ? 2.8 : 1;
    let target = null;
    let targetDistance = Infinity;
    feeds.forEach(food => {
      const dx = food.x - item.x * width;
      const dy = food.y - item.y * height;
      const distance = Math.hypot(dx, dy);
      if (distance < targetDistance) {
        target = { dx, dy, food };
        targetDistance = distance;
      }
    });
    if (target && targetDistance < 190) {
      item.vx += (target.dx / Math.max(1, targetDistance)) * dt * 60;
      item.y += (target.dy / Math.max(1, targetDistance)) * dt * .18;
      if (targetDistance < 13) {
        feeds = feeds.filter(food => food !== target.food);
        ripples.push({ x: item.x * width, y: item.y * height, age: 0, heart: true });
      }
    }
    item.x += item.vx * dt * speed / width;
    item.y += Math.sin(time * .0018 + item.phase) * dt * .018;
    if (item.x < -.08 && item.vx < 0) item.vx *= -1;
    if (item.x > 1.08 && item.vx > 0) item.vx *= -1;
    item.y = Math.max(.13, Math.min(.92, item.y));

    const x = item.x * width;
    const y = item.y * height;
    const direction = Math.sign(item.vx);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(direction, 1);
    ctx.fillStyle = item.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, item.size * 1.45, item.size * .72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-item.size * 1.2, 0);
    ctx.lineTo(-item.size * 2.05, -item.size * .75);
    ctx.lineTo(-item.size * 2.05, item.size * .75);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#112a2d";
    ctx.beginPath();
    ctx.arc(item.size * .68, -item.size * .14, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function draw(time) {
    const dt = Math.min(.05, (time - last) / 1000);
    last = time;
    ctx.clearRect(0, 0, width, height);
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, "#13768e");
    gradient.addColorStop(1, "#064a62");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = "rgba(218,247,224,.08)";
    ctx.lineWidth = 1;
    for (let y = 62; y < height; y += 46) {
      ctx.beginPath();
      for (let x = 0; x <= width; x += 12) {
        const wave = reducedMotion ? 0 : Math.sin(x * .025 + time * .001 + y) * 4;
        x ? ctx.lineTo(x, y + wave) : ctx.moveTo(x, y + wave);
      }
      ctx.stroke();
    }

    ripples.forEach(ripple => {
      ripple.age += dt;
      const radius = ripple.age * 85;
      ctx.strokeStyle = `rgba(217,237,114,${Math.max(0, 1 - ripple.age)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ripple.x, ripple.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      if (ripple.heart) {
        ctx.fillStyle = `rgba(255,189,73,${Math.max(0, 1 - ripple.age)})`;
        ctx.font = "bold 18px Georgia";
        ctx.fillText("♥", ripple.x, ripple.y - ripple.age * 20);
      }
    });
    ripples = ripples.filter(ripple => ripple.age < 1);

    feeds.forEach(food => {
      food.age += dt;
      food.y += dt * 7;
      ctx.fillStyle = "#f7b84d";
      ctx.beginPath();
      ctx.arc(food.x, food.y, 4, 0, Math.PI * 2);
      ctx.fill();
    });

    fish.forEach(item => drawFish(item, time, dt));
    requestAnimationFrame(draw);
  }

  bloopy.addEventListener("pointerdown", event => {
    dragging = true;
    dragPointer = event.pointerId;
    bloopy.setPointerCapture(event.pointerId);
    bloopy.classList.add("dragging");
    updateBloopy(localPoint(event));
  });
  bloopy.addEventListener("pointermove", event => {
    if (dragging && event.pointerId === dragPointer) updateBloopy(localPoint(event));
  });
  bloopy.addEventListener("pointerup", event => {
    if (event.pointerId !== dragPointer) return;
    dragging = false;
    dragPointer = null;
    bloopy.classList.remove("dragging");
    cards.forEach(card => card.classList.remove("bloopy-hover"));
  });
  tankWrap.addEventListener("pointermove", event => {
    if (!dragging) {
      const point = localPoint(event);
      const dx = Math.max(-1, Math.min(1, (point.x - pointer.x) / 120));
      const dy = Math.max(-1, Math.min(1, (point.y - pointer.y) / 120));
      eyes.forEach(eye => {
        eye.style.setProperty("--px", `${Math.round(dx) * 3}px`);
        eye.style.setProperty("--py", `${Math.round(dy) * 3}px`);
      });
    }
  });
  tankWrap.addEventListener("pointerdown", event => {
    if (event.target !== bloopy && !bloopy.contains(event.target)) feed(localPoint(event));
  });

  window.addEventListener("pointermove", event => {
    if (!dragging) return;
    const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest(".game-card");
    cards.forEach(card => card.classList.toggle("bloopy-hover", card === hit));
  });
  launchers.forEach(link => link.addEventListener("click", () => recordLaunch(link.dataset.launch)));
  motionToggle.addEventListener("click", () => setMotion(!reducedMotion));
  addEventListener("resize", resize);

  saveState();
  renderStats();
  setMotion(reducedMotion);
  resize();
  updateBloopy({ x: width * .64, y: height * .52 });
  requestAnimationFrame(draw);
})();
