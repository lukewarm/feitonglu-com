#!/usr/bin/env node
// Screenshots of the site at chosen scroll positions, using headless Chrome over the DevTools
// protocol (no dependencies; needs Node 22+ for the built-in WebSocket).
//
//   node tools/shoot.mjs --url http://localhost:8765/ --out /tmp/shots --size 1440x900 \
//     --at 0,0.6v,1v,#beijing,end [--dpr 1] [--mobile] [--wait 2600] [--settle 900] [--name desk]
//
// --at takes pixels, multiples of the viewport height ("1.5v"), "#id" (element top) or "end".
// --reduced emulates prefers-reduced-motion; --nowebgl starts Chrome with WebGL disabled.
// --drag x1,y1,x2,y2 holds the mouse down and drags before each capture (captured mid-drag);
// --click x,y clicks before each capture.
// Console messages and page errors are printed, so it doubles as a smoke test.

import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const opt = (name, def) => {
  const i = argv.indexOf(`--${name}`);
  if (i < 0) return def;
  const v = argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
};

const url = opt('url', 'http://localhost:8765/');
const out = opt('out', 'shots');
const [width, height] = String(opt('size', '1440x900')).split('x').map(Number);
const dpr = Number(opt('dpr', 1));
const mobile = Boolean(opt('mobile', false));
const wait = Number(opt('wait', 2600));
const settle = Number(opt('settle', 900));
const name = opt('name', mobile ? 'mobile' : 'desktop');
const positions = String(opt('at', '0')).split(',');
const evalExpr = opt('eval', null);
const drag = opt('drag', null) && String(opt('drag')).split(',').map(Number);
const click = opt('click', null) && String(opt('click')).split(',').map(Number);
const reducedMotion = Boolean(opt('reduced', false));
const noWebgl = Boolean(opt('nowebgl', false));
const chromePath = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

mkdirSync(out, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), 'shoot-'));
const port = 9300 + Math.floor(Math.random() * 600);
const chrome = spawn(chromePath, [
  '--headless=new',
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--hide-scrollbars',
  '--mute-audio',
  '--enable-unsafe-swiftshader',
  `--window-size=${width},${height}`,
  ...(noWebgl ? ['--disable-webgl', '--disable-3d-apis'] : []),
  'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function target() {
  for (let i = 0; i < 100; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(100);
  }
  throw new Error('Chrome did not start');
}

const ws = new WebSocket(await target());
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let seq = 0;
const pending = new Map();
const waiters = [];
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message));
    else resolve(msg.result);
    return;
  }
  if (msg.method === 'Runtime.consoleAPICalled') {
    const text = msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
    console.log(`[console.${msg.params.type}] ${text}`);
  } else if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails;
    console.log(`[page error] ${d.exception?.description ?? d.text} (${d.url ?? ''}:${d.lineNumber})`);
  } else if (msg.method === 'Log.entryAdded') {
    const e = msg.params.entry;
    if (e.level === 'error' || e.level === 'warning') console.log(`[${e.level}] ${e.text} ${e.url ?? ''}`);
  }
  for (const w of waiters.splice(0)) if (w.method === msg.method) w.resolve(msg.params);
  else waiters.push(w);
});
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
const once = (method) => new Promise((resolve) => waiters.push({ method, resolve }));
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile });
  if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  if (reducedMotion) {
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  }
  const loaded = once('Page.loadEventFired');
  await send('Page.navigate', { url });
  await loaded;
  await sleep(wait);
  if (evalExpr) console.log('eval:', JSON.stringify(await evaluate(evalExpr)));
  let n = 0;
  for (const at of positions) {
    const y = await evaluate(`(() => {
      const v = ${JSON.stringify(at)};
      const max = document.documentElement.scrollHeight - innerHeight;
      let y;
      if (v === 'end') y = max;
      else if (v.startsWith('#')) y = document.querySelector(v).getBoundingClientRect().top + scrollY;
      else if (v.endsWith('v')) y = parseFloat(v) * innerHeight;
      else y = parseFloat(v);
      window.scrollTo({ top: y, behavior: 'instant' });
      return Math.round(scrollY);
    })()`);
    const mouse = (type, x, y, extra = {}) =>
      send('Input.dispatchMouseEvent', { type, x, y, button: 'left', pointerType: 'mouse', ...extra });
    if (click) {
      await mouse('mouseMoved', click[0], click[1]);
      await mouse('mousePressed', click[0], click[1], { clickCount: 1, buttons: 1 });
      await mouse('mouseReleased', click[0], click[1], { clickCount: 1 });
    }
    if (drag) {
      const [x1, y1, x2, y2] = drag;
      await mouse('mouseMoved', x1, y1);
      await mouse('mousePressed', x1, y1, { clickCount: 1, buttons: 1 });
      for (let i = 1; i <= 14; i++) {
        await mouse('mouseMoved', x1 + ((x2 - x1) * i) / 14, y1 + ((y2 - y1) * i) / 14, { buttons: 1 });
        await sleep(16);
      }
    }
    await sleep(settle);
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    if (drag) await mouse('mouseReleased', drag[2], drag[3], { clickCount: 1 });
    const file = join(out, `${name}-${String(n++).padStart(2, '0')}-${String(at).replace(/[^a-z0-9.]/gi, '')}.png`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    console.log(`${file}  (scrollY ${y})`);
  }
} finally {
  ws.close();
  chrome.kill();
  await sleep(200);
  rmSync(profile, { recursive: true, force: true });
}
