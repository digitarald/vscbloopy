"use strict";

const assert = require("assert");
const rules = require("./rules.js");

function total(events) {
  return events.reduce((sum, event) => sum + rules.calculateNoteScore(event).total, 0);
}

const mash = Array.from({ length: 12 }, (_, index) => ({
  harmonyCount: index % 3 === 0 ? 1 : 0,
  timingAccuracy: 0.28,
  variedFish: true,
  variedFood: false,
  discovery: index < 5,
  chord: index === 4 || index === 9,
  throughLens: false,
  lensDelay: 0,
}));

const deliberate = Array.from({ length: 7 }, (_, index) => ({
  harmonyCount: index < 5 ? 2 : 1,
  timingAccuracy: 0.88,
  variedFish: true,
  variedFood: true,
  discovery: index < 3,
  chord: index === 3 || index === 6,
  throughLens: true,
  heldByLens: true,
  lensDelay: 0.48,
}));

const mashScore = total(mash);
const deliberateScore = total(deliberate);
assert(deliberateScore > mashScore * 1.8, "deliberate lens play must clearly outscore mash play");
assert.strictEqual(rules.hasDistinctChord(72, [60, 84, 67]), false, "octave duplicates cannot form a chord");
assert.strictEqual(rules.hasDistinctChord(72, [63, 67]), true, "three distinct pitch classes form a chord");
assert.strictEqual(rules.canTransmit(1, 2), true);
assert.strictEqual(rules.canTransmit(3, 3), false, "in-flight cap blocks overflow");
assert.strictEqual(rules.canTransmit(0.99, 0), false, "recharge must reach a whole signal");

for (const origin of ["canvas", "button"]) {
  assert.deepStrictEqual(
    rules.keyboardAction("ArrowLeft", true, origin),
    { type: "move", movement: [-1, 0] },
    `arrows work from ${origin} focus`
  );
  assert.deepStrictEqual(
    rules.keyboardAction(" ", true, origin),
    { type: "lens-toggle" },
    `Space controls the lens from ${origin} focus`
  );
}

console.log(`Mash model: ${mashScore}`);
console.log(`Deliberate held-lens model: ${deliberateScore} (${(deliberateScore / mashScore).toFixed(2)}× mash)`);
console.log("Capacity, distinct-pitch chord, and hybrid-focus rules passed.");
