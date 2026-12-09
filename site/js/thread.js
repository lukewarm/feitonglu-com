// The red thread: one continuous strand of yarn through the whole page. It hangs from the
// unravelling hero, draws each chapter's picture as you scroll, and ends in the sweater
// being knit at the bottom. Drawn on a fixed 2D canvas behind the text.

import { DRAWINGS } from './drawings.js';

const STEP = 3.2; // spacing of path points, css px
const LIGHT = [-0.55, -0.83];
const BODY = '#c7212f';
const TWIST = 'rgba(96, 6, 18, 0.42)';
const HIGHLIGHT = 'rgba(255, 205, 196, 0.42)';
const SHADOW = 'rgba(74, 24, 14, 0.2)';
const FUZZ = 'rgba(214, 52, 64, 0.55)';

const unit = (x, y) => {
  const l = Math.hypot(x, y) || 1;
  return [x / l, y / l];
};
const hash = (i) => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

function resample(raw, step) {
  const out = [raw[0][0], raw[0][1]];
  let acc = 0;
  for (let i = 1; i < raw.length; i++) {
    let ax = raw[i - 1][0];
    let ay = raw[i - 1][1];
    const bx = raw[i][0];
    const by = raw[i][1];
    let seg = Math.hypot(bx - ax, by - ay);
    while (acc + seg >= step) {
      const t = (step - acc) / seg;
      ax += (bx - ax) * t;
      ay += (by - ay) * t;
      out.push(ax, ay);
      seg = Math.hypot(bx - ax, by - ay);
      acc = 0;
    }
    acc += seg;
  }
  const last = raw[raw.length - 1];
  out.push(last[0], last[1]);
  return out;
}

const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

// Centripetal Catmull-Rom through pts[1..n-2]; pts[0] and pts[n-1] only steer the ends.
function catmullRom(pts) {
  const out = [];
  const lerp = (a, b, ta, tb, t) => {
    const u = (tb - t) / (tb - ta);
    const v = (t - ta) / (tb - ta);
    return [a[0] * u + b[0] * v, a[1] * u + b[1] * v];
  };
  for (let i = 1; i < pts.length - 2; i++) {
    const [p0, p1, p2, p3] = [pts[i - 1], pts[i], pts[i + 1], pts[i + 2]];
    const t1 = Math.sqrt(dist(p0, p1)) || 1e-3;
    const t2 = t1 + (Math.sqrt(dist(p1, p2)) || 1e-3);
    const t3 = t2 + (Math.sqrt(dist(p2, p3)) || 1e-3);
    const n = Math.max(6, Math.ceil(dist(p1, p2) / 5));
    for (let k = 1; k <= n; k++) {
      const t = t1 + ((t2 - t1) * k) / n;
      const a1 = lerp(p0, p1, 0, t1, t);
      const a2 = lerp(p1, p2, t1, t2, t);
      const a3 = lerp(p2, p3, t2, t3, t);
      out.push(lerp(lerp(a1, a2, 0, t2, t), lerp(a2, a3, t1, t3, t), t1, t2, t));
    }
  }
  return out;
}

// Waypoints that keep a strand out of the text: across the gap between two sections,
// then down a lane in the page margin, then into the next picture.
function lanePoints(from, to, lane, gapY) {
  const via = [];
  if (Math.abs(from[0] - lane) > 90) {
    if (gapY != null && gapY > from[1] + 60 && gapY < to[1] - 60) {
      via.push([from[0], gapY - 40]);
      via.push([(from[0] + lane) / 2, gapY + 10]);
      via.push([lane, gapY + 110]);
    } else {
      via.push([lane, from[1] + 100]);
    }
  }
  const last = via.length ? via[via.length - 1][1] : from[1];
  if (to[1] - 120 > last + 60) via.push([lane, to[1] - 120]);
  return via;
}

// A strand from one picture to the next, leaving and arriving along the given directions,
// through optional waypoints, with an optional loop in the yarn on the way (curled towards
// midX, the middle of the page, so it never gets squashed against an edge).
function transition(from, d0, to, d1, via, loop, midX) {
  let pts;
  if (via.length) {
    const lead = Math.min(90, dist(from, via[0]) * 0.5);
    const tail = Math.min(90, dist(via[via.length - 1], to) * 0.5);
    pts = catmullRom([
      [from[0] - d0[0] * lead, from[1] - d0[1] * lead],
      from,
      ...via,
      to,
      [to[0] + d1[0] * tail, to[1] + d1[1] * tail],
    ]);
  } else {
    const d = dist(from, to);
    const k = Math.min(d * 0.5, 520);
    const p1 = [from[0] + d0[0] * k, from[1] + d0[1] * k];
    const p2 = [to[0] - d1[0] * k, to[1] - d1[1] * k];
    const n = Math.max(16, Math.ceil(d / 5));
    pts = [];
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const u = 1 - t;
      pts.push([
        u * u * u * from[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * to[0],
        u * u * u * from[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * to[1],
      ]);
    }
  }
  if (loop && pts.length > 8) {
    // curl the yarn at the middle waypoint (the gap crossing), or half way along
    let m = Math.floor(pts.length * 0.5);
    if (via.length >= 2) {
      const target = via[Math.floor((via.length - 1) / 2)];
      let best = Infinity;
      pts.forEach((p, i) => {
        const d = dist(p, target);
        if (d < best && i > 2 && i < pts.length - 3) {
          best = d;
          m = i;
        }
      });
    }
    const [tx, ty] = unit(pts[m + 1][0] - pts[m - 1][0], pts[m + 1][1] - pts[m - 1][1]);
    const [mx, my] = pts[m];
    let side = loop > 0 ? 1 : -1;
    if (Math.abs(mx - ty * side * Math.abs(loop) - midX) > Math.abs(mx - midX) + 1) side = -side;
    const cx = mx - ty * side * Math.abs(loop);
    const cy = my + tx * side * Math.abs(loop);
    const a0 = Math.atan2(my - cy, mx - cx);
    const ring = [];
    for (let i = 1; i <= 30; i++) {
      // turn the way the yarn is already travelling, so the loop is a smooth curl
      const a = a0 + (side * Math.PI * 2 * i) / 30;
      ring.push([cx + Math.cos(a) * Math.abs(loop), cy + Math.sin(a) * Math.abs(loop)]);
    }
    pts.splice(m + 1, 0, ...ring);
  }
  return pts;
}

// A strand of yarn simulated as a verlet rope between two moving anchors.
class Rope {
  constructor(n, slack) {
    this.n = n;
    this.slack = slack;
    this.x = new Float32Array(n);
    this.y = new Float32Array(n);
    this.px = new Float32Array(n);
    this.py = new Float32Array(n);
    this.ready = false;
    this.motion = 0;
  }

  step(ax, ay, bx, by, dt, still) {
    const { n, x, y, px, py } = this;
    const len = Math.hypot(bx - ax, by - ay) * this.slack + 6;
    const seg = len / (n - 1);
    if (!this.ready || still) {
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        x[i] = px[i] = ax + (bx - ax) * t;
        y[i] = py[i] = ay + (by - ay) * t + Math.sin(t * Math.PI) * len * 0.06;
      }
      this.ready = true;
      if (still) return;
    }
    const g = 2200 * dt * dt;
    for (let i = 1; i < n - 1; i++) {
      const vx = (x[i] - px[i]) * 0.985;
      const vy = (y[i] - py[i]) * 0.985;
      px[i] = x[i];
      py[i] = y[i];
      x[i] += vx;
      y[i] += vy + g;
    }
    for (let it = 0; it < 18; it++) {
      x[0] = ax; y[0] = ay; x[n - 1] = bx; y[n - 1] = by;
      for (let i = 0; i < n - 1; i++) {
        const dx = x[i + 1] - x[i];
        const dy = y[i + 1] - y[i];
        const d = Math.hypot(dx, dy) || 0.001;
        const diff = (d - seg) / d;
        const wa = i === 0 ? 0 : i + 1 === n - 1 ? 1 : 0.5;
        const wb = i + 1 === n - 1 ? 0 : i === 0 ? 1 : 0.5;
        x[i] += dx * diff * wa;
        y[i] += dy * diff * wa;
        x[i + 1] -= dx * diff * wb;
        y[i + 1] -= dy * diff * wb;
      }
    }
    x[0] = ax; y[0] = ay; x[n - 1] = bx; y[n - 1] = by;
    let motion = 0;
    for (let i = 1; i < n - 1; i++) motion = Math.max(motion, Math.abs(x[i] - px[i]) + Math.abs(y[i] - py[i]));
    this.motion = motion;
  }

  // smooth points along the rope, with the crimp that unravelled yarn keeps
  points(crimp) {
    const { n, x, y } = this;
    const raw = [];
    for (let i = 0; i < n - 1; i++) {
      const i0 = Math.max(0, i - 1);
      const i3 = Math.min(n - 1, i + 2);
      for (let k = 0; k < 6; k++) {
        const t = k / 6;
        const t2 = t * t;
        const t3 = t2 * t;
        const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        raw.push([f(x[i0], x[i], x[i + 1], x[i3]), f(y[i0], y[i], y[i + 1], y[i3])]);
      }
    }
    raw.push([x[n - 1], y[n - 1]]);
    const flat = resample(raw, STEP);
    const m = flat.length / 2;
    const X = new Float32Array(m);
    const Y = new Float32Array(m);
    for (let i = 0; i < m; i++) {
      X[i] = flat[i * 2];
      Y[i] = flat[i * 2 + 1];
    }
    if (crimp) {
      for (let i = 1; i < m - 1; i++) {
        const [tx, ty] = unit(flat[(i + 1) * 2] - flat[(i - 1) * 2], flat[(i + 1) * 2 + 1] - flat[(i - 1) * 2 + 1]);
        const a = Math.sin(i * STEP * ((Math.PI * 2) / 11)) * crimp;
        X[i] += -ty * a;
        Y[i] += tx * a;
      }
    }
    return { X, Y };
  }
}

export class Thread {
  constructor(canvas, { reduced = false } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.reduced = reduced;
    this.X = null;
    this.kf = [];
    this.rope = new Rope(56, 1.012);
    this.tail = new Rope(16, 1.12);
  }

  resize(vw, vh) {
    const s = Math.min(window.devicePixelRatio || 1, 2);
    this.scale = s;
    this.vw = vw;
    this.vh = vh;
    this.canvas.width = Math.round(vw * s);
    this.canvas.height = Math.round(vh * s);
    this.canvas.style.width = `${vw}px`;
    this.canvas.style.height = `${vh}px`;
    this.w = vw < 700 ? 4.4 : 5.6;
    this.sig = null;
  }

  // start: where the path begins (doc px)
  // stages: [{kind, x, y, w, h, loop, lane, gapY}]: the pictures, in order. lane is the
  //   margin ('left' / 'right') the strand into the picture travels down, gapY the top of
  //   the picture's section (where a strand may cross the page); no lane = straight there.
  // end: { at: [x, y], lane, gapY }: where the yarn goes into the finale sweater
  // bounds: { width, lanes: { left, right } }
  build(start, stages, end, bounds) {
    const raw = [start];
    let dir = [0, 1];
    const marks = [];
    let len = 0;
    const edge = 5;
    const push = (pts) => {
      for (const p0 of pts) {
        const p = [Math.min(bounds.width - edge, Math.max(edge, p0[0])), p0[1]];
        const q = raw[raw.length - 1];
        const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (d < 0.01) continue;
        len += d;
        raw.push(p);
      }
    };
    const into = (to, d1, lane, gapY, loop) => {
      const from = raw[raw.length - 1];
      const via = lane ? lanePoints(from, to, bounds.lanes[lane], gapY) : [];
      push(transition(from, dir, to, d1, via, loop, bounds.width / 2));
    };
    for (const st of stages) {
      const pts = DRAWINGS[st.kind](st.w, st.h).map(([x, y]) => [st.x + x, st.y + y]);
      const k = Math.min(4, pts.length - 1);
      const d1 = unit(pts[k][0] - pts[0][0], pts[k][1] - pts[0][1]);
      into(pts[0], d1, st.lane, st.gapY, st.loop || 0);
      const L0 = len;
      push(pts);
      marks.push({ st, L0, L1: len });
      const m = pts.length - 1;
      dir = unit(pts[m][0] - pts[m - 4][0], pts[m][1] - pts[m - 4][1]);
    }
    into(end.at, [-1, 0], end.lane, end.gapY, 0);
    const flat = resample(raw, STEP);
    const n = flat.length / 2;
    const X = new Float32Array(n);
    const Y = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      X[i] = flat[i * 2];
      Y[i] = flat[i * 2 + 1];
    }
    // the resampled path is a touch shorter than the raw one; rescale the marks
    let real = 0;
    for (let i = 1; i < n; i++) real += Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1]);
    const f = real / len;
    this.marks = marks.map((m) => ({ ...m, L0: m.L0 * f, L1: m.L1 * f }));
    this.X = X;
    this.Y = Y;
    this.n = n;
    this.total = (n - 1) * STEP;
    this.start = start;
    this.end = raw[raw.length - 1];
    this.sig = null;
    // per-chunk vertical extents, for culling
    const C = 64;
    this.chunks = [];
    for (let i = 0; i < n; i += C) {
      let lo = Infinity;
      let hi = -Infinity;
      for (let j = i; j < Math.min(n, i + C + 1); j++) {
        lo = Math.min(lo, Y[j]);
        hi = Math.max(hi, Y[j]);
      }
      this.chunks.push([i, Math.min(n - 1, i + C), lo, hi]);
    }
  }

  // Scroll position -> how much yarn is drawn. Each picture draws while its stage crosses
  // the lower part of the screen; the strands in between follow the reading position.
  timeline(vh, endScroll) {
    if (!this.X) return;
    const kf = [[this.start[1] - vh * 0.62, 0]];
    for (const m of this.marks) {
      kf.push([m.st.y - vh * 0.8, m.L0]);
      kf.push([m.st.y + m.st.h - vh * 0.36, m.L1]);
    }
    kf.push([endScroll, this.total]);
    for (let i = 1; i < kf.length; i++) {
      const min = Math.max(1, (kf[i][1] - kf[i - 1][1]) * 0.04);
      if (kf[i][0] < kf[i - 1][0] + min) kf[i][0] = kf[i - 1][0] + min;
    }
    this.kf = kf;
  }

  lengthAt(scroll) {
    const kf = this.kf;
    if (this.reduced || !kf.length) return this.total;
    if (scroll <= kf[0][0]) return 0;
    for (let i = 1; i < kf.length; i++) {
      if (scroll < kf[i][0]) {
        const t = (scroll - kf[i - 1][0]) / (kf[i][0] - kf[i - 1][0]);
        return kf[i - 1][1] + (kf[i][1] - kf[i - 1][1]) * t;
      }
    }
    return this.total;
  }

  // anchor: the hero's working stitch (doc px) or null; tip: the sweater's working stitch
  draw(scroll, anchor, tip, dt) {
    // nothing moved and both loose ends have settled: keep the last frame
    const sig = `${scroll}|${anchor ? anchor.map(Math.round) : ''}|${tip ? tip.map(Math.round) : ''}`;
    if (sig === this.sig && this.rope.motion < 0.02 && this.tail.motion < 0.02) return;
    this.sig = sig;
    const ctx = this.ctx;
    const s = this.scale;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.clearRect(0, 0, this.vw, this.vh);
    if (!this.X) return;
    ctx.translate(0, -scroll);
    const top = scroll - 60;
    const bottom = scroll + this.vh + 60;
    const w = this.w;

    if (anchor) {
      const still = this.reduced;
      this.rope.step(anchor[0], anchor[1], this.start[0], this.start[1], dt, still);
      if (Math.min(anchor[1], this.start[1]) < bottom && Math.max(anchor[1], this.start[1]) > top) {
        const { X, Y } = this.rope.points(w * 0.27);
        yarn(ctx, X, Y, 0, X.length - 1, w, null);
      }
    }

    const L = this.lengthAt(scroll);
    const last = Math.min(this.n - 1, Math.floor(L / STEP));
    const frac = L / STEP - last;
    let tipPoint = null;
    if (last < this.n - 1 && L > 0) {
      tipPoint = [
        this.X[last] + (this.X[last + 1] - this.X[last]) * frac,
        this.Y[last] + (this.Y[last + 1] - this.Y[last]) * frac,
      ];
    }
    if (L > 0) {
      // draw the visible runs of the path up to the tip
      let runStart = -1;
      let runEnd = -1;
      const flush = () => {
        if (runStart < 0) return;
        const withTip = runEnd === last && tipPoint;
        yarn(ctx, this.X, this.Y, runStart, runEnd, w, withTip ? tipPoint : null);
        runStart = -1;
      };
      for (const [a, b, lo, hi] of this.chunks) {
        if (a > last) break;
        if (hi < top || lo > bottom) {
          flush();
          continue;
        }
        const e = Math.min(b, last);
        if (runStart < 0) runStart = a;
        runEnd = e;
      }
      flush();
      if (tipPoint && tipPoint[1] > top && tipPoint[1] < bottom) {
        const i = Math.max(1, last);
        const [tx, ty] = unit(tipPoint[0] - this.X[i - 1], tipPoint[1] - this.Y[i - 1]);
        needle(ctx, tipPoint[0], tipPoint[1], tx, ty, w);
      }
    }

    if (tip && L >= this.total - 0.5) {
      this.tail.step(this.end[0], this.end[1], tip[0], tip[1], dt, this.reduced);
      if (tip[1] > top && this.end[1] < bottom + 200) {
        const { X, Y } = this.tail.points(0);
        yarn(ctx, X, Y, 0, X.length - 1, w * 0.92, null);
      }
    }
  }
}

// Draws points i0..i1 (plus an optional final point) as a plied strand of red wool.
function yarn(ctx, X, Y, i0, i1, w, tail) {
  if (i1 < i0 || (i1 === i0 && !tail)) return;
  const body = new Path2D();
  body.moveTo(X[i0], Y[i0]);
  for (let i = i0 + 1; i <= i1; i++) body.lineTo(X[i], Y[i]);
  if (tail) body.lineTo(tail[0], tail[1]);

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.save();
  ctx.translate(1.2, 2.6);
  ctx.strokeStyle = SHADOW;
  ctx.lineWidth = w * 1.1;
  ctx.stroke(body);
  ctx.restore();
  ctx.strokeStyle = BODY;
  ctx.lineWidth = w;
  ctx.stroke(body);

  const twist = new Path2D();
  const hl = new Path2D();
  const fuzz = new Path2D();
  const half = w * 0.46;
  const c = 0.47;
  const s = 0.883;
  let started = false;
  for (let i = Math.max(i0, 1); i <= Math.min(i1, X.length - 2); i++) {
    const [tx, ty] = unit(X[i + 1] - X[i - 1], Y[i + 1] - Y[i - 1]);
    const dx = tx * c - ty * s;
    const dy = tx * s + ty * c;
    twist.moveTo(X[i] - dx * half, Y[i] - dy * half);
    twist.lineTo(X[i] + dx * half, Y[i] + dy * half);
    const nx = -ty;
    const ny = tx;
    const o = (nx * LIGHT[0] + ny * LIGHT[1]) * w * 0.24;
    if (started) hl.lineTo(X[i] + nx * o, Y[i] + ny * o);
    else {
      hl.moveTo(X[i] + nx * o, Y[i] + ny * o);
      started = true;
    }
    if (i % 3 === 0) {
      const r = hash(i + X.length * 0.001);
      const side = r < 0.5 ? -1 : 1;
      const l = w * (0.5 + r * 0.5);
      const fx = X[i] + nx * side * w * 0.42;
      const fy = Y[i] + ny * side * w * 0.42;
      fuzz.moveTo(fx, fy);
      fuzz.lineTo(fx + (nx * side * 0.8 + tx * (r - 0.5)) * l * 0.5, fy + (ny * side * 0.8 + ty * (r - 0.5)) * l * 0.5);
    }
  }
  ctx.lineCap = 'butt';
  ctx.strokeStyle = TWIST;
  ctx.lineWidth = w * 0.26;
  ctx.stroke(twist);
  ctx.lineCap = 'round';
  ctx.strokeStyle = HIGHLIGHT;
  ctx.lineWidth = w * 0.18;
  ctx.stroke(hl);
  ctx.strokeStyle = FUZZ;
  ctx.lineWidth = 0.7;
  ctx.stroke(fuzz);
}

// A darning needle leading the yarn, eye at the yarn end, point forward.
function needle(ctx, x, y, tx, ty, w) {
  const len = 46;
  const back = 7;
  const nx = -ty;
  const ny = tx;
  const bx = x - tx * back;
  const by = y - ty * back;
  const fx = x + tx * (len - back);
  const fy = y + ty * (len - back);
  const half = Math.max(1.6, w * 0.32);
  ctx.save();
  ctx.lineJoin = 'round';
  // shadow
  ctx.beginPath();
  ctx.moveTo(bx + nx * half + 1.5, by + ny * half + 3);
  ctx.lineTo(fx + 1.5, fy + 3);
  ctx.lineTo(bx - nx * half + 1.5, by - ny * half + 3);
  ctx.closePath();
  ctx.fillStyle = 'rgba(60, 30, 20, 0.18)';
  ctx.fill();
  // body
  const g = ctx.createLinearGradient(bx + nx * half, by + ny * half, bx - nx * half, by - ny * half);
  g.addColorStop(0, '#f4f4f2');
  g.addColorStop(0.45, '#a9adb3');
  g.addColorStop(1, '#5d6169');
  ctx.beginPath();
  ctx.moveTo(bx + nx * half, by + ny * half);
  ctx.quadraticCurveTo(bx - tx * half * 1.2, by - ty * half * 1.2, bx - nx * half, by - ny * half);
  ctx.lineTo(fx, fy);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(40, 42, 48, 0.55)';
  ctx.lineWidth = 0.6;
  ctx.stroke();
  // eye
  ctx.beginPath();
  const ex = x + tx * 0.5;
  const ey = y + ty * 0.5;
  ctx.ellipse(ex, ey, 4.2, half * 0.42, Math.atan2(ty, tx), 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30, 20, 20, 0.75)';
  ctx.fill();
  ctx.restore();
}
