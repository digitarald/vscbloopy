/* THE HELD CAUSE — ring.js
 * The viscous physical time ring.
 *
 * Design contract:
 *   - total travel is ~8 degrees, not 360. This is a hair adjustment, not a dial.
 *   - it is VISCOUS: angular velocity is rate-limited, so the full sweep cannot
 *     be completed faster than ~5s no matter how fast you flick. The 5-8s
 *     gesture window is enforced by the material, not by a timer.
 *   - three detents. Each one sticks (rate drops), then gives.
 *   - it RATCHETS. Once a detent is passed it never falls back below it, so an
 *     interruption parks the gesture instead of destroying it.
 *
 * DOM-free and frame-rate independent. Runs in node.
 */
(function (global) {
  'use strict';

  var HC = global.HeldCause = global.HeldCause || {};

  var DEFAULTS = {
    maxAngle: 8.0,               // degrees, total
    detents: [2.7, 5.4, 8.0],    // degrees
    baseRate: 1.9,               // deg/sec in free travel
    detentRate: 0.52,            // deg/sec inside a detent's grab zone
    stick: 0.40,                 // degrees; half-width of the grab zone
    relaxRate: 0.9,              // deg/sec when released below a detent
    epsilon: 0.02
  };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function Ring(opts) {
    opts = opts || {};
    var k;
    for (k in DEFAULTS) {
      if (Object.prototype.hasOwnProperty.call(DEFAULTS, k)) {
        this[k] = opts[k] == null ? DEFAULTS[k] : opts[k];
      }
    }
    this.onDetent = opts.onDetent || null;
    this.onComplete = opts.onComplete || null;
    this.reset();
  }

  Ring.prototype.reset = function () {
    this.angle = 0;
    this.target = 0;
    this.held = false;
    this.detentsPassed = 0;
    this.completed = false;
    this._grabAngle = 0;
    this._grabPointer = 0;
    return this;
  };

  /** Lowest angle the ratchet will allow right now. */
  Ring.prototype.floor = function () {
    return this.detentsPassed > 0 ? this.detents[this.detentsPassed - 1] : 0;
  };

  /** True while the pointer/key is engaged. */
  Ring.prototype.grab = function (pointerAngle) {
    this.held = true;
    this._grabAngle = this.angle;
    this._grabPointer = pointerAngle == null ? 0 : pointerAngle;
    return this;
  };

  /** Absolute pointer angle -> desired ring angle (1:1, no acceleration). */
  Ring.prototype.dragTo = function (pointerAngle) {
    if (!this.held) { return this; }
    var delta = pointerAngle - this._grabPointer;
    this.target = clamp(this._grabAngle + delta, this.floor(), this.maxAngle);
    return this;
  };

  /** Keyboard / discrete nudge. */
  Ring.prototype.nudge = function (deg) {
    this.target = clamp(this.target + deg, this.floor(), this.maxAngle);
    return this;
  };

  Ring.prototype.release = function () {
    this.held = false;
    // relax back to the last detent held — never to zero, never past progress
    this.target = this.floor();
    return this;
  };

  /** Is `a` inside the approach zone of the next un-passed detent? */
  Ring.prototype.inGrabZone = function (a) {
    if (this.detentsPassed >= this.detents.length) { return false; }
    var next = this.detents[this.detentsPassed];
    return a >= next - this.stick && a <= next + this.stick;
  };

  Ring.prototype.rateAt = function (a, rising) {
    if (!rising) { return this.relaxRate; }
    return this.inGrabZone(a) ? this.detentRate : this.baseRate;
  };

  /**
   * Advance the simulation. dt in seconds.
   * @returns {{detent:number|null, completed:boolean}}
   */
  Ring.prototype.step = function (dt) {
    if (dt <= 0) { return { detent: null, completed: false }; }
    // sub-step so a long frame cannot tunnel through a detent zone
    var steps = Math.min(8, Math.max(1, Math.ceil(dt / 0.034)));
    var sdt = dt / steps;
    var firedDetent = null;
    var justCompleted = false;

    for (var s = 0; s < steps; s++) {
      var diff = this.target - this.angle;
      if (Math.abs(diff) < 1e-6) { continue; }
      var rising = diff > 0;
      var rate = this.rateAt(this.angle, rising);
      var move = Math.min(Math.abs(diff), rate * sdt) * (rising ? 1 : -1);
      this.angle = clamp(this.angle + move, this.floor(), this.maxAngle);

      while (this.detentsPassed < this.detents.length &&
             this.angle >= this.detents[this.detentsPassed] - this.epsilon) {
        this.detentsPassed++;
        firedDetent = this.detentsPassed;
        if (this.onDetent) { this.onDetent(this.detentsPassed); }
        if (this.detentsPassed === this.detents.length && !this.completed) {
          this.completed = true;
          justCompleted = true;
          if (this.onComplete) { this.onComplete(); }
        }
      }
    }
    return { detent: firedDetent, completed: justCompleted };
  };

  /** 0..1 progress along the whole gesture, for rendering only. */
  Ring.prototype.progress = function () {
    return clamp(this.angle / this.maxAngle, 0, 1);
  };

  /**
   * Lower bound on how long the full sweep can take, in seconds. Pure maths on
   * the constants — the selftest pins the 5-8s window with this.
   */
  Ring.prototype.minSweepSeconds = function () {
    var sticky = 0, i, d, lo, hi;
    for (i = 0; i < this.detents.length; i++) {
      d = this.detents[i];
      lo = Math.max(0, d - this.stick);
      hi = Math.min(this.maxAngle, d + this.stick);
      // only the part of the zone below the detent is traversed on the way up
      sticky += Math.max(0, Math.min(hi, d) - lo);
    }
    var free = Math.max(0, this.maxAngle - sticky);
    return free / this.baseRate + sticky / this.detentRate;
  };

  HC.Ring = Ring;
  HC.RING_DEFAULTS = DEFAULTS;

  if (typeof module === 'object' && module.exports) { module.exports = HC; }
})(typeof globalThis !== 'undefined' ? globalThis : this);
