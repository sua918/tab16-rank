# YouTube 업로드 묶음

`deliverables/M5/description.md`를 바탕으로 실제 배포 주소·저장소와 이번 영상의 제작 방식에 맞춰 고쳤습니다. 업로드는 사용자가 합니다. 영상·썸네일 파일은 render.mjs `--publish` 폴더의 `tab16-demo.mp4`, `tab16-thumbnail.png`입니다.

2026-12-23 업로드: https://youtu.be/SLg6RCFPeyA (공개, 74초). 제목은 아래 3번 후보를 썼습니다.

## 제목 후보

1. 탭 줄만 봐도 이번 주 AI 추천 순위가 보인다 | 탭 16픽셀 순위표 (GenRank.com API)
2. 16픽셀 파비콘이 우리 브랜드의 AI 추천 순위가 됩니다 | 탭 16픽셀 순위표
3. 브랜드 탭을 고정해 두면 매주 AI 추천 순위가 스스로 바뀝니다 | GenRank.com API 시연

1번을 권합니다. 검색될 말(AI 추천 순위, GenRank.com API)과 작품 이름이 모두 들어 있습니다.

## 설명란

```
브랜드 주소를 탭으로 고정해 두면, 파비콘 숫자와 탭 제목만으로 그 브랜드의 이번 주 AI 추천 순위와 오르내림이 보입니다. 새 측정 주가 나오면 열어 둔 탭이 새로 고침 없이 스스로 바뀝니다.
GenRank.com 개발·영상 공모전 2027 개발 트랙 출품작의 시연 영상입니다.

▶ 써 보기: https://tab16-rank.vercel.app
▶ 저장소: https://github.com/sua918/tab16-rank
▶ 영상에 나온 브랜드의 GenRank.com 페이지: https://www.genrank.com/ko-kr/e/에버노트

[영상 순서]
0:00 탭 16픽셀이 AI 추천 순위로 바뀌는 순간, 브랜드 탭 만들고 고정하기
0:26 변동 근거(추월한 브랜드, 지수 차이, 측정 주와 출처)
0:38 위·아래 브랜드도 탭으로 고정
0:50 새 측정 주 자동 갱신(모의 데이터 재현)
1:02 휴대폰과 링크 미리보기

[어떻게 만들었나]
GenRank.com API(https://www.genrank.com/api/v2)로 브랜드의 이번 주·지난주 순위와 주변 순위를 받아, 서버가 탭 제목과 본문(추월한 브랜드, 바로 위·아래와의 지수 차이)을 만들고 브라우저가 16×16 파비콘을 그립니다.
사용한 API 경로: GET /runs, GET /entities/search, GET /entities/{slug}/history, GET /categories/{key}/rankings
받은 응답은 저장해 두고, 새 측정 주가 완료되면 다시 받아 갱신합니다.

[순위에 대해]
영상의 순위는 GenRank.com이 AI 서비스 6곳(ChatGPT, 네이버 AI 브리핑, 네이버 AI탭, Claude, Gemini, 구글 AI 개요)에 매주 같은 질문을 하고 답변에 나온 브랜드를 세어 낸 AI 추천 순위입니다. 품질 순위나 판매 순위가 아닙니다.
영상의 에버노트는 예시 브랜드이며, 해당 브랜드와 관련이 없고 협찬·광고를 받지 않았습니다. GenRank.com이 특정 브랜드를 보증한다는 뜻이 아닙니다.
새 측정 주에 탭이 스스로 바뀌는 장면은 실제 전환을 기다릴 수 없어 로컬 모의 데이터(가상의 브랜드)로 재현했고, 영상에 "모의 데이터로 재현한 장면(로컬 실행)"이라고 표시했습니다. 실제 서비스에서는 측정 주가 확정된 뒤 최대 약 25분(일요일 약 70분) 안에 바뀝니다.

출처: GenRank.com
측정 주: 2026-12-20

[AI 도구 사용 범위]
- Claude Code(Anthropic, 모델 Claude Fable 5.2, Claude Opus 5.5): 서비스 코드 작성, 모의 데이터·검증 스크립트 작성, 화면 확인(Playwright), README와 대본 초안 작성
- 이 시연 영상: Claude Code(Claude Opus 5.5)가 잘 만든 제품 시연 영상 조사, 스토리보드와 자막 문구, 녹화·편집 스크립트를 작성했습니다. 화면은 실제 Chrome에서 배포 주소를 직접 조작해 녹화했고(스크립트로 조작), 편집은 ffmpeg로 했습니다. 합성 음성·AI 진행자·AI 생성 영상은 쓰지 않았습니다.
- 자세한 사용 범위: 저장소 README의 "사용한 AI 도구와 사용 범위"

[외부 자료]
- 데이터: GenRank.com API (이용 조건: https://www.genrank.com/terms#data-license)
- 서체: Pretendard (SIL Open Font License 1.1, https://github.com/orioncactus/pretendard)
- 배경음·효과음: 외부 음원 없이 코드로 합성했습니다(저장소 deliverables/M6/pipeline/lib/audio.mjs).

#젠랭크 #GenRank
```

영상 순서의 시각은 최종 렌더(74초) 기준입니다. YouTube 챕터 조건(0:00 시작, 3개 이상, 각 10초 이상)에 맞췄습니다. 다시 녹화하면 `render.json`의 장 라벨 시각에 맞춰 고칩니다.

## 태그

젠랭크, GenRank, GenRank.com, GenRank API, AI 추천 순위, 탭 16픽셀 순위표, 파비콘, 브라우저 탭, 탭 고정, 크롬 탭, 브랜드 모니터링, 마케터 도구, 개발 공모전, 시연 영상

## 올리기 전 확인

| 확인 | 방법 |
| --- | --- |
| 공개 범위 | YouTube 공개 범위를 "공개"로 둡니다(일부 공개·비공개는 예선 기준 미충족). |
| 배포 주소·저장소 | 로그아웃 상태(시크릿 창)에서 두 주소가 열리는지 확인합니다. |
| 측정 주 | 영상에 나온 측정 주(2026-12-20)와 설명란이 같은지 확인합니다. 다시 녹화했다면 그 주로 고칩니다. |
| 썸네일 | `tab16-thumbnail.png`(1280x720)를 맞춤 썸네일로 올립니다. 맞춤 썸네일은 YouTube 계정 인증이 필요할 수 있습니다. |
| AI 도구 사용 범위 | 저장소 README의 AI 도구 항목에 시연 영상 제작(M6) 내용이 있는지 확인합니다. 없으면 위 설명란 문장을 README에도 적습니다. |
