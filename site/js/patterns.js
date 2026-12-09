// Stitch charts for the knit renderer (knit.js).
// A chart is { cols, rows, data }: one RGBA texel per stitch, row-major from the top row.
// RGB is the yarn colour; A is the stitch type (KNIT, PURL, or NONE for "no stitch here").

export const KNIT = 255;
export const PURL = 128;
export const NONE = 0;

export const RED = [206, 38, 50];
export const CREAM = [244, 232, 212];

// A bold knitted alphabet with two-stitch stems: only the letters the site needs.
const GLYPHS = {
  F: ['######', '##....', '##....', '##....', '#####.', '##....', '##....', '##....', '##....'],
  E: ['######', '##....', '##....', '##....', '#####.', '##....', '##....', '##....', '######'],
  I: ['##', '##', '##', '##', '##', '##', '##', '##', '##'],
  T: ['######', '..##..', '..##..', '..##..', '..##..', '..##..', '..##..', '..##..', '..##..'],
  O: ['.####.', '##..##', '##..##', '##..##', '##..##', '##..##', '##..##', '##..##', '.####.'],
  N: ['##...##', '###..##', '###..##', '##.#.##', '##.#.##', '##.#.##', '##..###', '##..###', '##...##'],
  G: ['.####.', '##..##', '##....', '##....', '##.###', '##..##', '##..##', '##..##', '.####.'],
  L: ['##....', '##....', '##....', '##....', '##....', '##....', '##....', '##....', '######'],
  U: ['##..##', '##..##', '##..##', '##..##', '##..##', '##..##', '##..##', '##..##', '.####.'],
};
const GLYPH_ROWS = 9;
const LETTER_GAP = 2;
const LINE_GAP = 3;

const SMALL_HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
const HEART = [
  '.##...##.',
  '####.####',
  '#########',
  '#########',
  '.#######.',
  '..#####..',
  '...###...',
  '....#....',
];

function chart(cols, rows) {
  return { cols, rows, data: new Uint8Array(cols * rows * 4) };
}

function put(ch, c, r, rgb, type = KNIT) {
  if (c < 0 || r < 0 || c >= ch.cols || r >= ch.rows) return;
  const i = (r * ch.cols + c) * 4;
  ch.data[i] = rgb[0];
  ch.data[i + 1] = rgb[1];
  ch.data[i + 2] = rgb[2];
  ch.data[i + 3] = type;
}

function stamp(ch, art, c0, r0, rgb) {
  art.forEach((line, r) => {
    for (let c = 0; c < line.length; c++) if (line[c] === '#') put(ch, c0 + c, r0 + r, rgb);
  });
}

function lineWidth(text) {
  let w = 0;
  for (const letter of text) w += GLYPHS[letter][0].length + LETTER_GAP;
  return w - LETTER_GAP;
}

// The name is knit on two lines in landscape and three (by syllable) in portrait.
export function nameLines(aspect) {
  return aspect < 0.9 ? ['FEI', 'TONG', 'LU'] : ['FEITONG', 'LU'];
}

export function nameBlock(lines) {
  return {
    cols: Math.max(...lines.map(lineWidth)),
    rows: lines.length * GLYPH_ROWS + (lines.length - 1) * LINE_GAP,
  };
}

// The hero: a red sweater front with the name in cream, a band of hearts and a ribbed hem.
// left: chart column at the screen's left edge; visCols/visRows: stitches on screen; below:
// how much of the bottom row hangs below the screen (the chart's top row may be cut off).
export function heroChart(cols, rows, { lines, left, visCols, visRows, below }) {
  const ch = chart(cols, rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) put(ch, c, r, RED);

  // K2P2 rib along the hem
  const rib = Math.max(4, Math.min(7, Math.round(visRows * 0.075)));
  for (let r = rows - rib; r < rows; r++) {
    for (let c = 0; c < cols; c++) if (c % 4 >= 2) put(ch, c, r, RED, PURL);
  }

  // stripe, hearts, stripe
  const stripeLow = rows - rib - 2;
  const heartsTop = stripeLow - 1 - SMALL_HEART.length;
  const stripeHigh = heartsTop - 2;
  for (let c = 0; c < cols; c++) {
    put(ch, c, stripeLow, CREAM);
    put(ch, c, stripeHigh, CREAM);
  }
  const period = 11;
  const count = Math.floor((visCols + 4) / period);
  const first = Math.round(left + (visCols - (count - 1) * period - SMALL_HEART[0].length) / 2);
  for (let c0 = first - period * 2; c0 < cols; c0 += period) stamp(ch, SMALL_HEART, c0, heartsTop, CREAM);

  // the name, centred in the space above the heart band
  const block = nameBlock(lines);
  const firstVisible = Math.ceil(rows - below - visRows);
  const room = stripeHigh - 1 - firstVisible;
  const r0 = firstVisible + Math.max(1, Math.round((room - block.rows) * 0.5));
  lines.forEach((text, i) => {
    let c = Math.round(left + (visCols - lineWidth(text)) / 2);
    const r = r0 + i * (GLYPH_ROWS + LINE_GAP);
    for (const letter of text) {
      stamp(ch, GLYPHS[letter], c, r, CREAM);
      c += GLYPHS[letter][0].length + LETTER_GAP;
    }
  });
  return ch;
}

// The finale: a tiny sweater with a heart on the chest, ribbed hem, cuffs and neckband.
export const SWEATER = { cols: 46, rows: 40, castOnCol: 12 };

export function sweaterChart() {
  const { cols, rows } = SWEATER;
  const ch = chart(cols, rows);
  const cx = (cols - 1) / 2;
  const bodyL = 12;
  const bodyR = cols - 1 - bodyL;
  const shoulder = 5;
  const hem = rows - 5;
  const sleeveReach = bodyL - 1;

  const inBody = (c, r) => c >= bodyL && c <= bodyR && r >= shoulder;
  const ellipse = (c, r, rx, ry) => ((c - cx) / rx) ** 2 + ((r - (shoulder - 2)) / ry) ** 2 < 1;
  const sleeveT = (c) => (c < bodyL ? bodyL - c : c > bodyR ? c - bodyR : 0) / sleeveReach;
  const inSleeve = (c, r) => {
    const t = sleeveT(c);
    if (t <= 0 || t > 1) return false;
    return r >= shoulder + 1 + t * 5.5 && r <= shoulder + 14 - t * 2.5;
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const body = inBody(c, r) && !ellipse(c, r, 6.3, 6.5);
      const sleeve = inSleeve(c, r);
      if (!body && !sleeve) continue;
      let type = KNIT;
      if (body && r >= hem) type = c % 4 >= 2 ? PURL : KNIT;
      if (body && ellipse(c, r, 8.1, 8.4)) type = c % 2 ? PURL : KNIT;
      if (sleeve && sleeveT(c) > 0.8) type = c % 2 ? PURL : KNIT;
      put(ch, c, r, RED, type);
    }
  }
  stamp(ch, HEART, Math.round(cx - 4), shoulder + 11, CREAM);
  return ch;
}
