# 개발 및 검증

[English](../development.md) · 한국어

프로젝트 루트에서 아래 명령을 실행합니다. 기본 브라우저 테스트는 로컬 8000번 포트를 사용합니다. Playwright가 시작하는 서버는 빌드된 정적 파일을 제공합니다.

| 명령 | 동작 |
|---|---|
| python scripts/harness.py bootstrap | 가상환경 생성, 잠금 버전 설치, UI 빌드, 필요한 Chromium 설치 |
| python scripts/harness.py doctor | 런타임과 의존성 확인 |
| python scripts/harness.py serve | UI와 API를 함께 실행 |
| python scripts/harness.py check backend | pytest 실행 |
| python scripts/harness.py check frontend | 타입 검사, Vite 빌드, Playwright E2E |
| python scripts/harness.py check full | 두 검증 모두 실행 |
| python scripts/harness.py smoke | 상태, 미리보기, 실제 생성·다운로드·삭제 확인 |
| python scripts/harness.py benchmark | 기본 두 규모 Parquet 생성 및 재입력 |
| python scripts/harness.py benchmark --all | 1천만 행까지 네 규모 측정 |

UI를 개발할 때 FastAPI를 실행하고 frontend에서 `npm run dev`를 실행합니다. Vite가 /api 요청을 FastAPI 8000번 포트로 전달합니다. API와 React 배포본이 같은 프로세스에서 제공되는지 확인하려면 최종적으로 프로덕션 빌드를 사용합니다.

리눅스에 설치된 chromium을 먼저 감지하고, 없으면 `PLAYWRIGHT_BROWSERS_PATH` 아래의 최신 Chromium을 사용합니다. 둘 다 없을 때만 브라우저를 내려받습니다. 별도 경로는 CHROMIUM_PATH로 지정합니다. GitHub Actions는 Chromium OS 의존성과 함께 설치합니다. 화면 캡처와 Playwright 기록은 .artifacts에 저장합니다. Nightly 작업이나 자동 배포는 설정하지 않았습니다.

관리형 프록시의 인증 기관이 필요한 Docker 빌드는 `DATAMOCK_BUILD_CA`에 시스템 CA 번들 경로를 지정합니다. Compose가 이를 BuildKit 시크릿으로 빌드에 전달합니다. 지정하지 않으면 빌드가 무시하는 빈 파일이 전달됩니다. 번들에는 공개 인증서만 사용합니다.

```sh
DATAMOCK_BUILD_CA=/etc/ssl/certs/ca-certificates.crt docker compose up -d --build --wait
```

장시간 성능 테스트는 용량을 먼저 확인합니다. CSV와 Parquet의 모든 규모를 보관하면 수 GB가 필요합니다. 실행 파일과 결과 로그는 소스 관리에서 제외합니다.
