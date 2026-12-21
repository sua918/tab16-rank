// SSR HTML 생성. 탭 제목과 본문은 서버에서 완성하고, 파비콘만 브라우저 캔버스(public/tab.js)로 그린다.

export function esc(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}

// 측정 주(일요일 시작, YYYY-MM-DD)를 탭 제목용으로 줄인다. 2026-12-20 → 12/20 주
export function shortWeek(week) {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(week || '');
  return m ? `${Number(m[1])}/${Number(m[2])} 주` : String(week);
}

// delta > 0 이면 순위 숫자가 줄어든 것(상승)이다.
export function describe(current, previous) {
  if (!previous) return { dir: 'none', delta: null, mark: '신규', sentence: 'GenRank.com이 지난 순위를 제공하지 않았습니다. 이번 측정 주에 새로 순위에 들었거나, 측정 방법이 바뀌어 지난주와 비교할 수 없는 경우입니다.' };
  const delta = previous.rank - current.rank;
  const from = `${previous.week} 주 ${previous.rank}위 → ${current.week} 주 ${current.rank}위`;
  if (delta > 0) return { dir: 'up', delta, mark: `▲${delta}`, sentence: `${from}, ${delta}계단 상승했습니다.` };
  if (delta < 0) return { dir: 'down', delta, mark: `▼${-delta}`, sentence: `${from}, ${-delta}계단 하락했습니다.` };
  return { dir: 'same', delta: 0, mark: '－', sentence: `${from}, 변동이 없습니다.` };
}

const CSS = `
:root{color-scheme:light dark;--bg:#f6f4ee;--fg:#1b1a17;--sub:#5f5b52;--line:#d9d4c7;--up:#d92d20;--down:#1d4ed8;--flat:#3f3f46}
@media(prefers-color-scheme:dark){:root{--bg:#161512;--fg:#f1eee6;--sub:#a8a294;--line:#3a372f;--up:#ff6b5e;--down:#7aa2ff;--flat:#b4b4bd}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 "Pretendard","Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif}
main{max-width:40rem;margin:0 auto;padding:2rem 1.25rem 3rem}
a{color:inherit}
.mock,.stale{border:1px solid var(--line);border-left:4px solid var(--flat);padding:.6rem .8rem;margin:0 0 1.5rem;font-size:.9rem}
.tabstrip{display:flex;align-items:center;gap:.6rem;border:1px solid var(--line);border-radius:.6rem .6rem 0 0;border-bottom:0;padding:.55rem .8rem;width:fit-content;max-width:100%;font-size:.85rem;background:color-mix(in srgb,var(--bg) 60%,var(--line))}
.tabstrip img{width:16px;height:16px;image-rendering:pixelated;flex:none}
.tabstrip span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.card{border:1px solid var(--line);padding:1.25rem;display:grid;grid-template-columns:auto 1fr;gap:1.25rem;align-items:center}
.card img.big{width:96px;height:96px;image-rendering:pixelated;border-radius:6px}
h1{font-size:1.1rem;margin:0 0 .25rem;font-weight:600}
.rank{font-size:3rem;line-height:1.1;font-weight:800;font-variant-numeric:tabular-nums;margin:0}
.rank small{font-size:1.1rem;font-weight:700;margin-left:.5rem}
.up{color:var(--up)}.down{color:var(--down)}.same,.none{color:var(--flat)}
dl{display:grid;grid-template-columns:auto 1fr;gap:.35rem 1rem;margin:1.5rem 0}
dt{color:var(--sub)}dd{margin:0}
.source{margin:1.5rem 0 0;font-weight:600}
.note{color:var(--sub);font-size:.85rem;margin:.5rem 0 0}
form{display:grid;gap:.75rem;margin:1.5rem 0}
form label{display:grid;gap:.25rem}
input,button{font:inherit;padding:.6rem .7rem;border:1px solid var(--line);background:transparent;color:inherit;border-radius:.3rem}
button{background:var(--fg);color:var(--bg);font-weight:600;cursor:pointer}
@media(max-width:26rem){.card{grid-template-columns:1fr}}
`;

// meta: { url, image } 절대 주소. 검색·공유용 canonical, og, twitter 태그를 만든다.
function layout({ title, description, body, tabData, meta = {} }) {
  const head = [
    meta.url && `<link rel="canonical" href="${esc(meta.url)}">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="탭 16픽셀 순위표">',
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(description)}">`,
    meta.url && `<meta property="og:url" content="${esc(meta.url)}">`,
    meta.image && `<meta property="og:image" content="${esc(meta.image)}">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">`,
    `<meta name="twitter:card" content="${meta.image ? 'summary_large_image' : 'summary'}">`,
  ].filter(Boolean).join('\n');
  const data = tabData ? `<script type="application/json" id="tab16-data">${JSON.stringify(tabData).replace(/</g, '\\u003c')}</script>\n<script src="/static/tab.js" defer></script>` : '';
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${head}
<style>${CSS}</style>
</head>
<body>
<main>
${body}
</main>
${data}
</body>
</html>`;
}

export function renderBrandPage({ brand, category, current, previous, stale, mock, meta }) {
  const d = describe(current, previous);
  const name = current.name || brand;
  const title = `${d.mark} · ${current.rank}위 · ${shortWeek(current.week)} · ${name}`;
  const body = `
${mock ? '<p class="mock">모의 데이터입니다. 이 화면의 순위는 GenRank.com 실제 측정값이 아니라 API 문서의 응답 형식에 맞춘 예시 응답(fixtures/mock)입니다.</p>' : ''}
${stale ? `<p class="stale">${esc(stale)} 마지막으로 저장한 응답(${esc(current.fetchedAt)})을 보여 드립니다.</p>` : ''}
${!stale && current.apiStaleAt ? `<p class="stale">GenRank 색인이 제때 응답하지 않아 ${esc(current.apiStaleAt)}에 계산된 응답입니다.</p>` : ''}
<div class="tabstrip" aria-hidden="true"><img id="tab16-small" alt="" width="16" height="16"><span>${esc(title)}</span></div>
<section class="card">
  <img class="big" id="tab16-big" alt="순위 ${current.rank}위 파비콘 확대" width="96" height="96">
  <div>
    <h1>${esc(name)} · ${esc(current.categoryName || category)}</h1>
    <p class="rank">${current.rank}위<small class="${d.dir}">${esc(d.mark)}</small></p>
  </div>
</section>
<p>${esc(d.sentence)}</p>
<dl>
  <dt>측정 주</dt><dd>${esc(current.week)} 주 (일요일 0시 KST 시작)</dd>
  ${previous ? `<dt>지난 측정 주</dt><dd>${esc(previous.week)} 주 · ${previous.rank}위</dd>` : ''}
  ${current.total != null ? `<dt>순위 범위</dt><dd>이 카테고리 ${current.total}개 브랜드 중</dd>` : ''}
  ${current.score != null ? `<dt>GenRank 점수</dt><dd>${esc(current.score)} (같은 카테고리·같은 주 안에서만 비교)</dd>` : ''}
  ${current.methodologyVersion ? `<dt>측정 방법 버전</dt><dd>${esc(current.methodologyVersion)}</dd>` : ''}
  <dt>원본</dt><dd><a href="${esc(current.pageUrl)}" rel="noopener">GenRank.com에서 ${esc(name)} 보기</a></dd>
</dl>
<p class="source">출처: GenRank.com</p>
<p class="note">이 순위는 GenRank.com이 측정한 AI 추천 순위이며, 품질 순위나 판매 순위가 아닙니다.</p>
<p class="note">이 탭을 고정(탭 우클릭 → 탭 고정)해 두면 파비콘 숫자와 색으로 순위와 오르내림을 볼 수 있습니다. 빨강은 상승, 파랑은 하락, 회색은 변동 없음 또는 신규입니다.</p>`;
  return layout({
    title,
    description: `${name} ${current.categoryName || category} AI 추천 순위 ${current.rank}위 (${current.week} 주). ${d.sentence} 출처: GenRank.com`,
    body,
    tabData: { rank: current.rank, dir: d.dir },
    meta,
  });
}

export function renderMessagePage({ title, heading, message, meta }) {
  return layout({
    title,
    description: message,
    meta,
    body: `<h1>${esc(heading)}</h1>\n<p>${esc(message)}</p>\n<p><a href="/">브랜드 주소 다시 입력하기</a></p>\n<p class="source">출처: GenRank.com</p>`,
  });
}

export function renderHome({ mock, samples, meta }) {
  const links = samples.length
    ? `<p>바로 열어 보기: ${samples.map((s) => `<a href="${esc(s)}">${esc(s)}</a>`).join(' · ')}</p>`
    : '';
  return layout({
    title: '탭 16픽셀 순위표',
    description: '브랜드 주소를 탭으로 고정해 두면 파비콘과 탭 제목만으로 이번 주 AI 추천 순위와 오르내림이 보입니다. 출처: GenRank.com',
    meta,
    body: `<h1>탭 16픽셀 순위표</h1>
<p>브랜드 주소를 탭으로 고정해 두면 파비콘과 탭 제목만으로 이번 주 AI 추천 순위와 오르내림이 보입니다.</p>
${mock ? '<p class="mock">모의 데이터로 실행 중입니다. 아래 순위는 GenRank 실제 측정값이 아닙니다.</p>' : ''}
<p class="note">주소 형식은 <code>/brand/브랜드/카테고리</code>입니다. 브랜드는 GenRank.com의 브랜드 slug(예: 에버노트, notion-2), 카테고리는 카테고리 key(예: software-productivity-notes)입니다. 영어 색인은 주소 끝에 <code>?lang=en</code>을 붙입니다.</p>
${links}
<form action="/go" method="get">
  <label>브랜드 <input name="brand" required maxlength="60" autocomplete="off"></label>
  <label>카테고리 <input name="category" required maxlength="60" autocomplete="off"></label>
  <button>이 브랜드 탭 열기</button>
</form>
<p class="source">출처: GenRank.com</p>`,
  });
}
