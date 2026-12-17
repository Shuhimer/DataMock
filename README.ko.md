# DataMock

[English](README.md) · 한국어 · [日本語](README.ja.md)

DataMock은 브라우저에서 스키마를 편집하고 테스트 데이터를 파일로 생성하는 로컬 애플리케이션입니다. 독립 실행형 FastAPI 프로세스 하나가 React 화면, REST API, 생성 작업을 제공합니다. 생성 시 인터넷 연결이나 계정이 필요하지 않습니다.

Employee는 빠른 텍스트 엔진 `vector-v2`를 사용합니다. 기존 스키마는 `classic-v1`을 유지합니다. 같은 볼륨으로 재시작하면 보관 기한 내 완료 파일을 다시 받을 수 있습니다.

## 실행

Docker Desktop 또는 Docker Engine과 Compose를 설치한 뒤 프로젝트 디렉터리에서 실행합니다.

```sh
docker compose up -d --build --wait
```

브라우저에서 **http://localhost:8000** 을 엽니다. 최초 빌드는 인터넷 연결이 필요합니다. 이후에는 같은 이미지로 `docker compose up -d`를 실행할 수 있습니다. 종료하려면 `docker compose down`을 실행합니다. 인터넷이 없는 기기로 옮길 때는 빌드된 이미지를 `docker save`와 `docker load`로 전달하고 `docker compose up -d --no-build`로 시작합니다.

### 사전 빌드 이미지로 오프라인 실행

릴리스에 함께 제공하는 Linux/AMD64 이미지 파일을 내려받았으면 Docker가 설치된 컴퓨터에서 다음 두 명령을 실행합니다. Python과 Node.js 설치 및 이미지 빌드를 생략할 수 있습니다.

```sh
docker load -i datamock-linux-amd64.tar.gz
docker run --rm -p 127.0.0.1:8000:8000 data-mock-datamock
```

브라우저에서 http://localhost:8000 을 열고, 종료할 때는 실행 중인 터미널에서 Ctrl+C를 누릅니다. 다운로드한 스키마와 데이터는 사용자의 다운로드 폴더에 남습니다.

## 첫 데이터셋

1. 왼쪽 **Manufacturing → Process Measurement**를 선택합니다. 첫 실행에는 브라우저의 언어 설정을 사용합니다. 우측 상단에서 English, 한국어, 日本語를 선택하면 이후에도 해당 선택을 유지합니다.
2. **설정 편집**에서 행 수와 난수 시드를 지정합니다. **데이터 로캘**은 이름과 주소 등의 생성 언어를 설정합니다.
3. 컬럼 이름을 눌러 생성 규칙, 분포 모수, 수식, 결측 비율을 수정한 뒤 **변경 적용**을 누릅니다.
4. **데이터 미리보기**에서 샘플의 정렬, 필터, 통계와 분포를 확인합니다.
5. **생성 및 내보내기**에서 형식을 선택하고 **파일 생성 → 파일 다운로드**를 누릅니다.
6. **스키마 저장**으로 설정을 JSON 파일로 보관합니다. **스키마 가져오기**로 같은 설정을 다시 사용할 수 있습니다.

## 주요 기능

- 25개 데이터 타입, 11개 확률분포, 한국어·영어·일본어 Faker 생성, 안전한 수식과 컬럼 참조
- 16개 JSON 템플릿, 스키마 편집과 가져오기·저장, 테마와 화면 언어 전환
- 시드 기반 재현성, 결측·이상치 주입, 중복 행과 셔플, 생성 가능 범위를 검사하는 고유값 규칙
- 최대 1,000행 가상 스크롤 미리보기, 샘플 통계와 5종 차트
- CSV, TSV, JSON, JSON Lines, Parquet, XLSX 출력, 진행 상태 조회, 작업 취소와 파일 삭제

## 개발 환경

Python 3.12+, Node.js 24 및 npm을 사용합니다. 다음 명령은 프로젝트 루트에서 실행합니다.

```sh
python scripts/harness.py bootstrap
python scripts/harness.py doctor
python scripts/harness.py check full
python scripts/harness.py smoke
python scripts/harness.py serve
```

API 문서는 `/docs`, OpenAPI 명세는 `/openapi.json`, 스키마 계약은 `/api/v1/schema`에 있습니다. 브라우저 UI에 필요한 코드, 차트 라이브러리와 아이콘은 이미지에 포함됩니다.

## 구성과 운영

`.env.example`을 `.env`로 복사하면 Compose 포트와 최대 행 수, 동시 작업 수, 결과 보관 시간을 조정할 수 있습니다. 기본값은 포트 8000, 1천만 행, 동시 2건, 보관 3,600초입니다. 로컬 개발 산출물은 `.artifacts/`에, Compose 생성 파일은 이름이 있는 볼륨의 `.artifacts/jobs/`에 저장합니다. 기본 포트는 루프백에만 바인딩합니다.

| 위치 | 내용 |
|---|---|
| `backend/app/` | 스키마 검증, 생성기, 수식, 스트리밍 출력, 비동기 작업, REST API |
| `backend/tests/` | 생성·품질·내보내기·작업 수명주기 테스트 |
| `frontend/src/`, `frontend/tests/` | React 작업 화면과 Playwright 브라우저 검증 |
| `templates/` | 업무, 데이터 분석, 제조 템플릿 |
| `harness/`, `scripts/` | 개발 도구, 픽스처, 벤치마크 |
| `docs/`, `.github/workflows/` | 사용·개발 문서, 측정 결과, CI |

[사용 가이드](docs/ko/user-guide.md) · [아키텍처](docs/ko/architecture.md) · [개발 가이드](docs/ko/development.md) · [성능 측정](docs/ko/benchmark.md) · [로드맵](docs/ko/roadmap.md)

## AI 어시스턴트 및 MCP

OpenAI 호환 모델을 연결하면 자연어로 스키마를 제안받고 샘플 확인 후 적용할 수 있습니다. Codex 등 외부 클라이언트는 별도의 모델 설정 없이 토큰 인증을 거쳐 `/api/mcp`에서 미리보기와 파일 작업을 수행합니다. [연결 설정 및 도구 목록 (영어)](docs/integrations.md)

## 사내 배포

사내 Python 시작 파일에서 SSO, 조직도, 워크스페이스 DB를 연결할 수 있습니다. 공개 이미지와 프런트엔드를 그대로 사용합니다. [사내 배포](docs/private-deployment.md)
