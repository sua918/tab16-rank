// 키 없이 동작을 확인하는 데모. 문서 형식을 따르는 모의 GenRank API 서버와 앱 서버를 함께 실행한다.
// 모의 API는 2026-12-13 주까지 completed된 상태로 시작한다. 탭을 열어 둔 채
//   http://127.0.0.1:4016/__mock?week=2026-12-20
// 을 열면 새 측정 주가 completed된 것처럼 바뀌고, 열린 탭의 파비콘과 제목이 몇 초 안에 새로 고침 없이 바뀐다.
import { randomBytes } from 'node:crypto';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createUpstream } from './mock-upstream.mjs';

const appPort = Number(process.env.PORT || 3016);
const upstreamPort = Number(process.env.MOCK_PORT || 4016);
const startWeek = process.env.DEMO_START_WEEK || '2026-12-13';
const samples = ['/brand/sample-coffee/sample-cafe', '/brand/sample-tea/sample-cafe', '/brand/sample-coffee', '/category/sample-cafe'];

// 모의 키는 실행할 때마다 새로 만들고 파일에 쓰지 않는다.
const key = `grk_${randomBytes(24).toString('hex')}`;
Object.assign(process.env, {
  GENRANK_API_KEY: key,
  GENRANK_API_BASE: `http://127.0.0.1:${upstreamPort}/api/v2`,
  DATA_DIR: process.env.DATA_DIR || (await mkdtemp(path.join(os.tmpdir(), 'tab16-demo-'))),
  DEMO_SAMPLE_PATHS: samples.join(','),
  RUNS_CHECK_MS: process.env.RUNS_CHECK_MS || '2000',
  SUNDAY_RUNS_CHECK_MS: process.env.SUNDAY_RUNS_CHECK_MS || '2000',
  TAB_POLL_MS: process.env.TAB_POLL_MS || '5000',
});

const upstream = createUpstream({ key, week: startWeek });
await new Promise((r) => upstream.server.listen(upstreamPort, '127.0.0.1', r));
const { createApp } = await import('../server.mjs');
await new Promise((r) => createApp().listen(appPort, r));

console.log(`[demo] 모의 데이터로 실행 중입니다 (completed 측정 주 ${startWeek}, 저장 위치 ${process.env.DATA_DIR}).`);
for (const p of samples) console.log(`  http://localhost:${appPort}${p}`);
console.log(`[demo] 새 측정 주 흉내: http://127.0.0.1:${upstreamPort}/__mock?week=2026-12-20`);
