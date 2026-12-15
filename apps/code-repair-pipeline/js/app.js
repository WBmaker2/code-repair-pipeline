// app.js — 화면 전환, 편집 상태, 이벤트, 콘텐츠 로드.

import { run, matchesExpected } from './runner.js';
import { isCompleted, setCompleted, getNotes, addNote, resetProgress } from './storage.js';
import { UPDATES } from '../data/updates.js';

// ---------- 상태 ----------
let problems = [];
let bugTypes = [];
let currentFilter = '전체보기';
let currentLevelFilter = '전체보기';
let currentProblem = null;
let editorValue = '';
let beforeResult = null;
let afterResult = null;
let hintVisible = false;
let hintStep = 0;
let resultVisible = true;

// ---------- DOM 참조 (문서가 없으면 null) ----------
function dom(id) {
  if (typeof document === 'undefined') {
    return null;
  }
  return document.getElementById(id);
}

const main = dom('main');
const updatesDialog = dom('updatesDialog');
const updatesList = dom('updatesList');
const liveRegion = dom('liveRegion');

// ---------- 유틸 ----------
function escapeHtml(text) {
  if (text === null || text === undefined) {
    return '';
  }
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('JSON 로드 실패: ' + url);
  }
  return response.json();
}

// 문제의 버그 줄 번호 목록 (bugLines 우선, 없으면 bugLine).
function bugLineList(problem) {
  if (Array.isArray(problem.bugLines) && problem.bugLines.length > 0) {
    return problem.bugLines.slice();
  }
  if (typeof problem.bugLine === 'number') {
    return [problem.bugLine];
  }
  return [];
}

// ---------- 화면 빌더 (DOM 의존 없이 동작) ----------

// 홈 HTML을 만든다.
export function buildHomeHtml(options) {
  const problems = options.problems || [];
  const bugTypes = options.bugTypes || [];
  const currentFilter = options.currentFilter || '전체보기';
  const currentLevelFilter = options.currentLevelFilter || '전체보기';
  const isCompletedFn = options.isCompleted || function () { return false; };
  const hasNoteFn = options.hasNote || function () { return false; };
  const progressText = options.progressText;

  const filtered = problems.filter((p) => {
    if (currentFilter !== '전체보기' && !(p.bugTypes || []).includes(currentFilter)) {
      return false;
    }
    if (currentLevelFilter !== '전체보기' && String(p.level) !== currentLevelFilter) {
      return false;
    }
    return true;
  });

  let bugOptions = '<option value="전체보기"' + (currentFilter === '전체보기' ? ' selected' : '') + '>전체보기</option>';
  for (const type of bugTypes) {
    bugOptions += '<option value="' + escapeHtml(type) + '"' + (currentFilter === type ? ' selected' : '') + '>' + escapeHtml(type) + '</option>';
  }

  let levelOptions = '<option value="전체보기"' + (currentLevelFilter === '전체보기' ? ' selected' : '') + '>전체보기</option>';
  for (const level of ['1', '2', '3']) {
    levelOptions += '<option value="' + level + '"' + (currentLevelFilter === level ? ' selected' : '') + '>' + level + '</option>';
  }

  let itemsHtml = '';
  if (filtered.length === 0) {
    itemsHtml = '<li>해당 조건의 문제가 없습니다.</li>';
  } else {
    itemsHtml = filtered.map((p) => {
      let statusHtml = '';
      if (isCompletedFn(p.id)) {
        statusHtml += '<span class="status completed">완료</span>';
      }
      if (hasNoteFn(p.id)) {
        statusHtml += '<span class="status note">오답 기록 있음</span>';
      }
      return '<li class="problem-item">' +
        '<button type="button" class="problem-title" data-action="open-problem" data-id="' + escapeHtml(p.id) + '">' + escapeHtml(p.title) + '</button>' +
        '<span class="bug-type-chip">' + escapeHtml((p.bugTypes || []).join(', ')) + '</span>' +
        (typeof p.level === 'number' ? '<span class="level-chip">L' + p.level + '</span>' : '') +
        statusHtml +
      '</li>';
    }).join('');
  }

  return '<section class="home">' +
    '<h1>코드 수리 파이프라인</h1>' +
    '<p class="home-summary">총 ' + problems.length + '개 문제</p>' +
    '<p class="home-summary">학습 언어: JavaScript</p>' +
    (progressText ? '<p class="home-summary">' + escapeHtml(progressText) + '</p>' : '') +
    '<div class="home-controls">' +
    '<label for="bugTypeFilter">버그 유형 필터</label>' +
    '<select id="bugTypeFilter">' + bugOptions + '</select>' +
    '<label for="levelFilter">난이도 필터</label>' +
    '<select id="levelFilter">' + levelOptions + '</select>' +
    '</div>' +
    '<ul id="problemList" class="problem-list">' + itemsHtml + '</ul>' +
    '<div class="home-actions">' +
    '<button type="button" id="updatesButton" data-action="toggle-updates">업데이트 내역</button>' +
    '<button type="button" id="resetProgress" data-action="reset-progress">진행 상태 초기화</button>' +
    '</div>' +
  '</section>';
}

// 문제 화면 HTML을 만든다.
export function buildProblemHtml(options) {
  const problem = options.problem;
  const nextProblemId = options.nextProblemId || null;
  const resultVisible = options.resultVisible !== false;

  let nextButton = '<button type="button" data-action="next-problem"';
  if (!nextProblemId) {
    nextButton += ' hidden';
  }
  nextButton += '>다음 문제</button>';

  return '<section class="problem" data-id="' + escapeHtml(problem.id) + '">' +
    '<div class="problem-header">' +
    '<button type="button" class="back" data-action="home">← 홈</button>' +
    '<h1>' + escapeHtml(problem.title) + '</h1>' +
    '<p class="problem-meta">버그 유형: ' + escapeHtml((problem.bugTypes || []).join(', ')) +
      (typeof problem.level === 'number' ? ' · 난이도 L' + problem.level : '') + '</p>' +
    '</div>' +
    '<div class="code-block">' +
    '<h2>수정 전 코드</h2>' +
    '<pre id="beforeCode" class="code-view">' + escapeHtml(problem.brokenCode) + '</pre>' +
    '</div>' +
    '<div class="editor">' +
    '<label for="codeEditor">수정 후 코드</label>' +
    '<textarea id="codeEditor" rows="10" spellcheck="false"></textarea>' +
    '</div>' +
    '<div class="actions">' +
    '<button type="button" data-action="run">실행</button>' +
    '<button type="button" data-action="toggle-hint">힌트</button>' +
    '<button type="button" data-action="toggle-results">결과</button>' +
    '<button type="button" data-action="copy-code">코드 복사</button>' +
    '<button type="button" data-action="share">공유</button>' +
    nextButton +
    '</div>' +
    '<section id="resultPanel" class="result-panel"' + (resultVisible ? '' : ' hidden') + '>' +
    '<h2>결과</h2>' +
    '<div class="result-item before">' +
    '<h3>수정 전 실행 결과</h3>' +
    '<p id="beforeResultValue" class="result-value">—</p>' +
    '<p class="result-expected">기대 출력: ' + escapeHtml(problem.expectedOutput) + '</p>' +
    '</div>' +
    '<div class="result-item after">' +
    '<h3>수정 후 실행 결과</h3>' +
    '<p id="afterResultValue" class="result-value">—</p>' +
    '</div>' +
    '<p id="passStatus" class="pass-status"></p>' +
    '</section>' +
    '<section id="hintPanel" class="hint-panel" hidden>' +
    '<h2>힌트</h2>' +
    '<div id="hintContent"></div>' +
    '</section>' +
    '<section id="noteSection" class="note-section" hidden>' +
    '<h2>오답노트</h2>' +
    '<div id="noteContent"></div>' +
    '</section>' +
  '</section>';
}

// 힌트 3단계 HTML: step 1(버그 위치) → 2(주변 코드) → 3(설명 문장).
export function buildHintHtml(problem, step) {
  if (!step || step < 1) {
    return '';
  }
  let html = '';
  const bugLines = bugLineList(problem);

  if (step >= 1) {
    html += '<p>버그 위치 줄: ' + bugLines.join(', ') + '</p>';
  }

  if (step >= 2) {
    const lines = problem.brokenCode.split('\n');
    let indexes;
    if (Array.isArray(problem.bugLines)) {
      // 복합 문제는 모든 줄을 보여준다.
      indexes = lines.map((_, i) => i);
    } else {
      const set = new Set();
      for (const n of bugLines) {
        for (let i = Math.max(0, n - 1); i <= Math.min(lines.length - 1, n + 1); i++) {
          set.add(i);
        }
      }
      indexes = Array.from(set).sort((a, b) => a - b);
    }
    html += '<div class="code-context">';
    for (const i of indexes) {
      html += '<div>' + (i + 1) + ' | ' + escapeHtml(lines[i] || '') + '</div>';
    }
    html += '</div>';
  }

  if (step >= 3) {
    html += '<ul>';
    for (const hint of (problem.hints || [])) {
      html += '<li>' + escapeHtml(hint) + '</li>';
    }
    html += '</ul>';
  }

  return html;
}

// 힌트 단계 진행: 현재 단계에서 다음 단계 번호, 최대(3)면 null.
export function advanceHintStep(step) {
  if (step >= 3) {
    return null;
  }
  return step + 1;
}

// editor 값 또는 편집 상태 값을 반환한다.
export function currentEditorCode(editor) {
  if (editor && typeof editor === 'object' && typeof editor.value === 'string') {
    return editor.value;
  }
  return editorValue;
}

// 홈 요약 문구: "완료 N/10 · 평균 시도 M회"
export function progressSummaryText(problems, isCompletedFn, getNotesFn) {
  const total = problems.length;
  let done = 0;
  for (const p of problems) {
    if (isCompletedFn(p.id)) {
      done++;
    }
  }
  const notes = (typeof getNotesFn === 'function' ? getNotesFn() : {}) || {};
  let attempts = 0;
  let counted = 0;
  for (const p of problems) {
    const note = notes[p.id];
    if (note) {
      const count = typeof note.count === 'number' ? note.count : (Array.isArray(note.records) ? note.records.length : 0);
      attempts += count;
      counted++;
    }
  }
  const avg = counted > 0 ? attempts / counted : 0;
  return '완료 ' + done + '/' + total + ' · 평균 시도 ' + avg + '회';
}

// ---------- 업데이트 모달 ----------
function renderUpdates() {
  if (!updatesList) {
    return;
  }
  let html = '';
  for (const entry of UPDATES) {
    const items = entry.items.map((item) => '<li>' + escapeHtml(item) + '</li>').join('');
    html += '<li><strong>' + escapeHtml(entry.date) + '</strong><ul>' + items + '</ul></li>';
  }
  updatesList.innerHTML = html;
}

function openUpdatesDialog() {
  if (updatesDialog) {
    updatesDialog.showModal();
  }
}

function closeUpdatesDialog() {
  if (updatesDialog) {
    updatesDialog.close();
  }
}

// ---------- 화면 렌더 ----------
function renderHome() {
  if (!main) {
    return;
  }
  const notes = getNotes();
  const progressText = progressSummaryText(problems, isCompleted, function () { return notes; });
  main.innerHTML = buildHomeHtml({
    problems: problems,
    bugTypes: bugTypes,
    currentFilter: currentFilter,
    currentLevelFilter: currentLevelFilter,
    isCompleted: isCompleted,
    hasNote: function (id) { return Boolean(notes[id]); },
    progressText: progressText
  });
}

function nextProblemId(id) {
  const idx = problems.findIndex((p) => p.id === id);
  if (idx === -1) {
    return null;
  }
  for (let i = idx + 1; i < problems.length; i++) {
    if (!isCompleted(problems[i].id)) {
      return problems[i].id;
    }
  }
  return null;
}

function renderProblem(p) {
  if (!main) {
    return;
  }
  const nextId = nextProblemId(p.id);
  main.innerHTML = buildProblemHtml({
    problem: p,
    nextProblemId: nextId,
    resultVisible: resultVisible
  });
  // textarea 초기값을 editorValue로 표시한다.
  const editor = dom('codeEditor');
  if (editor && editor.value !== editorValue) {
    editor.value = editorValue;
  }
  updateResultPanel();
  updateHint();
  renderNote();
  updateLiveRegion();
}

function updateResultPanel() {
  if (!currentProblem) {
    return;
  }
  const expected = currentProblem.expectedOutput;
  const beforeEl = dom('beforeResultValue');
  const afterEl = dom('afterResultValue');
  const passStatus = dom('passStatus');

  if (beforeEl) {
    beforeEl.textContent = beforeResult ? beforeResult.result : '—';
    beforeEl.classList.toggle('mismatch', Boolean(beforeResult) && !matchesExpected(beforeResult.result, expected));
  }
  if (afterEl) {
    afterEl.textContent = afterResult ? afterResult.result : '—';
    afterEl.classList.toggle('mismatch', Boolean(afterResult) && !matchesExpected(afterResult.result, expected));
  }
  if (passStatus) {
    if (!afterResult) {
      passStatus.textContent = '아직 실행 전';
      passStatus.classList.add('fail');
      passStatus.classList.remove('pass');
    } else if (matchesExpected(afterResult.result, expected)) {
      passStatus.textContent = '통과';
      passStatus.classList.remove('fail');
      passStatus.classList.add('pass');
    } else {
      passStatus.textContent = '아직 기대 출력과 다름';
      passStatus.classList.add('fail');
      passStatus.classList.remove('pass');
    }
  }
}

function updateHint() {
  if (!currentProblem) {
    return;
  }
  const panel = dom('hintPanel');
  const content = dom('hintContent');
  if (!panel || !content) {
    return;
  }
  if (!hintVisible) {
    panel.hidden = true;
    return;
  }
  panel.hidden = false;
  const step = hintStep >= 1 ? hintStep : 1;
  content.innerHTML = buildHintHtml(currentProblem, step);
}

function renderNote() {
  if (!currentProblem) {
    return;
  }
  const section = dom('noteSection');
  const content = dom('noteContent');
  if (!section || !content) {
    return;
  }
  const note = getNotes()[currentProblem.id] || null;
  if (!note) {
    section.hidden = true;
    return;
  }
  section.hidden = false;

  let count = 0;
  let records = [];
  if (Array.isArray(note.records)) {
    records = note.records;
    count = typeof note.count === 'number' ? note.count : records.length;
  } else if (note.before !== undefined || note.after !== undefined || note.expected !== undefined) {
    // 하위 호환: 단일 기록 객체
    records = [note];
    count = typeof note.count === 'number' ? note.count : 1;
  }

  let html = '<h2>오답노트</h2>' +
    '<p>시도 횟수: ' + count + '회</p>';
  for (const record of records) {
    html += '<p>수정 전: ' + escapeHtml(record.before) +
      ' / 수정 후: ' + escapeHtml(record.after) +
      ' / 기대 출력: ' + escapeHtml(record.expected) + '</p>';
  }
  content.innerHTML = html;
}

function updateLiveRegion() {
  if (!liveRegion) {
    return;
  }
  if (!currentProblem) {
    liveRegion.textContent = '';
    return;
  }
  const before = beforeResult ? beforeResult.result : '—';
  const after = afterResult ? afterResult.result : '—';
  liveRegion.textContent = '수정 전: ' + before +
    ' / 수정 후: ' + after +
    ' / 기대 출력: ' + currentProblem.expectedOutput;
}

function showNotice(text) {
  if (liveRegion) {
    liveRegion.textContent = text;
  }
}

// ---------- 실행 ----------
function runCurrent() {
  if (!currentProblem) {
    return;
  }
  const before = run(currentProblem.brokenCode);
  const after = run(currentEditorCode());
  beforeResult = before;
  afterResult = after;
  addNote(currentProblem.id, {
    before: before.result,
    after: after.result,
    expected: currentProblem.expectedOutput
  });
  if (afterResult && matchesExpected(afterResult.result, currentProblem.expectedOutput)) {
    setCompleted(currentProblem.id);
  }
  updateResultPanel();
  renderNote();
  updateLiveRegion();
}

// ---------- 화면 전환 ----------
function openProblem(id) {
  const p = problems.find((x) => x.id === id);
  if (!p) {
    return;
  }
  currentProblem = p;
  editorValue = p.brokenCode;
  hintVisible = false;
  hintStep = 0;
  renderProblem(p);
  runCurrent();
}

function toggleHint() {
  if (!currentProblem) {
    return;
  }
  if (!hintVisible) {
    hintVisible = true;
    if (hintStep < 1) {
      hintStep = 1;
    }
  } else if (hintStep < 3) {
    const next = advanceHintStep(hintStep);
    if (next !== null) {
      hintStep = next;
    }
  } else {
    hintVisible = false;
  }
  renderProblem(currentProblem);
}

function toggleResult() {
  resultVisible = !resultVisible;
  if (currentProblem) {
    renderProblem(currentProblem);
  }
}

function goToNextProblem() {
  if (!currentProblem) {
    return;
  }
  const nextId = nextProblemId(currentProblem.id);
  if (nextId) {
    openProblem(nextId);
  }
}

function resetProgressAction() {
  let confirmed = true;
  if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
    confirmed = window.confirm('진행 상태를 초기화할까요?');
  }
  if (!confirmed) {
    return;
  }
  resetProgress();
  renderHome();
}

// ---------- 코드 복사 / 공유 ----------
async function copyText(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (error) {
      return false;
    }
  }
  try {
    if (typeof document === 'undefined') {
      return false;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch (error) {
    return false;
  }
}

async function copyCode() {
  if (!currentProblem) {
    return;
  }
  const text = currentEditorCode();
  const ok = await copyText(text);
  showNotice(ok ? '코드를 복사했습니다.' : '코드 복사에 실패했습니다.');
}

function shareCode() {
  if (!currentProblem) {
    return;
  }
  const payload = {
    id: currentProblem.id,
    before: currentProblem.brokenCode,
    after: currentEditorCode()
  };
  let url;
  try {
    if (typeof location === 'undefined') {
      throw new Error('location이 없습니다.');
    }
    url = location.origin + location.pathname + '?share=' + encodeURIComponent(JSON.stringify(payload));
  } catch (error) {
    showNotice('공유 URL을 만들지 못했습니다.');
    return;
  }
  copyText(url).then((ok) => {
    showNotice(ok ? '공유 URL을 복사했습니다.' : '공유 URL 복사에 실패했습니다.');
  });
}

// ---------- 이벤트 ----------
function handleClick(event) {
  const target = event.target && event.target.closest ? event.target.closest('[data-action]') : null;
  if (!target) {
    return;
  }
  switch (target.dataset.action) {
    case 'home':
      renderHome();
      break;
    case 'open-problem':
      openProblem(target.dataset.id);
      break;
    case 'toggle-updates':
      openUpdatesDialog();
      break;
    case 'close-updates':
      closeUpdatesDialog();
      break;
    case 'run':
      runCurrent();
      break;
    case 'toggle-hint':
      toggleHint();
      break;
    case 'toggle-results':
      toggleResult();
      break;
    case 'copy-code':
      copyCode();
      break;
    case 'share':
      shareCode();
      break;
    case 'next-problem':
      goToNextProblem();
      break;
    case 'reset-progress':
      resetProgressAction();
      break;
  }
}

function handleChange(event) {
  if (!event.target) {
    return;
  }
  if (event.target.id === 'bugTypeFilter') {
    currentFilter = event.target.value;
    renderHome();
  } else if (event.target.id === 'levelFilter') {
    currentLevelFilter = event.target.value;
    renderHome();
  }
}

function handleInput(event) {
  if (event.target && event.target.id === 'codeEditor') {
    editorValue = event.target.value;
  }
}

function handleKeydown(event) {
  if (event.target && event.target.id === 'codeEditor' && (event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault();
    runCurrent();
  }
}

function boot() {
  renderUpdates();
  // 업데이트 모달 버튼은 main 밖에 있으므로 document에 클릭 위임을 둔다.
  if (typeof document !== 'undefined') {
    document.addEventListener('click', handleClick);
  }
  if (main) {
    main.addEventListener('change', handleChange);
    main.addEventListener('input', handleInput);
    main.addEventListener('keydown', handleKeydown);
  }
  (async function init() {
    try {
      problems = await fetchJson('content/packs/code-repair.json');
      bugTypes = await fetchJson('content/bug-types.json');
      renderHome();
    } catch (error) {
      console.error(error);
      if (main) {
        main.innerHTML = '<p>콘텐츠를 불러오지 못했습니다.</p>';
      }
    }
  })();
}

if (typeof document !== 'undefined') {
  boot();
}
