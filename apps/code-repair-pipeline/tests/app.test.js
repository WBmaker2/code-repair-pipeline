import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  buildHomeHtml,
  buildProblemHtml,
  buildHintHtml,
  currentEditorCode,
  advanceHintStep,
  progressSummaryText
} from '../js/app.js';

const packUrl = new URL('../content/packs/code-repair.json', import.meta.url);
const bugTypesUrl = new URL('../content/bug-types.json', import.meta.url);
const pack = JSON.parse(readFileSync(fileURLToPath(packUrl), 'utf8'));
const bugTypes = JSON.parse(readFileSync(fileURLToPath(bugTypesUrl), 'utf8'));

const noCompleted = function () { return false; };
const noNote = function () { return false; };

test('buildHomeHtml: 제목, 총 개수, 필터, 문제 목록, 초기화 버튼을 포함한다', () => {
  const html = buildHomeHtml({
    problems: pack,
    bugTypes: bugTypes,
    isCompleted: noCompleted,
    hasNote: noNote,
    progressText: '완료 0/10 · 평균 시도 0회'
  });
  assert.ok(html.includes('총 12개 문제'));
  assert.ok(html.includes('학습 언어: JavaScript'));
  assert.ok(html.includes('id="bugTypeFilter"'));
  assert.ok(html.includes('id="levelFilter"'));
  assert.ok(html.includes('data-action="open-problem"'));
  assert.ok(html.includes('진행 상태 초기화'));
  assert.ok(html.includes('업데이트 내역'));
});

test('buildHomeHtml: 버그 유형 필터로 문제가 걸러진다', () => {
  const html = buildHomeHtml({
    problems: pack,
    bugTypes: bugTypes,
    currentFilter: '오타',
    isCompleted: noCompleted,
    hasNote: noNote
  });
  const count = (html.match(/data-action="open-problem"/g) || []).length;
  assert.equal(count, 4); // r1, r2, r8, r9(오타 포함)
});

test('buildHomeHtml: 난이도 필터로 문제가 걸러진다', () => {
  const html = buildHomeHtml({
    problems: pack,
    bugTypes: bugTypes,
    currentLevelFilter: '3',
    isCompleted: noCompleted,
    hasNote: noNote
  });
  const count = (html.match(/data-action="open-problem"/g) || []).length;
  assert.equal(count, 2); // r9, r10
});

test('buildProblemHtml: 문제 화면 요소를 포함한다', () => {
  const html = buildProblemHtml({ problem: pack[0], nextProblemId: 'r2' });
  assert.ok(html.includes('수정 전 코드'));
  assert.ok(html.includes('id="codeEditor"'));
  assert.ok(html.includes('data-action="run"'));
  assert.ok(html.includes('data-action="copy-code"'));
  assert.ok(html.includes('data-action="share"'));
  assert.ok(html.includes('data-action="next-problem"'));
  assert.ok(!html.includes('data-action="next-problem" hidden'));
  // 다음 문제가 없으면 hidden
  const html2 = buildProblemHtml({ problem: pack[pack.length - 1], nextProblemId: null });
  assert.ok(html2.includes('data-action="next-problem" hidden'));
});

test('buildHintHtml: 힌트 3단계를 제공한다', () => {
  const r1 = pack[0];
  const step1 = buildHintHtml(r1, 1);
  assert.ok(step1.includes('버그 위치 줄: 1'));
  const step2 = buildHintHtml(r1, 2);
  assert.ok(step2.includes('1 | function summ(a, b) {'));
  assert.ok(step2.includes('2 |   return a + b;'));
  const step3 = buildHintHtml(r1, 3);
  assert.ok(step3.includes('함수 선언문의 함수명이 summ로 되어 있다.'));

  // 복합 문제(r9)는 모든 줄을 보여준다
  const r9 = pack.find((p) => p.id === 'r9');
  const r9step2 = buildHintHtml(r9, 2);
  assert.ok(r9step2.includes('2 |   return a + b;'));
  assert.ok(r9step2.includes('5 | n'));
  const r9step1 = buildHintHtml(r9, 1);
  assert.ok(r9step1.includes('버그 위치 줄: 1, 5'));
});

test('advanceHintStep: 1→2→3→null', () => {
  assert.equal(advanceHintStep(1), 2);
  assert.equal(advanceHintStep(2), 3);
  assert.equal(advanceHintStep(3), null);
  assert.equal(advanceHintStep(0), 1);
});

test('currentEditorCode: editor 값 우선, 없으면 편집 상태 값', () => {
  assert.equal(currentEditorCode({ value: 'let a = 1;\na + 1' }), 'let a = 1;\na + 1');
  assert.equal(currentEditorCode(), '');
});

test('빌더 HTML은 이스케프 처리한다', () => {
  const evil = {
    id: 'x1',
    title: '<img src=x>',
    language: 'javascript',
    brokenCode: 'a < b',
    fixedCode: 'a < b',
    expectedOutput: '1',
    bugTypes: ['오타'],
    hints: ['<b>힌트</b>']
  };
  const homeHtml = buildHomeHtml({
    problems: [evil],
    bugTypes: ['오타'],
    isCompleted: noCompleted,
    hasNote: noNote
  });
  assert.ok(!homeHtml.includes('<img'));
  assert.ok(homeHtml.includes('&lt;img'));
  assert.ok(!homeHtml.includes('<b>'));

  const problemHtml = buildProblemHtml({ problem: evil, nextProblemId: null });
  assert.ok(!problemHtml.includes('<img'));
  assert.ok(problemHtml.includes('a &lt; b'));

  const hintHtml = buildHintHtml(evil, 3);
  assert.ok(!hintHtml.includes('<b>'));
  assert.ok(hintHtml.includes('&lt;b&gt;힌트&lt;/b&gt;'));
});

test('progressSummaryText: 완료 수와 평균 시도를 계산한다', () => {
  const problems = pack;
  const completedIds = ['r1', 'r3'];
  const isCompletedFn = function (id) { return completedIds.includes(id); };
  const notes = {};
  notes.r1 = { count: 2, records: [] };
  const getNotesFn = function () { return notes; };
  const text = progressSummaryText(problems, isCompletedFn, getNotesFn);
  assert.ok(text.startsWith('완료 2/12'));
  assert.ok(text.includes('평균 시도'));
});
