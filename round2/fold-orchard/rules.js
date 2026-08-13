(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  root.FoldOrchardRules = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MAGNETS = Object.freeze([0.32, 0.52, 0.74]);
  var MAGNET_RADIUS = 0.038;
  var FACE_NAMES = Object.freeze(['RED COURT', 'BLUE BRIDGE', 'YELLOW WELL']);
  var FACE_ROMANS = Object.freeze(['I', 'II', 'III']);
  var COMMIT_TIMELINE = Object.freeze({
    fallEnd: 720,
    splatEnd: 1320,
    complete: 4320,
    watchdogGrace: 480
  });

  var ROUTE_TRANSITIONS = Object.freeze({
    rest: Object.freeze({ grab: 'dragging' }),
    dragging: Object.freeze({ magnet: 'inspecting', releaseReady: 'falling', cancel: 'rest' }),
    inspecting: Object.freeze({ move: 'dragging', magnet: 'inspecting', releaseReady: 'falling', cancel: 'rest' }),
    falling: Object.freeze({ land: 'splat' }),
    splat: Object.freeze({ recover: 'cool' }),
    cool: Object.freeze({ settle: 'rest' })
  });

  var BASE_PATHS = Object.freeze([
    Object.freeze([[0.10, 0.72], [0.34, 0.72], [0.34, 0.37], [0.67, 0.37], [0.80, 0.21]]),
    Object.freeze([[0.12, 0.28], [0.40, 0.28], [0.53, 0.52], [0.82, 0.52], [0.72, 0.78]]),
    Object.freeze([[0.18, 0.18], [0.18, 0.62], [0.45, 0.80], [0.70, 0.62], [0.70, 0.30]])
  ]);

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function nearestMagnet(ratio) {
    var best = 0;
    var distance = Infinity;
    MAGNETS.forEach(function (value, index) {
      var d = Math.abs(value - ratio);
      if (d < distance) {
        best = index;
        distance = d;
      }

    });
    return { index: best, ratio: MAGNETS[best], distance: distance };
  }

  /** Every magnetic stop crossed on the way to a keyboard destination. */
  function magnetPath(from, to) {
    var start = clamp(Math.round(from), 0, MAGNETS.length - 1);
    var end = clamp(Math.round(to), 0, MAGNETS.length - 1);
    var path = [];
    var step = end > start ? 1 : -1;
    while (start !== end) {
      start += step;
      path.push(start);
    }
    return path;
  }

  function magneticWidth(rawRatio, radius) {
    var raw = clamp(Number(rawRatio) || 0, MAGNETS[0] - 0.08, MAGNETS[MAGNETS.length - 1] + 0.06);
    var nearest = nearestMagnet(raw);
    var threshold = radius == null ? MAGNET_RADIUS : Math.max(0, radius);
    return {
      raw: raw,
      ratio: nearest.distance <= threshold ? nearest.ratio : raw,
      index: nearest.index,
      locked: nearest.distance <= threshold,
      distance: nearest.distance
    };
  }

  function routeTransition(state, event) {
    var options = ROUTE_TRANSITIONS[state];
    return options && options[event] ? options[event] : state;
  }

  function startFold(startIndex, artifact) {
    var index = clamp(Math.round(startIndex), 0, MAGNETS.length - 1);
    return {
      routeState: routeTransition('rest', 'grab'),
      startIndex: index,
      currentIndex: index,
      order: [index],
      visited: [index],
      ready: false,
      committed: false,
      artifact: artifact || null
    };
  }

  function visitMagnet(session, index) {
    var next = copySession(session);
    var safeIndex = clamp(Math.round(index), 0, MAGNETS.length - 1);
    next.currentIndex = safeIndex;
    if (next.order[next.order.length - 1] !== safeIndex) {
      next.order.push(safeIndex);
    }
    if (next.visited.indexOf(safeIndex) === -1) {
      next.visited.push(safeIndex);
    }
    next.routeState = routeTransition(next.routeState, 'magnet');
    next.ready = next.visited.length === MAGNETS.length;
    return next;
  }

  function resumeFold(session) {
    var next = copySession(session);
    next.routeState = routeTransition(next.routeState, 'move');
    return next;
  }

  function releaseFold(session) {
    var next = copySession(session);
    if (!next.ready) {
      return interruptFold(next);
    }
    next.routeState = routeTransition(next.routeState, 'releaseReady');
    next.committed = true;
    return next;
  }

  function interruptFold(session) {
    return {
      routeState: 'rest',
      startIndex: session.startIndex,
      currentIndex: session.startIndex,
      order: [],
      visited: [],
      ready: false,
      committed: false,
      artifact: session.artifact || null
    };
  }

  function copySession(session) {
    return {
      routeState: session.routeState,
      startIndex: session.startIndex,
      currentIndex: session.currentIndex,
      order: (session.order || []).slice(),
      visited: (session.visited || []).slice(),
      ready: !!session.ready,
      committed: !!session.committed,
      artifact: session.artifact || null
    };
  }

  function hashString(input) {
    var text = String(input);
    var hash = 2166136261;
    for (var i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function createTopology(seed, current) {
    return {
      seed: seed == null ? 0xF01D2026 : seed >>> 0,
      current: clamp(Math.round(current || 0), 0, 2),
      pending: null,
      away: false,
      epoch: 0,
      coalesced: 0,
      shifted: false
    };
  }

  function chooseTopology(model) {
    var offset = 1 + (hashString(model.seed + ':' + model.epoch) % 2);
    return (model.current + offset) % 3;
  }

  function queueTopology(model) {
    var next = copyTopology(model);
    if (!next.away) { return next; }
    if (next.pending == null) {
      next.pending = chooseTopology(next);
    } else {
      next.coalesced++;
    }
    return next;
  }

  function beginAway(model) {
    var next = copyTopology(model);
    if (next.away) {
      next.coalesced++;
      return next;
    }
    next.away = true;
    next.epoch++;
    next.coalesced = 0;
    next.shifted = false;
    return queueTopology(next);
  }

  function noteAwayPhase(model) {
    return queueTopology(model);
  }

  function returnFocus(model) {
    var next = copyTopology(model);
    next.away = false;
    next.shifted = next.pending != null && next.pending !== next.current;
    if (next.pending != null) { next.current = next.pending; }
    next.pending = null;
    return next;
  }

  function copyTopology(model) {
    return {
      seed: model.seed >>> 0,
      current: model.current,
      pending: model.pending == null ? null : model.pending,
      away: !!model.away,
      epoch: model.epoch || 0,
      coalesced: model.coalesced || 0,
      shifted: !!model.shifted
    };
  }

  function artifactSpec(seed, topology, order) {
    var safeTopology = clamp(Math.round(topology || 0), 0, 2);
    var safeOrder = (order || []).map(function (value) {
      return clamp(Math.round(value), 0, 2);
    });
    var orderKey = safeOrder.join('-');
    var signature = [seed >>> 0, safeTopology, orderKey].join(':');
    var hash = hashString(signature);
    var orderHash = hashString(orderKey);
    var adjectives = ['HINGED', 'SIDEWAYS', 'THREE-SIDED', 'UNFINISHED', 'RECIPROCAL', 'BORROWED'];
    var nouns = ['COURT', 'LANDING', 'PASSAGE', 'ORCHARD', 'WELL', 'ANNEX'];
    var petAdjectives = ['UPHILL', 'BUTTON-SIDE', 'LEFT-PAW', 'SLEEPY', 'THREE-STEP', 'SUNWARD'];
    var petNouns = ['TUCK', 'FOLD', 'CORNER', 'NAP', 'CREASE', 'TURN'];
    var layers = MAGNETS.map(function (ratio, widthIndex) {
      var face = (widthIndex + safeTopology) % 3;
      var path = BASE_PATHS[face].map(function (point, pointIndex) {
        var nudge = ((hash >>> ((pointIndex + widthIndex) % 16)) & 3) * 0.004;
        return [
          Number(clamp(point[0] + nudge, 0.06, 0.92).toFixed(3)),
          Number(clamp(point[1] - nudge, 0.08, 0.90).toFixed(3))
        ];
      });
      return {
        widthIndex: widthIndex,
        ratio: ratio,
        face: face,
        name: FACE_NAMES[face],
        path: path
      };
    });
    return {
      version: 1,
      seed: seed >>> 0,
      topology: safeTopology,
      order: safeOrder,
      code: ('00000000' + hash.toString(16).toUpperCase()).slice(-8),
      title: adjectives[hash % adjectives.length] + ' ' + nouns[(hash >>> 5) % nouns.length],
      petMark: {
        name: 'BLOOPY’S ' + petAdjectives[orderHash % petAdjectives.length] + ' ' +
          petNouns[(orderHash >>> 4) % petNouns.length],
        notch: orderHash % 4
      },
      layers: layers
    };
  }

  /**
   * Absolute commit choreography. It is deliberately independent of sprite
   * callbacks: a stalled/hidden renderer can reconcile from `now - startedAt`.
   */
  function commitAt(startedAt, now) {
    var elapsed = Math.max(0, Number(now) - Number(startedAt));
    var stage = 'falling';
    if (elapsed >= COMMIT_TIMELINE.complete) { stage = 'complete'; }
    else if (elapsed >= COMMIT_TIMELINE.splatEnd) { stage = 'cool'; }
    else if (elapsed >= COMMIT_TIMELINE.fallEnd) { stage = 'splat'; }
    return {
      elapsed: elapsed,
      stage: stage,
      complete: elapsed >= COMMIT_TIMELINE.complete,
      progress: clamp(elapsed / COMMIT_TIMELINE.complete, 0, 1),
      fallProgress: clamp(elapsed / COMMIT_TIMELINE.fallEnd, 0, 1)
    };
  }

  function hideCounts(durationMs, debounceMs) {
    return Math.max(0, Number(durationMs) || 0) >= Math.max(0, Number(debounceMs) || 0);
  }

  function wholePixelPoint(x, y) {
    return { x: Math.round(Number(x) || 0), y: Math.round(Number(y) || 0) };
  }

  function isIntegerScale(scale) {
    return Number.isFinite(scale) && scale > 0 && Math.floor(scale) === scale;
  }

  return {
    MAGNETS: MAGNETS,
    MAGNET_RADIUS: MAGNET_RADIUS,
    FACE_NAMES: FACE_NAMES,
    FACE_ROMANS: FACE_ROMANS,
    COMMIT_TIMELINE: COMMIT_TIMELINE,
    ROUTE_TRANSITIONS: ROUTE_TRANSITIONS,
    clamp: clamp,
    nearestMagnet: nearestMagnet,
    magnetPath: magnetPath,
    magneticWidth: magneticWidth,
    routeTransition: routeTransition,
    startFold: startFold,
    visitMagnet: visitMagnet,
    resumeFold: resumeFold,
    releaseFold: releaseFold,
    interruptFold: interruptFold,
    hashString: hashString,
    createTopology: createTopology,
    beginAway: beginAway,
    noteAwayPhase: noteAwayPhase,
    returnFocus: returnFocus,
    artifactSpec: artifactSpec,
    commitAt: commitAt,
    hideCounts: hideCounts,
    wholePixelPoint: wholePixelPoint,
    isIntegerScale: isIntegerScale
  };
});
