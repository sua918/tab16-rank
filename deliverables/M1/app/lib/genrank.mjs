// GenRank.com API v2 호출부(문서: https://www.genrank.com/api/v2/docs.md, API 2.12.1).
// API 키는 서버 환경 변수에서만 읽고, 응답·오류 메시지·로그에 포함하지 않는다.
import { loadSnapshots, saveSnapshot } from './store.mjs';

export class GenRankError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code; // 'config' | 'not_found' | 'rate' | 'upstream' | 'timeout' | 'shape'
  }
}

const DEFAULT_BASE = 'https://www.genrank.com/api/v2';

// 색인 언어 → GenRank.com 상세 페이지 locale. 브랜드 slug는 색인 언어마다 따로 있어(문서 Conventions) 둘을 함께 바꾼다.
// 상세 페이지: https://www.genrank.com/{locale}/e/{slug} (2026-12-22 실제 Chrome으로 ko-kr·en-us 예시 확인)
export const LANGUAGES = { ko: 'ko-kr', en: 'en-us' };
export function defaultLanguage() {
  return config().language;
}
export function detailUrl(slug, language) {
  return `https://www.genrank.com/${LANGUAGES[language] || 'ko-kr'}/e/${encodeURIComponent(slug)}`;
}

function config() {
  const env = process.env;
  return {
    key: env.GENRANK_API_KEY || '',
    base: (env.GENRANK_API_BASE || DEFAULT_BASE).replace(/\/+$/, ''),
    language: LANGUAGES[env.GENRANK_LANGUAGE] ? env.GENRANK_LANGUAGE : 'ko',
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


// 오류 본문은 문서상 항상 { error, code }다. 화면에는 code와 상태만 싣는다.
async function call(c, pathname, params, language) {
  const url = new URL(c.base + pathname);
  url.searchParams.set('language', language);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  let res;
  try {
    res = await fetch(url, {
      headers: { Authorization: `Bearer ${c.key}`, accept: 'application/json' },
      signal: AbortSignal.timeout(c.timeoutMs),
    });
  } catch (err) {
    if (err.name === 'TimeoutError') throw new GenRankError('timeout', `GenRank API가 ${c.timeoutMs / 1000}초 안에 응답하지 않았습니다.`);
    throw new GenRankError('upstream', 'GenRank API에 연결하지 못했습니다.');
  }
  let body = null;
  try {
    body = await res.json();
  } catch {
    if (res.ok) throw new GenRankError('shape', 'GenRank API 응답이 JSON이 아닙니다.');
  }
  if (res.ok) return { body, staleAt: res.headers.get('x-genrank-stale') };
  const code = body?.code || '';
  if (res.status === 404) throw new GenRankError('not_found', 'GenRank.com에 이 브랜드 또는 카테고리가 없습니다.');
  if (res.status === 410) throw new GenRankError('not_found', 'GenRank.com 색인에서 제거된 브랜드입니다.');
  if (res.status === 429) {
    const wait = Number(res.headers.get('retry-after') || body?.retry_after_seconds);
    throw new GenRankError('rate', `GenRank API 호출 한도를 넘었습니다(${code || 'HTTP 429'}).${Number.isFinite(wait) ? ` ${wait}초 뒤 다시 열어 주세요.` : ''}`);
  }
  if (res.status === 401) throw new GenRankError('upstream', 'GenRank API 키가 없거나 유효하지 않습니다(HTTP 401).');
  throw new GenRankError('upstream', `GenRank API가 오류를 반환했습니다(HTTP ${res.status}${code ? ` ${code}` : ''}).`);
}

// 1) /entities/{id}/history 로 이 카테고리의 최신 순위를 찾고
// 2) /categories/{key}/rankings 의 같은 측정 주에서 그 행을 읽어 previous_rank·score를 얻는다.
async function fetchCurrent(brand, category, language) {
  const c = config();
  if (!c.key) throw new GenRankError('config', 'GENRANK_API_KEY 환경 변수가 설정되지 않았습니다.');

  const hist = await call(c, `/entities/${encodeURIComponent(brand)}/history`, { weeks: 1, categories: 30 }, language);
  const entity = hist.body?.entity;
  const series = (hist.body?.categories || []).find((x) => x?.category?.key === category);
  const latest = series?.points?.at(-1);
  if (!entity || !series) throw new GenRankError('not_found', 'GenRank.com 최신 순위에서 이 브랜드가 이 카테고리에 없습니다.');
  if (!Number.isInteger(latest?.rank) || typeof latest.week_start !== 'string') {
    throw new GenRankError('shape', 'GenRank API 응답에서 순위 또는 측정 주를 찾지 못했습니다.');
  }

  // 동순위 등으로 위치가 밀려도 찾도록 앞뒤 2개씩 함께 받는다.
  const offset = Math.max(0, latest.rank - 3);
  const rk = await call(c, `/categories/${encodeURIComponent(category)}/rankings`, { week: latest.week_start, offset, limit: 5 }, language);
  const row = (rk.body?.rankings || []).find((r) => r.id === entity.id || r.slug === entity.slug);
  if (!row || !Number.isInteger(row.rank)) throw new GenRankError('shape', 'GenRank 카테고리 순위표에서 이 브랜드 행을 찾지 못했습니다.');

  return {
    week: rk.body.week_start,
    rank: row.rank,
    previousRank: Number.isInteger(row.previous_rank) ? row.previous_rank : null,
    previousWeek: rk.body.previous_week || null,
    score: Number.isFinite(row.score) ? row.score : null,
    total: Number.isInteger(rk.body.total) ? rk.body.total : null,
    name: row.name || entity.name || brand,
    categoryName: rk.body.category?.name_ko || category,
    methodologyVersion: rk.body.methodology_version || null,
    apiStaleAt: rk.staleAt || hist.staleAt || null,
    // slug는 history의 entity.slug(rankings[].slug와 같은 값)다. 색인 언어의 slug라 같은 언어의 locale로만 연결한다.
    slug: row.slug || entity.slug,
    language,
    pageUrl: detailUrl(row.slug || entity.slug || brand, language),
    fetchedAt: new Date().toISOString(),
  };
}

function withPrevious(current) {
  return current.previousRank == null ? null : { rank: current.previousRank, week: current.previousWeek };
}

const cache = new Map();

// 이번 측정 주 응답을 받아 서버에 저장한다. API 호출이 실패하면 저장된 마지막 응답을 stale 사유와 함께 돌려준다.
export async function getRank(brand, category, language = config().language) {
  const cacheKey = `${language}\n${brand}\n${category}`;
  const storeKey = `${language}:${brand}`;
  const hit = cache.get(cacheKey);
  if (hit && hit.expires > Date.now()) return hit.value;

  let value;
  try {
    const current = await fetchCurrent(brand, category, language);
    // 저장 실패(읽기 전용 파일 시스템 등)는 화면 표시를 막지 않는다.
    await saveSnapshot(storeKey, category, current).catch((e) => console.error('[tab16] 응답 저장 실패:', e.message));
    value = { current, previous: withPrevious(current), stale: null };
  } catch (err) {
    if (!(err instanceof GenRankError) || err.code === 'not_found' || err.code === 'config') throw err;
    const current = (await loadSnapshots(storeKey, category).catch(() => [])).at(-1);
    if (!current) throw err;
    value = { current, previous: withPrevious(current), stale: err.message };
  }
  const ttl = config().cacheTtlMs;
  if (ttl > 0 && !value.stale) cache.set(cacheKey, { value, expires: Date.now() + ttl });
  return value;
}
