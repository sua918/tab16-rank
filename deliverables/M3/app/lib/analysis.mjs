// 탭 하나의 순위 변동 근거. 같은 카테고리·같은 측정 주의 rankings 행만으로 계산한다.
// 문서(Conventions): score는 한 카테고리·한 주 안에서만 비교한다. 그래서 지수 차이는 이번 주 값끼리만 빼고,
// 지난주와의 비교는 순위(previous_rank)로만 한다.

const round = (n) => Math.round(n * 100) / 100;

// delta > 0 이면 순위 숫자가 줄어든 것(상승)이다.
export function movement(rank, previousRank) {
  if (previousRank == null) return { dir: 'none', delta: null, mark: '신규' };
  const delta = previousRank - rank;
  if (delta > 0) return { dir: 'up', delta, mark: `▲${delta}` };
  if (delta < 0) return { dir: 'down', delta, mark: `▼${-delta}` };
  return { dir: 'same', delta: 0, mark: '－' };
}

export function analyze(tab) {
  const rows = tab.rows || [];
  const me = rows.find((r) => r.slug === tab.slug) || { rank: tab.rank, previousRank: tab.previousRank, score: tab.score };
  const above = rows.filter((r) => r.rank < me.rank).at(-1) || null;
  const below = rows.find((r) => r.rank > me.rank) || null;
  const gap = (a, b) => (a?.score != null && b?.score != null ? round(a.score - b.score) : null);

  // 지난주 나보다 위였는데 이번 주 아래: 추월. 지난주 나보다 아래(또는 신규)였는데 이번 주 위: 밀림.
  const known = me.previousRank != null;
  const passed = known ? rows.filter((r) => r.rank > me.rank && r.previousRank != null && r.previousRank < me.previousRank) : [];
  const passedBy = known ? rows.filter((r) => r.rank < me.rank && (r.previousRank == null || r.previousRank > me.previousRank)) : [];

  const gapAbove = gap(above, me);
  const gapBelow = gap(me, below);
  let closer = null;
  if (gapAbove != null && gapBelow != null && gapAbove !== gapBelow) closer = gapAbove < gapBelow ? 'above' : 'below';

  return {
    me,
    move: movement(me.rank, me.previousRank),
    above,
    below,
    gapAbove,
    gapBelow,
    closer,
    passed,
    passedBy,
    window: rows.length ? { from: rows[0].rank, to: rows.at(-1).rank } : null,
  };
}

// 지수 차이 표시: 1 이상은 소수 첫째 자리, 1 미만은 둘째 자리까지
export const fmt = (n) => (Math.abs(n) >= 1 ? n.toFixed(1) : n.toFixed(2));

// 받침에 맞는 조사. 끝의 괄호 표기(예: '(모의)')는 빼고 본다.
const josa = (word, withBatchim, without) => {
  const base = word.replace(/\s*\([^)]*\)$/, '') || word;
  const ch = base.charCodeAt(base.length - 1);
  if (ch < 0xac00 || ch > 0xd7a3) return `${word}${withBatchim}(${without})`;
  return word + ((ch - 0xac00) % 28 ? withBatchim : without);
};

const names = (list) => list.map((r) => r.name).join(', ');

// 본문 맨 위 요약 문장. 탭을 닫은 사람도 주소만 열면 이번 주 일을 읽을 수 있게 쓴다.
export function summaryLines(tab, a) {
  const lines = [];
  const name = tab.name;
  if (a.move.dir === 'none') lines.push(`${josa(name, '은', '는')} 이번 측정 주 ${tab.rank}위로, GenRank.com에 비교할 지난 순위가 없습니다(새로 순위에 들었거나 비교할 수 없음).`);
  else if (a.move.dir === 'same') lines.push(`${josa(name, '은', '는')} 이번 측정 주에도 ${tab.rank}위를 지켰습니다.`);
  else lines.push(`${josa(name, '은', '는')} 이번 측정 주 ${tab.rank}위로, 지난주 ${a.me.previousRank}위에서 ${Math.abs(a.move.delta)}계단 ${a.move.dir === 'up' ? '올랐습니다' : '내려갔습니다'}.`);

  if (a.move.dir !== 'none') {
    const parts = [];
    if (a.passed.length) parts.push(`${josa(names(a.passed), '을', '를')} 추월했습니다`);
    if (a.passedBy.length) parts.push(`${names(a.passedBy)}에게 밀렸습니다`);
    lines.push(parts.length ? `${parts.join('. ')}.` : '이번 주에 앞뒤 순서가 바뀐 브랜드는 없습니다.');
  }

  const gaps = [];
  if (a.above && a.gapAbove != null) gaps.push(`바로 위 ${josa(a.above.name, '과', '와')} 지수 차이 ${fmt(a.gapAbove)}`);
  if (a.below && a.gapBelow != null) gaps.push(`바로 아래 ${josa(a.below.name, '과', '와')} ${fmt(a.gapBelow)}`);
  if (gaps.length) {
    let tail = '';
    if (a.closer === 'above') tail = ' 위와의 차이가 더 작습니다.';
    if (a.closer === 'below') tail = ' 아래와의 차이가 더 작습니다.';
    lines.push(`${gaps.join(', ')}입니다.${tail}`);
  }
  return lines;
}
