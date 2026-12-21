# M1 핵심 기능 동작 데모: 브랜드 탭 한 개

작성일 2026-12-22. 대회: GenRank.com 개발·영상 공모전 2027, 개발 트랙, 작품 "탭 16픽셀 순위표".

## 요약

`/brand/<브랜드 slug>/<카테고리 key>` 주소를 SSR하는 서버와 16×16 캔버스 파비콘을 만들었습니다. API 호출부는 GenRank.com API v2 공식 문서(https://www.genrank.com/api/v2/docs.md, API 2.12.1) 기준의 실제 경로·파라미터·응답 필드로 작성했습니다. 2026-12-22 사용자가 발급한 실제 API 키로 서로 다른 브랜드 3개를 열어, 탭 제목과 파비콘이 실제 응답대로 다르게 나오는 것을 확인했습니다. 키 없이도 확인할 수 있도록, 문서 형식을 따르는 모의 서버(`npm run demo`)도 함께 유지합니다.

## GenRank API 문서 확인 결과

출처는 모두 https://www.genrank.com/api/v2/docs.md (사용자가 내려받아 전달한 사본, API 2.12.1)입니다. genrank.com의 다른 페이지는 수집하지 않았습니다.

- 기본 주소 `https://www.genrank.com/api/v2`, 모든 경로 GET, 인증 `Authorization: Bearer grk_…`, 모든 데이터 경로에 `language`(ko 또는 en) 필수.
- 브랜드의 카테고리별 주간 순위: `GET /entities/{id}/history`(id 또는 slug)가 카테고리별 `points[]`(`week_start`, `rank`, `total`)를 줍니다.
- 카테고리 순위표: `GET /categories/{key}/rankings`가 `week_start`, `previous_week`, `rankings[]`(`rank`, `score`, `previous_rank`)를 줍니다. `previous_rank`는 신규이거나 비교할 수 없으면 null입니다.
- 과거 주는 제공됩니다. rankings의 `week` 파라미터, `previous_rank`, history의 `weeks`(1~104).
- 측정 주는 일요일 0시(KST)에 시작하는 주의 일요일 날짜 `YYYY-MM-DD`입니다. 한국어 색인은 매주 측정합니다.
- 호출 한도는 사이트 발급 키 기준 분당 10회, 하루 100회, 한 달 1,000회입니다. 오류 본문은 항상 `{ "error", "code" }`입니다.
- 이용 조건(Licence 절): 자기 제품에서 사용 가능, 출처로 GenRank.com 표기, 오래되거나 변형한 데이터를 GenRank.com의 결과로 제시 금지, 색인 전체나 상당 부분 재제공 금지, 키 공유 금지.
- 브랜드·카테고리 공개 페이지의 주소 형식은 문서에 없습니다. 2026-12-22 실제 응답(`/entities/{id}/history`, `/categories/{key}/rankings`)에도 `url` 필드가 없었습니다.
- 실제 응답의 필드는 문서와 같았습니다. 실제 slug에는 한글도 쓰입니다(예: `에버노트`). 실제 응답 기준 측정 방법 버전은 7.2입니다.

과거 주를 API가 제공하므로, 지난주 순위는 서버 저장분이 아니라 API의 `previous_rank`로 계산하도록 변경했습니다. 저장한 응답은 API 오류나 호출 한도 초과 때 마지막 응답을 보여 주는 데 씁니다.

## 만든 것

코드는 `deliverables/M1/app/`에 있고, 외부 의존성 없이 Node.js 내장 모듈만 사용합니다. 사용 경로와 필드는 `app/README.md`에 정리했습니다.

- 브랜드 페이지 하나를 처음 열 때 2회 호출합니다. `/entities/{slug}/history?weeks=1&categories=30`으로 그 카테고리의 최신 순위와 측정 주를 찾고, `/categories/{key}/rankings?week=…&offset=…&limit=5`에서 그 브랜드 행의 `previous_rank`와 `score`를 읽습니다. 결과는 10분 동안 서버 메모리에 보관합니다(하루 100회 한도 대응).
- 탭 제목은 `▲2 · 7위 · 12/20 주` 형식입니다. 하락은 `▼3`, 변동 없음은 `－`, `previous_rank`가 null이면 `신규`입니다.
- 파비콘은 캔버스로 16×16에 순위 숫자를 그리고 상승 빨강, 하락 파랑, 그 외 회색 배경을 씁니다(`public/tab.js`).
- 본문에는 순위, 측정 주, 지난 측정 주, 카테고리 내 브랜드 수, GenRank 점수, 측정 방법 버전, GenRank.com 링크, "출처: GenRank.com"을 싣습니다.
- 오류 안내: 없는 브랜드·카테고리(404), 잘못된 주소(400), 호출 한도(429, Retry-After 초 안내), 키 오류(401)와 연결 실패는 저장된 마지막 응답과 사유를 표시합니다. API가 `X-GenRank-Stale` 헤더로 예전 계산 결과를 주면 그 시각을 표시합니다.
- 모의 서버(`scripts/mock-upstream.mjs`)는 위 두 경로를 문서와 같은 경로·파라미터·응답 형식·오류 형식으로 구현했습니다. 예시 응답(`fixtures/mock/rankings/sample-cafe/2026-12-13.json`, `2026-12-20.json`)은 `CategoryRankingsResponse` 형식이며, 브랜드·순위·점수는 가상의 값입니다.

## 심사 지적 반영 (1차 67점, 2차 64점, 3차 68점)

| 지적 | 처리 |
| --- | --- |
| 실제 API 키로 브랜드 2개 검증 (필수) | 반영했습니다. 실제 API로 브랜드 3개를 열어 확인했습니다(아래 "실제 API 확인" 표). |
| 원본 링크를 브랜드·카테고리 상세 페이지로 (필수) | 진행하지 못했습니다. API 문서에 공개 페이지 주소 형식이 없고, 실제 응답에도 `url` 필드가 없었습니다. 사용자 지시로 genrank.com 웹페이지는 수집하지 않습니다. 추측한 주소는 깨진 링크가 될 수 있어 `https://www.genrank.com/`으로 둡니다. 응답에 `url`이 생기면 그 값을 먼저 쓰도록 코드를 수정했고, 형식을 알게 되면 `GENRANK_PAGE_URL_TEMPLATE`만 설정하면 됩니다. |
| README의 API 경로가 '확인 필요' 상태 (개선) | 타당하지 않습니다. README의 "사용하는 GenRank.com API 경로" 절에는 문서 기준으로 확정한 두 경로, 파라미터, 사용 필드가 있고 '확인 필요' 문구는 없습니다. 확인 필요로 남은 것은 공개 페이지 주소 형식뿐입니다. |
| 환경 변수 템플릿을 산출물에서 확인할 수 없음 (개선) | 템플릿은 첫 커밋부터 `app/.env.example`로 있었지만 점으로 시작해 목록에서 숨겨지는 것으로 보입니다. 같은 내용의 점 없는 `app/env.example`을 추가하고 README가 이 파일을 가리키도록 수정했습니다. |
| 실제 데스크톱 브라우저 탭 줄과 탭 고정 상태의 파비콘 확인 (개선) | 반영했습니다. 고정하지 않은 상태는 실제 Chrome 159로 확인했습니다(`screenshots/chrome-tabstrip.png`). 파비콘이 7(빨강), 15(파랑), 18(회색)으로 구분되었고, 탭 제목은 `▲2 · 7위 · 12/20 주`, `▼3 · 15위 · 12/20 주`, `신규 · 18위 · 12/20 주`였습니다. 고정 상태는 실제 Edge 159에서 확인했습니다(`screenshots/edge-pinned-tabs.png`, 원본 탭 줄의 해당 영역을 3배 확대). 사용자 화면을 마우스로 조작하지 않도록, 임시 프로필에만 로드한 검증용 확장이 `chrome.tabs.update({ pinned: true })`로 탭을 고정했습니다. 고정 탭 3개에서도 숫자와 색이 구분됩니다. 캡처가 어두운 것은 Edge 첫 실행 안내 창이 창 전체를 덮은 상태였기 때문입니다. Chrome 159는 명령줄 확장 로드를 적용하지 않아 고정에 실패했습니다. |
| 실제 브랜드 예시 링크 기본 제공 (개선) | 반영했습니다. `DEMO_SAMPLE_PATHS`를 설정하지 않으면 첫 화면에 실제 API로 확인한 링크 3개(에버노트, NotebookLM, Notion / `software-productivity-notes`)를 표시합니다. 상승·하락·변동 없음이 하나씩 보이도록 골랐습니다. |
| 첫 화면 예시 링크, 모바일 화면 (1차) | 입력 형식 안내와 `DEMO_SAMPLE_PATHS` 예시 링크를 추가했습니다. 모바일 390×844에서 가로 넘침이 없음을 확인하고 입력 칸 폭을 수정했습니다(`screenshots/mobile-*.png`). |

## 완료 기준 충족 여부

| 완료 기준 | 결과 |
| --- | --- |
| 서로 다른 브랜드 주소 2개에서 파비콘 숫자와 제목이 API 응답대로 다르게 나옴 | 실제 API 응답으로 충족(브랜드 3개) |
| 본문에 '출처: GenRank.com', 측정 주, 원본 링크 | 충족. 단 링크는 상세 페이지가 아니라 `https://www.genrank.com/` |
| 저장소와 클라이언트 번들에서 API 키 문자열이 검색되지 않음 | 충족(실제 키와 모의 키 모두 검사, `grk_` 형식 문자열 검사 포함) |

## 실행·확인 방법과 결과

환경: Windows 11, Node.js v24.14.1. `deliverables/M1/app`에서 실행합니다.

`npm run verify` 결과 29개 항목이 모두 PASS였습니다(2026-12-22). 주요 항목은 다음과 같습니다.

```
PASS  측정 주 2026-12-13 제목(previous_rank 9 → 9)  — － · 9위 · 12/13 주
PASS  새 측정 주로 갱신, 브랜드 1 제목  — ▲2 · 7위 · 12/20 주
PASS  브랜드 2 제목  — ▼3 · 15위 · 12/20 주
PASS  previous_rank가 null이면 신규 제목  — 신규 · 18위 · 12/20 주
PASS  브랜드가 그 카테고리에 없으면 404 안내
PASS  API 오류 시 저장된 마지막 응답과 안내 표시
PASS  HTTP 응답에 API 키 없음  — 14개 응답 검사
PASS  저장소 파일에 API 키 문자열 없음  — 33개 파일 검사(실제 키 포함)
PASS  .env가 .gitignore 대상
```

### 실제 API 확인 (2026-12-22, 측정 주 2026-12-20)

키는 사용자가 `app/.env`에 저장했습니다. `npm run verify`의 `git check-ignore` 항목으로 이 파일이 git 제외 대상임을 확인했고, 실제 키 값이 저장소 파일과 HTTP 응답에 없는 것도 같은 스크립트로 확인했습니다. `npm start`(캐시 10분)로 서버를 실행한 뒤 Chromium(Playwright)으로 세 주소를 열어 탭 제목과 파비콘 이미지를 읽었습니다. 세 페이지 모두 모의 데이터 표시와 stale 안내가 없었습니다.

| 주소 | 탭 제목 | 파비콘 배경 | 실제 API 응답 (rank / previous_rank) |
| --- | --- | --- | --- |
| `/brand/에버노트/software-productivity-notes` | `▲1 · 12위 · 12/20 주` | 217,45,32(빨강) | 12 / 13 |
| `/brand/notebooklm-2/software-productivity-notes` | `▼1 · 15위 · 12/20 주` | 29,78,216(파랑) | 15 / 14 |
| `/brand/notion-2/software-productivity-notes` | `－ · 2위 · 12/20 주` | 63,63,70(회색) | 2 / 2 |

본문에는 카테고리 "메모 및 노트 앱", 측정 주 2026-12-20, 지난 측정 주 2026-12-13, "110개 브랜드 중", 측정 방법 버전 7.2, "출처: GenRank.com"이 나왔습니다(`screenshots/real-evernote.png`, `real-notebooklm.png`). 같은 세 탭을 실제 Chrome으로 열었을 때 탭 줄 파비콘은 12(빨강), 15(파랑), 2(회색)였습니다(`screenshots/chrome-tabstrip-real.png`).

API 호출은 모두 11회였습니다. 구조 확인용 조회(scratchpad의 별도 스크립트, 저장소 밖)에 5회, 앱의 브랜드 페이지 3개에 각 2회입니다. 응답 헤더 기준으로 이 키는 분당 30회, 하루 1,000회 한도였습니다(대회 참가 키로 보이며, 문서 2.11.2 changelog의 내용과 일치합니다).

### 모의 API 확인

`npm run demo` 실행 후 Chromium(Playwright)으로 두 주소를 열어 탭 제목과 파비콘 이미지를 읽은 결과입니다.

| 주소 | 탭 제목 | 파비콘 | 모의 API 응답 |
| --- | --- | --- | --- |
| `/brand/sample-coffee/sample-cafe` | `▲2 · 7위 · 12/20 주` | 16×16, 배경 217,45,32(빨강) | rank 7, previous_rank 9 |
| `/brand/sample-tea/sample-cafe` | `▼3 · 15위 · 12/20 주` | 16×16, 배경 29,78,216(파랑) | rank 15, previous_rank 12 |

화면은 `screenshots/`에 있습니다. `sample-*.png`, `mobile-*.png`는 Playwright로 찍은 페이지 영역이고, `chrome-tabstrip.png`는 실제 Chrome 창의 탭 줄, `edge-pinned-tabs.png`는 실제 Edge의 고정 탭입니다.

API 키는 `lib/genrank.mjs`의 요청 헤더에만 쓰이고 오류 메시지·로그·HTML에 포함되지 않습니다. 모의 키는 실행할 때마다 무작위로 만들고 파일에 쓰지 않습니다.

## 실행하지 못한 부분

- 공개 미리보기 주소 배포. 로컬에서만 확인했습니다.
- Chrome에서의 탭 고정 상태 확인. 고정 상태는 Edge에서만 확인했습니다.

## 남은 문제

- 브랜드·카테고리 공개 페이지 주소 형식 확인 필요(문서와 실제 응답 모두에 없음). 확인 후 `GENRANK_PAGE_URL_TEMPLATE`를 설정합니다.
- 실제 키로 오류 경로(429, 401, 404)는 호출하지 않았습니다. 이 경로는 모의 서버로만 확인했습니다.
- `/entities/{id}/history`의 `points` 순서는 문서에 명시되어 있지 않습니다. 그래서 `weeks=1`로 최신 한 주만 받아 순서에 의존하지 않도록 했습니다.
- 저장소가 로컬 파일이라 서버리스 배포에서는 KV 저장소로 교체해야 합니다.
- 새 측정 주가 나오면 열어 둔 탭이 스스로 갱신되는 기능(문서 권장 방식: `/runs`가 `completed`가 되면 다시 읽기), og:image, 옆 브랜드 버튼은 M1 범위가 아니어서 만들지 않았습니다.

## AI 활용

Claude Code(Anthropic, 모델 Claude Fable 5.2, Claude Opus 5.5)로 `deliverables/M1/app`의 코드 전체, 모의 응답 데이터, README, 이 문서를 작성했고, 검증 스크립트 실행과 Playwright 브라우저 확인도 같은 도구로 수행했습니다. API 호출부와 모의 서버는 GenRank.com API v2 문서를 근거로 작성했습니다. 외부 코드·이미지·글꼴은 사용하지 않았습니다.
