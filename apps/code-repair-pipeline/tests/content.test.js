import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { run } from '../js/runner.js';

const packUrl = new URL('../content/packs/code-repair.json', import.meta.url);
const bugTypesUrl = new URL('../content/bug-types.json', import.meta.url);
const pack = JSON.parse(readFileSync(fileURLToPath(packUrl), 'utf8'));
const bugTypes = JSON.parse(readFileSync(fileURLToPath(bugTypesUrl), 'utf8'));

test('문제 목록과 버그 유형 목록이 배열이다', () => {
  assert.ok(Array.isArray(pack));
  assert.ok(Array.isArray(bugTypes));
  assert.equal(pack.length, 12);
  assert.equal(bugTypes.length, 5);
});

test('각 문제의 스키마가 올바르다', () => {
  const ids = new Set();
  for (const problem of pack) {
    assert.ok(problem.id);
    assert.equal(ids.has(problem.id), false, '중복 id: ' + problem.id);
    ids.add(problem.id);
    assert.equal(problem.language, 'javascript');
    assert.equal(typeof problem.title, 'string');
    assert.equal(typeof problem.brokenCode, 'string');
    assert.equal(typeof problem.fixedCode, 'string');
    assert.equal(typeof problem.expectedOutput, 'string');
    assert.ok(Array.isArray(problem.bugTypes) && problem.bugTypes.length > 0);
    for (const type of problem.bugTypes) {
      assert.ok(bugTypes.includes(type), '알 수 없는 버그 유형: ' + type);
    }
    assert.ok(Array.isArray(problem.hints) && problem.hints.length > 0);
    // level 검증 (1|2|3)
    assert.ok([1, 2, 3].includes(problem.level), 'level은 1, 2, 3이어야 한다: ' + problem.id);
    // bugLine / bugLines 범위 검증
    if (typeof problem.bugLine === 'number') {
      const lines = problem.brokenCode.split('\n');
      assert.ok(problem.bugLine >= 1 && problem.bugLine <= lines.length, 'bugLine 범위: ' + problem.id);
    }
    if (Array.isArray(problem.bugLines)) {
      const lines = problem.brokenCode.split('\n');
      for (const n of problem.bugLines) {
        assert.equal(typeof n, 'number', 'bugLines는 숫자: ' + problem.id);
        assert.ok(n >= 1 && n <= lines.length, 'bugLines 범위: ' + problem.id);
      }
    }
  }
});

test('복합 버그 문제는 bugLines 배열을 가진다', () => {
  const ids = new Set(pack.map((p) => p.id));
  for (const id of ['r9', 'r10']) {
    assert.ok(ids.has(id), '누락된 문제: ' + id);
  }
  const r9 = pack.find((p) => p.id === 'r9');
  const r10 = pack.find((p) => p.id === 'r10');
  assert.ok(Array.isArray(r9.bugLines) && r9.bugLines.length > 0);
  assert.deepEqual(r9.bugTypes, ['오타', '조건']);
  assert.ok(Array.isArray(r10.bugLines) && r10.bugLines.length > 0);
  assert.deepEqual(r10.bugTypes, ['인덱스', '초기화']);
});

test('모든 문제의 fixedCode 실행 결과가 expectedOutput과 일치한다', () => {
  for (const problem of pack) {
    const result = run(problem.fixedCode);
    assert.equal(result.ok, true, problem.id + ': ' + result.result);
    assert.equal(result.result, problem.expectedOutput, problem.id);
  }
});

test('모든 문제의 brokenCode 결과는 기대 출력과 다르거나 에러다', () => {
  for (const problem of pack) {
    const result = run(problem.brokenCode);
    const differs = !(result.ok && result.result === problem.expectedOutput);
    assert.ok(differs, problem.id + ': brokenCode가 기대 출력과 같다');
  }
});
