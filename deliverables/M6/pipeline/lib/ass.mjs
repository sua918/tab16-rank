// 캔버스 좌표로 그리는 커서·클릭 물결·강조 테두리·화살표(ASS 벡터 그림, libass로 렌더).
// 카메라 확대 전에 그리므로 확대하면 커서도 같이 커진다(Screen Studio와 같은 방식).
// ASS 그림은 경계 상자를 정렬점(\an)에 맞춘다: 커서는 끝점이 (0,0)인 양수 좌표라 \an7이면 끝점이 \pos에 온다.

const ts = (s) => {
  const cs = Math.max(0, Math.round(s * 100));
  const h = Math.floor(cs / 360000), m = Math.floor((cs % 360000) / 6000), sec = Math.floor((cs % 6000) / 100), c = cs % 100;
  return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
};
const r1 = (v) => Math.round(v * 10) / 10;
// #rrggbb → ASS &HBBGGRR&
const col = (hex) => `&H${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}&`.toUpperCase();

export function assHeader(canvas) {
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${canvas.w}
PlayResY: ${canvas.h}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: G,Arial,20,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;
}
const ev = (layer, t0, t1, tags, draw) => `Dialogue: ${layer},${ts(t0)},${ts(t1)},G,,0,0,0,,{${tags}\\p1}${draw}{\\p0}`;
const path = (pts) => 'm ' + pts.map(([x, y], i) => (i === 1 ? 'l ' : '') + `${r1(x)} ${r1(y)}`).join(' ');

// macOS 기본 화살표에 가까운 모양(끝점이 원점)
const ARROW = 'm 0 0 l 0 22.5 l 5.2 17.6 l 8.9 26 l 12.6 24.4 l 8.9 16.2 l 16 16.2 l 0 0';
// libass는 그림의 원점(0,0)을 경계 상자 왼쪽 위로 보고 정렬하므로, 가운데 정렬(\an5)할 도형도 0 이상 좌표로 그린다.
const circle = (r) => {
  const k = r * 0.5523, c = r;
  return `m 0 ${c} b 0 ${c - k} ${c - k} 0 ${c} 0 b ${c + k} 0 ${2 * r} ${c - k} ${2 * r} ${c} b ${2 * r} ${c + k} ${c + k} ${2 * r} ${c} ${2 * r} b ${c - k} ${2 * r} 0 ${c + k} 0 ${c}`;
};
const roundRect = (w, h, r) => {
  const x0 = 0, y0 = 0, x1 = w, y1 = h, k = r * 0.5523;
  return `m ${r1(x0 + r)} ${r1(y0)} l ${r1(x1 - r)} ${r1(y0)} b ${r1(x1 - r + k)} ${r1(y0)} ${r1(x1)} ${r1(y0 + r - k)} ${r1(x1)} ${r1(y0 + r)} l ${r1(x1)} ${r1(y1 - r)} b ${r1(x1)} ${r1(y1 - r + k)} ${r1(x1 - r + k)} ${r1(y1)} ${r1(x1 - r)} ${r1(y1)} l ${r1(x0 + r)} ${r1(y1)} b ${r1(x0 + r - k)} ${r1(y1)} ${r1(x0)} ${r1(y1 - r + k)} ${r1(x0)} ${r1(y1 - r)} l ${r1(x0)} ${r1(y0 + r)} b ${r1(x0)} ${r1(y0 + r - k)} ${r1(x0 + r - k)} ${r1(y0)} ${r1(x0 + r)} ${r1(y0)}`;
};

// pos(t) → {x, y} | null(숨김). step 단위로 \move를 이어 붙여 부드럽게 움직인다.
export function cursorEvents(pos, t0, t1, { scale = 1.5, step = 0.05, fadeIn = 0.15 } = {}) {
  const out = [];
  let shown = null;
  const sc = `\\fscx${Math.round(scale * 100)}\\fscy${Math.round(scale * 100)}`;
  for (let t = t0; t < t1 - 1e-9; t += step) {
    const a = pos(t), b = pos(Math.min(t + step, t1));
    if (!a || !b) {
      shown = null;
      continue;
    }
    if (shown == null) shown = t;
    const ms = Math.round(step * 1000);
    const fade = t - shown < fadeIn - 1e-9 ? `\\fad(${Math.round(fadeIn * 1000)},0)` : '';
    const mv = (dx, dy) => `\\move(${r1(a.x + dx)},${r1(a.y + dy)},${r1(b.x + dx)},${r1(b.y + dy)},0,${ms})`;
    out.push(ev(4, t, t + step, `\\an7${mv(1.5, 2.5)}${sc}\\bord0\\shad0\\1c&H000000&\\1a&H8C&\\blur2.2${fade}`, ARROW));
    out.push(ev(5, t, t + step, `\\an7${mv(0, 0)}${sc}\\bord1.15\\shad0\\1c&HFFFFFF&\\3c&H101010&${fade}`, ARROW));
  }
  return out;
}

// 클릭 물결: 커서 끝에서 퍼지는 고리. right: 오른쪽 클릭(고리 두 개)
export function rippleEvents(t, x, y, { right = false, color = '#ffffff' } = {}) {
  const base = `\\an5\\pos(${r1(x)},${r1(y)})\\bord3\\shad0\\1a&HFF&\\3c${col(color)}\\blur0.6`;
  const out = [ev(3, t, t + 0.45, `${base}\\3a&H30&\\fscx35\\fscy35\\t(0,450,0.6,\\fscx150\\fscy150\\3a&HFF&)`, circle(22))];
  if (right) out.push(ev(3, t + 0.12, t + 0.6, `${base}\\3a&H50&\\fscx35\\fscy35\\t(0,480,0.6,\\fscx190\\fscy190\\3a&HFF&)`, circle(22)));
  return out;
}

// 강조 테두리: 둥근 사각형 외곽선이 살짝 크게 나타났다가 자리를 잡고, 끝에 사라진다.
export function ringEvents(t0, t1, rect, { color = '#ffcc00', pad = 10, width = 5 } = {}) {
  const w = rect.w + pad * 2, h = rect.h + pad * 2;
  const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
  const dur = Math.round((t1 - t0) * 1000);
  const shape = roundRect(w, h, Math.min(16, h / 3));
  // 채우기(\1a)는 투명하게 두고 외곽선 알파(\3a)만 바꾼다(\alpha는 채우기까지 바꿔 속이 채워진다).
  const anim = (a) => `\\fscx118\\fscy118\\3a&HFF&\\t(0,180,\\3a${a})\\t(0,260,0.5,\\fscx100\\fscy100)\\t(${dur - 220},${dur},\\3a&HFF&)`;
  return [
    ev(6, t0, t1, `\\an5\\pos(${r1(cx + 1.5)},${r1(cy + 2)})\\bord${width + 2}\\shad0\\1a&HFF&\\3c&H000000&\\blur3${anim('&H90&')}`, shape),
    ev(7, t0, t1, `\\an5\\pos(${r1(cx)},${r1(cy)})\\bord${width}\\shad0\\1a&HFF&\\3c${col(color)}${anim('&H00&')}`, shape),
  ];
}

// 짧은 화살표: 끝(tip)이 대상을 가리키도록 dir(라디안, 화살이 향하는 방향) 반대편에서 날아와 멈춘다.
export function arrowEvents(t0, t1, tip, { dir = -Math.PI * 0.75, len = 44, color = '#ffcc00' } = {}) {
  const sw = 3.2, hw = 9, hl = 13;
  // 오른쪽(+x)을 가리키는 화살표(끝점 원점)를 dir만큼 회전한 꼭짓점
  const base = [[0, 0], [-hl, -hw], [-hl, -sw], [-len, -sw], [-len, sw], [-hl, sw], [-hl, hw], [0, 0]];
  const c = Math.cos(dir), s = Math.sin(dir);
  const pts = base.map(([x, y]) => [x * c - y * s, x * s + y * c]);
  const minX = Math.min(...pts.map((p) => p[0])), minY = Math.min(...pts.map((p) => p[1]));
  const shape = path(pts.map(([x, y]) => [x - minX, y - minY]));
  const fly = 16;
  const dur = Math.round((t1 - t0) * 1000);
  const mv = (o) => `\\move(${r1(tip.x + minX - c * fly + o)},${r1(tip.y + minY - s * fly + o)},${r1(tip.x + minX + o)},${r1(tip.y + minY + o)},0,240)`;
  const fade = (a) => `\\alpha&HFF&\\t(0,160,\\alpha${a})\\t(${dur - 200},${dur},\\alpha&HFF&)`;
  return [
    ev(6, t0, t1, `\\an7${mv(2)}\\bord0\\shad0\\1c&H000000&\\blur3${fade('&H90&')}`, shape),
    ev(7, t0, t1, `\\an7${mv(0)}\\bord1.2\\shad0\\3c&H202020&\\1c${col(color)}${fade('&H00&')}`, shape),
  ];
}
