// GenRank.com API v2 호출부(문서: https://www.genrank.com/api/v2/docs.md, API 2.12.1).
// API 키는 서버 환경 변수에서만 읽고, 응답·오류 메시지·로그에 포함하지 않는다.
//
// 갱신 방식(문서 "Caching and freshness"): 받은 응답은 KV에 저장해 두고 그대로 쓴다.
// /runs?language=ko 를 정해진 간격(기본 15분, 일요일 60분)으로만 확인해, 저장한 응답보다 새 측정 주가
// completed가 되었을 때만 해당 응답을 다시 받는다. 열린 탭이 아무리 많아도 API 호출은 늘지 않는다.
import { kvAdd, kvGet, kvSet } from './kv.mjs';

export class GenRankError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code; // 'config' | 'not_found' | 'empty' | 'rate' | 'upstream' | 'timeout' | 'shape'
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
    runsCheckMs: Number(env.RUNS_CHECK_MS ?? 15 * 60 * 1000),
    sundayRunsCheckMs: Number(env.SUNDAY_RUNS_CHECK_MS ?? 60 * 60 * 1000),
    // 대회 키 한도: 분당 30, 일요일은 기본 한도 분당 10. 한 서버 인스턴스가 그보다 적게 부르도록 막는다.
    perMinute: Number(env.API_PER_MINUTE || 25),
    sundayPerMinute: Number(env.SUNDAY_API_PER_MINUTE || 8),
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

// 일요일(KST)은 대회 키도 기본 한도(분당 10, 하루 100)다(문서 changelog 2.11.2).
export function isSundayKST(now = Date.now()) {
  return new Date(now + 9 * 3600 * 1000).getUTCDay() === 0;
}

const budget = { windowStart: 0, used: 0, cooldownUntil: 0 };

function takeBudget(c) {
  const now = Date.now();
  if (now < budget.cooldownUntil) {
    throw new GenRankError('rate', `GenRank API 호출 한도에 걸려 ${Math.ceil((budget.cooldownUntil - now) / 1000)}초 동안 새로 부르지 않습니다.`);
  }
  if (now - budget.windowStart >= 60000) Object.assign(budget, { windowStart: now, used: 0 });
  const limit = isSundayKST(now) ? c.sundayPerMinute : c.perMinute;
  if (budget.used >= limit) throw new GenRankError('rate', `이 서비스가 이번 1분 동안 쓸 GenRank API 호출(${limit}회)을 다 썼습니다. 1분 뒤 다시 열어 주세요.`);
  budget.used += 1;
}

// 오류 본문은 문서상 항상 { error, code }다. 화면에는 code와 상태만 싣는다.
async function call(pathname, params, language) {
  const c = config();
  if (!c.key) throw new GenRankError('config', 'GENRANK_API_KEY 환경 변수가 설정되지 않았습니다.');
  takeBudget(c);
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
    if (Number.isFinite(wait)) budget.cooldownUntil = Date.now() + wait * 1000;
    throw new GenRankError('rate', `GenRank API 호출 한도를 넘었습니다(${code || 'HTTP 429'}).${Number.isFinite(wait) ? ` ${wait}초 뒤 다시 열어 주세요.` : ''}`);
  }
  if (res.status === 401) throw new GenRankError('upstream', 'GenRank API 키가 없거나 유효하지 않습니다(HTTP 401).');
  throw new GenRankError('upstream', `GenRank API가 오류를 반환했습니다(HTTP ${res.status}${code ? ` ${code}` : ''}).`);
}

// 마지막으로 completed가 된 측정 주. /runs 는 간격마다 한 번만 부르고 결과를 KV에 둔다(서버 인스턴스끼리 공유).
export async function latestCompletedWeek(language) {
  const c = config();
  const key = `runs:${language}`;
  const rec = await kvGet(key).catch(() => null);
  const interval = isSundayKST() ? c.sundayRunsCheckMs : c.runsCheckMs;
  if (rec && Date.now() - Date.parse(rec.checkedAt) < interval) return rec.week;
  let week = rec?.week ?? null;
  try {
    const { body } = await call('/runs', { weeks: 4 }, language);
    const done = (body?.runs || [])
      .filter((r) => r?.status === 'completed' && (r.language == null || r.language === language) && typeof r.week_start === 'string')
      .map((r) => r.week_start)
      .sort()
      .at(-1);
    if (done && (!week || done > week)) week = done;
  } catch (err) {
    if (!(err instanceof GenRankError)) throw err;
    // 실패해도 확인 시각은 기록해 다음 간격까지 다시 부르지 않는다(저장된 응답을 계속 씀).
  }
  await kvSet(key, { week, checkedAt: new Date().toISOString() }).catch((e) => console.error('[tab16] 저장 실패:', e.message));
  return week;
}

// 저장된 응답을 먼저 쓰고, 새 측정 주가 completed일 때만 fetcher로 다시 받는다.
// maxAgeMs: 측정 주가 없는 응답(검색 결과)의 보관 기간.
async function fresh(key, language, fetcher, { maxAgeMs = 7 * 86400000 } = {}) {
  const stored = await kvGet(key).catch(() => null);
  const latest = await latestCompletedWeek(language);
  const upToDate = (rec) =>
    rec && (rec.week ? !latest || rec.week >= latest || rec.checkedWeek >= latest : Date.now() - Date.parse(rec.fetchedAt) < maxAgeMs);
  if (upToDate(stored)) return { data: stored, stale: null };

  // 없는 브랜드·카테고리도 같은 측정 주 동안은 다시 묻지 않는다.
  const miss = await kvGet(`miss:${key}`).catch(() => null);
  if (miss && (miss.checkedWeek ?? null) === latest && Date.now() - Date.parse(miss.at) < 86400000) {
    throw new GenRankError(miss.code, miss.message);
  }
  try {
    const data = { ...(await fetcher()), checkedWeek: latest, fetchedAt: new Date().toISOString() };
    await kvSet(key, data).catch((e) => console.error('[tab16] 저장 실패:', e.message));
    return { data, stale: null };
  } catch (err) {
    if (!(err instanceof GenRankError)) throw err;
    if (err.code === 'not_found' || err.code === 'empty') {
      await kvSet(`miss:${key}`, { code: err.code, message: err.message, checkedWeek: latest, at: new Date().toISOString() }).catch(() => {});
      throw err;
    }
    if (stored && err.code !== 'config') return { data: stored, stale: err.message };
    throw err;
  }
}

const byWeek = (a, b) => (a.week < b.week ? -1 : a.week > b.week ? 1 : 0);

// 브랜드 한 곳의 카테고리별 최근 8주 순위. /entities/{slug}/history (1회)
export function getBrand(slug, language) {
  return fresh(`brand:${language}:${slug}`, language, async () => {
    const { body, staleAt } = await call(`/entities/${encodeURIComponent(slug)}/history`, { weeks: 8, categories: 30 }, language);
    const entity = body?.entity;
    if (!entity?.slug) throw new GenRankError('shape', 'GenRank API 응답에서 브랜드 정보를 찾지 못했습니다.');
    const categories = (body.categories || [])
      .filter((x) => x?.category?.key && Array.isArray(x.points))
      .map((x) => ({
        key: x.category.key,
        name: (language === 'en' ? x.category.name_en : x.category.name_ko) || x.category.key,
        // points 순서는 문서에 없어서 측정 주로 정렬한다.
        points: x.points
          .filter((p) => Number.isInteger(p.rank) && typeof p.week_start === 'string')
          .map((p) => ({ week: p.week_start, rank: p.rank, total: p.total ?? null }))
          .sort(byWeek),
      }))
      .filter((x) => x.points.length);
    if (!categories.length) throw new GenRankError('empty', `GenRank.com에서 ${entity.name}의 카테고리 순위가 아직 없습니다.`);
    const week = categories.map((x) => x.points.at(-1).week).sort().at(-1);
    return { week, language, entity: { id: entity.id, slug: entity.slug, name: entity.name }, categories, pageUrl: detailUrl(entity.slug, language), apiStaleAt: staleAt || null };
  });
}

// 브랜드·카테고리 탭 하나. 브랜드 기록(위) + /categories/{key}/rankings 의 이번 주 주변 순위(1회).
// 이번 주와 지난주 순위를 모두 덮도록 위아래 3계단씩 넓혀 받아, 누구를 추월했고 누구에게 밀렸는지 계산한다.
export async function getTab(slug, category, language) {
  return fresh(`tab:${language}:${slug}:${category}`, language, async () => {
    const brand = (await getBrand(slug, language)).data;
    const series = brand.categories.find((x) => x.key === category);
    if (!series) throw new GenRankError('not_found', `GenRank.com 최신 순위에서 ${brand.entity.name}이(가) 이 카테고리에 없습니다.`);
    const latest = series.points.at(-1);
    const before = series.points.at(-2)?.rank ?? latest.rank;
    const from = Math.max(1, Math.min(latest.rank, before) - 3);
    const limit = Math.min(100, Math.max(latest.rank, before) + 3 - from + 1);
    const { body, staleAt } = await call(`/categories/${encodeURIComponent(category)}/rankings`, { week: latest.week, offset: from - 1, limit }, language);
    const rows = (body?.rankings || [])
      .filter((r) => Number.isInteger(r.rank) && r.slug)
      .map((r) => ({ rank: r.rank, slug: r.slug, name: r.name || r.slug, score: Number.isFinite(r.score) ? r.score : null, previousRank: Number.isInteger(r.previous_rank) ? r.previous_rank : null }))
      .sort((a, b) => a.rank - b.rank);
    const me = rows.find((r) => r.slug === brand.entity.slug);
    if (!me) throw new GenRankError('shape', 'GenRank 카테고리 순위표에서 이 브랜드 행을 찾지 못했습니다.');
    return {
      week: body.week_start,
      previousWeek: body.previous_week || null,
      language,
      slug: brand.entity.slug,
      name: me.name || brand.entity.name,
      category,
      categoryName: (language === 'en' ? body.category?.name_en : body.category?.name_ko) || series.name,
      rank: me.rank,
      previousRank: me.previousRank,
      score: me.score,
      total: Number.isInteger(body.total) ? body.total : null,
      methodologyVersion: body.methodology_version || null,
      rows,
      history: series.points,
      pageUrl: detailUrl(brand.entity.slug, language),
      apiStaleAt: staleAt || brand.apiStaleAt || null,
    };
  });
}

// 카테고리 상위 10. /categories/{key}/rankings?limit=10 (1회). 색인 전체를 다시 내보내지 않도록 10개만 받는다.
export function getCategory(category, language) {
  return fresh(`category:${language}:${category}`, language, async () => {
    const { body, staleAt } = await call(`/categories/${encodeURIComponent(category)}/rankings`, { limit: 10 }, language);
    const rows = (body?.rankings || [])
      .filter((r) => Number.isInteger(r.rank) && r.slug)
      .map((r) => ({ rank: r.rank, slug: r.slug, name: r.name || r.slug, previousRank: Number.isInteger(r.previous_rank) ? r.previous_rank : null, pageUrl: detailUrl(r.slug, language) }));
    if (!rows.length) throw new GenRankError('empty', '이 카테고리에는 이번 측정 주에 순위가 매겨진 브랜드가 없습니다.');
    return {
      week: body.week_start,
      previousWeek: body.previous_week || null,
      language,
      category,
      categoryName: (language === 'en' ? body.category?.name_en : body.category?.name_ko) || category,
      total: Number.isInteger(body.total) ? body.total : null,
      methodologyVersion: body.methodology_version || null,
      rows,
      apiStaleAt: staleAt || null,
    };
  });
}

// 첫 화면 브랜드 입력. /entities/search?q= (1회). 측정 주가 없는 응답이라 7일 동안 저장해 쓴다.
export function searchBrands(q, language) {
  return fresh(`search:${language}:${q.toLowerCase()}`, language, async () => {
    const { body } = await call('/entities/search', { q, limit: 8 }, language);
    const entities = (body?.entities || [])
      .filter((e) => e?.slug && !e.region_id)
      .map((e) => ({
        slug: e.slug,
        name: e.name || e.slug,
        exact: e.match?.kind === 'exact',
        categories: (e.categories || []).map((x) => (language === 'en' ? x.name_en : x.name_ko) || x.key).slice(0, 3),
        pageUrl: detailUrl(e.slug, language),
      }));
    if (!entities.length) throw new GenRankError('empty', `‘${q}’와(과) 일치하는 브랜드가 GenRank.com ${language === 'en' ? '영어' : '한국어'} 색인에 없습니다.`);
    return { language, q, entities };
  });
}

// sitemap용: 정상으로 열린 주소를 기록한다.
export function rememberPath(p) {
  return kvAdd('paths', p).catch(() => {});
}
