import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run, extractLastExpression, formatResult, matchesExpected } from '../js/runner.js';

test('정상 코드 실행 결과 반환', () => {
  const result = run('const a = 2;\na + 3');
  assert.equal(result.ok, true);
  assert.equal(result.result, '5');
});

test('함수 정의 후 호출한 결과 반환', () => {
  const code = 'function double(x) {\n  return x * 2;\n}\ndouble(4)';
  const result = run(code);
  assert.equal(result.ok, true);
  assert.equal(result.result, '8');
});

test('예외 처리: 정의되지 않은 함수 호출', () => {
  const result = run('sum(1, 2)');
  assert.equal(result.ok, false);
  assert.ok(result.result.startsWith('에러:'));
});

test('예외 처리: 런타임 예외', () => {
  const code = 'if (true) { throw new Error("boom"); }\n1';
  const result = run(code);
  assert.equal(result.ok, false);
  assert.equal(result.result, '에러: boom');
});

test('extractLastExpression: 마지막 표현식 반환', () => {
  const code = 'const a = 1;\n// 주석\na + 1';
  assert.equal(extractLastExpression(code), 'a + 1');
  assert.equal(extractLastExpression('const a = 1;'), null);
});

test('extractLastExpression: 마지막 줄이 주석이면 그 위의 마지막 표현식을 사용한다', () => {
  const code = 'const a = 1;\n// 주석';
  assert.equal(extractLastExpression(code), null);
  const code2 = 'const a = 1;\n// 끝 주석\na + 1';
  assert.equal(extractLastExpression(code2), 'a + 1');
});

test('run: 마지막 줄에 표현식이 없으면 에러를 반환한다', () => {
  const result = run('const a = 1;');
  assert.equal(result.ok, false);
  assert.ok(result.result.startsWith('에러:'));
  const result2 = run('// 주석만 있는 코드');
  assert.equal(result2.ok, false);
  assert.ok(result2.result.startsWith('에러:'));
});

test('formatResult: 값 타입별 문자열 변환', () => {
  assert.equal(formatResult(5), '5');
  assert.equal(formatResult('hi'), 'hi');
  assert.equal(formatResult(undefined), 'undefined');
  assert.equal(formatResult(null), 'null');
  assert.equal(formatResult({ a: 1 }), '{"a":1}');
});

test('matchesExpected: 결과와 기대 출력 비교', () => {
  assert.equal(matchesExpected('5', '5'), true);
  assert.equal(matchesExpected('6', '5'), false);
});
