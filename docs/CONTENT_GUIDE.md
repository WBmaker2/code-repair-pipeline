# 콘텐츠 가이드

콘텐츠는 `content/packs/code-repair.json`(문제 목록)과 `content/bug-types.json`(버그 유형 목록)에 있다. 문제·버그 유형은 fetch로 로드한다.

## 문제 JSON 필드 규칙

필수 필드:

- `id`: 문자열. 문제를 식별하는 고유 값 (중복 금지).
- `title`: 문자열. 화면에 표시하는 문제 제목.
- `language`: `"javascript"`로 고정.
- `level`: `1` | `2` | `3`. 난이도.
- `brokenCode`: 문자열. 버그가 포함된 코드.
- `fixedCode`: 문자열. 고쳐야 할 코드. 실행 결과가 `expectedOutput`과 일치해야 한다.
- `expectedOutput`: 문자열. `fixedCode` 실행 결과와 같아야 한다.
- `bugTypes`: 배열. `content/bug-types.json`에 있는 값만 사용할 수 있다.
- `hints`: 배열. 1개 이상.

선택 필드:

- `bugLine`: 숫자. 1-based 줄 번호 (단일 버그 문제용).
- `bugLines`: 배열. 1-based 줄 번호 (복합 버그 문제용).

## 검증 테스트 자동 적용 방법

`tests/content.test.js`가 `npm test` 시 자동으로 다음을 검증한다.

- 모든 문제의 `fixedCode` 실행 결과가 `expectedOutput`과 일치한다.
- 모든 문제의 `brokenCode` 결과가 `expectedOutput`과 다르거나 `에러:`로 시작한다.
- `id` 중복이 없다.
- `level`이 `1` | `2` | `3`이다.
- `bugLine`/`bugLines`의 줄 번호가 코드 줄 범위 안에 있다.
- `bugTypes`가 버그 유형 목록에 있다.

## 중복 방지 규칙

- 같은 `id`를 두 번 쓰지 않는다. 테스트가 중복 id를 실패 처리한다.
- 같은 문제를 두 번 만들지 않는다. 문제 구성은 설계 문서의 데일리 구성을 따른다.
- 복합 버그 문제는 `bugLines`(배열)로 표시 줄을 알리고, 힌트 주변 코드는 `bugLines` 기준으로 만든다.
