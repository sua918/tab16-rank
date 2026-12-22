// 저장된 응답의 측정 주를 강제로 바꾸는 확인용 스크립트. 열어 둔 탭이 새로 고침 없이 파비콘·제목을 바꾸는지 볼 때 쓴다.
// 사용: DATA_DIR=<저장 위치> node scripts/force-week.mjs <브랜드 slug> <카테고리 key> <측정 주 YYYY-MM-DD> <순위> [지난 순위]
// KV 환경 변수(KV_REST_API_URL, KV_REST_API_TOKEN)가 있으면 KV의 값을 바꾼다. 언어는 GENRANK_LANGUAGE(기본 ko).
import { kvGet, kvSet } from '../lib/kv.mjs';

const [slug, category, week, rank, previousRank] = process.argv.slice(2);
if (!slug || !category || !/^\d{4}-\d{2}-\d{2}$/.test(week || '') || !Number(rank)) {
  console.error('사용: node scripts/force-week.mjs <브랜드 slug> <카테고리 key> <YYYY-MM-DD> <순위> [지난 순위]');
  process.exit(1);
}
const key = `tab:${process.env.GENRANK_LANGUAGE || 'ko'}:${slug}:${category}`;
const rec = await kvGet(key);
if (!rec) {
  console.error(`저장된 응답이 없습니다: ${key} (먼저 그 브랜드 주소를 한 번 여세요)`);
  process.exit(1);
}
const r = Number(rank);
const p = previousRank == null ? rec.rank : Number(previousRank);
const me = rec.rows.find((x) => x.slug === rec.slug);
// 내 행만 새 순위로 옮긴다(확인용 값이며 GenRank.com 측정값이 아니다).
me.rank = r;
me.previousRank = p;
rec.rows.sort((a, b) => a.rank - b.rank);
Object.assign(rec, { previousWeek: rec.week, week, rank: r, previousRank: p, history: [...rec.history, { week, rank: r, total: rec.total }] });
await kvSet(key, rec);
console.log(`${key} → ${week} 주 ${r}위 (지난 ${p}위)로 바꿨습니다.`);
