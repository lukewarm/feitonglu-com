// feitonglu.com: wires the knitted hero, the red thread and the finale sweater to scrolling.

import { KnitFabric, Field, ASPECT } from './knit.js';
import { heroChart, sweaterChart, NAME_LINES, nameBlock, SWEATER } from './patterns.js';
import { Thread } from './thread.js';

const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;

const heroEl = document.querySelector('.hero');
const sticky = document.querySelector('.hero__sticky');
const heroCanvas = document.querySelector('.hero__knit');
const sweaterCanvas = document.querySelector('.sweater');
const sweaterStage = document.querySelector('.stage--sweater');
const story = document.getElementById('story');
const thread = new Thread(document.querySelector('.thread'), { reduced });
const field = new Field();

// ?hq keeps the hero at full resolution (used when capturing the social preview image)
const adaptive = !new URLSearchParams(location.search).has('hq');

let hero = null;
let sweater = null;
try {
  hero = new KnitFabric(heroCanvas, { vignette: 0.5, sway: reduced || coarse ? 0 : 1, maxScale: adaptive ? 1.5 : 2 });
  hero.attachField(field);
  // the finale is cast on at the hem's right corner, where the yarn arrives
  sweater = new KnitFabric(sweaterCanvas, { bottomUp: true, flip: true, maxScale: 2 });
  sweater.setChart(sweaterChart());
  root.classList.add('webgl');
} catch (err) {
  console.warn('The knitting needs WebGL:', err);
  hero = null;
  sweater = null;
  root.classList.add('no-webgl');
}

// Links into the old site (feitonglu.com/#/aboutme etc.) land on the matching chapter.
const OLD_ROUTES = { '#/home': '#home', '#/aboutme': '#beijing', '#/external-portfolio': '#new-york', '#/contact': '#contact' };
let jumpTo = OLD_ROUTES[location.hash] || null;
if (jumpTo) history.replaceState(null, '', jumpTo === '#home' ? location.pathname : jumpTo);

const S = {
  vw: 0,
  vh: 0,
  zone: 1,
  intro: false,
  introStart: 0,
  knitT0: 0,
  knitT1: 1,
  sweaterBox: null,
  lastU: -1,
  sweaterKnit: -1,
  glowStart: -1,
};

const perf = { n: 0, sum: 0 };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOut = (t) => 1 - (1 - t) ** 3;

function docBox(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height };
}

function layoutHero() {
  const W = sticky.clientWidth;
  const H = sticky.clientHeight;
  const lines = NAME_LINES;
  const block = nameBlock(lines);
  // the name spans most of a narrow screen, easing to about two thirds of a wide one
  let cell = (W * clamp(1.14 - 0.43 * (W / H), 0.62, 0.88)) / block.cols;
  cell = Math.min(cell, (H * 0.5) / (block.rows * ASPECT));
  cell = clamp(cell, 5, 30);
  const cellH = cell * ASPECT;
  const visCols = W / cell;
  const visRows = H / cellH;
  // let the fabric overhang the edges a little, so it never shows a seam when it sways
  const left = 0.5;
  const below = 0.3;
  const cols = Math.ceil(left + visCols) + 1;
  const rows = Math.ceil(visRows + below) + 1;
  // a hem deep enough to hold the scroll hint, however small the stitches get
  const rib = clamp(Math.round(Math.max(visRows * 0.075, 66 / cellH)), 4, 16);
  hero.setChart(heroChart(cols, rows, { lines, left, visCols, visRows, below, rib }));
  hero.layout(W, H, cell, -left * cell, H + below * cellH - rows * cellH);
  S.zone = Math.max(1, heroEl.offsetHeight - sticky.offsetHeight);
  S.lastU = -1;
}

function layoutSweater() {
  const w = sweaterCanvas.parentElement.clientWidth;
  const cell = w / SWEATER.cols;
  const h = SWEATER.rows * cell * ASPECT;
  sweaterCanvas.style.width = `${w}px`;
  sweaterCanvas.style.height = `${h}px`;
  sweater.layout(w, h, cell, 0, 0);
  S.sweaterKnit = -1;
}

function buildThread() {
  const start = [S.vw * 0.5, docBox(story).y + 2];
  const sectionTop = (el) => docBox(el.closest('section')).y;
  const singleColumn = S.vw <= 760;
  const stages = [...document.querySelectorAll('[data-draw]')].map((el) => ({
    kind: el.dataset.draw,
    loop: singleColumn ? 0 : Number(el.dataset.loop || 0),
    lane: el.dataset.lane || (singleColumn ? 'left' : null),
    gapY: sectionTop(el),
    ...docBox(el),
  }));
  let at;
  if (sweater) {
    const b = docBox(sweaterCanvas);
    S.sweaterBox = b;
    at = [b.x + sweater.cellW * (SWEATER.cols - SWEATER.castOnCol) + 16, b.y + b.h - sweater.cellH * 0.6];
  } else {
    const b = docBox(sweaterStage);
    at = [b.x + b.w * 0.3, b.y + b.h * 0.85];
  }
  // lanes: the strands between pictures run down the page margins, clear of the text
  const look = document.querySelector('.look');
  const lr = look.getBoundingClientRect();
  const pad = parseFloat(getComputedStyle(look).paddingLeft) || 20;
  const lanes = { left: lr.left + pad * 0.45, right: lr.right - pad * 0.45 };
  const end = { at, lane: 'right', gapY: sectionTop(sweaterStage) };
  thread.build(start, stages, end, { width: S.vw, lanes });
  const fb = S.sweaterBox || docBox(sweaterStage);
  S.knitT0 = fb.y - S.vh * 0.74;
  S.knitT1 = Math.max(S.knitT0 + 260, fb.y + fb.h * 0.7 - S.vh * 0.45);
  thread.timeline(S.vh, S.knitT0);
}

function layout() {
  S.vw = root.clientWidth;
  S.vh = window.innerHeight;
  thread.resize(window.innerWidth, S.vh);
  if (hero) layoutHero();
  if (sweater) layoutSweater();
  buildThread();
}

function frame(now) {
  const dt = clamp((now - (frame.last || now)) / 1000, 0.001, 0.05);
  frame.last = now;
  const y = window.scrollY;

  let anchor = null;
  if (hero) {
    const top = sticky.getBoundingClientRect().top;
    const visible = top + sticky.offsetHeight > 0;
    const u = reduced ? 0 : clamp(y / S.zone);
    if (S.intro && (now - S.introStart > 2100 || y > 30)) {
      S.intro = false;
      root.classList.add('knit-done');
    }
    hero.knit = S.intro ? easeOut(clamp((now - S.introStart) / 2100)) * hero.total : 1e9;
    hero.unravel = u * hero.total;
    if (u !== S.lastU) root.style.setProperty('--u', u.toFixed(4));
    const moving = field.step(dt);
    if (visible && (S.intro || moving || hero.sway || u !== S.lastU)) {
      hero.render(now / 1000);
      // a slow device gets a softer, cheaper hero rather than a choppy one
      perf.sum += dt;
      if (++perf.n >= 45) {
        if (adaptive && perf.sum / perf.n > 0.03 && hero.quality > 0.6) hero.setQuality(Math.max(0.6, hero.quality * 0.8));
        perf.n = 0;
        perf.sum = 0;
      }
    }
    S.lastU = u;
    const f = hero.frontier();
    if (f) anchor = [f.x, y + top + f.y];
  }

  let tip = null;
  if (sweater && S.sweaterBox) {
    const b = S.sweaterBox;
    const k = reduced ? 1 : clamp((y - S.knitT0) / (S.knitT1 - S.knitT0));
    const knit = k * sweater.total;
    let glowing = false;
    if (S.glowStart >= 0) {
      const t = (now - S.glowStart) / 1000;
      sweater.glow = 0.55 * Math.exp(-(((t - 0.12) / 0.07) ** 2)) + 0.4 * Math.exp(-(((t - 0.42) / 0.08) ** 2));
      glowing = t < 0.8;
      if (!glowing) {
        S.glowStart = -1;
        sweater.glow = 0;
      }
    }
    const onScreen = b.y < y + S.vh && b.y + b.h > y;
    if (onScreen && (knit !== S.sweaterKnit || glowing)) {
      sweater.knit = knit;
      sweater.render(now / 1000);
      S.sweaterKnit = knit;
    }
    sweater.knit = knit;
    if (k > 0) {
      const f = sweater.frontier();
      tip = [b.x + f.x, b.y + f.y];
    }
  }

  thread.draw(y, anchor, tip, dt);
  requestAnimationFrame(frame);
}

// The hero fabric stretches under the cursor, or under a finger without blocking scrolling.
function heroPoint(cx, cy) {
  const r = heroCanvas.getBoundingClientRect();
  return [cx - r.left, cy - r.top];
}
if (hero) {
  const mouse = (e, pressed) => {
    if (e.pointerType !== 'mouse') return;
    const [x, y] = heroPoint(e.clientX, e.clientY);
    field.poke(x, y, pressed, performance.now());
    hero.ptr = [x, y, 1];
  };
  sticky.addEventListener('pointermove', (e) => mouse(e, e.buttons > 0));
  sticky.addEventListener('pointerdown', (e) => mouse(e, true));
  sticky.addEventListener('pointerup', (e) => mouse(e, false));
  sticky.addEventListener('pointerleave', () => {
    field.release();
    hero.ptr = [-1e4, -1e4, 0];
  });
  const touch = (e, pressed) => {
    const t = e.touches[0];
    if (!t) return;
    const [x, y] = heroPoint(t.clientX, t.clientY);
    field.poke(x, y, pressed, performance.now());
  };
  sticky.addEventListener('touchstart', (e) => touch(e, true), { passive: true });
  sticky.addEventListener('touchmove', (e) => touch(e, false), { passive: true });
  sticky.addEventListener('touchend', () => field.release(), { passive: true });
}

if (sweater) {
  sweaterCanvas.addEventListener('click', () => {
    S.glowStart = performance.now();
  });
}

// If the GPU drops the WebGL context (it happens on phones), fall back to the CSS hero.
for (const c of [heroCanvas, sweaterCanvas]) {
  c.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (!hero && !sweater) return;
    hero = null;
    sweater = null;
    S.sweaterBox = null;
    root.classList.remove('webgl');
    root.classList.add('no-webgl');
    layout();
  });
}

// Email address, assembled here so it isn't sitting in the HTML for scrapers.
for (const a of document.querySelectorAll('a[data-user]')) {
  const addr = `${a.dataset.user}@${a.dataset.host}`;
  a.href = `mailto:${addr}`;
  const out = a.querySelector('[data-addr]');
  if (out) out.textContent = addr;
}

document.querySelector('.reknit')?.addEventListener('click', (e) => {
  e.preventDefault();
  window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
});

const io = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      if (e.isIntersecting) {
        e.target.classList.add('in');
        io.unobserve(e.target);
      }
    }
  },
  { rootMargin: '0px 0px -10% 0px' },
);
document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

let resizeTimer = 0;
let lastWidth = root.clientWidth;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (root.clientWidth !== lastWidth) {
      lastWidth = root.clientWidth;
      layout();
    } else {
      // mobile toolbars showing/hiding: only the viewport height changed
      S.vh = window.innerHeight;
      thread.resize(window.innerWidth, S.vh);
      buildThread();
    }
  }, 120);
});
let roTimer = 0;
new ResizeObserver(() => {
  clearTimeout(roTimer);
  roTimer = setTimeout(buildThread, 150);
}).observe(story);

layout();
if (jumpTo && jumpTo !== '#home') document.querySelector(jumpTo)?.scrollIntoView();
S.intro = Boolean(hero) && !reduced && window.scrollY < 30;
S.introStart = performance.now() + 300;
if (!S.intro) root.classList.add('knit-done');
document.fonts?.ready.then(() => {
  layout();
});
requestAnimationFrame(frame);
