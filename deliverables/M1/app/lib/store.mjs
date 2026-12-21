// 브랜드·카테고리별로 측정 주마다 받은 응답을 파일로 저장한다.
// API가 실패하거나 한도(429)에 걸리면 마지막 저장 응답을 보여 주는 데 쓴다.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const KEEP = 12;

function dataDir() {
  // Vercel 함수는 /tmp 외에는 쓰기 불가
  return path.resolve(process.env.DATA_DIR || (process.env.VERCEL ? path.join(os.tmpdir(), 'tab16') : './data'));
}

function fileOf(brand, category) {
  // encodeURIComponent 결과에는 경로 구분자가 없으므로 저장 폴더 밖으로 나갈 수 없다.
  return path.join(dataDir(), 'store', `${encodeURIComponent(brand)}__${encodeURIComponent(category)}.json`);
}

export async function loadSnapshots(brand, category) {
  try {
    const parsed = JSON.parse(await readFile(fileOf(brand, category), 'utf8'));
    return Array.isArray(parsed.snapshots) ? parsed.snapshots : [];
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

// 같은 측정 주는 최신 응답으로 교체하고, 새 측정 주는 뒤에 추가한다.
export async function saveSnapshot(brand, category, snapshot) {
  const snapshots = (await loadSnapshots(brand, category)).filter((s) => s.week !== snapshot.week);
  snapshots.push(snapshot);
  const kept = snapshots.slice(-KEEP);
  const file = fileOf(brand, category);
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify({ snapshots: kept }, null, 2));
  await rename(tmp, file);
  return kept;
}
