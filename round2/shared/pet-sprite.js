/* =============================================================================
 * BloopySprite — zero-dependency pixel-art pet sprite runtime
 * Classic script. Exposes window.BloopySprite. No modules, no build, no deps.
 *
 * Assets: VS Code "chat pet" (Buddy), MIT — see vendor-notice.txt.
 * Behaviour re-implemented from the upstream widget; no upstream code copied.
 *
 * Design notes carried over from the upstream implementation:
 *   - Frame timing is DRIFT-FREE: the current frame is derived from absolute
 *     elapsed time, never by incrementing a counter on an interval.
 *   - State changes are FLASH-FREE: two canvases double-buffer; the swap only
 *     happens inside the new image's `load` handler.
 *   - Reduced motion selects a DIFFERENT SOURCE (a 1-frame still), it does not
 *     merely stop an animation. The pet stays present and expressive.
 *   - Gaze is QUANTIZED to 9 directions. Coarser reads as more deliberate.
 * ========================================================================== */
(function (global) {
  'use strict';

  var VERSION = '1.0.0';

  /* --- geometry (source space) --------------------------------------------
   * Every frame is 96px tall. The pet body occupies x[0..95] in EVERY frame,
   * including the wide ones — verified by alpha bbox. Wide frames extend to
   * the RIGHT with a prop (typing: keyboard, buttonPress: button + arm), so
   * left:0 anchoring keeps the body stable across all states.
   * Pupil rects (source px), verified by pixel diff against the -tracking art:
   *   left (40,64) 8x8, right (64,64) 8x8   [12 tall covers the eye-bob]
   * --------------------------------------------------------------------- */
  var SRC = 96;
  var BASE_DISPLAY = 48;           // display px at scale 1 => 2:1 downscale
  var EYE = {
    leftX: 36, rightX: 60, y: 60, size: 16,   // eye box, source px
    pupilInset: 4, pupilSize: 8,              // pupil within eye box
    pupilTravel: 4                            // source px of pupil travel
  };

  /* --- frame duration tables ----------------------------------------------
   * Transcribed from the upstream implementation as factual timing data.
   * Note the deliberate long TERMINAL HOLDS (love 1980, cool 1640,
   * buttonPress 1000) — that is comedy timing encoded as data.
   * --------------------------------------------------------------------- */
  function rep(n, ms) { var a = []; for (var i = 0; i < n; i++) { a.push(ms); } return a; }

  var D_IDLE = rep(50, 40);                                    // 2000ms
  var D_SLEEP = rep(8, 300);                                   // 2400ms
  var D_WAKE = [160, 100, 80, 90, 90, 90, 100, 170];           //  880ms, hand-eased
  var D_TYPING = [400, 600];                                   // 1000ms
  var D_BUTTON = [500, 300, 350, 250, 450, 1000];              // 2850ms
  var D_FALLING = rep(4, 120);                                 //  480ms
  var D_SPLAT = [120, 100, 100, 200];                          //  520ms
  var D_CLAP = [80, 40, 40, 40, 80, 40, 40, 40, 40, 80, 40, 40, 80]; // 680ms
  var D_LOVE = [200, 200, 380, 100, 80, 1980];                 // 2940ms
  var D_COOL = [600, 120, 120, 120, 160, 80, 80, 80, 1640];    // 3000ms
  var D_SEARCH = rep(4, 500);                                  // 2000ms
  var D_SPEECH = [220, 220, 220, 100, 160, 180];               // 1100ms
  // ORIGINAL TO THIS PROJECT: upstream ships this 5-frame sheet but wires no
  // durations for it, so upstream never animates it. A mouth-flap talk cycle.
  var D_YAP = [90, 70, 90, 70, 120];                           //  440ms

  /* --- state table ---------------------------------------------------------
   * sprite : asset basename stem (variant is interpolated)
   * track  : uses the eyeless "-tracking" art + DOM pupils
   * fw     : frame width in source px
   * dur    : frame durations; [] => still only
   * once   : play a single iteration then hold the last frame + fire onComplete
   * --------------------------------------------------------------------- */
  var STATES = {
    idle: { sprite: 'buddy-idle', track: true, fw: 96, dur: D_IDLE, once: false },
    rendering: { sprite: 'buddy-rendering', track: true, fw: 96, dur: D_IDLE, once: false },
    clapping: { sprite: 'buddy-clapping', track: true, fw: 96, dur: D_CLAP, once: false },
    // `complete` is the rare spin; upstream uses the EYED idle art for it.
    complete: { sprite: 'buddy-idle', track: false, fw: 96, dur: D_IDLE, once: false },
    sleep: { sprite: 'buddy-sleep', track: false, fw: 96, dur: D_SLEEP, once: false },
    waking: { sprite: 'buddy-waking', track: false, fw: 96, dur: D_WAKE, once: true },
    typing: { sprite: 'buddy-typing', track: false, fw: 168, dur: D_TYPING, once: false },
    buttonPress: { sprite: 'buddy-press-button', track: false, fw: 160, dur: D_BUTTON, once: true },
    love: { sprite: 'buddy-love', track: false, fw: 96, dur: D_LOVE, once: false },
    cool: { sprite: 'buddy-cool', track: false, fw: 96, dur: D_COOL, once: true },
    falling: { sprite: 'buddy-falling', track: false, fw: 96, dur: D_FALLING, once: false },
    splat: { sprite: 'buddy-splat', track: false, fw: 96, dur: D_SPLAT, once: true },
    searching: { sprite: 'buddy-search', track: false, fw: 96, dur: D_SEARCH, once: true },
    onTheRun: { sprite: 'buddy-search', track: false, fw: 96, dur: [], once: false },
    yapping: { sprite: 'buddy-yapping', track: false, fw: 96, dur: D_YAP, once: false }
  };

  /** The overlay bubble shown beside the pet (upstream: only while `rendering`). */
  var SPEECH = { sprite: 'buddy-speech', track: false, fw: 96, dur: D_SPEECH, once: false };

  var STATE_NAMES = Object.keys(STATES);

  /* --- pure helpers (exported for tests) --------------------------------- */

  /**
   * Drift-free frame lookup. Derives the frame from ABSOLUTE elapsed time so
   * a slow tick or a backgrounded tab can never accumulate error.
   * @returns {{frame:number, done:boolean, nextDelay:number}}
   */
  function frameAt(durations, elapsed, once) {
    if (!durations || durations.length === 0) {
      return { frame: 0, done: true, nextDelay: 0 };
    }
    var total = 0, i;
    for (i = 0; i < durations.length; i++) { total += durations[i]; }
    if (total <= 0) { return { frame: 0, done: true, nextDelay: 0 }; }

    if (once && elapsed >= total) {
      return { frame: durations.length - 1, done: true, nextDelay: 0 };
    }
    var t = elapsed < 0 ? 0 : elapsed % total;
    var end = 0;
    for (i = 0; i < durations.length; i++) {
      end += durations[i];
      if (t < end) { return { frame: i, done: false, nextDelay: end - t }; }
    }
    return { frame: durations.length - 1, done: false, nextDelay: total };
  }

  /**
   * Quantize a cursor direction to one of 9 discrete values (-1|0|1 per axis).
   * Coarser than "realistic" tracking and reads as far more deliberate.
   */
  function gazeDirection(cursorX, cursorY, centerX, centerY) {
    var dx = cursorX - centerX, dy = cursorY - centerY;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d === 0) { return [0, 0]; }
    return [Math.round(dx / d), Math.round(dy / d)];
  }

  /** Resolve a state (or the speech overlay) to its two asset URLs. */
  function resolveSources(def, variant, assetPath) {
    var suffix = def.track ? '-tracking-96' : '-96';
    var stem = assetPath + def.sprite + '-' + variant + suffix;
    var still = { url: stem + '.png', fw: def.fw, dur: [], once: true };
    return {
      animated: def.dur.length ? { url: stem + '.spritesheet.png', fw: def.fw, dur: def.dur, once: def.once } : still,
      reduced: still
    };
  }

  /** Every asset URL this runtime can request, for preloading / path checks. */
  function assetManifest(variant, assetPath) {
    variant = variant || 'stable';
    assetPath = assetPath == null ? '' : assetPath;
    var seen = {}, out = [], k;
    function add(def) {
      var s = resolveSources(def, variant, assetPath);
      [s.animated.url, s.reduced.url].forEach(function (u) {
        if (!seen[u]) { seen[u] = 1; out.push(u); }
      });
    }
    for (k in STATES) { if (Object.prototype.hasOwnProperty.call(STATES, k)) { add(STATES[k]); } }
    add(SPEECH);
    return out.sort();
  }

  /* --- internal: one double-buffered canvas layer ------------------------ */

  function Layer(host, className, doc) {
    this.el = doc.createElement('div');
    this.el.className = className;
    this.canvases = [makeCanvas(doc), makeCanvas(doc)];
    this.el.appendChild(this.canvases[0].el);
    this.el.appendChild(this.canvases[1].el);
    this.active = null;          // currently visible canvas record
    this.pending = null;         // {canvas, source, token}
    this.timer = null;
    this.startedAt = 0;
    this.source = null;
    this.onComplete = null;
    this.token = 0;
    host.appendChild(this.el);
  }

  function makeCanvas(doc) {
    var c = doc.createElement('canvas');
    c.className = 'bloopy-pet__canvas';
    c.width = SRC; c.height = SRC;
    c.setAttribute('aria-hidden', 'true');
    c.style.display = 'none';
    var ctx = c.getContext('2d');
    if (ctx) { ctx.imageSmoothingEnabled = false; }
    return { el: c, ctx: ctx, img: null, url: null };
  }

  Layer.prototype.clearTimer = function () {
    if (this.timer !== null) { clearTimeout(this.timer); this.timer = null; }
  };

  Layer.prototype.hide = function () {
    this.clearTimer();
    this.el.style.display = 'none';
    this.source = null;
    this.pending = null;
    this.token++;
  };

  Layer.prototype.show = function () { this.el.style.display = ''; };

  /**
   * Swap to a new source with NO FLASH: decode into the inactive canvas and
   * only reveal it once the image has loaded. Re-entrant calls are guarded by
   * a monotonic token so out-of-order loads are discarded.
   */
  Layer.prototype.setSource = function (source, opts) {
    opts = opts || {};
    var self = this;
    var restart = !!opts.restart;

    if (!restart && this.active && this.active.url === source.url && this.source) {
      this.source = source;
      return;
    }

    var target = this.active === this.canvases[0] ? this.canvases[1] : this.canvases[0];
    var token = ++this.token;
    this.pending = { canvas: target, source: source, token: token };
    this.onComplete = opts.onComplete || null;

    var reveal = function () {
      if (self.token !== token) { return; }              // superseded
      self.pending = null;
      self.clearTimer();
      if (self.active && self.active !== target) { self.active.el.style.display = 'none'; }
      target.el.style.display = '';
      self.active = target;
      self.source = source;
      self.el.style.display = '';
      self.startedAt = now();
      self.applySize(source);
      self.drawFrame(0);
      if (source.dur.length < 2) {
        if (opts.onComplete) { opts.onComplete(); }
        return;
      }
      self.schedule(source.dur[0]);
    };

    if (target.url === source.url && target.img && target.img.complete && target.img.naturalWidth > 0) {
      reveal();
      return;
    }
    var img = new Image();
    img.decoding = 'async';
    img.alt = '';
    target.img = img;
    target.url = source.url;
    img.onload = reveal;
    img.onerror = function () {
      if (self.token === token) { self.pending = null; }
      if (opts.onError) { opts.onError(source.url); }
    };
    img.src = source.url;
  };

  Layer.prototype.applySize = function (source) {
    var scale = this.displaySize / SRC;          // display px per source px
    var w = Math.round(source.fw * scale);
    var h = Math.round(SRC * scale);
    var c = this.active;
    c.el.width = source.fw; c.el.height = SRC;
    if (c.ctx) { c.ctx.imageSmoothingEnabled = false; }
    c.el.style.width = w + 'px';
    c.el.style.height = h + 'px';
    this.el.style.width = w + 'px';
    this.el.style.height = h + 'px';
  };

  Layer.prototype.drawFrame = function (frame) {
    var c = this.active;
    if (!c || !c.ctx || !c.img) { return; }
    var s = this.source;
    c.ctx.clearRect(0, 0, s.fw, SRC);
    c.ctx.drawImage(c.img, frame * s.fw, 0, s.fw, SRC, 0, 0, s.fw, SRC);
    this.frame = frame;
  };

  Layer.prototype.schedule = function (delay) {
    var self = this;
    this.clearTimer();
    if (this.paused) { return; }
    this.timer = setTimeout(function () { self.tick(); }, Math.max(1, Math.ceil(delay)));
  };

  Layer.prototype.tick = function () {
    this.timer = null;
    if (!this.source || this.paused) { return; }
    var f = frameAt(this.source.dur, now() - this.startedAt, this.source.once);
    if (f.frame !== this.frame) { this.drawFrame(f.frame); }
    if (f.done) {
      var cb = this.onComplete;
      this.onComplete = null;
      if (cb) { cb(); }
      return;
    }
    this.schedule(f.nextDelay);
  };

  /** Resume from wherever the absolute clock says we should be — no catch-up. */
  Layer.prototype.resync = function () {
    if (!this.source || this.paused) { return; }
    if (this.source.dur.length < 2) { return; }
    var f = frameAt(this.source.dur, now() - this.startedAt, this.source.once);
    if (f.frame !== this.frame) { this.drawFrame(f.frame); }
    if (!f.done) { this.schedule(f.nextDelay); }
  };

  Layer.prototype.setPaused = function (p) {
    this.paused = !!p;
    if (this.paused) { this.clearTimer(); } else { this.resync(); }
  };

  Layer.prototype.setDisplaySize = function (px) {
    this.displaySize = px;
    if (this.source) { this.applySize(this.source); this.drawFrame(this.frame || 0); }
  };

  Layer.prototype.dispose = function () {
    this.clearTimer();
    this.token++;
    if (this.el.parentNode) { this.el.parentNode.removeChild(this.el); }
  };

  function now() {
    return (global.performance && global.performance.now) ? global.performance.now() : Date.now();
  }

  /* --- Pet instance ------------------------------------------------------ */

  /**
   * @param {object} opts
   *  parent        {HTMLElement}  required mount point
   *  assetPath     {string}       default './assets/chatPet/'
   *  variant       {string}       default 'stable'
   *  scale         {number}       default 1  (1 => 48px; integers stay crisp)
   *  state         {string}       initial state, default 'idle'
   *  gaze          {boolean}      default true (only affects `track` states)
   *  reducedMotion {boolean|'auto'} default 'auto'
   *  speech        {boolean}      default true (bubble during `rendering`)
   *  pauseWhenHidden {boolean}    default true
   *  onStateChange {function(state)}
   *  onComplete    {function(state)}
   *  onError       {function(url)}
   */
  function Pet(opts) {
    opts = opts || {};
    if (!opts.parent) { throw new Error('BloopySprite.create: `parent` is required'); }

    var doc = opts.parent.ownerDocument || global.document;
    this.doc = doc;
    this.assetPath = opts.assetPath == null ? './assets/chatPet/' : opts.assetPath;
    this.variant = opts.variant || 'stable';
    this.scale = opts.scale == null ? 1 : opts.scale;
    this.gazeEnabled = opts.gaze !== false;
    this.speechEnabled = opts.speech !== false;
    this.pauseWhenHidden = opts.pauseWhenHidden !== false;
    this.onStateChange = opts.onStateChange || null;
    this.onCompleteCb = opts.onComplete || null;
    this.onError = opts.onError || null;

    this._disposed = false;
    this._state = null;
    this._reduced = false;
    this._reducedMode = null;
    this._mql = null;
    this._gaze = [0, 0];
    this._revertTo = null;

    // DOM
    this.element = doc.createElement('div');
    this.element.className = 'bloopy-pet';
    this.element.setAttribute('data-variant', this.variant);

    this.body = new Layer(this.element, 'bloopy-pet__body', doc);
    this.speech = new Layer(this.element, 'bloopy-pet__speech', doc);
    this.speech.hide();

    this.eyes = doc.createElement('div');
    this.eyes.className = 'bloopy-pet__eyes';
    this.eyes.setAttribute('aria-hidden', 'true');
    this.pupils = [];
    ['left', 'right'].forEach(function (side) {
      var eye = doc.createElement('div');
      eye.className = 'bloopy-pet__eye bloopy-pet__eye--' + side;
      var pupil = doc.createElement('div');
      pupil.className = 'bloopy-pet__pupil';
      eye.appendChild(pupil);
      this.pupils.push(pupil);
      this.eyes.appendChild(eye);
    }, this);
    this.element.appendChild(this.eyes);

    opts.parent.appendChild(this.element);

    this.setScale(this.scale);
    this.setReducedMotion(opts.reducedMotion == null ? 'auto' : opts.reducedMotion);

    // Pause when the tab is hidden; resync (not catch-up) on return.
    var self = this;
    this._onVis = function () {
      if (!self.pauseWhenHidden) { return; }
      var hidden = !!doc.hidden;
      self.body.setPaused(hidden);
      self.speech.setPaused(hidden);
    };
    doc.addEventListener('visibilitychange', this._onVis);

    this.setState(opts.state || 'idle', { restart: true });
  }

  Pet.prototype.displaySize = function () { return BASE_DISPLAY * this.scale; };

  /** Set the rendered size. Integer scales keep the pixel grid exact. */
  Pet.prototype.setScale = function (scale) {
    this.scale = scale > 0 ? scale : 1;
    var px = this.displaySize();
    var f = px / SRC;                                   // display px per source px
    var e = this.element.style;
    e.setProperty('--pet-size', px + 'px');
    e.setProperty('--pet-eye-x-left', (EYE.leftX * f) + 'px');
    e.setProperty('--pet-eye-x-right', (EYE.rightX * f) + 'px');
    e.setProperty('--pet-eye-y', (EYE.y * f) + 'px');
    e.setProperty('--pet-eye-size', (EYE.size * f) + 'px');
    e.setProperty('--pet-pupil-inset', (EYE.pupilInset * f) + 'px');
    e.setProperty('--pet-pupil-size', (EYE.pupilSize * f) + 'px');
    e.setProperty('--pet-pupil-travel', (EYE.pupilTravel * f) + 'px');
    this.body.setDisplaySize(px);
    this.speech.setDisplaySize(px);
    this._applyGaze();
    return this;
  };

  /** @param {boolean|'auto'} mode */
  Pet.prototype.setReducedMotion = function (mode) {
    var self = this;
    if (this._mql && this._mqlHandler) {
      if (this._mql.removeEventListener) { this._mql.removeEventListener('change', this._mqlHandler); }
      else if (this._mql.removeListener) { this._mql.removeListener(this._mqlHandler); }
      this._mql = null; this._mqlHandler = null;
    }
    this._reducedMode = mode;
    if (mode === 'auto') {
      var mq = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)');
      if (mq) {
        this._mql = mq;
        this._mqlHandler = function () { self._setReduced(mq.matches); };
        if (mq.addEventListener) { mq.addEventListener('change', this._mqlHandler); }
        else if (mq.addListener) { mq.addListener(this._mqlHandler); }
        this._setReduced(mq.matches);
        return this;
      }
      this._setReduced(false);
      return this;
    }
    this._setReduced(!!mode);
    return this;
  };

  Pet.prototype._setReduced = function (v) {
    if (this._reduced === v) { return; }
    this._reduced = v;
    this.element.classList.toggle('bloopy-pet--reduced', v);
    if (this._state) { this.setState(this._state, { restart: true, silent: true }); }
  };

  Pet.prototype.isReducedMotion = function () { return this._reduced; };
  Pet.prototype.getState = function () { return this._state; };

  /**
   * Switch to `name`. Flash-free: the swap happens on image load.
   * @param {string} name
   * @param {object} [opts] restart:boolean, onComplete:fn, silent:boolean
   */
  Pet.prototype.setState = function (name, opts) {
    if (this._disposed) { return this; }
    var def = STATES[name];
    if (!def) { throw new Error('BloopySprite: unknown state "' + name + '"'); }
    opts = opts || {};
    var self = this;
    var srcs = resolveSources(def, this.variant, this.assetPath);
    var source = this._reduced ? srcs.reduced : srcs.animated;
    var changed = this._state !== name;
    this._state = name;
    this.element.setAttribute('data-state', name);

    this.body.setSource(source, {
      restart: opts.restart !== false && (changed || opts.restart === true),
      onComplete: function () {
        if (self._disposed) { return; }
        if (opts.onComplete) { opts.onComplete(name); }
        if (self.onCompleteCb) { self.onCompleteCb(name); }
        if (self._revertTo && self._revertTo.from === name) {
          var back = self._revertTo.to; self._revertTo = null;
          self.setState(back, { restart: true });
        }
      },
      onError: this.onError
    });

    // Eyes: only tracking states get DOM pupils.
    var showEyes = this.gazeEnabled && def.track;
    this.eyes.classList.toggle('is-visible', showEyes);

    // Speech bubble: upstream shows it only while `rendering`.
    if (this.speechEnabled && name === 'rendering') {
      var sp = resolveSources(SPEECH, this.variant, this.assetPath);
      this.speech.show();
      this.speech.setSource(this._reduced ? sp.reduced : sp.animated, { restart: true, onError: this.onError });
    } else {
      this.speech.hide();
    }

    if (changed && !opts.silent && this.onStateChange) { this.onStateChange(name); }
    return this;
  };

  /**
   * Play a one-shot and automatically return to `back` (default: current state).
   * For looping states, pass `holdMs` to control how long it stays.
   */
  Pet.prototype.play = function (name, opts) {
    opts = opts || {};
    var back = opts.back || (this._state && this._state !== name ? this._state : 'idle');
    var def = STATES[name];
    if (!def) { throw new Error('BloopySprite: unknown state "' + name + '"'); }
    var self = this;

    if (this._holdTimer) { clearTimeout(this._holdTimer); this._holdTimer = null; }

    if (def.once && !this._reduced) {
      this._revertTo = { from: name, to: back };
      this.setState(name, { restart: true, onComplete: opts.onComplete });
      return this;
    }
    // Looping (or reduced-motion still): hold for a fixed duration.
    var total = 0;
    for (var i = 0; i < def.dur.length; i++) { total += def.dur[i]; }
    var hold = opts.holdMs != null ? opts.holdMs : (total || 1200);
    this._revertTo = null;
    this.setState(name, { restart: true });
    this._holdTimer = setTimeout(function () {
      self._holdTimer = null;
      if (self._disposed || self._state !== name) { return; }
      if (opts.onComplete) { opts.onComplete(name); }
      if (self.onCompleteCb) { self.onCompleteCb(name); }
      self.setState(back, { restart: true });
    }, hold);
    return this;
  };

  Pet.prototype.setGaze = function (on) {
    this.gazeEnabled = !!on;
    var def = STATES[this._state];
    this.eyes.classList.toggle('is-visible', this.gazeEnabled && !!(def && def.track));
    return this;
  };

  /** Point the pupils at a viewport coordinate (quantized to 9 directions). */
  Pet.prototype.lookAt = function (clientX, clientY) {
    var r = this.element.getBoundingClientRect();
    // The body core is the leftmost 96 source px, even in wide frames.
    var core = this.displaySize();
    this._gaze = gazeDirection(clientX, clientY, r.left + core / 2, r.top + core / 2);
    this._applyGaze();
    return this;
  };

  Pet.prototype.setGazeDirection = function (x, y) {
    this._gaze = [x, y];
    this._applyGaze();
    return this;
  };

  Pet.prototype._applyGaze = function () {
    if (!this.pupils) { return; }
    var f = this.displaySize() / SRC;
    // 4 source px of travel => 2 CSS px at scale 1, matching upstream.
    var t = EYE.pupilTravel * f;
    var tx = this._gaze[0] * t, ty = this._gaze[1] * t;
    for (var i = 0; i < this.pupils.length; i++) {
      this.pupils[i].style.transform = 'translate(' + tx + 'px,' + ty + 'px)';
    }
  };

  Pet.prototype.getGaze = function () { return [this._gaze[0], this._gaze[1]]; };

  Pet.prototype.pause = function () { this.body.setPaused(true); this.speech.setPaused(true); return this; };
  Pet.prototype.resume = function () { this.body.setPaused(false); this.speech.setPaused(false); return this; };

  Pet.prototype.dispose = function () {
    if (this._disposed) { return; }
    this._disposed = true;
    if (this._holdTimer) { clearTimeout(this._holdTimer); }
    if (this._mql && this._mqlHandler) {
      if (this._mql.removeEventListener) { this._mql.removeEventListener('change', this._mqlHandler); }
      else if (this._mql.removeListener) { this._mql.removeListener(this._mqlHandler); }
    }
    this.doc.removeEventListener('visibilitychange', this._onVis);
    this.body.dispose();
    this.speech.dispose();
    if (this.element.parentNode) { this.element.parentNode.removeChild(this.element); }
  };

  /* --- rendering hygiene auditor ----------------------------------------
   * Pixel art survives exactly two things: an integer device-pixel mapping,
   * and being left alone. This walks a live pet and reports every place either
   * is broken. DOM-only; returns { ok, issues[], info } and never throws.
   *
   * What counts as an issue, and why:
   *   filter          any CSS filter on the pet OR ANY ANCESTOR routes the
   *                   sprite through a filter pass. A zero-blur drop-shadow is
   *                   usually harmless in practice, so it is reported at
   *                   severity 'warn'; anything with a blur radius is 'error'.
   *   transform       scale/rotate/skew resamples the pixel grid. A pure
   *                   translate is fine; a FRACTIONAL pure translate is 'warn'.
   *   mix-blend-mode  recolours the sprite.
   *   opacity         < 1 tints it against the backdrop.
   *   position        a fractional left/top puts source pixels between device
   *                   pixels.
   *   scale           what actually matters is DEVICE pixels per source pixel.
   *                   96 source px shown at 144 CSS px is 1.5 css-px per source
   *                   px — uneven at dpr 1, but exactly 3 at dpr 2. So this is
   *                   reported against the real devicePixelRatio.
   * -------------------------------------------------------------------- */

  var IDENTITY_2D = /^matrix\(1,\s*0,\s*0,\s*1,\s*([-\d.]+),\s*([-\d.]+)\)$/;

  function nearlyInt(n, eps) { return Math.abs(n - Math.round(n)) < (eps == null ? 0.01 : eps); }

  function auditRendering(pet, opts) {
    opts = opts || {};
    var issues = [];
    var info = {};

    var root = pet && pet.element ? pet.element : pet;
    if (!root || !root.ownerDocument || typeof root.getBoundingClientRect !== 'function') {
      return { ok: false, issues: [{ severity: 'error', code: 'no-element', message: 'auditRendering: pass a Pet or its element' }], info: info };
    }
    var win = root.ownerDocument.defaultView || global;
    var css = win.getComputedStyle ? win.getComputedStyle.bind(win) : null;
    if (!css) {
      return { ok: false, issues: [{ severity: 'error', code: 'no-cssom', message: 'no getComputedStyle available' }], info: info };
    }

    function add(severity, code, message, extra) {
      var it = { severity: severity, code: code, message: message };
      if (extra) { for (var k in extra) { if (Object.prototype.hasOwnProperty.call(extra, k)) { it[k] = extra[k]; } } }
      issues.push(it);
    }
    function describe(el) {
      var cls = typeof el.className === 'string' ? el.className : (el.getAttribute && el.getAttribute('class')) || '';
      return el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (cls ? '.' + String(cls).trim().split(/\s+/).join('.') : '');
    }

    /* ---- ancestor chain: filters, blends, transforms, opacity ---- */
    var chain = [];
    var node = root;
    var stopAt = opts.stopAt || root.ownerDocument.documentElement;
    while (node && node !== stopAt.parentElement) {
      var s = css(node);
      var isPet = node === root;
      var entry = { el: describe(node), self: isPet };

      if (s.filter && s.filter !== 'none') {
        entry.filter = s.filter;
        var blurred = /blur\(\s*(?!0(px)?\s*\))/.test(s.filter);
        add(blurred ? 'error' : 'warn', 'filter',
          (isPet ? 'the pet' : 'ancestor ' + describe(node)) + ' has filter: ' + s.filter +
          (blurred ? ' — a blur radius resamples the sprite'
                   : ' — zero-blur, so the grid survives, but the pet is not untouched'),
          { element: describe(node), value: s.filter });
      }
      if (s.mixBlendMode && s.mixBlendMode !== 'normal') {
        entry.mixBlendMode = s.mixBlendMode;
        add('error', 'blend', describe(node) + ' has mix-blend-mode: ' + s.mixBlendMode + ' — this recolours the pet',
          { element: describe(node), value: s.mixBlendMode });
      }
      if (s.opacity && parseFloat(s.opacity) < 1) {
        entry.opacity = s.opacity;
        add('warn', 'opacity', describe(node) + ' has opacity ' + s.opacity + ' — the pet is tinted by the backdrop',
          { element: describe(node), value: s.opacity });
      }
      if (s.transform && s.transform !== 'none') {
        entry.transform = s.transform;
        var m = IDENTITY_2D.exec(s.transform);
        if (!m) {
          add('error', 'transform', describe(node) + ' has a non-translate transform: ' + s.transform +
            ' — scale/rotate/skew resamples the pixel grid',
            { element: describe(node), value: s.transform });
        } else {
          var tx = parseFloat(m[1]), ty = parseFloat(m[2]);
          entry.translate = [tx, ty];
          if (!nearlyInt(tx) || !nearlyInt(ty)) {
            add('warn', 'fractional-translate', describe(node) + ' translates by a fractional amount (' +
              tx + ', ' + ty + ') — source pixels land between device pixels',
              { element: describe(node), value: [tx, ty] });
          }
        }
      }
      if (Object.keys(entry).length > 2) { chain.push(entry); }
      if (node === stopAt) { break; }
      node = node.parentElement;
    }
    info.chain = chain;

    /* ---- the pet's own placement ---- */
    var st = root.style || {};
    var declared = { left: st.left, top: st.top };
    info.declaredPosition = declared;
    ['left', 'top'].forEach(function (side) {
      var raw = declared[side];
      if (raw && /px$/.test(raw)) {
        var v = parseFloat(raw);
        if (!nearlyInt(v, 1e-6)) {
          add('warn', 'fractional-position', 'the pet declares ' + side + ': ' + raw +
            ' — round pet positions to whole CSS pixels', { side: side, value: v });
        }
      }
    });

    var rect = root.getBoundingClientRect();
    info.rect = { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
    info.rectIsWhole = nearlyInt(rect.left, 0.001) && nearlyInt(rect.top, 0.001);
    if (!info.rectIsWhole) {
      add('info', 'fractional-rect', 'the pet renders at a fractional viewport position (' +
        rect.left.toFixed(3) + ', ' + rect.top.toFixed(3) + ') — often inherited from ancestor layout ' +
        'rather than the pet itself; check `declaredPosition` and the ancestor chain first',
        { x: rect.left, y: rect.top });
    }

    /* ---- scale: device pixels per source pixel ---- */
    var canvas = root.querySelector ? root.querySelector('canvas') : null;
    if (canvas) {
      var cs = css(canvas);
      var srcW = canvas.width || SRC;
      var cssW = parseFloat(canvas.style.width || cs.width) || rect.width;
      var dpr = opts.devicePixelRatio == null ? (win.devicePixelRatio || 1) : opts.devicePixelRatio;
      var cssPerSrc = cssW / srcW;
      var devPerSrc = cssPerSrc * dpr;
      info.scale = {
        sourceWidth: srcW, cssWidth: cssW, devicePixelRatio: dpr,
        cssPixelsPerSourcePixel: cssPerSrc, devicePixelsPerSourcePixel: devPerSrc,
        imageRendering: cs.imageRendering
      };
      if (!nearlyInt(devPerSrc, 1e-6)) {
        add('warn', 'non-integer-scale',
          'each source pixel covers ' + devPerSrc.toFixed(3) + ' device pixels (' +
          cssPerSrc + ' css-px × dpr ' + dpr + ') — nearest-neighbour will make some ' +
          'pixels wider than others; prefer a scale where this is a whole number',
          { devicePixelsPerSourcePixel: devPerSrc, cssPixelsPerSourcePixel: cssPerSrc, devicePixelRatio: dpr });
      }
      if (cs.imageRendering === 'auto' || cs.imageRendering === 'smooth') {
        add('error', 'smoothing', 'canvas image-rendering is "' + cs.imageRendering +
          '" — the sprite will be interpolated', { value: cs.imageRendering });
      }
      if (canvas.getContext) {
        var ctx = canvas.getContext('2d');
        if (ctx && ctx.imageSmoothingEnabled) {
          add('error', 'smoothing-2d', 'canvas 2d imageSmoothingEnabled is true — drawImage will interpolate');
        }
      }
    } else {
      add('info', 'no-canvas', 'no canvas found under the pet element (not yet rendered?)');
    }

    info.state = root.getAttribute ? root.getAttribute('data-state') : null;

    var errors = issues.filter(function (i) { return i.severity === 'error'; });
    var warns = issues.filter(function (i) { return i.severity === 'warn'; });
    return {
      ok: errors.length === 0 && warns.length === 0,
      clean: errors.length === 0,
      errors: errors.length,
      warnings: warns.length,
      issues: issues,
      info: info
    };
  }

  /** One-line summary of an auditRendering() result. */
  function formatRenderingAudit(a) {
    if (!a) { return 'no audit'; }
    var head = a.ok ? 'pet hygiene: clean'
      : 'pet hygiene: ' + a.errors + ' error(s), ' + a.warnings + ' warning(s)';
    var lines = a.issues.map(function (i) { return '  [' + i.severity + '] ' + i.code + ' — ' + i.message; });
    return [head].concat(lines).join('\n');
  }

  /* --- public surface ---------------------------------------------------- */

  var BloopySprite = {
    VERSION: VERSION,
    STATES: STATES,
    STATE_NAMES: STATE_NAMES,
    SPEECH: SPEECH,
    SOURCE_SIZE: SRC,
    BASE_DISPLAY: BASE_DISPLAY,
    EYE_GEOMETRY: EYE,

    create: function (opts) { return new Pet(opts); },

    /** Pure helpers, exported so they can be unit-tested without a DOM. */
    frameAt: frameAt,
    gazeDirection: gazeDirection,
    resolveSources: resolveSources,
    assetManifest: assetManifest,

    /** Rendering hygiene. DOM-only; see README "Pet hygiene". */
    auditRendering: auditRendering,
    formatRenderingAudit: formatRenderingAudit,

    /** Decode every asset up front. Resolves to {ok:[], failed:[]}. */
    preload: function (opts) {
      opts = opts || {};
      var urls = assetManifest(opts.variant || 'stable',
        opts.assetPath == null ? './assets/chatPet/' : opts.assetPath);
      return new Promise(function (resolve) {
        var ok = [], failed = [], left = urls.length;
        if (!left) { resolve({ ok: ok, failed: failed }); return; }
        urls.forEach(function (u) {
          var im = new Image();
          im.onload = function () { ok.push(u); if (!--left) { resolve({ ok: ok, failed: failed }); } };
          im.onerror = function () { failed.push(u); if (!--left) { resolve({ ok: ok, failed: failed }); } };
          im.src = u;
        });
      });
    }
  };

  if (typeof module === 'object' && module.exports) { module.exports = BloopySprite; }
  global.BloopySprite = BloopySprite;

})(typeof window !== 'undefined' ? window : globalThis);
