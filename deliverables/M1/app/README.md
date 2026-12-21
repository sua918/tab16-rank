# 탭 16픽셀 순위표 (M1 데모)

브랜드 주소를 탭으로 고정해 두면 파비콘과 탭 제목만으로 이번 주 AI 추천 순위와 오르내림이 보입니다. 출처: GenRank.com

`/brand/<브랜드 slug>/<카테고리 key>` 주소를 열면 서버가 환경 변수의 API 키로 GenRank.com API를 호출해 이번 측정 주 순위와 지난 측정 주 순위를 받습니다. 탭 제목은 `▲2 · 7위 · 12/20 주` 형식으로 SSR하고, 파비콘은 브라우저 캔버스로 16×16에 순위 숫자와 상승(빨강)·하락(파랑) 색을 그립니다.

## 실행

Node.js 20.12 이상이 필요하고, 설치할 의존성은 없습니다.

키 없이 모의 데이터로 확인하려면 `npm run demo`를 실행합니다. API 문서의 응답 형식을 따르는 모의 GenRank 서버와 앱 서버가 함께 실행되고, 화면에 모의 데이터라고 표시됩니다.

실제 API로 실행하려면 환경 변수 템플릿 `env.example`(같은 내용의 `.env.example`도 있음)을 `.env`로 복사해 `GENRANK_API_KEY`를 채운 뒤 `npm start`를 실행합니다. `.env`는 `.gitignore` 대상입니다.

완료 기준 자동 확인은 `npm run verify`입니다.

## 사용하는 GenRank.com API 경로

API 문서: https://www.genrank.com/api/v2/docs.md (API 2.12.1 기준). 기본 주소 `https://www.genrank.com/api/v2`, 인증 `Authorization: Bearer <키>`, 모든 요청에 `language=ko`.

| 경로 | 파라미터 | 사용하는 필드 |
| --- | --- | --- |
| `GET /entities/{slug}/history` | `weeks=1&categories=30` | `entity`, `categories[].category.key`, `points[].week_start`, `points[].rank` |
| `GET /categories/{key}/rankings` | `week=<위 week_start>&offset=<순위-3>&limit=5` | `week_start`, `previous_week`, `total`, `methodology_version`, `category.name_ko`, `rankings[].rank/score/previous_rank/name/slug` |

브랜드 페이지 하나를 처음 열 때 2회 호출하고, 결과는 10분 동안 서버 메모리에 보관합니다. 측정 주별 응답은 `data/store/`에 저장해 API 오류나 호출 한도(429) 때 마지막 응답을 보여 주는 데 씁니다. 오르내림은 API가 주는 `previous_rank`로 계산하며, `null`(신규 진입 또는 비교 불가)이면 `신규`로 표시합니다.

모의 서버(`scripts/mock-upstream.mjs`)는 위 두 경로를 문서와 같은 경로·파라미터·응답 형식으로 구현했고, 오류도 문서처럼 `{ "error", "code" }`로 반환합니다. 브랜드·순위·점수(`fixtures/mock/`)는 가상의 값입니다.

## 구조

- `server.mjs` 라우팅과 오류 안내
- `lib/genrank.mjs` API 호출, 캐시, 실패 시 저장된 응답 사용
- `lib/store.mjs` 측정 주별 응답 저장(`data/store/`, 최근 12주)
- `lib/render.mjs` SSR HTML
- `public/tab.js` 캔버스 파비콘 (브라우저로 나가는 유일한 스크립트)
- `scripts/mock-upstream.mjs`, `fixtures/mock/` 모의 GenRank API 서버와 예시 응답
- `scripts/demo.mjs`, `scripts/verify.mjs` 데모 실행과 자동 확인

화면 스크래핑은 사용하지 않습니다.
