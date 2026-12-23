// 자막·장 라벨·안내 카드 PNG와 HTML 애니메이션 장면(모바일·엔딩 카드)을 헤드리스 Chrome으로 그린다.
// 서체는 Pretendard(SIL OFL 1.1). 이 PC에 설치된 글꼴을 쓰고, 없으면 오류로 알린다.
import { spawn } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const OUT_W = 1920, OUT_H = 1080;

export function checkFonts() {
  const dirs = ['C:/Windows/Fonts', path.join(process.env.LOCALAPPDATA || '', 'Microsoft/Windows/Fonts')];
  const need = ['Pretendard-Bold.otf', 'Pretendard-SemiBold.otf', 'Pretendard-Medium.otf'];
  const missing = need.filter((f) => !dirs.some((d) => existsSync(path.join(d, f))));
  if (missing.length) throw new Error(`Pretendard 글꼴이 없습니다(${missing.join(', ')}). https://github.com/orioncactus/pretendard/releases 의 v1.3.9에서 설치하세요.`);
}

// 파비콘 그림: deliverables/M3/app/public/tab.js의 draw()와 같은 방식(16×16 캔버스, 굵은 Arial 숫자). img[data-rank][data-dir]에 그린다.
export const FAVICON_JS = `
function tab16Icon(rank, dir) {
  var COLORS = { up: '#c8371d', down: '#2347b5', same: '#4a4a50', none: '#4a4a50' };
  var c = document.createElement('canvas'); c.width = 16; c.height = 16;
  var ctx = c.getContext('2d');
  ctx.fillStyle = COLORS[dir] || COLORS.none; ctx.fillRect(0, 0, 16, 16);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  if (dir === 'up') ctx.fillRect(0, 0, 16, 2);
  if (dir === 'down') ctx.fillRect(0, 14, 16, 2);
  var text = rank > 999 ? '999' : String(rank);
  var size = text.length === 1 ? 13 : text.length === 2 ? 11 : 8;
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold ' + size + 'px Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 8, dir === 'up' ? 9.5 : dir === 'down' ? 7.5 : 8.5);
  return c.toDataURL('image/png');
}
document.querySelectorAll('img[data-rank]').forEach(function (im) { im.src = tab16Icon(+im.dataset.rank, im.dataset.dir); });
`;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// 자막 문법: [강조], {up:빨강 글자}, {down:파랑 글자}, {same:회색 글자}, 줄바꿈 \n
export const rich = (s) =>
  esc(s)
    .replace(/\{(up|down|same|mono):([^}]*)\}/g, '<span class="$1">$2</span>')
    .replace(/\[([^\]]*)\]/g, '<em>$1</em>')
    .replace(/\n/g, '<br>');

export const BASE_CSS = `
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${OUT_W}px;height:${OUT_H}px;background:transparent;overflow:hidden}
body{font-family:'Pretendard',sans-serif;-webkit-font-smoothing:antialiased;word-break:keep-all}
.cap{position:absolute;left:50%;bottom:86px;transform:translateX(-50%);max-width:1600px;width:max-content;padding:20px 40px 23px;border-radius:28px;
  background:rgba(17,17,19,.88);color:#fff;font-size:52px;font-weight:600;letter-spacing:-.012em;line-height:1.3;text-align:center;box-shadow:0 12px 40px rgba(0,0,0,.28)}
.cap.two{font-size:47px}
.cap em{font-style:normal;color:#ffd447}
.up{color:#ff7d5f}.down{color:#93b3ff}.same{color:#d4d4da}
.mono{font-family:'Cascadia Mono','Consolas',monospace;font-size:.86em;letter-spacing:0}
.chip{position:absolute;left:64px;top:52px;display:flex;align-items:center;gap:14px;padding:12px 24px 13px 14px;border-radius:999px;background:rgba(255,255,255,.96);
  color:#141416;font-size:31px;font-weight:700;letter-spacing:-.01em;box-shadow:0 6px 24px rgba(0,0,0,.18)}
.chip b{display:inline-grid;place-items:center;width:40px;height:40px;border-radius:50%;background:#141416;color:#fff;font-size:24px;font-weight:800}
.label{position:absolute;left:64px;top:52px;padding:12px 24px 13px;border-radius:14px;background:#ffd447;color:#141416;font-size:30px;font-weight:700;box-shadow:0 6px 24px rgba(0,0,0,.18)}
.label.right{left:auto;right:64px}
.label.under{top:124px}
.test{position:absolute;right:40px;top:36px;padding:8px 18px;border-radius:10px;background:rgba(214,32,32,.9);color:#fff;font-size:26px;font-weight:800;letter-spacing:.04em}
.api{position:absolute;right:64px;top:132px;width:640px;padding:28px 32px 30px;border-radius:22px;background:rgba(255,255,255,.97);color:#141416;box-shadow:0 18px 50px rgba(0,0,0,.25)}
.api h3{font-size:30px;font-weight:800;letter-spacing:-.01em;margin-bottom:6px}
.api p{font-size:24px;font-weight:500;color:#55555c;margin-bottom:18px}
.api code{display:block;font-family:'Cascadia Mono','Consolas',monospace;font-size:25px;color:#141416;background:#f1efe9;border-radius:10px;padding:10px 14px;margin-top:10px}
.api code i{font-style:normal;color:#8a8a92}
.legend{position:absolute;right:64px;top:132px;padding:26px 34px 28px;border-radius:22px;background:rgba(255,255,255,.97);color:#141416;box-shadow:0 18px 50px rgba(0,0,0,.25)}
.legend h3{font-size:28px;font-weight:800;letter-spacing:-.01em;margin-bottom:6px}
.legend .row{display:flex;align-items:center;gap:20px;margin-top:14px;font-size:32px;font-weight:700}
.legend img{width:64px;height:64px;image-rendering:pixelated;border-radius:5px;box-shadow:0 4px 12px rgba(0,0,0,.18)}
.legend .up{color:#c8371d}.legend .down{color:#2347b5}.legend .same{color:#4a4a50}
`;

const page = (body, css = '') => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>${BASE_CSS}${css}</style></head><body>${body}</body></html>`;

// 오버레이 종류별 HTML. 반환: { html, sel }
export function overlayHtml(o) {
  switch (o.kind) {
    case 'caption':
      return { html: page(`<div class="cap${o.text.includes('\n') ? ' two' : ''}">${rich(o.text)}</div>`), sel: '.cap' };
    case 'chapter':
      return { html: page(`<div class="chip"><b>${esc(o.n)}</b>${esc(o.text)}</div>`), sel: '.chip' };
    case 'label':
      return { html: page(`<div class="label${o.pos ? ' ' + o.pos : ''}">${rich(o.text)}</div>`), sel: '.label' };
    case 'test':
      return { html: page(`<div class="test">${esc(o.text)}</div>`), sel: '.test' };
    case 'legend': {
      const name = { up: '빨강', down: '파랑', same: '회색' };
      const rows = o.rows.map(([dir, text]) => `<div class="row"><img data-rank="${Number(o.rank) || 7}" data-dir="${dir}"><span><b class="${dir}">${name[dir]}</b> ${esc(text)}</span></div>`).join('');
      return { html: page(`<div class="legend"><h3>${esc(o.title)}</h3>${rows}</div><script>${FAVICON_JS}</script>`), sel: '.legend' };
    }
    case 'api':
      return {
        html: page(`<div class="api"><h3>${esc(o.title)}</h3><p>${esc(o.sub)}</p>${o.lines.map((l) => `<code>${esc(l[0])} <i>${esc(l[1] || '')}</i></code>`).join('')}</div>`),
        sel: '.api',
      };
    default:
      throw new Error(`알 수 없는 오버레이: ${o.kind}`);
  }
}

// 오버레이 PNG를 요소 크기로 잘라 저장한다. 반환: [{ ...o, png, x, y, w, h }]
export async function renderOverlays(hb, list, dir) {
  const p = await hb.newPage({ width: OUT_W, height: OUT_H, transparent: true });
  const out = [];
  try {
    for (const [i, o] of list.entries()) {
      const { html, sel } = overlayHtml(o);
      await p.setHtml(html);
      const r = await p.evaluate(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
      // 그림자까지 담기게 여백을 둔다.
      const m = 48;
      const x = Math.max(0, Math.floor(r.x - m)), y = Math.max(0, Math.floor(r.y - m));
      const w = Math.min(OUT_W - x, Math.ceil(r.w + m * 2)), h = Math.min(OUT_H - y, Math.ceil(r.h + m * 2));
      const file = path.join(dir, `ov-${String(i).padStart(2, '0')}-${o.kind}.png`);
      writeFileSync(file, await p.png({ x, y, width: w, height: h }));
      // 화면에 실제로 보이는 글자(품질 점검용)와 요소 상자(여백 제외)
      const shown = await p.evaluate('document.body.innerText.trim()');
      out.push({ ...o, png: file, x, y, w, h, shown, box: r });
    }
  } finally {
    await p.close();
  }
  return out;
}

// HTML 장면을 프레임마다 멈춰 찍어 영상으로 만든다. 페이지의 CSS 애니메이션은 시각을 직접 맞추고,
// window.seek(t)가 있으면 함께 부른다(스크롤 같은 JS 움직임). 반환: { shown } 장면에 보이는 글자.
export async function renderScene(hb, html, { duration, fps = 60, out, size = { w: OUT_W, h: OUT_H } }) {
  const p = await hb.newPage({ width: size.w, height: size.h });
  await p.setHtml(html);
  await p.evaluate('document.getAnimations().forEach((a) => a.pause()), true');
  const shown = await p.evaluate('document.body.innerText.trim()');
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', 'pipe:', '-c:v', 'libx264', '-preset', 'fast', '-crf', '10', '-pix_fmt', 'yuv444p', '-r', String(fps), out], { stdio: ['pipe', 'ignore', 'pipe'] });
  let err = '';
  ff.stderr.on('data', (d) => (err += d));
  const done = new Promise((res, rej) => ff.on('exit', (c) => (c === 0 ? res() : rej(new Error(`장면 인코딩 실패: ${err}`)))));
  const n = Math.round(duration * fps);
  try {
    for (let i = 0; i < n; i++) {
      const t = i / fps;
      await p.evaluate(`(() => { const ms = ${t * 1000}; document.getAnimations().forEach((a) => { a.currentTime = ms; }); if (window.seek) window.seek(${t}); return new Promise((r) => requestAnimationFrame(() => r(true))); })()`);
      const png = await p.png();
      if (!ff.stdin.write(png)) await new Promise((r) => ff.stdin.once('drain', r));
    }
  } finally {
    ff.stdin.end();
    await p.close();
  }
  await done;
  return { shown };
}
