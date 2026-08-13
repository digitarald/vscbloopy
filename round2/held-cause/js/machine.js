/* THE HELD CAUSE — machine.js
 * Phase machine, pet-state mapping, absence coalescing, interruption safety.
 *
 * Uses ONLY these real sprite states:
 *   sleep · waking · idle · buttonPress · falling · splat · cool
 *
 * Two invariants the selftest pins:
 *   1. ABSENCE MAY AUTHOR, NEVER AUDIT — absence can deepen the one pending
 *      incident and can never create a second one, never subtracts, and is
 *      ignored entirely once the case is sealed.
 *   2. DWELL LOCKS ON FIRST TOUCH — the moment you wake the incident its dwell
 *      freezes, so the keepsake you are about to seal cannot change underneath
 *      you if you get pulled away mid-gesture.
 *
 * DOM-free. Runs in node.
 */
(function (global) {
  'use strict';

  var HC = global.HeldCause = global.HeldCause || {};

  var PHASES = ['DORMANT', 'REENACT', 'WAKING', 'AMENDING', 'COMMITTING', 'RESIM',
                'SEALED', 'REPLAY_LEFT', 'REPLAY_RIGHT'];

  var DUR = {
    WAKING: 880,        // D_WAKE total
    COMMITTING: 2850,   // D_BUTTON total
    RESIM: 5000,        // the 5s alternate outcome
    // The two halves get exactly the same running time. Neither is the feature.
    REENACT: 5000,
    REPLAY_LEFT: 5000,
    REPLAY_RIGHT: 5000
  };

  var MAX_DWELL = 5;

  // falling loops, then splat lands and holds
  var FALL_BEATS = [{ at: 0, pet: 'falling' }, { at: 1440, pet: 'splat' }];

  function Machine(opts) {
    opts = opts || {};
    this.incident = opts.incident || HC.INCIDENT;
    this.ring = opts.ring || new HC.Ring();
    this.onEvent = opts.onEvent || function () {};
    this.reset();
  }

  Machine.prototype.reset = function () {
    this.phase = 'DORMANT';
    this.elapsed = 0;
    this.dwell = 0;
    this.dwellLocked = false;
    this.parked = false;
    this.paused = false;
    this.keepsake = null;
    this.pendingIncidents = 1;      // the one authored mishap, already available
    this._away = false;
    this._leftBusy = false;
    this.ring.reset();
    this._pet = 'sleep';
    return this;
  };

  Machine.prototype._emit = function (type, payload) {
    this.onEvent(type, payload || {});
  };

  Machine.prototype._go = function (phase) {
    if (PHASES.indexOf(phase) < 0) { throw new Error('unknown phase ' + phase); }
    this.phase = phase;
    this.elapsed = 0;
    this._emit('phase', { phase: phase });
    this._setPet(this.petFor(phase, 0));
    return this;
  };

  Machine.prototype._setPet = function (state) {
    if (state && state !== this._pet) {
      this._pet = state;
      this._emit('pet', { state: state });
    }
  };

  /** The only place sprite states are chosen. */
  Machine.prototype.petFor = function (phase, elapsed) {
    switch (phase) {
      case 'DORMANT': return 'sleep';
      case 'WAKING': return 'waking';
      case 'AMENDING': return 'idle';
      case 'COMMITTING': return 'buttonPress';
      case 'RESIM': return 'cool';
      case 'SEALED': return 'idle';
      case 'REPLAY_RIGHT': return 'cool';
      case 'REENACT':
      case 'REPLAY_LEFT': {
        var pet = FALL_BEATS[0].pet;
        for (var i = 0; i < FALL_BEATS.length; i++) {
          if (elapsed >= FALL_BEATS[i].at) { pet = FALL_BEATS[i].pet; }
        }
        return pet;
      }
      default: return 'sleep';
    }
  };

  Machine.prototype.getPet = function () { return this._pet; };
  Machine.prototype.isBusy = function () {
    return this.phase !== 'DORMANT' && this.phase !== 'SEALED';
  };

  /* ------------------------------------------------------------ interactions */

  /** Touching the ring. Only meaningful from DORMANT. */
  Machine.prototype.touchRing = function () {
    if (this.phase !== 'DORMANT') { return false; }
    if (!this.dwellLocked) {
      this.dwellLocked = true;               // invariant 2
      this._emit('dwellLocked', { dwell: this.dwell });
    }
    this.parked = false;
    this._go('WAKING');
    return true;
  };

  /** Re-enact the original. Available from DORMANT; returns there afterwards. */
  Machine.prototype.reenact = function () {
    if (this.phase !== 'DORMANT') { return false; }
    this._go('REENACT');
    return true;
  };

  Machine.prototype.replay = function (side) {
    if (this.phase !== 'SEALED') { return false; }
    this._go(side === 'right' ? 'REPLAY_RIGHT' : 'REPLAY_LEFT');
    return true;
  };

  /** Called by the app when the ring's third detent lands. */
  Machine.prototype.commit = function () {
    if (this.phase !== 'AMENDING') { return false; }
    if (this.ring.detentsPassed < this.ring.detents.length) { return false; }
    this._go('COMMITTING');
    return true;
  };

  /* ----------------------------------------------------- absence & attention */

  /**
   * Focus went away and came back. Coalesces: never more than one incident.
   * @returns {'ignored'|'coalesced'|'parked'}
   */
  Machine.prototype.absence = function () {
    if (this.phase === 'SEALED') {
      this._emit('absence', { result: 'ignored' });
      return 'ignored';                       // the case is closed. nothing new.
    }
    if (this.paused) {
      // Already held mid-outcome. Absence has been accounted for once, as a
      // park. Counting it again would re-pause a phase we just resumed and
      // strand him asleep forever.
      this._emit('absence', { result: 'held' });
      return 'held';
    }
    if (this.isBusy()) {
      this.park();
      this._emit('absence', { result: 'parked' });
      return 'parked';
    }
    // DORMANT: deepen the one incident that already exists
    if (!this.dwellLocked && this.dwell < MAX_DWELL) {
      this.dwell++;
      this._emit('dwell', { dwell: this.dwell });
    }
    this.pendingIncidents = 1;                // invariant 1, restated as code
    this._emit('absence', { result: 'coalesced' });
    return 'coalesced';
  };

  /* --------------------------------------------------- focus, as one gesture
   * The app must not sequence park/resume/absence by hand — getting the order
   * wrong re-parks a just-resumed phase and leaves him asleep forever. These
   * two methods are the only sanctioned entry points and they are idempotent.
   */

  /** Focus left. Safe to call repeatedly; only the first call does anything. */
  Machine.prototype.leaveFocus = function () {
    if (this._away) { return this; }
    this._away = true;
    this._leftBusy = this.isBusy();
    this.park();
    return this;
  };

  /**
   * Focus came back. Resumes at most once and never re-parks.
   * @param {number} awayMs   how long focus was gone
   * @param {number} thresholdMs  below this, the absence is too short to author
   * @returns {'resumed'|'ignored'|'coalesced'|'none'}
   */
  Machine.prototype.returnFocus = function (awayMs, thresholdMs) {
    if (!this._away) { return 'none'; }
    this._away = false;
    var wasBusy = this._leftBusy;
    this._leftBusy = false;
    if (this.paused) {
      this.resume();
      // An absence that interrupted an outcome is a park, not a dwell. It has
      // already been counted once; it must not also coalesce.
      return 'resumed';
    }
    if (wasBusy) { return 'resumed'; }        // parked a gesture/replay, not a dwell
    if (awayMs >= thresholdMs) { return this.absence(); }
    return 'none';
  };

  /**
   * Interruption safety. Nothing is ever destroyed.
   *  - mid-gesture  -> park back to DORMANT with the ratchet preserved
   *  - mid-outcome  -> pause in place, resume exactly
   *  - mid-replay   -> cancel harmlessly
   */
  Machine.prototype.park = function () {
    switch (this.phase) {
      case 'WAKING':
      case 'AMENDING':
        this.ring.release();
        this.parked = this.ring.detentsPassed > 0;
        this._go('DORMANT');
        break;
      case 'COMMITTING':
      case 'RESIM':
        this.paused = true;
        this._setPet('sleep');
        this._emit('paused', { phase: this.phase });
        break;
      case 'REENACT':
        this._go('DORMANT');
        break;
      case 'REPLAY_LEFT':
      case 'REPLAY_RIGHT':
        this._go('SEALED');
        break;
      default: break;
    }
    return this;
  };

  Machine.prototype.resume = function () {
    if (!this.paused) { return this; }
    this.paused = false;
    this._setPet(this.petFor(this.phase, this.elapsed));
    this._emit('resumed', { phase: this.phase });
    return this;
  };

  /* --------------------------------------------------------------- the clock */

  Machine.prototype.tick = function (dtMs) {
    if (this.paused || dtMs <= 0) { return this; }
    var d = DUR[this.phase];

    if (this.phase === 'AMENDING') {
      this.ring.step(dtMs / 1000);
      if (this.ring.completed) { this.commit(); }
      return this;
    }

    if (d == null) { return this; }           // DORMANT / SEALED: no clock
    this.elapsed += dtMs;
    this._setPet(this.petFor(this.phase, this.elapsed));

    if (this.elapsed >= d) {
      switch (this.phase) {
        case 'WAKING': this._go('AMENDING'); break;
        case 'COMMITTING': this._go('RESIM'); break;
        case 'RESIM': this._seal(); break;
        case 'REENACT': this._go('DORMANT'); break;
        case 'REPLAY_LEFT':
        case 'REPLAY_RIGHT': this._go('SEALED'); break;
        default: break;
      }
    }
    return this;
  };

  Machine.prototype._seal = function () {
    this.keepsake = HC.sealKeepsake({
      incidentId: this.incident.id,
      dwell: this.dwell,
      detents: this.ring.detentsPassed
    });
    this.pendingIncidents = 0;
    this._go('SEALED');
    this._emit('sealed', { keepsake: this.keepsake });
    return this;
  };

  /** The staged caption for whichever half is running, by elapsed ms. */
  Machine.prototype.stageLine = function () {
    var src = null;
    if (this.phase === 'RESIM' || this.phase === 'REPLAY_RIGHT') { src = this.incident.alternate; }
    else if (this.phase === 'REENACT' || this.phase === 'REPLAY_LEFT') { src = this.incident.original; }
    if (!src || !src.stage) { return ''; }
    var line = src.stage[0].line;
    for (var i = 0; i < src.stage.length; i++) {
      if (this.elapsed >= src.stage[i].at) { line = src.stage[i].line; }
    }
    return line;
  };
  /** Back-compat alias; both halves are staged identically now. */
  Machine.prototype.resimLine = function () { return this.stageLine(); };

  Machine.prototype.serialize = function () {
    return {
      v: 1,
      phase: this.phase === 'SEALED' ? 'SEALED' : 'DORMANT',
      dwell: this.dwell,
      dwellLocked: this.dwellLocked,
      detents: this.ring.detentsPassed,
      keepsake: this.keepsake
    };
  };

  Machine.prototype.restore = function (data) {
    if (!data || data.v !== 1) { return false; }
    this.dwell = Math.max(0, Math.min(MAX_DWELL, data.dwell | 0));
    this.dwellLocked = !!data.dwellLocked;
    this.keepsake = data.keepsake || null;
    if (data.phase === 'SEALED' && this.keepsake) {
      this.pendingIncidents = 0;
      this._go('SEALED');
    } else {
      var n = Math.max(0, Math.min(this.ring.detents.length - 1, data.detents | 0));
      this.ring.detentsPassed = n;                 // never restore a finished ring
      this.ring.angle = this.ring.floor();
      this.ring.target = this.ring.angle;
      this.parked = n > 0;
      this._go('DORMANT');
    }
    return true;
  };

  HC.Machine = Machine;
  HC.PHASES = PHASES;
  HC.PHASE_DURATIONS = DUR;
  HC.MAX_DWELL = MAX_DWELL;

  if (typeof module === 'object' && module.exports) { module.exports = HC; }
})(typeof globalThis !== 'undefined' ? globalThis : this);
