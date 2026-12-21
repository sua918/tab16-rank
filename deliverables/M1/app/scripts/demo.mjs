// 키 없이 동작을 확인하는 데모. 문서 형식을 따르는 모의 GenRank API 서버와 앱 서버를 함께 실행한다.
import { randomBytes } from 'node:crypto';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createUpstream, MOCK_WEEKS } from './mock-upstream.mjs';

const appPort = Number(process.env.PORT || 3016);
const upstreamPort = Number(process.env.MOCK_PORT || 4016);
const samples = ['/brand/sample-coffee/sample-cafe', '/brand/sample-tea/sample-cafe', '/brand/sample-juice/sample-cafe'];

// 모의 키는 실행할 때마다 새로 만들고 파일에 쓰지 않는다.
const key = `grk_${randomBytes(24).toString('hex')}`;
Object.assign(process.env, {
  GENRANK_API_KEY: key,
  GENRANK_API_BASE: `http://127.0.0.1:${upstreamPort}/api/v2`,
  DATA_DIR: await mkdtemp(path.join(os.tmpdir(), 'tab16-demo-')),
  CACHE_TTL_MS: '0',
  DEMO_SAMPLE_PATHS: samples.join(','),
});

const upstream = createUpstream({ key, week: MOCK_WEEKS.at(-1) });
await new Promise((r) => upstream.server.listen(upstreamPort, '127.0.0.1', r));
const { createApp } = await import('../server.mjs');
await new Promise((r) => createApp().listen(appPort, r));

console.log(`[demo] 모의 데이터로 실행 중입니다 (측정 주 ${MOCK_WEEKS.at(-1)}).`);
for (const p of samples) console.log(`  http://localhost:${appPort}${p}`);
