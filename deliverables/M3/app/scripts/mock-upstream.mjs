// GenRank.com API v2를 대신하는 모의 서버. 경로·파라미터·응답 형식은 API 문서
// (https://www.genrank.com/api/v2/docs.md, 2.12.1)를 따르고, 브랜드·순위·점수는 가상의 값이다.
// 구현한 경로: GET /api/v2/runs, /entities/search, /entities/{id}/history, /categories/{key}/rankings
// 키가 맞지 않으면 문서와 같은 401 { error, code }를 돌려주어, 앱 서버가 환경 변수의 키로 호출하는 흐름을 그대로 검증한다.
// state.week: 지금까지 completed된 마지막 측정 주. state.delayMs: 응답 지연. state.fail: 강제 오류 상태 코드.
import http from 'node:http';
import { readdir, readFile } from 'node:fs/promises';

export const MOCK_WEEKS = ['2026-12-06', '2026-12-13', '2026-12-20'];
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

const q0 = (url, k) => url.searchParams.get(k);

export function createUpstream({ key, week = MOCK_WEEKS.at(-1) }) {
  const state = { week, hits: 0, paths: [], delayMs: 0, fail: 0, retryAfter: 23 };
  const server = http.createServer(async (req, res) => {
    const json = (status, body, headers = {}) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, max-age=60', ...headers });
      res.end(JSON.stringify(body));
    };
    const fail = (status, code, error, headers) => json(status, { error, code }, headers);
    state.hits += 1;
    const url = new URL(req.url, 'http://localhost');
    state.paths.push(url.pathname);
    // 데모·확인용 조작 주소(모의 서버에만 있음): /__mock?week=2026-12-20&delay=0&fail=0
    if (url.pathname === '/__mock') {
      if (q0(url, 'week')) state.week = q0(url, 'week');
      if (q0(url, 'delay') != null) state.delayMs = Number(q0(url, 'delay'));
      if (q0(url, 'fail') != null) state.fail = Number(q0(url, 'fail'));
      return json(200, { week: state.week, delayMs: state.delayMs, fail: state.fail });
    }
    if (state.delayMs) await new Promise((r) => setTimeout(r, state.delayMs));
    if (req.headers.authorization !== `Bearer ${key}`) return fail(401, 'UNAUTHORIZED', 'No key, an unknown key, or a revoked or expired key');
    if (state.fail === 429) return fail(429, 'RATE_LIMITED', 'Too many requests this minute.', { 'retry-after': String(state.retryAfter) });
    if (state.fail) return fail(state.fail, state.fail === 503 ? 'UNAVAILABLE' : 'INTERNAL_ERROR', 'forced error (mock)');
    const q = url.searchParams;
    const language = q.get('language');
    if (!['ko', 'en'].includes(language)) return fail(400, 'VALIDATION_ERROR', 'language is required: ko or en');
    const meta = { generated_at: new Date().toISOString(), methodology_version: '7.1' };

    if (url.pathname === '/api/v2/runs') {
      const runs = MOCK_WEEKS.filter((w) => w <= state.week)
        .slice(-Number(q.get('weeks') || 4))
        .reverse()
        .map((w) => ({ id: `run-${w}`, week_start: w, scope: 'national', language, trigger_type: 'cron', status: 'completed', questions_total: 100, questions_completed: 100, started_at: `${w}T00:00:00.000Z`, completed_at: `${w}T15:00:00.000Z`, routes: { batch: 0, direct: 100, openrouter: 0 } }));
      return json(200, { meta, runs });
    }

    if (url.pathname === '/api/v2/entities/search') {
      const term = (q.get('q') || '').toLowerCase();
      if (term.length < 2) return fail(400, 'VALIDATION_ERROR', 'q must be 2 to 100 characters');
      const found = new Map();
      for (const cat of await readdir(ROOT)) {
        const ed = (await editions(cat, state.week)).at(-1);
        for (const r of ed?.rankings || []) {
          const name = r.name.toLowerCase();
          if (!name.includes(term) && !r.slug.includes(term)) continue;
          const kind = name.replace('(모의)', '') === term || r.slug === term ? 'exact' : 'name';
          found.set(r.id, { id: r.id, slug: r.slug, name: r.name, type: 'brand', aliases: [], website: null, region_id: null, parent_entity_id: null, categories: [ed.category], score_summary: null, match: { kind, score: kind === 'exact' ? 1 : 0.6 } });
        }
      }
      return json(200, { meta, entities: [...found.values()].slice(0, Number(q.get('limit') || 10)) });
    }

    let m = url.pathname.match(/^\/api\/v2\/categories\/([^/]+)\/rankings$/);
    if (m) {
      const all = await editions(decodeURIComponent(m[1]), state.week);
      if (!all.length) return fail(404, 'NOT_FOUND', 'No such category in this language');
      const ed = q.has('week') ? all.find((e) => e.week_start === q.get('week')) : all.at(-1);
      if (!ed) return fail(404, 'WEEK_NOT_MEASURED', 'Nothing was measured for that week');
      const offset = Number(q.get('offset') || 0);
      const limit = Number(q.get('limit') || 50);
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
        // 문서에 points 순서가 없으므로, 앱이 순서에 기대지 않는지 보려고 최신 주를 앞에 둔다.
        if (points.length) categories.push({ category: eds.at(-1).category, points: points.reverse() });
      }
      if (!entity) return fail(404, 'NOT_FOUND', 'No such entity in this language');
      return json(200, { meta, entity, categories });
    }

    return fail(404, 'NOT_FOUND', 'unknown route');
  });
  return { server, state, setWeek: (w) => (state.week = w) };
}
