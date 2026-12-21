# 탭 16픽셀 순위표 (M1 데모)

브랜드 주소를 탭으로 고정해 두면 파비콘과 탭 제목만으로 이번 주 AI 추천 순위와 오르내림이 보입니다. 출처: GenRank.com

`/brand/브랜드/카테고리` 주소를 열면 서버가 환경 변수의 API 키로 GenRank API를 호출해 이번 측정 주 순위를 받고, 서버에 저장해 둔 지난 측정 주 응답과 비교합니다. 탭 제목은 `▲2 · 7위 · 2026-W51` 형식으로 SSR하고, 파비콘은 브라우저 캔버스로 16×16에 순위 숫자와 상승(빨강)·하락(파랑) 색을 그립니다.

## 실행

Node.js 20.12 이상이 필요하고, 설치할 의존성은 없습니다.

키 없이 모의 데이터로 확인하려면 다음을 실행합니다. 모의 GenRank 서버와 앱 서버가 함께 실행되고, 화면에 모의 데이터라고 표시됩니다.

```
npm run demo
```

실제 API로 실행하려면 `.env.example`을 `.env`로 복사해 값을 채운 뒤 실행합니다. `.env`는 `.gitignore` 대상입니다.

```
npm start
```

완료 기준 자동 확인은 `npm run verify`입니다.

## 사용하는 GenRank API 경로

M1 시점에는 GenRank API 문서를 열지 못해(genrank.com이 HTTP 429 반환) 정확한 경로를 확인하지 못했습니다. 그래서 경로를 코드에 적지 않고 환경 변수로 받습니다.

| 환경 변수 | 용도 |
| --- | --- |
| `GENRANK_API_KEY` | API 키. 서버에서만 읽습니다. |
| `GENRANK_API_BASE` | API 호스트 주소 (확인 필요) |
| `GENRANK_RANK_PATH` | 브랜드·카테고리 주간 순위 경로. `{brand}`, `{category}` 자리를 넣습니다. (확인 필요) |
| `GENRANK_FIELD_*` | 응답 JSON에서 순위·측정 주·지수·원본 주소·브랜드 이름을 읽을 필드 경로 |
| `GENRANK_PAGE_URL_TEMPLATE` | 원본 GenRank.com 페이지 주소 형식 (확인 필요) |

모의 서버의 경로(`/mock/brands/{brand}/categories/{category}/weekly`)와 응답 형식은 데모용으로 임의로 정한 것이며 GenRank의 실제 API가 아닙니다.

## 구조

- `server.mjs` 라우팅과 오류 안내
- `lib/genrank.mjs` API 호출, 캐시, 실패 시 저장된 응답 사용
- `lib/store.mjs` 측정 주별 응답 저장(`data/store/`, 최근 12주)
- `lib/render.mjs` SSR HTML
- `public/tab.js` 캔버스 파비콘 (브라우저로 나가는 유일한 스크립트)
- `scripts/mock-upstream.mjs`, `fixtures/mock/` 모의 GenRank 서버와 예시 응답
- `scripts/demo.mjs`, `scripts/verify.mjs` 데모 실행과 자동 확인

화면 스크래핑은 사용하지 않습니다.
