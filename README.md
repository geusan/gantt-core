# Gantt core

간트차트의 날짜와 화면 좌표를 계산하는 TypeScript 코어입니다. React, Next.js, DOM, 외부 런타임 패키지에 의존하지 않습니다.

현재는 별도 로컬 저장소에서 표준화 중입니다. `@gantt-core/core`는 임시 이름이며 npm에 배포하지 않았습니다. 원본 WBS 연결과 React UI 추출은 다음 단계입니다.

## 실행

개발 도구는 Node.js 22 이상을 사용합니다.

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run test:package
```

`lint`는 TypeScript AST로 코어의 외부 import와 플랫폼 의존성을 검사합니다. `test:package`는 실제 tarball을 임시 소비자 프로젝트에 설치하고 ESM 실행과 TypeScript 타입 검사를 수행합니다.

원본 WBS 체크아웃이 있으면 계산 결과도 비교할 수 있습니다.

```sh
npm run test:parity -- /path/to/wbs
```

## 사용 예

빌드 후 로컬 예제를 실행할 때는 `./dist/index.js`를 import합니다. 패키지를 설치한 소비자는 `@gantt-core/core`를 import합니다.

```ts
import { parseDate, createTimelineScale } from "@gantt-core/core";

const scale = createTimelineScale({
	start: parseDate("2026-12-04"),
	end: parseDate("2026-12-08"),
	dayWidth: 36,
	hideWeekends: true,
});

const segments = scale.segments([
	parseDate("2026-12-04"),
	parseDate("2026-12-07"),
]);
// [{ column: 0, days: ["2026-12-04", "2026-12-07"] }]

const deadlineX = scale.markerOffset(parseDate("2026-12-05"));
// 36. 숨긴 토요일은 금요일과 월요일 사이 경계에 놓입니다.

const anchor = scale.anchorAt(18);
// { date: "2026-12-04", fraction: 0.5 }
```

렌더러는 `column * scale.dayWidth`로 바의 왼쪽 좌표를 계산합니다. 바 너비는 `days.length * scale.dayWidth`입니다. WBS의 안쪽 여백을 유지하려면 `barInset(scale.dayWidth)`를 좌우에서 빼면 됩니다. 세그먼트 사이의 연결선은 렌더러가 그립니다.

## 계약

| 항목 | 규칙 |
| --- | --- |
| 날짜 | `parseDate`로 검증한 `CalendarDate`. `YYYY-MM-DD`, 0001~9999년, 시간대 없음 |
| 구간 | 시작일과 종료일 포함. 역순 구간은 빈 날짜 목록 |
| 날짜 연산 | UTC 기준 달력일. `addDays`는 정수 이동, `daysBetween`은 부호 있는 일수 |
| 표시 | 기본값은 모든 날짜 표시. `hideWeekends: true`일 때만 주말 제외 |
| 주말 | 기본 `[0, 6]`. 일요일 0부터 토요일 6까지. 사용자 지정 가능 |
| 날짜 배열 | 오름차순·중복 없음. 바와 헤더에 중복·역순을 주면 `RangeError` |
| 바 | 표시 구간 밖 날짜 제외. 표시 열이 연속하면 한 세그먼트로 연결 |
| 스크롤 앵커 | 날짜와 열 내부 비율 `[0, 1)`. 줌 변경 후 `offsetAt`으로 복원 |
| 숨긴 앵커 | 다음 표시 열의 시작으로 이동. 범위 앞·뒤에서는 양끝 좌표 |
| 마감선 | 표시 날짜의 가운데. 숨긴 날짜는 인접 표시 열 사이 경계 |
| 달력 헤더 | 기본 월요일 시작. 월 경계에서 주차 분할. ISO 주차가 아닌 월별 주차 |
| 라벨 | 연·월·주차 숫자를 반환. 언어와 표기는 앱이 결정 |
| 오류 | 잘못된 날짜, 유한하지 않은 좌표, 양수가 아닌 날짜 폭, 잘못된 요일·비율은 `RangeError` |

`TimelineScale`과 `dates`는 읽기 전용입니다. 날짜 인덱스는 코어가 소유합니다. `CalendarDate` 타입은 파싱 경계에서 얻고, 이후 계산에서는 검증된 값을 전달합니다. 일반 JavaScript 소비자도 문자열 입력에 `parseDate`를 사용해야 합니다.

공개 함수와 타입은 [src/index.ts](src/index.ts)에 있습니다. 전체 함수 계약과 선택 근거는 [architecture.md](docs/architecture.md)에 있습니다.

## 다음 단계

1. WBS 어댑터에서 현재 날짜·좌표 계산을 이 API로 연결합니다. 원본 저장소의 별도 변경으로 진행합니다.
2. 일반적인 행·바 모델, 렌더 콜백, 제어 가능한 상호작용, CSS 변수로 React UI를 분리합니다.
3. 공개 패키지명과 라이선스를 확정하고 데모·릴리스 절차를 준비합니다.

담당자 배치, 공수, 티켓 상태, 휴일에 따른 일정 산정, 권한과 저장은 앱의 책임입니다. 현재 코어는 주말 숨김에 따른 화면 좌표만 계산하며 일정 자체를 변경하지 않습니다.
