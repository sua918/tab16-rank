// M5 대본·설명란 검사. 실행: node deliverables/M5/check-script.mjs
// 1) 장면 순서와 길이(1~2분), 2) 장면마다 화면·대사·자막 칸, 3) 대사 속도,
// 4) GenRank.com·API 언급, 5) 품질·판매·인기 순위로 읽히는 표현이 없는지 검사한다.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const script = readFileSync(join(here, 'script.md'), 'utf8');
const desc = readFileSync(join(here, 'description.md'), 'utf8');
let fail = 0;
const check = (ok, label, info = '') => {
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${info ? `  — ${info}` : ''}`);
};

// 장면 파싱: "### 장면 N · m:ss–m:ss · 제목" 다음 표
const sec = (t) => { const [m, s] = t.split(':').map(Number); return m * 60 + s; };
const scenes = [...script.matchAll(/^### 장면 (\d+) · (\d+:\d\d)–(\d+:\d\d) · (.+)$/gm)].map((m, i, all) => {
  const body = script.slice(m.index, all[i + 1]?.index ?? script.indexOf('\n## ', m.index + 1));
  const cell = (k) => (body.match(new RegExp(`^\\| ${k} \\| (.+) \\|$`, 'm')) || [])[1] || '';
  return { n: +m[1], start: sec(m[2]), end: sec(m[3]), title: m[4], screen: cell('화면'), line: cell('대사'), sub: cell('자막') };
});

// 1) 요청한 순서
const order = ['탭 줄', '브랜드 주소', '파비콘 숫자와 탭 제목', '추월', '옆 브랜드도 탭으로 고정', '새 측정 주'];
let pos = -1, inOrder = true;
for (const key of order) {
  const idx = scenes.findIndex((s) => s.title.includes(key));
  if (idx <= pos) inOrder = false;
  pos = idx;
}
check(inOrder, '요청한 장면 순서', scenes.map((s) => s.title).join(' → '));
const contiguous = scenes.every((s, i) => i === 0 ? s.start === 0 : s.start === scenes[i - 1].end);
const total = scenes.at(-1).end;
check(contiguous && total >= 60 && total <= 120, '전체 길이 1~2분, 장면 시간 연속', `${total}초, 장면 ${scenes.length}개`);

// 2) 칸
check(scenes.every((s) => s.screen && s.line && s.sub), '장면마다 화면·대사·자막 칸이 있음');

// 3) 대사 속도: 따옴표 안 글자(한글·영숫자)를 장면 길이로 나눈다. 또렷하게 말하려면 초당 7자 이하.
for (const s of scenes) {
  const spoken = [...s.line.matchAll(/“([^”]+)”/g)].map((m) => m[1]).join('');
  const chars = (spoken.match(/[가-힣A-Za-z0-9]/g) || []).length;
  const rate = chars / (s.end - s.start);
  check(rate <= 7, `장면 ${s.n} 대사 속도`, `${chars}자 / ${s.end - s.start}초 = ${rate.toFixed(1)}자/초`);
}

// 4) GenRank.com과 API 언급: 대사, 자막(화면), 설명란 모두
const lines = scenes.map((s) => s.line).join('\n');
const subs = scenes.map((s) => s.sub + ' ' + s.screen).join('\n');
const count = (t, re) => (t.match(re) || []).length;
check(/GenRank\.com/.test(lines) && /API/.test(lines), '대사에 GenRank.com과 API', `GenRank.com ${count(lines, /GenRank\.com/g)}회, API ${count(lines, /API/g)}회`);
check(/GenRank\.com/.test(subs) && /API/.test(subs), '화면·자막에 GenRank.com과 API', `GenRank.com ${count(subs, /GenRank\.com/g)}회, API ${count(subs, /API/g)}회`);
check(/GenRank\.com API/.test(desc) && /출처: GenRank\.com/.test(desc), '설명란에 GenRank.com API와 출처: GenRank.com');
check(/출처: GenRank\.com/.test(subs), '자막·화면에 출처: GenRank.com');
for (const [k, re] of [['배포 주소', /써 보기: /], ['저장소', /저장소: https:\/\/github\.com\//], ['AI 도구 사용 범위', /\[AI 도구 사용 범위\]/], ['GenRank.com 페이지 주소', /https:\/\/www\.genrank\.com\/ko-kr\/e\//], ['해시태그', /#젠랭크 #GenRank/]]) {
  check(re.test(desc), `설명란: ${k}`);
}

// 5) 금지 표현. 순위를 말하는 곳은 'AI 추천 순위'로만.
//    품질·판매를 부정하는 고지문("…가 아닙니다/아닌")은 허용한다.
const banned = [
  /판매\s*순위/, /품질\s*순위/, /인기\s*순위/, /매출/, /잘\s*팔/, /잘나가/, /베스트/, /최고의/, /1등\s*브랜드/,
  /좋은\s*브랜드/, /더\s*좋/, /나은\s*브랜드/, /믿을\s*만/, /검증된/, /인기/, /랭킹/, /유명/,
];
const all = (script + '\n' + desc).split('\n');
const disclaimer = /아닙니다|아닌|않습니다|쓰지 않|넣지 않|말하지 않/;
const hits = [];
all.forEach((l, i) => {
  for (const re of banned) if (re.test(l) && !disclaimer.test(l)) hits.push(`${i + 1}: ${l.trim().slice(0, 60)}`);
});
check(hits.length === 0, '품질·판매·인기 순위로 읽히는 표현 없음', hits.join(' | '));
// 대사·자막에서 '순위'가 나오면 같은 문장 안에 'AI 추천 순위' 또는 순위 숫자 설명이어야 한다.
const said = (lines + '\n' + scenes.map((s) => s.sub).join('\n')).replace(/GenRank\.com/g, 'GenRank·com').replace(/순위표/g, '');
const bareRank = [...said.matchAll(/[^.?!/\n]*순위[^.?!/\n]*/g)]
  .map((m) => m[0].trim())
  .filter((t) => !/AI 추천 순위|GenRank\.com 순위|\d+위|품질 순위나 판매 순위가 아닙니다/.test(t));
check(bareRank.length === 0, "대사·자막의 '순위'는 AI 추천 순위로만", bareRank.join(' | '));

console.log(fail ? `\n실패 ${fail}건` : '\n모든 항목 통과');
process.exit(fail ? 1 : 0);
