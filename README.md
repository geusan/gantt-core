# Gantt core + React

외부 React 앱에 넣어 사용할 수 있는 간트 라이브러리입니다. 날짜·좌표 코어, headless `useGantt` 훅, 기본 `<Gantt>` UI를 제공합니다. Next.js, Tailwind, 백엔드에 의존하지 않습니다.

현재 패키지 이름은 `@gantt-core/core`이며 React 19를 지원합니다. npm에 공개하지 않은 로컬 패키지입니다. `private: true`로 유지하며, 공개 이름과 라이선스는 아직 확정하지 않았습니다. WBS 연결은 범위에 포함하지 않습니다.

## 실행 및 배포 파일 생성

Node.js 22 이상을 사용합니다.

```sh
npm ci
npm run dev
```

샘플은 `http://127.0.0.1:5179`에서 열립니다. 기본 UI, 커스텀 내용·테마, 읽기 전용, 로딩·빈 화면, 행 간 이동과 금지 조건, 자동 스크롤, 컨텍스트 메뉴, 별도 인스턴스, headless 렌더러를 확인할 수 있습니다. Vite의 개발 별칭만 소스에 연결하며 예제 import는 실제 공개 패키지 경로를 사용합니다.

```sh
npm run lint
npm run typecheck
npm test
npm run test:package
npx playwright install chromium
npm run test:e2e
npm run build:example
npm pack
```

`npm pack`으로 만든 `.tgz`를 외부 앱에 설치할 수 있습니다.

```sh
npm install /path/to/gantt-core-core-0.0.0.tgz
```

React를 사용하는 앱에는 `react`와 `react-dom` 19도 설치되어 있어야 합니다. 계산 코어만 사용하는 앱에는 React가 필요하지 않습니다.

## React 사용

```tsx
import { useState } from "react";
import { parseDate } from "@gantt-core/core";
import { Gantt, type GanttTask, type GanttView } from "@gantt-core/core/react";
import "@gantt-core/core/styles.css";

const rows = [{ id: "design", label: "Design" }];

export function ProjectSchedule() {
	const [tasks, setTasks] = useState<GanttTask[]>([
		{
			id: "prototype",
			rowId: "design",
			label: "Prototype",
			start: parseDate("2026-12-04"),
			end: parseDate("2026-12-08"),
			progress: 0.4,
		},
	]);
	const [view, setView] = useState<GanttView>({
		start: parseDate("2026-12-01"),
		end: parseDate("2026-12-21"),
		dayWidth: 48,
		hideWeekends: true,
	});
	const [selectedTaskId, selectTask] = useState<string | null>(null);

	return (
		<Gantt
			rows={rows}
			tasks={tasks}
			view={view}
			onViewChange={setView}
			selectedTaskId={selectedTaskId}
			onSelectTask={selectTask}
			onTaskChange={(change) => setTasks((current) =>
				current.map((task) => task.id === change.taskId
					? { ...task, ...change.next }
					: task),
			)}
		/>
	);
}
```

작업·선택·표시 범위는 앱이 소유합니다. 간트는 변경 콜백을 전달하고, 앱이 새 props를 돌려줄 때 확정된 화면이 바뀝니다. 저장 API, 실패 처리, 낙관적 업데이트는 앱에서 구현합니다. `onTaskChange`를 생략하거나 `readOnly`를 지정하면 이동과 기간 조절이 비활성화됩니다.

Next.js에서 이 예제처럼 state와 콜백을 소유하는 파일에는 `"use client"`를 추가합니다. 배포된 React 진입점에도 이 지시문이 보존됩니다. 계산 코어 진입점에는 React를 포함하지 않습니다.

## 제공 기능

- 고정된 날짜 헤더·행 라벨과 내부 가로·세로 스크롤
- 겹치는 작업의 자동 줄 배치
- 작업 선택, 포인터 이동, 시작일·종료일 조절
- 선택적으로 활성화하는 행 간 드래그·키보드 이동과 이동 허용 콜백
- 이동·리사이즈 중 가장자리 자동 스크롤
- 앱이 항목을 제공하는 우클릭·키보드 컨텍스트 메뉴
- 작업과 조절 핸들의 좌우 방향키 조작, 드래그 중 Escape 취소
- 제어 가능한 줌·주말 표시와 날짜 기준 스크롤 위치 유지
- 진행률, 오늘, 마감일, finish-to-start 의존선 표시
- 로딩·빈 화면, 읽기 전용·개별 작업 잠금
- 지역화, CSS 변수, 행·작업 내용 렌더 콜백
- 같은 페이지의 독립적인 여러 간트 인스턴스

## 커스터마이징

```tsx
<Gantt
	rows={rows}
	tasks={tasks}
	view={view}
	className="my-schedule"
	locale="ko-KR"
	labels={{ chart: "프로젝트 일정", rowHeader: "담당자", empty: "등록된 작업이 없습니다." }}
	renderRow={(row) => <strong>{row.label}</strong>}
	renderTask={(task) => <span>{task.label} · {Math.round((task.progress ?? 0) * 100)}%</span>}
/>
```

`locale`는 날짜 표기를 바꿉니다. 버튼·안내·접근성 문구는 `labels`로 별도 지정합니다. `renderTask`는 기존 작업 버튼 안에 들어가므로 텍스트·아이콘·배지처럼 **상호작용이 없는 내용**만 반환해야 합니다. 중첩 링크·버튼·입력은 사용할 수 없습니다.

```css
.my-schedule {
	--gc-accent: #7a382f;
	--gc-task-background: #7a382f;
	--gc-focus: #5e201c;
	--gc-today-background: #fff0eb;
	--gc-label-width: 200px;
}
```

기본 CSS를 가져오지 않고 [useGantt](docs/react-api.md#headless-usegantt)로 자체 렌더러를 만들 수도 있습니다. 전체 props, 이벤트, CSS 변수는 [React API 문서](docs/react-api.md)에 있습니다.

## 계산 코어

루트 진입점은 기존 코어 API를 유지합니다.

```ts
import { parseDate, createTimelineScale } from "@gantt-core/core";

const scale = createTimelineScale({
	start: parseDate("2026-12-04"),
	end: parseDate("2026-12-08"),
	dayWidth: 36,
	hideWeekends: true,
});

scale.markerOffset(parseDate("2026-12-05")); // 36
scale.anchorAt(18); // { date: "2026-12-04", fraction: 0.5 }
```

날짜는 `parseDate`로 검증한 `YYYY-MM-DD`이며, 기간은 양끝을 포함합니다. UTC 달력 연산으로 시간대와 DST에 따른 날짜 열 오차를 피합니다. [코어 계약](docs/architecture.md#api-sketch)과 [추출 근거](docs/extraction.md)를 참고하세요.

## 범위와 제한

일정 변경은 달력일 기준입니다. 주말 숨김은 표시만 바꿉니다. 포인터는 실제로 가리킨 표시 날짜에 맞추고, 방향키는 한 달력일씩 움직입니다. 업무일 계산과 자동 종속 작업 이동은 제공하지 않습니다. `allowRowMove`를 켜면 행 사이 이동을 제안하고 `canMoveTaskToRow`로 허용 여부를 정합니다. 가장자리 자동 스크롤은 기본 활성화되며 `autoScroll={false}`로 끌 수 있습니다. 변경 이벤트의 `previous`와 `next`에는 날짜와 `rowId`가 함께 들어갑니다.

작업 모델은 연속된 시작일·종료일 구간입니다. 서로 떨어진 날짜 세그먼트가 필요하면 계산 코어의 `segments`를 사용하는 자체 렌더러를 구현합니다. 의존선은 표시용이며 순환 의존성이나 일정 제약을 해결하지 않습니다.

행·날짜 가상화는 없습니다. 큰 데이터에는 소비자 앱에서 표시 구간과 행을 제한해야 합니다. ESM 배포만 제공합니다. 실제 검증은 React 19, Chromium, Node.js 22에서 수행하며 다른 브라우저와 React 버전의 호환성을 보장하지 않습니다.
