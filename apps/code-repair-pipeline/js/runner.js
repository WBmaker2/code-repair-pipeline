// runner.js — 코드 실행 엔진. DOM을 모르는 순수 함수.

// 코드의 마지막 줄(빈 줄·주석 줄 제외)을 반환한다.
// 코드 규약: 마지막 줄이 결과를 계산하는 표현식이어야 한다.
export function extractLastExpression(code) {
  if (typeof code !== 'string') {
    return null;
  }
  const lines = code.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].trim();
    if (line === '' || line.startsWith('//')) {
      continue;
    }
    // 마지막 줄이 표현식(세미콜론 없음)이 아니면 결과 표현식이 없다.
    if (line.includes(';')) {
      return null;
    }
    return line;
  }
  return null;
}

// 실행 결과 값을 화면에 표시할 문자열로 바꾼다.
export function formatResult(value) {
  if (value === undefined) {
    return 'undefined';
  }
  if (value === null) {
    return 'null';
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}

// 코드 하나를 실행하고 결과 문자열을 반환한다.
// 정상 실행: { ok: true, result: "..." }
// 예외/구문 오류: { ok: false, result: "에러: ..." }
export function run(code) {
  try {
    const last = extractLastExpression(code);
    if (last === null) {
      throw new SyntaxError('코드 마지막 줄에 실행 결과 표현식이 없습니다.');
    }
    // 코드 실행 후 마지막 표현식의 값을 반환한다.
    // 예: code + '\n;return (sum(3, 4));'
    const source = code + '\n;return (' + last + ');';
    const factory = new Function(source);
    const value = factory();
    return { ok: true, result: formatResult(value) };
  } catch (error) {
    const message = error && error.message ? error.message : String(error);
    return { ok: false, result: '에러: ' + message };
  }
}

// 실제 결과와 expectedOutput을 비교한다.
export function matchesExpected(actual, expected) {
  return actual === expected;
}
