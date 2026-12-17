# 성능 측정

[English](../benchmark.md) · 한국어

Codex Cloud Linux x86-64, Python 3.12.14에서 고정 시드 42, 정규분포 수치 컬럼, 소수점 두 자리 조건으로 측정했습니다. 입력 규모마다 새 프로세스를 사용했습니다. 파일 생성과 종료까지 벽시계 시간을 측정하고, 이후 전체 파일을 재입력해 행 수와 컬럼 수를 검증했습니다. Parquet는 Snappy 압축과 8,192행 그룹을 사용했습니다. CSV는 UTF-8, 헤더 포함입니다.

| 형식 | 행 × 컬럼 | 전체 s | 생성 s | 작성 s | 행/s | 최대 RSS MiB | 파일 MiB | 취소 ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| CSV | 10,000 × 10 | 0.052 | 0.023 | 0.029 | 190,513 | 121.6 | 0.57 | 1.89 |
| CSV | 100,000 × 20 | 0.991 | 0.333 | 0.658 | 100,866 | 123.7 | 11.35 | 3.73 |
| CSV | 1,000,000 × 20 | 9.273 | 3.052 | 6.221 | 107,839 | 121.7 | 113.49 | 3.60 |
| CSV | 10,000,000 × 20 | 95.971 | 31.773 | 64.198 | 104,198 | 123.1 | 1134.87 | 11.62 |
| Parquet | 10,000 × 10 | 0.033 | 0.026 | 0.007 | 307,278 | 138.4 | 0.36 | 2.36 |
| Parquet | 100,000 × 20 | 0.470 | 0.331 | 0.139 | 212,741 | 135.9 | 6.61 | 4.16 |
| Parquet | 1,000,000 × 20 | 4.541 | 3.095 | 1.446 | 220,214 | 138.2 | 65.57 | 4.88 |
| Parquet | 10,000,000 × 20 | 48.114 | 32.653 | 15.461 | 207,841 | 175.1 | 655.55 | 4.58 |

생성 시간은 논리 페이지를 요청해 행 값을 얻는 구간입니다. 작성 시간은 전체 시간에서 생성 시간을 뺀 값으로 직렬화, 압축, 파일 열기와 닫기를 포함합니다. 최대 RSS는 내보내기 직후 운영체제의 프로세스 최고 수위를 읽은 값입니다. 취소 시간은 별도 실행에서 첫 페이지 쓰기 후 취소 신호를 설정한 시점부터 작업 스레드 종료와 임시 파일 삭제까지입니다. HTTP 폴링 및 UI 표시 지연은 제외했습니다.

각 조합을 한 번 측정했으며 일부 개발 검증이 같은 머신에서 동시 실행됐습니다. Faker 주소, 긴 문자열, 복잡한 수식 또는 동시 사용자 작업의 성능은 별도 측정 대상입니다. 원본 결과 JSON과 파일은 .artifacts/benchmark에 있습니다.

## 재측정

```sh
python scripts/harness.py benchmark --all
.venv/bin/python scripts/benchmark.py --all --format CSV
.venv/bin/python scripts/benchmark.py --rows 100000 --columns 20 --format Parquet
```

## 템플릿 및 단일 규칙 측정

Linux, CPU 할당량 4코어, Python 3.12.14, Faker 40.63.0, NumPy 2.5.5, PyArrow 26.0.1, 시드 42, en_US, 10만 행 기준입니다. 1회 예열 후 별도 프로세스 3회에서 파일 닫기까지 측정했습니다. 마지막 세 항목은 단일 컬럼입니다. Pattern은 두 엔진 모두 기존 Faker를 사용합니다. 각 결과의 ID는 로컬 JSON 파일명의 앞 10자리입니다.

| 대상 | 엔진 | 형식 | 중앙값(행/초) | 범위(행/초) | 중앙값 실행 ID |
|---|---|---|---:|---:|---|
| Employee | classic-v1 | CSV | 7,162 | 7,049–7,590 | `45f8adb60c` |
| Employee | classic-v1 | Parquet | 7,573 | 7,405–7,609 | `8f70b0fc51` |
| Customer | classic-v1 | CSV | 5,940 | 5,817–6,013 | `b6b053de83` |
| Customer | classic-v1 | Parquet | 5,309 | 5,266–5,361 | `6294e8a529` |
| Process Measurement | classic-v1 | CSV | 68,418 | 60,285–78,314 | `5ef4114c0e` |
| Process Measurement | classic-v1 | Parquet | 87,337 | 83,141–89,985 | `fb7ecef380` |
| Employee | vector-v2 | CSV | 94,072 | 90,883–99,778 | `b0fd4d456e` |
| Employee | vector-v2 | Parquet | 181,197 | 153,373–210,424 | `7dcd56dc49` |
| Name | vector-v2 | Parquet | 1,064,336 | 1,016,499–1,075,836 | `d11ec76fc9` |
| Pattern | vector-v2 | Parquet | 158,290 | 148,660–161,029 | `59167302ab` |
| String | vector-v2 | Parquet | 1,257,635 | 1,233,423–1,369,525 | `c48784dbbb` |

`--all`은 숫자형 4개 규모와 템플릿 3종을 실행합니다. 형식 미지정 시 숫자형은 Snappy Parquet, 템플릿은 CSV와 Snappy Parquet입니다. `--keep`으로 출력 파일을 유지할 수 있습니다. 전체 행 수, 컬럼과 처음 1,025행의 값을 확인합니다. 일부 측정은 개발 검증과 동시에 진행했습니다. 새 엔진의 값 분포는 기존과 다르며 템플릿별로 성능 차이가 있습니다.

```sh
python scripts/harness.py benchmark --template Employee --format Parquet
python scripts/harness.py benchmark --template Employee --text-engine classic-v1
python scripts/harness.py benchmark --rule Name --text-engine vector-v2 --repeat 3
```
