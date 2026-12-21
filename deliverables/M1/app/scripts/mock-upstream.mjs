// GenRank.com API v2를 대신하는 모의 서버. 경로·파라미터·응답 형식은 API 문서
// (https://www.genrank.com/api/v2/docs.md, 2.12.1)를 따르고, 브랜드·순위·점수는 가상의 값이다.
// 구현한 경로: GET /api/v2/entities/{id}/history, GET /api/v2/categories/{key}/rankings
// 키가 맞지 않으면 문서와 같은 401 { error, code }를 돌려주어, 앱 서버가 환경 변수의 키로 호출하는 흐름을 그대로 검증한다.
import http from 'node:http';
import { readdir, readFile } from 'node:fs/promises';

export const MOCK_WEEKS = ['2026-12-13', '2026-12-20'];
const ROOT = new URL('../fixtures/mock/rankings/', import.meta.url);

async function editions(categoryKey, upTo) {
  let files;
  try {
    files = await readdir(new URL(`${categoryKey}/`, ROOT));
  } catch {
    return [];
  }
  const weeks = files.map((f) => f.replace(/\.json$/, '')).filter((w) => w <= upTo).sort();
  return Promise.all(weeks.map(async (w) => JSON.parse(await readFile(new URL(`${categoryKey}/${w}.json`, ROOT), 'utf8'))));
}

export function createUpstream({ key, week = MOCK_WEEKS.at(-1) }) {
  const state = { week, hits: 0 };
  const server = http.createServer(async (req, res) => {
    const json = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, max-age=60' });
      res.end(JSON.stringify(body));
    };
    const fail = (status, code, error) => json(status, { error, code });
    state.hits += 1;
    if (req.headers.authorization !== `Bearer ${key}`) return fail(401, 'UNAUTHORIZED', 'No key, an unknown key, or a revoked or expired key');
    const url = new URL(req.url, 'http://localhost');
    const q = url.searchParams;
    if (!['ko', 'en'].includes(q.get('language'))) return fail(400, 'VALIDATION_ERROR', 'language is required: ko or en');
    const meta = { generated_at: new Date().toISOString(), methodology_version: '7.1' };

    let m = url.pathname.match(/^\/api\/v2\/categories\/([^/]+)\/rankings$/);
    if (m) {
      const all = await editions(decodeURIComponent(m[1]), state.week);
      if (!all.length) return fail(404, 'NOT_FOUND', 'No such category in this language');
      const ed = q.has('week') ? all.find((e) => e.week_start === q.get('week')) : all.at(-1);
      if (!ed) return fail(404, 'WEEK_NOT_MEASURED', 'Nothing was measured for that week');
      const offset = Number(q.get('offset') || 0);
      const limit = Number(q.get('limit') || 50);
      // 예시 응답은 일부 순위만 담고 있으므로, 순위 번호로 offset·limit 범위를 자른다.
      const rankings = ed.rankings.filter((r) => r.rank > offset && r.rank <= offset + limit);
      return json(200, { ...ed, meta, offset, rankings });
    }

    m = url.pathname.match(/^\/api\/v2\/entities\/([^/]+)\/history$/);
    if (m) {
      const id = decodeURIComponent(m[1]);
      const weeks = Number(q.get('weeks') || 26);
      const categories = [];
      let entity = null;
      for (const cat of await readdir(ROOT)) {
        const eds = (await editions(cat, state.week)).slice(-weeks);
        const points = [];
        for (const ed of eds) {
          const row = ed.rankings.find((r) => r.id === id || r.slug === id);
          if (!row) continue;
          entity = { id: row.id, slug: row.slug, name: row.name };
          points.push({ week_start: ed.week_start, methodology_version: ed.methodology_version, rank: row.rank, total: ed.total });
        }
        if (points.length) categories.push({ category: eds.at(-1).category, points });
      }
      if (!entity) return fail(404, 'NOT_FOUND', 'No such entity in this language');
      return json(200, { meta, entity, categories });
    }

    return fail(404, 'NOT_FOUND', 'unknown route');
  });
  return { server, state, setWeek: (w) => (state.week = w) };
}
