// M1 완료 기준 자동 확인. 모의 GenRank 서버와 앱 서버를 임시 포트로 실행해 실제 HTTP 응답을 검사한다.
// .env에 실제 키가 있으면(npm run verify가 불러온다) 그 값이 저장소 파일과 응답에 없는지도 함께 검사한다. 키 값은 출력하지 않는다.
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createUpstream, MOCK_RANK_PATH } from './mock-upstream.mjs';

const realKey = process.env.GENRANK_API_KEY || '';
const mockKey = randomBytes(24).toString('hex');
const secrets = [mockKey, realKey].filter(Boolean);

let failed = 0;
function check(name, ok, detail = '') {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}

const upstream = createUpstream({ key: mockKey, week: '2026-W50' });
await new Promise((r) => upstream.server.listen(0, '127.0.0.1', r));
Object.assign(process.env, {
  GENRANK_API_KEY: mockKey,
  GENRANK_API_BASE: `http://127.0.0.1:${upstream.server.address().port}`,
  GENRANK_RANK_PATH: MOCK_RANK_PATH,
  DATA_DIR: await mkdtemp(path.join(os.tmpdir(), 'tab16-verify-')),
  CACHE_TTL_MS: '0',
  GENRANK_TIMEOUT_MS: '1500',
});
const { createApp } = await import('../server.mjs');
const app = createApp();
await new Promise((r) => app.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${app.address().port}`;

const seen = [];
async function get(p) {
  const res = await fetch(origin + p, { redirect: 'manual' });
  const text = await res.text();
  seen.push({ p, text: text + JSON.stringify([...res.headers]) });
  return { status: res.status, text, title: (text.match(/<title>([^<]*)<\/title>/) || [])[1], tab: (text.match(/id="tab16-data">([^<]*)</) || [])[1], headers: res.headers };
}

// 1) 지난 측정 주(W50) 응답: 저장된 지난 응답이 없으므로 "첫 기록"
let coffee = await get('/brand/sample-coffee/cafe');
let tea = await get('/brand/sample-tea/cafe');
await get('/brand/sample-bakery/cafe');
check('첫 요청 제목(저장된 지난 응답 없음)', coffee.title === '첫 기록 · 9위 · 2026-W50', coffee.title);

// 2) 새 측정 주(W51) 응답: 저장한 W50 응답과 비교
upstream.setWeek('2026-W51');
coffee = await get('/brand/sample-coffee/cafe');
tea = await get('/brand/sample-tea/cafe');
const bakery = await get('/brand/sample-bakery/cafe');
check('브랜드 1 제목이 API 응답대로', coffee.title === '▲2 · 7위 · 2026-W51', coffee.title);
check('브랜드 2 제목이 API 응답대로', tea.title === '▼3 · 15위 · 2026-W51', tea.title);
check('두 브랜드의 제목이 서로 다름', coffee.title !== tea.title);
check('브랜드 1 파비콘 데이터', coffee.tab === '{"rank":7,"dir":"up"}', coffee.tab);
check('브랜드 2 파비콘 데이터', tea.tab === '{"rank":15,"dir":"down"}', tea.tab);
check('순위가 같으면 변동 없음 제목', bakery.title === '－ · 3위 · 2026-W51', bakery.title);
for (const [name, page] of [['브랜드 1', coffee], ['브랜드 2', tea]]) {
  check(`${name} 본문에 '출처: GenRank.com'`, page.text.includes('<p class="source">출처: GenRank.com</p>'));
  check(`${name} 본문에 측정 주`, page.text.includes('<dt>측정 주</dt><dd>2026-W51</dd>'));
  check(`${name} 본문에 원본 링크`, /<a href="https:\/\/genrank\.com\/[^"]*"/.test(page.text));
  check(`${name} 모의 데이터 표시`, page.text.includes('모의 데이터입니다'));
}

// 3) 오류 안내
check('없는 브랜드는 404 안내', (await get('/brand/no-such-brand/cafe')).status === 404);
check('잘못된 주소 조각은 400', (await get('/brand/a%3Cscript%3E/cafe')).status === 400);
check('입력 폼은 브랜드 주소로 이동', (await get('/go?brand=sample-tea&category=cafe')).headers.get('location') === '/brand/sample-tea/cafe');
const tabJs = await get('/static/tab.js');
check('파비콘 스크립트 제공', tabJs.status === 200 && tabJs.text.includes('toDataURL'));
process.env.DEMO_SAMPLE_PATHS = '/brand/sample-coffee/cafe';
const home = await get('/');
check('첫 화면에 입력 형식 안내와 예시 링크', home.text.includes('<code>/brand/브랜드/카테고리</code>') && home.text.includes('<a href="/brand/sample-coffee/cafe">'));

process.env.GENRANK_API_KEY = 'x'.repeat(8); // 틀린 키 → 모의 서버 401
const stale = await get('/brand/sample-coffee/cafe');
check('API 오류 시 저장된 마지막 응답과 안내 표시', stale.status === 200 && stale.title === '▲2 · 7위 · 2026-W51' && stale.text.includes('HTTP 401'));
check('API 오류이고 저장된 응답도 없으면 502 안내', (await get('/brand/never-seen/cafe')).status === 502);
process.env.GENRANK_API_KEY = mockKey;
await new Promise((r) => upstream.server.close(r));
check('API 연결 실패 시 저장된 응답과 안내 표시', (await get('/brand/sample-tea/cafe')).text.includes('연결하지 못했습니다'));

// 4) API 키 노출 검사: 모든 HTTP 응답(본문+헤더)과 저장소 파일
check('HTTP 응답에 API 키 없음', seen.every((s) => secrets.every((k) => !s.text.includes(k))), `${seen.length}개 응답 검사`);

const repoRoot = path.resolve(fileURLToPath(new URL('../../../..', import.meta.url)));
const SKIP_DIRS = new Set(['.git', 'node_modules', 'data']);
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
      if (secrets.some((k) => text.includes(k)) || /GENRANK_API_KEY[ \t]*[=:][ \t]*["']?[A-Za-z0-9_\-]{8,}/.test(text)) leaks.push(path.relative(repoRoot, full));
    }
  }
}
await walk(repoRoot);
check('저장소 파일에 API 키 문자열 없음', leaks.length === 0, `${scanned}개 파일 검사${leaks.length ? `, 발견: ${leaks.join(', ')}` : ''}`);
const ignored = spawnSync('git', ['check-ignore', '-q', 'deliverables/M1/app/.env'], { cwd: repoRoot });
check('.env가 .gitignore 대상', ignored.status === 0);
console.log(realKey ? '참고: .env의 실제 키 값도 검사에 포함했습니다.' : '참고: 실제 키가 설정되지 않아 모의 키로만 검사했습니다.');

app.close();
console.log(failed ? `\n${failed}개 항목 실패` : '\n모든 항목 통과');
process.exit(failed ? 1 : 0);
