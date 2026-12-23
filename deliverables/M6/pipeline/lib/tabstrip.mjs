// 녹화 프레임의 탭 줄에서 순위 파비콘(빨강·파랑·회색 사각형) 위치를 찾는다. 확대 위치와 탭 고정 동작의 커서 목적지에 쓴다.
import { execFileSync } from 'node:child_process';

// tab.js의 파비콘 바탕색(빨강=올라감, 파랑=내려감, 회색=그대로)
const COLORS = { up: [0xc8, 0x37, 0x1d], down: [0x23, 0x47, 0xb5], same: [0x4a, 0x4a, 0x50] };
const near = (r, g, b, [R, G, B], tol = 34) => Math.abs(r - R) < tol && Math.abs(g - G) < tol && Math.abs(b - B) < tol;

// capture 시각 t(초)의 프레임(그 시각 이후 첫 프레임)에서 탭 줄(창 위 0~80px)의 파비콘 목록을 돌려준다.
// 결과 좌표는 창(녹화) 픽셀: [{ x0, x1, y0, y1, cx, cy, kind }], 왼쪽부터.
export function findFavicons(capture, t, width = 1940) {
  const H = 80;
  const buf = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', capture, '-frames:v', '1', '-vf', `crop=${width}:${H}:0:0`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:'], { maxBuffer: 64 << 20 });
  const cols = new Map();
  for (let y = 8; y < H - 4; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      const [r, g, b] = [buf[i], buf[i + 1], buf[i + 2]];
      for (const [kind, c] of Object.entries(COLORS)) {
        if (near(r, g, b, c)) {
          const col = cols.get(x) || { n: 0, kind, y0: y, y1: y };
          col.n++;
          col.y0 = Math.min(col.y0, y);
          col.y1 = Math.max(col.y1, y);
          cols.set(x, col);
        }
      }
    }
  }
  // 세로로 8픽셀 이상 칠해진 열을 이어 붙여 사각형으로 묶는다.
  const xs = [...cols.entries()].filter(([, c]) => c.n >= 8).map(([x]) => x).sort((a, b) => a - b);
  const blobs = [];
  for (const x of xs) {
    const c = cols.get(x);
    const last = blobs[blobs.length - 1];
    if (last && x - last.x1 <= 3) {
      last.x1 = x;
      last.y0 = Math.min(last.y0, c.y0);
      last.y1 = Math.max(last.y1, c.y1);
    } else blobs.push({ x0: x, x1: x, y0: c.y0, y1: c.y1, kind: c.kind });
  }
  return blobs
    .filter((b) => b.x1 - b.x0 >= 16 && b.x1 - b.x0 <= 48)
    .map((b) => ({ ...b, cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2 }));
}
