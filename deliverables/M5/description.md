# 영상 제목과 설명란 문구

YouTube에 시연 영상을 올릴 때 그대로 붙여 넣는 문구입니다. `{ }`는 올리기 전에 채웁니다. 배포 주소와 공개 저장소 주소는 2026-12-23에 채웠습니다. 시연 영상은 2026-12-23에 https://youtu.be/SLg6RCFPeyA 로 올렸습니다(공개, 74초). 제목은 `deliverables/M6/upload.md`의 3번 후보를 썼습니다.

## 제목

탭 줄만 봐도 이번 주 AI 추천 순위가 보인다 | 탭 16픽셀 순위표 (GenRank.com API)

## 설명란

```
브랜드 주소를 탭으로 고정해 두면, 파비콘 숫자와 탭 제목만으로 그 브랜드의 이번 주 AI 추천 순위와 오르내림이 보입니다. 새 측정 주가 나오면 열어 둔 탭이 새로 고침 없이 스스로 바뀝니다.
GenRank.com 개발·영상 공모전 2027 개발 트랙 출품작의 시연 영상입니다.

▶ 써 보기: https://tab16-rank.vercel.app
▶ 저장소: https://github.com/sua918/tab16-rank
▶ 영상에 나온 GenRank.com 페이지: https://www.genrank.com/ko-kr/e/에버노트

[어떻게 만들었나]
GenRank.com API(https://www.genrank.com/api/v2)로 브랜드의 이번 주·지난주 순위와 주변 순위를 받아, 서버가 탭 제목과 본문(추월한 브랜드, 바로 위·아래와의 지수 차이)을 만들고 브라우저가 16×16 파비콘을 그립니다.
사용한 API 경로: GET /runs, GET /entities/search, GET /entities/{slug}/history, GET /categories/{key}/rankings
받은 응답은 저장해 두고, 새 측정 주가 완료되면 다시 받아 갱신합니다.

[순위에 대해]
영상의 순위는 GenRank.com이 AI 서비스 6곳(ChatGPT, 네이버 AI 브리핑, 네이버 AI탭, Claude, Gemini, 구글 AI 개요)에 매주 같은 질문을 하고 답변에 나온 브랜드를 세어 낸 AI 추천 순위입니다. 품질 순위나 판매 순위가 아닙니다.
영상의 에버노트는 예시 브랜드이며, 해당 브랜드와 관련이 없고 협찬·광고를 받지 않았습니다. GenRank.com이 특정 브랜드를 보증한다는 뜻이 아닙니다.

출처: GenRank.com
측정 주: {영상에 나온 측정 주, 예: 2026-12-20, 2026-12-27}

[AI 도구 사용 범위]
- Claude Code(Anthropic, 모델 Claude Fable 5.2, Claude Opus 5.5): 서비스 코드 작성, 모의 데이터·검증 스크립트 작성, 화면 확인(Playwright), README와 이 영상의 대본 초안 작성
- 촬영, 목소리 녹음, 편집은 직접 했습니다. 합성 음성·AI 생성 영상은 쓰지 않았습니다. {편집 도구 이름}
- 자세한 사용 범위: 저장소 README의 "사용한 AI 도구와 사용 범위"

[외부 자료]
- 데이터: GenRank.com API (이용 조건: https://www.genrank.com/terms#data-license)
- {배경 음악을 넣었다면 곡명·출처·라이선스, 없으면 이 줄 삭제}

#젠랭크 #GenRank
```

## 올리기 전 확인

| 확인 | 방법 |
| --- | --- |
| 공개 범위 | YouTube 공개 범위를 "공개"로 둡니다(일부 공개·비공개는 예선 기준 미충족). |
| 배포 주소 | https://tab16-rank.vercel.app 이 시크릿 창에서 열리는지 확인합니다. |
| 저장소 | https://github.com/sua918/tab16-rank 이 로그아웃 상태에서 열리는지 확인합니다. |
| GenRank.com 페이지 주소 | 영상에 다른 브랜드를 썼다면 그 브랜드의 `https://www.genrank.com/ko-kr/e/{slug}`로 바꿉니다. |
| 측정 주 | 영상에 나온 측정 주를 적습니다. |
| 편집 도구 | 쓴 도구 이름을 적습니다. 편집 도구의 AI 기능(자동 자막, 음성 보정 등)을 썼다면 그 기능도 적습니다. |
