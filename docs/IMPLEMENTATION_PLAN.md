# 코드 수리 파이프라인 구현 계획 (전체)

> **For agentic workers:** 이 계획은 태스크별로 실행한다. 각 Task의 Step은 체크박스(`- [ ]`)로 추적한다.

**목표:** `docs/design/code-repair-pipeline.md` 설계의 Phase 1~3 전부(오답노트, 버그 유형 필터, 문제 진행 상태 저장, 오류 메시지 표시 포함)와 향후 확장(복합 버그, 오답노트 이력, 3단계 힌트, 초기화 버튼, 학부모 통계, 코드 복사/공유, 결과 시각화 강화, 난이도 필터, app 테스트화, 연속 진행, 콘텐츠 가이드)을 구현한다.

**아키텍처:** 실행 엔진(`js/runner.js`), 저장(`js/storage.js`)은 DOM 없이 동작하는 순수 모듈로 만들고, 화면 전환·편집 상태·이벤트는 `js/app.js`가 담당한다. 문제·버그 유형은 JSON 파일(`content/packs/code-repair.json`, `content/bug-types.json`)로 로드한다.

**기술 스택:** HTML5, CSS3, Vanilla JavaScript(ES Modules), Node.js 20+의 `node:test`(테스트 전용). 외부 라이브러리, 번들러, 서버, API 없음.

**명세:** `docs/design/code-repair-pipeline.md`

---

## Global Constraints

- **서버·API·빌드 도구를 추가하지 않는다.** 앱은 정적 파일만으로 동작해야 한다.
- **ES Modules를 사용한다.** `index.html`은 `<script type="module" src="js/app.js">`로 로드한다.
- **콘텐츠 JSON은 fetch로 로드한다.** `file://`에서는 ES Module 자체가 차단되므로 로컬 확인은 `python3 -m http.server` 사용을 전제로 한다.
- **runner 규약:** 코드의 마지막 줄이 결과를 계산하는 표현식이어야 한다. `runner.js`는 코드를 함수로 감싸 실행하고, 마지막 표현식의 결과를 반환한다. 예외가 나면 결과 문자열을 `에러: ...`로 표시한다.
- **저장 키:** `code-repair-pipeline:v1`. 상태는 `{ completed: [], notes: {} }` 형태를 가진다.
- **접근성:** 모든 조작은 키보드로 가능해야 하고, 결과는 `aria-live`로 알린다. 텍스트 비교(불일치 강조)와 함께 텍스트를 제공한다. `prefers-reduced-motion`에서는 애니메이션을 끈다.
- **한국어 UI.** 화면에 노출하는 문구는 중학 2~고등 2학년이 읽을 수 있는 짧은 한국어로 쓴다.
- **문서 위치:** 구현 계획·업데이트 내역·QA 체크리는 프로젝트 `docs/`에 둔다.

---

## Scope Decisions (설계 문서 해석)

1. **파일 경로:** 설계 문서의 `apps/code-repair-pipeline/`를 그대로 따른다.
2. **콘텐츠 로드 방식:** `content/packs/code-repair.json`과 `content/bug-types.json`은 fetch로 로드한다.
3. **runner 규약:** 코드 마지막 줄이 표현식이면, `code + '\n;return (' + 마지막줄 + ');'`를 함수 본문으로 만들어 실행한다. 마지막 줄이 표현식이 아니면 실행 결과를 `에러: ...`로 표시한다.
4. **문제 수:** 8개 기본 + 복합 버그 2개(r9, r10) + 추가 2개(r11, r12) = 12개. 기본 구성은 오타 3(함수명·변수명·구문), 연산자 2(`=` 대신 `==`, `&` 대신 `&&`), 조건 1(조건 누락), 인덱스 1(off-by-one), 초기화 1(미정의 변수), 구문 오류 1, 추가 인덱스 1(r11), 추가 초기화 1(r12).
5. **오답노트:** 같은 localStorage 키의 `notes`를 실행 이력 형태로 확장한다. `notes[id]` = `{ count, records: [{ at, before, after, expected }] }`.
6. **업데이트 내역:** `data/updates.js`(ES 모듈)와 `docs/UPDATELOG.md`에 같은 항목을 둔다.
7. **오류 메시지 표시:** 런타임 예외·구문 오류가 발생한 문제를 포함해, 모든 실행 결과를 문자열로 표시한다.
8. **힌트 후 실패의 진행:** 힌트를 봤다고 실패해도 자동으로 다음 문제로 넘어가지 않는다. 문제 이동은 학생의 선택이다.
9. **복합 문제 표현:** 복합 버그 문제는 `bugLines`(배열, 1-based 줄 번호)를 추가하고, 힌트·버그 위치 표시는 모든 줄을 보여준다.
10. **난이도 필터:** 각 문제에 `level`(1|2|3)을 추가하고, 홈 필터에 난이도 옵션을 둔다.
11. **코드 복사/공유:** 클립보드 API와 `encodeURIComponent(JSON)` 기반 공유 URL을 사용한다(외부 라이브러리 없음).
12. **app.js 테스트화:** 화면 렌더·빌드 함수는 DOM 의존 없이 분리해 `node --test`로 검증한다.

---

## File Map

```
apps/code-repair-pipeline/
├── index.html
├── styles.css
├── package.json
├── .gitignore
├── js/
│   ├── app.js                 # 화면 전환, 편집 상태, 이벤트, 콘텐츠 로드
│   ├── runner.js              # 코드 실행 엔진 (순수 함수)
│   └── storage.js             # localStorage + 메모리 폴백, 진행 상태/오답노트
├── content/
│   ├── packs/code-repair.json # 문제 목록 (12개)
│   └── bug-types.json
├── data/
│   └── updates.js
└── tests/
    ├── runner.test.js
    ├── content.test.js
    ├── storage.test.js
    └── app.test.js

docs/
├── IMPLEMENTATION_PLAN.md
├── UPDATELOG.md
├── QA_CHECKLIST.md
├── CONTENT_GUIDE.md
└── design/code-repair-pipeline.md
```

**각 파일의 책임**

- `runner.js`: 코드 실행 엔진. 마지막 표현식 추출, 함수 래핑 실행, 예외 처리, 결과 포맷, 기대 출력 비교.
- `storage.js`: 저장 스키마, 완료 목록, 오답노트 이력, 메모리 폴밭.
- `app.js`: 콘텐츠 로드, 홈(문제 목록·버그 유형·난이도 필터), 문제 화면(수정 전 코드, 수정 후 코드 textarea, 실행, 결과 비교, 힌트 3단계, 오답노트 이력, 코드 복사/공유, 다음 문제), 업데이트 모달.

---

## Task 목록

### Task 1: 프로젝트 뼈대와 스켈레톤

**Files:**
- Create: `apps/code-repair-pipeline/package.json`
- Create: `apps/code-repair-pipeline/.gitignore`
- Create: `apps/code-repair-pipeline/index.html`
- Create: `apps/code-repair-pipeline/styles.css`
- Create(empty): `apps/code-repair-pipeline/js/app.js`, `js/runner.js`, `js/storage.js`
- Create(empty): `apps/code-repair-pipeline/tests/runner.test.js`, `tests/content.test.js`, `tests/storage.test.js`

**Interfaces:**
- Produces: `npm test`가 동작하는 Node 테스트 환경, `index.html` 셸(헤더, `#main`, 업데이트 모달 `<dialog>`, `aria-live` 영역).

- [x] **Step 1: `package.json` 작성**

```json
{
  "name": "code-repair-pipeline",
  "version": "0.1.0",
  "private": true,
  "description": "깨진 코드를 고쳐 실행 결과를 검증하는 파이프라인 학습 게임",
  "type": "module",
  "scripts": {
    "test": "node --test",
    "start": "python3 -m http.server 8000"
  },
  "engines": {
    "node": ">=20"
  }
}
```

- [x] **Step 2: `.gitignore` 작성** (`.DS_Store`, `node_modules/`)

- [x] **Step 3: `index.html` 셸 작성**

```html
<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#0f1b2d">
  <title>코드 수리 파이프라인</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <a class="skip-link" href="#main">본문으로 건너뛰기</a>
  <div class="app">
    <header class="app-header">
      <button type="button" class="brand" data-action="home">코드 수리 파이프라인</button>
    </header>
    <main id="main" tabindex="-1"></main>
  </div>
  <dialog id="updatesDialog" class="modal">
    <h2>업데이트 내역</h2>
    <ol id="updatesList"></ol>
    <button type="button" id="closeUpdates" data-action="close-updates">닫기</button>
  </dialog>
  <div id="liveRegion" class="sr-only" aria-live="polite" aria-atomic="true"></div>
  <script type="module" src="js/app.js"></script>
</body>
</html>
```

- [x] **Step 4: `styles.css` 기본 토큰과 셸 작성**

디자인 토큰(CSS 변수)과 기본 요소 스타일, `.sr-only`, skip link, `:focus-visible`, `prefers-reduced-motion` 처리를 포함한다.

### Task 2: 실행 엔진 (runner.js)

**Files:**
- Create: `apps/code-repair-pipeline/js/runner.js`

**Interfaces:**
- Produces: `run(code)`, `extractLastExpression(code)`, `formatResult(value)`, `matchesExpected(actual, expected)`.

- [x] **Step 1: `extractLastExpression(code)` 작성**

코드를 줄 단위로 나눠, 빈 줄과 주석 줄을 건너뛴 마지막 줄을 반환한다. 마지막 줄이 표현식(세미콜론 없음)이 아니면 `null`을 반환한다.

- [x] **Step 2: `run(code)` 작성**

1. 마지막 표현식이 없으면 `{ ok: false, result: '에러: ...' }`를 반환한다.
2. 있으면 `code + '\n;return (' + last + ');'`를 함수 본문으로 `new Function`으로 만들어 실행한다.
3. 실행 값이 나오면 `formatResult(value)`로 문자열화해 `{ ok: true, result }`를 반환한다.
4. 예외가 나면 `{ ok: false, result: '에러: <메시지>' }`를 반환한다.

- [x] **Step 3: `formatResult(value)` 작성**

`undefined`는 `undefined`, `null`은 `null`, 객체는 JSON 문자열, 그 외는 `String(value)`로 변환한다.

- [x] **Step 4: `matchesExpected(actual, expected)` 작성**

`actual === expected`이면 `true`를 반환한다.

### Task 3: 저장 모듈 (storage.js)

**Files:**
- Create: `apps/code-repair-pipeline/js/storage.js`

**Interfaces:**
- Produces: `getState()`, `isCompleted(id)`, `setCompleted(id)`, `getNotes()`, `addNote(id, note)`, `resetProgress()`.

- [x] **Step 1: 저장 키 `code-repair-pipeline:v1`과 기본 상태 `{ completed: [], notes: {} }` 정의**

- [x] **Step 2: localStorage 로드/저장, 실패 시 메모리 폴백 구현**

- [x] **Step 3: 완료 목록 추가(`setCompleted`), 오답노트 저장(`addNote`) 구현**

### Task 4: 콘텐츠 데이터

**Files:**
- Create: `apps/code-repair-pipeline/content/packs/code-repair.json`
- Create: `apps/code-repair-pipeline/content/bug-types.json`

**Interfaces:**
- Produces: 문제 배열(8개), 버그 유형 배열(5개).

- [x] **Step 1: `content/bug-types.json`에 `["오타", "연산자", "조건", "인덱스", "초기화"]` 작성**

- [x] **Step 2: `content/packs/code-repair.json`에 8개 문제 작성(이후 r11, r12 추가)**

각 문제는 `id`, `title`, `language: "javascript"`, `brokenCode`, `fixedCode`, `expectedOutput`, `bugTypes`, `hints`, (선택) `bugLine`을 가진다. `fixedCode` 실행 결과가 `expectedOutput`과 일치하고, `brokenCode` 결과는 다르거나 `에러:`로 시작한다.

문제 구성:
1. `r1` 함수명 오타(오타) — `summ`/`sum`, 기대 `7`
2. `r2` 변수명 오타(오타) — `c`/`b`, 기대 `20`
3. `r3` 대입과 비교(연산자) — `if (a = b)`/`if (a == b)`, 기대 `5`
4. `r4` 논리 AND(연산자) — `if (a & b)`/`if (a && b)`, 기대 `103`
5. `r5` 조건 누락(조건) — 조건 블록 없음/`if (n > 5)` 블록, 기대 `8`
6. `r6` 배열 인덱스 범위(인덱스) — `arr[3]`/`arr[2]`, 기대 `30`
7. `r7` 변수 초기화 누락(초기화) — `double(z)`/`double(4)`, 기대 `8`
8. `r8` 괄호 누락(오타) — 구문 오류/`function sum(a, b)`, 기대 `7`

### Task 5: 업데이트 내역 데이터

**Files:**
- Create: `apps/code-repair-pipeline/data/updates.js`
- Create: `docs/UPDATELOG.md`

**Interfaces:**
- Produces: `UPDATES` 배열(날짜별 항목), `docs/UPDATELOG.md`.

- [x] **Step 1: `data/updates.js`에 오늘 날짜(2026-12-13) 항목을 `UPDATES`로 작성**

- [x] **Step 2: `docs/UPDATELOG.md`를 `# 업데이트 내역` 헤더와 `## 2026-12-13` 섹션으로 작성**

### Task 6: 앱 화면 (app.js) — 홈과 문제 목록

**Files:**
- Create: `apps/code-repair-pipeline/js/app.js`

**Interfaces:**
- Produces: 홈(제목, 총 N개, 버그 유형 필터, 문제 목록), 문제 선택, 업데이트 모달 열기.

- [x] **Step 1: 콘텐츠 fetch(`content/packs/code-repair.json`, `content/bug-types.json`) 로드**

- [x] **Step 2: 홈 렌더링**

  제목, `총 N개 문제`, 버그 유형 필터 `<select>`, 문제 목록(`<ul>`/`<li>`), `업데이트 내역` 버튼.

- [x] **Step 3: 이벤트 위임**

  문제 버튼(`data-action="open-problem"`), 필터 변경, `data-action="toggle-updates"` 등.

### Task 7: 문제 화면 — 코드 편집, 실행, 결과 비교, 통과 처리

**Files:**
- Modify: `apps/code-repair-pipeline/js/app.js`

**Interfaces:**
- Produces: 문제 화면(수정 전 코드 `pre`, 수정 후 코드 textarea, 실행/힌트/결과 버튼), 결과 패널(수정 전/후 실행 결과), 통과 처리.

- [x] **Step 1: 문제 선택 시 수정 전 코드(brokenCode)를 `pre`로, 수정 후 코드 textarea의 초기값을 brokenCode로 표시**

- [x] **Step 2: `[실행]` 또는 textarea에서 `Ctrl+Enter`로 현재 코드로 실행**

  `runner.run(brokenCode)` 결과를 "수정 전 실행 결과", `runner.run(editor 값)` 결과를 "수정 후 실행 결과"로 표시한다.

- [x] **Step 3: 수정 후 결과가 `expectedOutput`과 일치하면 문제를 완료 처리(`setCompleted`)하고 "통과"를 표시한다.

### Task 8: 힌트, 오답노트, 오류 결과 표시

**Files:**
- Modify: `apps/code-repair-pipeline/js/app.js`

- [x] **Step 1: `[힌트]`로 힌트 패널 토글. 문제의 `bugLine`(있으면) 주변 코드 1~2개와 `hints`를 표시한다.**

- [x] **Step 2: 실행 결과가 `에러:`로 시작하면 그대로 결과에 표시한다(오류 메시지 표시 문제 지원).**

- [x] **Step 3: 실행마다 오답노트(`{ before, after, expected }`)를 저장(`addNote`)하고 문제 화면에 표시한다.**

### Task 9: 접근성 스타일

**Files:**
- Modify: `apps/code-repair-pipeline/styles.css`

- [x] **Step 1: 키보드 접근 가능한 버튼·선택·textarea, focus 표시, `aria-live` 결과 영역, 불일치 강조(`.mismatch`), `prefers-reduced-motion` 처리를 추가한다.**

### Task 10: 테스트

**Files:**
- Create: `apps/code-repair-pipeline/tests/runner.test.js`
- Create: `apps/code-repair-pipeline/tests/content.test.js`
- Create: `apps/code-repair-pipeline/tests/storage.test.js`

**Interfaces:**
- Produces: `npm test` 통과.

- [x] **Step 1: `runner.test.js`** — 정상 코드 실행 결과 반환, 예외 처리, 결과 비교 일치/불일치.

- [x] **Step 2: `content.test.js`** — 모든 문제의 `fixedCode` 실행 결과가 `expectedOutput`과 일치, `brokenCode` 결과가 다름, 스키마·버그 유형·중복 id 검증.

- [x] **Step 3: `storage.test.js`** — 기본 상태, 완료 추가/조회, 오답노트 저장, 메모리 폴밭.

### Task 11: 수동 QA 체크리스트 문서

**Files:**
- Create: `docs/QA_CHECKLIST.md`

- [x] **Step 1: 설계 문서 §9.2 수동 체크리스트를 그대로 정리해 `docs/QA_CHECKLIST.md`로 작성한다.**

### Task 12: 복합 버그 문제 추가

**Files:**
- Modify: `apps/code-repair-pipeline/content/packs/code-repair.json`

- [x] **Step 1: r9 "함수명 오타 + 조건 누락" 추가** — `bugTypes: ["오타", "조건"]`, `bugLines: [1, 5]`, `expectedOutput`은 fixedCode 실행 결과와 일치.
- [x] **Step 2: r10 "배열 인덱스 범위 + 초기화 누락" 추가** — `bugTypes: ["인덱스", "초기화"]`, `bugLines: [2, 4]`.
- [x] **Step 3: 기존 content 검증 규칙 유지** — 모든 문제의 `fixedCode` 결과가 `expectedOutput`과 일치, `brokenCode` 결과가 다르거나 `에러:`로 시작.

### Task 13: 오답노트 이력화

**Files:**
- Modify: `apps/code-repair-pipeline/js/storage.js`, `js/app.js`, `tests/storage.test.js`

- [x] **Step 1: 저장 스키마 확장** — `notes[id]`를 `{ count, records: [{ at, before, after, expected }] }`로 변경. `records`가 없으면 하위 호환용으로 마지막 기록을 단일 객체로 취급.
- [x] **Step 2: `addNote` 변경** — 실행마다 기록을 추가하고 `count`를 증가시킨다.
- [x] **Step 3: 문제 화면 오답노트에 이력 표시** — `count`와 최근 기록(수정 전/후 결과, 기대 출력)을 보여준다.

### Task 14: 힌트 3단계

**Files:**
- Modify: `apps/code-repair-pipeline/js/app.js`, `tests/app.test.js`(신규)

- [x] **Step 1: 힌트 단계 상태 추가** — 힌트 버튼 클릭 시 1단계(버그 위치 줄 번호) → 2단계(주변 코드 1~2개, `bugLines` 기준) → 3단계(설명 문장) 순으로 진행.
- [x] **Step 2: `bugLines` 기준 주변 코드 표시** — 복합 문제는 모든 `bugLines` 주변 줄을 표시.

### Task 15: 진행 상태 초기화 버튼

**Files:**
- Modify: `apps/code-repair-pipeline/js/app.js`, `styles.css`

- [x] **Step 1: 홈에 "진행 상태 초기화" 버튼 추가** — 클릭 시 확인 후 `resetProgress()` 호출, 홈 목록 갱신.

### Task 16: 학부모용 수정 횟수 통계

**Files:**
- Modify: `apps/code-repair-pipeline/js/storage.js`, `js/app.js`, `tests/storage.test.js`

- [x] **Step 1: 문제별 시도 횟수(`count`) 활용** — 홈에 "완료 N/10 · 평균 시도 M회" 요약 표시.

### Task 17: 코드 복사/공유

**Files:**
- Modify: `apps/code-repair-pipeline/js/app.js`, `styles.css`

- [x] **Step 1: "코드 복사" 버튼** — 수정 후 코드 textarea 옆에 추가. 클립보드 API로 복사하고, 실패 시 안내 문구를 표시.
- [x] **Step 2: "공유" 버튼** — 현재 문제의 수정 전/후 코드를 JSON으로 인코딩해 URL에 담아 복사(공유 URL 생성). 외부 라이브러리 없음.

### Task 18: 결과 시각화 강화 + aria-live

**Files:**
- Modify: `apps/code-repair-pipeline/js/app.js`, `styles.css`

- [x] **Step 1: 불일치 강조 유지** — `.mismatch` 클래스를 결과 값에 유지.
- [x] **Step 2: aria-live 텍스트 확장** — 결과 패널 외에 `#liveRegion`에 "수정 전: ... / 수정 후: ... / 기대 출력: ..." 형태의 전체 텍스트를 안내.

### Task 19: 난이도 필터

**Files:**
- Modify: `apps/code-repair-pipeline/content/packs/code-repair.json`, `js/app.js`, `tests/content.test.js`

- [x] **Step 1: 각 문제에 `level`(1|2|3) 추가.**
- [x] **Step 2: 홈 필터에 난이도 옵션 추가.**

### Task 20: app.js 테스트화

**Files:**
- Create: `apps/code-repair-pipeline/tests/app.test.js`
- Modify: `js/app.js`, `tests/*.test.js`

- [x] **Step 1: 화면 빌더 함수를 DOM 의존 없이 export** (예: `buildHomeHtml`, `buildProblemHtml`, `buildHintHtml`, `currentEditorCode`).
- [x] **Step 2: `tests/app.test.js`로 렌더 HTML 문자열과 힌트 단계 로직 검증.**

### Task 21: 연속 진행 ("다음 문제")

**Files:**
- Modify: `apps/code-repair-pipeline/js/app.js`

- [x] **Step 1: 문제 화면에 "다음 문제" 버튼 추가** — 현재 문제가 통과 상태면 다음 미완료 문제를 연다.

### Task 22: 완료 후 재실행 UX

**Files:**
- Modify: `apps/code-repair-pipeline/js/app.js`

- [x] **Step 1: 완료 문제도 코드 편집·실행 가능** — 완료 표시는 유지하고, 결과가 다시 기대와 일치하면 "통과"가 유지된다.

### Task 23: 콘텐츠 추가 워크플로 문서화

**Files:**
- Create: `docs/CONTENT_GUIDE.md`

- [x] **Step 1: 문제 JSON 필드 규칙, 검증 테스트 자동 적용 방법, 중복 방지 규칙을 정리.**

---

## 런타임 규약 (runner.js)

1. 코드의 마지막 줄이 표현식이면, `runner.run(code)`는 그 표현식의 값을 반환한다.
2. 예외가 나면 결과는 `에러: <메시지>` 문자열이다.
3. `expectedOutput`과 `runner.matchesExpected(실제결과, expectedOutput)`로 일치 여부를 판정한다.

## 테스트 계획 (개요)

- 단위 테스트: `node --test` (runner, content, storage, app).
- 수동 테스트: `docs/QA_CHECKLIST.md`.

## 문서

- `docs/UPDATELOG.md`: 작업 내역 기록.
- `docs/IMPLEMENTATION_PLAN.md`: 이 문서.
