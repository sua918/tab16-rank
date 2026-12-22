// 탭 16픽셀 순위표 서버. 외부 의존성 없이 Node 내장 http만 사용한다.
// 로컬: node server.mjs / Vercel: api/index.mjs 가 requestListener를 그대로 쓴다.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { GenRankError, LANGUAGES, defaultLanguage, getBrand, getCategory, getTab, isMockUpstream, rememberPath, searchBrands } from './lib/genrank.mjs';
import { kvMembers } from './lib/kv.mjs';
import { movement } from './lib/analysis.mjs';
import { renderBrand, renderCategory, renderHome, renderMessage, renderSearch, renderTab, shortWeek, tabTitle } from './lib/render.mjs';
import { renderOgPng } from './lib/og.mjs';
import { brandPath, categoryPath, ogPath, tabPath } from './lib/paths.mjs';

const TAB_JS = fileURLToPath(new URL('./public/tab.js', import.meta.url));
// 주소 조각: 글자·숫자·하이픈·밑줄·점·공백, 60자 이하. 점만으로 된 값은 받지 않는다.
const SEGMENT = /^(?!\.+$)[\p{L}\p{N}\-_. ]{1,60}$/u;

function send(res, status, body, type = 'text/html; charset=utf-8', extra = {}) {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...extra });
  res.end(body);
}

function decode(segment) {
  try {
    const value = decodeURIComponent(segment).trim();
    return SEGMENT.test(value) ? value : null;
  } catch {
    return null;
  }
}

// 첫 화면 아래와 sitemap의 기본 주소: 2026-12-22 실제 API(/categories/software-productivity-notes/rankings)로 확인한 브랜드 slug
const REAL_SAMPLES = ['/brand/에버노트/software-productivity-notes', '/brand/notebooklm-2/software-productivity-notes', '/brand/notion-2/software-productivity-notes', '/category/software-productivity-notes'];

function samples() {
  return process.env.DEMO_SAMPLE_PATHS ? process.env.DEMO_SAMPLE_PATHS.split(',').filter(Boolean) : REAL_SAMPLES;
}

function pollMs() {
  return Number(process.env.TAB_POLL_MS || 10 * 60 * 1000);
}

const STATUS = { config: 503, not_found: 404, empty: 404, rate: 429, upstream: 502, timeout: 504, shape: 502 };
const KIND = { not_found: 'empty', empty: 'empty', timeout: 'slow' };

// 공개 주소. PUBLIC_BASE_URL이 없으면 요청의 Host(프록시 헤더 포함)로 만든다.
function baseUrl(req) {
  if (process.env.PUBLIC_BASE_URL) return process.env.PUBLIC_BASE_URL.replace(/\/+$/, '');
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
  return `${proto}://${host}`;
}

function failPage(res, err, { title, heading, meta, retry }) {
  if (!(err instanceof GenRankError)) throw err;
  const kind = KIND[err.code] || 'error';
  const extra = err.code === 'rate' ? { 'retry-after': '60' } : {};
  return send(res, STATUS[err.code] || 502, renderMessage({ title, heading, message: err.message, meta, kind, retry: kind === 'empty' ? null : retry }), undefined, extra);
}

function inputError(res, message) {
  return send(res, 400, renderMessage({ title: '입력을 확인해 주세요', heading: '브랜드 이름을 확인해 주세요', message, kind: 'input' }));
}

function label(p) {
  const parts = p.split('/').filter(Boolean).map((s) => decodeURIComponent(s));
  if (parts[0] === 'category') return `${parts[1]} 상위 10`;
  return parts.slice(1).join(' · ');
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method Not Allowed', 'text/plain; charset=utf-8');
  const base = baseUrl(req);
  const lang = LANGUAGES[url.searchParams.get('lang')] ? url.searchParams.get('lang') : defaultLanguage();
  const mock = isMockUpstream();
  const path = url.pathname;
  let m;

  if (path === '/') {
    const footerLinks = samples().map((p) => ({ href: p, text: label(p) }));
    return send(res, 200, renderHome({ mock, footerLinks, meta: { url: `${base}/`, image: `${base}/og/home.png` } }));
  }
  if (path === '/static/tab.js') {
    return send(res, 200, await readFile(TAB_JS), 'text/javascript; charset=utf-8', { 'cache-control': 'public, max-age=300' });
  }
  if (path === '/robots.txt') {
    return send(res, 200, `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`, 'text/plain; charset=utf-8');
  }
  if (path === '/sitemap.xml') {
    const seen = await kvMembers('paths').catch(() => []);
    const all = [...new Set(['/', ...samples(), ...seen])].slice(0, 5000);
    const locs = all.map((p) => `<url><loc>${base}${encodeURI(decodeURI(p)).replace(/&/g, '&amp;')}</loc></url>`).join('\n');
    return send(res, 200, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${locs}\n</urlset>\n`, 'application/xml; charset=utf-8', { 'cache-control': 'public, max-age=3600' });
  }
  if (path === '/favicon.ico') return send(res, 204, '');

  // 첫 화면 브랜드 입력 → GenRank.com 검색 → 브랜드 주소
  if (path === '/find') {
    const q = (url.searchParams.get('q') || '').trim().replace(/\s+/g, ' ');
    if (q.length < 2 || q.length > 60) return inputError(res, '브랜드 이름은 2~60자로 입력합니다.');
    try {
      const { data, stale } = await searchBrands(q, lang);
      const exact = data.entities.filter((e) => e.exact);
      if (data.entities.length === 1 || exact.length === 1) return send(res, 302, '', 'text/plain; charset=utf-8', { location: brandPath((exact[0] || data.entities[0]).slug, lang) });
      return send(res, 200, renderSearch({ q, result: data, stale, mock, language: lang, meta: { url: `${base}/find?q=${encodeURIComponent(q)}`, image: `${base}/og/home.png` } }));
    } catch (err) {
      return failPage(res, err, { title: `‘${q}’ 찾기 실패`, heading: `‘${q}’에 맞는 브랜드를 찾지 못했습니다`, retry: `/find?q=${encodeURIComponent(q)}` });
    }
  }
  // M1 주소 호환: /go?brand=&category=
  if (path === '/go') {
    const brand = decode(encodeURIComponent(url.searchParams.get('brand') || ''));
    const category = decode(encodeURIComponent(url.searchParams.get('category') || ''));
    if (!brand || !category) return inputError(res, '브랜드와 카테고리는 글자·숫자·하이픈으로 60자 이하로 입력합니다.');
    return send(res, 302, '', 'text/plain; charset=utf-8', { location: tabPath(brand, category, lang) });
  }

  // 열어 둔 탭이 주기적으로 확인하는 주소. 저장된 응답을 쓰고, 새 측정 주가 completed일 때만 API를 다시 부른다.
  if ((m = path.match(/^\/tab\/([^/]+)\/([^/]+)\.json$/))) {
    const slug = decode(m[1]);
    const category = decode(m[2]);
    if (!slug || !category) return send(res, 400, '{"error":"bad path"}', 'application/json; charset=utf-8');
    try {
      const { data, stale } = await getTab(slug, category, lang);
      const mv = movement(data.rank, data.previousRank);
      return send(res, 200, JSON.stringify({ title: tabTitle(data), rank: data.rank, dir: mv.dir, week: data.week, stale: Boolean(stale), source: 'GenRank.com' }), 'application/json; charset=utf-8');
    } catch (err) {
      if (!(err instanceof GenRankError)) throw err;
      return send(res, STATUS[err.code] || 502, JSON.stringify({ error: err.message, code: err.code }), 'application/json; charset=utf-8');
    }
  }

  // og:image. 페이지와 같은 저장 응답을 쓰므로 페이지를 연 뒤에는 API를 다시 부르지 않는다.
  if (path.startsWith('/og/')) {
    let pic = {};
    try {
      if ((m = path.match(/^\/og\/brand\/([^/]+)\/([^/]+)\.png$/))) {
        const slug = decode(m[1]);
        const category = decode(m[2]);
        if (slug && category) {
          const { data } = await getTab(slug, category, lang);
          const mv = movement(data.rank, data.previousRank);
          pic = { rank: data.rank, dir: mv.dir, delta: mv.delta, week: shortWeek(data.week).replace(' 주', '') };
        }
      } else if ((m = path.match(/^\/og\/brand\/([^/]+)\.png$/))) {
        const slug = decode(m[1]);
        if (slug) {
          const { data } = await getBrand(slug, lang);
          const best = data.categories.find((c) => c.points.at(-1).week === data.week) || data.categories[0];
          const pts = best.points;
          const mv = movement(pts.at(-1).rank, pts.length > 1 ? pts.at(-2).rank : null);
          pic = { rank: pts.at(-1).rank, dir: mv.dir, delta: mv.delta, week: shortWeek(pts.at(-1).week).replace(' 주', '') };
        }
      } else if ((m = path.match(/^\/og\/category\/([^/]+)\.png$/))) {
        const category = decode(m[1]);
        if (category) pic = { week: shortWeek((await getCategory(category, lang)).data.week).replace(' 주', '') };
      }
    } catch (err) {
      if (!(err instanceof GenRankError)) throw err;
    }
    return send(res, 200, renderOgPng(pic), 'image/png', { 'cache-control': 'public, max-age=600' });
  }

  if ((m = path.match(/^\/brand\/([^/]+)\/([^/]+)\/?$/))) {
    const slug = decode(m[1]);
    const category = decode(m[2]);
    if (!slug || !category) return inputError(res, '주소는 /brand/브랜드/카테고리 형식이며, 각 항목은 글자·숫자·하이픈으로 60자 이하입니다.');
    const p = tabPath(slug, category, lang);
    const meta = { url: base + p, image: base + ogPath(p) };
    try {
      const { data, stale } = await getTab(slug, category, lang);
      await rememberPath(tabPath(data.slug, data.category));
      return send(res, 200, renderTab({ tab: data, stale, mock, meta, language: lang, pollMs: pollMs() }));
    } catch (err) {
      return failPage(res, err, { title: `순위를 불러오지 못했습니다 · ${slug}`, heading: `${slug} · ${category} 순위를 불러오지 못했습니다`, meta, retry: p });
    }
  }

  if ((m = path.match(/^\/brand\/([^/]+)\/?$/))) {
    const slug = decode(m[1]);
    if (!slug) return inputError(res, '주소는 /brand/브랜드 형식이며, 글자·숫자·하이픈으로 60자 이하입니다.');
    const p = brandPath(slug, lang);
    const meta = { url: base + p, image: base + ogPath(p) };
    try {
      const { data, stale } = await getBrand(slug, lang);
      await rememberPath(brandPath(data.entity.slug));
      return send(res, 200, renderBrand({ brand: data, stale, mock, meta, language: lang }));
    } catch (err) {
      return failPage(res, err, { title: `브랜드를 불러오지 못했습니다 · ${slug}`, heading: `${slug} 순위를 불러오지 못했습니다`, meta, retry: p });
    }
  }

  if ((m = path.match(/^\/category\/([^/]+)\/?$/))) {
    const category = decode(m[1]);
    if (!category) return inputError(res, '주소는 /category/카테고리 형식이며, 글자·숫자·하이픈으로 60자 이하입니다.');
    const p = categoryPath(category, lang);
    const meta = { url: base + p, image: base + ogPath(p) };
    try {
      const { data, stale } = await getCategory(category, lang);
      await rememberPath(categoryPath(category));
      return send(res, 200, renderCategory({ cat: data, stale, mock, meta, language: lang }));
    } catch (err) {
      return failPage(res, err, { title: `카테고리를 불러오지 못했습니다 · ${category}`, heading: `${category} 순위를 불러오지 못했습니다`, meta, retry: p });
    }
  }

  return send(res, 404, renderMessage({ title: '페이지를 찾을 수 없습니다', heading: '페이지를 찾을 수 없습니다', message: '주소는 /brand/브랜드, /brand/브랜드/카테고리, /category/카테고리 형식입니다.', kind: 'empty' }));
}

export function requestListener(req, res) {
  return handle(req, res).catch((err) => {
    // 내부 오류 메시지는 화면에 싣지 않는다.
    console.error('[tab16] 요청 처리 실패:', err?.message);
    if (!res.headersSent) send(res, 500, renderMessage({ title: '서버 오류', heading: '서버에서 오류가 발생했습니다', message: '잠시 후 다시 열어 주세요.' }));
    else res.end();
  });
}

export function createApp() {
  return http.createServer(requestListener);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 3016);
  createApp().listen(port, () => console.log(`[tab16] http://localhost:${port}`));
}
