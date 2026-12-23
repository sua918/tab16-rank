// 가상 카메라. 캔버스(배경 위에 녹화 창을 올린 큰 화면) 안에서 보여 줄 영역을 시간에 따라 계산한다.
// Screen Studio처럼 목표 영역으로 부드럽게 확대·이동하고, 머무는 동안에는 아주 천천히 다가가 화면이 멈춰 보이지 않게 한다.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 빠르게 출발해 부드럽게 멈추는 곡선(ease-in-out quint에 가까운 smootherstep)
const ease = (u) => {
  u = clamp(u, 0, 1);
  return u * u * u * (u * (u * 6 - 15) + 10);
};

// rect(캔버스 좌표)를 화면 비율에 맞는 보기 영역으로 바꾼다.
export function viewFor(canvas, rect, { pad = 1.18, maxZoom = 3.2, minZoom = 1, aspect = 16 / 9, anchor } = {}) {
  if (rect === 'wide') rect = { x: 0, y: 0, w: canvas.w, h: canvas.h };
  const cw = canvas.w, ch = canvas.h;
  // 화면 비율에 맞춘 캔버스 기준 최대 보기 크기
  const fullW = Math.min(cw, ch * aspect);
  let w = Math.max(rect.w * pad, rect.h * pad * aspect);
  w = clamp(w, fullW / maxZoom, fullW / minZoom);
  const h = w / aspect;
  let x = rect.x + rect.w / 2 - w / 2;
  let y = rect.y + rect.h / 2 - h / 2;
  // anchor 'top': 목표 위쪽을 화면 위에 붙인다(탭 줄처럼 위 가장자리에 있는 대상)
  if (anchor === 'top') y = rect.y - h * 0.06;
  // anchor 'low': 목표 아래쪽을 하단 자막 바로 위(화면 높이 79%)에 둔다. 목표 아래 내용이 자막과 겹쳐 보이지 않게 한다.
  if (anchor === 'low') y = rect.y + rect.h - h * 0.79;
  x = clamp(x, 0, cw - w);
  y = clamp(y, 0, ch - h);
  return { x, y, w, h };
}

// keys: [{ t, view, dur }] (t: 샷 안 시각 초, view: viewFor 결과). 첫 키는 dur 0이어야 한다.
// drift: 머무는 동안 초당 다가가는 비율(0.006 = 초당 0.6%)
export function makeCamera(keys, { drift = 0.006, maxDrift = 0.05 } = {}) {
  keys = [...keys].sort((a, b) => a.t - b.t);
  const lerp = (a, b, u) => a + (b - a) * u;
  // 각 키가 시작될 때의 출발 보기(앞 키 진행 결과)를 미리 계산한다.
  const starts = [];
  const at = (t) => {
    let cur = keys[0].view;
    let since = t - keys[0].t;
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (t < k.t) break;
      const from = starts[i] || cur;
      const u = k.dur > 0 ? ease((t - k.t) / k.dur) : 1;
      // 확대 배율은 로그 공간에서 보간해야 일정한 속도로 느껴진다.
      const w = Math.exp(lerp(Math.log(from.w), Math.log(k.view.w), u));
      const cx = lerp(from.x + from.w / 2, k.view.x + k.view.w / 2, u);
      const cy = lerp(from.y + from.h / 2, k.view.y + k.view.h / 2, u);
      const h = w * (k.view.h / k.view.w);
      cur = { x: cx - w / 2, y: cy - h / 2, w, h };
      since = t - (k.t + k.dur);
    }
    if (since > 0 && drift > 0) {
      const f = 1 - Math.min(maxDrift, drift * since);
      const cx = cur.x + cur.w / 2, cy = cur.y + cur.h / 2;
      cur = { x: cx - (cur.w * f) / 2, y: cy - (cur.h * f) / 2, w: cur.w * f, h: cur.h * f };
    }
    return cur;
  };
  for (let i = 0; i < keys.length; i++) starts[i] = i === 0 ? keys[0].view : at(keys[i].t - 1e-6);
  return at;
}

// 보기 영역 → ffmpeg sendcmd 한 줄. 정수 crop(조금 넓게) → 배율 scale → 출력 크기 crop으로 소수점 위치까지 맞춘다.
export function cameraCommand(t, v, out, canvas) {
  const s = out.w / v.w;
  const x0 = clamp(Math.floor(v.x) - 1, 0, canvas.w - 2);
  const y0 = clamp(Math.floor(v.y) - 1, 0, canvas.h - 2);
  const x1 = clamp(Math.ceil(v.x + v.w) + 2, x0 + 2, canvas.w);
  const y1 = clamp(Math.ceil(v.y + v.h) + 2, y0 + 2, canvas.h);
  const cw = x1 - x0, ch = y1 - y0;
  const sw = Math.max(out.w, Math.round(cw * s));
  const sh = Math.max(out.h, Math.round(ch * s));
  const ox = clamp(Math.round((v.x - x0) * s), 0, sw - out.w);
  const oy = clamp(Math.round((v.y - y0) * s), 0, sh - out.h);
  return `${t.toFixed(4)} crop@c1 w ${cw}, crop@c1 h ${ch}, crop@c1 x ${x0}, crop@c1 y ${y0}, scale@cs w ${sw}, scale@cs h ${sh}, crop@c2 x ${ox}, crop@c2 y ${oy};`;
}
