// storage.js — localStorage + 메모리 폴백. 진행 상태와 오답노트 이력을 저장한다.

const STORAGE_KEY = 'code-repair-pipeline:v1';

let memory = null;

function defaultState() {
  return { completed: [], notes: {} };
}

function normalize(parsed) {
  if (!parsed || typeof parsed !== 'object') {
    return defaultState();
  }
  return {
    completed: Array.isArray(parsed.completed)
      ? parsed.completed.filter((id) => typeof id === 'string')
      : [],
    notes: parsed.notes && typeof parsed.notes === 'object' ? normalizeNotesMap(parsed.notes) : {}
  };
}

// 저장된 notes를 { count, records } 형태로 정규화한다.
function normalizeNotesMap(notes) {
  const out = {};
  for (const key of Object.keys(notes)) {
    out[key] = normalizeNote(notes[key]);
  }
  return out;
}

// notes[id]를 { count, records: [{ at, before, after, expected }] } 형태로 맞춘다.
// records가 없으면 하위 호환용으로 마지막 기록을 단일 객체로 취급한다.
function normalizeNote(entry) {
  if (!entry || typeof entry !== 'object') {
    return { count: 0, records: [] };
  }
  if (Array.isArray(entry.records)) {
    return {
      count: typeof entry.count === 'number' ? entry.count : entry.records.length,
      records: entry.records
    };
  }
  return {
    count: typeof entry.count === 'number' ? entry.count : 1,
    records: [entry]
  };
}

function load() {
  try {
    const raw = globalThis.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return memory || defaultState();
    }
    return normalize(JSON.parse(raw));
  } catch (error) {
    // localStorage를 쓸 수 없으면 메모리에만 보관한다.
    return memory || defaultState();
  }
}

function persist(state) {
  memory = state;
  try {
    globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    // 저장 실패 시에도 메모리에 보관한다.
  }
  return state;
}

// 저장된 상태를 반환한다. 없으면 메모리 폴백으로 동작한다.
export function getState() {
  if (!memory) {
    memory = load();
  }
  return memory;
}

export function isCompleted(id) {
  const state = getState();
  return state.completed.includes(id);
}

export function setCompleted(id) {
  const state = getState();
  if (!state.completed.includes(id)) {
    state.completed.push(id);
  }
  return persist(state);
}

export function getNotes() {
  return getState().notes || {};
}

// 실행마다 기록을 추가하고 count를 증가시킨다.
// note: { before, after, expected }
export function addNote(id, note) {
  const state = getState();
  if (!state.notes) {
    state.notes = {};
  }
  let entry = state.notes[id];
  if (!entry || typeof entry !== 'object') {
    entry = { count: 0, records: [] };
  } else {
    entry = normalizeNote(entry);
  }
  if (!Array.isArray(entry.records)) {
    entry.records = [];
  }
  entry.count = (typeof entry.count === 'number' ? entry.count : entry.records.length) + 1;
  entry.records = entry.records.concat([
    { at: new Date().toISOString(), before: note.before, after: note.after, expected: note.expected }
  ]);
  state.notes[id] = entry;
  return persist(state);
}

export function resetProgress() {
  return persist(defaultState());
}
