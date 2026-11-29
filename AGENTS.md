# DataMock 개발 지침

## 목적과 구조

오프라인 합성 테스트 데이터 생성기를 작고 독립적으로 유지한다. React, TypeScript, Vite, Tailwind, TanStack Table/Virtual, ECharts와 Zod가 GUI를 구성한다. Python 3.12, FastAPI, Pydantic, NumPy, Faker, Polars, PyArrow, XlsxWriter가 단일 프로세스에서 생성과 저장을 수행한다.

- backend/app/main.py는 API와 정적 파일 진입점이다.
- schema.py와 catalog.py는 계약, 기본 모수, 타입별 규칙을 정의한다.
- expressions.py, engine.py, exporter.py, jobs.py는 수식, 데이터 페이지, 스트리밍 파일, 작업 상태를 담당한다.
- frontend/src/main.tsx는 워크스페이스 진입점이다. Editors, Preview, Export가 흐름별 컴포넌트다.
- templates의 버전별 JSON과 harness/fixtures의 소형 입력을 보관한다.
- scripts/harness.py로 설치·실행·검증하고 .artifacts에 결과를 둔다.

## 개발 규칙

기존 JSON을 읽을 수 있게 유지한다. 호환되지 않는 변경은 명시적인 버전과 이전 방식을 정의한다. JSON 입력을 실행하지 않는다. 수식에 eval, exec와 동적 import를 사용할 수 없다. 생성 경로에 네트워크 호출, 데이터베이스, 외부 AI, 전체 행 메모리 적재를 추가하지 않는다. 초기화·재시도·취소 경로에서 남은 파일과 작업 상태를 점검한다. 각 작업은 Pydantic 검증을 거쳐야 한다. 새 규칙을 추가하면 타입 호환성, GUI 모수, 품질 적용 순서, 의존성, 재현성을 함께 확인한다.

## 완료 조건

1. harness bootstrap과 doctor로 환경을 확인한다.
2. check full과 smoke를 실행한다. 브라우저의 데스크톱·모바일 캡처에서 메뉴, 오버플로, 가독성, 키보드 조작을 확인한다.
3. 생성 경로 변경 시 benchmark를 실행하고 최소 100,000행 × 20컬럼을 재입력한다. 큰 규모는 benchmark --all로 측정한다.
4. Docker Compose 빌드와 health 요청을 검증한다. 실패·미검증 항목을 구분해 기록한다.
5. 사용자 흐름이 실제 API와 다운로드까지 작동해야 한다. 모조 응답, 미구현 버튼, 추정 성능 수치, 생성 파일의 Git 등록을 금지한다.
