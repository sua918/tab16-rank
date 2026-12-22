#!/usr/bin/env sh
# 커밋 이력 전체(모든 브랜치·태그)를 gitleaks로 검사합니다.
# 사용: GITLEAKS=<gitleaks 실행 파일 경로> sh deliverables/M4/scan-history.sh
# gitleaks는 https://github.com/gitleaks/gitleaks/releases 의 공식 릴리스를 받아 체크섬을 확인한 뒤 씁니다(8.30.1에서 확인).
# 커밋하지 않은 변경은 검사하지 않으므로 커밋한 뒤 실행합니다.
set -e
GITLEAKS="${GITLEAKS:-gitleaks}"
ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"
echo "commits: $(git rev-list --all | wc -l)"
# 기본 규칙 + GenRank.com 키(grk_)·KV 토큰 규칙. --redact로 검출 값은 출력하지 않습니다.
"$GITLEAKS" git --no-banner -c deliverables/M4/gitleaks.toml --redact --log-opts="--all" .
