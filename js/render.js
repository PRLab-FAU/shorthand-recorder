'use strict';
/* Rendering of recorded pen data.
   Rendering never changes the raw data: it is only used for display, replay and
   PNG export, so the same recording can later be rendered with different pens. */
const Render = (() => {
  const PHASE = { DOWN: 0, MOVE: 1, UP: 2, HOVER: 3 };
  const COLS = ['t', 'x', 'y', 'pressure', 'tiltX', 'tiltY', 'twist', 'buttons', 'phase', 'stroke'];
  const C = Object.fromEntries(COLS.map((c, i) => [c, i]));

  const clamp01 = (v) => Math.min(Math.max(v, 0), 1);
  const pressureCurve = (p, s) => Math.pow(clamp01(p), s.gamma);

  // Stroke width in mm for the pointed and monoline nibs.
  function widthMm(p, s) {
    if (s.nib === 'monoline') return s.widthMm;
    return s.widthMm * (s.minRatio + (1 - s.minRatio) * pressureCurve(p, s));
  }

  // Half length (px) of a broad nib; optionally scaled by pressure.
  function nibHalf(p, s, k) {
    const f = s.broadPressure ? 0.3 + 0.7 * pressureCurve(p, s) : 1;
    return (s.widthMm * f * k) / 2;
  }

  function setup(ctx, s) {
    ctx.strokeStyle = s.color;
    ctx.fillStyle = s.color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }

  // Draws the segment a -> b (points {x, y, p} in px). k = px per mm.
  function segment(ctx, a, b, s, k) {
    if (a.x === b.x && a.y === b.y) return;
    if (s.nib === 'broad') {
      // Sweep the nib (a line at a fixed angle) from a to b.
      const ang = (s.nibAngle * Math.PI) / 180;
      const ux = Math.cos(ang), uy = -Math.sin(ang);
      const ha = nibHalf(a.p, s, k), hb = nibHalf(b.p, s, k);
      ctx.beginPath();
      ctx.moveTo(a.x + ux * ha, a.y + uy * ha);
      ctx.lineTo(b.x + ux * hb, b.y + uy * hb);
      ctx.lineTo(b.x - ux * hb, b.y - uy * hb);
      ctx.lineTo(a.x - ux * ha, a.y - uy * ha);
      ctx.closePath();
      ctx.fill();
      // Hairline, so strokes parallel to the nib stay visible.
      ctx.lineWidth = Math.max(0.5, s.minRatio * s.widthMm * k);
    } else {
      ctx.lineWidth = Math.max(0.3, ((widthMm(a.p, s) + widthMm(b.p, s)) / 2) * k);
    }
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  function dot(ctx, a, s, k) {
    if (s.nib === 'broad') {
      segment(ctx, a, { x: a.x + 0.01, y: a.y, p: a.p }, s, k);
      return;
    }
    ctx.beginPath();
    ctx.arc(a.x, a.y, Math.max(0.3, widthMm(a.p, s) * k) / 2, 0, 2 * Math.PI);
    ctx.fill();
  }

  // Centered moving average of position and pressure (display only).
  function smooth(st, half) {
    const n = st.length;
    return st.map((_, i) => {
      const h = Math.min(half, i, n - 1 - i);
      let sx = 0, sy = 0, sp = 0;
      for (let j = i - h; j <= i + h; j++) { sx += st[j].x; sy += st[j].y; sp += st[j].p; }
      const m = 2 * h + 1;
      return { x: sx / m, y: sy / m, p: sp / m };
    });
  }

  // Strokes removed with "Undo & keep" ([{ stroke, at }]) that are hidden at time maxT:
  // all of them for the final picture, during a replay only those undone by then.
  function hiddenAt(undone, maxT) {
    return new Set((undone || []).filter((u) => maxT === Infinity || u.at == null || u.at <= maxT).map((u) => u.stroke));
  }

  // Groups the pen-down points (down/move) by stroke, up to time maxT.
  function strokes(points, s, maxT = Infinity, undone = []) {
    const hidden = hiddenAt(undone, maxT);
    const out = [];
    let cur = null, last = null;
    for (const q of points) {
      if (q[C.t] > maxT) break; // points are chronological
      const ph = q[C.phase];
      if (ph !== PHASE.DOWN && ph !== PHASE.MOVE) continue;
      if (hidden.has(q[C.stroke])) continue;
      if (q[C.stroke] !== last) { cur = []; out.push(cur); last = q[C.stroke]; }
      cur.push({ x: q[C.x], y: q[C.y], p: q[C.pressure] });
    }
    return s.smoothing > 0 ? out.map((st) => smooth(st, s.smoothing)) : out;
  }

  function drawAll(ctx, points, s, k, maxT = Infinity, undone = []) {
    setup(ctx, s);
    for (const st of strokes(points, s, maxT, undone)) {
      if (st.length === 1) dot(ctx, st[0], s, k);
      for (let i = 1; i < st.length; i++) segment(ctx, st[i - 1], st[i], s, k);
    }
  }

  function bbox(points, undone = []) {
    const hidden = hiddenAt(undone, Infinity);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const q of points) {
      if (q[C.phase] !== PHASE.DOWN && q[C.phase] !== PHASE.MOVE) continue;
      if (hidden.has(q[C.stroke])) continue;
      x0 = Math.min(x0, q[C.x]); y0 = Math.min(y0, q[C.y]);
      x1 = Math.max(x1, q[C.x]); y1 = Math.max(y1, q[C.y]);
    }
    return x0 === Infinity ? null : { x0, y0, x1, y1 };
  }

  return { PHASE, COLS, C, setup, segment, drawAll, bbox };
})();
