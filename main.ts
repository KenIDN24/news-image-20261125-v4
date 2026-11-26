// THE DAILY WORLD — Wednesday 25 November 2026.
// A one-page newspaper front page, rendered by a pure Node stdlib program:
// own PNG encoder, own 5x7 bitmap font, no network, no randomness,
// deterministic (two runs produce byte-identical output).
// Writes entry.png (1024x1024) to MAKEFUN_OUTPUT_DIR or /output.

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------- PNG ----
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function pngChunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, 'ascii'), data])), 0);
  crc.copy(out, 8 + data.length);
  return out;
}

function encodePNG(width, height, rgb) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 3)] = 0; // filter: none
    rgb.copy(raw, y * (1 + width * 3) + 1, y * width * 3, (y + 1) * width * 3);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------ bitmap font --
// 5x7 glyphs, each row a 5-bit mask (bit 4 = leftmost pixel).
const FONT = {
  A: [0x0E, 0x11, 0x11, 0x1F, 0x11, 0x11, 0x11],
  B: [0x1E, 0x11, 0x11, 0x1E, 0x11, 0x11, 0x1E],
  C: [0x0E, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0E],
  D: [0x1E, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1E],
  E: [0x1F, 0x10, 0x10, 0x1E, 0x10, 0x10, 0x1F],
  F: [0x1F, 0x10, 0x10, 0x1E, 0x10, 0x10, 0x10],
  G: [0x0E, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0F],
  H: [0x11, 0x11, 0x11, 0x1F, 0x11, 0x11, 0x11],
  I: [0x0E, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0E],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0C],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1F],
  M: [0x11, 0x1B, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0E, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0E],
  P: [0x1E, 0x11, 0x11, 0x1E, 0x10, 0x10, 0x10],
  Q: [0x0E, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0D],
  R: [0x1E, 0x11, 0x11, 0x1E, 0x14, 0x12, 0x11],
  S: [0x0F, 0x10, 0x10, 0x0E, 0x01, 0x01, 0x1E],
  T: [0x1F, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0E],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0A, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x15, 0x0A],
  X: [0x11, 0x11, 0x0A, 0x04, 0x0A, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0A, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1F, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1F],
  '0': [0x0E, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0E],
  '1': [0x04, 0x0C, 0x04, 0x04, 0x04, 0x04, 0x0E],
  '2': [0x0E, 0x11, 0x01, 0x06, 0x08, 0x10, 0x1F],
  '3': [0x1F, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0E],
  '4': [0x02, 0x06, 0x0A, 0x12, 0x1F, 0x02, 0x02],
  '5': [0x1F, 0x10, 0x1E, 0x01, 0x01, 0x11, 0x0E],
  '6': [0x06, 0x08, 0x10, 0x1E, 0x11, 0x11, 0x0E],
  '7': [0x1F, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  '8': [0x0E, 0x11, 0x11, 0x0E, 0x11, 0x11, 0x0E],
  '9': [0x0E, 0x11, 0x11, 0x0F, 0x01, 0x02, 0x0C],
  ' ': [0, 0, 0, 0, 0, 0, 0],
  '.': [0, 0, 0, 0, 0, 0x0C, 0x0C],
  ',': [0, 0, 0, 0, 0x0C, 0x04, 0x08],
  ':': [0, 0x0C, 0x0C, 0, 0x0C, 0x0C, 0],
  ';': [0, 0x0C, 0x0C, 0, 0x0C, 0x04, 0x08],
  '-': [0, 0, 0, 0x0E, 0, 0, 0],
  '\u2014': [0, 0, 0, 0x1F, 0, 0, 0],
  '(': [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ')': [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  '/': [0x01, 0x02, 0x02, 0x04, 0x08, 0x08, 0x10],
  "'": [0x04, 0x04, 0x08, 0, 0, 0, 0],
  '\u2019': [0x04, 0x04, 0x08, 0, 0, 0, 0],
  '"': [0x0A, 0x0A, 0, 0, 0, 0, 0],
  '%': [0x19, 0x1A, 0x02, 0x04, 0x08, 0x0B, 0x13],
  '+': [0, 0x04, 0x04, 0x0E, 0x04, 0x04, 0],
  '=': [0, 0, 0x1F, 0, 0x1F, 0, 0],
  '?': [0x0E, 0x11, 0x01, 0x02, 0x04, 0, 0x04],
  '!': [0x04, 0x04, 0x04, 0x04, 0x04, 0, 0x04],
  '&': [0x0C, 0x12, 0x14, 0x08, 0x15, 0x12, 0x0D],
};

function glyphFor(ch) {
  const g = FONT[ch];
  if (!g) throw new Error('no glyph for character: ' + JSON.stringify(ch));
  return g;
}

// --------------------------------------------------------------- canvas ----
const PAPER = [247, 242, 231];
const INK = [17, 17, 17];
const RED_PANEL = [110, 27, 27];

const px = Buffer.alloc(W * H * 3);
function fillAll(color) {
  for (let i = 0; i < W * H; i++) {
    px[i * 3] = color[0]; px[i * 3 + 1] = color[1]; px[i * 3 + 2] = color[2];
  }
}
function fillRect(x, y, w, h, color) {
  const x0 = Math.max(0, x), y0 = Math.max(0, y);
  const x1 = Math.min(W, x + w), y1 = Math.min(H, y + h);
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      const i = (yy * W + xx) * 3;
      px[i] = color[0]; px[i + 1] = color[1]; px[i + 2] = color[2];
    }
  }
}
function hline(x, y, w, thick, color) { fillRect(x, y, w, thick, color); }

// One text cell is 6 units wide (5 glyph + 1 gap) and 7 units tall.
function textWidth(str, scale) {
  return str.length * 6 * scale - scale;
}
function drawText(x, y, str, scale, color) {
  const s = str.toUpperCase();
  let cx = x;
  for (const ch of s) {
    const g = glyphFor(ch);
    for (let row = 0; row < 7; row++) {
      const bits = g[row];
      for (let col = 0; col < 5; col++) {
        if (bits & (1 << (4 - col))) {
          fillRect(cx + col * scale, y + row * scale, scale, scale, color);
        }
      }
    }
    cx += 6 * scale;
  }
}
function drawTextCentered(cx, y, str, scale, color) {
  drawText(cx - Math.floor(textWidth(str, scale) / 2), y, str, scale, color);
}

// ---------------------------------------------------------------- data -----
// All 28 stories verified first-reported Wednesday 25 November 2026.
// Lead + 27 index headlines, each at most 6 words, grouped in 8 regions.
const LEAD_HEADLINE_1 = 'LEAKED DATA: NEARLY';
const LEAD_HEADLINE_2 = '500,000 RUSSIAN WAR DEAD';
const LEAD_DECK = [
  'ROSSTAT FIGURES SHOW 490,000 CONFIRMED DEAD',
  'BY SEPTEMBER; MORE THAN 700,000 INCLUDING',
  'THE MISSING. FIRST REPORTED BY BBC RUSSIAN,',
  '25 NOVEMBER 2026.',
];

const REGIONS = [
  { name: 'WORLD', color: [192, 57, 43], headlines: [
    'Putin vows refinery-strike revenge',
    'NATO eyes space shield vs satellites',
    '34 nations condemn Russia riot agent',
    'Trump tariffs hit 14 partners',
    'Zelenskiy confirms Gulf ship strike',
  ]},
  { name: 'MIDDLE EAST', color: [211, 84, 0], headlines: [
    "Houthis hit Riyadh's tallest tower",
    'Three tankers hit mines in Hormuz',
    'Israeli strike kills Hamas chief',
    'Strike kills second Hamas chief',
    'Houthis claim Ras Tanura strike',
    'Lebanon opens second airport at Kleiat',
    'IS attack kills two Syrian officers',
  ]},
  { name: 'ASIA', color: [31, 58, 95], headlines: [
    'First Pakistani astronaut lifts off',
    'Huawei guilty of trade-secret theft',
    'Bangladesh raises garment wage 36%',
  ]},
  { name: 'AFRICA', color: [30, 132, 73], headlines: [
    'Sudan drone strikes kill 19',
    'Ramaphosa wins Phala Phala case',
    'Kenyan cult leader convicted',
  ]},
  { name: 'AMERICAS', color: [91, 127, 166], headlines: [
    'Giuliani receives Medal of Freedom',
    'Birthright order blocked by judge',
    'Colombia hostages freed in Cartagena',
  ]},
  { name: 'EUROPE', color: [125, 60, 152], headlines: [
    'COP31 collapses in Antalya',
    'Murmansk governor held in custody',
    'Ukraine sinks Russian corvette',
    'Ukraine hits Savasleyka air base',
  ]},
  { name: 'SPORT', color: [20, 143, 119], headlines: [
    'Bellingham stunner sinks PSV',
  ]},
  { name: 'TECH', color: [230, 126, 34], headlines: [
    'Hera releases Dimorphos crater images',
  ]},
];

// Left column holds the first 3 regions, right column the other 5.
const LEFT_REGIONS = REGIONS.slice(0, 3);
const RIGHT_REGIONS = REGIONS.slice(3);

// ------------------------------------------------------- layout + guards ---
const M = 24;                 // page margin
const COL_W = 470;            // index column width
const INDEX_SCALE = 2;        // index glyph cap height = 7 * 2 = 14 px
const INDEX_LINE = 22;        // index line pitch (14 px glyph + 8 px air)
const LABEL_PITCH = 26;       // region header pitch (label + rule + gap)
const INDEX_TOP = 528;
const INDEX_BOTTOM = 950;     // footer rule sits here
const BULLET = 16;            // bullet square + gap before headline text

function checkHeadline(h, colW) {
  const words = h.trim().split(/\s+/);
  if (words.length > 6) throw new Error('headline over 6 words: ' + h);
  if (words.length < 2) throw new Error('headline too short: ' + h);
  const w = textWidth(h, INDEX_SCALE);
  if (w > colW - BULLET) {
    throw new Error('headline overflows column (' + w + ' > ' + (colW - BULLET) + '): ' + h);
  }
}

function columnHeight(regions) {
  let h = 0;
  for (const r of regions) {
    if (r.headlines.length < 1) throw new Error('empty region: ' + r.name);
    h += LABEL_PITCH + r.headlines.length * INDEX_LINE;
  }
  return h;
}

function render() {
  fillAll(PAPER);

  // ---- masthead ----
  drawTextCentered(512, 16, 'THE DAILY WORLD', 8, INK);
  hline(M, 100, W - 2 * M, 3, INK);

  // ---- date banner ----
  fillRect(M, 112, W - 2 * M, 56, INK);
  drawTextCentered(512, 126, 'WEDNESDAY, 25 NOVEMBER 2026', 4, [255, 255, 255]);

  // ---- lead panel ----
  fillRect(M, 180, W - 2 * M, 272, PAPER);
  // border (2 px)
  hline(M, 180, W - 2 * M, 2, INK);
  hline(M, 450, W - 2 * M, 2, INK);
  fillRect(M, 180, 2, 272, INK);
  fillRect(W - M - 2, 180, 2, 272, INK);
  // red fact box, left third
  fillRect(M + 2, 182, 318, 268, RED_PANEL);
  drawText(M + 20, 200, '490,000', 6, [255, 255, 255]);
  drawText(M + 20, 250, 'CONFIRMED DEAD', 2, [255, 255, 255]);
  // ascending bar chart on the red box, white baseline
  const barCols = [[138, 138, 138], [200, 200, 200], [230, 126, 34], [241, 196, 15]];
  const barH = [50, 82, 114, 146];
  const baseY = 430;
  for (let i = 0; i < 4; i++) {
    const bx = M + 20 + i * 70;
    fillRect(bx, baseY - barH[i], 56, barH[i], barCols[i]);
  }
  hline(M + 16, baseY, 288, 3, [255, 255, 255]);
  // lead text, right of the red box
  const LX = 364;
  drawText(LX, 196, 'WORLD \u2014 LEAD', 2, [192, 57, 43]);
  drawText(LX, 226, LEAD_HEADLINE_1, 5, INK);
  drawText(LX, 268, LEAD_HEADLINE_2, 4, INK);
  LEAD_DECK.forEach((line, i) => drawText(LX, 326 + i * 24, line, 2, INK));

  // ---- section header ----
  drawText(M, 468, 'THE DAY IN BRIEF', 4, INK);
  const kicker = '27 MORE STORIES';
  drawText(W - M - textWidth(kicker, 3), 474, kicker, 3, INK);
  hline(M, 512, W - 2 * M, 2, INK);

  // ---- guards: legibility + balance, before any index ink ----
  const totalHeadlines = REGIONS.reduce((n, r) => n + r.headlines.length, 0);
  if (totalHeadlines !== 27) throw new Error('expected 27 index headlines, got ' + totalHeadlines);
  if (REGIONS.length !== 8) throw new Error('expected 8 regions, got ' + REGIONS.length);
  for (const r of REGIONS) for (const h of r.headlines) checkHeadline(h, COL_W);
  const leftH = columnHeight(LEFT_REGIONS);
  const rightH = columnHeight(RIGHT_REGIONS);
  if (INDEX_TOP + leftH > INDEX_BOTTOM) {
    throw new Error('left column overflows index area: ' + (INDEX_TOP + leftH));
  }
  if (INDEX_TOP + rightH > INDEX_BOTTOM) {
    throw new Error('right column overflows index area: ' + (INDEX_TOP + rightH));
  }

  // ---- index columns ----
  function drawColumn(x, regions) {
    let y = INDEX_TOP;
    for (const r of regions) {
      drawText(x, y, r.name, 2, r.color);
      hline(x, y + 18, COL_W, 2, r.color);
      y += LABEL_PITCH;
      for (const h of r.headlines) {
        fillRect(x, y + 3, 8, 8, r.color);
        drawText(x + BULLET, y, h, INDEX_SCALE, INK);
        y += INDEX_LINE;
      }
    }
    return y;
  }
  drawColumn(M, LEFT_REGIONS);
  drawColumn(530, RIGHT_REGIONS);

  // ---- footer ----
  hline(M, INDEX_BOTTOM, W - 2 * M, 2, INK);
  drawTextCentered(
    512, 962,
    'ALL 28 STORIES ABOVE WERE FIRST REPORTED ON WEDNESDAY 25 NOVEMBER 2026.',
    2, INK);
}

// ----------------------------------------------------------------- main ----
function main() {
  render();
  const png = encodePNG(W, H, px);
  if (png.length > 1024 * 1024) throw new Error('PNG over 1 MiB: ' + png.length);
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'entry.png');
  fs.writeFileSync(outPath, png);
  console.log('wrote ' + outPath + ' (' + png.length + ' bytes, 1024x1024)');
}

main();
