// M3 완료 기준 자동 확인. 모의 GenRank 서버(와 모의 KV REST 서버)와 앱 서버를 임시 포트로 실행해 실제 HTTP 응답을 검사한다.
// .env에 실제 키가 있으면(npm run verify가 불러온다) 그 값이 저장소 파일과 응답에 없는지도 함께 검사한다. 키 값은 출력하지 않는다.
// 브라우저에서의 파비콘·제목 자동 갱신은 SUMMARY.md의 Playwright 확인 절차로 따로 확인한다.
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import http from 'node:http';
import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { createUpstream } from './mock-upstream.mjs';

const realKey = process.env.GENRANK_API_KEY || '';
const mockKey = `grk_${randomBytes(24).toString('hex')}`;
const kvToken = randomBytes(16).toString('hex');
const secrets = [mockKey, realKey, kvToken].filter(Boolean);
delete process.env.KV_REST_API_URL;
delete process.env.KV_REST_API_TOKEN;
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;

let failed = 0;
function check(name, ok, detail = '') {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const upstream = createUpstream({ key: mockKey, week: '2026-12-13' });
await new Promise((r) => upstream.server.listen(0, '127.0.0.1', r));
const upstreamBase = `http://127.0.0.1:${upstream.server.address().port}`;
Object.assign(process.env, {
  GENRANK_API_KEY: mockKey,
  GENRANK_API_BASE: `${upstreamBase}/api/v2`,
  DATA_DIR: await mkdtemp(path.join(os.tmpdir(), 'tab16-verify-')),
  GENRANK_TIMEOUT_MS: '700',
  RUNS_CHECK_MS: '300',
  SUNDAY_RUNS_CHECK_MS: '300',
  API_PER_MINUTE: '1000',
  SUNDAY_API_PER_MINUTE: '1000',
  DEMO_SAMPLE_PATHS: '/brand/sample-coffee/sample-cafe,/category/sample-cafe',
});
const { createApp } = await import('../server.mjs');
const { isSundayKST } = await import('../lib/genrank.mjs');
const { kvGet, kvSet } = await import('../lib/kv.mjs');
const app = createApp();
await new Promise((r) => app.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${app.address().port}`;

const seen = [];
async function get(p) {
  const res = await fetch(origin + p, { redirect: 'manual' });
  const text = await res.text();
  seen.push({ p, text: text + JSON.stringify([...res.headers]) });
  return {
    status: res.status,
    text,
    title: (text.match(/<title>([^<]*)<\/title>/) || [])[1],
    desc: (text.match(/<meta name="description" content="([^"]*)"/) || [])[1],
    headers: res.headers,
  };
}
const apiCalls = (from) => upstream.state.paths.slice(from).filter((p) => p !== '/api/v2/runs' && p !== '/__mock');

// 1) 저장 응답 우선 + 새 측정 주 갱신
let mark = upstream.state.paths.length;
let coffee = await get('/brand/sample-coffee/sample-cafe');
check('측정 주 2026-12-13 SSR 제목', coffee.title === '－ · 9위 · 12/13 주 · 샘플커피(모의)', coffee.title);
check('처음 열 때 데이터 호출 2회(history, rankings)', apiCalls(mark).length === 2, apiCalls(mark).join(', '));
mark = upstream.state.paths.length;
for (let i = 0; i < 3; i++) await get('/brand/sample-coffee/sample-cafe');
await get('/tab/sample-coffee/sample-cafe.json');
await get('/og/brand/sample-coffee/sample-cafe.png');
check('다시 열기·탭 확인·og:image는 저장된 응답만 사용(데이터 호출 0회)', apiCalls(mark).length === 0, `모의 API 요청 ${upstream.state.paths.length - mark}회(/runs만)`);

upstream.setWeek('2026-12-20');
await sleep(350);
mark = upstream.state.paths.length;
const polled = JSON.parse((await get('/tab/sample-coffee/sample-cafe.json')).text);
check('새 측정 주 completed → 탭 확인 주소가 새 응답으로 갱신', polled.week === '2026-12-20' && polled.title === '▲2 · 7위 · 12/20 주 · 샘플커피(모의)' && polled.dir === 'up', polled.title);
check('갱신 때 데이터 호출 2회', apiCalls(mark).length === 2, apiCalls(mark).join(', '));

coffee = await get('/brand/sample-coffee/sample-cafe');
const tea = await get('/brand/sample-tea/sample-cafe');
const juice = await get('/brand/sample-juice/sample-cafe');
const bakery = await get('/brand/sample-bakery/sample-cafe');
check('SSR 제목: 상승', coffee.title === '▲2 · 7위 · 12/20 주 · 샘플커피(모의)', coffee.title);
check('SSR 제목: 하락', tea.title === '▼3 · 15위 · 12/20 주 · 샘플티(모의)', tea.title);
check('SSR 제목: 신규', juice.title === '신규 · 18위 · 12/20 주 · 샘플주스(모의)', juice.title);
check('SSR 제목: 변동 없음', bakery.title === '－ · 3위 · 12/20 주 · 샘플베이커리(모의)', bakery.title);
check('SSR 본문에 순위·파비콘 데이터', coffee.text.includes('<p class="rank">7<') && coffee.text.includes('"rank":7,"dir":"up","week":"2026-12-20"'));
check('meta description에 순위와 근거', coffee.desc?.includes('AI 추천 순위 7위') && coffee.desc.includes('추월'), coffee.desc);

// 2) 추월·밀림·지수 차이
check('추월한 브랜드와 근거(지난주 순위)', coffee.text.includes('샘플에이드(모의), 샘플크림(모의)을 추월했습니다') && coffee.text.includes('추월함') && coffee.text.includes('지난주 7위'));
check('밀린 브랜드', tea.text.includes('샘플쿠키(모의), 샘플브루(모의), 샘플젤라또(모의)에게 밀렸습니다') && tea.text.includes('추월당함'));
check('바로 위·아래 지수 차이(이번 주 점수끼리)', coffee.text.includes('바로 위 샘플와플(모의)과 지수 차이 5.0') && coffee.text.includes('바로 아래 샘플에이드(모의)와 3.3'));
check('신규 진입은 추월 판단 없이 안내', juice.text.includes('비교할 지난 순위가 없습니다') && !juice.text.includes('추월했습니다'));
check('최근 주 순위(history 순서와 무관하게 정렬)', /12\/6<\/span><b>9<\/b>.*12\/13<\/span><b>9<\/b>.*12\/20<\/span><b>7<\/b>/s.test(coffee.text));

// 3) 옆 브랜드 버튼과 탭 고정 안내
check('옆 브랜드 버튼이 위·아래 브랜드 주소를 연다', coffee.text.includes('data-open-tabs="[&quot;/brand/sample-waffle/sample-cafe&quot;,&quot;/brand/sample-ade/sample-cafe&quot;]"'));
check('옆 브랜드 버튼은 새 탭 링크(target=_blank, rel=noopener)이고 처음 주소는 바로 위 브랜드', /<a class="btn" href="\/brand\/sample-waffle\/sample-cafe" target="_blank" rel="noopener" data-open-tabs="/.test(coffee.text));
check('탭 고정 한 줄 안내', coffee.text.includes('‘탭 고정’을 누르면'));

// 옆 브랜드 버튼 동작: tab.js를 가짜 DOM에서 실행하고, 브라우저처럼 클릭 처리가 끝난 뒤의 href로 새 탭이 열린다고 보고 누른다.
// 스크립트가 직접 새 창을 열면(window.open) 클릭 한 번에 하나만 허용되어 두 번째가 팝업 차단되므로 열지 않아야 한다.
// 실제 Chrome·Edge에서의 확인은 npm run verify:browser.
{
  const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const m = coffee.text.match(/<a class="btn" ([^>]*)>([^<]*)<\/a>/);
  const attrs = Object.fromEntries([...(m ? m[1] : '').matchAll(/([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k, unesc(v)]));
  const btn = {
    textContent: m ? unesc(m[2]) : '',
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
    setAttribute: (k, v) => (attrs[k] = String(v)),
    hasAttribute: (k) => k in attrs,
    closest: (sel) => (sel.includes('data-open-tabs') ? btn : null),
  };
  const note = { textContent: '', hidden: true };
  const listeners = {};
  const timers = [];
  const popups = [];
  const sandbox = {
    document: { getElementById: (id) => (id === 'tab16-opened' ? note : null), addEventListener: (t, fn) => (listeners[t] ||= []).push(fn), querySelectorAll: () => [] },
    window: { open: (u) => (popups.push(u), {}), addEventListener() {} },
    setTimeout: (fn) => timers.push(fn),
    setInterval() {},
  };
  vm.runInNewContext((await get('/static/tab.js')).text, sandbox);
  const press = (type = 'click', button = type === 'auxclick' ? 1 : 0) => {
    const ev = { type, button, target: btn, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    for (const fn of listeners[type] || []) fn(ev);
    const opened = ev.defaultPrevented ? null : btn.getAttribute('href'); // 링크 기본 동작이 여는 주소
    while (timers.length) timers.shift()();
    return { opened, label: btn.textContent, note: note.hidden ? '' : note.textContent, next: btn.getAttribute('href') };
  };
  const p1 = press();
  check('옆 브랜드 버튼 1번째 클릭: 바로 위 브랜드 탭을 열고 문구가 "나머지 탭 열기"로 바뀜', p1.opened === '/brand/sample-waffle/sample-cafe' && p1.label === '나머지 탭 열기 · 8위 샘플에이드(모의)' && p1.next === '/brand/sample-ade/sample-cafe' && p1.note === '6위 샘플와플(모의) 탭을 열었습니다. 한 번 더 누르면 8위 샘플에이드(모의) 탭을 엽니다.', `${p1.opened} / ${p1.label}`);
  const p2 = press();
  check('옆 브랜드 버튼 2번째 클릭: 바로 아래 브랜드 탭을 열고 문구가 처음으로 돌아옴', p2.opened === '/brand/sample-ade/sample-cafe' && p2.label === '위·아래 브랜드 탭 2개 열기' && p2.next === '/brand/sample-waffle/sample-cafe' && p2.note === '위·아래 브랜드 탭 2개를 모두 열었습니다.', `${p2.opened} / ${p2.label}`);
  const p3 = press('auxclick');
  check('가운데 버튼 클릭(auxclick)도 같은 순서로 엶', p3.opened === '/brand/sample-waffle/sample-cafe' && p3.next === '/brand/sample-ade/sample-cafe');
  check('옆 브랜드 버튼은 스크립트로 새 창을 열지 않음(팝업 차단 대상 아님)', popups.length === 0, `window.open ${popups.length}회`);
}

// 4) 첫 화면
const home = await get('/');
check('첫 화면: 한 줄 설명과 입력 칸 1개', (home.text.match(/<input/g) || []).length === 1 && home.text.includes('class="one"') && home.text.includes('action="/find"'));
check('브랜드 입력 → 일치 1곳이면 브랜드 주소로', (await get('/find?q=' + encodeURIComponent('커피'))).headers.get('location') === '/brand/sample-coffee');
const many = await get('/find?q=' + encodeURIComponent('샘플'));
check('여러 곳이면 고르기 화면', many.status === 200 && many.text.includes('/brand/sample-coffee') && many.text.includes('GenRank.com 원본'));
const none = await get('/find?q=' + encodeURIComponent('없는브랜드'));
check('없는 브랜드 안내(404, 결과 없음)', none.status === 404 && none.text.includes('결과 없음') && none.text.includes('GenRank.com 한국어 색인에 없습니다'));
check('짧은 입력 안내(400)', (await get('/find?q=a')).status === 400);

// 5) 브랜드·카테고리 개별 주소, SEO
const brand = await get('/brand/sample-coffee');
const cat = await get('/category/sample-cafe');
check('브랜드 주소 /brand/{slug}', brand.status === 200 && brand.title.startsWith('샘플커피(모의) AI 추천 순위') && brand.text.includes('href="/brand/sample-coffee/sample-cafe"'));
check('카테고리 주소 /category/{key}, 상위 10개만', cat.status === 200 && (cat.text.match(/<li><div class="row">/g) || []).length === 10 && !cat.text.includes('sample-toast'));
for (const [name, page] of [['탭', coffee], ['브랜드', brand], ['카테고리', cat], ['첫 화면', home]]) {
  const ok = /<link rel="canonical" href="http:\/\/127\.0\.0\.1:\d+\/[^"]*">/.test(page.text) && /<meta property="og:image" content="http:\/\/[^"]+\.png[^"]*">/.test(page.text) && page.desc && !/noindex/i.test(page.text);
  check(`${name} 페이지: 제목·description·canonical·og:image, noindex 없음`, ok);
}
for (const p of ['/og/brand/sample-coffee/sample-cafe.png', '/og/brand/sample-coffee.png', '/og/category/sample-cafe.png', '/og/home.png']) {
  const res = await fetch(origin + p);
  const buf = Buffer.from(await res.arrayBuffer());
  check(`og:image PNG 1200×630 ${p}`, res.headers.get('content-type') === 'image/png' && buf.readUInt32BE(16) === 1200 && buf.readUInt32BE(20) === 630);
}
const robots = await get('/robots.txt');
check('robots.txt 전체 허용 + sitemap', robots.text.includes('Allow: /') && !/Disallow:\s*\//.test(robots.text) && robots.text.includes('/sitemap.xml'));
const sitemap = await get('/sitemap.xml');
check('sitemap에 열린 브랜드·카테고리 주소', ['/brand/sample-tea/sample-cafe', '/brand/sample-coffee</loc>', '/category/sample-cafe'].every((s) => sitemap.text.includes(s)));

// 6) 데이터 옆 원본 링크·측정 주·출처
for (const [name, page] of [['탭', coffee], ['브랜드', brand], ['카테고리', cat]]) {
  const cites = (page.text.match(/class="cite"/g) || []).length;
  const ok = page.text.includes('측정 주 2026-12-20') && /href="https:\/\/www\.genrank\.com\/ko-kr\/e\/sample-[a-z]+"/.test(page.text) && page.text.includes('출처: GenRank.com');
  check(`${name} 페이지 데이터 옆 원본 링크·측정 주·출처`, ok, `cite ${cites}곳`);
}
check('탭 페이지 근거 행마다 원본 링크', (coffee.text.match(/class="g" href="https:\/\/www\.genrank\.com\/ko-kr\/e\//g) || []).length === 4);

// 8) 표현: AI 추천 순위, 지수 전체 내려받기 없음
const all = [coffee, tea, brand, cat, home, many].map((p) => p.text).join('\n');
check("'AI 추천 순위' 표기와 순위 설명", all.includes('AI 추천 순위') && home.text.includes('답변에 나온 브랜드를 세어 낸 AI 추천 순위입니다.'));
check('품질·판매 순위로 읽히는 표현 없음', !/(인기 순위|판매 순위|품질 순위|최고의|베스트|추천 1등|잘 팔리)/.test(all));
check('내려받기 화면 없음', !/(download|다운로드|\.csv|내려받)/i.test(all));

// 강제로 저장된 측정 주를 바꾸면 탭 확인 주소가 그 값을 준다(브라우저 갱신은 SUMMARY의 Playwright 확인).
const key = 'tab:ko:sample-tea:sample-cafe';
const rec = await kvGet(key);
await kvSet(key, { ...rec, week: '2026-12-27', rank: 11, previousRank: 15, rows: rec.rows.map((r) => (r.slug === rec.slug ? { ...r, rank: 11, previousRank: 15 } : r)) });
const forced = JSON.parse((await get('/tab/sample-tea/sample-cafe.json')).text);
check('저장된 측정 주 강제 변경 → 탭 확인 주소에 반영', forced.week === '2026-12-27' && forced.title === '▲4 · 11위 · 12/27 주 · 샘플티(모의)', forced.title);

// 7) 빈 결과·느린 응답·API 오류
check('없는 브랜드 404 안내', (await get('/brand/no-such-brand')).status === 404);
const wrongCat = await get('/brand/sample-coffee/other-category');
check('그 카테고리에 없는 브랜드 404 안내', wrongCat.status === 404 && wrongCat.text.includes('결과 없음'));
check('잘못된 주소 조각은 400', (await get('/brand/a%3Cscript%3E/sample-cafe')).status === 400);
upstream.state.delayMs = 1200;
const slow = await get('/brand/sample-mocha/sample-cafe');
check('느린 응답(시간 초과) 504 안내와 다시 시도', slow.status === 504 && slow.text.includes('느린 응답') && slow.text.includes('다시 시도'));
upstream.state.delayMs = 0;
// 저장 응답을 지난 주로 되돌려 갱신이 필요하게 만든 뒤 API를 실패시킨다.
await kvSet('tab:ko:sample-coffee:sample-cafe', { ...(await kvGet('tab:ko:sample-coffee:sample-cafe')), week: '2026-12-13', checkedWeek: '2026-12-13' });
upstream.state.fail = 500;
const stale = await get('/brand/sample-coffee/sample-cafe');
check('API 오류 시 저장된 응답과 안내', stale.status === 200 && stale.text.includes('저장된 응답') && stale.text.includes('HTTP 500'));
const err = await get('/brand/sample-latte/sample-cafe');
check('API 오류이고 저장 응답도 없으면 502 안내', err.status === 502 && err.text.includes('API 오류'));
upstream.state.fail = 429;
upstream.state.retryAfter = 1;
const limited = await get('/brand/sample-scone/sample-cafe');
check('API 호출 한도 429 안내', limited.status === 429 && limited.text.includes('호출 한도'));
upstream.state.fail = 0;
await sleep(1100); // Retry-After 1초 동안은 서비스가 API를 다시 부르지 않는다

// 일요일(KST) 판정과 분당 호출 상한
check('일요일 KST 판정', isSundayKST(Date.parse('2026-12-19T15:30:00Z')) && !isSundayKST(Date.parse('2026-12-20T15:30:00Z')));

// 9) KV(Upstash REST 형식) 저장: 모의 KV 서버로 확인
const kv = new Map();
const kvCalls = [];
const kvServer = http.createServer(async (req, res) => {
  let raw = '';
  for await (const c of req) raw += c;
  const send = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  if (req.method !== 'POST' || req.headers.authorization !== `Bearer ${kvToken}`) return send(401, { error: 'Unauthorized' });
  const [cmd, k, v] = JSON.parse(raw);
  kvCalls.push(cmd);
  if (cmd === 'GET') return send(200, { result: kv.get(k) ?? null });
  if (cmd === 'SET') return kv.set(k, v), send(200, { result: 'OK' });
  if (cmd === 'SADD') return kv.set(k, [...new Set([...(kv.get(k) || []), v])]), send(200, { result: 1 });
  if (cmd === 'SMEMBERS') return send(200, { result: kv.get(k) || [] });
  return send(400, { error: 'ERR unknown command' });
});
await new Promise((r) => kvServer.listen(0, '127.0.0.1', r));
process.env.KV_REST_API_URL = `http://127.0.0.1:${kvServer.address().port}`;
process.env.KV_REST_API_TOKEN = kvToken;
await sleep(350);
const viaKv = await get('/brand/sample-gelato/sample-cafe');
check('KV 환경 변수가 있으면 KV(REST)에 응답 저장', viaKv.status === 200 && kv.has('tab16:tab:ko:sample-gelato:sample-cafe') && kv.has('tab16:runs:ko') && kvCalls.includes('SET'), [...new Set(kvCalls)].join(','));
mark = upstream.state.paths.length;
await get('/brand/sample-gelato/sample-cafe');
check('KV에 저장된 응답으로 다시 열기(데이터 호출 0회)', apiCalls(mark).length === 0);
check('sitemap이 KV의 주소 목록을 읽음', (await get('/sitemap.xml')).text.includes('/brand/sample-gelato/sample-cafe'));
delete process.env.KV_REST_API_URL;
delete process.env.KV_REST_API_TOKEN;
kvServer.close();

// 분당 호출 상한(서비스 쪽): 0으로 두면 새로 부르지 않고 한도 안내
process.env.API_PER_MINUTE = '0';
process.env.SUNDAY_API_PER_MINUTE = '0';
check('서비스 분당 호출 상한을 넘으면 429 안내', (await get('/brand/sample-brew/sample-cafe')).status === 429);
process.env.API_PER_MINUTE = '1000';
process.env.SUNDAY_API_PER_MINUTE = '1000';

// Vercel 진입점
const { default: vercelHandler } = await import('../api/index.mjs');
const vsrv = http.createServer(vercelHandler);
await new Promise((r) => vsrv.listen(0, '127.0.0.1', r));
const vres = await fetch(`http://127.0.0.1:${vsrv.address().port}/api/index?__path=category/sample-cafe`);
check('Vercel 진입점(api/index.mjs)이 __path로 원래 경로 복원', vres.status === 200 && (await vres.text()).includes('카페(모의) AI 추천 순위 상위 10'));
vsrv.close();
const tabJs = await get('/static/tab.js');
check('브라우저 스크립트: 파비콘·주기 확인·옆 탭 열기', tabJs.status === 200 && ['toDataURL', 'setInterval', 'data-open-tabs', 'DOMParser'].every((s) => tabJs.text.includes(s)) && !/window\.open\s*\(/.test(tabJs.text));

// API 키 노출 검사: 모든 HTTP 응답(본문+헤더)과 저장소 파일
check('HTTP 응답에 API 키·KV 토큰 없음', seen.every((s) => secrets.every((k) => !s.text.includes(k))), `${seen.length}개 응답 검사`);
const repoRoot = path.resolve(fileURLToPath(new URL('../../../..', import.meta.url)));
const SKIP_DIRS = new Set(['.git', 'node_modules', 'data', '.playwright-mcp']);
const leaks = [];
let scanned = 0;
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) await walk(full);
    } else if (entry.isFile() && !/^\.env(\.(?!example$).*)?$/.test(entry.name)) {
      scanned += 1;
      const text = await readFile(full, 'latin1');
      if (secrets.some((k) => text.includes(k)) || /GENRANK_API_KEY[ \t]*[=:][ \t]*["']?[A-Za-z0-9_\-]{8,}/.test(text) || /grk_[A-Za-z0-9]{16,}/.test(text)) leaks.push(path.relative(repoRoot, full));
    }
  }
}
await walk(repoRoot);
check('저장소 파일에 API 키 문자열 없음', leaks.length === 0, `${scanned}개 파일 검사${leaks.length ? `, 발견: ${leaks.join(', ')}` : ''}`);
const ignored = spawnSync('git', ['check-ignore', '-q', 'deliverables/M3/app/.env'], { cwd: repoRoot });
check('.env가 .gitignore 대상', ignored.status === 0);
console.log(realKey ? '참고: .env의 실제 키 값도 검사에 포함했습니다.' : '참고: 실제 키가 설정되지 않아 모의 키로만 검사했습니다.');

app.close();
upstream.server.close();
console.log(failed ? `\n${failed}개 항목 실패` : '\n모든 항목 통과');
process.exit(failed ? 1 : 0);
