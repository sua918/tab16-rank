# M4: 공개 저장소·README·AI 도구 기재와 1차 제출

작성일 2026-12-22. 대회: GenRank.com 개발·영상 공모전 2027, 개발 트랙, 작품 "탭 16픽셀 순위표".

## 요약

저장소 루트 README를 심사 항목에 맞게 다시 작성했고(소개, 사용자와 사용 순간, 화면에서 확인되는 기능, 실행 방법, 사용한 GenRank.com API 경로, AI 도구와 외부 자료의 출처·사용 범위), 환경 변수 템플릿을 `.env.example` 하나로 정리했습니다. 커밋 이력 전체를 gitleaks 8.30.1로 검사해 검출 0건을 확인했습니다. 대회 사이트에 넣을 작품 이름·설명과 1차 제출 순서는 `submission.md`에 정리했습니다.

다만 작업 규칙상 push, 배포, 외부 전송을 하지 않아 다음 완료 기준은 아직 충족하지 못했습니다. 모두 사용자 작업입니다.

- 로그아웃 상태에서 저장소·커밋 주소 열림: GitHub 저장소가 현재 비공개입니다(아래 "공개 상태 확인").
- 대회 사이트 1차 제출 기록: 제출하지 않았습니다. 배포 주소도 아직 없습니다. (2026-12-23 배포: https://tab16-rank.vercel.app)

## 만든 것

| 파일 | 내용 |
| --- | --- |
| `/README.md` (저장소 루트) | GitHub 첫 화면에 보이는 README. 이 폴더의 `README.md`는 같은 내용의 사본입니다(`cmp`로 동일 확인). |
| `/.gitignore` | `.env`, `.env.*` 제외, `.env.example`만 허용. 앱 폴더의 `.gitignore`에도 같은 규칙이 이미 있습니다. |
| `deliverables/M3/app/.env.example` | `env.example`에서 이름 변경(내용 그대로, 값 없음). M3 README의 안내도 수정했습니다. |
| `deliverables/M1/app/env.example` | 삭제. 같은 내용의 `.env.example`이 이미 있었습니다(`diff`로 동일 확인). |
| `gitleaks.toml` | gitleaks 기본 규칙에 GenRank.com 키(`grk_` 접두사, API 문서 Quick start), `GENRANK_API_KEY=값`, KV·Upstash REST 토큰 대입 규칙을 더한 설정 |
| `scan-history.sh` | 모든 ref의 이력을 위 설정으로 검사하는 스크립트 |
| `submission.md` | 대회 사이트 제출 칸에 넣을 작품 이름·한 줄 설명·설명, 커밋 주소 형식, 1차 제출과 재제출 순서 |

작품 설명은 M1·M3에서 화면으로 확인한 기능만으로 썼습니다. 근거는 `deliverables/M3/screenshots/`(모의 데이터)와 `deliverables/M1/screenshots/real-*.png`, `chrome-tabstrip-real.png`(실제 API)입니다. 새 측정 주 자동 갱신은 M3에서 모의 API로 확인했고 실제 측정 주 전환으로는 확인하지 못했습니다.

## 완료 기준 충족 여부

| 완료 기준 | 결과 |
| --- | --- |
| 공개 저장소 README에 소개, 실행 방법, API 경로, AI 도구·외부 자료 기재 | README 작성은 충족(아래 확인 결과). 저장소 공개는 미충족(사용자 작업) |
| 키 검사 도구로 이력 전체 검출 0건 | 충족. gitleaks 8.30.1, 모든 ref의 커밋 10개, 검출 0건 |
| 로그아웃 상태에서 저장소와 커밋 주소가 열림 | 미충족. 비공개 저장소라 로그아웃 요청이 404 |
| 대회 사이트에 1차 제출 기록 | 미충족. 사용자가 제출해야 함(`submission.md`의 순서) |

## 실행·확인 방법과 결과

모든 확인은 2026-12-22, Windows 11, Git Bash에서 실행했습니다.

### 키 검사

gitleaks는 설치되어 있지 않아 공식 GitHub 릴리스(`gh release download v8.30.1 -R gitleaks/gitleaks`)의 `gitleaks_8.30.1_windows_x64.zip`을 세션 임시 폴더에 받고, 같은 릴리스의 `checksums.txt`와 SHA-256(`d29144de…332afc4e`)이 일치하는 것을 확인한 뒤 썼습니다. 시스템에 설치하지 않았고 저장소에도 넣지 않았습니다.

규칙이 실제로 잡는지 먼저 임시 저장소에 가짜 값을 커밋해 확인했습니다. `grk_` 키와 `GENRANK_API_KEY=` 줄, `KV_REST_API_TOKEN=` 줄이 모두 검출되었습니다(leaks found: 3). 이어서 이 저장소를 검사했습니다.

```
$ GITLEAKS=<받은 gitleaks.exe> sh deliverables/M4/scan-history.sh
commits: 10
INF 10 commits scanned.
INF scanned ~273989 bytes (273.99 KB) in 1.07s
INF no leaks found
exit=0
```

`--log-opts="--all"`이라 로컬의 모든 브랜치와 원격 추적 브랜치(`origin/main`)를 함께 검사합니다. GitHub에 있는 브랜치는 `main` 하나이고 커밋은 `4b51a29`로, 로컬 이력에 포함되어 있습니다(`gh api repos/<저장소>/branches`로 확인). 이 SUMMARY를 커밋한 뒤 같은 명령을 다시 실행한 결과는 마지막 보고에 적습니다.

M1 SUMMARY에 적은 대로 실제 키 파일(`app/.env`)은 작업 트리에 없어, 실제 키 원문과의 직접 대조는 하지 못했습니다. 대신 `grk_` 형식 규칙으로 검사했습니다.

### 공개 상태 확인

```
$ gh repo view sua918/contest-20261221-f19c10 --json visibility,isPrivate
{"isPrivate":true,"visibility":"PRIVATE", ...}
$ curl -s -o /dev/null -w "%{http_code}" https://github.com/sua918/contest-20261221-f19c10   # 로그인 없이
404
```

저장소가 비공개라 로그아웃 상태에서는 열리지 않습니다. 공개 전환은 되돌리기 어려운 외부 공개 작업이라 하지 않았습니다.

### README 확인

루트 README에 "누가 언제 쓰는가", "화면에서 확인되는 기능", "실행", "사용한 GenRank.com API 경로", "사용한 AI 도구와 사용 범위", "외부 자료의 출처와 사용 범위", "API 키 관리", "출처: GenRank.com"이 있는 것을 `grep`으로 확인했고, README가 가리키는 저장소 안 파일 6개가 모두 있는 것을 확인했습니다. API 경로 표는 `deliverables/M3/app/lib/genrank.mjs`가 실제로 부르는 경로와 같습니다(M3 README와 같은 표).

### 앱 회귀 확인

템플릿 이름 변경 뒤 `deliverables/M3/app`에서 `npm run verify`를 실행해 PASS 60건, FAIL 0건("모든 항목 통과")을 확인했습니다. 여기에는 ".env가 .gitignore 대상", "저장소 파일에 API 키 문자열 없음(59개 파일)", "HTTP 응답에 API 키·KV 토큰 없음(33개 응답)"이 포함됩니다. 모의 키로만 검사했습니다(실제 키 없음). M3 SUMMARY에는 61개 항목으로 적혀 있으나 이번 실행의 PASS 줄은 60개였고 실패 항목은 없었습니다.

## 1차 제출 (사용자 작업)

`submission.md`의 순서대로 진행합니다. 요약하면 다음과 같습니다.

1. 이 브랜치(`kafuu/0d2d550e`)를 main에 합치고 push합니다.
2. GitHub 저장소를 Public으로 바꿉니다. 결과 발표일 2027-01-19까지 공개로 둡니다(출처: 공고 페이지 https://www.genrank.com/ko-kr/contest).
3. Vercel에 배포하고 배포 주소를 README 맨 위에 적어 다시 push합니다.
4. 시크릿 창에서 저장소 주소, `https://github.com/sua918/tab16-rank/commit/<SHA>`, 배포 주소(https://tab16-rank.vercel.app)가 열리는지 확인합니다.
5. 대회 사이트에 배포 주소와 커밋 주소, 작품 이름·설명을 넣어 제출하고 제출 기록을 확인합니다.
6. 시연 영상을 공개로 올린 뒤 영상 주소를 더해 재제출합니다(마감 2027-01-11 23:59, 재제출 무제한).

예선 기준에 "배포 주소가 열림"과 "시연 영상이 공개로 열림"이 있어, 배포 전이나 영상 없이 낸 제출은 예선을 통과하지 못할 수 있습니다.

## 남은 문제

- 저장소 비공개, 배포 주소 없음, 1차 제출 안 함. 모두 사용자 작업입니다. (2026-12-23 공개 저장소: https://github.com/sua918/tab16-rank, 배포: https://tab16-rank.vercel.app)
- 공개로 바꾸면 커밋 작성자 이메일(git 설정의 이메일 주소)이 커밋 정보에 공개됩니다. 원하지 않으면 공개 전에 사용자가 판단해야 합니다(이력을 다시 쓰면 커밋 SHA가 바뀝니다).
- M3 기능(KV 저장, 자동 갱신, 순위 변동 근거, 옆 브랜드 탭)은 실제 키로 확인 필요합니다. M1의 브랜드 탭만 실제 API로 확인했습니다.
- README의 "배포 주소"는 배포 후 입력해야 합니다. 입력한 뒤 커밋한 SHA를 제출해야 심사 대상 커밋에 배포 주소가 들어갑니다. (2026-12-23 입력)
- 작품 기획(아이디어 선정, 마일스톤 지시)에 다른 AI 도구를 썼다면 README "사용한 AI 도구와 사용 범위" 표에 행을 추가해야 합니다. 이 작업에서는 기획 단계의 도구 사용을 확인할 수 없어 적지 않았습니다(사용자 확인 필요).
- 제출 형식이 PDF·DOCX로 정해져 있지 않아(공고에 README와 작품 이름·설명만 있음) 변환본은 만들지 않았습니다.

## AI 활용

Claude Code(Anthropic, 모델 Claude Opus 5.5)로 루트 README, 이 폴더의 문서(`SUMMARY.md`, `submission.md`, README 사본), gitleaks 설정과 검사 스크립트를 작성했고, 환경 변수 템플릿 정리, gitleaks 다운로드·체크섬 확인·검사 실행, 저장소 공개 상태 확인, `npm run verify` 실행도 같은 도구로 했습니다. 키 검사 자체는 AI가 아닌 gitleaks(MIT License, https://github.com/gitleaks/gitleaks)가 수행했습니다. 외부 코드·글꼴·그림은 추가하지 않았습니다.
