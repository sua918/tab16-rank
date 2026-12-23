# SNS용 짧은 소개 글

<!-- 게시처: 본인 SNS 계정 한 곳(글자 수 제한이 있으면 posting-guide.md의 "짧게 줄일 때" 참고). 이미지는 저장소 deliverables/M1/screenshots/chrome-tabstrip-real.png. `{ }`는 올리기 전에 채운다. 이 주석 줄은 올릴 때 지운다. -->

```
16픽셀로 보는 내 브랜드 AI 추천 순위

브랜드 탭을 고정해 두면 파비콘 숫자와 탭 제목 한 줄(▲1 · 12위 · 12/20 주)로 이번 주 AI 추천 순위와 오르내림이 보이는 웹 서비스를 만들었습니다. 매주 사이트에 들어가 검색하지 않아도 탭 줄만 흘끗 보면 됩니다.

데이터는 GenRank.com API로 받습니다(AI 서비스 6곳에 매주 같은 질문을 해 답변에 나온 브랜드를 센 AI 추천 순위, 품질·판매 순위 아님). 서버가 순위를 받아 오면 브라우저가 16×16 canvas에 순위 숫자를 그리고, 상승은 빨강·하락은 파랑으로 칠합니다. 새 측정 주가 나오면 탭이 새로 고침 없이 스스로 바뀝니다.

써 보기: https://tab16-rank.vercel.app
시연 영상: https://youtu.be/SLg6RCFPeyA
저장소: https://github.com/sua918/tab16-rank
사용한 API: GenRank.com API v2 /runs, /entities/search, /entities/{slug}/history, /categories/{key}/rankings

GenRank.com 개발·영상 공모전 2027 개발 트랙 참가작. 협찬·광고 없음. 출처: GenRank.com. 코드와 글 초안에 Claude Code 사용.

#젠랭크 #GenRank
```
