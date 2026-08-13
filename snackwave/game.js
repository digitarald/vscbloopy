(() => {
  "use strict";

  const canvas = document.querySelector("#sea");
  const ctx = canvas.getContext("2d");
  const Rules = window.SnackwaveRules;
  const dom = {
    score: document.querySelector("#score"),
    timer: document.querySelector("#timer"),
    highScore: document.querySelector("#highScore"),
    coach: document.querySelector("#coach"),
    coachText: document.querySelector("#coachText"),
    combo: document.querySelector("#combo"),
    comboLabel: document.querySelector("#comboLabel"),
    comboValue: document.querySelector("#comboValue"),
    startScreen: document.querySelector("#startScreen"),
    endScreen: document.querySelector("#endScreen"),
    startButton: document.querySelector("#startButton"),
    muteButton: document.querySelector("#muteButton"),
    motionButton: document.querySelector("#motionButton"),
    restartButton: document.querySelector("#restartButton"),
    replayButton: document.querySelector("#replayButton"),
    againButton: document.querySelector("#againButton"),
    finalScore: document.querySelector("#finalScore"),
    scoreSummary: document.querySelector("#scoreSummary"),
    phraseTape: document.querySelector("#phraseTape"),
    phraseDuration: document.querySelector("#phraseDuration"),
    endKicker: document.querySelector("#endKicker"),
    secretBadge: document.querySelector("#secretBadge"),
    tidePulse: document.querySelector("#tidePulse"),
    signalStatus: document.querySelector("#signalStatus"),
    capacityText: document.querySelector("#capacityText"),
    capacityDetail: document.querySelector("#capacityDetail"),
    capacityLights: [...document.querySelectorAll(".capacity-lights i")],
    live: document.querySelector("#liveRegion"),
    snackKeys: [...document.querySelectorAll(".snack-key")],
  };

  const TAU = Math.PI * 2;
  const requestedDuration = Number(new URLSearchParams(location.search).get("duration"));
  const skipDemo = new URLSearchParams(location.search).has("skipDemo");
  const SESSION_SECONDS = Number.isFinite(requestedDuration) && requestedDuration > 0
    ? clamp(requestedDuration, 5, 90)
    : 75;
  const COLORS = {
    cream: "#fff2cd",
    deep: "#082638",
    ink: "#06151f",
    orange: "#ff5f36",
    yellow: "#ffd447",
    lime: "#b8e94a",
    aqua: "#5ee7d7",
    pink: "#ff88a7",
  };

  const FOODS = [
    { name: "Taco", color: COLORS.yellow, edge: "#f59a2d", waveform: "triangle", speed: 178, pitch: 110 },
    { name: "Donut", color: COLORS.pink, edge: "#ffb2c3", waveform: "sine", speed: 154, pitch: 147 },
    { name: "Fries", color: COLORS.orange, edge: "#ffd447", waveform: "square", speed: 205, pitch: 196 },
    { name: "Fizz", color: COLORS.aqua, edge: "#d7fff6", waveform: "sawtooth", speed: 188, pitch: 247 },
    { name: "Pickle", color: COLORS.lime, edge: "#eaff9e", waveform: "triangle", speed: 139, pitch: 82 },
  ];

  const FISH_BLUEPRINTS = [
    { id: 0, name: "Midge", note: "C", midi: 60, color: "#ff7551", accent: "#ffd447", x: 0.12, y: 0.29, vx: 27, size: 24 },
    { id: 1, name: "Tony", note: "E♭", midi: 63, color: "#5ee7d7", accent: "#0f8290", x: 0.76, y: 0.24, vx: -21, size: 31 },
    { id: 2, name: "Beans", note: "F", midi: 65, color: "#ffd447", accent: "#ff5f36", x: 0.39, y: 0.38, vx: 18, size: 22 },
    { id: 3, name: "Dr. Gill", note: "G", midi: 67, color: "#ff88a7", accent: "#fff2cd", x: 0.9, y: 0.48, vx: -32, size: 27 },
    { id: 4, name: "Wanda", note: "B♭", midi: 70, color: "#b8e94a", accent: "#2c8748", x: 0.22, y: 0.57, vx: 23, size: 35 },
    { id: 5, name: "Crumb", note: "C↑", midi: 72, color: "#9eb1ff", accent: "#fff2cd", x: 0.65, y: 0.61, vx: -18, size: 19 },
    { id: 6, name: "Janet", note: "D↑", midi: 74, color: "#ff9e54", accent: "#71313e", x: 0.48, y: 0.2, vx: 29, size: 25 },
  ];

  let width = 0;
  let height = 0;
  let dpr = 1;
  let audio = null;
  let state = "intro";
  let sessionStart = 0;
  let sessionDuration = SESSION_SECONDS;
  let lastFrame = performance.now();
  let score = 0;
  let highScore = safeNumber(localStorage.getItem("snackwave-high-score"));
  let muted = localStorage.getItem("snackwave-muted") === "true";
  let reducedMotion =
    localStorage.getItem("snackwave-reduced-motion") === "true" ||
    (!localStorage.getItem("snackwave-reduced-motion") && matchMedia("(prefers-reduced-motion: reduce)").matches);
  let waves = [];
  let particles = [];
  let floaters = [];
  let bubbles = [];
  let fish = [];
  let noteLog = [];
  let recentNotes = [];
  let discoveredPairs = new Set();
  let usedFoods = new Set();
  let harmonies = 0;
  let chords = 0;
  let lensHits = 0;
  let timingHits = 0;
  let emissions = 0;
  let transmissionCharge = Rules.MAX_TRANSMISSIONS;
  let capacityJammedUntil = 0;
  let lastBlockedSound = -Infinity;
  let sessionBestPhrase = [];
  let replayTimers = [];
  let demoTimers = [];
  let replayBursts = [];
  let coachTimer = 0;
  let comboTimer = 0;
  let elapsed = 0;
  let shake = 0;
  let secretProgress = 0;
  let secretUnlocked = false;
  let keyboardHolding = false;
  let keyboardHeldAt = 0;
  let demoLensHold = false;
  let lastTideStep = -1;
  let tidePhase = 0;
  let pointer = { x: 0, y: 0, active: false };
  let drag = { active: false, pointerId: null, offsetX: 0, offsetY: 0, started: 0, quipIndex: 0 };

  const bloopy = {
    x: 0,
    y: 0,
    radius: 62,
    gazeX: 0,
    gazeY: 0,
    gazeTick: 0,
    energy: 0,
    squish: 0,
    bubble: "",
    bubbleUntil: 0,
    releasePulse: 0,
    lastReleaseAt: -99,
    lastReleaseDelay: 0,
    lastReleaseCount: 0,
  };

  const moon = { x: 0, y: 0, radius: 20 };
  const lensTelemetry = {
    heldWaves: 0,
    heldRays: 0,
    maxDelay: 0,
  };
  const HOLD_QUIPS = [
    [1.15, "OH. WE'RE HOLDING HANDS."],
    [3.1, "I CAN FEEL B-FLAT."],
    [5.5, "THIS COUNTS AS OVERTIME."],
    [8.2, "PLEASE TELL MY AGENT."],
  ];

  function safeNumber(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function lerp(a, b, amount) {
    return a + (b - a) * amount;
  }

  function angleDifference(target, current) {
    let difference = (target - current + Math.PI) % TAU - Math.PI;
    if (difference < -Math.PI) difference += TAU;
    return difference;
  }

  function midiToFrequency(midi) {
    return 440 * 2 ** ((midi - 69) / 12);
  }

  function paddedScore(value) {
    return Math.round(value).toString().padStart(6, "0");
  }

  function formatRemaining(value) {
    const totalSeconds = Math.max(0, Math.ceil(value));
    return `${Math.floor(totalSeconds / 60)}:${(totalSeconds % 60).toString().padStart(2, "0")}`;
  }

  function resize() {
    width = innerWidth;
    height = innerHeight;
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    moon.x = width - clamp(width * 0.065, 48, 90);
    moon.y = clamp(height * 0.2, 118, 155);
    if (!bloopy.x) {
      bloopy.x = width * 0.54;
      bloopy.y = height * 0.49;
    } else {
      bloopy.x = clamp(bloopy.x, bloopy.radius, width - bloopy.radius);
      bloopy.y = clamp(bloopy.y, 120, height - 120);
    }
    if (!fish.length) resetFish();
  }

  function resetFish() {
    fish = FISH_BLUEPRINTS.map((item, index) => ({
      ...item,
      x: width * item.x,
      y: height * item.y,
      baseY: height * item.y,
      phase: index * 1.71,
      direction: Math.sign(item.vx),
      singing: 0,
      blink: 0,
      nextBlink: 1.5 + Math.random() * 3,
      lastSung: -Infinity,
      secret: false,
    }));
  }

  function initBubbles() {
    const count = reducedMotion ? 16 : 34;
    bubbles = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1 + Math.random() * 4,
      speed: 5 + Math.random() * 14,
      drift: Math.random() * TAU,
      alpha: 0.1 + Math.random() * 0.24,
    }));
  }

  function createAudio() {
    if (audio) {
      audio.context.resume();
      return;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const context = new AudioContext();
    const master = context.createGain();
    const compressor = context.createDynamicsCompressor();
    const wet = context.createGain();
    const convolver = context.createConvolver();
    master.gain.value = muted ? 0 : 0.7;
    compressor.threshold.value = -15;
    compressor.knee.value = 18;
    compressor.ratio.value = 5;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.18;
    master.connect(compressor);
    wet.gain.value = 0.18;
    wet.connect(compressor);
    convolver.connect(wet);
    compressor.connect(context.destination);

    const impulseLength = Math.floor(context.sampleRate * 1.7);
    const impulse = context.createBuffer(2, impulseLength, context.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < impulseLength; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / impulseLength) ** 2.7;
      }
    }
    convolver.buffer = impulse;

    const noiseLength = Math.floor(context.sampleRate * 0.4);
    const noiseBuffer = context.createBuffer(1, noiseLength, context.sampleRate);
    const noiseData = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseLength; i++) noiseData[i] = Math.random() * 2 - 1;

    audio = { context, master, wet, convolver, noiseBuffer };
    startAmbience();
  }

  function startAmbience() {
    if (!audio) return;
    const { context, master } = audio;
    const oscillator = context.createOscillator();
    const lfo = context.createOscillator();
    const lfoGain = context.createGain();
    const gain = context.createGain();
    const filter = context.createBiquadFilter();
    oscillator.type = "sine";
    oscillator.frequency.value = 54;
    lfo.frequency.value = 0.09;
    lfoGain.gain.value = 0.011;
    gain.gain.value = 0.018;
    filter.type = "lowpass";
    filter.frequency.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    oscillator.start();
    lfo.start();
    audio.ambience = { oscillator, lfo, gain };
  }

  function connectVoice(node, pan = 0, reverb = 0.2) {
    if (!audio) return;
    const panner = audio.context.createStereoPanner();
    const send = audio.context.createGain();
    panner.pan.value = clamp(pan, -0.85, 0.85);
    send.gain.value = reverb;
    node.connect(panner);
    panner.connect(audio.master);
    panner.connect(send);
    send.connect(audio.convolver);
  }

  function playSnack(foodIndex) {
    if (!audio) return;
    const food = FOODS[foodIndex];
    const now = audio.context.currentTime;
    const oscillator = audio.context.createOscillator();
    const gain = audio.context.createGain();
    const filter = audio.context.createBiquadFilter();
    oscillator.type = food.waveform;
    oscillator.frequency.setValueAtTime(food.pitch * 1.6, now);
    oscillator.frequency.exponentialRampToValueAtTime(food.pitch * 0.72, now + 0.16);
    filter.type = "bandpass";
    filter.frequency.value = 640 + foodIndex * 240;
    filter.Q.value = 1.1;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    oscillator.connect(filter);
    filter.connect(gain);
    connectVoice(gain, foodIndex / 3 - 0.65, 0.05);
    oscillator.start(now);
    oscillator.stop(now + 0.22);

    if (foodIndex === 3 || foodIndex === 4) {
      const noise = audio.context.createBufferSource();
      const noiseGain = audio.context.createGain();
      const noiseFilter = audio.context.createBiquadFilter();
      noise.buffer = audio.noiseBuffer;
      noiseFilter.type = "highpass";
      noiseFilter.frequency.value = foodIndex === 3 ? 2800 : 1100;
      noiseGain.gain.setValueAtTime(0.09, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
      noise.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      connectVoice(noiseGain, foodIndex / 3 - 0.65, 0.03);
      noise.start(now);
      noise.stop(now + 0.14);
    }
  }

  function playFishVoice(fishData, foodIndex, when = 0, gentle = false) {
    if (!audio) return;
    const { context } = audio;
    const start = Math.max(context.currentTime, when || context.currentTime);
    const frequency = midiToFrequency(fishData.midi);
    const voiceGain = context.createGain();
    const filter = context.createBiquadFilter();
    const oscillator = context.createOscillator();
    const overtone = context.createOscillator();
    const overtoneGain = context.createGain();
    const food = FOODS[foodIndex] || FOODS[0];
    oscillator.type = food.waveform;
    overtone.type = fishData.id % 2 ? "sine" : "triangle";
    oscillator.frequency.setValueAtTime(frequency * 0.995, start);
    oscillator.frequency.linearRampToValueAtTime(frequency, start + 0.08);
    overtone.frequency.value = frequency * (fishData.id % 3 === 0 ? 2.01 : 1.5);
    overtoneGain.gain.value = 0.11;
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1100 + fishData.midi * 12, start);
    filter.frequency.exponentialRampToValueAtTime(500, start + 0.75);
    filter.Q.value = 2.8;
    const peak = gentle ? 0.1 : 0.18;
    voiceGain.gain.setValueAtTime(0.0001, start);
    voiceGain.gain.exponentialRampToValueAtTime(peak, start + 0.028);
    voiceGain.gain.setValueAtTime(peak * 0.76, start + 0.17);
    voiceGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);
    oscillator.connect(filter);
    overtone.connect(overtoneGain);
    overtoneGain.connect(filter);
    filter.connect(voiceGain);
    connectVoice(voiceGain, fishData.x / Math.max(width, 1) * 1.5 - 0.75, 0.32);
    oscillator.start(start);
    overtone.start(start);
    oscillator.stop(start + 0.95);
    overtone.stop(start + 0.95);
  }

  function playSecretFanfare() {
    if (!audio) return;
    [72, 76, 79, 84].forEach((midi, index) => {
      playFishVoice({ midi, id: 1, x: moon.x }, index % FOODS.length, audio.context.currentTime + index * 0.12);
    });
  }

  function playTideClick(strong) {
    if (!audio || muted || state !== "playing") return;
    const now = audio.context.currentTime;
    const oscillator = audio.context.createOscillator();
    const gain = audio.context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = strong ? 520 : 390;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(strong ? 0.026 : 0.014, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    oscillator.connect(gain);
    gain.connect(audio.master);
    oscillator.start(now);
    oscillator.stop(now + 0.06);
  }

  function playChannelBlocked() {
    if (!audio || muted || performance.now() - lastBlockedSound < 180) return;
    lastBlockedSound = performance.now();
    const now = audio.context.currentTime;
    const oscillator = audio.context.createOscillator();
    const gain = audio.context.createGain();
    oscillator.type = "square";
    oscillator.frequency.setValueAtTime(92, now);
    oscillator.frequency.linearRampToValueAtTime(68, now + 0.08);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    oscillator.connect(gain);
    gain.connect(audio.master);
    oscillator.start(now);
    oscillator.stop(now + 0.1);
  }

  function playLensRelease(delay, count) {
    if (!audio || muted || !count) return;
    const now = audio.context.currentTime;
    const base = 280 + Math.min(180, delay * 150);
    [0, 7].slice(0, Math.min(2, count)).forEach((interval, index) => {
      const oscillator = audio.context.createOscillator();
      const gain = audio.context.createGain();
      oscillator.type = "triangle";
      oscillator.frequency.value = base * 2 ** (interval / 12);
      gain.gain.setValueAtTime(0.0001, now + index * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.07, now + 0.012 + index * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24 + index * 0.045);
      oscillator.connect(gain);
      connectVoice(gain, 0, 0.18);
      oscillator.start(now + index * 0.045);
      oscillator.stop(now + 0.27 + index * 0.045);
    });
  }

  function setMuted(nextMuted) {
    muted = nextMuted;
    localStorage.setItem("snackwave-muted", String(muted));
    dom.muteButton.setAttribute("aria-pressed", String(muted));
    dom.muteButton.innerHTML = muted
      ? '<span aria-hidden="true">×</span> MUTED'
      : '<span aria-hidden="true">◖</span> SOUND';
    if (audio) {
      audio.master.gain.cancelScheduledValues(audio.context.currentTime);
      audio.master.gain.setTargetAtTime(muted ? 0 : 0.7, audio.context.currentTime, 0.025);
    }
    announce(muted ? "Sound muted" : "Sound on");
  }

  function setReducedMotion(nextReduced) {
    reducedMotion = nextReduced;
    localStorage.setItem("snackwave-reduced-motion", String(reducedMotion));
    document.documentElement.classList.toggle("reduced-motion", reducedMotion);
    dom.motionButton.setAttribute("aria-pressed", String(reducedMotion));
    dom.motionButton.innerHTML = reducedMotion
      ? '<span aria-hidden="true">—</span> MOTION LOW'
      : '<span aria-hidden="true">≈</span> MOTION';
    initBubbles();
    announce(reducedMotion ? "Reduced motion on" : "Full motion on");
  }

  function announce(message) {
    dom.live.textContent = "";
    setTimeout(() => {
      dom.live.textContent = message;
    }, 20);
  }

  function snackOrigin(foodIndex) {
    const spread = Math.min(width * 0.72, 710);
    const left = (width - spread) / 2;
    return {
      x: left + (spread / 5) * (foodIndex + 0.5),
      y: height - (width < 540 ? 78 : 115),
    };
  }

  function activeTransmissionCount() {
    return waves.filter((wave) => !wave.demo && !wave.dead).length;
  }

  function updateSignalStatus() {
    const ready = Math.floor(transmissionCharge + 0.0001);
    const inFlight = activeTransmissionCount();
    dom.capacityLights.forEach((light, index) => light.classList.toggle("ready", index < ready));
    if (state === "demo") {
      dom.capacityText.textContent = "LENS TRAINING";
      dom.capacityDetail.textContent = "WATCH BLOOPY HOLD, THEN RELEASE";
    } else if (inFlight >= Rules.MAX_TRANSMISSIONS) {
      dom.capacityText.textContent = `${inFlight} AIRBORNE · CHANNEL FULL`;
      dom.capacityDetail.textContent = "BEND OR WAIT FOR A SIGNAL TO CLEAR";
    } else {
      dom.capacityText.textContent = `${ready} READY · ${inFlight} AIRBORNE`;
      if (ready < Rules.MAX_TRANSMISSIONS) {
        const remaining = (1 - (transmissionCharge % 1)) * Rules.RECHARGE_SECONDS;
        dom.capacityDetail.textContent = `NEXT SIGNAL ${remaining.toFixed(1)}s · MAX ${Rules.MAX_TRANSMISSIONS}`;
      } else {
        dom.capacityDetail.textContent = "CHANNELS RECHARGE IN 1.7s";
      }
    }
    dom.signalStatus.classList.toggle("jammed", performance.now() < capacityJammedUntil);
  }

  function updateTransmission(dt) {
    if (state === "playing") transmissionCharge = Rules.recharge(transmissionCharge, dt);
    updateSignalStatus();
  }

  function createWave(foodIndex, x, y, options = {}) {
    const food = FOODS[foodIndex];
    const rayCount = reducedMotion ? 30 : 64;
    const rays = [];
    for (let i = 0; i < rayCount; i++) {
      const angle = (i / rayCount) * TAU;
      rays.push({
        x,
        y,
        px: x,
        py: y,
        angle,
        baseAngle: angle,
        speed: food.speed,
        wasInside: false,
        lensTouched: false,
        heldByLens: false,
        delay: 0,
      });
    }
    waves.push({
      id: `${performance.now()}-${Math.random()}`,
      foodIndex,
      color: food.color,
      edge: food.edge,
      x,
      y,
      age: 0,
      rays,
      struck: new Set(),
      pendingHits: new Map(),
      snapshots: [],
      snapshotClock: 0,
      heldRayCount: 0,
      held: false,
      maxLensDelay: 0,
      wasHeldByLens: false,
      releaseRegistered: false,
      demo: !!options.demo,
      dead: false,
    });
    for (let i = 0; i < (reducedMotion ? 6 : 13); i++) {
      const angle = Math.random() * TAU;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * (30 + Math.random() * 85),
        vy: Math.sin(angle) * (30 + Math.random() * 85),
        age: 0,
        life: 0.35 + Math.random() * 0.45,
        color: food.color,
        size: 2 + Math.random() * 4,
        kind: "crumb",
      });
    }
  }

  function emitFood(foodIndex, input = "pointer") {
    if (state !== "playing") return false;
    createAudio();
    const inFlight = activeTransmissionCount();
    if (!Rules.canTransmit(transmissionCharge, inFlight)) {
      capacityJammedUntil = performance.now() + 430;
      playChannelBlocked();
      updateSignalStatus();
      const key = dom.snackKeys[foodIndex];
      key.classList.remove("pulse");
      void key.offsetWidth;
      key.classList.add("pulse");
      if (input === "keyboard") announce("Channel full. Bend or wait for a signal to clear.");
      return false;
    }
    transmissionCharge = Math.max(0, transmissionCharge - 1);
    const origin = snackOrigin(foodIndex);
    createWave(foodIndex, origin.x, origin.y);
    playSnack(foodIndex);
    usedFoods.add(foodIndex);
    emissions++;
    const key = dom.snackKeys[foodIndex];
    key.classList.remove("pulse");
    void key.offsetWidth;
    key.classList.add("pulse");
    setTimeout(() => key.classList.remove("pulse"), 420);
    if (emissions === 1) showCoach("WAVES WAKE FISH. HOLD BLOOPY IN ONE, THEN RELEASE.", 3800);
    if (emissions === 3 && lensHits === 0) showCoach("PASS THROUGH BLOOPY: ×1.35. DRAG + HOLD: ×3.", 4200);
    if (input === "keyboard") announce(`${FOODS[foodIndex].name} wave transmitted`);
    updateSignalStatus();
    return true;
  }

  function segmentDistance(x1, y1, x2, y2, px, py) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lengthSquared = dx * dx + dy * dy;
    if (!lengthSquared) return Math.hypot(px - x1, py - y1);
    const t = clamp(((px - x1) * dx + (py - y1) * dy) / lengthSquared, 0, 1);
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function registerLensRelease(delay, count, audible = true) {
    if (!count || delay <= 0) return;
    bloopy.lastReleaseAt = elapsed;
    bloopy.lastReleaseDelay = delay;
    bloopy.lastReleaseCount = count;
    bloopy.releasePulse = 1;
    if (audible) playLensRelease(delay, count);
  }

  function releaseLens() {
    const held = waves.filter((wave) => wave.held);
    const delay = held.reduce((maximum, wave) => Math.max(maximum, wave.maxLensDelay), 0);
    registerLensRelease(delay, held.length, true);
    held.forEach((wave) => {
      wave.releaseRegistered = true;
      wave.held = false;
    });
  }

  function updateWaves(dt) {
    lensTelemetry.heldWaves = 0;
    lensTelemetry.heldRays = 0;
    lensTelemetry.maxDelay = 0;
    const lensEngaged = drag.active || keyboardHolding || demoLensHold;
    for (const wave of waves) {
      wave.age += dt;
      wave.snapshotClock += dt;
      let activeRays = 0;
      let insideRayCount = 0;
      const wasWaveHeld = wave.held;
      for (const ray of wave.rays) {
        ray.px = ray.x;
        ray.py = ray.y;
        const distanceToLens = Math.hypot(ray.x - bloopy.x, ray.y - bloopy.y);
        const insideLens = distanceToLens < bloopy.radius * 0.95;
        if (insideLens) {
          insideRayCount++;
          const lensBearing = Math.atan2(bloopy.y - wave.y, bloopy.x - wave.x);
          const entryOffset = clamp(angleDifference(ray.baseAngle, lensBearing), -0.75, 0.75);
          const prismBend = -entryOffset * 0.34 + Math.sin(wave.age * 4 + ray.baseAngle * 2) * 0.045;
          ray.angle += angleDifference(ray.baseAngle + prismBend, ray.angle) * dt * 2.4;
          ray.speed = lerp(
            ray.speed,
            FOODS[wave.foodIndex].speed * (lensEngaged ? 0.035 : 0.34),
            dt * 7
          );
          ray.delay += dt * (lensEngaged ? 1 : 0.32);
          ray.lensTouched = true;
          ray.heldByLens ||= lensEngaged;
          wave.wasHeldByLens ||= lensEngaged;
          wave.maxLensDelay = Math.max(wave.maxLensDelay, ray.delay);
          bloopy.energy = Math.min(1, bloopy.energy + dt * 0.9);
        } else {
          const releaseBoost = ray.wasInside ? (lensEngaged ? 1.12 : 1.65) : 1;
          ray.speed = lerp(ray.speed, FOODS[wave.foodIndex].speed * releaseBoost, dt * 4.2);
        }
        ray.wasInside = insideLens;
        ray.x += Math.cos(ray.angle) * ray.speed * dt;
        ray.y += Math.sin(ray.angle) * ray.speed * dt;

        if (ray.x > -80 && ray.x < width + 80 && ray.y > -100 && ray.y < height + 100) activeRays++;
        for (const singer of fish) {
          if (wave.struck.has(singer.id)) continue;
          if (
            segmentDistance(ray.px, ray.py, ray.x, ray.y, singer.x, singer.y) <
            singer.size * (singer.secret ? 0.9 : 0.72)
          ) {
            const hit = wave.pendingHits.get(singer.id);
            const lensHit = {
              throughLens: ray.lensTouched || ray.delay > 0.04,
              delay: ray.delay,
              heldByLens: ray.heldByLens,
            };
            if (hit) {
              hit.lensHit.throughLens ||= lensHit.throughLens;
              hit.lensHit.heldByLens ||= lensHit.heldByLens;
              hit.lensHit.delay = Math.max(hit.lensHit.delay, lensHit.delay);
            } else {
              wave.pendingHits.set(singer.id, { singer, lensHit });
            }
          }
        }
      }

      wave.heldRayCount = insideRayCount;
      wave.held = lensEngaged && insideRayCount > 0;
      if (wave.held) {
        lensTelemetry.heldWaves++;
        lensTelemetry.heldRays += insideRayCount;
        lensTelemetry.maxDelay = Math.max(lensTelemetry.maxDelay, wave.maxLensDelay);
      } else if (wasWaveHeld && !wave.releaseRegistered) {
        registerLensRelease(wave.maxLensDelay, 1, false);
        wave.releaseRegistered = true;
      }

      for (const [fishId, pending] of wave.pendingHits) {
        if (strikeFish(pending.singer, wave, pending.lensHit)) {
          wave.struck.add(fishId);
          wave.pendingHits.delete(fishId);
        }
      }

      if (!reducedMotion && wave.snapshotClock > 0.09) {
        wave.snapshotClock = 0;
        wave.snapshots.push(wave.rays.map((ray) => [ray.x, ray.y]));
        if (wave.snapshots.length > 4) wave.snapshots.shift();
      }
      const ageLimit = 8.2 + (wave.wasHeldByLens ? Math.min(4, wave.maxLensDelay) : 0);
      wave.dead =
        (activeRays === 0 && wave.pendingHits.size === 0) ||
        (!wave.held && wave.age > ageLimit);
    }
    waves = waves.filter((wave) => !wave.dead);
    canvas.dataset.pendingHits = String(
      waves.reduce((total, wave) => total + wave.pendingHits.size, 0)
    );
  }

  function strikeFish(singer, wave, lensHit) {
    if (state !== "playing" || wave.demo) return false;
    const now = performance.now();
    if (now - singer.lastSung < Rules.NOTE_COOLDOWN_MS) return false;
    singer.lastSung = now;
    singer.singing = 0.78;
    singer.phase += 0.4;
    playFishVoice(singer, wave.foodIndex);

    recentNotes = recentNotes.filter((note) => now - note.absolute < 1450);
    const prior = recentNotes[recentNotes.length - 1];
    const uniqueRecent = [
      ...new Map(recentNotes.map((note) => [Rules.pitchClass(note.midi), note])).values(),
    ];
    let harmonyCount = 0;
    for (const note of uniqueRecent) {
      const interval = Math.abs(singer.midi - note.midi) % 12;
      if ([0, 3, 4, 5, 7, 8, 9].includes(interval)) harmonyCount++;
    }
    const sessionTime = (now - sessionStart) / 1000;
    const pair = `${wave.foodIndex}-${singer.id}`;
    const discovery = !discoveredPairs.has(pair);
    if (discovery) discoveredPairs.add(pair);
    const heldByLens = !!lensHit?.heldByLens;
    const chordWindow = heldByLens ? 650 : 280;
    const chordContext = recentNotes.filter(
      (note) => now - note.absolute < chordWindow && (!heldByLens || note.heldByLens)
    );
    const chord = Rules.hasDistinctChord(singer.midi, chordContext.map((note) => note.midi));
    const throughLens = !!lensHit?.throughLens;
    const scoreResult = Rules.calculateNoteScore({
      harmonyCount,
      timingAccuracy: Rules.timingAccuracy(sessionTime),
      variedFish: !prior || prior.fishId !== singer.id,
      variedFood: !prior || prior.foodIndex !== wave.foodIndex,
      discovery,
      chord,
      throughLens,
      heldByLens,
      lensDelay: lensHit?.delay || 0,
    });
    const gain = scoreResult.total;

    if (harmonyCount > 0) harmonies++;
    if (scoreResult.timingBonus > 0) timingHits++;
    if (throughLens) {
      lensHits++;
      bloopy.squish = 1;
      if (lensHits === 1) showCoach("YES. LENS NOTES MULTIPLY THE WHOLE SIGNAL—NOW RELEASE A CHORD.", 4400);
    }
    if (chord) {
      chords++;
      showCombo("THREE-PITCH SANDWICH", scoreResult.chordBonus);
      shake = reducedMotion ? 0 : 6;
      const pitches = [
        ...new Map(chordContext.map((note) => [Rules.pitchClass(note.midi), note.note])).values(),
      ].slice(-2);
      announce(`Distinct chord: ${pitches.join(", ")}, and ${singer.note}`);
    } else if (throughLens) {
      showCombo(`LENS ×${scoreResult.lensMultiplier.toFixed(2)}`, gain - scoreResult.subtotal);
    } else if (harmonyCount >= 2) {
      showCombo("BUTTERY HARMONY", harmonyCount * 16);
    }

    score += gain;
    const logEntry = {
      time: sessionTime,
      absolute: now,
      midi: singer.midi,
      note: singer.note,
      fishId: singer.id,
      fishName: singer.name,
      foodIndex: wave.foodIndex,
      color: singer.color,
      gain,
      throughLens,
      lensDelay: lensHit?.delay || 0,
      lensMultiplier: scoreResult.lensMultiplier,
      heldByLens,
      timingBonus: scoreResult.timingBonus,
      chord,
      x: singer.x,
      y: singer.y,
    };
    noteLog.push(logEntry);
    canvas.dataset.resolvedNotes = String(noteLog.length);
    recentNotes.push(logEntry);
    dom.score.textContent = paddedScore(score);
    const rewardTag = discovery
      ? "NEW"
      : throughLens
        ? `×${scoreResult.lensMultiplier.toFixed(1)}`
        : scoreResult.timingBonus >= 12
          ? "ON TIDE"
          : "";
    makeScoreFloater(singer, gain, rewardTag, throughLens ? COLORS.aqua : COLORS.cream);
    burstAt(singer.x, singer.y, singer.color, throughLens ? 18 : 11);
    return true;
  }

  function burstAt(x, y, color, amount = 12) {
    const count = reducedMotion ? Math.min(amount, 5) : amount;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * TAU + Math.random() * 0.25;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * (38 + Math.random() * 105),
        vy: Math.sin(angle) * (38 + Math.random() * 105),
        age: 0,
        life: 0.45 + Math.random() * 0.55,
        color,
        size: 2 + Math.random() * 5,
        kind: i % 3 ? "dot" : "star",
      });
    }
  }

  function makeFloater(x, y, text, color, life = 1) {
    floaters.push({ x, y, text, color, age: 0, life, kind: "label" });
  }

  function makeScoreFloater(singer, value, tag, color) {
    const existing = floaters.find(
      (floater) =>
        floater.kind === "score" &&
        floater.age < 0.38 &&
        (floater.fishId === singer.id || Math.hypot(floater.x - singer.x, floater.y - singer.y) < 86)
    );
    if (existing) {
      existing.value += value;
      existing.tag = existing.tag || tag;
      existing.text = `+${existing.value}${existing.tag ? ` · ${existing.tag}` : ""}`;
      existing.x = singer.x;
      existing.y = singer.y - singer.size - 6;
      existing.age = 0;
      existing.life = 1.05;
      return;
    }
    floaters.push({
      x: singer.x,
      y: singer.y - singer.size - 6,
      text: `+${value}${tag ? ` · ${tag}` : ""}`,
      value,
      tag,
      fishId: singer.id,
      color,
      age: 0,
      life: 1.05,
      kind: "score",
    });
  }

  function showCoach(message, duration = 3300) {
    clearTimeout(coachTimer);
    dom.coachText.textContent = message;
    dom.coach.classList.add("show");
    dom.coach.setAttribute("aria-hidden", "false");
    coachTimer = setTimeout(() => {
      dom.coach.classList.remove("show");
      dom.coach.setAttribute("aria-hidden", "true");
    }, duration);
  }

  function showCombo(label, value) {
    clearTimeout(comboTimer);
    dom.comboLabel.textContent = label;
    dom.comboValue.textContent = `+${value}`;
    dom.combo.classList.remove("pop");
    void dom.combo.offsetWidth;
    dom.combo.classList.add("pop");
    comboTimer = setTimeout(() => dom.combo.classList.remove("pop"), 1300);
  }

  function updateFish(dt) {
    const bottomLimit = height - (width < 540 ? 105 : 145);
    for (const singer of fish) {
      singer.x += singer.vx * dt;
      singer.phase += dt * (0.7 + Math.abs(singer.vx) / 90);
      singer.y = singer.baseY + Math.sin(singer.phase) * (singer.secret ? 9 : 14);
      singer.singing = Math.max(0, singer.singing - dt);
      singer.blink += dt;
      if (singer.blink > singer.nextBlink) {
        singer.blink = -0.13;
        singer.nextBlink = 2 + Math.random() * 4;
      }
      if (singer.x < -singer.size * 2) {
        singer.x = width + singer.size * 2;
        singer.direction = -1;
      } else if (singer.x > width + singer.size * 2) {
        singer.x = -singer.size * 2;
        singer.direction = 1;
      }
      singer.baseY = clamp(singer.baseY, 145, bottomLimit);
      singer.direction = Math.sign(singer.vx);
    }
  }

  function updateParticles(dt) {
    for (const particle of particles) {
      particle.age += dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= 0.986;
      particle.vy *= 0.986;
      particle.vy += particle.kind === "crumb" ? 12 * dt : -8 * dt;
    }
    particles = particles.filter((particle) => particle.age < particle.life);

    for (const floater of floaters) {
      floater.age += dt;
      floater.y -= dt * 27;
    }
    floaters = floaters.filter((floater) => floater.age < floater.life);

    for (const bubble of bubbles) {
      bubble.y -= bubble.speed * dt;
      bubble.x += Math.sin(elapsed * 0.6 + bubble.drift) * 3 * dt;
      if (bubble.y < -10) {
        bubble.y = height + 10;
        bubble.x = Math.random() * width;
      }
    }
  }

  function updateBloopy(dt, now) {
    bloopy.energy = Math.max(0, bloopy.energy - dt * 0.42);
    bloopy.squish = Math.max(0, bloopy.squish - dt * 2.8);
    bloopy.releasePulse = Math.max(0, bloopy.releasePulse - dt * 1.7);
    canvas.dataset.bloopyX = String(Math.round(bloopy.x));
    canvas.dataset.bloopyY = String(Math.round(bloopy.y));
    if (pointer.active && now - bloopy.gazeTick > 170) {
      const angle = Math.atan2(pointer.y - bloopy.y, pointer.x - bloopy.x);
      const snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
      bloopy.gazeX = Math.cos(snapped);
      bloopy.gazeY = Math.sin(snapped);
      bloopy.gazeTick = now;
    }

    const held = drag.active || keyboardHolding;
    if (held) {
      const heldFor = drag.active ? (now - drag.started) / 1000 : (now - keyboardHeldAt) / 1000;
      const nextQuip = HOLD_QUIPS[drag.quipIndex];
      if (nextQuip && heldFor > nextQuip[0]) {
        bloopy.bubble = nextQuip[1];
        bloopy.bubbleUntil = now + 1750;
        drag.quipIndex++;
      }
    }

    if (state === "playing" && usedFoods.size === FOODS.length && held) {
      const nearMoon = Math.hypot(bloopy.x - moon.x, bloopy.y - moon.y) < bloopy.radius + moon.radius + 8;
      secretProgress = nearMoon ? secretProgress + dt : Math.max(0, secretProgress - dt * 0.7);
      if (secretProgress >= 1.55 && !secretUnlocked) unlockSecret();
    } else {
      secretProgress = Math.max(0, secretProgress - dt * 0.6);
    }
  }

  function updateTidePulse(now) {
    if (state !== "playing") return;
    const sessionTime = Math.max(0, (now - sessionStart) / 1000);
    const step = Math.floor(sessionTime / Rules.TIDE_INTERVAL);
    tidePhase = (sessionTime % Rules.TIDE_INTERVAL) / Rules.TIDE_INTERVAL;
    if (step === lastTideStep) return;
    lastTideStep = step;
    const strong = step % 2 === 0;
    dom.tidePulse.classList.remove("beat", "strong");
    void dom.tidePulse.offsetWidth;
    dom.tidePulse.classList.add("beat");
    dom.tidePulse.classList.toggle("strong", strong);
    playTideClick(strong);
  }

  function unlockSecret() {
    secretUnlocked = true;
    score += 777;
    dom.score.textContent = paddedScore(score);
    dom.secretBadge.hidden = false;
    dom.endKicker.textContent = "THE FORBIDDEN FREQUENCY WAS BRIEFLY LEGAL";
    bloopy.bubble = "I KNEW THE MOON WAS A BUTTON.";
    bloopy.bubbleUntil = performance.now() + 3500;
    showCombo("GOLDEN SARDINE", 777);
    announce("Secret frequency found. The Golden Sardine joins the broadcast.");
    playSecretFanfare();
    const golden = {
      id: 99,
      name: "The Management",
      note: "C✦",
      midi: 84,
      color: "#ffe267",
      accent: "#fff8b5",
      x: moon.x,
      y: moon.y + 45,
      baseY: moon.y + 45,
      phase: 0,
      vx: -38,
      size: 18,
      direction: -1,
      singing: 1.4,
      blink: 0,
      nextBlink: 10,
      lastSung: -Infinity,
      secret: true,
    };
    fish.push(golden);
    burstAt(moon.x, moon.y, COLORS.yellow, 36);
    localStorage.setItem("snackwave-secret-found", "true");
  }

  function setSnackKeysDisabled(disabled) {
    dom.snackKeys.forEach((button) => {
      button.disabled = disabled;
    });
  }

  function beginBroadcast() {
    state = "playing";
    sessionStart = performance.now();
    lastTideStep = -1;
    transmissionCharge = Rules.MAX_TRANSMISSIONS;
    setSnackKeysDisabled(false);
    dom.timer.textContent = formatRemaining(sessionDuration);
    showCoach("YOUR TURN: HOLD BLOOPY IN A WAVE, THEN RELEASE THE CHORD.", 4200);
    announce("Broadcast started. Lens notes multiply the full signal.");
    updateSignalStatus();
  }

  function beginLensDemo() {
    state = "demo";
    demoLensHold = true;
    setSnackKeysDisabled(true);
    dom.timer.textContent = "DEMO";
    showCoach("MANDATORY FIELD TEST: BLOOPY IS HOLDING ONE SIGNAL.", 3000);
    const originY = clamp(bloopy.y + 145, bloopy.y + 95, height - 125);
    demoTimers.push(
      setTimeout(() => {
        createWave(3, bloopy.x, originY, { demo: true });
        playSnack(3);
      }, 220),
      setTimeout(() => {
        showCoach("SEE THE PACKET COUNT? HOLDING BUILDS DELAY—RELEASE MAKES CASCADES.", 2600);
      }, 1550),
      setTimeout(() => {
        demoLensHold = false;
        releaseLens();
        bloopy.bubble = "SIGNAL RELEASED. EXTREMELY PROFESSIONAL.";
        bloopy.bubbleUntil = performance.now() + 1600;
      }, 3450),
      setTimeout(() => {
        waves = [];
        localStorage.setItem("snackwave-lens-demo-seen", "true");
        beginBroadcast();
      }, 4700)
    );
    updateSignalStatus();
  }

  function startGame() {
    createAudio();
    clearReplayTimers();
    demoTimers.forEach(clearTimeout);
    demoTimers = [];
    state = "resetting";
    score = 0;
    waves = [];
    particles = [];
    floaters = [];
    noteLog = [];
    recentNotes = [];
    discoveredPairs = new Set();
    usedFoods = new Set();
    harmonies = 0;
    chords = 0;
    lensHits = 0;
    timingHits = 0;
    emissions = 0;
    transmissionCharge = Rules.MAX_TRANSMISSIONS;
    elapsed = 0;
    secretProgress = 0;
    secretUnlocked = false;
    keyboardHolding = false;
    keyboardHeldAt = 0;
    demoLensHold = false;
    lastTideStep = -1;
    drag.quipIndex = 0;
    bloopy.x = width * 0.54;
    bloopy.y = height * 0.48;
    bloopy.bubble = "";
    resetFish();
    dom.secretBadge.hidden = true;
    dom.score.textContent = paddedScore(0);
    dom.timer.textContent = formatRemaining(sessionDuration);
    dom.startScreen.hidden = true;
    dom.endScreen.hidden = true;
    dom.endKicker.textContent = "THE FISH HAVE FILED THEIR REPORT";
    canvas.dataset.lensHeld = "false";
    canvas.dataset.resolvedNotes = "0";
    canvas.dataset.pendingHits = "0";
    const needsDemo = !skipDemo && localStorage.getItem("snackwave-lens-demo-seen") !== "true";
    if (needsDemo) beginLensDemo();
    else beginBroadcast();
    canvas.focus({ preventScroll: true });
  }

  function restartGame() {
    if (state === "intro") {
      startGame();
      return;
    }
    startGame();
  }

  function endGame() {
    if (state !== "playing") return;
    state = "ended";
    waves = [];
    sessionBestPhrase = findBestPhrase(noteLog);
    if (score > highScore) {
      highScore = score;
      localStorage.setItem("snackwave-high-score", String(Math.round(highScore)));
      localStorage.setItem("snackwave-best-phrase", JSON.stringify(sessionBestPhrase));
    }
    dom.highScore.textContent = paddedScore(highScore);
    dom.finalScore.textContent = paddedScore(score);
    dom.scoreSummary.textContent = `${lensHits} lens notes · ${chords} chords · ${timingHits} tide hits`;
    renderPhrase(sessionBestPhrase);
    dom.endScreen.hidden = false;
    announce(`Broadcast complete. Score ${Math.round(score)}. Your best phrase has ${sessionBestPhrase.length} notes.`);
    if (sessionBestPhrase.length && !muted) {
      replayTimers.push(setTimeout(() => replayPhrase(sessionBestPhrase), 650));
    }
    dom.againButton.focus({ preventScroll: true });
  }

  function findBestPhrase(log) {
    if (!log.length) return [];
    let best = [];
    let bestValue = -1;
    for (let start = 0; start < log.length; start++) {
      const windowNotes = log.filter(
        (note) => note.time >= log[start].time && note.time <= log[start].time + 5.2
      );
      const phrase = curatePhrase(windowNotes);
      if (!phrase.length) continue;
      const pitchVariety = new Set(phrase.map((note) => Rules.pitchClass(note.midi))).size;
      const fishVariety = new Set(phrase.map((note) => note.fishId)).size;
      const lensNotes = phrase.filter((note) => note.throughLens).length;
      const span = phrase[phrase.length - 1].time - phrase[0].time;
      const repeatedPitches = phrase.length - pitchVariety;
      const densityPenalty = Math.max(0, phrase.length - Math.max(3, span * 2.4)) * 55;
      const value =
        phrase.reduce((sum, note) => sum + Math.min(note.gain, 320), 0) +
        pitchVariety * 90 +
        fishVariety * 35 +
        lensNotes * 75 +
        Math.min(4, span) * 35 -
        repeatedPitches * 32 -
        densityPenalty;
      if (value > bestValue) {
        bestValue = value;
        best = phrase;
      }
    }
    const startTime = best[0]?.time || 0;
    return best.map((note) => ({ ...note, offset: note.time - startTime }));
  }

  function curatePhrase(notes) {
    const curated = [];
    for (const note of notes) {
      const previous = curated[curated.length - 1];
      if (previous && note.time - previous.time < 0.14) continue;
      if (
        previous &&
        Rules.pitchClass(previous.midi) === Rules.pitchClass(note.midi) &&
        note.time - previous.time < 0.55
      ) continue;
      curated.push(note);
      if (curated.length >= 8) break;
    }
    return curated;
  }

  function renderPhrase(phrase) {
    dom.phraseTape.replaceChildren();
    if (!phrase.length) {
      const empty = document.createElement("p");
      empty.className = "phrase-empty";
      empty.textContent = "A beautiful silence. The fish respect your boundaries.";
      dom.phraseTape.append(empty);
      dom.phraseDuration.textContent = "0.0 SEC";
      dom.replayButton.disabled = true;
      return;
    }
    dom.replayButton.disabled = false;
    const minMidi = Math.min(...phrase.map((note) => note.midi));
    const maxMidi = Math.max(...phrase.map((note) => note.midi));
    const midiRange = Math.max(1, maxMidi - minMidi);
    const totalDuration = Math.max(0.4, phrase[phrase.length - 1].offset);
    phrase.forEach((note, index) => {
      const chip = document.createElement("span");
      chip.className = "phrase-note";
      chip.style.background = note.color;
      const contour = ((maxMidi - note.midi) / midiRange) * 32;
      const previousOffset = phrase[index - 1]?.offset ?? note.offset;
      const timeGap = index ? clamp(((note.offset - previousOffset) / totalDuration) * 80, 0, 22) : 0;
      chip.style.setProperty("--contour", `${contour.toFixed(1)}px`);
      chip.style.marginLeft = `${timeGap.toFixed(1)}px`;
      chip.innerHTML = `<b>${note.note}</b><small>${note.fishName}</small>`;
      chip.title = `${note.fishName} sang ${note.note} via ${FOODS[note.foodIndex].name}`;
      dom.phraseTape.append(chip);
    });
    const duration = phrase[phrase.length - 1].offset;
    dom.phraseDuration.textContent = `${duration.toFixed(1)} SEC`;
  }

  function clearReplayTimers() {
    replayTimers.forEach(clearTimeout);
    replayTimers = [];
    replayBursts = [];
  }

  function replayPhrase(phrase) {
    if (!phrase.length) return;
    createAudio();
    clearReplayTimers();
    const audioStart = audio ? audio.context.currentTime + 0.06 : 0;
    phrase.forEach((note) => {
      if (audio) {
        playFishVoice(
          { midi: note.midi, id: note.fishId, x: note.x || width / 2 },
          note.foodIndex,
          audioStart + note.offset,
          true
        );
      }
      replayTimers.push(
        setTimeout(() => {
          replayBursts.push({ x: note.x || width / 2, y: note.y || height / 2, age: 0, color: note.color });
          const singer = fish.find((item) => item.id === note.fishId);
          if (singer) singer.singing = 0.7;
        }, note.offset * 1000)
      );
    });
    announce("Replaying your best phrase");
  }

  function drawBackground(now) {
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, "#0b4252");
    gradient.addColorStop(0.42, "#0a3447");
    gradient.addColorStop(1, "#061a28");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.globalAlpha = reducedMotion ? 0.07 : 0.12;
    ctx.fillStyle = COLORS.aqua;
    for (let i = 0; i < 7; i++) {
      const topX = width * (0.02 + i * 0.17);
      const sway = reducedMotion ? 0 : Math.sin(now * 0.00015 + i) * 30;
      ctx.beginPath();
      ctx.moveTo(topX, 0);
      ctx.lineTo(topX + 80 + sway, height);
      ctx.lineTo(topX + 210 + sway, height);
      ctx.lineTo(topX + 35, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.17;
    ctx.strokeStyle = COLORS.aqua;
    ctx.lineWidth = 1;
    const gridY = Math.max(150, height * 0.67);
    for (let y = gridY; y < height; y += 27) {
      ctx.beginPath();
      for (let x = 0; x <= width; x += 22) {
        const waveY = y + Math.sin(x * 0.024 + elapsed * 0.7 + y) * 2;
        if (x === 0) ctx.moveTo(x, waveY);
        else ctx.lineTo(x, waveY);
      }
      ctx.stroke();
    }
    ctx.restore();

    drawScenery();
    for (const bubble of bubbles) {
      ctx.globalAlpha = bubble.alpha;
      ctx.strokeStyle = COLORS.cream;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(bubble.x, bubble.y, bubble.r, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawScenery() {
    ctx.save();
    ctx.fillStyle = "rgba(2, 14, 21, 0.48)";
    ctx.beginPath();
    ctx.moveTo(0, height);
    ctx.lineTo(0, height - 130);
    for (let x = 0; x <= width; x += 80) {
      ctx.lineTo(x, height - 125 - Math.sin(x * 0.019) * 22);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    for (let i = 0; i < 9; i++) {
      const x = (i / 8) * width + Math.sin(i * 4.1) * 35;
      const base = height - 90;
      ctx.strokeStyle = i % 3 === 0 ? "#c44837" : "#17616b";
      ctx.lineWidth = 7 + (i % 3) * 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x, base);
      ctx.quadraticCurveTo(x - 25, base - 45, x + Math.sin(i) * 30, base - 96 - (i % 4) * 17);
      ctx.stroke();
    }

    ctx.fillStyle = "rgba(255, 242, 205, 0.08)";
    ctx.font = '900 10px "Courier New", monospace';
    ctx.textAlign = "left";
    ctx.fillText("PROPERTY OF MALL LEVEL B2", 24, height - 125);
    ctx.restore();
  }

  function drawMoon() {
    ctx.save();
    const found = secretUnlocked;
    const glow = ctx.createRadialGradient(moon.x, moon.y, 2, moon.x, moon.y, moon.radius * 3);
    glow.addColorStop(0, found ? "rgba(255,226,103,.7)" : "rgba(255,242,205,.22)");
    glow.addColorStop(1, "rgba(255,242,205,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(moon.x, moon.y, moon.radius * 3, 0, TAU);
    ctx.fill();
    ctx.fillStyle = found ? COLORS.yellow : "rgba(255,242,205,.78)";
    ctx.beginPath();
    ctx.arc(moon.x, moon.y, moon.radius, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#0b3a4b";
    ctx.beginPath();
    ctx.arc(moon.x + 8, moon.y - 5, moon.radius * 0.9, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(255,242,205,.46)";
    ctx.font = '700 8px "Courier New", monospace';
    ctx.textAlign = "center";
    ctx.fillText(found ? "ON AIR" : "DEAD AIR", moon.x, moon.y + 35);
    if (usedFoods.size === FOODS.length && !secretUnlocked) {
      ctx.globalAlpha = 0.55 + Math.sin(elapsed * 3) * 0.25;
      ctx.strokeStyle = COLORS.yellow;
      ctx.setLineDash([2, 5]);
      ctx.beginPath();
      ctx.arc(moon.x, moon.y, moon.radius + 10, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawWave(wave) {
    ctx.save();
    ctx.lineJoin = "round";
    for (let snapshotIndex = 0; snapshotIndex < wave.snapshots.length; snapshotIndex++) {
      const snapshot = wave.snapshots[snapshotIndex];
      ctx.globalAlpha = 0.035 + (snapshotIndex / wave.snapshots.length) * 0.08;
      ctx.strokeStyle = wave.color;
      ctx.lineWidth = 1.2;
      drawPointLoop(snapshot);
    }
    const points = wave.rays.map((ray) => [ray.x, ray.y]);
    const fade = clamp(1 - wave.age / 10, 0, 1);
    ctx.globalAlpha = 0.16 * fade;
    ctx.strokeStyle = wave.edge;
    ctx.lineWidth = 8;
    drawPointLoop(points);
    ctx.globalAlpha = 0.78 * fade;
    ctx.strokeStyle = wave.color;
    ctx.lineWidth = 2;
    drawPointLoop(points);
    ctx.globalAlpha = 0.44 * fade;
    ctx.setLineDash([2, 9]);
    ctx.lineDashOffset = -elapsed * 15;
    ctx.strokeStyle = COLORS.cream;
    ctx.lineWidth = 1;
    drawPointLoop(points);
    const packets = wave.rays.filter((ray) => ray.wasInside);
    if (packets.length) {
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.95;
      packets.forEach((ray, index) => {
        if (index % Math.max(1, Math.ceil(packets.length / 9)) !== 0) return;
        ctx.fillStyle = wave.color;
        ctx.strokeStyle = COLORS.cream;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(ray.x, ray.y, 3.5 + Math.min(3, ray.delay * 2), 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(ray.x, ray.y);
        ctx.lineTo(
          ray.x - Math.cos(ray.angle) * (8 + ray.delay * 6),
          ray.y - Math.sin(ray.angle) * (8 + ray.delay * 6)
        );
        ctx.stroke();
      });
    }
    ctx.restore();
  }

  function drawPointLoop(points) {
    if (!points.length) return;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
    ctx.stroke();
  }

  function drawFish(singer) {
    ctx.save();
    ctx.translate(singer.x, singer.y);
    const facing = singer.direction >= 0 ? 1 : -1;
    ctx.scale(facing, 1);
    const singPulse = singer.singing > 0 ? 1 + Math.sin(singer.singing * 30) * 0.08 : 1;
    ctx.scale(singPulse, 1 / singPulse);
    if (singer.singing > 0) {
      ctx.globalAlpha = clamp(singer.singing * 0.7, 0, 0.5);
      ctx.strokeStyle = singer.color;
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, singer.size + 8 + i * 8 + (1 - singer.singing) * 8, 0, TAU);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    ctx.fillStyle = singer.accent;
    ctx.beginPath();
    ctx.moveTo(-singer.size * 0.75, 0);
    ctx.lineTo(-singer.size * 1.45, -singer.size * 0.75);
    ctx.lineTo(-singer.size * 1.3, singer.size * 0.8);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = singer.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, singer.size, singer.size * 0.64, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 2;
    ctx.stroke();

    if (!singer.secret) {
      ctx.strokeStyle = singer.accent;
      ctx.lineWidth = Math.max(3, singer.size * 0.16);
      ctx.beginPath();
      ctx.moveTo(-singer.size * 0.22, -singer.size * 0.52);
      ctx.quadraticCurveTo(-singer.size * 0.08, 0, -singer.size * 0.18, singer.size * 0.53);
      ctx.stroke();
    } else {
      ctx.fillStyle = COLORS.orange;
      ctx.font = '900 12px "Cooper Black", Georgia, serif';
      ctx.textAlign = "center";
      ctx.fillText("✦", -2, 4);
    }

    const eyeClosed = singer.blink < 0;
    const eyeX = singer.size * 0.48;
    const eyeY = -singer.size * 0.16;
    ctx.strokeStyle = COLORS.ink;
    ctx.fillStyle = COLORS.cream;
    ctx.lineWidth = 1.5;
    if (eyeClosed) {
      ctx.beginPath();
      ctx.moveTo(eyeX - 3, eyeY);
      ctx.lineTo(eyeX + 3, eyeY);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(eyeX, eyeY, singer.size * 0.13 + 1, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = COLORS.ink;
      ctx.beginPath();
      ctx.arc(eyeX + 1.5, eyeY, Math.max(1.5, singer.size * 0.055), 0, TAU);
      ctx.fill();
    }

    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    if (singer.singing > 0) {
      ctx.ellipse(singer.size * 0.88, singer.size * 0.13, 4 + singer.singing * 3, 3, 0, 0, TAU);
    } else {
      ctx.moveTo(singer.size * 0.78, singer.size * 0.16);
      ctx.lineTo(singer.size * 0.98, singer.size * 0.16);
    }
    ctx.stroke();

    if (singer.singing > 0.12) {
      ctx.scale(facing, 1);
      ctx.fillStyle = COLORS.cream;
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 2;
      const label = singer.secret ? "C✦  (executive register)" : `${singer.note}  ${singer.name}`;
      ctx.font = `900 ${singer.secret ? 9 : 10}px "Avenir Next Condensed", sans-serif`;
      const labelWidth = ctx.measureText(label).width + 16;
      roundedRect(-labelWidth / 2, -singer.size - 34, labelWidth, 22, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = COLORS.ink;
      ctx.textAlign = "center";
      ctx.fillText(label, 0, -singer.size - 19);
    }
    ctx.restore();
  }

  function roundedRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawBloopy(now) {
    ctx.save();
    ctx.translate(bloopy.x, bloopy.y);
    const held = drag.active || keyboardHolding;
    const stretch = held ? 1.06 : 1;
    const squishX = 1 + bloopy.squish * 0.14;
    const squishY = 1 - bloopy.squish * 0.12;
    ctx.scale(squishX, squishY * stretch);

    const glow = ctx.createRadialGradient(0, 0, bloopy.radius * 0.2, 0, 0, bloopy.radius * 1.65);
    glow.addColorStop(0, `rgba(94,231,215,${0.2 + bloopy.energy * 0.24})`);
    glow.addColorStop(1, "rgba(94,231,215,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, bloopy.radius * 1.65, 0, TAU);
    ctx.fill();

    ctx.beginPath();
    const pointCount = reducedMotion ? 12 : 18;
    for (let i = 0; i <= pointCount; i++) {
      const angle = (i / pointCount) * TAU;
      const wobble = reducedMotion
        ? 1
        : 1 + Math.sin(angle * 3 + elapsed * 2.2) * 0.035 + Math.cos(angle * 5 - elapsed * 1.4) * 0.025;
      const bottomWeight = Math.sin(angle) > 0 ? 1.07 : 0.98;
      const radius = bloopy.radius * wobble * bottomWeight;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = `rgba(94, 231, 215, ${0.54 + bloopy.energy * 0.22})`;
    ctx.fill();
    ctx.strokeStyle = COLORS.cream;
    ctx.lineWidth = held ? 3 : 2;
    ctx.stroke();

    ctx.save();
    ctx.clip();
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = COLORS.cream;
    ctx.lineWidth = 2;
    for (let y = -55; y < 60; y += 14) {
      ctx.beginPath();
      ctx.moveTo(-65, y);
      ctx.quadraticCurveTo(0, y + Math.sin(y + elapsed) * 8, 65, y);
      ctx.stroke();
    }
    ctx.restore();

    const gazeX = bloopy.gazeX * 4.5;
    const gazeY = bloopy.gazeY * 3.5;
    const blink = Math.sin(elapsed * 0.37) > 0.994;
    [-19, 19].forEach((eyeX) => {
      ctx.fillStyle = COLORS.cream;
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 2;
      if (blink) {
        ctx.beginPath();
        ctx.moveTo(eyeX - 7, -5);
        ctx.lineTo(eyeX + 7, -5);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.ellipse(eyeX, -7, 10, 12, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = COLORS.ink;
        ctx.beginPath();
        ctx.arc(eyeX + gazeX, -7 + gazeY, 4.1, 0, TAU);
        ctx.fill();
      }
    });

    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    if (bloopy.energy > 0.25) {
      ctx.arc(0, 18, 9, 0.1, Math.PI - 0.1);
    } else {
      ctx.moveTo(-7, 20);
      ctx.quadraticCurveTo(0, 24, 8, 19);
    }
    ctx.stroke();

    ctx.fillStyle = COLORS.cream;
    ctx.font = '900 8px "Courier New", monospace';
    ctx.textAlign = "center";
    ctx.fillText(held ? "ACOUSTIC LENS: HELD" : "BLOOPY // DRAG ME", 0, bloopy.radius + 21);

    if (secretProgress > 0 && !secretUnlocked) {
      ctx.strokeStyle = COLORS.yellow;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, bloopy.radius + 8, -Math.PI / 2, -Math.PI / 2 + TAU * (secretProgress / 1.55));
      ctx.stroke();
    }
    if (bloopy.releasePulse > 0) {
      ctx.globalAlpha = bloopy.releasePulse;
      ctx.strokeStyle = COLORS.yellow;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, bloopy.radius + 10 + (1 - bloopy.releasePulse) * 28, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();

    drawLensReadout();
    if (bloopy.bubble && now < bloopy.bubbleUntil) drawBloopyBubble(bloopy.bubble);
  }

  function drawLensReadout() {
    const recentlyReleased = elapsed - bloopy.lastReleaseAt < 1.25;
    if (!lensTelemetry.heldWaves && !recentlyReleased && bloopy.energy < 0.08) return;
    const label = lensTelemetry.heldWaves
      ? `HELD ${lensTelemetry.heldWaves} · +${lensTelemetry.maxDelay.toFixed(1)}s`
      : `RELEASE ${bloopy.lastReleaseCount} · +${bloopy.lastReleaseDelay.toFixed(1)}s`;
    ctx.save();
    ctx.font = '900 9px "Courier New", monospace';
    const readoutWidth = Math.max(116, ctx.measureText(label).width + 30);
    const x = clamp(bloopy.x - readoutWidth / 2, 8, width - readoutWidth - 8);
    const y = clamp(bloopy.y - bloopy.radius - 42, 98, height - 155);
    ctx.fillStyle = lensTelemetry.heldWaves ? COLORS.yellow : COLORS.aqua;
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 2;
    roundedRect(x, y, readoutWidth, 24, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = COLORS.ink;
    ctx.textAlign = "center";
    ctx.fillText(label, x + readoutWidth / 2, y + 16);
    const packetCount = Math.min(3, lensTelemetry.heldWaves || bloopy.lastReleaseCount);
    for (let i = 0; i < packetCount; i++) {
      ctx.fillStyle = waves.filter((wave) => wave.held)[i]?.color || COLORS.cream;
      ctx.beginPath();
      ctx.arc(x + 9 + i * 8, y + 5, 2.2, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBloopyBubble(text) {
    ctx.save();
    ctx.font = '900 10px "Avenir Next Condensed", sans-serif';
    const bubbleWidth = Math.min(210, ctx.measureText(text).width + 24);
    let x = bloopy.x + bloopy.radius * 0.7;
    let y = bloopy.y - bloopy.radius - 42;
    x = clamp(x, 8, width - bubbleWidth - 8);
    y = clamp(y, 105, height - 150);
    ctx.fillStyle = COLORS.cream;
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 2;
    roundedRect(x, y, bubbleWidth, 29, 6);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 17, y + 28);
    ctx.lineTo(x + 23, y + 38);
    ctx.lineTo(x + 31, y + 28);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = COLORS.ink;
    ctx.textAlign = "center";
    ctx.fillText(text, x + bubbleWidth / 2, y + 19);
    ctx.restore();
  }

  function drawParticles() {
    for (const particle of particles) {
      const alpha = clamp(1 - particle.age / particle.life, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = particle.color;
      ctx.translate(particle.x, particle.y);
      if (particle.kind === "star") {
        ctx.rotate(particle.age * 8);
        ctx.fillRect(-particle.size / 2, -particle.size * 2, particle.size, particle.size * 4);
        ctx.fillRect(-particle.size * 2, -particle.size / 2, particle.size * 4, particle.size);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, particle.size, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
    for (const floater of floaters) {
      ctx.save();
      ctx.globalAlpha = clamp(1 - floater.age / floater.life, 0, 1);
      ctx.fillStyle = floater.color;
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 4;
      ctx.font = floater.text.startsWith("+")
        ? '900 18px "Cooper Black", Georgia, serif'
        : '900 9px "Avenir Next Condensed", sans-serif';
      ctx.textAlign = "center";
      ctx.strokeText(floater.text, floater.x, floater.y);
      ctx.fillText(floater.text, floater.x, floater.y);
      ctx.restore();
    }
    for (const burst of replayBursts) {
      burst.age += 1 / 60;
      ctx.save();
      ctx.globalAlpha = clamp(1 - burst.age / 0.8, 0, 1);
      ctx.strokeStyle = burst.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(burst.x, burst.y, 10 + burst.age * 120, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    replayBursts = replayBursts.filter((burst) => burst.age < 0.8);
  }

  function draw(now) {
    ctx.save();
    if (shake > 0 && !reducedMotion) {
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    }
    drawBackground(now);
    drawMoon();
    for (const wave of waves) drawWave(wave);
    for (const singer of fish) drawFish(singer);
    drawBloopy(now);
    drawParticles();
    ctx.restore();
  }

  function update(dt, now) {
    elapsed += dt;
    shake = Math.max(0, shake - dt * 20);
    updateFish(dt);
    updateParticles(dt);
    updateBloopy(dt, now);
    updateTransmission(dt);
    if (state === "playing" || state === "demo") {
      updateWaves(dt);
    }
    if (state === "playing") {
      updateTidePulse(now);
      const remaining = Math.max(0, sessionDuration - (now - sessionStart) / 1000);
      dom.timer.textContent = formatRemaining(remaining);
      if (remaining <= 0) endGame();
    }
  }

  function frame(now) {
    const dt = Math.min((now - lastFrame) / 1000, 0.034);
    lastFrame = now;
    update(dt, now);
    draw(now);
    requestAnimationFrame(frame);
  }

  function pointerPosition(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  canvas.addEventListener("pointerdown", (event) => {
    const point = pointerPosition(event);
    pointer = { ...point, active: true };
    if (state !== "playing") return;
    if (Math.hypot(point.x - bloopy.x, point.y - bloopy.y) <= bloopy.radius * 1.18) {
      drag.active = true;
      drag.pointerId = event.pointerId;
      drag.offsetX = bloopy.x - point.x;
      drag.offsetY = bloopy.y - point.y;
      drag.started = performance.now();
      drag.quipIndex = 0;
      canvas.dataset.lensHeld = "true";
      canvas.setPointerCapture(event.pointerId);
      canvas.classList.add("dragging");
      bloopy.bubble = "CAREFUL, I'M MOSTLY REFRACTION.";
      bloopy.bubbleUntil = performance.now() + 1300;
      event.preventDefault();
    }
  });

  canvas.addEventListener("pointermove", (event) => {
    const point = pointerPosition(event);
    pointer = { ...point, active: true };
    if (drag.active && drag.pointerId === event.pointerId) {
      bloopy.x = clamp(point.x + drag.offsetX, bloopy.radius * 0.7, width - bloopy.radius * 0.7);
      bloopy.y = clamp(point.y + drag.offsetY, 105, height - 100);
      event.preventDefault();
    }
  });

  function releasePointer(event) {
    if (drag.active && drag.pointerId === event.pointerId) {
      releaseLens();
      drag.active = false;
      drag.pointerId = null;
      canvas.dataset.lensHeld = String(keyboardHolding);
      canvas.classList.remove("dragging");
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    }
  }

  canvas.addEventListener("pointerup", releasePointer);
  canvas.addEventListener("pointercancel", releasePointer);
  canvas.addEventListener("pointerleave", () => {
    if (!drag.active) pointer.active = false;
  });

  addEventListener("keydown", (event) => {
    const focusType = event.target instanceof HTMLButtonElement ? "button" : "canvas";
    const action = Rules.keyboardAction(event.key, state === "playing", focusType);
    if (!action) return;
    if (action.type === "emit") {
      if (state === "intro") startGame();
      emitFood(action.foodIndex, "keyboard");
      event.preventDefault();
      return;
    }
    if (action.type === "mute") {
      setMuted(!muted);
      event.preventDefault();
      return;
    }
    if (action.type === "restart") {
      restartGame();
      event.preventDefault();
      return;
    }
    if (action.type === "lens-toggle") {
      keyboardHolding = !keyboardHolding;
      canvas.dataset.lensHeld = String(keyboardHolding);
      if (keyboardHolding) {
        keyboardHeldAt = performance.now();
        drag.quipIndex = 0;
      } else {
        releaseLens();
      }
      bloopy.bubble = keyboardHolding ? "KEYBOARD HOLD: SIGNALS WILL WAIT." : "RELEASE CONFIRMED.";
      bloopy.bubbleUntil = performance.now() + 1400;
      event.preventDefault();
      return;
    }
    const movement = event.shiftKey ? 34 : 18;
    bloopy.x += action.movement[0] * movement;
    bloopy.y += action.movement[1] * movement;
    bloopy.x = clamp(bloopy.x, bloopy.radius * 0.7, width - bloopy.radius * 0.7);
    bloopy.y = clamp(bloopy.y, 105, height - 100);
    pointer = { x: bloopy.x + bloopy.gazeX * 100, y: bloopy.y + bloopy.gazeY * 100, active: true };
    event.preventDefault();
  });

  addEventListener("keyup", (event) => {
    if (event.key === " " && state === "playing") event.preventDefault();
  });

  dom.snackKeys.forEach((button) => {
    button.addEventListener("click", () => {
      if (state === "intro") startGame();
      emitFood(Number(button.dataset.food), "pointer");
    });
  });

  dom.startButton.addEventListener("click", startGame);
  dom.againButton.addEventListener("click", startGame);
  dom.restartButton.addEventListener("click", restartGame);
  dom.replayButton.addEventListener("click", () => replayPhrase(sessionBestPhrase));
  dom.muteButton.addEventListener("click", () => {
    createAudio();
    setMuted(!muted);
  });
  dom.motionButton.addEventListener("click", () => setReducedMotion(!reducedMotion));
  addEventListener("resize", resize, { passive: true });

  dom.highScore.textContent = paddedScore(highScore);
  setMuted(muted);
  setReducedMotion(reducedMotion);
  resize();
  initBubbles();
  requestAnimationFrame(frame);
})();
