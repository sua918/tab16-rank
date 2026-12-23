// 스토리보드(편집 결정 목록). 녹화 타임라인의 표시(mark) 시각과 요소 위치로 샷·카메라·자막·효과를 정한다.
// 실제 데이터로 다시 녹화해도 표시 이름이 같으면 그대로 맞춰진다. 사람이 읽는 표는 storyboard.md.
//
// 시각: 샷의 from/to·키·자막은 그 세션의 스크립트 시각(초, 동기화 표시 = 0). 장면(scene) 샷은 샷 안 시각.
// ctx: { m(sess, id), title(sess, id), data(sess, id), click(sess, i), rect(sess, id, nearT), fav(sess, t), cfg, story }

// 탭 제목 "▲2 · 7위 · 12/20 주 · 브랜드"를 읽어 자막 문구를 만든다.
export function explainTitle(title) {
  const m = /^([▲▼－-])\s*(\d*)\s*·\s*(\d+)위\s*·\s*([\d/]+)\s*주/.exec(title || '');
  if (!m) return null;
  const [, arrow, n, rank, week] = m;
  if (arrow === '▲') return `{up:▲${n}} · ${rank}위 · ${week} 주 → 지난주보다 [${n}계단 올라 ${rank}위]`;
  if (arrow === '▼') return `{down:▼${n}} · ${rank}위 · ${week} 주 → 지난주보다 [${n}계단 내려가 ${rank}위]`;
  return `{same:－} · ${rank}위 · ${week} 주 → 지난주와 같은 [${rank}위]`;
}

export function storyboard(ctx) {
  const { m, rect, fav, click, story } = ctx;
  const M = (id, d = 0) => m('main', id) + d;
  const R = (id, d = 0) => m('refresh', id) + d;
  const union = (...rs) => {
    rs = rs.filter(Boolean);
    const x0 = Math.min(...rs.map((r) => r.x)), y0 = Math.min(...rs.map((r) => r.y));
    const x1 = Math.max(...rs.map((r) => r.x + r.w)), y1 = Math.max(...rs.map((r) => r.y + r.h));
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };
  // 탭 줄 영역(캔버스 좌표): 파비콘들 + 오른쪽 제목 폭 extra, 주소창까지 포함
  const tabsRect = (favs, extra = 0, withUrl = true) => {
    const x0 = Math.min(...favs.map((f) => f.x0)) - 46, x1 = Math.max(...favs.map((f) => f.x1)) + extra + 30;
    return { x: x0, y: ctx.win.y + 4, w: x1 - x0, h: withUrl ? 166 : 84 };
  };
  const favRect = (f, pad = 0) => ({ x: f.x0 - pad, y: f.y0 - pad, w: f.x1 - f.x0 + pad * 2, h: f.y1 - f.y0 + pad * 2 });

  // ── 샷 1: 첫 장면(훅). 고정 탭 3개 옆의 탭이 카테고리 화면에서 브랜드 순위 탭으로 바뀌는 순간
  const hookFavs = fav('main', M('hook-ready', 0.6));
  const hookTab = hookFavs[hookFavs.length - 1];
  const hook = {
    id: 'hook',
    session: 'main',
    from: M('hook-open', -0.5),
    to: M('hook-ready', 2.75),
    keys: [
      { t: M('hook-open', -0.5), rect: tabsRect(hookFavs, 470), dur: 0, maxZoom: 2.9 },
      { t: M('hook-ready', 1.55), rect: 'wide', dur: 1.0 },
    ],
    effects: [
      { type: 'ring', t0: M('hook-ready', 0.12), t1: M('hook-ready', 1.5), rect: union(favRect(hookTab), { x: hookTab.x1 + 8, y: hookTab.y0, w: 430, h: hookTab.y1 - hookTab.y0 }), pad: 9 },
      { type: 'arrow', t0: M('hook-ready', 0.2), t1: M('hook-ready', 1.5), tip: { x: hookTab.cx + 6, y: hookTab.y1 + 14 }, dir: -Math.PI / 2 - 0.5 },
    ],
    sfx: [{ t: M('hook-ready', 0.05), type: 'tick' }],
    captions: [{ t0: M('hook-open', -0.4), t1: M('hook-ready', 2.5), kind: 'caption', text: '이 16픽셀이 [이번 주 AI 추천 순위]입니다' }],
  };

  // ── 샷 2: 실제 사용 한 테이크(첫 화면 → 브랜드 → 카테고리 탭 → 읽기 → 고정 → 근거 → 옆 브랜드 → 고정 3개)
  const tabReadyFavs = fav('main', M('tab-ready', 0.6));
  const myTab = tabReadyFavs[0];
  const pin1Favs = fav('main', M('pin1', -0.05));
  const nbFavs = fav('main', M('neighbors-ready', 0.4));
  const pin2Favs = fav('main', M('pin2', -0.05));
  const pin3Favs = fav('main', M('pin3', -0.05));
  const threeFavs = fav('main', M('three-pinned', 0.5));
  const c0 = click('main', 0), cCat = click('main', 2), cN0 = click('main', 3);
  const linkRect = rect('main', 'brand-row', M('brand'));
  const title = ctx.title('main', 'tab-ready');
  // 근거 행의 추월 표시(추월함·추월당함)는 주마다 0~여러 개. 있는 것만 강조하고 자막도 종류에 맞춘다.
  const tagRects = [];
  for (let i = 0; i < 4; i++) {
    try {
      tagRects.push(rect('main', `tag-${i}`, M('ladder')));
    } catch {
      break;
    }
  }
  const tagTexts = ctx.data?.('main', 'tags')?.texts || tagRects.map(() => '추월함');
  const won = tagTexts.some((t) => t === '추월함'), lost = tagTexts.some((t) => t === '추월당함');
  const tagCaption = won && lost ? '[추월함]·[추월당함] = 지난주와 위아래가 바뀐 브랜드'
    : won ? '[추월함] = 지난주엔 위, 이번 주엔 아래인 브랜드'
    : lost ? '[추월당함] = 지난주엔 아래, 이번 주엔 위인 브랜드'
    : '바로 위·아래 브랜드와 [지수 차이]까지';
  // 커서는 파비콘 바로 오른쪽(고정 뒤 탭이 줄어도 그 탭 위에 남는 자리)으로 간다.
  const pins = [
    { t: M('pin1'), done: M('pin1-done'), target: { x: pin1Favs[0].x1 + 14, y: pin1Favs[0].cy + 4 } },
    { t: M('pin2'), done: M('pin2', 0.3), target: { x: pin2Favs[1].x1 + 14, y: pin2Favs[1].cy + 4 } },
    { t: M('pin3'), done: M('pin3', 0.3), target: { x: pin3Favs[2].x1 + 14, y: pin3Favs[2].cy + 4 } },
  ];
  const use = {
    id: 'use',
    session: 'main',
    from: M('home', -0.1),
    to: M('three-pinned', 2.6),
    xf: 0.45,
    keys: [
      { t: M('home', -0.1), rect: 'wide', dur: 0 },
      { t: c0.t - 0.9, rect: union(rect('main', 'home-title'), rect('main', 'home-input')), dur: 0.9, maxZoom: 1.9 },
      { t: M('brand', 0.05), rect: union(rect('main', 'brand-list', M('brand')), rect('main', 'home-input')), dur: 0.7, maxZoom: 1.7 },
      { t: cCat.t - 0.75, rect: union(tabsRect([{ x0: ctx.win.x + 96, x1: ctx.win.x + 128 }], 420), linkRect), dur: 0.6, maxZoom: 1.6 },
      { t: M('tab-ready', 0.3), rect: tabsRect([myTab], 430), dur: 0.6, maxZoom: 2.9 },
      { t: M('tab-ready', 2.7), rect: { x: myTab.x0 - 30, y: myTab.y0 - 26, w: 470, h: myTab.y1 - myTab.y0 + 52 }, dur: 0.7, maxZoom: 3.3 },
      { t: M('tab-ready', 5.7), rect: union(tabsRect([myTab], 430), rect('main', 'hero', M('tab-ready'))), dur: 0.8, maxZoom: 2.2 },
      { t: M('pin1-done', 1.2), rect: union(tabsRect(pin1Favs, 60), rect('main', 'hero', M('tab-ready'))), dur: 0.7, maxZoom: 2.2 },
      { t: M('lede', -1.6), rect: union(rect('main', 'lede', M('lede')), rect('main', 'cite1', M('lede'))), dur: 0.9, maxZoom: 1.7 },
      { t: M('ladder', -0.9), rect: rect('main', 'ladder', M('ladder')), dur: 0.8, maxZoom: 1.6 },
      { t: M('ladder', 0.9), rect: union(rect('main', 'ladder-me', M('ladder')), ...tagRects), dur: 0.6, maxZoom: 2.1 },
      { t: M('ladder', 3.2), rect: rect('main', 'cite2', M('ladder')), dur: 0.6, maxZoom: 2.0, anchor: 'low' },
      { t: M('act', -0.9), rect: rect('main', 'act', M('act')), dur: 0.8, maxZoom: 1.7 },
      { t: cN0.t - 0.8, rect: union(tabsRect([{ x0: ctx.win.x + 96, x1: ctx.win.x + 128 }], 900), rect('main', 'act', M('act'))), dur: 0.6, maxZoom: 1.5 },
      { t: M('neighbors-ready', 0.15), rect: tabsRect(nbFavs, 250), dur: 0.6, maxZoom: 2.6 },
      { t: M('three-pinned', 0.25), rect: tabsRect(threeFavs, 40), dur: 0.6, maxZoom: 3.0 },
    ],
    pins,
    effects: [
      { type: 'ring', t0: M('tab-ready', 0.75), t1: M('tab-ready', 2.6), rect: union(favRect(myTab), { x: myTab.x1 + 8, y: myTab.y0, w: 420, h: myTab.y1 - myTab.y0 }), pad: 9 },
      { type: 'arrow', t0: M('tab-ready', 0.8), t1: M('tab-ready', 2.6), tip: { x: myTab.cx + 6, y: myTab.y1 + 14 }, dir: -Math.PI / 2 - 0.5 },
      ...tagRects.map((r, i) => ({ type: 'ring', t0: M('ladder', 1.35 + i * 0.15), t1: M('ladder', 3.0), rect: r, pad: 7 })),
      { type: 'ring', t0: M('three-pinned', 0.7), t1: M('three-pinned', 2.4), rect: union(...threeFavs.slice(0, 3).map((f) => favRect(f))), pad: 12 },
    ],
    sfx: [{ t: M('tab-ready', 0.0), type: 'tick' }],
    captions: [
      { t0: M('home', 0.15), t1: c0.t + 0.6, kind: 'caption', text: story.persona },
      { t0: c0.t + 0.7, t1: M('brand', 2.3), kind: 'caption', text: 'GenRank.com은 AI 서비스 6곳에 매주 같은 질문을 하고\n답에 나온 브랜드를 세어 [AI 추천 순위]를 냅니다' },
      { t0: M('brand', 2.4), t1: M('tab-ready', -0.05), kind: 'caption', text: '브랜드를 찾아 카테고리를 고르면' },
      { t0: M('brand', 0.35), t1: cCat.t - 0.3, kind: 'api', title: 'GenRank.com API', sub: '서버가 이번 주·지난주 AI 추천 순위를 받아 옵니다', lines: [['GET /entities/{slug}/history', '주별 이력'], ['GET /categories/{key}/rankings', '카테고리별']] },
      { t0: M('tab-ready', 0.3), t1: M('tab-ready', 2.6), kind: 'caption', text: '탭이 [그 카테고리의 순위표]가 됩니다' },
      { t0: M('tab-ready', 2.7), t1: M('tab-ready', 5.6), kind: 'caption', text: explainTitle(title) || title },
      { t0: M('tab-ready', 5.7), t1: M('pin1', -0.1), kind: 'caption', text: '파비콘 숫자는 [이번 주 AI 추천 순위], 색은 지난주 대비' },
      { t0: M('tab-ready', 5.8), t1: M('pin1', -0.1), kind: 'legend', title: '파비콘 색', rank: Number(/(\d+)위/.exec(title || '')?.[1]) || 7, rows: [['up', '올라감'], ['down', '내려감'], ['same', '그대로']] },
      { t0: M('pin1', -0.05), t1: M('pin1-done', 2.3), kind: 'caption', text: '탭 이름 오른쪽 클릭 → [탭 고정]\n숫자만 남아 계속 보입니다' },
      { t0: M('home', 0.15), t1: M('lede', -1.8), kind: 'chapter', n: '1', text: '탭 만들기' },
      { t0: M('lede', -1.6), t1: M('act', -1.0), kind: 'chapter', n: '2', text: '변동 근거' },
      { t0: M('lede', -1.2), t1: M('ladder', -0.6), kind: 'caption', text: '왜 올랐는지는 본문에\n[누구를 추월했는지], 바로 위·아래와 지수 차이까지' },
      { t0: M('ladder', 0.5), t1: M('ladder', 3.2), kind: 'caption', text: tagCaption },
      { t0: M('ladder', 3.3), t1: M('act', -0.5), kind: 'caption', text: '모든 숫자에 측정 주와 [출처: GenRank.com]' },
      { t0: M('act', -0.9), t1: M('three-pinned', 2.6), kind: 'chapter', n: '3', text: '옆 브랜드' },
      { t0: M('act', 0.0), t1: M('neighbors-ready', 0.1), kind: 'caption', text: '바로 위·아래 브랜드도 탭으로 열고' },
      { t0: M('neighbors-ready', 0.2), t1: M('three-pinned', 0.1), kind: 'caption', text: '똑같이 고정하면' },
      { t0: M('three-pinned', 0.2), t1: M('three-pinned', 2.5), kind: 'caption', text: '탭 줄에서 [셋의 AI 추천 순위]를 한눈에' },
    ],
  };

  // ── 샷 3: 새 측정 주 자동 갱신(모의 데이터 재현)
  const rPre = fav('refresh', R('pre', 0.2));
  const rPost = fav('refresh', R('fresh-shown', 0.5));
  const changed = ['changed:' + ctx.cfg.refresh.above, 'changed:' + ctx.cfg.refresh.brand, 'changed:' + ctx.cfg.refresh.below].map((id) => R(id));
  const refresh = {
    id: 'refresh',
    session: 'refresh',
    from: R('pre', -1.1),
    to: R('end', -0.15),
    xf: 0.45,
    keys: [
      { t: R('pre', -1.1), rect: tabsRect(rPre, 60), dur: 0, maxZoom: 3.0 },
      { t: R('fresh-shown', 0.9), rect: union(tabsRect(rPost, 40, false), rect('refresh', 'fresh', R('fresh-shown'))), dur: 0.9, maxZoom: 2.0 },
      { t: R('fresh-shown', 3.2), rect: union(rect('refresh', 'fresh', R('fresh-shown')), rect('refresh', 'hero', R('fresh-shown'))), dur: 1.2, maxZoom: 1.9 },
    ],
    effects: rPost.slice(0, 3).map((f, i) => ({ type: 'ring', t0: changed[i] + 0.05, t1: R('fresh-shown', 0.85), rect: favRect(f), pad: 8 })),
    sfx: changed.map((t) => ({ t, type: 'tick', gain: 0.8 })),
    captions: [
      { t0: R('pre', -1.0), t1: R('end', -0.2), kind: 'chapter', n: '4', text: '자동 갱신' },
      { t0: R('pre', -1.0), t1: R('end', -0.2), kind: 'label', pos: 'under', text: '모의 데이터로 재현한 장면(로컬 실행)' },
      { t0: R('pre', -0.8), t1: changed[0] - 0.05, kind: 'caption', text: '다음 주 월요일, 아무것도 누르지 않았는데' },
      { t0: changed[0], t1: R('fresh-shown', 2.6), kind: 'caption', text: '새 측정 주가 나오면 [탭이 스스로] 바뀝니다' },
      { t0: R('fresh-shown', 2.7), t1: R('end', -0.2), kind: 'caption', text: '서버가 GenRank.com API {mono:/runs}로 새 측정 주를 확인\n실제로는 확정 후 최대 약 25분 안에 바뀝니다' },
    ],
  };

  // ── 장면 4: 휴대폰과 링크 공유
  const mobile = {
    id: 'mobile',
    scene: 'mobile',
    dur: 7.2,
    xf: 0.45,
    captions: [
      { t0: 0.3, t1: 6.9, kind: 'chapter', n: '5', text: '휴대폰·공유' },
      { t0: 0.4, t1: 3.2, kind: 'caption', text: '휴대폰에서도 같은 순위표' },
      { t0: 3.3, t1: 6.9, kind: 'caption', text: '브랜드·카테고리마다 주소가 있어\n링크를 보내면 [미리보기 이미지]까지' },
    ],
  };

  // ── 장면 5: 엔딩 카드
  const end = { id: 'end', scene: 'end', dur: 6.0, xf: 0.5, captions: [] };

  return [hook, use, refresh, mobile, end];
}
