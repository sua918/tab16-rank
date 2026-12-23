// 시연 영상 편집·렌더. record.mjs의 녹화(capture.mkv, timeline.json, assets)를 storyboard.mjs대로 편집해
// 1920x1080 60fps H.264 MP4, 1초 간격 접촉 시트, 1280x720 썸네일을 만든다.
// 사용: node render.mjs --config config.test.json --in ../.work/test --out ../.work/test/render [--publish <폴더>]
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { findSync } from './lib/sync.mjs';
import { findFavicons } from './lib/tabstrip.mjs';
import { viewFor, makeCamera, cameraCommand } from './lib/camera.mjs';
import { assHeader, cursorEvents, rippleEvents, ringEvents, arrowEvents } from './lib/ass.mjs';
import { launchHeadless } from './lib/headless.mjs';
import { checkFonts, renderOverlays, renderScene } from './lib/overlays.mjs';
import { mobileScene, endScene, thumbScene } from './lib/scenes.mjs';
import { renderMusic, loadAudio, addSfx, writeWav } from './lib/audio.mjs';
import { storyboard } from './storyboard.mjs';

const { values: argv } = parseArgs({ options: { config: { type: 'string' }, in: { type: 'string' }, out: { type: 'string' }, publish: { type: 'string' }, 'keep-shots': { type: 'boolean' } } });
const cfg = JSON.parse(readFileSync(argv.config, 'utf8'));
const IN = path.resolve(argv.in);
const OUT = path.resolve(argv.out);
const TEST = cfg.mode !== 'final';
const FPS = 60;
const CANVAS = { w: 2240, h: 1260 };
const WIN = { x: 150, y: 80, w: 1940, h: 1100 };
const OUTSZ = { w: 1920, h: 1080 };
mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log('[render]', ...a);
const ff = (args, opts = {}) => {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-v', 'error', '-y', ...args], { encoding: 'utf8', maxBuffer: 256 << 20, ...opts });
  if (r.status !== 0) throw new Error(`ffmpeg 실패(${r.status}): ${args.join(' ').slice(0, 400)}\n${(r.stderr || '').slice(-3000)}`);
  return r;
};
const fresh = (out, ...ins) => existsSync(out) && ins.every((i) => statSync(i).mtimeMs <= statSync(out).mtimeMs);
// 내용이 같으면 다시 쓰지 않는다(파일 시각이 그대로라 샷을 다시 인코딩하지 않는다).
const writeIfChanged = (file, data) => {
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
  if (!existsSync(file) || !readFileSync(file).equals(buf)) writeFileSync(file, buf);
};

checkFonts();

// ── 세션 읽기: 타임라인, 동기화, 고정 프레임레이트 변환
const S = {};
for (const name of ['main', 'refresh']) {
  const dir = path.join(IN, name);
  const tl = JSON.parse(readFileSync(path.join(dir, 'timeline.json'), 'utf8'));
  if (tl.error) throw new Error(`${name} 녹화에 오류가 있습니다: ${tl.error}`);
  const cap = path.join(dir, 'capture.mkv');
  const sync = findSync(cap, tl.viewport);
  const cfr = path.join(OUT, `${name}-cfr.mkv`);
  if (!fresh(cfr, cap)) {
    log(`${name}: 60fps 변환`);
    ff(['-i', cap, '-vf', `fps=${FPS}`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '8', '-pix_fmt', 'yuv444p', cfr]);
  }
  const marks = Object.fromEntries(tl.events.filter((e) => e.type === 'mark').map((e) => [e.id, e]));
  S[name] = { dir, tl, cap, cfr, sync, marks };
  log(`${name}: 동기화 ${sync.start.toFixed(3)}초, 끝 표시 오차 ${sync.end != null ? ((sync.end - sync.start - tl.events.find((e) => e.type === 'sync-end').t / 1000) * 1000).toFixed(0) + 'ms' : '없음'}`);
}
const assets = JSON.parse(readFileSync(path.join(IN, 'assets', 'assets.json'), 'utf8'));

// ── 좌표 변환과 스토리보드 문맥
const toCanvas = (name, r) => {
  const { viewport: vp, dsf } = S[name].tl;
  return { x: WIN.x + vp.x + r.x * dsf, y: WIN.y + vp.y + r.y * dsf, w: r.w * dsf, h: r.h * dsf };
};
const favCache = new Map();
const ctx = {
  cfg,
  story: cfg.story,
  win: WIN,
  m(name, id) {
    const e = S[name].marks[id];
    if (!e) throw new Error(`${name} 타임라인에 표시가 없습니다: ${id}`);
    return e.t / 1000;
  },
  title: (name, id) => S[name].marks[id]?.title,
  data: (name, id) => S[name].marks[id],
  rect(name, id, nearT = Infinity) {
    const list = S[name].tl.events.filter((e) => e.type === 'rect' && e.id === id && e.rect);
    if (!list.length) throw new Error(`${name} 타임라인에 위치가 없습니다: ${id}`);
    const before = list.filter((e) => e.t / 1000 <= nearT + 0.6);
    return toCanvas(name, (before[before.length - 1] || list[0]).rect);
  },
  fav(name, t) {
    const key = `${name}@${t.toFixed(3)}`;
    if (!favCache.has(key)) {
      const list = findFavicons(S[name].cfr, S[name].sync.start + t).map((f) => ({ ...f, x0: f.x0 + WIN.x, x1: f.x1 + WIN.x, y0: f.y0 + WIN.y, y1: f.y1 + WIN.y, cx: f.cx + WIN.x, cy: f.cy + WIN.y }));
      if (!list.length) throw new Error(`${name} ${t.toFixed(2)}초 프레임에서 순위 파비콘을 찾지 못했습니다`);
      favCache.set(key, list);
    }
    return favCache.get(key);
  },
  click(name, i) {
    const e = S[name].tl.events.filter((x) => x.type === 'click')[i];
    if (!e) throw new Error(`${name} 클릭 ${i}번이 없습니다`);
    const p = toCanvas(name, { x: e.x, y: e.y, w: 0, h: 0 });
    return { t: e.t / 1000, x: p.x, y: p.y };
  },
};
const shots = storyboard(ctx);

// ── 커서 경로: 녹화된 이동 + 탭 고정 동작(브라우저 UI라 CDP로 누를 수 없어 커서 움직임만 그림)
function cursorPath(name, pins = []) {
  const samples = S[name].tl.events.filter((e) => e.type === 'cursor').map((e) => ({ t: e.t / 1000, ...toCanvas(name, { x: e.x, y: e.y, w: 0, h: 0 }) }));
  const base = (t) => {
    if (!samples.length || t < samples[0].t) return null;
    let lo = 0, hi = samples.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (samples[mid].t <= t) lo = mid;
      else hi = mid - 1;
    }
    const a = samples[lo], b = samples[lo + 1];
    if (b && b.t - a.t < 0.08) {
      const u = (t - a.t) / (b.t - a.t);
      return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
    }
    return { x: a.x, y: a.y };
  };
  const mj = (u) => u * u * u * (10 - 15 * u + 6 * u * u);
  const segs = [];
  for (const p of pins) {
    const g0 = p.t - 1.0, g1 = p.t - 0.12, b0 = p.done + 0.35, b1 = p.done + 1.15;
    segs.push({ t0: g0, t1: g1, from: () => base(g0), to: () => p.target, arc: -60 });
    segs.push({ t0: g1, t1: b0, from: () => p.target, to: () => p.target, arc: 0 });
    segs.push({ t0: b0, t1: b1, from: () => p.target, to: () => base(b1), arc: 40 });
  }
  return (t) => {
    const s = segs.find((x) => t >= x.t0 && t < x.t1);
    if (!s) return base(t);
    const a = s.from(), b = s.to();
    if (!a || !b) return b || a;
    const u = mj((t - s.t0) / (s.t1 - s.t0));
    // 직선이 아니라 살짝 휘어 움직인다(사람 손목 궤적)
    const nx = -(b.y - a.y), ny = b.x - a.x, len = Math.hypot(nx, ny) || 1;
    const bow = Math.sin(Math.PI * u) * s.arc;
    return { x: a.x + (b.x - a.x) * u + (nx / len) * bow, y: a.y + (b.y - a.y) * u + (ny / len) * bow };
  };
}

// ── 출력 타임라인: 샷 시작·끝(전환 겹침 반영)
let cursorT = 0;
for (const [i, s] of shots.entries()) {
  s.dur = s.scene ? s.dur : s.to - s.from;
  s.xf = i === 0 ? 0 : s.xf || 0;
  s.out0 = i === 0 ? 0 : cursorT - s.xf;
  s.out1 = s.out0 + s.dur;
  cursorT = s.out1;
  s.outT = (t) => s.out0 + (s.scene ? t : t - s.from);
}
const TOTAL = cursorT;
log(`총 길이 ${TOTAL.toFixed(2)}초: ` + shots.map((s) => `${s.id} ${s.out0.toFixed(1)}~${s.out1.toFixed(1)}`).join(', '));

// ── 샷 렌더
const shotDir = path.join(OUT, 'shots');
mkdirSync(shotDir, { recursive: true });
const hb = await launchHeadless();
const sfxEvents = [];
try {
  // 배경: 부드러운 그라데이션 + 창 그림자, 창 자리는 둥근 모서리로 뚫어 둔다(창 위에 덮는 판).
  const fg = path.join(OUT, 'frame-fg.png');
  {
    const p = await hb.newPage({ width: CANVAS.w, height: CANVAS.h, transparent: true });
    const r = 22;
    await p.setHtml(`<!doctype html><html><body style="margin:0;width:${CANVAS.w}px;height:${CANVAS.h}px;overflow:hidden;background:transparent">
<svg width="${CANVAS.w}" height="${CANVAS.h}" xmlns="http://www.w3.org/2000/svg"><defs>
<radialGradient id="g" cx="35%" cy="30%" r="90%"><stop offset="0" stop-color="#f6f2ea"/><stop offset=".55" stop-color="#e9e3d6"/><stop offset="1" stop-color="#d9d0bf"/></radialGradient>
<filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="26"/></filter>
<mask id="m"><rect width="100%" height="100%" fill="#fff"/><rect x="${WIN.x}" y="${WIN.y}" width="${WIN.w}" height="${WIN.h}" rx="${r}" fill="#000"/></mask></defs>
<g mask="url(#m)"><rect width="100%" height="100%" fill="url(#g)"/>
<rect x="${WIN.x + 6}" y="${WIN.y + 22}" width="${WIN.w - 12}" height="${WIN.h}" rx="${r}" fill="rgba(40,28,8,.34)" filter="url(#s)"/></g></svg></body></html>`);
    writeIfChanged(fg, await p.png());
    await p.close();
  }

  for (const s of shots) {
    const file = path.join(shotDir, `${s.id}.mkv`);
    s.file = file;
    if (s.scene === 'mobile') {
      // 채팅 말풍선에 보일 주소. 주소창처럼 한글 경로를 풀어서 보인다.
      const shownUrl = (TEST ? assets.base : cfg.main.app.base).replace(/\/$/, '') + decodeURI(assets.path);
      s.shown = (await renderScene(hb, mobileScene({ mobilePng: path.join(IN, 'assets', 'mobile-brand.png'), ogPng: path.join(IN, 'assets', 'og-brand.png'), a: assets, shownUrl, duration: s.dur }), { duration: s.dur, fps: FPS, out: file })).shown;
      log(`샷 ${s.id} 완료`);
      continue;
    }
    if (s.scene === 'end') {
      const e = cfg.endcard;
      const icons = ctx.fav('main', ctx.m('main', 'three-pinned') + 0.5).slice(0, 3).map((f) => ({ rank: 0, dir: f.kind }));
      // 고정 탭 3개의 실제 순위·방향(타임라인의 옆 브랜드 링크와 탭 제목에서)
      const tabs = (S.main.tl.tabsAtEnd || []).filter((t) => t.pinned).sort((a, b) => a.index - b.index);
      tabs.slice(0, 3).forEach((t, i) => {
        const m = /([▲▼－])\s*\d*\s*·\s*(\d+)위/.exec(t.title || '');
        if (m && icons[i]) {
          icons[i].rank = Number(m[2]);
          icons[i].dir = m[1] === '▲' ? 'up' : m[1] === '▼' ? 'down' : 'same';
        }
      });
      // 위·나·아래 순서로 보이게 순위순으로 놓는다.
      if (icons.every((i) => i.rank > 0)) icons.sort((a, b) => a.rank - b.rank);
      s.shown = (await renderScene(hb, endScene({ title: '탭 16픽셀 순위표', tagline: '브랜드 주소를 탭으로 고정하면, 탭 줄에서 이번 주 AI 추천 순위가 보입니다', url: e.url, repo: e.repo, source: 'GenRank.com API 사용 · 출처: GenRank.com', note: `AI 추천 순위이며 품질·판매 순위가 아닙니다 · ${cfg.endcard.note || '협찬·광고 없음'}`, icons }), { duration: s.dur, fps: FPS, out: file })).shown;
      log(`샷 ${s.id} 완료`);
      continue;
    }
    const sess = S[s.session];
    const dir = path.join(shotDir, s.id);
    mkdirSync(dir, { recursive: true });
    const L = (t) => t - s.from;
    const keys = s.keys.map((k) => ({ t: Math.max(0, L(k.t)), dur: k.t < s.from ? 0 : k.dur, view: viewFor(CANVAS, k.rect, { maxZoom: k.maxZoom ?? 3.0, pad: k.pad ?? 1.18, anchor: k.anchor }) }));
    const cam = makeCamera(keys);
    const n = Math.round(s.dur * FPS);
    const cmds = [];
    for (let i = 0; i < n; i++) cmds.push(cameraCommand(i / FPS, cam(i / FPS), OUTSZ, CANVAS));
    writeIfChanged(path.join(dir, 'cmd.txt'), cmds.join('\n'));
    // 커서·클릭·강조
    const pos = cursorPath(s.session, s.pins || []);
    const ass = [assHeader(CANVAS)];
    ass.push(...cursorEvents((t) => pos(s.from + t), 0, s.dur, { scale: 1.55 }));
    for (const c of sess.tl.events.filter((e) => e.type === 'click')) {
      const t = c.t / 1000;
      if (t < s.from || t > s.to) continue;
      const p = toCanvas(s.session, { x: c.x, y: c.y, w: 0, h: 0 });
      ass.push(...rippleEvents(L(t), p.x, p.y));
      sfxEvents.push({ t: s.outT(t), type: 'click' });
    }
    for (const p of s.pins || []) {
      ass.push(...rippleEvents(L(p.t - 0.06), p.target.x, p.target.y, { right: true }));
      sfxEvents.push({ t: s.outT(p.t - 0.06), type: 'click', gain: 0.8 });
    }
    for (const e of s.effects || []) {
      if (e.t1 < s.from || e.t0 > s.to) continue;
      if (e.type === 'ring') ass.push(...ringEvents(L(e.t0), L(e.t1), e.rect, { pad: e.pad ?? 10 }));
      if (e.type === 'arrow') ass.push(...arrowEvents(L(e.t0), L(e.t1), e.tip, { dir: e.dir }));
    }
    for (const x of s.sfx || []) if (x.t >= s.from && x.t <= s.to) sfxEvents.push({ ...x, t: s.outT(x.t) });
    writeIfChanged(path.join(dir, 'shot.ass'), ass.join('\n') + '\n');
    const capFrom = sess.sync.start + s.from;
    if (!fresh(file, sess.cfr, path.join(dir, 'cmd.txt'), path.join(dir, 'shot.ass'), fg)) {
      ff(
        ['-ss', capFrom.toFixed(4), '-t', s.dur.toFixed(4), '-i', sess.cfr, '-framerate', String(FPS), '-loop', '1', '-i', fg,
          '-filter_complex',
          `[0:v]setpts=PTS-STARTPTS,format=yuv444p,pad=${CANVAS.w}:${CANVAS.h}:${WIN.x}:${WIN.y}:color=black[c];` +
          `[c][1:v]overlay=0:0:shortest=1:format=yuv444[cv];[cv]subtitles=shot.ass[cs];` +
          `[cs]sendcmd=f=cmd.txt,crop@c1=w=${CANVAS.w}:h=${CANVAS.h}:x=0:y=0,scale@cs=w=${OUTSZ.w}:h=${OUTSZ.h}:flags=lanczos,crop@c2=w=${OUTSZ.w}:h=${OUTSZ.h}:x=0:y=0,format=yuv444p[o]`,
          '-map', '[o]', '-r', String(FPS), '-frames:v', String(n), '-c:v', 'libx264', '-preset', 'fast', '-crf', '10', '-pix_fmt', 'yuv444p', file],
        { cwd: dir },
      );
    }
    log(`샷 ${s.id} 완료(${s.dur.toFixed(2)}초)`);
  }

  // ── 자막·라벨·안내 카드
  const ovList = [];
  for (const s of shots) {
    for (const c of s.captions || []) {
      const t0 = Math.max(s.out0 + (s.xf ? s.xf * 0.6 : 0), s.outT(c.t0));
      const t1 = Math.min(s.out1 - 0.05, s.outT(c.t1));
      if (t1 - t0 < 0.3) continue;
      ovList.push({ ...c, t0, t1 });
    }
  }
  if (TEST) ovList.push({ kind: 'test', text: 'TEST · 모의 데이터', t0: 0, t1: TOTAL });
  const ovDir = path.join(OUT, 'overlays');
  rmSync(ovDir, { recursive: true, force: true });
  mkdirSync(ovDir, { recursive: true });
  const overlays = await renderOverlays(hb, ovList, ovDir);

  // ── 썸네일: 고정 탭 3개(실제 탭 줄)와 주소창, 본문 위 탭 그림(브랜드 탭 제목 전체)이 보이는 창 윗부분 + 제목
  const hook = shots.find((s) => s.id === 'hook');
  const tabPng = path.join(OUT, 'thumb-tabs.png');
  ff(['-ss', (S.main.sync.start + ctx.m('main', 'three-pinned') + 1.0).toFixed(3), '-i', S.main.cfr, '-frames:v', '1', '-vf', `crop=${Math.min(WIN.w, 1200)}:282:0:0`, '-update', '1', tabPng]);
  {
    const p = await hb.newPage({ width: 1280, height: 720 });
    await p.setHtml(thumbScene({ tabPng, headline: '탭 16픽셀에<br><span>AI 추천 순위</span>가 뜹니다', sub: '탭 16픽셀 순위표 · GenRank.com API', badge: TEST ? 'TEST' : '' }));
    writeFileSync(path.join(OUT, 'thumbnail.png'), await p.png());
    hook.thumbText = await p.evaluate('document.body.innerText.trim()');
    await p.close();
  }
  hook.thumb = path.join(OUT, 'thumbnail.png');

  // ── 소리: 배경음(장면별 구성) + 효과음 → 음량 맞춤
  const sh = Object.fromEntries(shots.map((s) => [s.id, s]));
  const firstChange = sh.refresh.outT(Math.min(...['above', 'brand', 'below'].map((k) => ctx.m('refresh', 'changed:' + cfg.refresh[k]))));
  const sections = [
    { t: 0, pad: true, arp: true },
    { t: sh.use.out0 + 0.3, pad: true, arp: true, bass: true },
    { t: sh.use.out0 + 4.0, pad: true, arp: true, bass: true, drums: true },
    { t: sh.refresh.out0, pad: true, arp: true },
    { t: firstChange - 0.05, pad: true, arp: true, bass: true, drums: true },
    { t: sh.end.out0, pad: true, arp: true },
  ];
  // 설정에 music.file(CC0 등)이 있으면 그 음원을, 없으면 코드로 합성한 배경음을 쓴다.
  const musicFile = cfg.music?.file && path.resolve(path.dirname(path.resolve(argv.config)), cfg.music.file);
  const music = musicFile ? loadAudio(musicFile, TOTAL + 0.5, { fadeOutAt: TOTAL - 2.6 }) : renderMusic(TOTAL + 0.5, { sections, fadeOutAt: TOTAL - 2.6 });
  for (const s of shots.slice(1)) sfxEvents.push({ t: s.out0, type: 'whoosh', gain: 0.6 });
  addSfx(music, sfxEvents);
  const wav = path.join(OUT, 'mix.wav');
  writeWav(wav, music);
  const meas = spawnSync('ffmpeg', ['-hide_banner', '-i', wav, '-af', 'loudnorm=I=-16:TP=-3:LRA=11:print_format=json', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const j = JSON.parse(meas.slice(meas.lastIndexOf('{'), meas.lastIndexOf('}') + 1));
  const norm = path.join(OUT, 'mix-norm.wav');
  ff(['-i', wav, '-af', `loudnorm=I=-16:TP=-3:LRA=11:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}:linear=true`, '-ar', '48000', norm]);

  // ── 최종 합치기: 샷 전환(교차 페이드) → 오버레이 → 인코딩
  const inputs = [];
  const fc = [];
  shots.forEach((s, i) => {
    inputs.push('-i', s.file);
    fc.push(`[${i}:v]fps=${FPS},settb=AVTB,setpts=PTS-STARTPTS,format=yuv444p[v${i}]`);
  });
  let last = 'v0';
  shots.slice(1).forEach((s, k) => {
    const i = k + 1;
    fc.push(`[${last}][v${i}]xfade=transition=fade:duration=${s.xf.toFixed(3)}:offset=${s.out0.toFixed(4)}[x${i}]`);
    last = `x${i}`;
  });
  const base = shots.length;
  overlays.forEach((o, k) => {
    const d = o.t1 - o.t0;
    inputs.push('-framerate', String(FPS), '-loop', '1', '-t', (d + 0.1).toFixed(3), '-i', o.png);
    const slide = o.kind === 'caption' ? 14 : o.kind === 'test' ? 0 : 8;
    fc.push(`[${base + k}:v]format=rgba,fade=t=in:st=0:d=0.18:alpha=1,fade=t=out:st=${Math.max(0, d - 0.2).toFixed(3)}:d=0.2:alpha=1,setpts=PTS-STARTPTS+${o.t0.toFixed(4)}/TB[o${k}]`);
    fc.push(`[${last}][o${k}]overlay=x=${o.x}:y='${o.y}+${slide}*max(0,1-(t-${o.t0.toFixed(4)})/0.22)':enable='between(t,${o.t0.toFixed(4)},${o.t1.toFixed(4)})':eval=frame[y${k}]`);
    last = `y${k}`;
  });
  fc.push(`[${last}]format=yuv420p[vout]`);
  inputs.push('-i', norm);
  const name = TEST ? 'TEST-tab16-demo' : 'tab16-demo';
  const mp4 = path.join(OUT, `${name}.mp4`);
  writeFileSync(path.join(OUT, 'final-filter.txt'), fc.join(';\n'));
  log('최종 인코딩');
  ff([...inputs, '-filter_complex_script', path.join(OUT, 'final-filter.txt'), '-map', '[vout]', '-map', `${base + overlays.length}:a`, '-t', TOTAL.toFixed(3),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-g', String(FPS * 2),
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', mp4]);

  // ── 1초 간격 접촉 시트
  const rows = Math.ceil(TOTAL / 8);
  const sheet = path.join(OUT, `${name}-contact.png`);
  ff(['-i', mp4, '-vf', `fps=1,scale=320:-2,drawtext=fontfile='C\\:/Windows/Fonts/consola.ttf':text='%{pts\\:hms}':x=6:y=6:fontsize=16:fontcolor=white:box=1:boxcolor=black@0.6,tile=8x${rows}:padding=4:color=white`, '-frames:v', '1', '-update', '1', sheet]);

  // ── 보고용 기록
  const report = {
    mode: cfg.mode,
    total: TOTAL,
    file: mp4,
    shots: shots.map((s) => ({ id: s.id, session: s.session, scene: s.scene, from: s.from, to: s.to, out0: s.out0, out1: s.out1, xf: s.xf, shown: s.shown })),
    overlays: overlays.map((o) => ({ kind: o.kind, text: o.text || o.title || '', shown: o.shown, t0: o.t0, t1: o.t1, x: o.x, y: o.y, w: o.w, h: o.h, box: o.box })),
    thumbnail: { file: hook.thumb, shown: hook.thumbText },
    sfx: sfxEvents,
    music: musicFile ? { file: musicFile, credit: cfg.music.credit || '' } : { generated: 'lib/audio.mjs(코드 합성, 외부 음원 없음)' },
    loudnessIn: j,
    sync: Object.fromEntries(Object.entries(S).map(([k, v]) => [k, v.sync])),
    bases: Object.fromEntries(Object.entries(S).map(([k, v]) => [k, v.tl.base])),
    endcard: cfg.endcard,
  };
  writeFileSync(path.join(OUT, 'render.json'), JSON.stringify(report, null, 1));

  if (argv.publish) {
    const pub = path.resolve(argv.publish);
    mkdirSync(pub, { recursive: true });
    copyFileSync(mp4, path.join(pub, `${name}.mp4`));
    copyFileSync(sheet, path.join(pub, `${name}-contact.png`));
    copyFileSync(path.join(OUT, 'thumbnail.png'), path.join(pub, `${TEST ? 'TEST-' : ''}tab16-thumbnail.png`));
    log(`저장: ${pub}`);
  }
  log(`완료: ${mp4} (${TOTAL.toFixed(2)}초)`);
} finally {
  await hb.close();
}
