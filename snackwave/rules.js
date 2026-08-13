(function (root, factory) {
  const rules = factory();
  if (typeof module === "object" && module.exports) module.exports = rules;
  else root.SnackwaveRules = rules;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const MAX_TRANSMISSIONS = 3;
  const RECHARGE_SECONDS = 1.7;
  const NOTE_COOLDOWN_MS = 140;
  const TIDE_INTERVAL = 60 / 92 / 2;

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function pitchClass(midi) {
    return ((midi % 12) + 12) % 12;
  }

  function hasDistinctChord(currentMidi, recentMidis) {
    const pitches = new Set([pitchClass(currentMidi)]);
    recentMidis.forEach((midi) => pitches.add(pitchClass(midi)));
    return pitches.size >= 3;
  }

  function timingAccuracy(sessionTime) {
    const phase = (sessionTime % TIDE_INTERVAL) / TIDE_INTERVAL;
    return 1 - Math.min(phase, 1 - phase) * 2;
  }

  function calculateNoteScore(input) {
    const harmonyCount = clamp(input.harmonyCount || 0, 0, 3);
    const timing = clamp(input.timingAccuracy || 0, 0, 1);
    const timingBonus = timing > 0.55 ? Math.round(((timing - 0.55) / 0.45) * 18) : 0;
    const chordBonus = input.chord ? 100 : 0;
    const subtotal =
      24 +
      harmonyCount * 16 +
      timingBonus +
      (input.variedFish ? 14 : 0) +
      (input.variedFood ? 10 : 0) +
      (input.discovery ? 36 : 0) +
      chordBonus;
    const lensMultiplier = input.throughLens ? (input.heldByLens ? 3 : 1.35) : 1;
    return {
      total: Math.round(subtotal * lensMultiplier),
      subtotal,
      timingBonus,
      chordBonus,
      lensMultiplier,
    };
  }

  function canTransmit(charge, inFlight) {
    return charge >= 1 && inFlight < MAX_TRANSMISSIONS;
  }

  function recharge(charge, dt) {
    return Math.min(MAX_TRANSMISSIONS, charge + dt / RECHARGE_SECONDS);
  }

  function keyboardAction(key, playing, focusType = "canvas") {
    void focusType;
    if (/^[1-5]$/.test(key)) return { type: "emit", foodIndex: Number(key) - 1 };
    if (key.toLowerCase() === "m") return { type: "mute" };
    if (key.toLowerCase() === "r") return { type: "restart" };
    if (!playing) return null;
    const movement = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[key];
    if (movement) return { type: "move", movement };
    if (key === " ") return { type: "lens-toggle" };
    return null;
  }

  return {
    MAX_TRANSMISSIONS,
    RECHARGE_SECONDS,
    NOTE_COOLDOWN_MS,
    TIDE_INTERVAL,
    pitchClass,
    hasDistinctChord,
    timingAccuracy,
    calculateNoteScore,
    canTransmit,
    recharge,
    keyboardAction,
  };
});
