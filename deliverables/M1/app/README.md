# 탭 16픽셀 순위표

브랜드 주소를 탭으로 고정해 두면 파비콘과 탭 제목만으로 이번 주 AI 추천 순위와 오르내림이 보입니다. 출처: GenRank.com

배포 주소: `<배포 후 입력>`

`/brand/<브랜드 slug>/<카테고리 key>` 주소를 열면 서버가 환경 변수의 API 키로 GenRank.com API를 호출해 이번 측정 주 순위와 지난 측정 주 순위를 받습니다. 탭 제목은 `▲2 · 7위 · 12/20 주 · 브랜드명` 형식으로 SSR하고, 파비콘은 브라우저 캔버스로 16×16에 순위 숫자와 상승(빨강)·하락(파랑) 색을 그립니다. 본문에는 순위, 측정 주, GenRank.com 원본 상세 페이지 링크, `출처: GenRank.com`을 표시합니다.

예: `/brand/에버노트/software-productivity-notes`, `/brand/notion-2/software-productivity-notes`

## 실행

Node.js 22.9 이상(배포 설정은 24.x)이 필요하고, 설치할 의존성은 없습니다.

키 없이 모의 데이터로 확인하려면 `npm run demo`를 실행하고 http://localhost:3016 을 엽니다. API 문서의 응답 형식을 따르는 모의 GenRank 서버와 앱 서버가 함께 실행되고, 화면에 모의 데이터라고 표시됩니다.

실제 API로 실행하려면 환경 변수 템플릿 `env.example`(같은 내용의 `.env.example`도 있음)을 `.env`로 복사해 `GENRANK_API_KEY`를 채운 뒤 `npm start`를 실행합니다. `.env`는 `.gitignore` 대상이고, 키는 저장소에 넣지 않습니다.

완료 기준 자동 확인은 `npm run verify`입니다(모의 데이터, 실제 API 호출 없음).

## 사용하는 GenRank.com API 경로

API 문서: https://www.genrank.com/api/v2/docs.md (API 2.12.1 기준). 기본 주소 `https://www.genrank.com/api/v2`, 인증 `Authorization: Bearer <키>`, 모든 요청에 `language=ko`(또는 `en`).

| 경로 | 파라미터 | 사용하는 필드 |
| --- | --- | --- |
| `GET /entities/{slug}/history` | `weeks=1&categories=30` | `entity.slug/name`, `categories[].category.key`, `points[].week_start`, `points[].rank` |
| `GET /categories/{key}/rankings` | `week=<위 week_start>&offset=<순위-3>&limit=5` | `week_start`, `previous_week`, `total`, `methodology_version`, `category.name_ko`, `rankings[].rank/score/previous_rank/name/slug` |

브랜드 페이지 하나를 처음 열 때 2회 호출하고, 결과는 10분 동안 서버 메모리에 보관합니다(요청 한도 대비). 측정 주별 응답은 `data/store/`(Vercel에서는 임시 폴더)에 저장해 API 오류나 호출 한도(429) 때 마지막 응답을 보여 주는 데 씁니다. 오르내림은 API가 주는 `previous_rank`로 계산하며, `null`(신규 진입 또는 비교 불가)이면 `신규`로 표시합니다.

## GenRank.com 상세 페이지 링크와 언어

상세 링크는 `https://www.genrank.com/{locale}/e/{slug}` 형식이고 slug는 URL 인코딩합니다(예: `https://www.genrank.com/ko-kr/e/%EC%97%90%EB%B2%84%EB%85%B8%ED%8A%B8`). slug는 history 응답의 `entity.slug`(rankings의 `rankings[].slug`와 같은 값)를 씁니다.

GenRank 엔터티는 언어별 색인이 따로 있어 slug도 언어마다 다릅니다. 그래서 locale은 조회한 색인 언어를 따릅니다: `ko` → `ko-kr`, `en` → `en-us`. 기본 언어는 환경 변수 `GENRANK_LANGUAGE`(기본 `ko`)로 정하고, 주소 끝에 `?lang=en`을 붙이면 영어 색인으로 조회하고 `en-us` 링크를 만듭니다. 현재 API에는 한 엔터티의 다른 언어 slug를 알려 주는 필드가 없어서, 한국어 브랜드를 영어 상세 페이지로 연결하는 기능은 넣지 않았습니다.

## SEO와 공유

페이지마다 SSR한 `title`, `meta description`, `canonical`, `og:*`, `twitter:card`를 넣고, `og:image`는 순위와 오르내림을 그린 1200×630 PNG(`/og/brand/<slug>/<key>.png`)입니다. `/robots.txt`는 전체 허용이고 `/sitemap.xml`에 첫 화면과 예시 브랜드 주소가 있습니다. noindex는 쓰지 않습니다.

## 배포(Vercel)

`api/index.mjs`가 Vercel Node 함수 진입점이고 `vercel.json`이 모든 경로를 이 함수로 보냅니다. 빌드 단계는 없습니다.

1. Vercel에서 GitHub 저장소를 Import하고 Root Directory를 `deliverables/M1/app`, Framework Preset을 `Other`로 지정합니다.
2. Environment Variables에 `GENRANK_API_KEY`를 추가합니다(필요하면 `PUBLIC_BASE_URL`에 배포 주소).
3. Deploy합니다.

CLI로 하려면 `deliverables/M1/app`에서 `npx vercel login`, `npx vercel link`, `npx vercel env add GENRANK_API_KEY production`, `npx vercel --prod` 순서로 실행합니다.

## 구조

- `server.mjs` 라우팅, 오류 안내, robots·sitemap·og 이미지
- `api/index.mjs`, `vercel.json` Vercel 배포 진입점
- `lib/genrank.mjs` API 호출, 캐시, 상세 링크, 실패 시 저장된 응답 사용
- `lib/store.mjs` 측정 주별 응답 저장(최근 12주)
- `lib/render.mjs` SSR HTML
- `lib/og.mjs` og:image PNG 생성(의존성 없음)
- `public/tab.js` 캔버스 파비콘 (브라우저로 나가는 유일한 스크립트)
- `scripts/mock-upstream.mjs`, `fixtures/mock/` 모의 GenRank API 서버와 예시 응답(가상의 값)
- `scripts/demo.mjs`, `scripts/verify.mjs` 데모 실행과 자동 확인

화면 스크래핑은 사용하지 않습니다.

## 사용한 AI 도구

Claude Code(Claude Fable 5.2, Claude Opus 5.5)로 코드 작성, API 문서 대조, README·SUMMARY 작성, 자동 확인 스크립트 작성, Playwright를 이용한 화면 확인을 했습니다. 실제 API 키 발급과 배포는 사람이 합니다.
