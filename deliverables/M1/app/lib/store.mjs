// 브랜드·카테고리별 지난 응답을 파일로 저장한다.
// GenRank API가 과거 주를 주는지 확인하지 못했으므로, 지난주 순위는 여기 저장한 응답과 비교한다.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

const KEEP = 12;

function dataDir() {
  return path.resolve(process.env.DATA_DIR || './data');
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
