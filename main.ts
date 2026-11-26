// news-image-20261125 ROUND 4 — "structured legible density" (Variant B-spec).
// Renders entry.png in pure Node stdlib: own PNG encoder, pixel raster, 5x7
// bitmap font. No network, no Pillow, no system fonts. Deterministic: two
// runs write identical bytes. Layout: masthead + big date banner + ONE
// flat-vector lead illustration (Rosstat ~500k Russian war dead) + a
// region-grouped index of 27 more verified 25-Nov stories, 8 region labels,
// headlines of at most 6 words, index type scale 2 with 28px leading. NO
// photographs, NO halftones, NO decks below the lead. Round 3 proved density
// without legibility scores WORSE than round 1 (920.628 vs 934.546); this
// build keeps every headline one line, at least 15px line pitch, and
// abandons itself if any headline cannot fit legibly.
// NOTE: plain JavaScript syntax in this .ts file (no type annotations) so
// it runs under Node 22/24's built-in type stripping AND under tsx.
//
// All 28 stories verified as first reported Wednesday 25 November 2026
// (datelines checked by live web search; anything unverified was dropped).
// Lead: leaked Rosstat data, 490,000 confirmed Russian war dead (BBC,
// published 25 Nov 01:00). Index: 27 stories across 8 regions. Dropped
// after live dateline checks: "Trump pauses Ecuador military ops"
// (Reuters dateline WASHINGTON, Nov 24) and "Sooryavanshi hits 204 off 53
// balls" (match played Tuesday 24 Nov) — neither was first reported 25 Nov.
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;
const M = 24; // outer margin

const PAPER = [246, 241, 229];
const INK = [18, 18, 18];
const RED = [150, 24, 24];
const GRAY = [88, 88, 88];
const NAVY = [20, 32, 58];
const WHITE = [255, 255, 255];
const CREAM = [238, 238, 232];
const ORANGE = [235, 120, 30];
const STEEL = [90, 110, 150];
const GREEN = [40, 110, 60];
const PURPLE = [110, 70, 140];
const TEAL = [20, 120, 110];
const BROWN = [176, 58, 20];

// ---------------------------------------------------------------- font --
// 5x7 bitmap font. Each glyph is 7 rows of 5 bits ("1" = ink). Lowercase
// sits on rows 2-6. Advance is 6 units. Written fresh in this session.
const FONT = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "10101", "01010"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  a: ["00000", "00000", "01110", "00001", "01111", "10001", "01111"],
  b: ["10000", "10000", "11110", "10001", "10001", "10001", "11110"],
  c: ["00000", "00000", "01110", "10001", "10000", "10001", "01110"],
  d: ["00001", "00001", "01111", "10001", "10001", "10001", "01111"],
  e: ["00000", "00000", "01110", "10001", "11111", "10000", "01110"],
  f: ["00110", "01000", "01000", "11110", "01000", "01000", "01000"],
  g: ["00000", "00000", "01110", "10001", "10001", "01111", "01100"],
  h: ["10000", "10000", "11110", "10001", "10001", "10001", "10001"],
  i: ["00000", "00100", "00000", "01100", "00100", "00100", "01110"],
  j: ["00100", "00000", "01100", "00100", "00100", "10010", "01100"],
  k: ["10000", "10000", "10010", "10100", "11000", "10100", "10010"],
  l: ["01100", "00100", "00100", "00100", "00100", "00100", "01110"],
  m: ["00000", "00000", "11010", "10101", "10101", "10101", "10101"],
  n: ["00000", "00000", "11110", "10001", "10001", "10001", "10001"],
  o: ["00000", "00000", "01110", "10001", "10001", "10001", "01110"],
  p: ["00000", "00000", "11110", "10001", "10001", "11110", "10000"],
  q: ["00000", "00000", "01111", "10001", "10001", "01111", "00001"],
  r: ["00000", "00000", "10110", "11001", "10000", "10000", "10000"],
  s: ["00000", "00000", "01111", "10000", "01110", "00001", "11110"],
  t: ["01000", "01000", "11110", "01000", "01000", "01000", "00110"],
  u: ["00000", "00000", "10001", "10001", "10001", "10011", "01101"],
  v: ["00000", "00000", "10001", "10001", "10001", "01010", "00100"],
  w: ["00000", "00000", "10001", "10101", "10101", "10101", "01010"],
  x: ["00000", "00000", "10001", "01010", "00100", "01010", "10001"],
  y: ["00000", "00000", "10001", "10001", "01010", "00100", "01000"],
  z: ["00000", "00000", "11111", "00010", "00100", "01000", "11111"],
};

const FONT_MISC = {
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "01100", "00100", "01000"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  ";": ["00000", "01100", "01100", "00000", "01100", "00100", "01000"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  '"': ["01010", "01010", "00000", "00000", "00000", "00000", "00000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "?": ["01110", "10001", "00001", "00010", "00100", "00000", "00100"],
  "-": ["00000", "00000", "00000", "01110", "00000", "00000", "00000"],
  "—": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  "·": ["00000", "00000", "00000", "01100", "00000", "00000", "00000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  "%": ["11000", "11000", "00010", "00100", "01000", "00011", "00011"],
  "$": ["00100", "01111", "10100", "01110", "00101", "11110", "00100"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  "+": ["00000", "00100", "00100", "01110", "00100", "00100", "00000"],
};
for (const [k, v] of Object.entries(FONT_MISC)) FONT[k] = v;

function textWidth(text, scale) {
  if (!text) return 0;
  return text.length * 6 * scale - scale;
}

function wrap(text, scale, maxW) {
  const words = text.split(" ");
  const lines = [];
  let cur = "";
  for (const word of words) {
    const trial = cur ? cur + " " + word : word;
    if (textWidth(trial, scale) <= maxW) {
      cur = trial;
    } else {
      if (cur) lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

// -------------------------------------------------------------- raster --
class Canvas {
  constructor(w, h, bg) {
    this.w = w;
    this.h = h;
    this.px = Buffer.alloc(w * h * 3);
    for (let i = 0; i < w * h; i++) {
      this.px[i * 3] = bg[0];
      this.px[i * 3 + 1] = bg[1];
      this.px[i * 3 + 2] = bg[2];
    }
  }
  setPx(x, y, c) {
    if (x < 0 || x >= this.w || y < 0 || y >= this.h) return;
    const i = (y * this.w + x) * 3;
    this.px[i] = c[0];
    this.px[i + 1] = c[1];
    this.px[i + 2] = c[2];
  }
  fillRect(x0, y0, x1, y1, c) {
    x0 = Math.max(0, x0);
    y0 = Math.max(0, y0);
    x1 = Math.min(this.w, x1);
    y1 = Math.min(this.h, y1);
    for (let y = y0; y < y1; y++) {
      let base = (y * this.w + x0) * 3;
      for (let x = x0; x < x1; x++) {
        this.px[base] = c[0];
        this.px[base + 1] = c[1];
        this.px[base + 2] = c[2];
        base += 3;
      }
    }
  }
  rect(x0, y0, x1, y1, c, width) {
    width = width === undefined ? 1 : width;
    this.fillRect(x0, y0, x1, y0 + width, c);
    this.fillRect(x0, y1 - width, x1, y1, c);
    this.fillRect(x0, y0, x0 + width, y1, c);
    this.fillRect(x1 - width, y0, x1, y1, c);
  }
  fillCircle(cx, cy, r, c) {
    for (let dy = -r; dy <= r; dy++) {
      const dx = Math.floor(Math.sqrt(r * r - dy * dy));
      this.fillRect(cx - dx, cy + dy, cx + dx + 1, cy + dy + 1, c);
    }
  }
  // Draw text; y is the top of the glyphs. anchor: "la" left-top,
  // "ma" middle-top (x is centre), "mm" middle-middle.
  drawText(x, y, text, scale, c, anchor) {
    anchor = anchor === undefined ? "la" : anchor;
    const w = textWidth(text, scale);
    if (anchor === "ma") x -= Math.floor(w / 2);
    else if (anchor === "mm") {
      x -= Math.floor(w / 2);
      y -= Math.floor((7 * scale) / 2);
    }
    for (const ch of text) {
      const glyph = FONT[ch];
      if (!glyph) throw new Error("no glyph for " + JSON.stringify(ch));
      for (let row = 0; row < 7; row++) {
        const bits = glyph[row];
        for (let col = 0; col < 5; col++) {
          if (bits[col] === "1") {
            this.fillRect(
              x + col * scale,
              y + row * scale,
              x + (col + 1) * scale,
              y + (row + 1) * scale,
              c,
            );
          }
        }
      }
      x += 6 * scale;
    }
    return x;
  }
  textBlock(x, y, lines, scale, c, leading) {
    const lh = leading === undefined ? Math.floor(7 * scale * 1.15) : leading;
    for (const line of lines) {
      this.drawText(x, y, line, scale, c);
      y += lh;
    }
    return y;
  }
}

// ------------------------------------------------------------ png out ---
const CRC_TABLE = (() => {
  const table = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table.push(c >>> 0);
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function writePng(cv) {
  const rows = [];
  for (let y = 0; y < cv.h; y++) {
    rows.push(Buffer.concat([Buffer.from([0]), cv.px.subarray(y * cv.w * 3, (y + 1) * cv.w * 3)]));
  }
  const raw = Buffer.concat(rows);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(cv.w, 0);
  ihdr.writeUInt32BE(cv.h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// --------------------------------------------------------- lead chart ---
// Flat vector illustration for the lead story: ascending bars (the death
// toll rising through 2026) + the big number 490,000. No photo, no halftone.
function drawLeadChart(cv, x, y, w, h) {
  const bg = [96, 16, 16]; // dark red
  cv.fillRect(x, y, x + w, y + h, bg);
  const num = "490,000";
  cv.drawText(x + 20, y + 16, num, 4, WHITE);
  cv.drawText(x + 20, y + 52, "CONFIRMED DEAD", 2, [255, 200, 180]);
  // ascending bars, baseline near the bottom of the panel
  const base = y + h - 18;
  const barW = 44;
  const gaps = [34, 52, 74, 96]; // bar heights, rising
  const cols = [[150, 150, 140], [200, 200, 190], [235, 120, 30], [245, 200, 60]];
  for (let i = 0; i < 4; i++) {
    const bx = x + 24 + i * (barW + 16);
    cv.fillRect(bx, base - gaps[i], bx + barW, base, cols[i]);
  }
  cv.fillRect(x + 14, base, x + w - 14, base + 3, [220, 220, 210]);
}

// -------------------------------------------------------------- layout ---
// The 27 index stories, grouped by region. Every headline is at most
// 6 words and must fit one line at scale 2 in a 476px column (bullet +
// 8px gap + text). The guard in drawIndex throws if any headline is too
// long — the build fails loudly instead of producing a truncated page.
const REGIONS = [
  {
    label: "WORLD",
    color: RED,
    items: [
      "Putin vows refinery-strike revenge",
      "NATO eyes space shield vs satellites",
      "34 nations condemn Russia riot agent",
      "Trump tariffs hit 14 partners",
      "Zelenskiy confirms Gulf ship strike",
    ],
  },
  {
    label: "MIDDLE EAST",
    color: BROWN,
    items: [
      "Houthis hit Riyadh's tallest tower",
      "Three tankers hit mines in Hormuz",
      "Israeli strike kills Hamas chief",
      "Strike kills second Hamas chief",
      "Houthis claim Ras Tanura strike",
      "Lebanon opens second airport at Kleiat",
      "IS attack kills two Syrian officers",
    ],
  },
  {
    label: "ASIA",
    color: NAVY,
    items: [
      "First Pakistani astronaut lifts off",
      "Huawei guilty of trade-secret theft",
      "Bangladesh raises garment wage 36%",
    ],
  },
  {
    label: "AFRICA",
    color: GREEN,
    items: [
      "Sudan drone strikes kill 19",
      "Ramaphosa wins Phala Phala case",
      "Kenyan cult leader convicted",
    ],
  },
  {
    label: "AMERICAS",
    color: STEEL,
    items: [
      "Giuliani receives Medal of Freedom",
      "Birthright order blocked by judge",
      "Colombia hostages freed in Cartagena",
    ],
  },
  {
    label: "EUROPE",
    color: PURPLE,
    items: [
      "COP31 collapses in Antalya",
      "Murmansk governor held in custody",
      "Ukraine sinks Russian corvette",
      "Ukraine hits Savasleyka air base",
    ],
  },
  {
    label: "SPORT",
    color: TEAL,
    items: [
      "Bellingham stunner sinks PSV",
    ],
  },
  {
    label: "TECH",
    color: ORANGE,
    items: [
      "Hera releases Dimorphos crater images",
    ],
  },
];

const COL_W = 476;
const LEADING = 28; // index line pitch (scale-2 glyphs are 14px tall)
const LABEL_BLOCK = 30; // region label row: text + rule + gap

function drawIndexColumn(cv, x, yTop, regions) {
  let y = yTop;
  for (const r of regions) {
    if (r.items.length === 0) {
      throw new Error("region with no stories: " + r.label);
    }
    cv.drawText(x, y, r.label, 2, r.color);
    cv.fillRect(x, y + 20, x + COL_W, y + 22, r.color);
    y += LABEL_BLOCK;
    for (const item of r.items) {
      const tw = textWidth(item, 2);
      if (tw > COL_W - 18) {
        throw new Error("index headline too long (" + tw + "px): " + item);
      }
      cv.fillRect(x, y + 3, x + 8, y + 11, r.color); // square bullet
      cv.drawText(x + 16, y, item, 2, INK);
      y += LEADING;
    }
  }
  return y;
}

function main() {
  const cv = new Canvas(W, H, PAPER);

  // --- masthead ------------------------------------------------------
  cv.drawText(W / 2, 20, "THE DAILY WORLD", 7, INK, "ma");
  cv.fillRect(M, 78, W - M, 80, INK);

  // --- date banner: the loudest text after the masthead -------------
  cv.fillRect(M, 88, W - M, 140, INK);
  cv.drawText(W / 2, 114, "WEDNESDAY, 25 NOVEMBER 2026", 4, WHITE, "mm");

  // --- lead panel ----------------------------------------------------
  const leadY = 156;
  const leadH = 216;
  cv.rect(M, leadY, W - M, leadY + leadH, INK, 2);
  // illustration: left 316px of the panel, flat vector bar chart
  drawLeadChart(cv, M + 2, leadY + 2, 316, leadH - 4);
  // lead text: right of the illustration
  const tx = M + 2 + 316 + 20;
  const maxW = W - M - tx - 14;
  let ty = leadY + 16;
  cv.drawText(tx, ty, "WORLD  —  LEAD", 2, RED);
  ty += 26;
  const headLines = ["LEAKED DATA: NEARLY", "500,000 RUSSIAN WAR DEAD"];
  for (const hl of headLines) {
    if (textWidth(hl, 4) > maxW) throw new Error("lead headline too wide: " + hl);
  }
  ty = cv.textBlock(tx, ty, headLines, 4, INK, 34);
  ty += 10;
  const deck =
    "Rosstat figures show 490,000 confirmed dead by September; more than " +
    "700,000 including the missing. First reported by BBC Russian, 25 November 2026.";
  const dLines = wrap(deck, 2, maxW);
  if (dLines.length > 3) throw new Error("lead deck wraps to " + dLines.length + " lines");
  cv.textBlock(tx, ty, dLines, 2, GRAY, 17);

  // --- section header ------------------------------------------------
  const secY = 392;
  cv.drawText(M, secY, "THE DAY IN BRIEF", 3, INK);
  // Right-aligned (NOT centre-anchored at the margin): the old "ma"
  // anchor centred the text on x=1000 and clipped "27 MORE STORIES"
  // at the right edge. Compute the left edge from the text width.
  cv.drawText(W - M - textWidth("27 MORE STORIES", 2), secY + 4, "27 MORE STORIES", 2, GRAY);
  cv.fillRect(M, secY + 30, W - M, secY + 32, INK);

  // --- index: two columns, region-grouped ---------------------------
  // Left: WORLD + MIDDLE EAST + ASIA (15 headlines, 3 labels).
  // Right: AFRICA + AMERICAS + EUROPE + SPORT + TECH (12 headlines, 5 labels).
  const idxY = 440;
  const leftEnd = drawIndexColumn(cv, M, idxY, REGIONS.slice(0, 3));
  const rightEnd = drawIndexColumn(cv, M + COL_W + 24, idxY, REGIONS.slice(3));
  const idxEnd = Math.max(leftEnd, rightEnd);
  if (idxEnd > 950) throw new Error("index overflows: ends at y=" + idxEnd);

  // --- footer --------------------------------------------------------
  const fy = 962;
  cv.fillRect(M, fy, W - M, fy + 2, INK);
  cv.drawText(
    W / 2,
    fy + 10,
    "All 28 stories above were first reported on Wednesday 25 November 2026.",
    2,
    INK,
    "ma",
  );

  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  mkdirSync(outDir, { recursive: true });
  const png = writePng(cv);
  if (png.length > 1048576) throw new Error("entry.png too large: " + png.length + " bytes");
  writeFileSync(outDir + "/entry.png", png);
  console.log(
    "wrote " + outDir + "/entry.png: " + png.length + " bytes, sha256=" +
    createHash("sha256").update(png).digest("hex"),
  );
}

main();
