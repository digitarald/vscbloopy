/* GLOWLOOM POND — utils.js
 * Small dependency-free helpers: math, RNG, smooth noise, colour, geometry,
 * and the poetic name generator used for the final collectible.
 * Everything lives on window.GL so plain <script> tags (file:// friendly) can share state.
 */
(function () {
  'use strict';
  const GL = (window.GL = window.GL || {});

  const TAU = Math.PI * 2;

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const invLerp = (a, b, v) => (b === a ? 0 : (v - a) / (b - a));
  const mix = (a, b, t) => a + (b - a) * t;
  const smoothstep = (t) => {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  };
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2;

  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  const dist2 = (ax, ay, bx, by) => {
    const dx = ax - bx, dy = ay - by;
    return dx * dx + dy * dy;
  };
  const angleTo = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);
  const angleLerp = (a, b, t) => {
    let d = ((b - a + Math.PI) % TAU) - Math.PI;
    if (d < -Math.PI) d += TAU;
    return a + d * t;
  };

  // Seeded RNG — mulberry32, deterministic per garden.
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Convenience wrapper with helpers.
  function makeRng(seed) {
    const r = mulberry32(seed);
    r.range = (lo, hi) => lo + (hi - lo) * r();
    r.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * r());
    r.pick = (arr) => arr[Math.floor(r() * arr.length)];
    r.chance = (p) => r() < p;
    r.sign = () => (r() < 0.5 ? -1 : 1);
    return r;
  }

  // Smooth value noise for organic wander (deterministic-ish, cheap).
  function hash1(n) {
    n = (n << 13) ^ n;
    return 1.0 - ((n * (n * n * 15731 + 789221) + 1376312589) & 0x7fffffff) / 1073741824.0;
  }
  function noise1(x) {
    const i = Math.floor(x);
    const f = x - i;
    const u = f * f * (3 - 2 * f);
    return lerp(hash1(i | 0), hash1((i + 1) | 0), u);
  }
  // Multi-octave sinusoidal wander: smooth, unbounded time, no lookup table.
  function fbmSin(t, a, b, c) {
    return (
      Math.sin(t * a) * 0.6 +
      Math.sin(t * b + 1.3) * 0.3 +
      Math.sin(t * c + 2.7) * 0.1
    );
  }

  // Colour helpers (HSL space, string builders).
  const hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;
  const hsla = (h, s, l, a) => `hsla(${h},${s}%,${l}%,${a})`;
  const hueWrap = (h) => ((h % 360) + 360) % 360;

  function hslToRgb(h, s, l) {
    h = hueWrap(h) / 360;
    s /= 100;
    l /= 100;
    let r, g, b;
    if (s === 0) {
      r = g = b = l;
    } else {
      const hue2rgb = (p, q, t) => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1 / 6) return p + (q - p) * 6 * t;
        if (t < 1 / 2) return q;
        if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
        return p;
      };
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      r = hue2rgb(p, q, h + 1 / 3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1 / 3);
    }
    return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
  }

  // --- Geometry ---------------------------------------------------------

  // Segment/segment intersection. Returns {x,y,t,u} or null. p# = {x,y}.
  function segIntersect(p1, p2, p3, p4) {
    const d1x = p2.x - p1.x, d1y = p2.y - p1.y;
    const d2x = p4.x - p3.x, d2y = p4.y - p3.y;
    const denom = d1x * d2y - d1y * d2x;
    if (Math.abs(denom) < 1e-9) return null; // parallel
    const t = ((p3.x - p1.x) * d2y - (p3.y - p1.y) * d2x) / denom;
    const u = ((p3.x - p1.x) * d1y - (p3.y - p1.y) * d1x) / denom;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
      return { x: p1.x + t * d1x, y: p1.y + t * d1y, t, u };
    }
    return null;
  }

  // Signed polygon area (shoelace). pts = [{x,y}...].
  function polyAreaSigned(pts) {
    let a = 0;
    for (let i = 0, n = pts.length; i < n; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % n];
      a += p.x * q.y - q.x * p.y;
    }
    return a / 2;
  }
  const polyArea = (pts) => Math.abs(polyAreaSigned(pts));

  function centroid(pts) {
    // Area-weighted polygon centroid, falls back to average for degenerate polys.
    let a = 0, cx = 0, cy = 0;
    for (let i = 0, n = pts.length; i < n; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % n];
      const cross = p.x * q.y - q.x * p.y;
      a += cross;
      cx += (p.x + q.x) * cross;
      cy += (p.y + q.y) * cross;
    }
    if (Math.abs(a) < 1e-6) {
      let sx = 0, sy = 0;
      for (const p of pts) { sx += p.x; sy += p.y; }
      return { x: sx / pts.length, y: sy / pts.length };
    }
    a *= 0.5;
    return { x: cx / (6 * a), y: cy / (6 * a) };
  }

  function bounds(pts) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
  }

  // Ray-casting point-in-polygon.
  function pointInPoly(x, y, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i].x, yi = pts[i].y;
      const xj = pts[j].x, yj = pts[j].y;
      const intersect =
        yi > y !== yj > y &&
        x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  // Simple 32-bit string hash → seed.
  function hashString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  // Poetic collectible name generator, seeded → reproducible per garden.
  const NAME_A = [
    'Quiet', 'Verdant', 'Amber', 'Hushed', 'Drifting', 'Lantern', 'Velvet',
    'Moonlit', 'Tidal', 'Ember', 'Glassy', 'Whispering', 'Cobalt', 'Dawnlit',
    'Silken', 'Nocturne', 'Auroral', 'Pearl', 'Dreaming', 'Slowlight'
  ];
  const NAME_B = [
    'Hush', 'Tide', 'Bloom', 'Loom', 'Garden', 'Reflection', 'Current',
    'Lullaby', 'Meadow', 'Reverie', 'Weave', 'Hollow', 'Cove', 'Glow',
    'Constellation', 'Ripple', 'Sanctuary', 'Refrain', 'Grove', 'Pool'
  ];
  const NAME_C = [
    'of Small Wonders', 'that Remembers', 'under Green Stars', 'held in Warm Water',
    'for the Sleepless', 'of Gentle Things', 'we Wove Together', 'at the Edge of Dusk',
    'where the Koi Dream', 'of Borrowed Light', 'that Hums Softly', 'of Kept Promises',
    'beneath Still Water', 'of Threaded Light', 'the Fireflies Keep'
  ];
  function gardenName(seed) {
    const r = makeRng(seed >>> 0);
    return `The ${r.pick(NAME_A)} ${r.pick(NAME_B)} ${r.pick(NAME_C)}`;
  }

  GL.util = {
    TAU,
    clamp, lerp, invLerp, mix, smoothstep, easeOutCubic, easeInOutSine,
    dist, dist2, angleTo, angleLerp,
    mulberry32, makeRng,
    noise1, fbmSin, hash1,
    hsl, hsla, hueWrap, hslToRgb,
    segIntersect, polyArea, polyAreaSigned, centroid, bounds, pointInPoly,
    hashString, gardenName,
  };
})();
