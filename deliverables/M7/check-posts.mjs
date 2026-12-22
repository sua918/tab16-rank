// M7 소개 글 검사. 실행: node deliverables/M7/check-posts.mjs [--final]
// 1) 글마다 주제·만든 이유·파비콘 그리는 방법·API 경로·배포 주소·저장소·시연 영상·GenRank.com·API가 있는지,
// 2) 협찬 없음·출처·순위 고지·AI 도구 기재가 있는지, 3) 품질·판매 순위로 읽히는 표현과 반응 요청·맞교환 문구가 없는지,
// 4) 글에 적은 파비콘·갱신 수치가 앱 코드(deliverables/M3/app)와 같은지 검사한다.
// --final: 올리기 직전 검사. `{ }` 빈 칸과 <!-- --> 주석이 남아 있으면 실패하고, 배포·영상 주소가 https 주소여야 한다.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const app = join(here, '..', 'M3', 'app');
const final = process.argv.includes('--final');
const posts = ['post-blog.md', 'post-community.md', 'post-short.md'];
let fail = 0;
const check = (ok, label, info = '') => {
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${info ? `  — ${info}` : ''}`);
};

const banned = /판매 ?순위|품질 ?순위|인기 ?순위|매출|잘나가|1등 브랜드|최고의 브랜드|가장 좋은 브랜드|베스트 브랜드/;
const begging = /스타\s*(부탁|눌러|좀|주세요|하나)|맞스타|맞팔|품앗이|좋아요\s*(부탁|눌러|주세요)|구독\s*(부탁|눌러)|공유\s*(부탁|해\s*주)|추천\s*(부탁|눌러)/;
const routes = ['/runs', '/entities/search', '/entities/{slug}/history', '/categories/{key}/rankings'];

for (const name of posts) {
  const raw = readFileSync(join(here, name), 'utf8');
  const text = raw.replace(/<!--[\s\S]*?-->/g, ''); // 올릴 때 지우는 주석은 본문에서 뺀다
  const p = `[${name}]`;
  check(text.includes('16픽셀로 보는 내 브랜드 AI 추천 순위'), `${p} 주제`);
  check(/GenRank\.com/.test(text) && /\bAPI\b/.test(text) && /GenRank\.com API/.test(text), `${p} GenRank.com과 API`,
    `GenRank.com ${(text.match(/GenRank\.com/g) || []).length}회, API ${(text.match(/\bAPI\b/g) || []).length}회`);
  check(/매주/.test(text) && /(검색|들어가)/.test(text) && /탭 줄/.test(text), `${p} 만든 이유(매주 검색하는 불편, 탭 줄)`);
  check(/canvas/i.test(text) && /16×16/.test(text) && /빨강/.test(text) && /파랑/.test(text), `${p} 파비콘을 그리는 방법(16×16 canvas, 색)`);
  const missing = routes.filter((r) => !text.includes(r));
  check(missing.length === 0, `${p} 사용한 GenRank.com API 경로 4개`, missing.length ? `없음: ${missing.join(', ')}` : '');
  const deploy = (text.match(/써 보기: (\S+)/) || [])[1] || '';
  const video = (text.match(/시연 영상: (\S+)/) || [])[1] || '';
  check(final ? /^https:\/\//.test(deploy) : deploy !== '', `${p} 배포 주소`, deploy);
  check(final ? /^https:\/\//.test(video) : video !== '', `${p} 시연 영상 주소`, video);
  check(/저장소: https:\/\/github\.com\/\S+/.test(text), `${p} 저장소 주소`);
  check(/협찬·광고(는)? 없/.test(text), `${p} 협찬·광고 없음 고지`);
  check(text.includes('출처: GenRank.com'), `${p} 출처: GenRank.com`);
  check(/(품질 순위나 판매 순위가 아닙니다|품질·판매 순위 아님)/.test(text), `${p} 품질·판매 순위가 아니라는 고지`);
  check(/Claude Code/.test(text), `${p} AI 도구 기재`);
  check(text.includes('#젠랭크 #GenRank') || name === 'post-community.md', `${p} 해시태그(커뮤니티 글은 제외)`);
  // 고지 문장(…아닙니다 / …아님)을 뺀 나머지에서 금지 표현을 찾는다.
  const body = text.split(/(?<=[.。])\s+|\n/).filter((s) => !/(아닙니다|아님)/.test(s)).join('\n');
  const hit = body.match(banned);
  check(!hit, `${p} 품질·판매·인기 순위로 읽히는 표현 없음`, hit ? hit[0] : '');
  const beg = text.match(begging);
  check(!beg, `${p} 스타·반응 요청, 맞교환 문구 없음`, beg ? beg[0] : '');
  if (final) {
    check(!/\{[^}]*(주소|측정)[^}]*\}/.test(raw), `${p} 빈 칸 { } 없음`);
    check(!raw.includes('<!--'), `${p} 주석 줄 삭제`);
  }
}

// 글의 수치가 앱 코드와 같은지
const tab = readFileSync(join(app, 'public', 'tab.js'), 'utf8');
const server = readFileSync(join(app, 'server.mjs'), 'utf8');
const genrank = readFileSync(join(app, 'lib', 'genrank.mjs'), 'utf8');
const blog = readFileSync(join(here, 'post-blog.md'), 'utf8');
check(["up: '#c8371d'", "down: '#2347b5'", "same: '#4a4a50'"].every((s) => tab.includes(s)) && ['#c8371d', '#2347b5', '#4a4a50'].every((c) => blog.includes(c)),
  '파비콘 색이 tab.js와 같음', '#c8371d / #2347b5 / #4a4a50');
check(tab.includes("text.length === 1 ? 13 : text.length === 2 ? 11 : 8") && blog.includes('13px') && blog.includes('11px') && blog.includes('8px'),
  '글자 크기 13/11/8px가 tab.js와 같음');
check(tab.includes('fillRect(0, 0, 16, 2)') && tab.includes('fillRect(0, 14, 16, 2)') && blog.includes('2픽셀'), '상승·하락 2픽셀 띠가 tab.js와 같음');
check(tab.includes("toDataURL('image/png')") && tab.includes("link.rel = 'icon'"), 'toDataURL → link rel=icon 방식이 tab.js와 같음');
check(server.includes('10 * 60 * 1000') && blog.includes('10분마다'), '탭 확인 주기 10분이 server.mjs와 같음');
check(genrank.includes('15 * 60 * 1000') && genrank.includes('60 * 60 * 1000') && blog.includes('15분에 한 번(일요일은 60분에 한 번)'),
  '/runs 확인 주기 15분·일요일 60분이 genrank.mjs와 같음');
for (const r of ['/runs', '/entities/search', '/history', '/rankings']) {
  check(genrank.includes(r), `앱 코드가 실제로 부르는 경로: ${r}`);
}

check(posts.length <= 3, '제출할 소개 글 3개 이하', `${posts.length}개`);
console.log(fail ? `실패 ${fail}건` : '모든 항목 통과');
process.exit(fail ? 1 : 0);
