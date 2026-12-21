// 키 없이 동작을 확인하는 데모. 모의 GenRank 서버와 앱 서버를 함께 실행한다.
// 모의 서버가 지난 측정 주(W50)를 먼저 응답하게 해 저장한 뒤 이번 측정 주(W51)로 바꿔, 저장된 지난 응답과의 비교를 재현한다.
import { randomBytes } from 'node:crypto';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createUpstream, MOCK_RANK_PATH, MOCK_WEEKS } from './mock-upstream.mjs';

const appPort = Number(process.env.PORT || 3016);
const upstreamPort = Number(process.env.MOCK_PORT || 4016);
const samples = ['/brand/sample-coffee/cafe', '/brand/sample-tea/cafe', '/brand/sample-bakery/cafe'];

// 모의 키는 실행할 때마다 새로 만들고 파일에 쓰지 않는다.
const key = randomBytes(24).toString('hex');
Object.assign(process.env, {
  GENRANK_API_KEY: key,
  GENRANK_API_BASE: `http://127.0.0.1:${upstreamPort}`,
  GENRANK_RANK_PATH: MOCK_RANK_PATH,
  DATA_DIR: await mkdtemp(path.join(os.tmpdir(), 'tab16-demo-')),
  CACHE_TTL_MS: '0',
  DEMO_SAMPLE_PATHS: samples.join(','),
});

const upstream = createUpstream({ key, week: MOCK_WEEKS[0] });
await new Promise((r) => upstream.server.listen(upstreamPort, '127.0.0.1', r));
const { createApp } = await import('../server.mjs');
await new Promise((r) => createApp().listen(appPort, r));

for (const p of samples) await fetch(`http://127.0.0.1:${appPort}${p}`);
upstream.setWeek(MOCK_WEEKS[1]);

console.log(`[demo] 모의 데이터로 실행 중입니다 (지난 측정 주 ${MOCK_WEEKS[0]} 저장 완료, 현재 측정 주 ${MOCK_WEEKS[1]}).`);
for (const p of samples) console.log(`  http://localhost:${appPort}${p}`);
