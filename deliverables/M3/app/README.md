# 탭 16픽셀 순위표

브랜드를 넣고 열린 탭을 고정해 두면, 파비콘 숫자와 탭 제목이 매주 그 브랜드의 AI 추천 순위와 오르내림으로 바뀝니다. 탭을 열어 두지 않은 사람도 주소만 열면 이번 주에 누구를 추월했고 누구에게 밀렸는지, 바로 위·아래 브랜드와 지수 차이가 얼마인지 읽을 수 있습니다. 출처: GenRank.com

배포 주소: https://tab16-rank.vercel.app

## 주소

| 주소 | 내용 |
| --- | --- |
| `/` | 한 줄 설명과 브랜드 입력 칸 |
| `/find?q=<브랜드 이름>` | GenRank.com 검색. 일치하는 브랜드가 하나면 바로 브랜드 주소로 이동 |
| `/brand/<브랜드 slug>` | 브랜드가 순위에 오른 카테고리 목록과 이번 주 순위 |
| `/brand/<브랜드 slug>/<카테고리 key>` | 고정해 둘 탭. 탭 제목 `▲2 · 7위 · 12/20 주 · 브랜드`, 캔버스 파비콘, 순위 변동 근거, 옆 브랜드 탭 열기 |
| `/category/<카테고리 key>` | 카테고리 상위 10곳(색인 전체를 다시 보여 주지 않도록 10곳만) |
| `/tab/<slug>/<key>.json` | 열린 탭이 주기적으로 확인하는 주소(저장된 응답) |
| `/og/...png`, `/robots.txt`, `/sitemap.xml` | 공유 그림, 검색 노출 |

예: `/brand/에버노트/software-productivity-notes`, `/brand/notion-2`, `/category/software-productivity-notes`. 영어 색인은 주소 끝에 `?lang=en`을 붙입니다.

## 실행

Node.js 22.9 이상(배포 설정은 24.x)이 필요하고, 설치할 의존성은 없습니다.

키 없이 확인하려면 `npm run demo`를 실행하고 http://localhost:3016 을 엽니다. API 문서의 응답 형식을 따르는 모의 GenRank 서버와 앱 서버가 함께 실행되고, 화면에 모의 데이터라고 표시됩니다. 모의 API는 2026-12-13 주까지 측정이 끝난 상태로 시작합니다. 탭을 열어 둔 채 http://127.0.0.1:4016/__mock?week=2026-12-20 을 열면 새 측정 주가 끝난 것처럼 바뀌고, 열린 탭의 파비콘과 제목이 몇 초 안에 새로 고침 없이 바뀝니다. 저장된 응답을 직접 바꿔 보려면 `DATA_DIR=<데모가 출력한 저장 위치> npm run force-week -- sample-tea sample-cafe 2026-12-27 11 15`를 실행합니다.

실제 API로 실행하려면 환경 변수 템플릿 `.env.example`을 `.env`로 복사해 `GENRANK_API_KEY`를 채운 뒤 `npm start`를 실행합니다. `.env`는 `.gitignore` 대상이고, 키는 저장소에 넣지 않습니다.

자동 확인은 `npm run verify`입니다(모의 데이터와 모의 KV, 실제 API 호출 없음). 설치된 Chrome·Edge에서 옆 브랜드 버튼이 팝업 차단 없이 두 탭을 여는지는 `npm run verify:browser`(Edge는 `npm run verify:browser -- --browser edge`)로 확인합니다.

## 사용하는 GenRank.com API 경로

API 문서: https://www.genrank.com/api/v2/docs.md (API 2.12.1 기준). 기본 주소 `https://www.genrank.com/api/v2`, 인증 `Authorization: Bearer <키>`, 모든 요청에 `language=ko`(또는 `en`).

| 경로 | 파라미터 | 쓰는 곳과 필드 |
| --- | --- | --- |
| `GET /runs` | `weeks=4` | 새 측정 주 확인. `runs[].status`가 `completed`인 가장 최근 `week_start` |
| `GET /entities/search` | `q=<입력>&limit=8` | 첫 화면 브랜드 입력. `entities[].slug/name/categories/match.kind` |
| `GET /entities/{slug}/history` | `weeks=8&categories=30` | 브랜드 주소, 탭의 최근 순위. `entity`, `categories[].category`, `points[].week_start/rank/total` |
| `GET /categories/{key}/rankings` | `week=<측정 주>&offset=<위>&limit=<범위>` | 탭의 이번 주 주변 순위. `week_start`, `previous_week`, `total`, `rankings[].rank/score/previous_rank/name/slug` |
| `GET /categories/{key}/rankings` | `limit=10` | 카테고리 주소의 상위 10곳 |

## 응답 저장과 갱신

받은 응답은 KV에 저장하고 그대로 씁니다. `KV_REST_API_URL`, `KV_REST_API_TOKEN`(Vercel Marketplace의 Upstash Redis 연동이 넣어 주는 이름, `UPSTASH_REDIS_REST_*`도 읽음)이 있으면 Upstash REST API로, 없으면 로컬 파일(`data/kv`)에 저장합니다.

`/runs`는 15분에 한 번(일요일 KST는 60분에 한 번)만 부르고 결과도 KV에 둡니다. 저장된 응답의 측정 주가 `/runs`의 최근 completed 주와 같으면 API를 부르지 않습니다. 새 주가 completed되면 그 주소를 처음 여는 요청이 응답을 다시 받아 저장합니다. 열린 탭은 10분마다 `/tab/...json`을 확인하는데, 이 주소도 저장된 응답만 읽으므로 탭이 많아져도 API 호출은 늘지 않습니다. 탭이 바뀐 값을 받으면 제목과 파비콘을 바로 바꾸고, 같은 주소의 새 HTML로 본문을 바꿉니다.

일요일은 대회 키도 기본 한도(분당 10, 하루 100)라서 서버 인스턴스 하나가 1분에 8회까지만 부릅니다(평일 25회). 상한을 넘거나 API가 429·오류·시간 초과를 주면 저장된 응답과 사유를 보여 주고, 저장된 응답이 없으면 안내 화면을 보여 줍니다. 없는 브랜드는 같은 측정 주 동안 다시 묻지 않습니다.

## 순위 변동 근거 계산

탭 하나를 처음 열 때 이번 주와 지난주 순위를 모두 덮도록 위아래 3계단씩 넓힌 범위의 rankings를 받습니다. 지난주 나보다 위(`previous_rank`가 더 작음)였는데 이번 주 아래면 "추월함", 지난주 아래였거나 신규였는데 이번 주 위면 "추월당함"으로 표시합니다. 지수 차이는 같은 카테고리·같은 주의 `score`끼리만 뺍니다(문서 Conventions: score는 한 카테고리·한 주 안에서만 비교). 비교한 순위 범위는 화면에 적습니다.

## 배포(Vercel)

`api/index.mjs`가 Vercel Node 함수 진입점이고 `vercel.json`이 모든 경로를 이 함수로 보냅니다. 빌드 단계는 없습니다.

1. Vercel에서 GitHub 저장소를 Import하고 Root Directory를 `deliverables/M3/app`, Framework Preset을 `Other`로 지정합니다.
2. Storage(Marketplace)에서 Upstash Redis를 만들어 프로젝트에 연결합니다(`KV_REST_API_URL`, `KV_REST_API_TOKEN`).
3. Environment Variables에 `GENRANK_API_KEY`, `PUBLIC_BASE_URL`(배포 주소)을 추가합니다.
4. Deploy합니다.

## 구조

- `server.mjs` 라우팅, 오류 안내, robots·sitemap·og 이미지
- `api/index.mjs`, `vercel.json` Vercel 배포 진입점
- `lib/genrank.mjs` API 호출, 저장 응답 우선 사용, `/runs` 확인, 분당 상한
- `lib/kv.mjs` KV(Upstash REST)·파일 저장소
- `lib/analysis.mjs` 추월·밀림·지수 차이 계산과 요약 문장
- `lib/render.mjs`, `lib/paths.mjs` SSR HTML과 주소
- `lib/og.mjs` og:image PNG 생성(의존성 없음)
- `public/tab.js` 캔버스 파비콘, 열린 탭 자동 갱신, 옆 브랜드 탭 열기(브라우저로 나가는 유일한 스크립트)
- `scripts/mock-upstream.mjs`, `fixtures/mock/` 모의 GenRank API 서버와 예시 응답(가상의 값)
- `scripts/demo.mjs`, `scripts/verify.mjs`, `scripts/verify-browser.mjs`, `scripts/force-week.mjs` 데모, 자동 확인, 실제 브라우저 확인, 저장 응답 강제 변경

화면 스크래핑은 하지 않습니다. 순위는 GenRank.com이 측정한 AI 추천 순위이며 품질 순위나 판매 순위가 아닙니다. 협찬·광고는 없습니다.

## 사용한 AI 도구

Claude Code(Claude Opus 5.5, M1은 Claude Fable 5.2도 사용)로 코드 작성, API 문서 대조, README·SUMMARY 작성, 자동 확인 스크립트 작성, Playwright를 이용한 화면 확인을 했습니다. 실제 API 키 발급과 배포는 사람이 합니다.
