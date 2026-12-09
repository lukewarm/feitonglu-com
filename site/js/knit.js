// Knitted fabric in WebGL. Every stitch of a chart (patterns.js) is drawn as two shaded,
// plied yarn legs (a knit "V") or a horizontal bump (a purl). Stitches can be knit in one by
// one, unravelled from the bottom row up, and pushed around by a spring field (Field).

export const ASPECT = 0.82; // stitch height / stitch width

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;
uniform vec2 uRes;        // drawing buffer, device px
uniform float uScale;     // device px per css px
uniform vec2 uGrid;       // cols, rows
uniform vec2 uCell;       // stitch size, css px
uniform vec2 uOrigin;     // chart top-left, css px
uniform sampler2D uPat;   // chart
uniform sampler2D uDisp;  // displacement field
uniform vec2 uDispN;      // field nodes
uniform float uDispMax;   // css px
uniform float uKnit;      // stitches knit so far
uniform float uUnravel;   // stitches unravelled so far (bottom row first)
uniform float uBottomUp;  // 1: knit from the bottom row up; 0: from the top down
uniform float uFlip;      // 1: the first row runs right to left
uniform float uTime;
uniform float uSway;
uniform float uVignette;
uniform float uGlow;      // brightens light (cream) stitches
uniform vec3 uPtr;        // pointer x, y (css px) and strength

const float ASPECT = ${ASPECT.toFixed(3)};
const float PI = 3.14159265;

vec3 gCol;
float gA;
float gAA;

float hash(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

// knitting order: rows alternate direction, like real flat knitting
float ordTop(vec2 cr) {
  float pos = (mod(cr.y, 2.0) < 0.5) == (uFlip < 0.5) ? cr.x : uGrid.x - 1.0 - cr.x;
  return cr.y * uGrid.x + pos;
}

float ordBot(vec2 cr) {
  float rb = uGrid.y - 1.0 - cr.y;
  float pos = (mod(rb, 2.0) < 0.5) == (uFlip < 0.5) ? cr.x : uGrid.x - 1.0 - cr.x;
  return rb * uGrid.x + pos;
}

vec4 stitchAt(vec2 cr, out float pres) {
  pres = 0.0;
  if (cr.x < 0.0 || cr.y < 0.0 || cr.x >= uGrid.x || cr.y >= uGrid.y) return vec4(0.0);
  vec4 s = texture2D(uPat, (cr + 0.5) / uGrid);
  if (s.a < 0.25) return s;
  float k = clamp(uKnit - (uBottomUp > 0.5 ? ordBot(cr) : ordTop(cr)), 0.0, 1.0);
  float u = clamp(ordBot(cr) + 1.0 - uUnravel, 0.0, 1.0);
  pres = k * u;
  return s;
}

// One yarn leg: an ellipse with a rounded, plied, fuzzy surface. Composited front to back.
void leg(vec2 q, vec2 ax, float sa, float sb, vec3 base, float seed, vec2 px) {
  vec2 ac = vec2(-ax.y, ax.x);
  float u = dot(q, ax) / sa;
  float v = dot(q, ac) / sb;
  float r2 = u * u + v * v;
  if (r2 > 1.6) return;
  float fz = vnoise(px * 0.6 + seed * 13.0);
  float edge = 1.0 + 0.16 * (fz - 0.35);
  float aa = gAA / sb;
  float core = 1.0 - smoothstep(edge - aa, edge + aa, r2);
  float halo = (1.0 - smoothstep(edge, edge + 0.4, r2)) * 0.5
             * smoothstep(0.45, 0.85, vnoise(px * 2.4 + seed * 5.0));
  float a = max(core, halo);
  if (a <= 0.002) return;
  float w = sqrt(max(0.0, 1.0 - min(r2, 1.0)));
  vec3 n = normalize(vec3(ax * (u * 0.55) + ac * (v * 1.2), w + 0.12));
  vec3 L = normalize(vec3(-0.42, -0.62, 0.72));
  float dif = max(dot(n, L), 0.0);
  float tw = sin((u * 4.6 + v * 1.9) * PI + seed * 6.2831);
  float bands = 0.80 + 0.20 * smoothstep(-0.35, 0.85, tw);
  float ao = mix(0.38, 1.0, smoothstep(0.0, 0.8, w)) * mix(0.70, 1.0, smoothstep(1.0, 0.45, abs(u)));
  float grain = 0.88 + 0.2 * vnoise(px * 1.25 + seed * 29.0);
  float sheen = pow(max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0), 9.0) * 0.11;
  vec3 c = base * (0.26 + 0.92 * dif) * ao * bands * grain + sheen;
  c = mix(c, base * 0.85, smoothstep(0.9, 1.2, r2) * 0.75);
  gCol += (1.0 - gA) * a * c;
  gA += (1.0 - gA) * a;
}

void main() {
  vec2 size = uRes / uScale;
  vec2 css = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uScale;
  vec2 duv = (css / size * (uDispN - 1.0) + 0.5) / uDispN;
  vec4 D = texture2D(uDisp, duv);
  vec2 disp = (D.rg * 255.0 - 128.0) / 127.0 * uDispMax;
  float bulge = (D.b * 255.0 - 128.0) / 127.0;
  vec2 p = css - disp;
  p.x += uSway * 1.4 * sin(p.y * 0.012 + uTime * 0.9);
  p.y += uSway * 1.1 * sin(p.x * 0.008 + uTime * 0.7);

  vec2 g = (p - uOrigin) / uCell;
  vec2 cr = floor(g);
  vec2 f = g - cr;
  vec2 q0 = vec2(f.x, f.y * ASPECT);
  gCol = vec3(0.0);
  gA = 0.0;
  gAA = 1.4 / (uCell.x * uScale);

  // the row above sits in front, so composite it first
  for (int i = -1; i <= 1; i++) {
    vec2 c2 = cr + vec2(0.0, float(i));
    float pres;
    vec4 s = stitchAt(c2, pres);
    if (pres <= 0.0 || s.a < 0.25) continue;
    vec2 q = q0 - vec2(0.0, float(i) * ASPECT);
    float seed = hash(c2 + 7.0);
    float lum = dot(s.rgb, vec3(0.3, 0.55, 0.15));
    vec3 base = s.rgb * (0.93 + 0.14 * seed) * (1.0 + uGlow * smoothstep(0.55, 0.8, lum));
    float grow = mix(0.25, 1.0, pres);
    if (s.a > 0.75) {
      float sa = (0.5 * ASPECT + 0.07) * grow;
      float sb = 0.215 * mix(0.55, 1.0, pres);
      leg(q - vec2(0.69, 0.5 * ASPECT + 0.04), normalize(vec2(0.40, -1.0)), sa, sb, base, seed, p);
      leg(q - vec2(0.31, 0.5 * ASPECT + 0.04), normalize(vec2(-0.40, -1.0)), sa, sb, base, seed + 0.37, p);
    } else {
      // purl: a fat horizontal bump, sitting a little back from the knit columns
      vec2 qq = q - vec2(0.5, 0.5 * ASPECT);
      qq.y -= 0.08 * (1.0 - 4.0 * qq.x * qq.x);
      leg(qq, vec2(1.0, 0.0), 0.56 * grow, 0.34 * ASPECT, base * 0.84, seed, p);
    }
  }

  // between the legs you see the back of the fabric, deep in shadow
  float pres0;
  vec4 s0 = stitchAt(cr, pres0);
  if (pres0 > 0.0 && s0.a > 0.25) {
    vec3 back = s0.rgb * (s0.a > 0.75 ? 0.2 : 0.3) * (0.75 + 0.5 * vnoise(p * 0.8));
    float a = smoothstep(0.0, 0.6, pres0);
    gCol += (1.0 - gA) * a * back;
    gA += (1.0 - gA) * a;
  }

  float light = 1.0 + bulge * 0.35;
  vec2 dp = css - uPtr.xy;
  light *= 1.0 + uPtr.z * 0.16 * exp(-dot(dp, dp) / (2.0 * 200.0 * 200.0));
  vec2 vv = (css / size - 0.5) * vec2(1.0, 0.9);
  light *= 1.0 - uVignette * smoothstep(0.25, 0.85, length(vv) * 1.25);
  gl_FragColor = vec4(gCol * light, gA);
}
`;

const UNIFORMS = [
  'uRes', 'uScale', 'uGrid', 'uCell', 'uOrigin', 'uPat', 'uDisp', 'uDispN', 'uDispMax',
  'uKnit', 'uUnravel', 'uBottomUp', 'uFlip', 'uTime', 'uSway', 'uVignette', 'uGlow', 'uPtr',
];

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
  return sh;
}

function makeTexture(gl, filter) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]));
  return t;
}

export class KnitFabric {
  constructor(canvas, { bottomUp = false, flip = false, vignette = 0, sway = 0, maxScale = 2 } = {}) {
    const gl = canvas.getContext('webgl', {
      alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('WebGL is unavailable');
    this.gl = gl;
    this.canvas = canvas;
    this.bottomUp = bottomUp;
    this.flip = flip;
    this.vignette = vignette;
    this.sway = sway;
    this.maxScale = maxScale;
    this.quality = 1;
    this.knit = 1e9;
    this.unravel = 0;
    this.glow = 0;
    this.ptr = [-1e4, -1e4, 0];
    this.field = null;
    this.chart = null;

    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    this.prog = prog;
    this.u = {};
    for (const name of UNIFORMS) this.u[name] = gl.getUniformLocation(prog, name);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    this.patTex = makeTexture(gl, gl.NEAREST);
    this.dispTex = makeTexture(gl, gl.LINEAR);
    gl.uniform1i(this.u.uPat, 0);
    gl.uniform1i(this.u.uDisp, 1);
  }

  setChart(chart) {
    const gl = this.gl;
    this.chart = chart;
    this.total = chart.cols * chart.rows;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.patTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, chart.cols, chart.rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, chart.data);
  }

  // cssW/cssH: canvas size; cellW: stitch width; originX/Y: where the chart's top-left goes.
  layout(cssW, cssH, cellW, originX = 0, originY = 0) {
    this.args = [cssW, cssH, cellW, originX, originY];
    const scale = Math.min(window.devicePixelRatio || 1, this.maxScale) * this.quality;
    this.cssW = cssW;
    this.cssH = cssH;
    this.scale = scale;
    this.cellW = cellW;
    this.cellH = cellW * ASPECT;
    this.originX = originX;
    this.originY = originY;
    this.canvas.width = Math.max(1, Math.round(cssW * scale));
    this.canvas.height = Math.max(1, Math.round(cssH * scale));
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    if (this.field) this.field.resize(cssW, cssH);
  }

  // render at a lower resolution (the yarn is soft anyway) when the device can't keep up
  setQuality(q) {
    if (Math.abs(q - this.quality) < 0.01) return;
    this.quality = q;
    if (this.args) this.layout(...this.args);
  }

  attachField(field) {
    this.field = field;
    if (this.cssW) field.resize(this.cssW, this.cssH);
  }

  // order <-> (col, row) for the two knitting directions (rows alternate direction)
  cellOf(order, bottomUp) {
    const { cols, rows } = this.chart;
    const band = Math.floor(order / cols);
    const pos = order - band * cols;
    const c = (band % 2 === 0) !== this.flip ? pos : cols - 1 - pos;
    return bottomUp ? [c, rows - 1 - band] : [c, band];
  }

  present(c, r) {
    return this.chart.data[(r * this.chart.cols + c) * 4 + 3] > 0;
  }

  // Where the working yarn is: the stitch being knit, or the one being pulled out.
  frontier() {
    if (!this.chart) return null;
    const total = this.total;
    let order;
    let bottomUp;
    if (this.knit < total || this.bottomUp) {
      order = Math.max(0, Math.min(total - 1, Math.floor(this.knit)));
      bottomUp = this.bottomUp;
    } else {
      order = Math.min(total - 1, Math.floor(this.unravel));
      bottomUp = true;
    }
    // shaped charts have holes: use the last real stitch (or the first one, at the very start)
    let o = order;
    let [c, r] = this.cellOf(o, bottomUp);
    while (o > 0 && !this.present(c, r)) [c, r] = this.cellOf(--o, bottomUp);
    if (!this.present(c, r)) {
      o = order;
      [c, r] = this.cellOf(o, bottomUp);
      while (o < total - 1 && !this.present(c, r)) [c, r] = this.cellOf(++o, bottomUp);
    }
    return {
      x: this.originX + (c + 0.5) * this.cellW,
      y: this.originY + (r + 0.62) * this.cellH,
    };
  }

  render(time = 0) {
    const gl = this.gl;
    const u = this.u;
    if (!this.chart) return;
    gl.useProgram(this.prog);
    if (this.field) this.field.upload(gl, this.dispTex);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.patTex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.dispTex);
    gl.uniform2f(u.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(u.uScale, this.canvas.width / this.cssW);
    gl.uniform2f(u.uGrid, this.chart.cols, this.chart.rows);
    gl.uniform2f(u.uCell, this.cellW, this.cellH);
    gl.uniform2f(u.uOrigin, this.originX, this.originY);
    gl.uniform2f(u.uDispN, this.field ? this.field.nx : 1, this.field ? this.field.ny : 1);
    gl.uniform1f(u.uDispMax, this.field ? this.field.max : 1);
    gl.uniform1f(u.uKnit, Math.min(this.knit, 1e7));
    gl.uniform1f(u.uUnravel, this.unravel);
    gl.uniform1f(u.uBottomUp, this.bottomUp ? 1 : 0);
    gl.uniform1f(u.uFlip, this.flip ? 1 : 0);
    gl.uniform1f(u.uTime, time);
    gl.uniform1f(u.uSway, this.sway);
    gl.uniform1f(u.uVignette, this.vignette);
    gl.uniform1f(u.uGlow, this.glow);
    gl.uniform3f(u.uPtr, this.ptr[0], this.ptr[1], this.ptr[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

// A sheet of damped springs: the fabric's displacement under a cursor or finger.
export class Field {
  constructor() {
    this.max = 46;
    this.nx = 1;
    this.ny = 1;
    this.active = false;
    this.ptr = null;
  }

  resize(w, h) {
    const nx = Math.max(12, Math.min(56, Math.round(w / 26)));
    const ny = Math.max(10, Math.min(64, Math.round(nx * h / w)));
    if (nx === this.nx && ny === this.ny && w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.nx = nx;
    this.ny = ny;
    const n = nx * ny;
    this.dx = new Float32Array(n);
    this.dy = new Float32Array(n);
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.bytes = new Uint8Array(n * 4).fill(128);
    this.dirty = true;
  }

  // pointer in css px; pressed: finger down / mouse button down
  poke(x, y, pressed, now) {
    const p = this.ptr;
    if (p && now - p.t < 120) {
      const dt = Math.max(0.008, (now - p.t) / 1000);
      p.vx = p.vx * 0.5 + ((x - p.x) / dt) * 0.5;
      p.vy = p.vy * 0.5 + ((y - p.y) / dt) * 0.5;
    } else if (p) {
      p.vx = 0;
      p.vy = 0;
    }
    this.ptr = { x, y, t: now, vx: p ? p.vx : 0, vy: p ? p.vy : 0, pressed };
    this.active = true;
  }

  release() {
    if (this.ptr) this.ptr.pressed = false;
    this.ptr = null;
  }

  step(dt) {
    if (!this.active || !this.dx) return false;
    const { nx, ny, dx, dy, vx, vy } = this;
    const sx = this.w / (nx - 1);
    const sy = this.h / (ny - 1);
    const p = this.ptr;
    const R = Math.max(80, Math.min(150, this.w * 0.09));
    const steps = Math.min(4, Math.ceil(dt / (1 / 120)));
    const h = dt / steps;
    let energy = 0;
    for (let s = 0; s < steps; s++) {
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          const k = j * nx + i;
          let fx = -38 * dx[k] - 5.5 * vx[k];
          let fy = -38 * dy[k] - 5.5 * vy[k];
          const l = i > 0 ? k - 1 : k;
          const r = i < nx - 1 ? k + 1 : k;
          const t = j > 0 ? k - nx : k;
          const b = j < ny - 1 ? k + nx : k;
          fx += 220 * ((dx[l] + dx[r] + dx[t] + dx[b]) * 0.25 - dx[k]);
          fy += 220 * ((dy[l] + dy[r] + dy[t] + dy[b]) * 0.25 - dy[k]);
          if (p) {
            const ox = i * sx - p.x;
            const oy = j * sy - p.y;
            const d2 = ox * ox + oy * oy;
            if (d2 < R * R) {
              const wgt = (1 - d2 / (R * R)) ** 2;
              fx += wgt * (p.vx * 0.9 - vx[k]) * 9;
              fy += wgt * (p.vy * 0.9 - vy[k]) * 9;
              if (p.pressed) {
                const d = Math.sqrt(d2) + 1;
                fx += wgt * (ox / d) * 2600;
                fy += wgt * (oy / d) * 2600;
              }
            }
          }
          vx[k] += fx * h;
          vy[k] += fy * h;
        }
      }
      for (let k = 0; k < dx.length; k++) {
        dx[k] += vx[k] * h;
        dy[k] += vy[k] * h;
        const m = Math.hypot(dx[k], dy[k]);
        if (m > this.max) {
          dx[k] *= this.max / m;
          dy[k] *= this.max / m;
        }
      }
    }
    for (let k = 0; k < dx.length; k++) energy += Math.abs(dx[k]) + Math.abs(dy[k]) + Math.abs(vx[k]) * 0.05 + Math.abs(vy[k]) * 0.05;
    if (p) {
      // the pointer's push fades once it stops moving
      p.vx *= 0.82;
      p.vy *= 0.82;
    }
    this.dirty = true;
    if (!p && energy / dx.length < 0.02) {
      dx.fill(0); dy.fill(0); vx.fill(0); vy.fill(0);
      this.active = false;
    }
    return true;
  }

  upload(gl, tex) {
    if (!this.dirty || !this.dx) return;
    const { nx, ny, dx, dy, bytes } = this;
    const sx = this.w / (nx - 1);
    const sy = this.h / (ny - 1);
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        const l = i > 0 ? k - 1 : k;
        const r = i < nx - 1 ? k + 1 : k;
        const t = j > 0 ? k - nx : k;
        const b = j < ny - 1 ? k + nx : k;
        const div = (dx[r] - dx[l]) / (2 * sx) + (dy[b] - dy[t]) / (2 * sy);
        const o = k * 4;
        bytes[o] = 128 + Math.round((dx[k] / this.max) * 127);
        bytes[o + 1] = 128 + Math.round((dy[k] / this.max) * 127);
        bytes[o + 2] = 128 + Math.round(Math.max(-1, Math.min(1, div * 2.5)) * 127);
        bytes[o + 3] = 255;
      }
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, nx, ny, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    this.dirty = false;
  }
}
