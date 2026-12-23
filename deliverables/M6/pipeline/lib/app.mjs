// 로컬 모의 데이터 앱(deliverables/M3/app의 npm run demo와 같은 구성)을 띄운다. 실제 API 키를 쓰지 않는다.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../M3/app');

export async function startMockApp({ port, mockPort, startWeek, tabPollMs = 2000, runsCheckMs = 1000 }) {
  const env = {
    ...process.env,
    PORT: String(port),
    MOCK_PORT: String(mockPort),
    DEMO_START_WEEK: startWeek,
    TAB_POLL_MS: String(tabPollMs),
    RUNS_CHECK_MS: String(runsCheckMs),
    SUNDAY_RUNS_CHECK_MS: String(runsCheckMs),
    DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'tab16-m6-')),
  };
  // 실제 키가 환경에 있어도 모의 서버로만 가도록 비운다(demo.mjs가 매번 새 모의 키를 만든다).
  delete env.GENRANK_API_KEY;
  const proc = spawn(process.execPath, ['scripts/demo.mjs'], { cwd: appDir, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`모의 앱이 시작되지 않았습니다:\n${out}`)), 20000);
    const onData = (d) => {
      out += d;
      if (out.includes('새 측정 주 흉내')) {
        clearTimeout(timer);
        resolve();
      }
    };
    proc.stdout.on('data', onData);
    proc.stderr.on('data', onData);
    proc.on('exit', (code) => reject(new Error(`모의 앱이 종료되었습니다(${code}):\n${out}`)));
  });
  return {
    base: `http://localhost:${port}`,
    mock: `http://127.0.0.1:${mockPort}`,
    dataDir: env.DATA_DIR,
    // 모의 GenRank API에서 새 측정 주가 completed된 것처럼 바꾼다(데모 전용 주소).
    setWeek: async (week) => (await fetch(`http://127.0.0.1:${mockPort}/__mock?week=${week}`)).json(),
    stop: () => proc.kill(),
  };
}
