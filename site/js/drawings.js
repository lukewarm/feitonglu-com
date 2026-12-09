// Line drawings for the thread (thread.js). Each one is a single continuous stroke: a function
// of the stage size (px) returning [x, y] points relative to the stage's top-left corner.
// Coordinates below are fractions of the stage width (x) and height (y).

const TAU = Math.PI * 2;

function pen(w, h) {
  const pts = [];
  let cx = 0;
  let cy = 0;
  const s = {
    pts,
    to(x, y) {
      pts.push([x * w, y * h]);
      cx = x;
      cy = y;
      return s;
    },
    quad(qx, qy, x, y, n = 22) {
      const x0 = cx;
      const y0 = cy;
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        const u = 1 - t;
        pts.push([(u * u * x0 + 2 * u * t * qx + t * t * x) * w, (u * u * y0 + 2 * u * t * qy + t * t * y) * h]);
      }
      cx = x;
      cy = y;
      return s;
    },
    cubic(ax, ay, bx, by, x, y, n = 30) {
      const x0 = cx;
      const y0 = cy;
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        const u = 1 - t;
        const px = u * u * u * x0 + 3 * u * u * t * ax + 3 * u * t * t * bx + t * t * t * x;
        const py = u * u * u * y0 + 3 * u * u * t * ay + 3 * u * t * t * by + t * t * t * y;
        pts.push([px * w, py * h]);
      }
      cx = x;
      cy = y;
      return s;
    },
    // smooth Catmull-Rom curve from the current point through the given points
    curve(list, n = 12) {
      const P = [[cx, cy], ...list];
      for (let i = 0; i < P.length - 1; i++) {
        const p0 = P[Math.max(0, i - 1)];
        const p1 = P[i];
        const p2 = P[i + 1];
        const p3 = P[Math.min(P.length - 1, i + 2)];
        for (let k = 1; k <= n; k++) {
          const t = k / n;
          const t2 = t * t;
          const t3 = t2 * t;
          const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
          pts.push([f(p0[0], p1[0], p2[0], p3[0]) * w, f(p0[1], p1[1], p2[1], p3[1]) * h]);
        }
      }
      [cx, cy] = P[P.length - 1];
      return s;
    },
    // a full loop of radius r (px) that starts and ends at the current point;
    // side -1 puts the loop above the point, +1 below
    loop(r, side = -1, n = 26) {
      const px = cx * w;
      const py = cy * h;
      const ox = px;
      const oy = py + side * r;
      const a0 = Math.atan2(py - oy, px - ox);
      for (let i = 1; i <= n; i++) {
        const a = a0 + (TAU * i) / n;
        pts.push([ox + Math.cos(a) * r, oy + Math.sin(a) * r]);
      }
      return s;
    },
  };
  return s;
}

// Beijing: the Hall of Prayer for Good Harvests at the Temple of Heaven, drawn as one outline.
function temple(w, h) {
  const L = [];
  const P = (x, y) => L.push([x, y]);
  const Q = (x0, y0, qx, qy, x, y, n = 18) => {
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const u = 1 - t;
      L.push([u * u * x0 + 2 * u * t * qx + t * t * x, u * u * y0 + 2 * u * t * qy + t * t * y]);
    }
  };
  const rail = (x0, x1, y) => {
    const n = Math.max(2, Math.round((x1 - x0) / 0.022));
    for (let i = 0; i < n; i++) {
      const a = x0 + ((x1 - x0) * (i + 0.36)) / n;
      const b = x0 + ((x1 - x0) * (i + 0.64)) / n;
      P(a, y); P(a, y - 0.018); P(b, y - 0.018); P(b, y);
    }
    P(x1, y);
  };

  // left half, from the ground up to the gilded finial
  P(-0.04, 0.975); P(0.035, 0.975);
  P(0.035, 0.915); rail(0.035, 0.105, 0.915);
  P(0.105, 0.855); rail(0.105, 0.175, 0.855);
  P(0.175, 0.795); rail(0.175, 0.262, 0.795);
  P(0.262, 0.775); P(0.295, 0.775); P(0.295, 0.645);
  Q(0.295, 0.645, 0.23, 0.652, 0.158, 0.668); P(0.146, 0.66); P(0.142, 0.642);
  Q(0.142, 0.642, 0.29, 0.636, 0.335, 0.53);
  P(0.335, 0.478);
  Q(0.335, 0.478, 0.27, 0.485, 0.212, 0.497); P(0.201, 0.49); P(0.197, 0.472);
  Q(0.197, 0.472, 0.33, 0.468, 0.372, 0.385);
  P(0.372, 0.34);
  Q(0.372, 0.34, 0.32, 0.345, 0.27, 0.356); P(0.26, 0.349); P(0.256, 0.332);
  Q(0.256, 0.332, 0.42, 0.33, 0.488, 0.205);
  P(0.494, 0.17); P(0.5, 0.152);

  const pts = L.map(([x, y]) => [x * w, y * h]);
  const r = Math.max(5, h * 0.02);
  const tx = 0.5 * w;
  const ty = 0.152 * h;
  for (let i = 1; i <= 26; i++) {
    const a = Math.PI / 2 + (TAU * i) / 26;
    pts.push([tx + Math.cos(a) * r, ty - r + Math.sin(a) * r]);
  }
  for (let i = L.length - 2; i >= 0; i--) pts.push([(1 - L[i][0]) * w, L[i][1] * h]);
  return pts;
}

// North Carolina: a rising line chart (business) whose last stroke becomes a dress form.
function dressForm(w, h) {
  const s = pen(w, h);
  const r = Math.max(3.5, Math.min(w, h) * 0.014);
  s.to(-0.03, 0.9).to(0.03, 0.86).loop(r, 1);
  const chart = [[0.09, 0.74], [0.145, 0.79], [0.215, 0.62], [0.27, 0.68], [0.335, 0.49], [0.385, 0.55], [0.455, 0.34], [0.5, 0.39]];
  chart.forEach(([x, y], i) => s.to(x, y).loop(r, i % 2 ? 1 : -1));
  // the last stroke climbs to the top of the dress form: knob, neck cap, shoulders, torso
  const cx = 0.74;
  const half = (x) => [cx - x, cx + x];
  s.cubic(0.56, 0.3, 0.6, 0.085, 0.722, 0.085);
  const kr = 0.0115 * w;
  const kx = cx * w;
  const ky = 0.085 * h - kr;
  s.to(cx - 0.004, 0.085);
  for (let i = 1; i <= 26; i++) {
    const a = Math.PI / 2 + 0.25 + ((TAU - 0.5) * i) / 26;
    s.pts.push([kx + Math.cos(a) * kr, ky + Math.sin(a) * kr]);
  }
  const [nl, nr] = half(0.019);
  s.to(cx + 0.004, 0.085).to(nr, 0.085).to(nr, 0.15);
  // right shoulder slopes down to a flat arm plate, then bust, waist, hip
  const side = [
    [0.028, 0.158], [0.055, 0.172], [0.083, 0.186], [0.1, 0.2], [0.104, 0.235], [0.104, 0.275],
    [0.11, 0.33], [0.101, 0.385], [0.082, 0.445], [0.094, 0.51], [0.11, 0.575], [0.104, 0.625], [0.082, 0.652],
  ];
  s.curve(side.map(([dx, y]) => [cx + dx, y]), 8);
  s.quad(cx, 0.672, cx - 0.082, 0.652);
  s.curve(side.slice().reverse().slice(1).map(([dx, y]) => [cx - dx, y]).concat([[nl, 0.15]]), 8);
  s.to(nl, 0.085).to(cx - 0.004, 0.085);
  // centre-front seam with the waist tape across it
  s.to(cx, 0.1).to(cx, 0.445).to(cx - 0.082, 0.445).to(cx + 0.082, 0.445).to(cx, 0.445);
  // pole and a three-legged stand with little casters
  s.to(cx, 0.662).to(cx, 0.875);
  s.to(cx - 0.085, 0.955).loop(r * 0.9, 1).to(cx, 0.875);
  s.to(cx, 0.975).to(cx, 0.875);
  s.to(cx + 0.085, 0.955).loop(r * 0.9, 1);
  s.to(cx + 0.15, 0.975);
  return s.pts;
}

// New York: the Brooklyn Bridge, with its Gothic arches and the web of stays.
function brooklyn(w, h) {
  const s = pen(w, h);
  const deck = 0.64;
  const water = 0.9;
  const top = 0.08;
  const cap = 0.06;
  const stay = 0.13;
  // diagonal stays fanning down from the tower, anchored at a few heights so they don't knot
  const fan = (tx, xs) => {
    for (let i = 0; i < xs.length; i += 2) {
      s.to(xs[i], deck);
      if (i + 1 < xs.length) s.to(xs[i + 1], deck);
      s.to(tx, stay + (i + 2) * 0.02);
    }
  };
  const tower = (x0, x1) => {
    s.to(x0, top).to(x0 - 0.007, top).to(x0 - 0.007, cap).to(x1 + 0.007, cap).to(x1 + 0.007, top).to(x1, top);
    s.to(x1, water).to(x0, water).to(x0, deck);
    const wd = x1 - x0;
    for (const [a, b] of [[0.12, 0.44], [0.56, 0.88]]) {
      const l = x0 + wd * a;
      const r = x0 + wd * b;
      const m = (l + r) / 2;
      s.to(l, deck).to(l, 0.385);
      s.quad(l, 0.3, m, 0.27, 12);
      s.quad(r, 0.3, r, 0.385, 12);
      s.to(r, deck);
    }
    s.to(x1, deck);
  };
  const cable = (x0, qx, qy, x1, hangers) => {
    const y0 = stay;
    const n = 70;
    let prev = x0;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const u = 1 - t;
      const x = u * u * x0 + 2 * u * t * qx + t * t * x1;
      const y = u * u * y0 + 2 * u * t * qy + t * t * stay;
      for (const hx of hangers) {
        if (hx > prev && hx <= x) {
          const ty = y;
          s.to(hx, ty).to(hx, deck).to(hx, ty);
        }
      }
      s.to(x, y);
      prev = x;
    }
  };

  s.to(-0.02, deck).to(0.02, deck);
  s.quad(0.16, 0.5, 0.25, stay);
  fan(0.25, [0.215, 0.18, 0.145, 0.11]);
  tower(0.25, 0.33);
  s.to(0.33, stay);
  fan(0.33, [0.37, 0.395, 0.42, 0.445]);
  cable(0.33, 0.5, 0.98, 0.67, [0.465, 0.48, 0.495, 0.51, 0.525, 0.54]);
  fan(0.67, [0.63, 0.605, 0.58, 0.555]);
  tower(0.67, 0.75);
  s.to(0.75, stay);
  fan(0.75, [0.785, 0.82, 0.855, 0.89]);
  s.quad(0.84, 0.5, 0.98, deck);
  s.to(1.02, deck);
  // the East River, flowing back under the bridge
  s.quad(1.04, 0.8, 0.99, 0.935);
  for (let x = 0.99; x > 0.0; x -= 0.01) s.to(x, 0.935 + 0.009 * Math.sin(x * 70));
  s.to(-0.02, 0.95);
  return s.pts;
}

// The Bay Area: the Golden Gate, with portal-braced towers, hangers, and fog rolling in.
function goldenGate(w, h) {
  const s = pen(w, h);
  const deck = 0.62;
  const water = 0.93;
  const top = 0.06;
  const rungs = [0.1, 0.22, 0.34, 0.47, 0.72, 0.84];
  const capOf = (xl, xr) => {
    s.to((xl + xr) / 2, top - 0.028).to(xr, top).to(xl, top);
  };
  // legs at xl and xr, cross-braced: down in a zigzag, back up in the complementary zigzag
  const ladder = (xl, xr) => {
    let onLeft = true;
    for (const y of rungs) {
      s.to(onLeft ? xl : xr, y);
      onLeft = !onLeft;
      s.to(onLeft ? xl : xr, y);
    }
    s.to(onLeft ? xl : xr, water);
    onLeft = !onLeft;
    s.to(onLeft ? xl : xr, water);
    for (let i = rungs.length - 1; i >= 0; i--) {
      s.to(onLeft ? xl : xr, rungs[i]);
      onLeft = !onLeft;
      s.to(onLeft ? xl : xr, rungs[i]);
    }
    s.to(onLeft ? xl : xr, top);
  };
  const sideL = [0.03, 0.12, 0.52, 0.2];
  const main = [0.235, 0.5, 1.09, 0.765];
  const sideR = [0.8, 0.88, 0.52, 0.97];
  const quadAt = ([x0, qx, qy, x1], y0, y1, x) => {
    if (x < Math.min(x0, x1) || x > Math.max(x0, x1)) return null;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 30; i++) {
      const t = (lo + hi) / 2;
      const xt = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * qx + t * t * x1;
      if ((xt < x) === (x1 > x0)) lo = t;
      else hi = t;
    }
    const t = (lo + hi) / 2;
    return (1 - t) ** 2 * y0 + 2 * (1 - t) * t * qy + t * t * y1;
  };
  const cableY = (x) => quadAt(main, top, top, x) ?? quadAt(sideL, deck, top, x) ?? quadAt(sideR, top, deck, x);

  s.to(-0.02, deck).to(0.03, deck);
  s.quad(sideL[1], sideL[2], 0.2, top);
  capOf(0.2, 0.235);
  ladder(0.2, 0.235);
  s.quad(main[1], main[2], 0.765, top);
  capOf(0.765, 0.8);
  ladder(0.765, 0.8);
  s.quad(sideR[1], sideR[2], 0.97, deck);
  // the roadway, back west, with a hanger every few metres
  for (let x = 0.955; x > 0.04; x -= 0.0172) {
    s.to(x, deck);
    const cy = cableY(x);
    if (cy !== null && deck - cy > 0.03 && (x < 0.19 || x > 0.245) && (x < 0.755 || x > 0.81)) {
      s.to(x, cy + 0.006).to(x, deck);
    }
  }
  s.to(0.03, deck);
  // fog
  s.quad(-0.01, 0.7, 0.0, 0.8);
  let x = 0;
  let i = 0;
  while (x < 0.98) {
    const d = 0.035 + 0.02 * ((i * 7) % 3) / 2;
    const y = 0.8 + 0.012 * Math.sin(i * 1.7);
    s.quad(x + d / 2, y - d * 1.5, Math.min(1, x + d), y);
    x += d;
    i++;
  }
  s.to(1.02, 0.82);
  return s.pts;
}

export const DRAWINGS = { temple, dressForm, brooklyn, goldenGate };
