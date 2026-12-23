# 시연 영상 레퍼런스 조사

M6 시연 영상(탭 16픽셀 순위표)을 만들기 전에, 세상에서 시연 영상을 잘 만드는 팀의 영상과 제작 가이드를 조사했습니다. 작성일 2026-12-23.

사용자 정정에 따라 이 대회 참가작·저장소·예선 심사평은 보지 않았습니다. 다른 사람의 영상은 보기·분석만 했고, 내려받아 저장소에 넣거나 재사용하지 않았습니다.

## 조사 방법

- 회사 사이트가 직접 제공하는 영상 파일 14개는 `research/analyze-video.mjs`로 ffmpeg 스트리밍만 해서 측정했습니다. 길이, 해상도, 프레임레이트, 컷 시각(장면 변화 0.3 기준), 음량(EBU R128 통합 음량·true peak·무음 구간), 1초 간격 접촉 시트, 첫 3초(0.25초 간격) 프레임을 봤습니다. 파일은 저장하지 않았고, 접촉 시트는 저장소 밖 임시 폴더에서만 보고 삭제했습니다.
- YouTube에만 있는 영상은 자동 재생·캡처가 YouTube 약관에 맞지 않아 하지 않았습니다. 공개된 길이·조회수·설명과 수상·제작사 페이지의 설명으로만 정리했고, 아래 표에서 "공개 정보"로 구분했습니다.
- 컷 수는 하드 컷만 셉니다. 페이드·모핑 전환과 카메라 이동은 컷으로 잡히지 않습니다.

## 측정한 사례

| # | 영상 | 길이·형식 | 첫 3초 | 컷·확대 | 글자·자막 | 소리 | 마무리 | 왜 잘 만들었나 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Arc Max "Tidy Tab Titles" 기능 루프 ([arc.net/max](https://web.archive.org/web/20231101013751/https://arc.net/max), [영상](https://web.archive.org/web/20231010013453id_/https://arc.net/max/tidytabs.mp4)) | 24.6초, 720x630, 43fps | 첫 프레임부터 커서가 탭을 고정 영역으로 끄는 중 | 컷 0. 확대 대신 처음부터 사이드바(탭 목록)만 잘라 사진 배경 위에 띄움 | 없음. 탭 제목이 "Oaxaca: Monte Alban…"에서 "Monte Alban Tour"로 줄어드는 변화 자체가 메시지 | 무음 | 같은 동작을 탭 4개에 반복하는 루프 | 작은 탭 제목 변화를 보이게 하려고 관련 UI만 크게 남겼고, 같은 동작을 네 번 반복해 규칙을 저절로 익히게 함 |
| 2 | Screen Studio 홈 히어로 ([screen.studio](https://screen.studio/), [영상](https://screen.studio/videos/hero/hero-demo.mp4)) | 6.3초, 1280x720, 60fps | 0.25~0.5초 만에 커서 쪽으로 약 2배 확대 | 컷 0. 클릭 지점 기준 자동 확대, 커서를 따라 패닝, 모션 블러 | 하단 어두운 둥근 자막 알약, 말하는 단어만 강조 | 무음 | 루프 | 확대가 다음에 볼 곳을 정해 줘서 작은 UI도 읽힘. 큰 커서와 부드러운 이동으로 사람이 쓰는 느낌 |
| 3 | Screen Studio 자동 확대 루프 ([영상](https://screen.studio/landing/media/v-classic-zoom.mp4)) | 4.65초, 1920x1080, 60fps | 요금표 페이지에서 커서가 슬라이더를 끄는 중 | 컷 0. 슬라이더 쪽 약 2배 확대 후 4초에 배경화면 위 창 전체로 축소 | 없음 | 무음 | 넓은 화면으로 끝 | 가까이(조작) → 멀리(맥락)의 순서가 분명함 |
| 4 | Raycast 기능 루프 4편 ([클립보드](https://misc-assets.raycast.com/x-onboarding/clipboard-history.mp4), [앱 실행](https://misc-assets.raycast.com/x-onboarding/app-launcher.mp4), [파일 검색](https://misc-assets.raycast.com/x-onboarding/file-search.mp4), [스니펫](https://misc-assets.raycast.com/x-onboarding/snippets.mp4)) | 14.8~28.1초, 1280x720, 60fps | 첫 프레임에 창이 떠 있고 바로 입력 시작 | 컷 0. 회색 그라데이션 배경 위 창, 키보드로 고른 항목 쪽 1.6~2배 확대 후 넓게 복귀 | 없음, 커서도 없음 | 무음 | 시작 화면 = 끝 화면(루프) | 기능 하나에 영상 하나. 넓게(위치) → 가까이(읽기) → 넓게의 리듬이 일정함 |
| 5 | Linear Mobile 출시 영상 ([영상](https://static.linear.app/assets/mobile/linear-mobile-release-DA08DE64-392A-438E-9EE7-B9C04E30287B.mp4), [YouTube](https://youtu.be/xZJZJ7G0J8Y)) | 54.6초, 2880x2160(4:3), 29.97fps | 실제 손과 실제 휴대폰 실사, 첫 1.5초 무음 | 첫 24.5초 한 테이크, 이후 3~6초 근접 컷 4개 | 자막 없음 | 음악만, -25.8 LUFS(작게) | 49~54.6초 검은 엔딩 카드: 제품명, 한 줄, QR·주소 | 실제 사용 순간을 끊지 않고 보여 믿음을 줌. 엔딩 카드에 정보 3개만 |
| 6 | Linear changelog "Loops" ([changelog](https://linear.app/changelog), [영상](https://webassets.linear.app/files/ornj730p/production/80f59b063433c661b3aeae3f613f0cf2a58d3a35.mp4)) | 28.5초, 1920x1080, 60fps | 다이얼 위 트리거 이름(ISSUE IS ASSIGNED…)이 약 1초마다 바뀜 | 컷 0. 카메라가 빛나는 호를 따라 이동(모션 블러·심도) | 고정폭 대문자 라벨 → 20초 "Loops" → 22~24초 한 줄 설명 → 26초 로고 | 음악·효과음, -18.7 LUFS, 끝 1.1초 무음 | 제품명 + 한 줄 + 로고 | 개념(트리거 → 동작)을 글자 리듬으로 전달. 라벨 1초에 하나 |
| 7 | Linear changelog "Coding sessions" ([영상](https://webassets.linear.app/files/ornj730p/production/3922f252288414570e31823dbfc947723a2e59a2.mp4)) | 17.2초, 1920x1440, 30fps | 어두운 바탕에 기울어진 설정 카드(Web app, Agent, Runtime version) | 컷 0. 3D로 기울인 UI 카드 사이를 카메라가 지나감 | 12초 한 줄 문장("The right environment for every session.") → 15초 로고 | 소리 있음, -22.5 LUFS | 한 줄 + 로고 | 실제 화면 대신 핵심 값만 크게 다시 그려 3초 안에 읽힘 |
| 8 | Vercel "v0.dev → v0.app" ([블로그](https://vercel.com/blog/v0-app), [영상](https://assets.vercel.com/video/upload/contentful/video/e5382hct74si/4pyAPvwCvPMbDHGpOR5sQp/a05d0ec6cbfe7843a482ea4ada990643/Vercel-v0Agent.mp4)) | 61.0초, 1920x1080, 60fps | 주소 "v0.dev"가 타자 효과로 "v0.app"으로 바뀜(바뀐 점이 곧 훅) | 하드 컷 2개, 나머지는 페이드·모핑. "Search / Design / Debug / Plan / Integrate" 한 단어 장 제목(약 1초)과 크게 다시 그린 UI가 번갈아 나옴 | 굵은 산세리프, 검은 바탕, 채팅 말풍선을 화면 폭 1/3 크기로 키움 | 음악 중심, -14.3 LUFS | "The app for [designers…everyone]" 알약 단어 교체 → "Try it today at v0.app" → 로고 | 기능 다섯 개를 장 제목으로 나눠 61초에도 길을 잃지 않음. UI를 실제 크기가 아니라 읽히는 크기로 보여 줌 |
| 9 | Dia 홈 히어로 ([diabrowser.com](https://www.diabrowser.com/), [영상](https://stream.mux.com/Vdu02neWwsBnrwmq7RyKBqkSmk7n01jZi5yKV6ODZS8oo/highest.mp4)) | 22.6초, 3588x2160, 약 19fps | 화상 회의 창이 떠 있는 실제 데스크톱 | 컷 1(2.88초). 이후 확대 없이 실제 속도로 AI 패널이 회의 요약 문서를 만듦 | 화면 속 UI 글자만 | 무음 | 완성된 요약 문서 | "회의 중에 묻는다"는 사용 순간이 구체적이라 기능 설명 없이도 이해됨 |
| 10 | Notion AI "Notion Agent" ([notion.com/product/ai](https://www.notion.com/product/ai), [영상](https://videos.ctfassets.net/spoqsaf9291f/3nTMdmF9kq05ONiAsgKrKg/bd1249b82497451380b339761f977994/AI_Page_Notion_Agent_v003__1_.mp4)) | 10.7초, 1440x900, 30fps | 노란 배경 위 창에 요청 문장을 입력하는 중 | 컷 0. 입력(0~2초) → 결과 대시보드 생성(3~10초) | 화면 속 UI 글자만 | 무음 | 완성된 결과 | 입력과 결과를 한 테이크에 담아 원인과 결과가 끊기지 않음 |
| 11 | Apple macOS 기능 하이라이트 ([apple.com/os/macos](https://www.apple.com/os/macos/), [영상](https://www.apple.com/105/media/us/os/shared/2026/ddee26e5-ed05-4bf5-a59a-69f6cd265e29/anim/highlights-reframe/large_2x.mp4)) | 4.5초, 2520x1360, 30fps | 사진 한 장과 노란 "Reframe" 버튼 | 컷 0 | 버튼 글자 하나 | 무음 | 루프 | 기능 하나를 4.5초에 끝냄. 웹페이지 카드 옆에서 반복 재생되는 길이 |

## 공개 정보로 정리한 사례

| # | 영상 | 근거 | 길이 | 왜 잘 만들었나(공개 설명 기준) |
| --- | --- | --- | --- | --- |
| 12 | tl;dv for Google Meet ([YouTube](https://youtu.be/etLHPhLy8Q0)) | Product Hunt Golden Kitty 수상([발표](https://www.producthunt.com/stories/announcing-the-2020-golden-kitty-award-winners), 영상 제목 표기 "Product Hunt Marketing Video of the Year 2021") | 1:39 | 데모 영상 부문 수상작 중 이 작품처럼 브라우저(Chrome 확장) 안에서 동작하는 도구. 장면 분석은 하지 않음 |
| 13 | Introducing Clay ([YouTube](https://youtu.be/sjRKMbmeXnw)) | Golden Kitty 2022 "Best Product Demo Video", [Tella 분석](https://www.tella.com/best-product-videos/clay) | 1:30 | Product Hunt가 데모 영상 모범으로 꼽은 구성(훅 → 문제 → 사용 → 결과 → 행동 유도) |
| 14 | Slack "So Yeah, We Tried Slack…" ([YouTube](https://youtu.be/B6zVzWU95Sw), [제작사](https://sandwich.co/clients/slack)) | Sandwich(Adam Lisagor) 제작, 2:20판 약 148만 회, [1:00판](https://youtu.be/WdXgjIwA-mw) 약 358만 회 | 2:20 | 제작사 설명 기준, 기능 목록 대신 실제 팀이 쓰는 장면으로 구성. 같은 내용의 짧은 판이 더 많이 보임 |
| 15 | Arc Max 발표 중 Tidy Tab Titles 구간 ([YouTube 9:29~10:41](https://youtu.be/y7koAGLf0EE?t=569)) | The Browser Company 공식 이벤트 | 약 1:12 | 탭 제목이 바뀌는 기능을 실제 탭 줄 근접 화면으로 설명. 1번과 같은 기능 |
| 16 | DoorDash, YC 2013 Demo Day ([YouTube](https://youtu.be/YNAOXokK--o)) | YC 공식 채널 | 2:40 | 데모데이 발표의 기준 사례로 자주 인용되는 영상. 장면 분석은 하지 않았고, YC 가이드(짧은 문장, 큰 글씨)를 대신 참고 |
| 17 | TreeHacks 2024 대상 Baymax ([YouTube](https://youtu.be/2GzmR5QzHCY)) | 해커톤 대상 | 1:48 | 해커톤 우승 데모의 길이 기준(2분 안쪽). 장면 분석은 하지 않음 |
| 18 | Mochi Chrome 확장 ([YouTube](https://youtu.be/fi8BRWbYpqA), [Devpost](https://devpost.com/software/mochi-6i7vuk)) | Google Chrome Built-in AI Challenge 수상 | 2:50 | 브라우저 도구 데모로 수상한 사례. 장면 분석은 하지 않음 |
| 19 | Gemini 데모 ([YouTube](https://youtu.be/UIZAiXYceBI)) | 반면교사: 실제 속도·입력과 다르게 편집했다는 보도 | 확인 안 함 | 시연을 실제보다 빠르고 매끄럽게 편집하면 신뢰를 잃음. 재현 장면은 화면에 밝혀야 함 |

그 밖에 길이·조회수만 확인한 영상: Dia "Never Explain Yourself Again"([1:18](https://youtu.be/YVOw0TAO9ok)), Raycast for Windows([0:53](https://youtu.be/QTcUR5BjN2M)), Introducing the new Linear([0:54](https://youtu.be/cqUgMrqNsog)), Notion Calendar([1:20](https://youtu.be/C4Q2ezioTUM)), Figma Slides([1:35](https://youtu.be/p-B--SGq_ZQ)), Stripe Sessions 2024 recap([1:51](https://youtu.be/TPCh7oxG1f4)), Apple Safari 프로필 안내([2:03](https://youtu.be/J6yMMzIK5wE)), Devin([1:50](https://youtu.be/fjHtjT7GO1c)), Screen Studio 4.0([1:23](https://youtu.be/MxAa8g8qFz4)), Rooms.xyz(Tella 2023 1위, [1:26](https://youtu.be/MWbWmXoRHm0)).

## 제작 가이드

| 출처 | 요점 |
| --- | --- |
| [Devpost, 해커톤 데모 영상](https://info.devpost.com/blog/6-tips-for-making-a-hackathon-demo-video) | 약 3분 이내, 첫 10초 안에 앱 화면, 첫 30초 안에 문제 |
| [YC, Demo Day 발표 가이드](https://www.ycombinator.com/blog/guide-to-demo-day-pitches/) | 문장은 짧게(7단어 이하), 화면 글씨는 크게 |
| [Product Hunt, 데모 영상 5가지 팁](https://producthunt.com/stories/5-pro-tips-for-making-a-great-product-demo-video) | 훅 → 문제 → 사용 장면 → 팁 → 행동 유도 |
| Screen Studio 문서([auto-zoom](https://screen.studio/guide/auto-zoom), [cursor](https://screen.studio/guide/cursor), [animations](https://screen.studio/guide/animations), [export](https://screen.studio/guide/explanation-of-export-settings)) | 클릭 기준 자동 확대, 커서 부드럽게(Smooth/Medium/Rapid), 모션 블러, 4K·60fps 내보내기 |
| [Arcade 2026 벤치마크](https://www.arcade.software/post/2026-arcade-benchmarks) | 단계 라벨은 26~59자일 때 반응이 가장 좋음 |
| [Wistia, 영상 길이](https://wistia.com/blog/optimal-video-length) | 1분 미만 영상의 참여율이 가장 높음(약 52%) |
| [Vidyard 2025 벤치마크](https://www.vidyard.com/business-video-benchmarks/) | 1분 미만 영상 완주율 약 65% |
| [Verizon Media×Publicis 설문 기사](https://www.nexttv.com/news/mobile-videos-often-watched-without-audio-study-finds) | 모바일 시청자 92%가 소리 없이 시청, 80%는 자막이 있으면 끝까지 볼 가능성이 높다고 답함 |

## 공통 규칙(체크리스트)

1. 첫 프레임부터 제품이 움직인다. 로고·인사·제목 카드로 시작하지 않는다(1, 2, 4, 5, 8).
2. 작은 UI는 관련 부분만 남기거나 1.6~2배(필요하면 3배) 확대한다. 변화가 일어나기 0.3~0.5초 전에 확대를 시작한다(1, 2, 3, 4).
3. 넓게(위치) → 가까이(읽기) → 넓게(맥락)의 리듬을 지킨다(3, 4).
4. 실제 사용 흐름은 한 테이크처럼 끊지 않고, 강조는 근접 컷으로 따로 준다(5, 9, 10).
5. 장 구분은 한 단어 제목이나 짧은 라벨로, 1초에 하나 이하(6, 8).
6. 자막은 소리 없이도 이해되게, 짧은 문장, 큰 글씨, 하단 알약(2, 가이드).
7. 소리는 음악 한 줄과 클릭 정도로 절제한다. 측정한 영상의 음량은 -25.8 ~ -14.3 LUFS(5, 6, 7, 8).
8. 엔딩 카드는 정보 3개 이하: 제품명, 한 줄, 주소(5, 6, 8).
9. 길이는 1분 안팎. 기능이 많으면 장으로 나눈다(8, 가이드).
10. 재현·연출 장면은 숨기지 않는다(19).

## 기준작

이 작품의 핵심은 16픽셀 파비콘과 탭 제목이 순위로 바뀌는 작은 변화입니다. 그래서 아래 세 편을 기준으로 정했습니다.

1. Arc Max "Tidy Tab Titles"(1번): 같은 대상(고정 탭의 제목이 저절로 바뀜)을 다룹니다. 탭 줄만 크게 남기고, 바뀌는 순간을 여러 번 보여 규칙을 익히게 하는 방식을 탭 줄 근접 컷에 씁니다.
2. Screen Studio(2, 3번): 클릭·변화 지점으로 0.3~0.5초 먼저 확대하고 커서를 따라가며, 큰 커서와 하단 자막 알약을 씁니다. 녹화 타임라인의 클릭·변화 시각으로 확대를 자동 계산해 같은 언어를 재현합니다.
3. Linear Mobile(5번)과 changelog(6, 7번): 실제 사용 흐름은 한 테이크처럼 이어 보여 주고, 장 사이에 짧은 라벨을 두며, 엔딩은 제품명·한 줄·주소만 남깁니다.

Vercel v0(8번)의 한 단어 장 제목과 Dia(9번)의 구체적인 사용 순간은 보조로 참고합니다.

## 제작 도구 비교(Windows, 무료)

| 방식 | 라이선스·비용 | 자동 확대·부드러운 커서 | 스크립트로 재현 | 판단 |
| --- | --- | --- | --- | --- |
| Cap | 소스 AGPLv3, 공식 앱 무료판은 개인용(상업용 연 $29 또는 1회 $58) | 0.7.0부터 자동 확대 | CLI 있음, 편집은 GUI | 주최사 광고 재사용이 붙는 제출물이라 무료판 사용 범위가 애매함 |
| OBS + ffmpeg | GPL, 무료 | 자동 확대 없음 | 녹화만 가능 | 녹화는 같은 Windows Graphics Capture를 ffmpeg로 직접 쓰면 됨 |
| Remotion | 개인·3인 이하 회사 무료 | 직접 구현 | 가능(React) | 큰 npm 의존성과 Chromium 내려받기가 필요해 이번 작업 규칙(큰 의존성 추가 금지)에 맞지 않음 |
| Clipchamp | 무료 1080p, 워터마크 없음 | 없음 | GUI만 | 스톡 자료의 제3자 광고 재사용 조건이 불분명 |
| Screen Studio | macOS 전용, 유료 | 있음 | GUI | Windows에서 쓸 수 없음 |
| Recordly(AGPL), OpenScreen(MIT, 보관됨), Screenity(GPL-3), FocuSee(유료), Revideo·Motion Canvas(MIT) | 각각 | 일부 | 일부 | 설치·의존성 대비 이점이 작음 |
| 선택: ffmpeg gfxcapture + CDP + ffmpeg 편집 + 헤드리스 Chrome 글자 렌더 | 이미 설치된 ffmpeg 8.1.2, Chrome, Node만 사용 | 녹화 타임라인(클릭·변화 시각, 요소 위치)으로 확대·커서를 계산 | `deliverables/M6/pipeline`에서 명령 한 줄 | 새 의존성 없이 Screen Studio식 자동 확대·부드러운 커서를 재현할 수 있어 선택 |

## 서체·음악

- 서체: Pretendard(SIL Open Font License 1.1, [orioncactus/pretendard](https://github.com/orioncactus/pretendard)). 이 PC에는 Regular·Medium·SemiBold·Bold가 설치되어 있어 그대로 씁니다. 다른 PC에서는 공식 GitHub 릴리스(v1.3.9)에서 설치하면 됩니다.
- 음악: freesound의 CC0 곡은 원본 내려받기에 로그인이 필요하고(계정 생성 금지 규칙), Pixabay·YouTube 오디오 라이브러리는 제3자(주최사) 광고 재사용 권리가 없어 쓰지 않습니다. 대신 `pipeline/lib/audio.mjs`가 코드로 만든 합성 배경음과 클릭음만 씁니다(외부 음원 없음). CC0 곡을 쓰고 싶으면 설정 파일의 `music.file`에 파일 경로, `music.credit`에 출처를 넣으면 그 곡으로 바뀝니다.
- 목소리: AI 진행자와 합성 음성은 쓰지 않습니다. 자막 중심으로 만들고, 사용자 목소리 녹음은 선택지로만 둡니다.
