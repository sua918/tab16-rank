# M3 확장: 자동 갱신, 순위 변동 근거, 다음 행동, 검색 노출

작성일 2026-12-22. 대회: GenRank.com 개발·영상 공모전 2027, 개발 트랙, 작품 "탭 16픽셀 순위표". 코드는 `deliverables/M3/app/`(M1 앱을 복사해 확장)에 있습니다.

## 요약

M1의 브랜드 탭에 응답 저장(KV), 새 측정 주 자동 갱신, 순위 변동 근거, 옆 브랜드 탭 열기, 브랜드·카테고리별 주소와 검색 노출 항목을 추가했습니다. 모든 기능은 모의 GenRank API와 모의 KV로 실행해 확인했습니다(`npm run verify` 61개 항목 통과, Playwright 브라우저 확인).

다만 이 작업에서는 다음 두 가지를 하지 못했습니다. 그래서 완료 기준 가운데 "공개 배포 주소에서 열린다"는 아직 충족하지 못했습니다.

- 배포. 작업 규칙상 배포와 외부 전송을 하지 않습니다. Vercel 설정과 절차는 준비했습니다(아래 "배포 절차"). 사용자가 배포해야 합니다.
- 실제 API 확인. 작업 트리에 API 키 파일이 없어(M1 SUMMARY에 적은 대로 사라진 상태) 실제 키로 확인 필요합니다.

## 만든 것

1) 응답 저장과 자동 갱신. `lib/kv.mjs`가 `KV_REST_API_URL`/`KV_REST_API_TOKEN`(Vercel Marketplace의 Upstash Redis 연동 변수 이름, `UPSTASH_REDIS_REST_*`도 읽음)이 있으면 Upstash REST API(`POST`, 본문 `["SET", key, value]`, https://upstash.com/docs/redis/features/restapi)로, 없으면 로컬 파일로 저장합니다. `lib/genrank.mjs`는 저장된 응답을 먼저 쓰고, `/runs`를 15분에 한 번(일요일 KST는 60분에 한 번)만 불러 최근 completed 측정 주가 저장 응답보다 새로울 때만 다시 받습니다(API 문서 "Caching and freshness"의 권장 방식). 일요일에는 서버 인스턴스당 분당 8회(평일 25회)로 호출을 제한하고, 상한·429·오류·시간 초과 때 저장 응답과 사유를 보여 줍니다. 열린 탭은 `public/tab.js`가 10분마다 `/tab/<slug>/<key>.json`(저장 응답만 읽음)을 확인해, 값이 바뀌면 탭 제목과 파비콘을 바로 바꾸고 같은 주소의 새 HTML로 본문을 바꿉니다. 탭이 다시 보일 때도 한 번 확인합니다.

2) 순위 변동 근거. 탭을 처음 열 때 이번 주와 지난주 순위를 모두 덮도록 위아래 3계단씩 넓힌 범위의 `/categories/{key}/rankings`를 받아(`lib/analysis.mjs`), 지난주 위였는데 이번 주 아래인 브랜드를 "추월함", 지난주 아래(또는 신규)였는데 이번 주 위인 브랜드를 "추월당함"으로 계산합니다. 바로 위·아래 브랜드와의 지수 차이는 같은 주의 `score`끼리만 뺍니다(문서 Conventions: score는 한 카테고리·한 주 안에서만 비교). 본문 맨 위에 "샘플커피는 이번 측정 주 7위로, 지난주 9위에서 2계단 올랐습니다. 샘플에이드, 샘플크림을 추월했습니다. 바로 위 샘플와플과 지수 차이 5.0, 바로 아래 샘플에이드와 3.3입니다." 같은 요약을 SSR하고, 아래에 근거 행(이번 주 순위, 지난주 순위, 태그, GenRank.com 원본 링크)과 비교 범위, 최근 8주 순위를 둡니다. 주소만 열어도 이 요약이 첫 HTML에 있고 meta description에도 들어갑니다.

3) 옆 브랜드도 탭으로 고정. 버튼 하나로 바로 위·아래 브랜드의 탭 주소를 새 탭 2개로 엽니다. 브라우저가 두 번째 탭을 막으면 안내 문구가 나오고, 각각 여는 링크도 함께 둡니다. 탭 고정은 한 줄로 안내합니다("열린 탭 이름을 오른쪽 클릭하고 ‘탭 고정’을 누르면 파비콘만 남아 순위가 계속 보입니다."). (2026-12-23 변경: 실제 Chrome에서 두 번째 탭이 팝업 차단되어, 버튼을 새 탭 링크로 바꾸고 한 번 누르면 바로 위 브랜드, 한 번 더 누르면 바로 아래 브랜드의 탭이 열리게 했습니다. 팝업 차단 안내 문구는 삭제했습니다.)

4) 첫 화면. 서비스 이름, 한 줄 설명, 브랜드 입력 칸 하나와 버튼만 둡니다. 입력은 `/entities/search`로 찾고, 일치하는 브랜드가 하나면 바로 브랜드 주소로, 여럿이면 고르기 화면으로 갑니다. 예시 브랜드 링크는 크롤러가 따라갈 수 있게 꼬리말에만 작게 둡니다.

5) 검색 노출. 브랜드 `/brand/<slug>`, 탭 `/brand/<slug>/<key>`, 카테고리 `/category/<key>` 주소를 만들었고, 모두 SSR이며 페이지별 title, meta description, canonical, og:image(1200×630, 파비콘과 같은 순위 숫자·상승 하락 색을 크게 그림), twitter:card가 있습니다. `/robots.txt`는 전체 허용, `/sitemap.xml`은 기본 주소와 한 번이라도 정상으로 열린 주소(KV에 기록)를 줍니다. noindex는 없습니다.

6) 출처 표기. 데이터가 나오는 묶음마다 "측정 주 YYYY-MM-DD · GenRank.com 원본 링크 · 출처: GenRank.com" 줄을 붙이고, 근거 행·카테고리 행·검색 결과 행마다 그 브랜드의 GenRank.com 상세 페이지(`/{locale}/e/{slug}`) 링크를 답니다. 모든 페이지 꼬리말에 "출처: GenRank.com"이 있습니다.

7) 안내 화면. 결과 없음(없는 브랜드, 그 카테고리에 없는 브랜드, 검색 0건: 404), 느린 응답(시간 초과: 504), API 오류(502), 호출 한도(429), 입력 오류(400)를 각각 다른 머리말과 문구, 다시 시도 링크로 보여 줍니다. 저장 응답이 있으면 오류 대신 저장 응답과 사유를 보여 줍니다. 모바일 360px 폭에서 모든 페이지가 가로로 넘치지 않습니다.

8) 문구와 디자인. 순위는 모두 "AI 추천 순위"로 쓰고, 꼬리말에 "품질 순위나 판매 순위가 아닙니다. 이 서비스에는 협찬·광고가 없습니다."를 둡니다. 카테고리 주소는 상위 10곳만 보여 주고 내려받기 화면은 없습니다. 디자인은 화면 맨 위를 실제 브라우저 탭 줄처럼 그려 지금 탭의 파비콘과 제목을 그대로 보여 주고, 종이색 바탕과 검은 선, 고정폭 숫자, 16px 파비콘을 확대한 픽셀 그림으로 구성했습니다. 그라데이션, 이모지 아이콘, 한쪽 색 띠 카드, 숫자 상자 격자는 쓰지 않았습니다(M1의 한쪽 색 띠 안내 상자도 점선 상자로 변경).

## 완료 기준 충족 여부

| 완료 기준 | 결과 |
| --- | --- |
| 공개 배포 주소에서 로그인 없이 브랜드 3개 이상의 개별 주소가 열림 | 미충족(배포 안 함). 로컬에서는 로그인 없이 브랜드 탭 주소 5개(샘플커피·샘플티·샘플주스·샘플베이커리·샘플젤라또), 브랜드 주소, 카테고리 주소가 열리는 것을 확인했습니다. 배포는 사용자 확인 필요 항목입니다. |
| 페이지 소스에 SSR된 순위·제목·description·og:image | 충족(로컬, 모의 데이터). verify의 SSR 제목·본문·meta 항목 |
| 저장된 측정 주를 강제로 바꾸면 열린 탭의 파비콘과 제목이 새로 고침 없이 갱신 | 충족(로컬, 모의 데이터). 아래 "브라우저 확인" |
| 없는 브랜드와 API 오류 때 안내 문구 | 충족. `screenshots/mobile-empty.png`, `mobile-api-error.png` |
| 모든 데이터 옆에 원본 링크, 측정 주, 출처 표기 | 충족. verify의 페이지별 cite 항목 |
| 모바일 폭에서 화면이 깨지지 않음 | 충족. 360px에서 7개 페이지 가로 넘침 없음 |

## 실행·확인 방법과 결과

환경: Windows 11, Node.js v24.14.1, `deliverables/M3/app`에서 실행합니다. 의존성 설치는 없습니다.

`npm run verify` (2026-12-22): 61개 항목 모두 PASS. 모의 GenRank 서버, 모의 KV REST 서버(Upstash 형식, 토큰 검사)와 앱 서버를 임시 포트로 띄워 실제 HTTP 응답을 검사합니다. 주요 결과는 다음과 같습니다.

```
PASS  처음 열 때 데이터 호출 2회(history, rankings)
PASS  다시 열기·탭 확인·og:image는 저장된 응답만 사용(데이터 호출 0회)
PASS  새 측정 주 completed → 탭 확인 주소가 새 응답으로 갱신  — ▲2 · 7위 · 12/20 주 · 샘플커피(모의)
PASS  추월한 브랜드와 근거(지난주 순위)
PASS  밀린 브랜드
PASS  바로 위·아래 지수 차이(이번 주 점수끼리)
PASS  옆 브랜드 버튼이 위·아래 브랜드 주소를 연다
PASS  첫 화면: 한 줄 설명과 입력 칸 1개
PASS  카테고리 주소 /category/{key}, 상위 10개만
PASS  탭/브랜드/카테고리/첫 화면 페이지: 제목·description·canonical·og:image, noindex 없음
PASS  sitemap에 열린 브랜드·카테고리 주소
PASS  탭 페이지 데이터 옆 원본 링크·측정 주·출처  — cite 4곳
PASS  저장된 측정 주 강제 변경 → 탭 확인 주소에 반영  — ▲4 · 11위 · 12/27 주 · 샘플티(모의)
PASS  느린 응답(시간 초과) 504 안내와 다시 시도
PASS  API 오류 시 저장된 응답과 안내
PASS  API 호출 한도 429 안내
PASS  KV 환경 변수가 있으면 KV(REST)에 응답 저장  — GET,SET,SADD
PASS  KV에 저장된 응답으로 다시 열기(데이터 호출 0회)
PASS  HTTP 응답에 API 키·KV 토큰 없음  — 33개 응답 검사
PASS  저장소 파일에 API 키 문자열 없음  — 55개 파일 검사
PASS  .env가 .gitignore 대상
```

### 브라우저 확인 (Playwright Chromium, 모의 데이터)

`npm run demo`로 실행한 뒤 다음을 확인했습니다.

| 확인 | 방법 | 결과 |
| --- | --- | --- |
| 새 측정 주 자동 갱신 | 탭을 연 채 모의 API를 2026-12-20 주 completed로 변경(`/__mock?week=2026-12-20`) | 약 5초 뒤 새로 고침 없이 탭 제목이 `－ · 9위 · 12/13 주`에서 `▲2 · 7위 · 12/20 주 · 샘플커피(모의)`로, 파비콘 배경이 회색에서 빨강(200,55,29)으로 바뀜. `performance` 탐색 기록 1건(navigate)으로 다시 읽지 않았음을 확인 |
| 저장된 측정 주 강제 변경 | 탭을 연 채 `npm run force-week -- sample-tea sample-cafe 2026-12-27 11 15`로 저장 파일 변경 | 새로 고침 없이 제목이 `▼3 · 15위 · 12/20 주`에서 `▲4 · 11위 · 12/27 주 · 샘플티(모의)`로, 파비콘이 파랑에서 빨강으로 바뀜(`screenshots/mobile-tab-forced-week.png`) |
| 옆 브랜드 탭 열기 | 샘플커피 탭에서 버튼 클릭 | 새 탭 2개가 열리고 제목이 `▼1 · 6위 · 12/20 주 · 샘플와플(모의)`, `▼1 · 8위 · 12/20 주 · 샘플에이드(모의)` |
| 모바일 | 360×780에서 7개 주소의 `scrollWidth` | 모두 360 이하(341~356) |

화면은 `screenshots/`에 있습니다. `tab-after-new-week.png`(데스크톱, 갱신 직후), `mobile-tab-coffee.png`, `mobile-home.png`, `mobile-tab-forced-week.png`, `mobile-empty.png`, `mobile-api-error.png`입니다. 모의 데이터의 브랜드·순위·점수는 모두 가상의 값이고 화면에 "모의 데이터"로 표시됩니다.

자동 확인은 Playwright Chromium으로만 했습니다. 실제 Chrome·Edge에서 고정한 탭이 백그라운드일 때 브라우저가 타이머를 늦추는 정도는 확인하지 못했습니다. 그래서 탭이 다시 보일 때 바로 확인하도록 했습니다.

## API 호출량

탭 하나를 처음 열 때 2회(history, rankings), 같은 브랜드의 다른 카테고리 탭은 history를 공유해 1회입니다. 이후에는 새 측정 주가 completed될 때까지 `/runs`만 15분에 한 번(서버 전체) 부르고, 열린 탭 확인과 og:image는 API를 부르지 않습니다. 한국어 색인은 매주 측정하므로 주소 하나는 한 주에 2회 정도면 됩니다. 대회 키 한도(분당 30, 하루 1,000, 출처: 공모전 공고와 API 문서 changelog 2.11.2) 안에서 동작하도록 설계했으나, 실제 트래픽에서의 호출량은 확인하지 못했습니다.

## 배포 절차 (사용자 확인 필요)

1. Vercel에서 이 GitHub 저장소를 Import하고 Root Directory를 `deliverables/M3/app`, Framework Preset을 `Other`로 지정합니다.
2. Storage(Marketplace)에서 Upstash Redis를 만들어 프로젝트에 연결합니다(`KV_REST_API_URL`, `KV_REST_API_TOKEN`이 들어갑니다). Upstash 연동이 넣어 주는 변수 이름은 Upstash 문서 기준이며 실제 연결 화면에서 이름이 다르면 `UPSTASH_REDIS_REST_URL`/`TOKEN`도 읽습니다.
3. Environment Variables에 `GENRANK_API_KEY`와 `PUBLIC_BASE_URL`(배포 주소)을 추가하고 Deploy합니다.
4. 배포 후 `/brand/에버노트/software-productivity-notes`, `/brand/notebooklm-2/software-productivity-notes`, `/brand/notion-2/software-productivity-notes`, `/category/software-productivity-notes`를 열어 확인하고, 페이지 소스에서 title·description·og:image를 확인합니다. 이 slug들은 M1에서 실제 API로 확인한 값입니다.

## 남은 문제

- 배포 주소가 없습니다. 위 절차로 사용자가 배포해야 합니다. (2026-12-23 배포: https://tab16-rank.vercel.app)
- 실제 API로 확인하지 못했습니다(키 파일 없음). 특히 `/runs`의 실제 `language`·`status` 값, `/entities/search`의 `match.kind` 값, 한글 slug 브랜드의 검색 이동은 실제 키로 확인 필요합니다. 응답 형식은 API 문서 2.12.1을 따랐습니다.
- 실제 Upstash Redis에 연결해 보지 않았습니다. 문서의 REST 형식을 따르는 모의 KV 서버로만 확인했습니다.
- GenRank.com 카테고리 상세 페이지의 주소 형식은 API 문서와 응답에 없어 확인 필요입니다. 그래서 카테고리 주소에서는 행마다 브랜드 상세 링크를 달았고 카테고리 자체의 원본 링크는 없습니다. 형식을 알면 `lib/render.mjs`의 카테고리 cite에 추가하면 됩니다.
- 추월·밀림은 받은 순위 범위(이번 주와 지난주 순위의 위아래 3계단) 안에서만 계산합니다. 이 범위 밖으로 크게 떨어진 브랜드는 빠질 수 있으며, 화면에 비교 범위를 적었습니다.
- 서비스의 분당 호출 상한은 서버 인스턴스마다 따로 셉니다. Vercel에서 인스턴스가 여러 개 뜨면 합계가 상한을 넘을 수 있고, 이때는 API의 429와 `Retry-After`를 받아 저장 응답으로 대신합니다.
- 실제 Chrome에서 두 번째 새 탭이 팝업 차단에 걸리는지는 확인하지 못했습니다(Playwright Chromium에서는 2개 모두 열림). 막히면 안내 문구와 개별 링크가 나옵니다. (2026-12-23 확인·수정: 실제 Chrome에서 두 번째 탭이 막혔습니다. Playwright는 Chromium을 팝업 차단을 끈 채 띄워서 드러나지 않았습니다. 버튼을 누를 때마다 한 탭씩 여는 링크로 바꾸고, `npm run verify:browser`로 Chrome 159·Edge 159에서 두 탭이 모두 열리는 것을 확인했습니다.)

## AI 활용

Claude Code(Anthropic, 모델 Claude Opus 5.5)로 `deliverables/M3/app`의 코드 변경 전체(KV 저장소, 갱신 로직, 순위 변동 분석, 화면, 브라우저 스크립트), 모의 응답 생성, 모의 서버 확장, 자동 확인 스크립트, README와 이 문서를 작성했습니다. 브라우저 확인과 화면 캡처도 같은 도구가 Playwright로 수행했습니다. Upstash REST 형식과 Vercel `functions` 설정은 Context7로 조회한 공식 문서·소스로 확인했습니다. 외부 코드·이미지·글꼴은 사용하지 않았습니다. M1 부분의 AI 활용은 `deliverables/M1/SUMMARY.md`에 있습니다.
