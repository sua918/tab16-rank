// 시연 영상 원본 녹화. 실제 Chrome(깨끗한 임시 프로필, 배율 2) 창 하나를 화면 밖에 띄우고 창만 녹화하면서,
// 스토리보드의 동작(입력·클릭·스크롤·탭 고정·옆 브랜드 탭·자동 갱신)을 사람처럼 실행한다.
// 결과: <out>/<세션>/capture.mkv(원본, VFR), timeline.json(동작 시각·커서 좌표·요소 위치).
// 사용: node deliverables/M6/pipeline/record.mjs --config pipeline/config.test.json --out <작업 폴더> [--only main|refresh|assets]
import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { launchChrome } from './lib/chrome.mjs';
import { startCapture } from './lib/capture.mjs';
import { startMockApp } from './lib/app.mjs';
import { createHuman } from './lib/human.mjs';
import { launchHeadless } from './lib/headless.mjs';

const { values: argv } = parseArgs({ options: { config: { type: 'string' }, out: { type: 'string' }, only: { type: 'string' }, keep: { type: 'boolean' } } });
const cfg = JSON.parse(readFileSync(argv.config, 'utf8'));
const OUT = path.resolve(argv.out);
if (cfg.main.app.type !== 'mock' && !/^https?:\/\/[^()\s]+$/.test(cfg.main.app.base || '')) {
  throw new Error(`${argv.config}의 main.app.base에 배포 주소를 넣으세요(지금: ${cfg.main.app.base})`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const enc = encodeURIComponent;

// 캘리브레이션 겸 동기화 화면: 흰 바탕에 위치를 아는 초록 사각형. 녹화가 시작되면 바탕을 자홍색으로 바꿔
// 편집 단계가 그 프레임을 찾아 스크립트 시각과 녹화 시각을 맞춘다.
const CAL = 'data:text/html;charset=utf-8,' + enc('<title>준비</title><body style="margin:0;background:#fff"><div style="position:fixed;left:100px;top:100px;width:40px;height:40px;background:#00ff00"></div><div style="position:fixed;left:500px;top:300px;width:40px;height:40px;background:#00ff00"></div>');

async function waitExpr(page, expr, ms = 15000, label = expr) {
  const end = Date.now() + ms;
  for (;;) {
    try {
      const v = await page.evaluate(expr);
      if (v) return v;
    } catch {}
    if (Date.now() > end) throw new Error(`기다리다 시간 초과: ${label}`);
    await sleep(100);
  }
}
const rectOf = (page, sel, nth = 0) =>
  page.evaluate(`(() => { const el = document.querySelectorAll(${JSON.stringify(sel)})[${nth}]; if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);

function makeSession(name) {
  const dir = path.join(OUT, name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const events = [];
  const mark = (id, extra = {}) => {
    events.push({ t: performance.now(), type: 'mark', id, ...extra });
    console.log(`[${name}] ${id}`);
  };
  return { name, dir, events, mark };
}

async function begin(sess, startUrl = CAL) {
  const chrome = await launchChrome({ profileDir: path.join(sess.dir, 'profile'), dsf: cfg.dsf, startUrl });
  try {
    const [first] = await chrome.pages();
    const page = await chrome.attach(first.targetId);
    await waitExpr(page, 'document.readyState === "complete"');
    const metrics = await page.evaluate('({ iw: innerWidth, ih: innerHeight, ow: outerWidth, oh: outerHeight, dpr: devicePixelRatio })');
    const cap = startCapture({ hwnd: chrome.window.hwnd, out: path.join(sess.dir, 'capture.mkv') });
    await cap.firstFrame;
    await sleep(700);
    // 동기화 표시: 바탕을 자홍색으로 바꾸고, 실제로 그려진 다음 프레임 시각을 기록한다.
    await page.evaluate('new Promise((r) => { document.body.style.background = "#ff00ff"; requestAnimationFrame(() => requestAnimationFrame(r)); })');
    sess.events.push({ t: performance.now(), type: 'sync', wall: new Date().toISOString() });
    await sleep(500);
    await page.evaluate('document.body.style.background = "#fff"');
    return { chrome, page, cap, metrics };
  } catch (e) {
    await chrome.close();
    throw e;
  }
}

async function finish(sess, { chrome, cap, metrics }, extra = {}) {
  sess.mark('end');
  await sleep(400);
  // 끝 표시: 지금 탭 위에 청록색 덮개를 잠깐 그린다. 화면이 멈춰 있으면 ffmpeg가 종료 요청('q')을 다음 프레임까지
  // 늦게 읽으므로 프레임을 만들어 바로 끝나게 하고, 편집 단계에서는 녹화 시각이 밀리지 않았는지 확인하는 데 쓴다.
  let poke = null;
  try {
    const [active] = (await chrome.listTabs()).filter((t) => t.active);
    const target = active && (await chrome.pages()).find((t) => t.url === active.url);
    if (target) {
      const p = await chrome.attach(target.targetId);
      await p.evaluate('new Promise((r) => { const d = document.createElement("div"); d.id = "rec-end"; d.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:#00ffff"; document.documentElement.appendChild(d); requestAnimationFrame(() => requestAnimationFrame(r)); })');
      sess.events.push({ t: performance.now(), type: 'sync-end' });
      await sleep(300);
      poke = () => p.evaluate('(() => { const d = document.getElementById("rec-end"); d.style.background = d.style.background === "rgb(0, 255, 255)" ? "#00f0f0" : "#00ffff"; })()');
    }
  } catch {}
  const code = await cap.stop(poke);
  writeFileSync(path.join(sess.dir, 'capture.log'), cap.log());
  if (code !== 0) console.log(`[${sess.name}] ffmpeg 종료 코드 ${code}`);
  const tabs = await chrome.listTabs().catch(() => []);
  await chrome.close();
  if (!argv.keep) rmSync(path.join(sess.dir, 'profile'), { recursive: true, force: true });
  const t0 = sess.events[0]?.t ?? 0;
  const timeline = {
    session: sess.name,
    mode: cfg.mode,
    chrome: chrome.version,
    dsf: cfg.dsf,
    window: { w: chrome.window.w, h: chrome.window.h },
    // 페이지 보기 영역의 왼쪽 위(녹화 픽셀). Chrome 창 위쪽 탭 줄·주소창 높이만큼 내려온다.
    viewport: { x: Math.round(((metrics.ow - metrics.iw) / 2) * metrics.dpr), y: Math.round((metrics.oh - metrics.ih) * metrics.dpr), w: metrics.iw, h: metrics.ih },
    calibration: [{ x: 100, y: 100, w: 40, h: 40 }, { x: 500, y: 300, w: 40, h: 40 }],
    focusGuard: chrome.guardLog,
    tabsAtEnd: tabs,
    ...extra,
    events: sess.events.map((e) => ({ ...e, t: Number((e.t - t0).toFixed(1)) })),
  };
  writeFileSync(path.join(sess.dir, 'timeline.json'), JSON.stringify(timeline, null, 1));
  const stolen = chrome.guardLog.filter((l) => l.split('\t')[1] === 'stolen');
  console.log(`[${sess.name}] 저장: ${sess.dir} (녹화 창이 포커스를 가져간 횟수 ${stolen.length}${stolen.length ? ', 기록: focusGuard' : ''})`);
}

// 세션 1: 실제 사용 흐름(첫 화면 입력 → 브랜드 → 카테고리 탭 → 탭 고정 → 근거 → 옆 브랜드 탭 → 카테고리 → 다른 브랜드 탭)
async function recordMain() {
  const c = cfg.main;
  const app = c.app.type === 'mock' ? await startMockApp(c.app) : null;
  const base = app ? app.base : c.app.base.replace(/\/$/, '');
  const sess = makeSession('main');
  const s = await begin(sess);
  const { chrome, page } = s;
  const human = createHuman(page, sess.events, { seed: cfg.seed });
  const rect = async (id, sel, nth) => sess.events.push({ t: performance.now(), type: 'rect', id, rect: await rectOf(page, sel, nth) });
  const tabUrl = `${base}/brand/${enc(c.brand)}/${enc(c.category)}`;
  try {
    // 첫 화면
    await page.send('Page.navigate', { url: `${base}/` });
    await waitExpr(page, `location.pathname === "/" && document.readyState === "complete"`);
    sess.mark('home');
    await rect('home-input', 'form.find input');
    await rect('home-title', '.home h1');
    await rect('home-one', '.home .one');
    await sleep(1800);
    const inp = await rectOf(page, 'form.find input');
    await human.moveTo(inp.x + 60, inp.y + inp.h / 2);
    await sleep(120);
    await human.click();
    await sleep(350);
    sess.mark('type-start');
    await human.type(c.query);
    sess.mark('type-end');
    await sleep(500);
    const btn = await rectOf(page, 'form.find button');
    await human.moveTo(btn.x + btn.w / 2, btn.y + btn.h / 2);
    await sleep(180);
    await human.click();
    sess.mark('submit');
    // 브랜드 주소(검색 결과가 하나면 바로 이동)
    await waitExpr(page, `location.pathname.startsWith("/brand/") && document.readyState === "complete" && !!document.querySelector(".list li a")`, 20000, '브랜드 주소');
    sess.mark('brand');
    await rect('brand-list', '.list');
    await rect('brand-row', '.list li');
    await sleep(3100);
    const link = await rectOf(page, `.list li a[href*="${enc(c.category)}"]`);
    await human.moveTo(link.x + Math.min(link.w / 2, 70), link.y + link.h / 2);
    await sleep(300);
    await human.click();
    sess.mark('open-tab');
    await waitExpr(page, `!!document.documentElement.dataset.tab16`, 20000, '탭 파비콘');
    sess.mark('tab-ready', { title: await page.evaluate('document.title') });
    await rect('hero', '.hero');
    await rect('hero-icon', '.hero img');
    await rect('rank', '.rank');
    await rect('lede', '.lede');
    await rect('cite1', '.cite');
    // 마우스를 본문 오른쪽 빈 곳으로 비켜 두고, 탭 제목·파비콘을 읽을 시간을 둔다(자막 3개: 탭이 순위표가 됨, 제목 읽기, 파비콘 색).
    await human.moveTo(s.metrics.iw - 140, 300);
    await sleep(8000);
    sess.mark('pin1');
    sess.events.push({ t: performance.now(), type: 'pin', url: tabUrl });
    const p1 = await chrome.pin(`/brand/${enc(c.brand)}/${enc(c.category)}`);
    if (!p1.ok) throw new Error(p1.reason);
    sess.mark('pin1-done');
    await sleep(2600);

    // 순위 변동 근거: 요약 문장 → 근거 행(추월함·추월당함) → 출처 줄
    const lede = await rectOf(page, '.lede');
    await human.moveTo(lede.x + lede.w * 0.55, Math.min(lede.y + 30, s.metrics.ih - 60));
    await sleep(200);
    await human.wheel(Math.round(lede.y - 70));
    await sleep(700);
    sess.mark('lede');
    await rect('lede', '.lede');
    await rect('cite1', '.cite');
    await sleep(3200);
    if (c.clickGenRankLink) {
      const g = await rectOf(page, '.cite a');
      await human.moveTo(g.x + g.w / 2, g.y + g.h / 2);
      await sleep(400);
      await human.click();
      sess.mark('genrank-open');
      await waitExpr(page, `location.hostname.endsWith("genrank.com") && document.readyState === "complete"`, 20000, 'GenRank.com 원본');
      await sleep(2600);
      sess.mark('genrank-shown');
      await page.send('Page.navigate', { url: tabUrl });
      await waitExpr(page, `!!document.documentElement.dataset.tab16`, 20000, '탭으로 돌아옴');
      await sleep(600);
      const l2 = await rectOf(page, '.lede');
      await human.wheel(Math.round(l2.y - 70));
      await sleep(700);
    }
    const ladder = await rectOf(page, '.ladder');
    await human.wheel(Math.round(ladder.y - 110));
    await sleep(800);
    sess.mark('ladder');
    await rect('ladder', '.ladder');
    await rect('ladder-me', '.ladder li.me');
    const tags = await page.evaluate('document.querySelectorAll(".ladder .tag").length');
    for (let i = 0; i < tags; i++) await rect(`tag-${i}`, '.ladder .tag', i);
    sess.mark('tags', { texts: await page.evaluate('[...document.querySelectorAll(".ladder .tag")].map((e) => e.textContent.trim())') });
    await rect('cite2', '.ladder + .cite');
    const lr = await rectOf(page, '.ladder li.me');
    await human.moveTo(lr.x + lr.w * 0.62, lr.y + lr.h / 2);
    await sleep(5200);

    // 옆 브랜드 탭
    const act = await rectOf(page, '.act');
    await human.wheel(Math.round(act.y - 90));
    await sleep(800);
    sess.mark('act');
    await rect('act', '.act');
    await rect('act-button', '.act button');
    await sleep(900);
    const before = new Set((await chrome.pages()).map((t) => t.targetId));
    const urls = JSON.parse(await page.evaluate('document.querySelector(".act button").getAttribute("data-open-tabs")'));
    let opened = [];
    const waitOpened = async (n, ms) => {
      for (let i = 0; i < ms / 200; i++) {
        await sleep(200);
        opened = (await chrome.pages()).filter((t) => !before.has(t.targetId));
        if (opened.length >= n) break;
      }
    };
    if (c.neighborsVia === 'button') {
      // 버튼 한 번으로 두 탭을 연다. 실제 Chrome은 클릭 한 번에 새 창 하나만 허용해 두 번째가 막힐 수 있다.
      const ab = await rectOf(page, '.act button');
      await human.moveTo(ab.x + ab.w / 2, ab.y + ab.h / 2);
      await sleep(350);
      await human.click();
      sess.mark('open-neighbors');
      await waitOpened(urls.length, 2000);
      if (opened.length < urls.length) {
        sess.mark('popup-blocked', { opened: opened.length });
        await chrome.activate(`/brand/${enc(c.brand)}/${enc(c.category)}`);
        await sleep(700);
        for (let i = opened.length; i < urls.length; i++) {
          const a = await rectOf(page, '.act .pair a', i);
          await human.moveTo(a.x + a.w / 2, a.y + a.h / 2);
          await sleep(300);
          await human.click();
          await sleep(900);
        }
        await waitOpened(urls.length, 6000);
      }
    } else {
      // 버튼 아래 '○위 ○○ 탭' 링크 두 개를 Ctrl+클릭해 지금 탭을 유지한 채 뒤쪽 새 탭으로 연다.
      sess.mark('open-neighbors');
      for (let i = 0; i < urls.length; i++) {
        const a = await rectOf(page, '.act .pair a', i);
        await human.moveTo(a.x + Math.min(a.w / 2, 60), a.y + a.h / 2);
        await sleep(320);
        await human.click({ modifiers: 2 });
        sess.mark(`neighbor-click-${i}`);
        await sleep(650);
      }
      await waitOpened(urls.length, 6000);
    }
    if (opened.length < urls.length) throw new Error(`옆 브랜드 탭이 ${opened.length}개만 열렸습니다`);
    for (const t of opened) {
      const p = await chrome.attach(t.targetId);
      await waitExpr(p, `!!document.documentElement.dataset.tab16`, 20000, '옆 브랜드 탭 파비콘');
    }
    sess.mark('neighbors-ready', { urls });
    // 본문을 맨 위(순위 머리 부분)로 올린다. 탭 줄을 확대한 화면 아래쪽에 검은 버튼이 남아 자막처럼 보이지 않게 한다.
    await sleep(300);
    await human.wheel(-Math.round(await page.evaluate('scrollY')));
    await sleep(500);
    for (const [i, u] of urls.entries()) {
      sess.events.push({ t: performance.now(), type: 'pin', url: base + u });
      sess.mark(`pin${i + 2}`);
      const r = await chrome.pin(u.split('?')[0]);
      if (!r.ok) throw new Error(r.reason);
      await sleep(900);
    }
    await chrome.activate(`/brand/${enc(c.brand)}/${enc(c.category)}`);
    sess.mark('three-pinned');
    await sleep(2800);

    // 카테고리 주소 → 다른 브랜드를 눌러 그 브랜드의 탭이 되는 순간(첫 장면 후보)
    // background: true가 아니면 Chrome이 창을 활성화해 사용자의 포커스를 가져갈 수 있다. 뒤에서 만들고 탭만 선택한다.
    const { targetId } = await chrome.cdp.send('Target.createTarget', { url: `${base}/category/${enc(c.category)}`, background: true });
    const cp = await chrome.attach(targetId);
    await waitExpr(cp, `location.pathname.startsWith("/category/") && document.readyState === "complete"`, 20000, '카테고리 주소');
    await chrome.activate(`/category/${enc(c.category)}`);
    sess.mark('category');
    const human2 = createHuman(cp, sess.events, { seed: cfg.seed + 1 });
    sess.events.push({ t: performance.now(), type: 'page', targetId });
    await sleep(1500);
    const row = await rectOf(cp, `.list li a[href*="/brand/${enc(c.categoryClickBrand)}/"]`);
    human2.place(s.metrics.iw - 160, s.metrics.ih - 80);
    await human2.moveTo(row.x + Math.min(row.w / 2, 80), row.y + row.h / 2);
    await sleep(350);
    await human2.click();
    sess.mark('hook-open');
    await waitExpr(cp, `!!document.documentElement.dataset.tab16`, 20000, '다른 브랜드 탭');
    sess.mark('hook-ready', { title: await cp.evaluate('document.title') });
    await sleep(3200);
    await finish(sess, s, { base });
  } catch (e) {
    await finish(sess, s, { base, error: String(e.stack || e) }).catch(() => {});
    throw e;
  } finally {
    app?.stop();
  }
}

// 세션 2: 새 측정 주 자동 갱신(모의 데이터 재현). 위·나·아래 브랜드 탭 3개를 고정해 두고 아무것도 누르지 않은 채,
// 모의 GenRank API의 측정 주를 다음 주로 넘기면 열린 탭이 새로 고침 없이 파비콘·제목·본문을 바꾸는 모습을 찍는다.
async function recordRefresh() {
  const c = cfg.refresh;
  const app = await startMockApp(c.app);
  const sess = makeSession('refresh');
  const s = await begin(sess);
  const { chrome, page } = s;
  const u = (slug) => `${app.base}/brand/${enc(slug)}/${enc(c.category)}`;
  try {
    await page.send('Page.navigate', { url: u(c.above) });
    await waitExpr(page, `!!document.documentElement.dataset.tab16`);
    const pages = [{ slug: c.above, page }];
    for (const slug of [c.brand, c.below]) {
      const { targetId } = await chrome.cdp.send('Target.createTarget', { url: u(slug), background: true });
      const p = await chrome.attach(targetId);
      await waitExpr(p, `!!document.documentElement.dataset.tab16`);
      pages.push({ slug, page: p });
    }
    for (const slug of [c.above, c.brand, c.below]) await chrome.pin(`/brand/${enc(slug)}/`);
    await chrome.activate(`/brand/${enc(c.brand)}/`);
    const me = pages.find((p) => p.slug === c.brand).page;
    await me.evaluate('scrollTo(0, 0)');
    await sleep(1500);
    const titles = async () => Promise.all(pages.map(async (p) => [p.slug, await p.page.evaluate('document.title')]));
    sess.mark('pre', { titles: await titles() });
    await sleep(1500);
    sess.mark('trigger', { week: c.toWeek });
    await app.setWeek(c.toWeek);
    const start = Object.fromEntries(await titles());
    const changed = new Set();
    for (let i = 0; i < 300 && changed.size < pages.length; i++) {
      await sleep(100);
      for (const [slug, title] of await titles()) {
        if (!changed.has(slug) && title !== start[slug]) {
          changed.add(slug);
          sess.mark(`changed:${slug}`, { title });
        }
      }
    }
    await waitExpr(me, `!document.getElementById("tab16-fresh").hidden`, 15000, '새 측정 주 안내');
    sess.mark('fresh-shown');
    sess.events.push({ t: performance.now(), type: 'rect', id: 'fresh', rect: await rectOf(me, '#tab16-fresh') });
    sess.events.push({ t: performance.now(), type: 'rect', id: 'hero-icon', rect: await rectOf(me, '.hero img') });
    sess.events.push({ t: performance.now(), type: 'rect', id: 'hero', rect: await rectOf(me, '.hero') });
    // 마지막 자막(/runs 확인, 최대 약 25분) 두 줄을 읽을 시간
    await sleep(7700);
    await finish(sess, s, { base: app.base });
  } catch (e) {
    await finish(sess, s, { base: app.base, error: String(e.stack || e) }).catch(() => {});
    throw e;
  } finally {
    app.stop();
  }
}

// 자산: 모바일 화면(390x844, 배율 3, 페이지 전체)과 og:image, 공유 미리보기에 쓸 제목·설명. 창 없는 헤드리스 Chrome으로 찍는다.
async function recordAssets() {
  const c = cfg.main;
  const app = c.app.type === 'mock' ? await startMockApp(c.app) : null;
  const base = app ? app.base : c.app.base.replace(/\/$/, '');
  const dir = path.join(OUT, 'assets');
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const hb = await launchHeadless();
  try {
    const tabPath = `/brand/${enc(c.brand)}/${enc(c.category)}`;
    const m = await hb.newPage({ width: 390, height: 844, dpr: 3, mobile: true });
    await m.goto(base + tabPath);
    await waitExpr(m, '!!document.documentElement.dataset.tab16', 20000, '모바일 탭 파비콘');
    await sleep(500);
    const h = await m.evaluate('Math.ceil(document.documentElement.scrollHeight)');
    writeFileSync(path.join(dir, 'mobile-brand.png'), await m.png({ x: 0, y: 0, width: 390, height: Math.min(h, 4000) }, true));
    const meta = await m.evaluate(`(() => { const g = (p) => document.querySelector('meta[property="' + p + '"]')?.content || ''; return { title: document.title, ogTitle: g('og:title'), ogDescription: g('og:description'), ogImage: g('og:image'), ogUrl: g('og:url') }; })()`);
    await m.close();
    const og = await fetch(meta.ogImage.replace(/^https?:\/\/[^/]+/, base));
    if (!og.ok) throw new Error(`og:image를 받지 못했습니다: ${og.status} ${meta.ogImage}`);
    writeFileSync(path.join(dir, 'og-brand.png'), Buffer.from(await og.arrayBuffer()));
    writeFileSync(path.join(dir, 'assets.json'), JSON.stringify({ base, path: tabPath, mobileHeightCss: h, ...meta }, null, 1));
    console.log(`[assets] 저장: ${dir}`);
  } finally {
    await hb.close();
    app?.stop();
  }
}

mkdirSync(OUT, { recursive: true });
if (!argv.only || argv.only === 'main') await recordMain();
if (!argv.only || argv.only === 'refresh') await recordRefresh();
if (!argv.only || argv.only === 'assets') await recordAssets();
process.exit(0);
