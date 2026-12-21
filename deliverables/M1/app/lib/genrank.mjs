// GenRank API 호출부. API 키는 서버 환경 변수에서만 읽고, 응답·오류 메시지·로그에 포함하지 않는다.
import { loadSnapshots, saveSnapshot } from './store.mjs';

export class GenRankError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code; // 'config' | 'not_found' | 'upstream' | 'timeout' | 'shape'
  }
}

function config() {
  const env = process.env;
  return {
    key: env.GENRANK_API_KEY || '',
    base: env.GENRANK_API_BASE || '',
    path: env.GENRANK_RANK_PATH || '',
    pageUrlTemplate: env.GENRANK_PAGE_URL_TEMPLATE || '',
    authHeader: env.GENRANK_AUTH_HEADER || 'Authorization',
    authPrefix: env.GENRANK_AUTH_PREFIX ?? 'Bearer ',
    fields: {
      rank: env.GENRANK_FIELD_RANK || 'rank',
      week: env.GENRANK_FIELD_WEEK || 'week',
      index: env.GENRANK_FIELD_INDEX || 'index',
      url: env.GENRANK_FIELD_URL || 'url',
      name: env.GENRANK_FIELD_NAME || 'brand.name',
    },
    timeoutMs: Number(env.GENRANK_TIMEOUT_MS || 8000),
    cacheTtlMs: Number(env.CACHE_TTL_MS ?? 600000),
  };
}

// API 주소가 이 PC를 가리키면 모의 서버(scripts/mock-upstream.mjs)로 본다. 화면에 모의 데이터 표시를 붙인다.
export function isMockUpstream() {
  try {
    return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(config().base).hostname);
  } catch {
    return false;
  }
}

function pick(obj, dotted) {
  return dotted.split('.').reduce((v, k) => (v == null ? undefined : v[k]), obj);
}

function fill(template, brand, category) {
  return template
    .replaceAll('{brand}', encodeURIComponent(brand))
    .replaceAll('{category}', encodeURIComponent(category));
}

function safeHttpUrl(value) {
  try {
    const u = new URL(String(value));
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '';
  } catch {
    return '';
  }
}

async function fetchCurrent(brand, category) {
  const c = config();
  if (!c.key || !c.base || !c.path) {
    throw new GenRankError('config', 'GENRANK_API_KEY, GENRANK_API_BASE, GENRANK_RANK_PATH 환경 변수가 설정되지 않았습니다.');
  }
  const url = new URL(fill(c.path, brand, category), c.base);
  let res;
  try {
    res = await fetch(url, {
      headers: { [c.authHeader]: `${c.authPrefix}${c.key}`, accept: 'application/json' },
      signal: AbortSignal.timeout(c.timeoutMs),
    });
  } catch (err) {
    if (err.name === 'TimeoutError') throw new GenRankError('timeout', `GenRank API가 ${c.timeoutMs / 1000}초 안에 응답하지 않았습니다.`);
    throw new GenRankError('upstream', 'GenRank API에 연결하지 못했습니다.');
  }
  if (res.status === 404) throw new GenRankError('not_found', 'GenRank에 이 브랜드·카테고리의 측정값이 없습니다.');
  if (!res.ok) throw new GenRankError('upstream', `GenRank API가 오류를 반환했습니다(HTTP ${res.status}).`);
  let body;
  try {
    body = await res.json();
  } catch {
    throw new GenRankError('shape', 'GenRank API 응답이 JSON이 아닙니다.');
  }
  const rank = Number(pick(body, c.fields.rank));
  const week = pick(body, c.fields.week);
  if (!Number.isInteger(rank) || rank < 1 || typeof week !== 'string' || !week) {
    throw new GenRankError('shape', 'GenRank API 응답에서 순위 또는 측정 주를 찾지 못했습니다.');
  }
  const rawIndex = pick(body, c.fields.index);
  const index = rawIndex == null ? NaN : Number(rawIndex);
  const name = pick(body, c.fields.name);
  return {
    week,
    rank,
    index: Number.isFinite(index) ? index : null,
    name: typeof name === 'string' && name ? name : brand,
    pageUrl:
      safeHttpUrl(pick(body, c.fields.url)) ||
      (c.pageUrlTemplate && safeHttpUrl(fill(c.pageUrlTemplate, brand, category))) ||
      'https://genrank.com/',
    fetchedAt: new Date().toISOString(),
  };
}

const cache = new Map();

// 이번 측정 주 응답을 받아 저장하고, 저장된 다른 측정 주 중 가장 최근 것을 "지난 측정"으로 돌려준다.
// API 호출이 실패하면 저장된 마지막 응답을 stale 사유와 함께 돌려준다.
export async function getRank(brand, category) {
  const cacheKey = `${brand}\n${category}`;
  const hit = cache.get(cacheKey);
  if (hit && hit.expires > Date.now()) return hit.value;

  let value;
  try {
    const current = await fetchCurrent(brand, category);
    const snapshots = await saveSnapshot(brand, category, current);
    value = { current, previous: snapshots.filter((s) => s.week !== current.week).at(-1) || null, stale: null };
  } catch (err) {
    if (!(err instanceof GenRankError) || err.code === 'not_found') throw err;
    const snapshots = await loadSnapshots(brand, category);
    const current = snapshots.at(-1);
    if (!current) throw err;
    value = { current, previous: snapshots.at(-2) || null, stale: err.message };
  }
  const ttl = config().cacheTtlMs;
  if (ttl > 0 && !value.stale) cache.set(cacheKey, { value, expires: Date.now() + ttl });
  return value;
}
