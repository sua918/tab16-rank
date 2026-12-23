// SSR HTML 생성. 탭 제목·본문·순위 근거는 서버에서 완성하고, 파비콘과 탭 자동 갱신만 브라우저(public/tab.js)가 한다.
import { analyze, fmt, movement, summaryLines } from './analysis.mjs';
import { brandPath, categoryPath, tabJsonPath, tabPath } from './paths.mjs';
import { detailUrl } from './genrank.mjs';

export function esc(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}

// 측정 주(일요일 시작, YYYY-MM-DD)를 탭 제목용으로 줄인다. 2026-12-20 → 12/20 주
export function shortWeek(week) {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(week || '');
  return m ? `${Number(m[1])}/${Number(m[2])} 주` : String(week);
}

export function tabTitle(tab) {
  return `${movement(tab.rank, tab.previousRank).mark} · ${tab.rank}위 · ${shortWeek(tab.week)} · ${tab.name}`;
}

const CSS = `
:root{color-scheme:light;--paper:#f3f0e8;--ink:#1c1b18;--sub:#67635a;--rule:#d6d0c2;--tab:#fbfaf6;--up:#c8371d;--down:#2347b5;--flat:#4a4a50;--mono:ui-monospace,"Cascadia Mono",Consolas,"D2Coding",monospace}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.62 "Pretendard","Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif;word-break:keep-all;overflow-wrap:anywhere}
a{color:inherit;text-underline-offset:.18em}
.strip{display:flex;align-items:flex-end;gap:2px;padding:.9rem 1rem 0;border-bottom:1px solid var(--rule);overflow:hidden}
.strip .t{display:flex;align-items:center;gap:.5rem;min-width:0;max-width:22rem;padding:.42rem .8rem .5rem;font-size:.82rem;border:1px solid var(--rule);border-bottom:0;border-radius:.55rem .55rem 0 0;background:var(--tab);margin-bottom:-1px}
.strip .t.ghost{max-width:7rem;background:transparent;color:var(--sub)}
.strip .t img,.strip .t i{width:16px;height:16px;flex:none;image-rendering:pixelated;display:block}
.strip .t i{background:var(--rule);border-radius:2px}
.strip .t span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
main{max-width:38rem;margin:0 auto;padding:1.6rem 1.15rem 3rem;background:var(--tab);min-height:60vh;border-left:1px solid var(--rule);border-right:1px solid var(--rule)}
h1{font-size:1.05rem;font-weight:600;margin:0}
h2{font-size:.78rem;font-weight:700;letter-spacing:.08em;color:var(--sub);margin:2.2rem 0 .6rem;text-transform:uppercase}
.wk{font-variant-numeric:tabular-nums;font-size:.8rem;letter-spacing:.01em}
.mono{font-family:var(--mono);font-size:.8rem}
.hero{display:grid;grid-template-columns:96px 1fr;gap:1.1rem;align-items:center;margin:.4rem 0 1.2rem}
.hero img{width:96px;height:96px;image-rendering:pixelated;display:block;background:var(--rule)}
.rank{font:800 3.2rem/1 var(--mono);letter-spacing:-.04em;margin:.2rem 0 0;font-variant-numeric:tabular-nums}
.rank small{font:700 1.05rem/1 var(--mono);margin-left:.6rem;letter-spacing:0;vertical-align:.9rem}
.cat{color:var(--sub);margin:.15rem 0 0;font-size:.92rem}
.up{color:var(--up)}.down{color:var(--down)}.same,.none{color:var(--flat)}
.lede{font-size:1.06rem;margin:0}
.lede p{margin:0 0 .45rem}
.cite{margin:.55rem 0 0;font-size:.78rem;color:var(--sub)}
.cite a{color:var(--ink)}
.ladder{list-style:none;margin:0;padding:0;border-top:1px solid var(--ink)}
.ladder li{display:grid;grid-template-columns:2.6rem 1fr auto;gap:.6rem;align-items:baseline;padding:.5rem 0;border-bottom:1px solid var(--rule)}
.ladder li.me{background:var(--ink);color:var(--tab);padding-left:.5rem;padding-right:.5rem;font-weight:700}
.ladder li.me .was,.ladder li.me a.g,.ladder li.me .gap{color:#cfc9bb}.ladder li.me .up{color:#ff8a73}.ladder li.me .down{color:#9db4ff}
.ladder .n{font:700 1rem var(--mono);text-align:right}
.ladder .was{font-variant-numeric:tabular-nums;font-size:.75rem;color:var(--sub);white-space:nowrap}
.ladder .tag{font-size:.72rem;font-weight:700;border:1px solid currentColor;padding:0 .3rem;margin-left:.35rem;border-radius:2px;white-space:nowrap}
.ladder .gap{display:block;grid-column:2/4;font-size:.75rem;color:var(--sub);font-weight:400}
.ladder a.g{font-size:.75rem;color:var(--sub)}
.weeks{display:flex;gap:0;list-style:none;margin:0;padding:0;overflow-x:auto;border-top:1px solid var(--ink)}
.weeks li{flex:1 0 3.4rem;text-align:center;padding:.4rem 0;border-right:1px solid var(--rule)}
.weeks li:last-child{border-right:0;font-weight:800}
.weeks b{display:block;font:700 1.05rem var(--mono)}
.act{border:1px solid var(--ink);padding:1rem;margin-top:2.2rem}
.act h2{margin-top:0}
.act p{margin:.4rem 0 0;font-size:.9rem}
button,.btn{font:inherit;font-weight:700;padding:.7rem 1rem;border:1px solid var(--ink);background:var(--ink);color:var(--tab);border-radius:0;cursor:pointer;text-decoration:none;display:inline-block}
.pair{display:flex;flex-wrap:wrap;gap:.4rem 1rem;margin:.6rem 0 0;font-size:.9rem}
dl{display:grid;grid-template-columns:auto 1fr;gap:.25rem 1rem;margin:0;font-size:.9rem}
dt{color:var(--sub)}dd{margin:0}
.list{list-style:none;margin:0;padding:0;border-top:1px solid var(--ink)}
.list li{padding:.6rem 0;border-bottom:1px solid var(--rule)}
.list .row{display:flex;justify-content:space-between;gap:.8rem;align-items:baseline}
.list .row b{font-family:var(--mono)}
.list .sub{font-size:.8rem;color:var(--sub)}
.note{border:1px dashed var(--sub);padding:.55rem .75rem;margin:0 0 1.2rem;font-size:.86rem}
.note b{font-weight:700;margin-right:.3rem}
.fresh{position:sticky;top:0;z-index:2;background:var(--ink);color:var(--tab);padding:.5rem .75rem;margin:0 0 1rem;font-size:.86rem}
form.find{display:flex;gap:0;margin:1.4rem 0 .4rem}
form.find input{flex:1;min-width:0;font:inherit;font-size:1.1rem;padding:.75rem .8rem;border:1px solid var(--ink);border-right:0;background:#fff;color:var(--ink);border-radius:0}
form.find button{flex:none}
.home h1{font-weight:800;font-size:1.75rem;line-height:1.25;letter-spacing:-.02em;margin:.6rem 0 .5rem}
.home .one{font-size:1.08rem;margin:0}
footer{max-width:38rem;margin:0 auto;padding:1rem 1.15rem 2.5rem;font-size:.78rem;color:var(--sub)}
footer .src{color:var(--ink);font-weight:700;font-size:.9rem;margin:0 0 .3rem}
footer p{margin:.2rem 0}
footer nav{margin-top:.8rem;display:flex;flex-wrap:wrap;gap:.2rem .9rem}
@media(max-width:30rem){.strip .t.ghost{display:none}.rank{font-size:2.7rem}.hero{grid-template-columns:72px 1fr;gap:.9rem}.hero img{width:72px;height:72px}main{border:0}}
`;

// 모든 데이터 옆에 붙이는 표기: 측정 주, GenRank.com 원본 링크, 출처
function cite(week, url, label = 'GenRank.com 원본') {
  return `<p class="cite">${week ? `<span class="wk">측정 주 ${esc(week)}</span> · ` : ''}<a href="${esc(url)}" rel="noopener">${esc(label)}</a> · 출처: GenRank.com</p>`;
}

function notices({ mock, stale, fetchedAt, apiStaleAt }) {
  return [
    mock && '<p class="note"><b>모의 데이터</b>이 화면의 순위는 GenRank.com 실제 측정값이 아니라 API 문서의 응답 형식에 맞춘 가상의 예시 응답입니다.</p>',
    stale && `<p class="note"><b>저장된 응답</b>${esc(stale)} ${fetchedAt ? `${esc(fetchedAt.slice(0, 16).replace('T', ' '))}(UTC)에 저장한 ` : '저장한 '}응답을 보여 드립니다.</p>`,
    !stale && apiStaleAt && `<p class="note"><b>지연된 응답</b>GenRank 색인이 제때 응답하지 않아 ${esc(apiStaleAt)}에 계산된 응답입니다.</p>`,
  ].filter(Boolean).join('\n');
}

// meta: { url, image } 절대 주소. 검색·공유용 canonical, og, twitter 태그를 만든다.
function layout({ title, description, body, tabData, meta = {}, strip = title, footerLinks = [] }) {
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
  const data = tabData ? `<script type="application/json" id="tab16-data">${JSON.stringify(tabData).replace(/</g, '\\u003c')}</script>\n` : '';
  const nav = footerLinks.length ? `<nav aria-label="열어 볼 수 있는 탭">${footerLinks.map((l) => `<a href="${esc(l.href)}">${esc(l.text)}</a>`).join('')}</nav>` : '';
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
<div class="strip" aria-hidden="true"><div class="t"><img id="tab16-small" alt="" width="16" height="16" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="><span id="tab16-strip">${esc(strip)}</span></div><div class="t ghost"><i></i><span>메일</span></div><div class="t ghost"><i></i><span>캘린더</span></div></div>
<main>
${body}
</main>
<footer>
<p class="src">출처: GenRank.com</p>
<p>GenRank.com이 AI 서비스에 매주 같은 질문을 하고 답변에 나온 브랜드를 세어 낸 AI 추천 순위입니다. 품질 순위나 판매 순위가 아닙니다. 이 서비스에는 협찬·광고가 없습니다.</p>
${nav}
</footer>
${data}<script src="/static/tab.js" defer></script>
</body>
</html>`;
}

export function renderHome({ mock, meta, footerLinks }) {
  return layout({
    title: '탭 16픽셀 순위표 · 파비콘으로 보는 이번 주 AI 추천 순위',
    description: '브랜드 이름을 넣고 열린 탭을 고정해 두면, 파비콘 숫자와 탭 제목이 매주 GenRank.com AI 추천 순위와 오르내림으로 바뀝니다. 출처: GenRank.com',
    strip: '탭 16픽셀 순위표',
    meta,
    footerLinks,
    body: `<div class="home">
${mock ? notices({ mock }) : ''}
<h1>탭 16픽셀 순위표</h1>
<p class="one">브랜드를 넣고 열린 탭을 고정하면, 파비콘과 탭 제목이 매주 그 브랜드의 AI 추천 순위로 바뀝니다.</p>
<form class="find" action="/find" method="get" data-busy="GenRank.com에서 찾는 중…">
  <input name="q" required minlength="2" maxlength="60" autocomplete="off" aria-label="브랜드 이름" enterkeyhint="search">
  <button>탭 만들기</button>
</form>
</div>`,
  });
}

export function renderSearch({ q, result, stale, mock, meta, language }) {
  const items = result.entities
    .map(
      (e) => `<li><div class="row"><a href="${esc(brandPath(e.slug, language))}"><b>${esc(e.name)}</b></a></div>
<p class="sub">${e.categories.length ? esc(e.categories.join(' · ')) : '카테고리 정보 없음'} · <a href="${esc(e.pageUrl)}" rel="noopener">GenRank.com 원본</a></p></li>`,
    )
    .join('\n');
  return layout({
    title: `‘${q}’ 브랜드 고르기 · 탭 16픽셀 순위표`,
    description: `GenRank.com 색인에서 ‘${q}’로 찾은 브랜드 ${result.entities.length}곳. 고르면 카테고리별 AI 추천 순위 탭을 엽니다. 출처: GenRank.com`,
    strip: `‘${q}’ 찾기`,
    meta,
    body: `${notices({ mock, stale, fetchedAt: result.fetchedAt })}
<h1>‘${esc(q)}’와(과) 맞는 브랜드</h1>
<p class="cat">탭으로 만들 브랜드를 고르세요.</p>
<h2>GenRank.com 검색 결과</h2>
<ul class="list">${items}</ul>
<p class="cite">GenRank.com <span class="mono">/entities/search</span> 결과 · 출처: GenRank.com</p>`,
  });
}

export function renderBrand({ brand, stale, mock, meta, language }) {
  const rows = brand.categories
    .map((c) => {
      const last = c.points.at(-1);
      const prev = c.points.at(-2);
      const current = last.week === brand.week;
      const mv = movement(last.rank, prev && prev.week < last.week ? prev.rank : null);
      return `<li><div class="row"><a href="${esc(tabPath(brand.entity.slug, c.key, language))}">${esc(c.name)}</a><b class="${current ? mv.dir : 'none'}">${last.rank}위 ${current ? esc(mv.mark) : ''}</b></div>
<p class="sub">${current ? '' : `이번 측정 주 순위 없음, 마지막 기록 `}${esc(last.week)} 주${last.total ? ` · ${last.total}개 중` : ''} · <a href="${esc(categoryPath(c.key, language))}">이 카테고리 상위 10</a></p></li>`;
    })
    .join('\n');
  return layout({
    title: `${brand.entity.name} AI 추천 순위 · 카테고리 ${brand.categories.length}곳 · ${shortWeek(brand.week)}`,
    description: `${brand.entity.name}이(가) GenRank.com AI 추천 순위에 오른 카테고리 ${brand.categories.length}곳과 ${brand.week} 주 순위. 카테고리를 고르면 순위가 탭 파비콘에 표시됩니다. 출처: GenRank.com`,
    strip: `${brand.entity.name} · 카테고리 고르기`,
    meta,
    body: `${notices({ mock, stale, fetchedAt: brand.fetchedAt, apiStaleAt: brand.apiStaleAt })}
<h1>${esc(brand.entity.name)}</h1>
<p class="cat">탭으로 고정할 카테고리를 고르세요. 순위가 높은 카테고리부터 보입니다.</p>
<h2>카테고리별 AI 추천 순위</h2>
<ul class="list">${rows}</ul>
${cite(brand.week, brand.pageUrl, `GenRank.com에서 ${brand.entity.name} 보기`)}`,
  });
}

function ladderRow(r, tab, a, language) {
  const isMe = r.slug === tab.slug;
  const mv = movement(r.rank, r.previousRank);
  let tag = '';
  if (a.passed.includes(r)) tag = '<span class="tag up">추월함</span>';
  if (a.passedBy.includes(r)) tag = '<span class="tag down">추월당함</span>';
  let gap = '';
  if (r === a.above && a.gapAbove != null) gap = `<span class="gap">↓ 지수 차이 ${fmt(a.gapAbove)}</span>`;
  if (r === a.below && a.gapBelow != null) gap = `<span class="gap">↑ 지수 차이 ${fmt(a.gapBelow)}</span>`;
  const was = r.previousRank == null ? '지난주 순위 없음' : `지난주 ${r.previousRank}위`;
  const name = isMe ? esc(r.name) : `<a href="${esc(tabPath(r.slug, tab.category, language))}">${esc(r.name)}</a>`;
  const g = `<a class="g" href="${esc(detailUrl(r.slug, language))}" rel="noopener">원본</a>`;
  return `<li class="${isMe ? 'me' : ''}"><span class="n">${r.rank}</span><span>${name}${tag}${gap}</span><span class="was"><span class="${mv.dir}">${esc(mv.mark)}</span> ${esc(was)} · ${g}</span></li>`;
}

export function renderTab({ tab, stale, mock, meta, language, pollMs }) {
  const a = analyze(tab);
  const title = tabTitle(tab);
  const lines = summaryLines(tab, a);
  // 근거로 보여 줄 행: 바로 위·아래와 추월·밀림 브랜드
  const shown = tab.rows.filter((r) => r.slug === tab.slug || r === a.above || r === a.below || a.passed.includes(r) || a.passedBy.includes(r));
  const neighbors = [a.above, a.below].filter(Boolean);
  const history = tab.history.slice(-8);
  const body = `<p class="fresh" id="tab16-fresh" hidden></p>
${notices({ mock, stale, fetchedAt: tab.fetchedAt, apiStaleAt: tab.apiStaleAt })}
<section class="hero">
  <img id="tab16-big" alt="파비콘 확대: ${tab.rank}위" width="96" height="96" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">
  <div>
    <h1>${esc(tab.name)}</h1>
    <p class="rank">${tab.rank}<span style="font-size:.45em">위</span><small class="${a.move.dir}">${esc(a.move.mark)}</small></p>
    <p class="cat"><a href="${esc(categoryPath(tab.category, language))}">${esc(tab.categoryName)}</a> AI 추천 순위${tab.total ? ` · ${tab.total}개 브랜드 중` : ''}</p>
  </div>
</section>
<div class="lede">${lines.map((l) => `<p>${esc(l)}</p>`).join('')}</div>
${cite(tab.week, tab.pageUrl, `GenRank.com에서 ${tab.name} 보기`)}

<h2>순위 변동 근거</h2>
<ol class="ladder">${shown.map((r) => ladderRow(r, tab, a, language)).join('\n')}</ol>
<p class="cite">${a.window ? `이번 주 ${a.window.from}~${a.window.to}위 안에서 비교 · ` : ''}지수는 GenRank.com 점수이며 같은 카테고리·같은 주 안에서만 비교합니다 · <span class="wk">측정 주 ${esc(tab.week)}</span>${tab.previousWeek ? `, 지난 측정 주 <span class="wk">${esc(tab.previousWeek)}</span>` : ''} · 출처: GenRank.com</p>

<section class="act">
<h2>옆 브랜드도 탭으로 고정</h2>
${
  neighbors.length
    ? `<a class="btn" href="${esc(tabPath(neighbors[0].slug, tab.category, language))}" target="_blank" rel="noopener" data-open-tabs="${esc(JSON.stringify(neighbors.map((r) => tabPath(r.slug, tab.category, language))))}" data-open-names="${esc(JSON.stringify(neighbors.map((r) => `${r.rank}위 ${r.name}`)))}">위·아래 브랜드 탭 ${neighbors.length}개 열기</a>
<p class="pair">${neighbors.map((r) => `<a href="${esc(tabPath(r.slug, tab.category, language))}" target="_blank" rel="noopener">${r.rank}위 ${esc(r.name)} 탭</a>`).join('')}</p>
<p>열린 탭 이름을 오른쪽 클릭하고 ‘탭 고정’을 누르면 파비콘만 남아 순위가 계속 보입니다.</p>
<p id="tab16-opened" role="status" hidden></p>`
    : '<p>이 카테고리에서 함께 볼 위·아래 브랜드가 없습니다.</p>'
}
</section>

${
  history.length > 1
    ? `<h2>최근 ${history.length}주 순위</h2>
<ol class="weeks">${history.map((p) => `<li><span class="wk">${esc(shortWeek(p.week).replace(' 주', ''))}</span><b>${p.rank}</b></li>`).join('')}</ol>
${cite(`${history[0].week} ~ ${history.at(-1).week}`, tab.pageUrl)}`
    : ''
}

<h2>측정 정보</h2>
<dl>
  <dt>측정 주</dt><dd>${esc(tab.week)} 주 (일요일 0시 KST 시작)</dd>
  ${tab.previousWeek ? `<dt>지난 측정 주</dt><dd>${esc(tab.previousWeek)} 주${tab.previousRank != null ? ` · ${tab.previousRank}위` : ''}</dd>` : ''}
  ${tab.score != null ? `<dt>지수</dt><dd>${esc(tab.score)} (GenRank.com 점수)</dd>` : ''}
  ${tab.methodologyVersion ? `<dt>측정 방법</dt><dd>버전 ${esc(tab.methodologyVersion)}</dd>` : ''}
  <dt>새 측정 확인</dt><dd>열어 둔 탭은 ${pollMs < 60000 ? `${Math.round(pollMs / 1000)}초` : `${Math.round(pollMs / 60000)}분`}마다 저장된 응답을 확인해, 새 측정 주가 나오면 파비콘과 제목을 스스로 바꿉니다.</dd>
</dl>
${cite(tab.week, tab.pageUrl)}`;
  return layout({
    title,
    strip: title,
    description: `${tab.name} ${tab.categoryName} AI 추천 순위 ${tab.rank}위(${tab.week} 주). ${lines.slice(1).join(' ')} 출처: GenRank.com`.slice(0, 300),
    body,
    tabData: { rank: tab.rank, dir: a.move.dir, week: tab.week, title, poll: tabJsonPath(tab.slug, tab.category, language), every: pollMs },
    meta,
  });
}

export function renderCategory({ cat, stale, mock, meta, language }) {
  const rows = cat.rows
    .map((r) => {
      const mv = movement(r.rank, r.previousRank);
      return `<li><div class="row"><a href="${esc(tabPath(r.slug, cat.category, language))}">${r.rank}. ${esc(r.name)}</a><b class="${mv.dir}">${esc(mv.mark)}</b></div>
<p class="sub">${r.previousRank == null ? '지난주 순위 없음' : `지난주 ${r.previousRank}위`} · <a href="${esc(r.pageUrl)}" rel="noopener">GenRank.com 원본</a></p></li>`;
    })
    .join('\n');
  return layout({
    title: `${cat.categoryName} AI 추천 순위 상위 ${cat.rows.length} · ${shortWeek(cat.week)}`,
    description: `GenRank.com ${cat.categoryName} 카테고리 ${cat.week} 주 AI 추천 순위 상위 ${cat.rows.length}곳. 브랜드를 고르면 순위가 탭 파비콘에 표시됩니다. 출처: GenRank.com`,
    strip: `${cat.categoryName} · 상위 ${cat.rows.length}`,
    meta,
    body: `${notices({ mock, stale, fetchedAt: cat.fetchedAt, apiStaleAt: cat.apiStaleAt })}
<h1>${esc(cat.categoryName)}</h1>
<p class="cat">이번 주 상위 ${cat.rows.length}곳${cat.total ? ` (전체 ${cat.total}곳)` : ''}. 브랜드를 누르면 그 브랜드의 탭이 열립니다.</p>
<h2>AI 추천 순위 상위 ${cat.rows.length}</h2>
<ul class="list">${rows}</ul>
<p class="cite"><span class="wk">측정 주 ${esc(cat.week)}</span> · 각 브랜드의 ‘GenRank.com 원본’ 링크 · 출처: GenRank.com</p>
<p class="cat">11위 아래 순위는 각 브랜드의 GenRank.com 원본 페이지에서 확인하세요.</p>`,
  });
}

// kind: 'empty' | 'slow' | 'error' | 'input'
export function renderMessage({ title, heading, message, meta, kind = 'error', retry }) {
  const label = { empty: '결과 없음', slow: '느린 응답', error: 'API 오류', input: '입력 확인' }[kind] || '안내';
  return layout({
    title,
    strip: title,
    description: message,
    meta,
    body: `<p class="note"><b>${esc(label)}</b>${esc(message)}</p>
<h1>${esc(heading)}</h1>
<p>${kind === 'empty' ? 'GenRank.com에 쓰인 다른 표기(영문명이나 한글명)로 다시 찾아보세요.' : kind === 'input' ? '브랜드 이름은 2~60자로 입력합니다.' : '저장된 응답이 아직 없어 이번에는 보여 드릴 순위가 없습니다.'}</p>
<p>${retry ? `<a class="btn" href="${esc(retry)}">다시 시도</a> ` : ''}<a href="/">다른 브랜드 찾기</a></p>`,
  });
}
