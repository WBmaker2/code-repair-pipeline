import { test } from 'node:test';
import assert from 'node:assert/strict';

class MockStorage {
  constructor() {
    this.map = new Map();
  }
  getItem(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }
  setItem(key, value) {
    this.map.set(key, String(value));
  }
  removeItem(key) {
    this.map.delete(key);
  }
}

globalThis.localStorage = new MockStorage();

const storage = await import('../js/storage.js');

test('기본 상태는 completed와 notes를 가진다', () => {
  const state = storage.getState();
  assert.deepEqual(state, { completed: [], notes: {} });
});

test('완료 목록에 id를 추가하고 조회할 수 있다', () => {
  storage.setCompleted('r1');
  assert.equal(storage.isCompleted('r1'), true);
  assert.equal(storage.isCompleted('r2'), false);
  const raw = globalThis.localStorage.getItem('code-repair-pipeline:v1');
  assert.ok(raw.includes('"r1"'));
});

test('오답노트를 실행 이력으로 저장한다', () => {
  storage.addNote('r1', { before: '에러: boom', after: '7', expected: '7' });
  const note = storage.getNotes().r1;
  assert.equal(note.count, 1);
  assert.equal(note.records.length, 1);
  assert.equal(note.records[0].before, '에러: boom');
  assert.equal(note.records[0].after, '7');
  assert.equal(note.records[0].expected, '7');
  assert.ok(typeof note.records[0].at === 'string');

  storage.addNote('r1', { before: '7', after: '7', expected: '7' });
  const note2 = storage.getNotes().r1;
  assert.equal(note2.count, 2);
  assert.equal(note2.records.length, 2);
  assert.equal(note2.records[1].before, '7');
});

test('records가 없으면 단일 기록 객체로 취급한다 (하위 호환)', async () => {
  globalThis.localStorage.setItem(
    'code-repair-pipeline:v1',
    JSON.stringify({ completed: [], notes: { r2: { before: '에러: x', after: '1', expected: '1' } } })
  );
  const legacy = await import('../js/storage.js?legacy');
  const note = legacy.getNotes().r2;
  assert.equal(note.count, 1);
  assert.equal(note.records.length, 1);
  assert.equal(note.records[0].before, '에러: x');
  assert.equal(note.records[0].expected, '1');
});

test('레거시 단일 기록에 addNote를 추가하면 records로 확장된다', async () => {
  globalThis.localStorage.setItem(
    'code-repair-pipeline:v1',
    JSON.stringify({ completed: [], notes: { r3: { before: '에러: x', after: '1', expected: '1' } } })
  );
  const legacy = await import('../js/storage.js?legacy2');
  legacy.addNote('r3', { before: '에러: x', after: '1', expected: '1' });
  const note = legacy.getNotes().r3;
  assert.equal(note.count, 2);
  assert.equal(note.records.length, 2);
  assert.equal(note.records[1].before, '에러: x');
});

test('resetProgress는 완료와 오답노트를 비운다', () => {
  storage.resetProgress();
  const state = storage.getState();
  assert.deepEqual(state, { completed: [], notes: {} });
});

test('localStorage가 없으면 메모리 폴백으로 동작한다', async () => {
  const prev = globalThis.localStorage;
  delete globalThis.localStorage;
  try {
    const memStorage = await import('../js/storage.js?mem');
    const s = memStorage.getState();
    assert.deepEqual(s, { completed: [], notes: {} });
    memStorage.setCompleted('r9');
    assert.equal(memStorage.isCompleted('r9'), true);
  } finally {
    globalThis.localStorage = prev;
  }
});
