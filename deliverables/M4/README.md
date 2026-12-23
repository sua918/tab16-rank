# 탭 16픽셀 순위표

브랜드 주소를 탭으로 열어 고정해 두면, 16×16 파비콘 숫자와 탭 제목 한 줄(`▲2 · 7위 · 12/20 주 · 브랜드`)로 그 브랜드의 이번 주 AI 추천 순위와 오르내림을 보여 주는 웹 서비스입니다. 출처: GenRank.com

GenRank.com 개발·영상 공모전 2027 개발 트랙 참가작입니다.

- 배포 주소: https://tab16-rank.vercel.app
- 시연 영상: https://youtu.be/SLg6RCFPeyA
- 코드: [`deliverables/M3/app`](deliverables/M3/app) (최신 앱. `deliverables/M1/app`은 첫 마일스톤 기록)
- 데이터: GenRank.com API v2. 순위는 GenRank.com이 AI 서비스에 매주 같은 질문을 하고 답변에 나온 브랜드를 세어 낸 AI 추천 순위이며, 품질 순위나 판매 순위가 아닙니다. 협찬·광고는 없습니다.

## 누가 언제 쓰는가

자기 브랜드의 AI 추천 순위가 궁금하지만 매주 사이트에 들어가 검색할 시간은 없는 1인 브랜드 운영자와 마케터가 대상입니다. 쓰는 순간은 업무 중 브라우저 탭 줄을 흘끗 볼 때입니다. 탭을 한 번 고정해 두면 그 뒤로는 아무 조작을 하지 않아도 파비콘 색과 숫자로 이번 주 순위가 보입니다.

## 화면에서 확인되는 기능

| 화면 | 확인되는 것 |
| --- | --- |
| 첫 화면 `/` | 서비스 한 줄 설명, 브랜드 입력 칸 하나. 입력하면 GenRank.com 검색 결과로 이동(일치하는 브랜드가 하나면 바로 브랜드 주소) |
| 브랜드 `/brand/<slug>` | 그 브랜드가 순위에 오른 카테고리 목록과 카테고리별 이번 주 순위 |
| 고정할 탭 `/brand/<slug>/<카테고리 key>` | 순위 숫자를 그린 16×16 캔버스 파비콘(상승 빨강, 하락 파랑, 변동 없음 회색), 탭 제목 `▲2 · 7위 · 12/20 주 · 브랜드` |
| 같은 탭 본문 | "이번 측정 주 7위로, 지난주 9위에서 2계단 올랐습니다. ○○, ○○을 추월했습니다. 바로 위 ○○과 지수 차이 5.0" 같은 순위 변동 요약, 근거 행(이번 주 순위·지난주 순위·추월함/추월당함), 최근 순위(최대 8주) |
| 같은 탭의 다음 행동 | "위·아래 브랜드 탭 2개 열기" 버튼(한 번 누르면 바로 위 브랜드, 한 번 더 누르면 바로 아래 브랜드의 탭이 새 탭으로 열림), 두 탭을 하나씩 여는 링크, 탭 고정 안내 한 줄 |
| 카테고리 `/category/<key>` | 카테고리 상위 10곳 |
| 데이터가 있는 모든 묶음 | 측정 주, GenRank.com 원본 페이지 링크(`https://www.genrank.com/{locale}/e/{slug}`), "출처: GenRank.com" |
| 오류 화면 | 결과 없음(404), 느린 응답(504), API 오류(502), 호출 한도(429)를 각각 다른 문구와 다시 시도 링크로 안내. 저장된 응답이 있으면 저장 응답과 사유를 표시 |

열어 둔 탭은 10분마다, 그리고 탭이 다시 보일 때 서버에 저장된 응답을 확인해, 새 측정 주가 나왔으면 새로 고침 없이 파비콘·제목·본문을 바꿉니다. 이 동작은 새 측정 주가 나와야 보이므로, 키 없이 확인하는 방법을 아래 "실행"에 적었습니다.

모든 페이지는 서버에서 HTML을 만들어 보내며(SSR), 페이지마다 제목, meta description, canonical, og:image(파비콘과 같은 순위 그림을 1200×630으로 그림)가 있고 `/robots.txt`는 전체 허용, `/sitemap.xml`은 열린 브랜드·카테고리 주소를 줍니다.

화면 예시(모의 데이터): [`deliverables/M3/screenshots/mobile-tab-coffee.png`](deliverables/M3/screenshots/mobile-tab-coffee.png). 실제 API로 연 화면: [`deliverables/M1/screenshots/real-evernote.png`](deliverables/M1/screenshots/real-evernote.png), 실제 Chrome 탭 줄: [`deliverables/M1/screenshots/chrome-tabstrip-real.png`](deliverables/M1/screenshots/chrome-tabstrip-real.png).

## 실행

Node.js 22.9 이상이 필요합니다(배포 설정은 24.x). 설치할 npm 의존성은 없습니다.

```bash
cd deliverables/M3/app

# 1) 키 없이 확인: 모의 GenRank API와 앱을 함께 실행
npm run demo            # http://localhost:3016
# 탭을 열어 둔 채 http://127.0.0.1:4016/__mock?week=2026-12-20 을 열면
# 새 측정 주가 끝난 것처럼 바뀌고, 열린 탭의 파비콘과 제목이 새로 고침 없이 바뀝니다.

# 2) 실제 API로 실행
cp .env.example .env    # GENRANK_API_KEY 값을 채웁니다(.env는 .gitignore 대상)
npm start               # http://localhost:3016

# 3) 자동 확인(모의 API·모의 KV, 실제 API 호출 없음)
npm run verify
```

API 키는 https://www.genrank.com/api-key 에서 발급합니다. 키는 서버에서만 읽고 브라우저로 보내지 않습니다. 실제 키로 여는 예시 주소는 `/brand/에버노트/software-productivity-notes`, `/brand/notion-2`, `/category/software-productivity-notes`입니다. 영어 색인은 주소 끝에 `?lang=en`을 붙입니다.

배포(Vercel): 저장소를 Import하고 Root Directory를 `deliverables/M3/app`, Framework Preset을 `Other`로 지정합니다. Storage에서 Upstash Redis를 연결하고(`KV_REST_API_URL`, `KV_REST_API_TOKEN`), Environment Variables에 `GENRANK_API_KEY`, `PUBLIC_BASE_URL`을 넣은 뒤 Deploy합니다. 자세한 내용은 [`deliverables/M3/app/README.md`](deliverables/M3/app/README.md)에 있습니다.

## 사용한 GenRank.com API 경로

API 문서: https://www.genrank.com/api/v2/docs.md (API 2.12.1 기준). 기본 주소 `https://www.genrank.com/api/v2`, 인증 `Authorization: Bearer <키>`, 모든 요청에 `language=ko`(또는 `en`).

| 경로 | 파라미터 | 쓰는 곳 |
| --- | --- | --- |
| `GET /runs` | `weeks=4` | 새 측정 주가 끝났는지 확인(`runs[].status`가 `completed`인 최근 `week_start`) |
| `GET /entities/search` | `q=<입력>&limit=8` | 첫 화면 브랜드 입력 |
| `GET /entities/{slug}/history` | `weeks=8&categories=30` | 브랜드 주소의 카테고리 목록, 탭의 최근 8주 순위 |
| `GET /categories/{key}/rankings` | `week=<측정 주>&offset=<위>&limit=<범위>` | 탭의 이번 주 주변 순위, 추월·밀림, 바로 위·아래 지수 차이 |
| `GET /categories/{key}/rankings` | `limit=10` | 카테고리 주소의 상위 10곳 |

받은 응답은 KV(Upstash Redis, 없으면 로컬 파일)에 저장해 다시 씁니다. `/runs`는 15분에 한 번(일요일 KST는 60분에 한 번)만 확인하고, 새 측정 주가 `completed`가 된 뒤에만 다시 받습니다. 지수 차이는 같은 카테고리·같은 주의 `score`끼리만 뺍니다(API 문서 Conventions). GenRank.com 웹페이지는 자동 수집하지 않습니다.

## 사용한 AI 도구와 사용 범위

| 도구 | 쓴 곳 |
| --- | --- |
| Claude Code (Anthropic), 모델 Claude Fable 5.2, Claude Opus 5.5 | M1(`deliverables/M1/app`): 코드 전체(SSR 서버, 캔버스 파비콘, API 호출부), 모의 응답, 모의 서버, 검증 스크립트, README·SUMMARY |
| Claude Code (Anthropic), 모델 Claude Opus 5.5 | M3(`deliverables/M3/app`): 코드 변경 전체(KV 저장·자동 갱신, 순위 변동 분석, 화면·문구, og:image, 브라우저 스크립트), 모의 서버 확장, 자동 확인 스크립트, README·SUMMARY. M4: 이 README, 키 검사 설정(`deliverables/M4/gitleaks.toml`), 제출 문서 |
| Claude Code + Playwright | 화면 확인과 스크린샷 촬영(`deliverables/*/screenshots/`) |
| Context7 (Claude Code에서 호출) | Upstash REST API 형식과 Vercel 함수 설정의 공식 문서 조회 |

사람이 한 일: GenRank.com API 키 발급, 실제 키 파일 저장, 배포, GitHub 공개 전환, 대회 사이트 제출. 작품 기획 단계의 도구 사용은 [`deliverables/M4/SUMMARY.md`](deliverables/M4/SUMMARY.md)에 따로 적습니다.

## 외부 자료의 출처와 사용 범위

| 종류 | 내용 |
| --- | --- |
| 외부 코드 | 없음. npm 의존성이 0개이고 Node.js 내장 모듈만 씁니다. PNG 인코딩(`lib/og.mjs`)도 직접 작성했습니다. |
| 글꼴 | 글꼴 파일을 넣거나 내려받지 않습니다. CSS에 사용자 기기의 글꼴 이름만 적었습니다(Pretendard, Apple SD Gothic Neo, Malgun Gothic, ui-monospace, Cascadia Mono, Consolas, D2Coding, 파비콘은 Arial). og:image의 숫자는 코드에 적은 픽셀 비트맵입니다. |
| 그림·아이콘 | 없음. 파비콘과 og:image는 순위 값으로 코드가 그립니다. |
| 데이터 | GenRank.com API 응답(출처: GenRank.com). 모의 데이터(`fixtures/mock/`)는 API 문서 형식에 맞춘 가상의 값이며 화면에 "모의 데이터"로 표시됩니다. |
| 참고 문서 | GenRank.com API v2 문서(https://www.genrank.com/api/v2/docs.md), Upstash Redis REST API 문서(https://upstash.com/docs/redis/features/restapi), Vercel 함수 설정 문서 |

## API 키 관리

키는 환경 변수 `GENRANK_API_KEY`로만 읽습니다. `.env`는 `.gitignore` 대상이고 저장소에는 값이 빈 `.env.example`만 있습니다. 커밋 이력 전체를 gitleaks 8.30.1로 검사한 결과는 [`deliverables/M4/SUMMARY.md`](deliverables/M4/SUMMARY.md)에 있습니다.
