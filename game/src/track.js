// Dawn Canyon GP — track.js
// One job: the canyon loop. Samples the control points into a smooth closed
// spline, then answers the questions the race needs: where am I on the loop,
// how far along, am I on tarmac, and where is the racing line ahead.

import { TRACK_POINTS, TRACK_SAMPLES, TRACK_WIDTH, PIT_BOX, SHORTCUT } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const samples = [];
  const perSeg = Math.max(4, Math.floor(TRACK_SAMPLES / n));
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < perSeg; s++) {
      samples.push(catmullRom(p0, p1, p2, p3, s / perSeg));
    }
  }
  // Cumulative distance along the loop, plus a heading per sample.
  let total = 0;
  const cum = [0];
  for (let i = 1; i <= samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i % samples.length];
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
    cum.push(total);
  }
  const headings = samples.map((_, i) => {
    const a = samples[(i - 1 + samples.length) % samples.length];
    const b = samples[(i + 1) % samples.length];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  });
  return { samples, cum, total, headings, width: TRACK_WIDTH };
}

// Nearest sample to (x, y), searching a window around a hint index so the
// lookup stays cheap while the car moves. Falls back to a full scan.
export function nearestIndex(track, x, y, hint) {
  const { samples } = track;
  const count = samples.length;
  let best = hint | 0;
  let bestD = Infinity;
  const scan = (from, to) => {
    for (let k = from; k < to; k++) {
      const i = ((k % count) + count) % count;
      const dx = samples[i][0] - x;
      const dy = samples[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
  };
  if (Number.isFinite(hint)) scan(hint - 60, hint + 60);
  if (bestD > 400 * 400) { bestD = Infinity; scan(0, count); }
  return best;
}

// Full position report for a car: distance along the loop, signed lateral
// offset from the centreline, and which surface it sits on.
export function trackInfo(track, x, y, hint) {
  const idx = nearestIndex(track, x, y, hint);
  const p = track.samples[idx];
  const heading = track.headings[idx];
  const dx = x - p[0];
  const dy = y - p[1];
  const lateral = -dx * Math.sin(heading) + dy * Math.cos(heading);
  const half = track.width / 2;
  const inPit = x >= PIT_BOX.x && x <= PIT_BOX.x + PIT_BOX.w &&
    y >= PIT_BOX.y && y <= PIT_BOX.y + PIT_BOX.h;
  const inShortcut = x >= SHORTCUT.x && x <= SHORTCUT.x + SHORTCUT.w &&
    y >= SHORTCUT.y && y <= SHORTCUT.y + SHORTCUT.h;
  const surface = inShortcut ? 'shortcut' : Math.abs(lateral) <= half ? 'tarmac' : 'sand';
  return { idx, dist: track.cum[idx], lateral, surface, inPit, inShortcut, heading };
}

// Point on the loop at a given distance, with heading. Distance wraps.
export function pointAt(track, dist) {
  const d = ((dist % track.total) + track.total) % track.total;
  const { samples, cum, headings } = track;
  let lo = 0;
  let hi = samples.length;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= d) lo = mid; else hi = mid;
  }
  const segLen = cum[lo + 1] - cum[lo] || 1;
  const t = (d - cum[lo]) / segLen;
  const a = samples[lo];
  const b = samples[(lo + 1) % samples.length];
  return {
    x: a[0] + (b[0] - a[0]) * t,
    y: a[1] + (b[1] - a[1]) * t,
    heading: headings[lo],
  };
}

// Curvature ahead of a distance, as a 0..1 sharpness. The AI brakes on it.
export function curvatureAhead(track, dist, look) {
  const h1 = pointAt(track, dist + look).heading;
  const h2 = pointAt(track, dist + look + 90).heading;
  let dh = h2 - h1;
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;
  return Math.min(1, Math.abs(dh) / 1.1);
}

export function inRect(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}
