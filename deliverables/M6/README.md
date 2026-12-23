# M6: 시연 영상 제작 파이프라인

"탭 16픽셀 순위표" 시연 영상(16:9, 약 70초)을 녹화·편집·점검하는 스크립트입니다. 실제 Chrome 창(탭 줄이 보이는 일반 모드)을 화면 밖에서 녹화하고, 녹화 타임라인(클릭·표시 시각, 요소 위치)으로 확대·커서·자막을 계산해 편집합니다. 사람이 마우스를 잡거나 화면을 비워 둘 필요가 없습니다.

| 파일 | 내용 |
| --- | --- |
| `research.md` | 레퍼런스 조사(측정한 시연 영상 11편, 공개 정보 8편, 가이드), 기준작 3편, 제작 도구 비교 |
| `storyboard.md` | 장면별 화면·동작·자막·길이·확대 위치 |
| `pipeline/record.mjs` | 녹화. 세션 `main`(실제 사용 흐름), `refresh`(새 측정 주 자동 갱신 재현), `assets`(모바일 화면·og:image) |
| `pipeline/render.mjs` | 편집·렌더. MP4, 1초 간격 접촉 시트, 썸네일 |
| `pipeline/storyboard.mjs` | 편집 결정 목록(샷·카메라·자막·강조). `storyboard.md`와 같은 내용 |
| `pipeline/qc.mjs` | 품질 점검표(`qc.md`)와 720p 확인 프레임 |
| `pipeline/config.test.json` | 로컬 모의 데이터 테스트 설정(영상에 TEST 표시) |
| `pipeline/config.final.json` | 배포 주소 실제 데이터 최종 설정 |
| `pipeline/ext/` | 탭 고정·탭 선택용 작은 Chrome 확장(고정하는 순간에만 불러오고 바로 제거) |

## 준비

- 확인한 환경: Windows 11, Chrome 159(`C:\Program Files\Google\Chrome\Application\chrome.exe`), Node 24(M3 앱과 같음)
- ffmpeg 8.x full 빌드(gfxcapture, libx264, libass, drawtext 포함). 확인: `ffmpeg -hide_banner -filters | findstr gfxcapture`
- Pretendard 글꼴(SIL OFL 1.1) Bold·SemiBold·Medium 설치. 없으면 render.mjs가 설치 주소를 알려 주고 멈춥니다.
- npm 의존성은 없습니다. 테스트 녹화와 자동 갱신 재현은 `deliverables/M3/app`의 모의 서버(`scripts/demo.mjs`, 의존성 없음)를 띄웁니다.

## 실행

`deliverables/M6/pipeline`에서 실행합니다. 결과는 `deliverables/M6/.work/`(커밋 제외)에 생깁니다.

```bash
# 1) 녹화: 약 2분. 녹화 창은 화면 밖에 열리고 작업 표시줄·Alt+Tab에 나타나지 않습니다.
node record.mjs --config config.test.json --out ../.work/test
#    한 세션만 다시: --only main | refresh | assets

# 2) 편집·렌더: 약 5분. --publish 폴더에 MP4·접촉 시트·썸네일을 복사합니다.
node render.mjs --config config.test.json --in ../.work/test --out ../.work/test/render --publish <결과 폴더>

# 3) 품질 점검: qc.md(점검표), qc720/(자막 시점 720p 프레임), qc720-sheet.png
node qc.mjs --render ../.work/test/render --in ../.work/test
```

최종본은 `config.final.json`의 `main.app.base`(예: `https://...`)와 `endcard.url`에 배포 주소를 넣고, 브랜드·카테고리(`query`, `brand`, `category`, `categoryClickBrand`)를 그 주의 실제 데이터로 확인한 뒤 같은 명령에서 설정 파일과 폴더만 바꿔 실행합니다(`--out ../.work/final`). 주소를 넣지 않으면 record.mjs가 바로 멈춥니다. 결과 파일 이름은 `tab16-demo.mp4`, `tab16-demo-contact.png`, `tab16-thumbnail.png`입니다.

## 동작 방식

- 녹화: 깨끗한 임시 프로필의 실제 Chrome을 `--remote-debugging-pipe`로 띄우고, 창을 모든 모니터 왼쪽 밖으로 옮긴 뒤 도구 창(WS_EX_TOOLWINDOW)으로 바꿔 작업 표시줄에서 뺍니다. ffmpeg `gfxcapture`가 그 창만 캡처합니다(HiDPI 배율 2, 1940x1100). 녹화 중 포커스를 가져가면 바로 되돌리고 횟수를 기록합니다(`timeline.json`의 `focusGuard`).
- 조작: CDP로 사람처럼 휘어지는 커서 이동, 클릭, 타자, 휠을 보냅니다. 탭 고정은 브라우저 UI라 CDP로 누를 수 없어 작은 확장으로 고정하고, 영상에는 커서가 탭으로 가서 오른쪽 클릭하는 동작을 그립니다.
- 동기화: 녹화 시작에 자홍색, 끝에 청록색 화면을 띄워 스크립트 시각과 녹화 시각을 맞춥니다(오차 수 ms~22ms).
- 편집: 2240x1260 캔버스(배경판 + 둥근 창) 위에 커서·클릭 물결·강조 테두리를 ASS 벡터로 그리고, 프레임마다 확대 위치를 계산해 1920x1080으로 잘라 냅니다. 자막·카드·모바일 장면·엔딩 카드는 헤드리스 Chrome으로 그립니다.
- 소리: 배경음과 효과음은 `lib/audio.mjs`가 코드로 합성합니다(외부 음원 없음). CC0 등 주최사 광고 재사용까지 허용되는 곡을 쓰려면 설정에 `"music": { "file": "곡 경로", "credit": "출처" }`를 넣습니다. 음량은 -16 LUFS, true peak -3 dBTP(AAC 인코딩 뒤 -1 dBTP 이하)로 맞춥니다.

## 주의

- 자동 갱신 장면은 실제 측정 주 전환을 기다릴 수 없어 최종본에서도 로컬 모의 데이터로 재현하고, 영상에 "모의 데이터로 재현한 장면"을 표시합니다.
- 실제 Chrome에서 앱의 "위·아래 브랜드 탭 2개 열기" 버튼은 두 번째 탭이 팝업 차단됩니다. 녹화는 버튼 아래 링크를 Ctrl+클릭해 엽니다(`neighborsVia: "links"`).
- 큰 영상 파일과 녹화 원본은 커밋하지 않습니다(`.gitignore`).
