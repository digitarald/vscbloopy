/* =============================================================================
 * ambient-source.js — normalized coarse agent/editor signal interface
 * Classic script. Exposes window.BloopyAmbient. No dependencies.
 *
 * The point: a companion reads as fully aware of your workflow using only
 * FOUR coarse booleans plus a completion pulse. No keystroke telemetry, no
 * token stream, no per-tool detail. Just: blocked / busy / drafting / away.
 *
 *   AmbientState  (sticky, poll-able)
 *     busy             agent is producing output right now
 *     awaitingApproval blocked on a human decision  (outranks everything)
 *     drafting         human has unsent input
 *     idleMs           ms since the last human input
 *     focused          host surface has focus
 *     approvalDetail   optional label for the blocking step
 *
 *   AmbientEvent  (pulses; never sticky)
 *     human.input | task.started | task.completed{ok}
 *     approval.requested{detail} | approval.resolved{approved}
 *     host.focus{focused} | state.changed{state}
 * ========================================================================== */
(function (global) {
  'use strict';

  var IDLE_SLEEP_MS = 20000;   // upstream CHAT_PET_IDLE_SLEEP_DELAY

  /* --- mood reducer (pure) -------------------------------------------------
   * Port of the upstream priority stack. Approval outranks busy because a
   * blocked agent needs a human more urgently than a working one needs
   * watching.
   * ---------------------------------------------------------------------- */
  var MOODS = ['blocked', 'working', 'asleep', 'drafting', 'idle'];

  function moodFrom(state, idleSleepMs) {
    state = state || {};
    var limit = idleSleepMs == null ? IDLE_SLEEP_MS : idleSleepMs;
    if (state.awaitingApproval) { return 'blocked'; }
    if (state.busy) { return 'working'; }
    if ((state.idleMs || 0) >= limit) { return 'asleep'; }
    if (state.drafting) { return 'drafting'; }
    return 'idle';
  }

  /** Default mood -> BloopySprite state mapping. Override per prototype. */
  var MOOD_TO_STATE = {
    blocked: 'clapping',
    working: 'rendering',
    asleep: 'sleep',
    drafting: 'typing',
    idle: 'idle'
  };

  /* --- base source --------------------------------------------------------
   * Subclass or construct directly and call `patch()` / `emit()` from
   * whatever real host you have (an editor, a CI webhook, an agent runner).
   * ---------------------------------------------------------------------- */
  function AmbientSource(initial) {
    this.state = {
      busy: false,
      awaitingApproval: false,
      drafting: false,
      idleMs: 0,
      focused: true,
      approvalDetail: null
    };
    if (initial) { for (var k in initial) { if (k in this.state) { this.state[k] = initial[k]; } } }
    this._subs = [];
    this._mood = moodFrom(this.state);
  }

  /** @returns {function()} unsubscribe */
  AmbientSource.prototype.subscribe = function (fn) {
    if (typeof fn !== 'function') { throw new Error('AmbientSource.subscribe: fn required'); }
    this._subs.push(fn);
    var self = this;
    return function () {
      var i = self._subs.indexOf(fn);
      if (i !== -1) { self._subs.splice(i, 1); }
    };
  };

  AmbientSource.prototype.emit = function (event) {
    // Iterate a copy so a handler may unsubscribe during dispatch.
    var list = this._subs.slice();
    for (var i = 0; i < list.length; i++) { list[i](event); }
    return this;
  };

  AmbientSource.prototype.getMood = function (idleSleepMs) {
    return moodFrom(this.state, idleSleepMs);
  };

  /**
   * Merge a partial state and emit `state.changed` when the derived mood moves.
   * Emitting on MOOD change (not on every field) keeps consumers simple.
   */
  AmbientSource.prototype.patch = function (partial) {
    var k;
    for (k in partial) {
      if (Object.prototype.hasOwnProperty.call(partial, k)) { this.state[k] = partial[k]; }
    }
    var m = moodFrom(this.state);
    if (m !== this._mood) {
      this._mood = m;
      this.emit({ type: 'state.changed', state: m });
    }
    return this;
  };

  /* --- convenience host adapters ----------------------------------------- */

  AmbientSource.prototype.humanInput = function () {
    this.patch({ idleMs: 0 });
    this.emit({ type: 'human.input' });
    return this;
  };

  AmbientSource.prototype.startTask = function () {
    this.emit({ type: 'task.started' });
    this.patch({ busy: true, idleMs: 0 });
    return this;
  };

  AmbientSource.prototype.completeTask = function (ok) {
    ok = ok !== false;
    this.patch({ busy: false, awaitingApproval: false, approvalDetail: null });
    this.emit({ type: 'task.completed', ok: ok });
    return this;
  };

  AmbientSource.prototype.requestApproval = function (detail) {
    this.patch({ awaitingApproval: true, approvalDetail: detail || null });
    this.emit({ type: 'approval.requested', detail: detail || null });
    return this;
  };

  AmbientSource.prototype.resolveApproval = function (approved) {
    approved = approved !== false;
    this.patch({ awaitingApproval: false, approvalDetail: null });
    this.emit({ type: 'approval.resolved', approved: approved });
    return this;
  };

  AmbientSource.prototype.setDrafting = function (v) { return this.patch({ drafting: !!v }); };

  AmbientSource.prototype.setFocused = function (v) {
    this.patch({ focused: !!v });
    this.emit({ type: 'host.focus', focused: !!v });
    return this;
  };

  /** Advance the idle clock. Call from a timer or a game loop. */
  AmbientSource.prototype.tickIdle = function (deltaMs) {
    return this.patch({ idleMs: (this.state.idleMs || 0) + deltaMs });
  };

  /* --- MockAgentSource ----------------------------------------------------
   * Drives a scripted timeline so a prototype is demoable with no editor
   * attached. This is the piece that makes the gallery work standalone —
   * and upstream proves the pattern is sound: VS Code already mounts the pet
   * with a constant `undefined` model in one of its two call sites.
   * ---------------------------------------------------------------------- */

  /** A representative script exercising every mood + both pulses. */
  var DEFAULT_SCRIPT = [
    { at: 0, do: 'idle', note: 'waiting' },
    { at: 1200, do: 'draft', note: 'human starts typing' },
    { at: 3200, do: 'send', note: 'request sent' },
    { at: 6200, do: 'approve-request', detail: 'Run tests?', note: 'agent needs approval' },
    { at: 9200, do: 'approve-grant', note: 'human approves' },
    { at: 12200, do: 'complete-ok', note: 'task finished' },
    { at: 15200, do: 'go-idle', note: 'back to idle' },
    { at: 17200, do: 'sleep', note: 'human went away' },
    { at: 21200, do: 'wake', note: 'human returns' },
    { at: 23200, do: 'draft', note: 'typing again' },
    { at: 25200, do: 'send', note: 'second request' },
    { at: 28200, do: 'complete-fail', note: 'cancelled' },
    { at: 31200, do: 'go-idle', note: 'loop' }
  ];

  /**
   * @param {object} opts
   *   script    {Array}   timeline (see DEFAULT_SCRIPT); default provided
   *   loop      {boolean} default true
   *   speed     {number}  time multiplier, default 1
   *   idleSleepMs {number} default 20000 (lower it to demo sleep quickly)
   *   autoIdle  {boolean} advance the idle clock automatically, default true
   *   onStep    {function(step)} called for each script step
   */
  function MockAgentSource(opts) {
    AmbientSource.call(this, null);
    opts = opts || {};
    this.script = opts.script || DEFAULT_SCRIPT;
    this.loop = opts.loop !== false;
    this.speed = opts.speed || 1;
    this.idleSleepMs = opts.idleSleepMs == null ? IDLE_SLEEP_MS : opts.idleSleepMs;
    this.autoIdle = opts.autoIdle !== false;
    this.onStep = opts.onStep || null;
    this._timers = [];
    this._idleTimer = null;
    this._running = false;
    this._cursor = 0;
  }
  MockAgentSource.prototype = Object.create(AmbientSource.prototype);
  MockAgentSource.prototype.constructor = MockAgentSource;

  MockAgentSource.prototype.getMood = function () {
    return moodFrom(this.state, this.idleSleepMs);
  };

  MockAgentSource.prototype.patch = function (partial) {
    var k;
    for (k in partial) {
      if (Object.prototype.hasOwnProperty.call(partial, k)) { this.state[k] = partial[k]; }
    }
    var m = moodFrom(this.state, this.idleSleepMs);
    if (m !== this._mood) {
      this._mood = m;
      this.emit({ type: 'state.changed', state: m });
    }
    return this;
  };

  /** Apply one named script action. Exposed so tests can drive it directly. */
  MockAgentSource.prototype.step = function (action, payload) {
    switch (action) {
      case 'idle': this.patch({ busy: false, drafting: false, awaitingApproval: false, idleMs: 0 }); break;
      case 'draft': this.humanInput(); this.setDrafting(true); break;
      case 'send': this.setDrafting(false); this.startTask(); break;
      case 'approve-request': this.requestApproval(payload && payload.detail); break;
      case 'approve-grant': this.resolveApproval(true); this.patch({ busy: true }); break;
      case 'approve-deny': this.resolveApproval(false); this.completeTask(false); break;
      case 'complete-ok': this.completeTask(true); break;
      case 'complete-fail': this.completeTask(false); break;
      case 'go-idle': this.patch({ busy: false, drafting: false, idleMs: 0 }); break;
      case 'sleep': this.patch({ idleMs: this.idleSleepMs }); break;
      case 'wake': this.humanInput(); break;
      default: throw new Error('MockAgentSource: unknown action "' + action + '"');
    }
    return this;
  };

  MockAgentSource.prototype.start = function () {
    if (this._running) { return this; }
    this._running = true;
    var self = this;
    var last = this.script.length ? this.script[this.script.length - 1].at : 0;

    this.script.forEach(function (s) {
      var t = setTimeout(function () {
        if (!self._running) { return; }
        self.step(s.do, s);
        if (self.onStep) { self.onStep(s); }
      }, s.at / self.speed);
      self._timers.push(t);
    });

    if (this.loop) {
      var t = setTimeout(function () {
        if (!self._running) { return; }
        self.stop(); self.start();
      }, (last + 2000) / this.speed);
      this._timers.push(t);
    }

    if (this.autoIdle) {
      this._idleTimer = setInterval(function () {
        if (!self._running) { return; }
        if (!self.state.busy && !self.state.drafting && !self.state.awaitingApproval) {
          self.tickIdle(250 * self.speed);
        }
      }, 250);
    }
    return this;
  };

  MockAgentSource.prototype.stop = function () {
    this._running = false;
    this._timers.forEach(clearTimeout);
    this._timers = [];
    if (this._idleTimer) { clearInterval(this._idleTimer); this._idleTimer = null; }
    return this;
  };

  MockAgentSource.prototype.isRunning = function () { return this._running; };

  /* --- bind a source to a BloopySprite pet -------------------------------
   * The whole integration is one function. Sticky state drives the base
   * animation; pulses fire transient one-shots on top.
   * -------------------------------------------------------------------- */

  /**
   * @param {AmbientSource} source
   * @param {object} pet    a BloopySprite instance
   * @param {object} [opts] map:{mood->state}, idleSleepMs, celebrate:boolean
   * @returns {function()} unbind
   */
  function bindToPet(source, pet, opts) {
    opts = opts || {};
    var map = opts.map || MOOD_TO_STATE;
    var celebrate = opts.celebrate !== false;
    var current = null;

    function applyMood() {
      var mood = source.getMood(opts.idleSleepMs);
      var target = map[mood] || 'idle';
      if (target === current) { return; }
      current = target;
      pet.setState(target);
    }

    var unsub = source.subscribe(function (e) {
      if (e.type === 'state.changed') { applyMood(); return; }
      // Pulses drive transients; the base reasserts itself afterwards.
      if (e.type === 'task.completed' && celebrate) {
        if (e.ok) {
          pet.play('buttonPress', { back: map[source.getMood(opts.idleSleepMs)] || 'idle' });
        } else {
          pet.play('splat', { back: map[source.getMood(opts.idleSleepMs)] || 'idle' });
        }
        current = null;   // force a re-apply once the transient reverts
        return;
      }
      if (e.type === 'human.input' && source.state.idleMs === 0) { applyMood(); }
    });

    applyMood();
    return function () { unsub(); };
  }

  var BloopyAmbient = {
    IDLE_SLEEP_MS: IDLE_SLEEP_MS,
    MOODS: MOODS,
    MOOD_TO_STATE: MOOD_TO_STATE,
    DEFAULT_SCRIPT: DEFAULT_SCRIPT,
    moodFrom: moodFrom,
    AmbientSource: AmbientSource,
    MockAgentSource: MockAgentSource,
    bindToPet: bindToPet
  };

  if (typeof module === 'object' && module.exports) { module.exports = BloopyAmbient; }
  global.BloopyAmbient = BloopyAmbient;

})(typeof window !== 'undefined' ? window : globalThis);
