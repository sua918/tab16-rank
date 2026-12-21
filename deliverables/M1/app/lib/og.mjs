// og:image(1200×630 PNG)를 외부 의존성 없이 만든다. 파비콘과 같은 그림(순위 숫자 + 상승·하락 색)을 크게 그린다.
import { deflateSync } from 'node:zlib';

const W = 1200;
const H = 630;
const COLORS = { up: [217, 45, 32], down: [29, 78, 216], same: [63, 63, 70], none: [63, 63, 70] };

// 5×7 픽셀 글꼴(필요한 글자만)
const FONT = {
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  9: ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

function canvas(bg) {
  const px = Buffer.alloc(W * H * 3);
  for (let i = 0; i < W * H; i++) px.set(bg, i * 3);
  return {
    px,
    rect(x, y, w, h, c) {
      for (let yy = Math.max(0, y); yy < Math.min(H, y + h); yy++)
        for (let xx = Math.max(0, x); xx < Math.min(W, x + w); xx++) px.set(c, (yy * W + xx) * 3);
    },
  };
}

function textWidth(text, s) {
  return text.length * 6 * s - s;
}

function drawText(cv, text, x, y, s, c) {
  for (const ch of text) {
    const g = FONT[ch] || FONT[' '];
    g.forEach((row, r) => [...row].forEach((bit, k) => bit === '1' && cv.rect(x + k * s, y + r * s, s, s, c)));
    x += 6 * s;
  }
}

function triangle(cv, cx, cy, size, up, c) {
  for (let i = 0; i < size; i++) {
    const half = Math.round((i / size) * size * 0.6);
    const y = up ? cy - size / 2 + i : cy + size / 2 - i;
    cv.rect(cx - half, Math.round(y), half * 2 + 1, 1, c);
  }
}

const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(buf) {
  let c = -1;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encode(px) {
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) px.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr.set([8, 2, 0, 0, 0], 8); // 8bit, RGB
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// rank가 없으면(오류·첫 화면) 순위 대신 GENRANK 표기만 그린다.
export function renderOgPng({ rank = null, dir = 'none', delta = null, week = '' } = {}) {
  const white = [255, 255, 255];
  const cv = canvas(COLORS[dir] || COLORS.none);
  if (dir === 'up') cv.rect(0, 0, W, 24, [240, 171, 166]);
  if (dir === 'down') cv.rect(0, H - 24, W, 24, [165, 184, 239]);
  if (rank != null) {
    const num = String(Math.min(rank, 999));
    const s = num.length === 1 ? 44 : num.length === 2 ? 36 : 26;
    const x = Math.round((W - textWidth(num, s)) / 2) - (delta ? 90 : 0);
    drawText(cv, num, x, 90, s, white);
    if (delta) {
      const ax = x + textWidth(num, s) + 110;
      triangle(cv, ax, 200, 90, dir === 'up', white);
      drawText(cv, String(Math.abs(delta)), ax - textWidth(String(Math.abs(delta)), 12) / 2, 270, 12, white);
    }
  } else {
    drawText(cv, 'GENRANK', Math.round((W - textWidth('GENRANK', 22)) / 2), 180, 22, white);
  }
  const foot = `SOURCE: GENRANK.COM${week ? `   WEEK ${week}` : ''}`;
  drawText(cv, foot, Math.round((W - textWidth(foot, 6)) / 2), 520, 6, white);
  return encode(cv.px);
}
