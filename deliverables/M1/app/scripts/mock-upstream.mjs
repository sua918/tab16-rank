// GenRank API를 대신하는 모의 서버. 실제 GenRank API가 아니며, 경로와 응답 형식은 이 데모를 위해 임의로 정한 것이다.
// 키 헤더가 맞지 않으면 401을 돌려주어, 앱 서버가 환경 변수의 키로 호출하는 흐름을 그대로 검증한다.
import http from 'node:http';
import { readFile } from 'node:fs/promises';

export const MOCK_RANK_PATH = '/mock/brands/{brand}/categories/{category}/weekly';
export const MOCK_WEEKS = ['2026-W50', '2026-W51'];

export function createUpstream({ key, week = MOCK_WEEKS.at(-1) }) {
  const state = { week, hits: 0 };
  const server = http.createServer(async (req, res) => {
    const json = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(body));
    };
    state.hits += 1;
    if (req.headers.authorization !== `Bearer ${key}`) return json(401, { error: 'invalid api key' });
    const m = new URL(req.url, 'http://localhost').pathname.match(/^\/mock\/brands\/([^/]+)\/categories\/([^/]+)\/weekly$/);
    if (!m) return json(404, { error: 'unknown path' });
    const fixture = JSON.parse(await readFile(new URL(`../fixtures/mock/${state.week}.json`, import.meta.url), 'utf8'));
    const entry = fixture[`${decodeURIComponent(m[1])}/${decodeURIComponent(m[2])}`];
    if (!entry) return json(404, { error: 'brand or category not found' });
    return json(200, { ...entry, week: state.week });
  });
  return { server, state, setWeek: (w) => (state.week = w) };
}
