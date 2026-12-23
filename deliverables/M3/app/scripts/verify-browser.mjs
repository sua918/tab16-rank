// 실제 브라우저에서 '옆 브랜드도 탭으로 고정' 버튼이 팝업 차단 없이 위·아래 브랜드 탭을 모두 여는지 확인한다.
// Playwright는 Chromium을 --disable-popup-blocking으로 띄워 팝업 차단을 끄므로 이 문제를 잡지 못한다(M3 SUMMARY).
// 그래서 설치된 Chrome(또는 Edge)을 깨끗한 임시 프로필과 기본 팝업 차단 설정으로 띄우고, DevTools 프로토콜(CDP)의
// 실제 입력 이벤트(마우스 클릭, Ctrl+클릭, 가운데 버튼, 모바일 화면 터치)로 누른다. 모의 GenRank API와 앱 서버는 임시 포트로 함께 띄운다.
// 실행: npm run verify:browser [-- --browser edge] [-- --headed]
// 브라우저 위치는 자동으로 찾고, 다른 곳에 있으면 BROWSER_PATH 환경 변수로 지정한다. 설치할 의존성은 없다(Node 내장 WebSocket).
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { createUpstream } from './mock-upstream.mjs';

const { values: argv } = parseArgs({ options: { browser: { type: 'string', default: 'chrome' }, headed: { type: 'boolean', default: false } } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failed = 0;
function check(name, ok, detail = '') {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}

function findBrowser(kind) {
  if (process.env.BROWSER_PATH) return process.env.BROWSER_PATH;
  const roots = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean);
  const candidates = {
    chrome: [...roots.map((d) => path.join(d, 'Google/Chrome/Application/chrome.exe')), '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'],
    edge: [...roots.map((d) => path.join(d, 'Microsoft/Edge/Application/msedge.exe')), '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/usr/bin/microsoft-edge', '/usr/bin/microsoft-edge-stable'],
  }[kind];
  if (!candidates) throw new Error(`--browser는 chrome 또는 edge입니다(지금: ${kind})`);
  return candidates.find((p) => existsSync(p));
}

// CDP 클라이언트(WebSocket 하나, flatten 세션)
function connect(url) {
  const ws = new WebSocket(url);
  const pending = new Map();
  const listeners = new Set();
  let id = 0;
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject, method } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`${method}: ${msg.error.message}`));
      else resolve(msg.result);
    } else if (msg.method) {
      for (const fn of listeners) fn(msg);
    }
  });
  return {
    ready: new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', () => reject(new Error('DevTools 연결 실패')), { once: true });
    }),
    send(method, params = {}, sessionId) {
      const msg = { id: ++id, method, params, ...(sessionId ? { sessionId } : {}) };
      ws.send(JSON.stringify(msg));
      return new Promise((resolve, reject) => pending.set(msg.id, { resolve, reject, method }));
    },
    on: (fn) => listeners.add(fn),
    close: () => ws.close(),
  };
}

const exe = findBrowser(argv.browser);
if (!exe) {
  console.log(`FAIL  ${argv.browser} 실행 파일을 찾지 못했습니다. BROWSER_PATH 환경 변수로 위치를 지정하세요.`);
  process.exit(1);
}

// 모의 GenRank API(2026-12-20 주까지 completed)와 앱 서버
const mockKey = `grk_${randomBytes(24).toString('hex')}`;
const upstream = createUpstream({ key: mockKey, week: '2026-12-20' });
await new Promise((r) => upstream.server.listen(0, '127.0.0.1', r));
for (const k of ['KV_REST_API_URL', 'KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'PUBLIC_BASE_URL', 'GENRANK_LANGUAGE']) delete process.env[k];
const dataDir = mkdtempSync(path.join(os.tmpdir(), 'tab16-browser-data-'));
Object.assign(process.env, {
  GENRANK_API_KEY: mockKey,
  GENRANK_API_BASE: `http://127.0.0.1:${upstream.server.address().port}/api/v2`,
  DATA_DIR: dataDir,
  DEMO_SAMPLE_PATHS: '/brand/sample-coffee/sample-cafe,/category/sample-cafe',
});
const { createApp } = await import('../server.mjs');
const app = createApp();
await new Promise((r) => app.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${app.address().port}`;

// 브라우저: 깨끗한 임시 프로필, 팝업 차단은 기본값(켜짐) 그대로
const profile = mkdtempSync(path.join(os.tmpdir(), 'tab16-browser-profile-'));
const proc = spawn(exe, [`--user-data-dir=${profile}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--disable-sync', ...(argv.headed ? [] : ['--headless=new']), 'about:blank'], { stdio: 'ignore' });
const exited = new Promise((r) => proc.once('exit', r));
let cdp = null;

async function cleanup() {
  if (cdp) {
    await Promise.race([cdp.send('Browser.close').catch(() => {}), sleep(3000)]);
    cdp.close();
  }
  if ((await Promise.race([exited.then(() => true), sleep(5000).then(() => false)])) === false) proc.kill();
  rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  rmSync(dataDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  app.closeAllConnections?.();
  app.close();
  upstream.server.close();
}

try {
  let endpoint = '';
  for (let i = 0; i < 150 && !endpoint; i++) {
    await sleep(100);
    try {
      const [port, wsPath] = readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n').map((s) => s.trim());
      if (port && wsPath?.startsWith('/devtools/browser/')) endpoint = `ws://127.0.0.1:${port}${wsPath}`;
    } catch {}
  }
  if (!endpoint) throw new Error('브라우저의 DevTools 주소를 받지 못했습니다');
  cdp = connect(endpoint);
  await cdp.ready;
  const version = await cdp.send('Browser.getVersion');
  console.log(`브라우저: ${version.product}${argv.headed ? '' : ' (headless)'} · 앱: ${origin} (모의 데이터)`);

  const targets = new Map();
  cdp.on((m) => {
    if (m.method === 'Target.targetCreated' || m.method === 'Target.targetInfoChanged') targets.set(m.params.targetInfo.targetId, m.params.targetInfo);
    if (m.method === 'Target.targetDestroyed') targets.delete(m.params.targetId);
  });
  await cdp.send('Target.setDiscoverTargets', { discover: true });
  const pageIds = () => new Set([...targets.values()].filter((t) => t.type === 'page').map((t) => t.targetId));
  const rel = (u) => {
    const x = new URL(u, origin);
    return x.pathname + x.search;
  };

  async function attach(targetId) {
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const page = { targetId, errors: [], send: (method, params) => cdp.send(method, params, sessionId) };
    cdp.on((m) => {
      if (m.sessionId === sessionId && m.method === 'Runtime.exceptionThrown') page.errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    });
    await page.send('Runtime.enable');
    return page;
  }
  async function evaluate(page, expression) {
    const r = await page.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
  async function waitFor(page, expression, ms = 15000) {
    const end = Date.now() + ms;
    for (;;) {
      try {
        if (await evaluate(page, expression)) return true;
      } catch {}
      if (Date.now() > end) return false;
      await sleep(100);
    }
  }
  async function openPage(url, { setup, ready = 'document.readyState === "complete"' } = {}) {
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const page = await attach(targetId);
    if (setup) await setup(page);
    await page.send('Page.navigate', { url });
    if (!(await waitFor(page, ready))) throw new Error(`열리지 않음: ${url}`);
    return page;
  }
  // 누른 뒤 새로 생긴 탭. 두 번째 탭이 뒤따라 열리는지도 조금 더 기다려 본다.
  async function newPages(before, ms = 3000) {
    const fresh = () => [...targets.values()].filter((t) => t.type === 'page' && !before.has(t.targetId));
    const end = Date.now() + ms;
    while (Date.now() < end) {
      await sleep(100);
      const f = fresh();
      if (f.length && f.every((t) => t.url && t.url !== 'about:blank')) break;
    }
    await sleep(700);
    return fresh();
  }
  const closeAll = (ids) => Promise.all([...ids].map((targetId) => cdp.send('Target.closeTarget', { targetId }).catch(() => {})));

  // 입력: CDP Input 이벤트는 실제 사용자 입력과 같이 사용자 활성화(user activation)를 만든다.
  const MOD = process.platform === 'darwin' ? 4 : 2; // 뒤쪽 탭으로 여는 키: macOS는 Command, 그 밖은 Ctrl
  const mouse = (button, modifiers = 0) => async (page, x, y) => {
    const buttons = button === 'middle' ? 4 : 1;
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, modifiers });
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, buttons, clickCount: 1, modifiers });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, buttons: 0, clickCount: 1, modifiers });
  };
  const tap = async (page, x, y) => {
    await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };

  // 대조: 클릭 한 번에 window.open을 두 번 부르면 두 번째가 막혀야 이 브라우저의 팝업 차단이 켜진 상태다.
  {
    const page = await openPage(`${origin}/`);
    await evaluate(page, `(() => {
      const b = document.createElement('button');
      b.textContent = 'window.open 두 번';
      b.style.cssText = 'position:fixed;left:20px;top:20px;width:200px;height:48px;z-index:2147483647';
      b.addEventListener('click', () => { window.open('/category/sample-cafe', '_blank'); window.open('/brand/sample-coffee', '_blank'); });
      document.body.appendChild(b);
      return true;
    })()`);
    const before = pageIds();
    await mouse('left')(page, 120, 44);
    const fresh = await newPages(before);
    check('대조: 클릭 한 번에 window.open 두 번 → 두 번째는 팝업 차단(이 브라우저의 팝업 차단이 켜져 있음)', fresh.length === 1, `새 탭 ${fresh.length}개`);
    await closeAll([...fresh.map((t) => t.targetId), page.targetId]);
  }

  const TAB = '/brand/sample-coffee/sample-cafe';
  const CONTROL = '.act [data-open-tabs]';
  const readControl = (page) =>
    evaluate(page, `(() => {
      const el = document.querySelector(${JSON.stringify(CONTROL)});
      if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      const note = document.getElementById('tab16-opened');
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, urls: JSON.parse(el.getAttribute('data-open-tabs')), names: JSON.parse(el.getAttribute('data-open-names') || '[]'),
        label: el.textContent.trim(), note: note && !note.hidden ? note.textContent.trim() : '' };
    })()`);

  const scenarios = [
    { name: '마우스 클릭', press: mouse('left') },
    { name: `${MOD === 4 ? 'Command' : 'Ctrl'}+클릭(뒤쪽 탭)`, press: mouse('left', MOD) },
    { name: '가운데 버튼 클릭', press: mouse('middle') },
    {
      name: '모바일 화면(390×844) 터치',
      press: tap,
      setup: async (page) => {
        await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
        await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      },
    },
  ];

  for (const s of scenarios) {
    const page = await openPage(origin + TAB, { setup: s.setup, ready: 'document.readyState === "complete" && !!document.documentElement.dataset.tab16' });
    const first = await readControl(page);
    if (!first) {
      check(`${s.name}: 옆 브랜드 버튼`, false, `${CONTROL} 없음`);
      await closeAll([page.targetId]);
      continue;
    }
    const opened = [];
    for (let i = 0; i < first.urls.length; i++) {
      await cdp.send('Target.activateTarget', { targetId: page.targetId }); // 사용자가 원래 탭으로 돌아온 상태
      const c = await readControl(page);
      const before = pageIds();
      await s.press(page, c.x, c.y);
      const fresh = await newPages(before);
      opened.push(...fresh);
      const got = fresh.map((t) => rel(t.url));
      check(`${s.name}: ${i + 1}번째 누름("${c.label}") → 새 탭 1개 ${first.urls[i]}`, got.length === 1 && got[0] === rel(first.urls[i]), got.join(', ') || '새 탭 없음');
    }
    const last = await readControl(page);
    check(`${s.name}: 다 연 뒤 버튼 문구가 처음으로 돌아오고 안내가 나옴`, last.label === first.label && last.note !== '', `"${last.label}" / "${last.note}"`);
    // 열린 탭이 각 브랜드의 탭 주소로 열리고 파비콘을 그렸는지
    const titles = [];
    for (const t of opened) {
      const p = await attach(t.targetId);
      const drawn = await waitFor(p, '!!document.documentElement.dataset.tab16');
      titles.push(`${drawn ? '' : '(파비콘 없음) '}${await evaluate(p, 'document.title').catch(() => '')}`);
    }
    const names = first.names.map((n) => n.replace(/^\d+위 /, ''));
    check(`${s.name}: 열린 탭의 제목·파비콘`, titles.length === first.urls.length && titles.every((t, i) => /\d+위 · .* 주 · /.test(t) && (!names[i] || t.endsWith(names[i]))), titles.join(' / '));
    check(`${s.name}: 페이지 스크립트 오류 없음`, page.errors.length === 0, page.errors.join(' | '));
    await closeAll([...opened.map((t) => t.targetId), page.targetId]);
  }
} catch (e) {
  check('실행', false, String(e.stack || e));
} finally {
  await cleanup();
}
console.log(failed ? `\n${failed}개 항목 실패` : '\n모든 항목 통과');
process.exit(failed ? 1 : 0);
