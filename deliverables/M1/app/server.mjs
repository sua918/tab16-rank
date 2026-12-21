// 탭 16픽셀 순위표 서버. 외부 의존성 없이 Node 내장 http만 사용한다.
// 로컬: node server.mjs / Vercel: api/index.mjs 가 requestListener를 그대로 쓴다.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { GenRankError, LANGUAGES, defaultLanguage, getRank, isMockUpstream } from './lib/genrank.mjs';
import { describe, renderBrandPage, renderHome, renderMessagePage, shortWeek } from './lib/render.mjs';
import { renderOgPng } from './lib/og.mjs';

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

// 첫 화면 기본 예시: 2026-12-22 실제 API(/categories/software-productivity-notes/rankings)로 확인한 브랜드 slug
const REAL_SAMPLES = ['/brand/에버노트/software-productivity-notes', '/brand/notebooklm-2/software-productivity-notes', '/brand/notion-2/software-productivity-notes'];

function samples() {
  return process.env.DEMO_SAMPLE_PATHS ? process.env.DEMO_SAMPLE_PATHS.split(',').filter(Boolean) : REAL_SAMPLES;
}

const STATUS = { config: 503, not_found: 404, rate: 429, upstream: 502, timeout: 504, shape: 502 };

// 공개 주소. PUBLIC_BASE_URL이 없으면 요청의 Host(프록시 헤더 포함)로 만든다.
function baseUrl(req) {
  if (process.env.PUBLIC_BASE_URL) return process.env.PUBLIC_BASE_URL.replace(/\/+$/, '');
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
  return `${proto}://${host}`;
}

function brandPath(brand, category, language) {
  const q = language !== defaultLanguage() ? `?lang=${language}` : '';
  return `/brand/${encodeURIComponent(brand)}/${encodeURIComponent(category)}${q}`;
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method Not Allowed', 'text/plain; charset=utf-8');
  const base = baseUrl(req);
  const lang = LANGUAGES[url.searchParams.get('lang')] ? url.searchParams.get('lang') : defaultLanguage();

  if (url.pathname === '/') {
    const first = samples()[0];
    const image = first ? `${base}/og${encodeURI(first)}.png` : `${base}/og/home.png`;
    return send(res, 200, renderHome({ mock: isMockUpstream(), samples: samples(), meta: { url: `${base}/`, image } }));
  }
  if (url.pathname === '/static/tab.js') {
    return send(res, 200, await readFile(TAB_JS), 'text/javascript; charset=utf-8', { 'cache-control': 'public, max-age=3600' });
  }
  if (url.pathname === '/robots.txt') {
    return send(res, 200, `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`, 'text/plain; charset=utf-8');
  }
  if (url.pathname === '/sitemap.xml') {
    const locs = ['/', ...samples()].map((p) => `<url><loc>${base}${encodeURI(p).replace(/&/g, '&amp;')}</loc></url>`).join('');
    return send(res, 200, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${locs}</urlset>\n`, 'application/xml; charset=utf-8');
  }
  if (url.pathname === '/favicon.ico') return send(res, 204, '');
  if (url.pathname === '/go') {
    const brand = decode(encodeURIComponent(url.searchParams.get('brand') || ''));
    const category = decode(encodeURIComponent(url.searchParams.get('category') || ''));
    if (!brand || !category) {
      return send(res, 400, renderMessagePage({ title: '주소를 확인해 주세요', heading: '브랜드와 카테고리를 확인해 주세요', message: '브랜드와 카테고리는 글자·숫자·하이픈으로 60자 이하로 입력합니다.' }));
    }
    return send(res, 302, '', 'text/plain; charset=utf-8', { location: brandPath(brand, category, lang) });
  }

  // og:image. 페이지와 같은 캐시를 쓰므로 페이지를 연 직후에는 API를 다시 부르지 않는다.
  const og = url.pathname.match(/^\/og\/brand\/([^/]+)\/([^/]+)\.png$/);
  if (og || url.pathname === '/og/home.png') {
    let pic = {};
    const brand = og && decode(og[1]);
    const category = og && decode(og[2]);
    if (brand && category) {
      try {
        const r = await getRank(brand, category, lang);
        const d = describe(r.current, r.previous);
        pic = { rank: r.current.rank, dir: d.dir, delta: d.delta, week: shortWeek(r.current.week).replace(' 주', '') };
      } catch (err) {
        if (!(err instanceof GenRankError)) throw err;
      }
    }
    return send(res, 200, renderOgPng(pic), 'image/png', { 'cache-control': 'public, max-age=600' });
  }

  const match = url.pathname.match(/^\/brand\/([^/]+)\/([^/]+)\/?$/);
  if (match) {
    const brand = decode(match[1]);
    const category = decode(match[2]);
    if (!brand || !category) {
      return send(res, 400, renderMessagePage({ title: '주소를 확인해 주세요', heading: '브랜드 주소 형식이 맞지 않습니다', message: '주소는 /brand/브랜드/카테고리 형식이며, 각 항목은 글자·숫자·하이픈으로 60자 이하입니다.' }));
    }
    const path = brandPath(brand, category, lang);
    const meta = { url: base + path, image: `${base}/og${path.replace(/(\?|$)/, '.png$1')}` };
    try {
      const result = await getRank(brand, category, lang);
      return send(res, 200, renderBrandPage({ brand, category, ...result, mock: isMockUpstream(), meta }));
    } catch (err) {
      if (!(err instanceof GenRankError)) throw err;
      return send(res, STATUS[err.code] || 502, renderMessagePage({ title: `순위를 불러오지 못했습니다 · ${brand}`, heading: `${brand} · ${category} 순위를 불러오지 못했습니다`, message: err.message, meta }));
    }
  }

  return send(res, 404, renderMessagePage({ title: '페이지를 찾을 수 없습니다', heading: '페이지를 찾을 수 없습니다', message: '주소는 /brand/브랜드/카테고리 형식입니다.' }));
}

export function requestListener(req, res) {
  return handle(req, res).catch((err) => {
    // 내부 오류 메시지는 화면에 싣지 않는다.
    console.error('[tab16] 요청 처리 실패:', err?.message);
    if (!res.headersSent) send(res, 500, renderMessagePage({ title: '서버 오류', heading: '서버에서 오류가 발생했습니다', message: '잠시 후 다시 열어 주세요.' }));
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
