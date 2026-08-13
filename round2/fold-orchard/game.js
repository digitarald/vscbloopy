(function () {
  'use strict';

  var R = window.FoldOrchardRules;
  var Sprite = window.BloopySprite;
  var Ambient = window.BloopyAmbient;
  var query = new URLSearchParams(window.location.search);
  var DEBUG = query.get('debug') === '1';
  var SELFTEST = query.get('selftest') === '1';
  var motionQuery = query.get('motion');
  var forcedReduced = motionQuery === 'reduced';
  var forcedFull = motionQuery === 'full';
  var mediaReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var reducedMotion = forcedReduced || (!forcedFull && !!mediaReduced);
  var petMotion = forcedReduced ? true : (forcedFull ? false : 'auto');
  var SEED = 20260808;
  var HIDE_DEBOUNCE_MS = 650;
  var FACE_FOLD_MS = 520;
  var COLORS = {
    paper: '#f6efdd',
    paperDark: '#e8dfc8',
    ink: '#171711',
    red: '#ef3e24',
    blue: '#1559d6',
    yellow: '#f5c928',
    mint: '#65d7b2'
  };

  document.documentElement.classList.toggle('reduce-motion', reducedMotion);

  var workspace = document.getElementById('workspace');
  var sidePane = document.getElementById('sidePane');
  var divider = document.getElementById('divider');
  var canvas = document.getElementById('roomCanvas');
  var ctx = canvas.getContext('2d');
  var petAnchor = document.getElementById('petAnchor');
  var statusText = document.getElementById('statusText');
  var statusLamp = document.getElementById('statusLamp');
  var faceIndex = document.getElementById('faceIndex');
  var faceName = document.getElementById('faceName');
  var topologyLabel = document.getElementById('topologyLabel');
  var liveRegion = document.getElementById('liveRegion');
  var artifactDialog = document.getElementById('artifactDialog');
  var artifactCanvas = document.getElementById('artifactCanvas');
  var artifactCode = document.getElementById('artifactCode');
  var artifactTitle = document.getElementById('artifactTitle');
  var artifactRoute = document.getElementById('artifactRoute');
  var artifactPetMark = document.getElementById('artifactPetMark');
  var viewArtifact = document.getElementById('viewArtifact');
  var focusReadout = document.getElementById('focusReadout');
  var pendingReadout = document.getElementById('pendingReadout');
  var coalescedReadout = document.getElementById('coalescedReadout');

  var ratio = R.MAGNETS[2];
  var currentMagnet = 2;
  var fold = null;
  var topology = R.createTopology(SEED, 0);
  var artifact = null;
  var pendingArtifact = null;
  var artifactNeedsReveal = false;
  var dragPointer = null;
  var lastPetPosition = { x: 0, y: 0 };
  var drawSize = { width: 0, height: 0, dpr: 1 };
  var resizeFrame = 0;
  var faceFold = null;
  var commitClock = null;
  var commitFrame = 0;
  var commitWatchdog = 0;
  var commitToken = 0;
  var deferredAttention = { away: false, phases: 0, origin: null };
  var visibilityTimer = 0;
  var visibilityHiddenAt = 0;
  var signalSource = new Ambient.AmbientSource();

  var pet = Sprite.create({
    parent: petAnchor,
    assetPath: '../shared/assets/chatPet/',
    state: 'idle',
    scale: choosePetScale(),
    gaze: true,
    speech: false,
    reducedMotion: petMotion
  });

  function choosePetScale() {
    return workspace.clientWidth < 720 ? 1 : 2;
  }

  function announce(message) {
    statusText.textContent = message;
    liveRegion.textContent = '';
    window.requestAnimationFrame(function () { liveRegion.textContent = message; });
  }

  function setStatus(message, mode) {
    announce(message);
    statusLamp.classList.toggle('is-hot', mode === 'hot');
    statusLamp.classList.toggle('is-away', mode === 'away');
  }

  function topologyName(value) {
    return ['PERMUTATION A', 'PERMUTATION B', 'PERMUTATION C'][value] || 'PERMUTATION A';
  }

  function faceForMagnet(index, topologyValue) {
    var value = topologyValue == null ? topology.current : topologyValue;
    return (index + value) % 3;
  }

  function updateFaceCaption() {
    var face = faceForMagnet(currentMagnet);
    faceIndex.textContent = 'FACE ' + R.FACE_ROMANS[face];
    faceName.textContent = R.FACE_NAMES[face];
    topologyLabel.textContent = topologyName(topology.current);
  }

  function updatePane() {
    var percent = ratio * 100;
    workspace.style.setProperty('--pane-x', percent.toFixed(3) + '%');
    divider.setAttribute('aria-valuenow', String(Math.round(percent)));
    divider.setAttribute('aria-valuetext', R.FACE_ROMANS[currentMagnet] + ', ' + Math.round(percent) + ' percent pane');
    updateFaceCaption();
    if (!commitClock) { positionPet(); }
    requestDraw();
  }

  function updateTally() {
    var visited = fold ? fold.visited : [];
    [].forEach.call(document.querySelectorAll('[data-tally]'), function (item) {
      item.classList.toggle('is-visited', visited.indexOf(Number(item.dataset.tally)) !== -1);
    });
    [].forEach.call(document.querySelectorAll('[data-magnet]'), function (item) {
      item.classList.toggle('is-visited', visited.indexOf(Number(item.dataset.magnet)) !== -1);
    });
  }

  function petDestination(index) {
    var paneWidth = Math.max(1, sidePane.clientWidth);
    var paneHeight = Math.max(1, sidePane.clientHeight);
    var face = faceForMagnet(index);
    var positions = [
      [{ x: 0.69, y: 0.63 }, { x: 0.38, y: 0.49 }, { x: 0.58, y: 0.70 }],
      [{ x: 0.31, y: 0.69 }, { x: 0.65, y: 0.53 }, { x: 0.39, y: 0.35 }],
      [{ x: 0.56, y: 0.33 }, { x: 0.31, y: 0.64 }, { x: 0.71, y: 0.54 }]
    ];
    var point = positions[topology.current][face];
    var size = pet.displaySize();
    return R.wholePixelPoint(
      R.clamp(point.x * paneWidth - size / 2, 8, paneWidth - size - 8),
      R.clamp(point.y * paneHeight - size / 2, 58, paneHeight - size - 12)
    );
  }

  function setPetPosition(point) {
    lastPetPosition = R.wholePixelPoint(point.x, point.y);
    petAnchor.style.left = lastPetPosition.x + 'px';
    petAnchor.style.top = lastPetPosition.y + 'px';
  }

  function positionPet() {
    setPetPosition(petDestination(currentMagnet));
  }

  function captureRoomFrame() {
    if (!canvas.width || !canvas.height) { return null; }
    var copy = document.createElement('canvas');
    copy.width = canvas.width;
    copy.height = canvas.height;
    var copyCtx = copy.getContext('2d');
    copyCtx.imageSmoothingEnabled = false;
    copyCtx.drawImage(canvas, 0, 0);
    return copy;
  }

  function startFaceFold(fromFace, toFace, previous) {
    if (fromFace === toFace || reducedMotion || !previous) {
      faceFold = null;
      return;
    }
    faceFold = {
      from: fromFace,
      to: toFace,
      startedAt: Date.now(),
      duration: FACE_FOLD_MS,
      previous: previous
    };
    workspace.classList.add('is-face-folding');
  }

  function beginDrag(pointerId) {
    if (topology.away || commitClock || pendingArtifact) {
      var message = commitClock || pendingArtifact
        ? 'THE CURRENT FOLD MUST LAND BEFORE ANOTHER BEGINS.'
        : 'THE ROOM IS QUIET WHILE BLOOPY SLEEPS.';
      setStatus(message, 'away');
      return false;
    }
    if (fold && fold.routeState !== 'rest') { return false; }
    fold = R.startFold(currentMagnet, artifact);
    dragPointer = pointerId == null ? 'keyboard' : pointerId;
    workspace.classList.add('is-dragging');
    updateTally();
    pet.setState('idle');
    setStatus('KEEP ONE GRIP. FIND THE OTHER TWO CREASES.', 'hot');
    return true;
  }

  function visit(index) {
    if (!fold) { return; }
    if (index === currentMagnet && fold.visited.indexOf(index) !== -1) { return; }
    resizeCanvas();
    drawRoom(Date.now());
    var previous = captureRoomFrame();
    var oldFace = faceForMagnet(currentMagnet);
    currentMagnet = index;
    ratio = R.MAGNETS[index];
    fold = R.visitMagnet(fold, index);
    var newFace = faceForMagnet(currentMagnet);
    startFaceFold(oldFace, newFace, previous);
    updatePane();
    updateTally();
    pet.play('searching', { back: 'idle' });
    if (fold.ready) {
      setStatus('ALL THREE FACES CONNECT. RELEASE TO PRESS.', 'hot');
    } else {
      setStatus('CREASE ' + R.FACE_ROMANS[index] + ' FOUND. FOLLOW HINGE 07.', 'hot');
    }
  }

  function keyboardTraverse(target) {
    if (!fold || !dragPointer) {
      if (!beginDrag(null)) { return; }
    }
    R.magnetPath(currentMagnet, target).forEach(function (index) { visit(index); });
  }

  function dragTo(clientX) {
    if (!fold) { return; }
    var rect = workspace.getBoundingClientRect();
    var raw = (clientX - rect.left) / Math.max(1, rect.width);
    var magnetic = R.magneticWidth(raw);
    ratio = magnetic.ratio;
    if (magnetic.locked && magnetic.index !== currentMagnet) {
      visit(magnetic.index);
      return;
    }
    if (!magnetic.locked && fold.routeState === 'inspecting') {
      fold = R.resumeFold(fold);
      pet.setState('idle');
    }
    updatePane();
    var dividerRect = divider.getBoundingClientRect();
    pet.lookAt(dividerRect.left, dividerRect.top + dividerRect.height / 2);
  }

  function cancelDrag(message) {
    if (!fold || !dragPointer) { return; }
    var start = fold.startIndex;
    fold = R.interruptFold(fold);
    currentMagnet = start;
    ratio = R.MAGNETS[start];
    dragPointer = null;
    faceFold = null;
    workspace.classList.remove('is-dragging', 'is-face-folding');
    pet.setState(topology.away ? 'sleep' : 'idle');
    updatePane();
    updateTally();
    setStatus(message || 'THE PAPER UNFOLDS SAFELY. TRY ONE CONTINUOUS PULL.', topology.away ? 'away' : '');
  }

  function releaseDrag() {
    if (!fold || !dragPointer) { return; }
    dragPointer = null;
    workspace.classList.remove('is-dragging');
    fold = R.releaseFold(fold);
    if (!fold.committed) {
      currentMagnet = fold.currentIndex;
      ratio = R.MAGNETS[currentMagnet];
      faceFold = null;
      workspace.classList.remove('is-face-folding');
      pet.setState('idle');
      updatePane();
      updateTally();
      setStatus('EARLY RELEASE: NOTHING TEARS. THE ROOM RETURNS.', '');
      return;
    }
    startCommit(R.artifactSpec(SEED, topology.current, fold.order));
  }

  /* ---------------------------------------------------------------- commit
   * The choreography belongs to this absolute clock. Pet animations are visual
   * samples only: no animation callback can land or seal an artifact.
   * ---------------------------------------------------------------------- */
  function startCommit(spec) {
    pendingArtifact = spec;
    var target = petDestination(currentMagnet);
    var fallTarget = R.wholePixelPoint(
      target.x,
      Math.min(sidePane.clientHeight - pet.displaySize() - 8, target.y + pet.displaySize() * 0.72)
    );
    var token = ++commitToken;
    commitClock = {
      token: token,
      startedAt: Date.now(),
      stage: null,
      from: R.wholePixelPoint(lastPetPosition.x, lastPetPosition.y),
      to: fallTarget
    };
    fold.routeState = 'falling';
    faceFold = null;
    workspace.classList.remove('is-face-folding');
    workspace.classList.add('is-folding');
    setStatus('THE THREE WIDTHS ARE LANDING ON THE SAME PAGE.', 'hot');
    scheduleCommitWatchdog(token);
    reconcileCommit('start');
    requestCommitFrame();
  }

  function scheduleCommitWatchdog(token) {
    if (commitWatchdog) { clearTimeout(commitWatchdog); }
    var due = commitClock.startedAt + R.COMMIT_TIMELINE.complete + R.COMMIT_TIMELINE.watchdogGrace;
    commitWatchdog = setTimeout(function () {
      commitWatchdog = 0;
      if (!commitClock || commitClock.token !== token) { return; }
      if (Date.now() >= commitClock.startedAt + R.COMMIT_TIMELINE.complete) {
        finalizeArtifact('watchdog');
      } else {
        scheduleCommitWatchdog(token);
      }
    }, Math.max(0, due - Date.now()));
  }

  function requestCommitFrame() {
    if (commitFrame || !commitClock) { return; }
    commitFrame = requestAnimationFrame(function () {
      commitFrame = 0;
      if (!commitClock) { return; }
      reconcileCommit('frame');
      if (commitClock) { requestCommitFrame(); }
    });
  }

  function reconcileCommit(reason) {
    if (!commitClock) { return false; }
    var sample = R.commitAt(commitClock.startedAt, Date.now());
    if (sample.complete) {
      finalizeArtifact(reason || 'clock');
      return true;
    }
    applyCommitSample(sample);
    return false;
  }

  function applyCommitSample(sample) {
    if (!commitClock) { return; }
    var expectedPet = sample.stage;
    var stageChanged = commitClock.stage !== sample.stage;
    commitClock.stage = sample.stage;

    if (sample.stage === 'falling') {
      fold.routeState = 'falling';
      setPetPosition({
        x: commitClock.from.x + (commitClock.to.x - commitClock.from.x) * sample.fallProgress,
        y: commitClock.from.y + (commitClock.to.y - commitClock.from.y) * sample.fallProgress
      });
    } else {
      setPetPosition(commitClock.to);
      fold.routeState = sample.stage;
    }

    // Reassert if focus/host code replaced the pet state mid-commit.
    if (stageChanged || pet.getState() !== expectedPet) {
      pet.setState(expectedPet, { restart: stageChanged });
    }
  }

  function finalizeArtifact(reason) {
    if (!pendingArtifact) {
      clearCommitClock();
      return false;
    }
    var finished = pendingArtifact;
    clearCommitClock();
    artifact = finished;
    pendingArtifact = null;
    if (fold) {
      fold.routeState = 'rest';
      fold.artifact = artifact;
    }
    workspace.classList.remove('is-folding');
    viewArtifact.disabled = false;
    renderArtifact(artifact);
    updateGhostPlan();
    pet.setState('idle');

    var enteredAway = flushDeferredAttention();
    if (!enteredAway) {
      setStatus('PRESSING ' + artifact.code + ' IS DRY. BLOOPY LEFT A MARK.', '');
    }

    if (document.hidden || enteredAway) {
      artifactNeedsReveal = true;
    } else {
      showArtifact();
    }
    return reason || true;
  }

  function clearCommitClock() {
    if (commitWatchdog) { clearTimeout(commitWatchdog); commitWatchdog = 0; }
    if (commitFrame) { cancelAnimationFrame(commitFrame); commitFrame = 0; }
    commitClock = null;
  }

  function flushDeferredAttention() {
    if (!deferredAttention.away) {
      deferredAttention = { away: false, phases: 0, origin: null };
      return false;
    }
    topology = R.beginAway(topology);
    for (var i = 0; i < deferredAttention.phases; i++) {
      topology = R.noteAwayPhase(topology);
    }
    deferredAttention = { away: false, phases: 0, origin: null };
    pet.setState('sleep');
    setStatus('THE FOLD LANDED FIRST. NOW THE ROOM MAY SHIFT ONCE.', 'away');
    updateSignalReadout();
    return true;
  }

  function showArtifact() {
    if (!artifact) { return; }
    artifactNeedsReveal = false;
    renderArtifact(artifact);
    if (typeof artifactDialog.showModal === 'function') {
      if (!artifactDialog.open) { artifactDialog.showModal(); }
    } else {
      artifactDialog.setAttribute('open', '');
    }
  }

  function updateGhostPlan() {
    var plan = document.getElementById('ghostPlan');
    if (!artifact) { return; }
    plan.style.opacity = '.68';
    plan.style.transform = 'translateX(-50%) rotate(' + (artifact.topology * 5 - 5) + 'deg)';
  }

  /* --------------------------------------------------------------- input */
  function startPointer(event) {
    if (event.button !== undefined && event.button !== 0) { return; }
    if (!beginDrag(event.pointerId)) { return; }
    divider.setPointerCapture(event.pointerId);
    dragTo(event.clientX);
    event.preventDefault();
  }

  divider.addEventListener('pointerdown', startPointer);
  divider.addEventListener('pointermove', function (event) {
    if (dragPointer === event.pointerId) { dragTo(event.clientX); }
  });
  divider.addEventListener('pointerup', function (event) {
    if (dragPointer === event.pointerId) { releaseDrag(); }
  });
  divider.addEventListener('pointercancel', function (event) {
    if (dragPointer === event.pointerId) {
      cancelDrag('THE GRIP WAS INTERRUPTED. THE PAPER UNFOLDS SAFELY.');
    }
  });

  divider.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      cancelDrag('THE KEYBOARD FOLD WAS CANCELLED SAFELY.');
      event.preventDefault();
      return;
    }
    if (event.key === 'Home' || event.key === 'End') {
      keyboardTraverse(event.key === 'Home' ? 0 : 2);
      event.preventDefault();
      return;
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      var next = currentMagnet + (event.key === 'ArrowLeft' ? -1 : 1);
      keyboardTraverse(R.clamp(next, 0, 2));
      event.preventDefault();
      return;
    }
    if (event.key === 'Enter') {
      if (dragPointer === 'keyboard') {
        releaseDrag();
      } else {
        beginDrag(null);
        setStatus('KEYBOARD GRIP SET. HOME OR END CROSSES EVERY CREASE.', 'hot');
      }
      event.preventDefault();
    }
  });

  window.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && dragPointer) { cancelDrag(); }
  });

  /* ---------------------------------------------------------- attention */
  function handleAway(origin) {
    if (commitClock || pendingArtifact) {
      deferredAttention.away = true;
      deferredAttention.origin = origin || 'signal';
      setStatus('AWAY NOTED. THE OWNED CLOCK WILL LAND THIS FOLD BEFORE SLEEP.', 'hot');
      updateSignalReadout();
      return;
    }
    if (topology.away) {
      topology = R.noteAwayPhase(topology);
      updateSignalReadout();
      return;
    }
    if (dragPointer) { cancelDrag('THE GRIP WAS INTERRUPTED. NOTHING WAS COMMITTED.'); }
    topology = R.beginAway(topology);
    pet.setState('sleep');
    setStatus('BLOOPY SLEEPS. ONE CONNECTION MAY SHIFT; EXTRA EVENTS COALESCE.', 'away');
    updateSignalReadout();
  }

  function handlePhase() {
    if ((commitClock || pendingArtifact) && deferredAttention.away) {
      deferredAttention.phases++;
      setStatus('PHASE COALESCED. THE CURRENT FOLD STILL LANDS FIRST.', 'hot');
      updateSignalReadout();
      return;
    }
    topology = R.noteAwayPhase(topology);
    updateSignalReadout();
    if (topology.away) {
      setStatus('A NEUTRAL PHASE PASSES. THE PENDING SHIFT DOES NOT MULTIPLY.', 'away');
    } else {
      setStatus('THE PHASE PASSES LIKE WEATHER. NO ROOM CHANGE WHILE OBSERVED.', '');
    }
  }

  function handleReturn() {
    // A hidden tab may have crossed the absolute deadline. Seal before any wake.
    reconcileCommit('wake-reconcile');
    if (commitClock || pendingArtifact) {
      deferredAttention = { away: false, phases: 0, origin: null };
      reconcileCommit('return');
      setStatus('RETURN NOTED. THE FOLD CONTINUES FROM ITS ABSOLUTE CLOCK.', 'hot');
      updateSignalReadout();
      return;
    }
    if (!topology.away) {
      if (artifactNeedsReveal) { showArtifact(); }
      setStatus('BLOOPY IS ALREADY HERE.', '');
      return;
    }
    var oldFace = faceForMagnet(currentMagnet, topology.current);
    var previous = captureRoomFrame();
    topology = R.returnFocus(topology);
    currentMagnet = R.nearestMagnet(ratio).index;
    ratio = R.MAGNETS[currentMagnet];
    var newFace = faceForMagnet(currentMagnet, topology.current);
    startFaceFold(oldFace, newFace, previous);
    updatePane();
    pet.play('waking', { back: 'idle' });
    setStatus(
      topology.shifted
        ? 'THE ROOM SHIFTED ONCE WHILE UNOBSERVED. HINGE 07 STILL CONNECTS.'
        : 'BLOOPY WAKES. THE ROOM KEPT ITS CURRENT CONNECTION.',
      ''
    );
    updateSignalReadout();
    if (artifactNeedsReveal) { showArtifact(); }
  }

  signalSource.subscribe(function (event) {
    if (event.type === 'host.focus') {
      if (event.focused) { handleReturn(); }
      else { handleAway('signal'); }
    } else if (event.type === 'task.started' || event.type === 'task.completed') {
      handlePhase();
    }
  });

  document.getElementById('leaveButton').addEventListener('click', function () {
    signalSource.setFocused(false);
  });
  document.getElementById('phaseButton').addEventListener('click', function () {
    if (signalSource.state.busy) { signalSource.completeTask(true); }
    else { signalSource.startTask(); }
  });
  document.getElementById('returnButton').addEventListener('click', function () {
    signalSource.setFocused(true);
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      visibilityHiddenAt = Date.now();
      if (visibilityTimer) { clearTimeout(visibilityTimer); }
      visibilityTimer = setTimeout(function () {
        visibilityTimer = 0;
        if (document.hidden && R.hideCounts(Date.now() - visibilityHiddenAt, HIDE_DEBOUNCE_MS)) {
          signalSource.setFocused(false);
        }
      }, HIDE_DEBOUNCE_MS);
      return;
    }

    if (visibilityTimer) { clearTimeout(visibilityTimer); visibilityTimer = 0; }
    reconcileCommit('visibility-return');
    if (!signalSource.state.focused || topology.away || deferredAttention.away) {
      signalSource.setFocused(true);
    } else if (commitClock) {
      reconcileCommit('visibility-return');
    }
  });

  function updateSignalReadout() {
    focusReadout.textContent = topology.away
      ? 'AWAY'
      : (deferredAttention.away ? 'AWAY · LANDING FIRST' : 'PRESENT');
    pendingReadout.textContent = topology.pending == null ? 'NONE' : topologyName(topology.pending);
    var coalesced = topology.coalesced + (deferredAttention.away ? deferredAttention.phases : 0);
    coalescedReadout.textContent = String(coalesced);
    topologyLabel.textContent = topologyName(topology.current);
  }

  /* --------------------------------------------------------------- room */
  function requestDraw() {
    if (resizeFrame) { return; }
    resizeFrame = requestAnimationFrame(function () {
      resizeFrame = 0;
      resizeCanvas();
      drawRoom(Date.now());
    });
  }

  function resizeCanvas() {
    var width = Math.max(1, Math.round(sidePane.clientWidth));
    var height = Math.max(1, Math.round(sidePane.clientHeight));
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (drawSize.width === width && drawSize.height === height && drawSize.dpr === dpr) { return; }
    drawSize = { width: width, height: height, dpr: dpr };
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }

  function line(points, color, width, close) {
    ctx.beginPath();
    points.forEach(function (point, index) {
      if (index === 0) { ctx.moveTo(point[0], point[1]); }
      else { ctx.lineTo(point[0], point[1]); }
    });
    if (close) { ctx.closePath(); }
    if (color) { ctx.strokeStyle = color; ctx.lineWidth = width || 2; ctx.stroke(); }
  }

  function fillPoly(points, color, stroke, width) {
    ctx.beginPath();
    points.forEach(function (point, index) {
      if (index === 0) { ctx.moveTo(point[0], point[1]); }
      else { ctx.lineTo(point[0], point[1]); }
    });
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width || 2;
      ctx.stroke();
    }
  }

  function drawGrid(width, height, step) {
    ctx.save();
    ctx.strokeStyle = 'rgba(23,23,17,.13)';
    ctx.lineWidth = 1;
    for (var x = 0; x < width; x += step) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
    }
    for (var y = 0; y < height; y += step) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
    }
    ctx.restore();
  }

  function drawRoom(now) {
    var w = drawSize.width;
    var h = drawSize.height;
    if (!w || !h) { return; }
    var face = faceForMagnet(currentMagnet);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = COLORS.paper;
    ctx.fillRect(0, 0, w, h);
    drawGrid(w, h, Math.max(18, Math.round(Math.min(w, h) / 17)));
    ctx.save();
    ctx.translate(0, 16);
    drawFace(face, w, h - 16);
    ctx.restore();

    var sharedFrom = face;
    var sharedTo = face;
    var foldProgress = 1;
    if (faceFold) {
      foldProgress = R.clamp((now - faceFold.startedAt) / faceFold.duration, 0, 1);
      sharedFrom = faceFold.from;
      sharedTo = faceFold.to;
      drawPaperFold(faceFold, foldProgress, w, h);
      if (foldProgress >= 1) {
        faceFold = null;
        workspace.classList.remove('is-face-folding');
      } else {
        requestDraw();
      }
    }
    drawSharedHinge(w, h, sharedFrom, sharedTo, foldProgress);
    drawRegistration(w, h, face);
  }

  function drawFace(face, w, h) {
    if (face === 0) { drawRedCourt(w, h); }
    if (face === 1) { drawBlueBridge(w, h); }
    if (face === 2) { drawYellowWell(w, h); }
  }

  function drawPaperFold(transition, progress, w, h) {
    if (!transition.previous) { return; }
    var crease = Math.round(w * (1 - progress));
    if (crease > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, crease, h);
      ctx.clip();
      ctx.globalAlpha = 1 - progress * 0.18;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        transition.previous,
        0, 0, transition.previous.width, transition.previous.height,
        0, 0, Math.max(1, crease), h
      );
      ctx.restore();
    }
    var flap = Math.min(w * 0.16, Math.max(0, w * progress * 0.22));
    if (flap > 1) {
      var grad = ctx.createLinearGradient(crease, 0, crease + flap, 0);
      grad.addColorStop(0, 'rgba(23,23,17,.38)');
      grad.addColorStop(.22, 'rgba(246,239,221,.84)');
      grad.addColorStop(1, 'rgba(246,239,221,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(crease, 0, flap, h);
    }
    ctx.strokeStyle = COLORS.red;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(crease, 0);
    ctx.lineTo(crease, h);
    ctx.stroke();
  }

  function sharedAnchor(face, w, h) {
    var anchors = [[.64, .39], [.54, .55], [.50, .58]];
    return { x: anchors[face][0] * w, y: anchors[face][1] * h };
  }

  function drawSharedHinge(w, h, fromFace, toFace, progress) {
    var from = sharedAnchor(fromFace, w, h);
    var to = sharedAnchor(toFace, w, h);
    var x = from.x + (to.x - from.x) * progress;
    var y = from.y + (to.y - from.y) * progress;
    var edgeY = h * .48;
    ctx.save();
    ctx.lineCap = 'square';
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.moveTo(w + 8, edgeY);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.strokeStyle = COLORS.yellow;
    ctx.lineWidth = 5;
    ctx.setLineDash([13, 8]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = COLORS.mint;
    ctx.beginPath();
    ctx.arc(x, y, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = COLORS.ink;
    ctx.stroke();
    ctx.fillStyle = COLORS.red;
    ctx.fillRect(Math.round(x), Math.round(y - 17), 13, 13);
    ctx.fillStyle = COLORS.ink;
    ctx.font = '900 8px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('07', x, y + 4);
    ctx.restore();
  }

  function drawRedCourt(w, h) {
    var floorY = h * 0.76;
    fillPoly([[w*.08,h*.34],[w*.70,h*.24],[w*.94,h*.56],[w*.44,floorY],[w*.08,h*.61]], 'rgba(239,62,36,.16)', COLORS.ink, 3);
    fillPoly([[w*.08,h*.34],[w*.32,h*.12],[w*.78,h*.14],[w*.70,h*.24]], COLORS.red, COLORS.ink, 3);
    fillPoly([[w*.70,h*.24],[w*.91,h*.33],[w*.94,h*.56]], COLORS.blue, COLORS.ink, 3);
    for (var i = 0; i < 7; i++) {
      var x = w * (.20 + i * .055);
      var y = floorY - i * h * .045;
      fillPoly([[x,y],[x+w*.11,y-h*.02],[x+w*.14,y+h*.025],[x+w*.03,y+h*.045]], i % 2 ? COLORS.paper : COLORS.yellow, COLORS.ink, 2);
    }
    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(w*.62, h*.33, Math.max(16,w*.09), h*.25);
    ctx.fillStyle = COLORS.mint;
    ctx.fillRect(w*.64, h*.36, Math.max(10,w*.05), h*.18);
    line([[w*.17,h*.62],[w*.43,h*.43],[w*.70,h*.46]], COLORS.red, 8);
  }

  function drawBlueBridge(w, h) {
    fillPoly([[w*.06,h*.65],[w*.36,h*.30],[w*.92,h*.36],[w*.65,h*.70]], 'rgba(21,89,214,.13)', COLORS.ink, 3);
    fillPoly([[w*.10,h*.52],[w*.44,h*.39],[w*.86,h*.47],[w*.53,h*.58]], COLORS.blue, COLORS.ink, 3);
    fillPoly([[w*.44,h*.39],[w*.52,h*.27],[w*.91,h*.35],[w*.86,h*.47]], COLORS.red, COLORS.ink, 3);
    for (var i = 0; i < 6; i++) {
      var bx = w * (.18 + i * .105);
      line([[bx,h*.48],[bx+w*.08,h*.46]], COLORS.paper, 5);
    }
    fillPoly([[w*.12,h*.23],[w*.31,h*.14],[w*.37,h*.30],[w*.19,h*.38]], COLORS.yellow, COLORS.ink, 3);
    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(w*.19, h*.22, w*.09, h*.13);
    line([[w*.16,h*.74],[w*.34,h*.60],[w*.70,h*.62],[w*.84,h*.53]], COLORS.blue, 8);
  }

  function drawYellowWell(w, h) {
    fillPoly([[w*.16,h*.22],[w*.72,h*.12],[w*.91,h*.44],[w*.56,h*.83],[w*.12,h*.66]], 'rgba(245,201,40,.20)', COLORS.ink, 3);
    fillPoly([[w*.29,h*.27],[w*.65,h*.22],[w*.78,h*.43],[w*.53,h*.69],[w*.25,h*.58]], COLORS.yellow, COLORS.ink, 3);
    fillPoly([[w*.40,h*.34],[w*.59,h*.31],[w*.66,h*.44],[w*.52,h*.57],[w*.37,h*.51]], COLORS.ink, COLORS.ink, 2);
    fillPoly([[w*.44,h*.38],[w*.57,h*.36],[w*.61,h*.44],[w*.51,h*.52],[w*.41,h*.48]], COLORS.blue, COLORS.paper, 2);
    for (var i = 0; i < 8; i++) {
      var y = h * (.24 + i * .055);
      line([[w*.14,y],[w*(.24+i*.022),y+h*.028]], i % 2 ? COLORS.red : COLORS.ink, 4);
    }
    line([[w*.19,h*.73],[w*.38,h*.62],[w*.56,h*.73],[w*.75,h*.54]], COLORS.yellow, 9);
  }

  function drawRegistration(w, h, face) {
    ctx.save();
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 1;
    [[14,14],[w-14,14],[14,h-14],[w-14,h-14]].forEach(function (point) {
      ctx.beginPath();
      ctx.moveTo(point[0]-7, point[1]);
      ctx.lineTo(point[0]+7, point[1]);
      ctx.moveTo(point[0], point[1]-7);
      ctx.lineTo(point[0], point[1]+7);
      ctx.stroke();
    });
    ctx.fillStyle = COLORS.ink;
    ctx.font = 'bold 9px "Courier New", monospace';
    ctx.fillText('FACE ' + R.FACE_ROMANS[face] + ' / HINGE 07 / ' + topologyName(topology.current), 14, h - 24);
    ctx.restore();
  }

  /* ------------------------------------------------------------- artifact */
  function renderArtifact(spec) {
    if (!spec) { return; }
    var ac = artifactCanvas.getContext('2d');
    var w = artifactCanvas.width;
    var h = artifactCanvas.height;
    ac.imageSmoothingEnabled = false;
    ac.clearRect(0, 0, w, h);
    ac.fillStyle = COLORS.paper;
    ac.fillRect(0, 0, w, h);
    ac.strokeStyle = 'rgba(23,23,17,.12)';
    ac.lineWidth = 1;
    for (var gx = 0; gx < w; gx += 40) {
      ac.beginPath(); ac.moveTo(gx, 0); ac.lineTo(gx, h); ac.stroke();
    }
    for (var gy = 0; gy < h; gy += 40) {
      ac.beginPath(); ac.moveTo(0, gy); ac.lineTo(w, gy); ac.stroke();
    }

    var colors = [COLORS.red, COLORS.blue, COLORS.yellow];
    spec.layers.forEach(function (layer, layerIndex) {
      var ox = 120 + layerIndex * 310;
      var oy = 100 + layerIndex * 52;
      var lw = 410;
      var lh = 430;
      var poly = [[.08,.18],[.72,.05],[.95,.56],[.48,.94],[.02,.68]].map(function (point) {
        return [ox + point[0] * lw, oy + point[1] * lh];
      });
      ac.beginPath();
      poly.forEach(function (point, index) {
        if (!index) { ac.moveTo(point[0], point[1]); } else { ac.lineTo(point[0], point[1]); }
      });
      ac.closePath();
      ac.fillStyle = hexAlpha(colors[layerIndex], .16);
      ac.fill();
      ac.strokeStyle = colors[layerIndex];
      ac.lineWidth = 8;
      ac.stroke();
      ac.beginPath();
      layer.path.forEach(function (point, index) {
        var x = ox + point[0] * lw;
        var y = oy + point[1] * lh;
        if (!index) { ac.moveTo(x, y); } else { ac.lineTo(x, y); }
      });
      ac.strokeStyle = COLORS.ink;
      ac.lineWidth = 5;
      ac.lineJoin = 'bevel';
      ac.stroke();
      ac.fillStyle = COLORS.ink;
      ac.font = '900 18px "Courier New", monospace';
      ac.fillText(R.FACE_ROMANS[layer.widthIndex] + ' / ' + layer.name, ox + 12, oy + lh + 32);
      ac.font = '12px "Courier New", monospace';
      ac.fillText(Math.round(layer.ratio * 100) + '% PANE', ox + 12, oy + lh + 51);
    });

    drawArtifactPetMark(ac, spec, w, h);
    ac.fillStyle = COLORS.ink;
    ac.fillRect(0, 0, w, 50);
    ac.fillStyle = COLORS.paper;
    ac.font = '900 17px "Courier New", monospace';
    ac.fillText('FOLD ORCHARD / PRESSING ' + spec.code, 28, 31);
    ac.fillStyle = COLORS.red;
    ac.fillRect(w - 180, 0, 180, 50);
    ac.fillStyle = COLORS.paper;
    ac.fillText(topologyName(spec.topology), w - 164, 31);

    artifactCode.textContent = 'PRESSING ' + spec.code + ' / ' + topologyName(spec.topology);
    artifactTitle.textContent = spec.title;
    artifactPetMark.textContent = spec.petMark.name;
    artifactRoute.textContent = 'CREASE ORDER ' + spec.order.map(function (index) {
      return R.FACE_ROMANS[index];
    }).join(' → ');
  }

  function drawArtifactPetMark(ac, spec, w, h) {
    var x = w - 292;
    var y = h - 88;
    var shift = spec.petMark.notch * 8;
    ac.fillStyle = COLORS.red;
    ac.fillRect(x - 18, y - 25, 280, 58);
    ac.fillStyle = COLORS.mint;
    ac.fillRect(x + shift, y, 18, 18);
    ac.fillRect(x + 22 + shift, y - 14, 18, 18);
    ac.fillStyle = COLORS.yellow;
    ac.fillRect(x + 22 + shift, y + 8, 18, 14);
    ac.fillStyle = COLORS.paper;
    ac.font = '900 13px "Courier New", monospace';
    ac.fillText(spec.petMark.name, x + 54, y + 7);
  }

  function hexAlpha(hex, alpha) {
    var value = hex.replace('#', '');
    var r = parseInt(value.slice(0, 2), 16);
    var g = parseInt(value.slice(2, 4), 16);
    var b = parseInt(value.slice(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  viewArtifact.addEventListener('click', showArtifact);
  document.getElementById('downloadArtifact').addEventListener('click', function () {
    if (!artifact) { return; }
    var link = document.createElement('a');
    link.download = 'fold-orchard-' + artifact.code.toLowerCase() + '.png';
    link.href = artifactCanvas.toDataURL('image/png');
    link.click();
  });

  /* ------------------------------------------------------------- reset/debug */
  function resetGame() {
    clearCommitClock();
    commitToken++;
    pendingArtifact = null;
    artifact = null;
    artifactNeedsReveal = false;
    dragPointer = null;
    fold = null;
    topology = R.createTopology(SEED, 0);
    deferredAttention = { away: false, phases: 0, origin: null };
    faceFold = null;
    ratio = R.MAGNETS[2];
    currentMagnet = 2;
    signalSource.patch({ busy: false, awaitingApproval: false, drafting: false, focused: true });
    workspace.classList.remove('is-dragging', 'is-folding', 'is-face-folding');
    viewArtifact.disabled = true;
    if (artifactDialog.open && artifactDialog.close) { artifactDialog.close(); }
    var ghost = document.getElementById('ghostPlan');
    ghost.removeAttribute('style');
    pet.setState('idle');
    updatePane();
    updateTally();
    updateSignalReadout();
    setStatus('GRIP THE DIVIDER. FOLLOW HINGE 07 THROUGH THE ROOM.', '');
    return debugState();
  }

  function clone(value) {
    return value == null ? value : JSON.parse(JSON.stringify(value));
  }

  function debugState() {
    var commit = commitClock ? R.commitAt(commitClock.startedAt, Date.now()) : null;
    return {
      ratio: ratio,
      currentMagnet: currentMagnet,
      face: faceForMagnet(currentMagnet),
      fold: clone(fold),
      topology: clone(topology),
      artifact: artifact ? clone(artifact) : null,
      pendingArtifact: pendingArtifact ? clone(pendingArtifact) : null,
      commit: commit,
      deferredAttention: clone(deferredAttention),
      pet: {
        state: pet.getState(),
        scale: pet.scale,
        reduced: pet.isReducedMotion(),
        x: lastPetPosition.x,
        y: lastPetPosition.y
      },
      motion: reducedMotion ? 'reduced' : 'full'
    };
  }

  function debugSnapshot() {
    var state = debugState();
    var machineRect = document.querySelector('.machine').getBoundingClientRect();
    var gripRect = divider.getBoundingClientRect();
    var viewportWidth = Math.max(document.documentElement.clientWidth, window.innerWidth || 0);
    var viewportHeight = Math.max(document.documentElement.clientHeight, window.innerHeight || 0);
    if (!viewportWidth && window.screen) { viewportWidth = window.screen.width; }
    if (!viewportHeight && window.screen) { viewportHeight = window.screen.height; }
    state.ui = {
      status: statusText.textContent,
      dividerValue: divider.getAttribute('aria-valuenow'),
      tallies: [].map.call(document.querySelectorAll('[data-tally].is-visited'), function (node) {
        return Number(node.dataset.tally);
      }),
      artifactOpen: !!artifactDialog.open,
      viewport: { width: viewportWidth, height: viewportHeight },
      machineTop: Math.round(machineRect.top),
      gripVisible: gripRect.top < viewportHeight && gripRect.bottom > 0,
      horizontalOverflow: document.documentElement.scrollWidth > viewportWidth
    };
    return state;
  }

  function debugSimulateAway(options) {
    options = options || {};
    var phases = options.phases == null ? 3 : Math.max(0, options.phases | 0);
    signalSource.setFocused(false);
    for (var i = 0; i < phases; i++) {
      if (signalSource.state.busy) { signalSource.completeTask(true); }
      else { signalSource.startTask(); }
    }
    if (options.replacePetState) {
      pet.setState(options.replacePetState, { restart: true });
      reconcileCommit('debug-state-replacement');
    }
    if (options.return !== false) { signalSource.setFocused(true); }
    return debugSnapshot();
  }

  function testAdvanceCommit(elapsedMs) {
    if (commitClock) {
      commitClock.startedAt = Date.now() - Math.max(0, Number(elapsedMs) || 0);
      reconcileCommit('browser-selftest');
    }
    return debugState();
  }

  if (DEBUG) {
    window.__game = {
      state: debugState,
      snapshot: debugSnapshot,
      simulateAway: debugSimulateAway,
      reset: resetGame
    };
  }

  var resizeObserver = new ResizeObserver(function () {
    var scale = choosePetScale();
    if (pet.scale !== scale) { pet.setScale(scale); }
    updatePane();
  });
  resizeObserver.observe(workspace);
  resizeObserver.observe(sidePane);

  updateSignalReadout();
  updatePane();
  updateTally();
  positionPet();
  setStatus('GRIP THE DIVIDER. FOLLOW HINGE 07 THROUGH THE ROOM.', '');

  if (SELFTEST && window.FoldOrchardSelfTest && window.FoldOrchardSelfTest.runBrowser) {
    setTimeout(function () {
      window.FoldOrchardSelfTest.runBrowser({
        pet: pet,
        anchor: petAnchor,
        divider: divider,
        machine: document.querySelector('.machine'),
        motionQuery: motionQuery,
        state: debugState,
        reset: resetGame,
        simulateAway: debugSimulateAway,
        advanceCommit: testAdvanceCommit
      });
    }, 80);
  }
})();
