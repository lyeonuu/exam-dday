const KEY = 'exam-dday';
const DAY = 86400000;
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const MAX_TOTAL = 100000;
const $ = (id) => document.getElementById(id);

/* ---------- 날짜: 'YYYY-MM-DD' 문자열을 UTC 자정으로 바꿔 계산한다 ---------- */
function todayText() {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}
const toTime = (text) => Date.parse(text + 'T00:00:00Z');
const weekday = (time) => new Date(time).getUTCDay();
function isDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const time = toTime(text);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === text;
}
function showDate(text) {
  const d = new Date(toTime(text));
  return `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${WEEK[d.getUTCDay()]})`;
}

/* ---------- 저장 ---------- */
const isCount = (n, min) => Number.isInteger(n) && n >= min && n <= MAX_TOTAL;

function load() {
  let raw;
  try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { raw = null; }
  const exams = Array.isArray(raw?.exams) ? raw.exams : [];
  const valid = exams.filter((e) => e && typeof e.id === 'string' && typeof e.name === 'string' &&
      typeof e.unit === 'string' && typeof e.date === 'string' && isDate(e.date) && isCount(e.total, 1));
  const restDays = Array.isArray(raw?.restDays) ? [...new Set(raw.restDays)].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) : [];
  return { exams: valid.map((e) => ({ ...e, logs: readLogs(e.logs) })), restDays };
}
// logs = { '2027-01-01': 10, ... } 날짜마다 그날 한 양 하나
function readLogs(logs) {
  if (!logs || typeof logs !== 'object') return {};
  return Object.fromEntries(Object.entries(logs).filter(([date, n]) => isDate(date) && isCount(n, 0)));
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    $('storage-error').textContent = '';
  } catch {
    $('storage-error').textContent = '이 브라우저에 저장할 수 없습니다. 창을 닫으면 내용이 사라집니다.';
  }
}
const state = load();

/* ---------- 계산 ---------- */
// from부터 to까지(양 끝 포함) 쉬는 요일을 뺀 날 수
function countStudyDays(from, to) {
  const days = Math.max(0, Math.round((to - from) / DAY) + 1);
  let count = Math.floor(days / 7) * (7 - state.restDays.length);
  for (let i = 0; i < days % 7; i++) {
    if (!state.restDays.includes(weekday(from + i * DAY))) count++;
  }
  return count;
}
function makePlan(exam, today) {
  const now = toTime(today);
  const end = toTime(exam.date);
  const studyDays = countStudyDays(now, end);
  const nextDays = countStudyDays(now + DAY, end);
  const isRest = state.restDays.includes(weekday(now));
  const doneToday = exam.logs[today] ?? 0;
  const doneBefore = Object.entries(exam.logs).reduce((sum, [date, n]) => (date === today ? sum : sum + n), 0);
  const leftToday = Math.max(0, exam.total - doneBefore); // 오늘 시작할 때 남아 있던 양
  const remaining = Math.max(0, leftToday - doneToday);
  return {
    daysLeft: Math.round((end - now) / DAY),
    studyDays,
    isRest,
    leftToday,
    remaining,
    goal: studyDays && !isRest ? Math.ceil(leftToday / studyDays) : 0,
    nextGoal: nextDays ? Math.ceil(remaining / nextDays) : null,
  };
}

/* ---------- 화면 ---------- */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function ddayText(n) {
  if (n === 0) return 'D-Day';
  return n > 0 ? `D-${n}` : `D+${-n}`;
}

function renderCard(exam, today) {
  const plan = makePlan(exam, today);
  const amount = (n) => n.toLocaleString('ko-KR') + exam.unit;
  const card = el('article', 'card');

  const head = el('div', 'card-head');
  head.append(el('h3', '', exam.name), el('span', 'dday', ddayText(plan.daysLeft)));
  card.append(head, el('p', 'sub', showDate(exam.date)));

  if (plan.daysLeft < 0) {
    card.append(el('p', 'goal-label', '시험일이 지났습니다.'));
  } else if (plan.remaining === 0) {
    card.append(el('p', 'goal-label', '오늘 목표'), el('p', 'goal message', '전체 분량을 끝냈습니다'));
  } else if (plan.studyDays === 0) {
    card.append(el('p', 'goal-label', '오늘 목표'), el('p', 'goal message', '공부할 날이 없습니다'),
      el('p', 'sub detail', '쉬는 요일을 줄이면 하루 목표를 다시 계산합니다.'));
  } else if (plan.isRest) {
    card.append(el('p', 'goal-label', '오늘 목표'), el('p', 'goal message', '오늘은 쉬는 날'));
  } else {
    card.append(el('p', 'goal-label', '오늘 목표'), el('p', 'goal', amount(plan.goal)));
  }
  card.append(el('p', 'sub detail', `남은 분량 ${amount(plan.remaining)} / 전체 ${amount(exam.total)}, 시험일까지 공부일 ${plan.studyDays}일`));
  if (plan.daysLeft >= 0 && plan.studyDays > 0 && plan.remaining > 0 && (today in exam.logs || plan.isRest)) {
    card.append(el('p', 'next', plan.nextGoal === null ? '오늘이 마지막 공부일입니다.' : `다음 공부일부터 하루 ${amount(plan.nextGoal)}`));
  }
  if (plan.daysLeft >= 0 && plan.leftToday > 0) card.append(renderLogForm(exam, today, plan));

  const del = el('button', 'delete', '시험 삭제');
  del.type = 'button';
  del.setAttribute('aria-label', `${exam.name} 삭제`);
  del.addEventListener('click', () => {
    if (!confirm(`'${exam.name}' 시험과 기록을 삭제할까요?`)) return;
    state.exams = state.exams.filter((e) => e.id !== exam.id);
    save();
    render();
  });
  card.append(del);
  return card;
}

function renderLogForm(exam, today, plan) {
  const form = el('form', 'log');
  form.noValidate = true;
  const label = el('label', '', `오늘 한 양 (${exam.unit})`);
  const input = el('input');
  input.inputMode = 'numeric';
  input.autocomplete = 'off';
  input.value = exam.logs[today] ?? '';
  label.append(input);
  const button = el('button', '', '저장');
  button.type = 'submit';
  const error = el('p', 'error');
  error.setAttribute('role', 'alert');
  form.append(label, button, error);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const now = todayText();
    if (now !== today) { render(); return; } // 자정이 지났으면 새 날짜 화면부터 보여준다
    const n = readCount(input.value, 0, plan.leftToday);
    if (n === null) {
      error.textContent = `0부터 ${plan.leftToday.toLocaleString('ko-KR')}까지의 정수로 입력하세요.`;
      input.focus();
      return;
    }
    exam.logs[today] = n;
    save();
    render();
  });
  return form;
}

function renderRestDays() {
  const buttons = [1, 2, 3, 4, 5, 6, 0].map((day) => {
    const button = el('button', '', WEEK[day]);
    button.type = 'button';
    button.setAttribute('aria-label', `${WEEK[day]}요일 쉬기`);
    button.setAttribute('aria-pressed', state.restDays.includes(day));
    button.addEventListener('click', () => {
      const on = !state.restDays.includes(day);
      state.restDays = on ? [...state.restDays, day] : state.restDays.filter((d) => d !== day);
      button.setAttribute('aria-pressed', on);
      save();
      render();
    });
    return button;
  });
  $('rest-days').replaceChildren(...buttons);
}

let shownDate = '';
function render() {
  const today = todayText();
  shownDate = today;
  $('today').textContent = `오늘은 ${showDate(today)}`;
  const cards = state.exams.map((exam) => renderCard(exam, today));
  $('exams').replaceChildren(...(cards.length ? cards : [el('p', 'empty', '등록한 시험이 없습니다. 아래에서 첫 시험을 등록하세요.')]));
}

/* ---------- 입력 확인 ---------- */
function readCount(text, min, max) {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n >= min && n <= max ? n : null;
}

$('exam-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  const name = form.elements.name.value.trim();
  const date = form.elements.date.value;
  const unit = form.elements.unit.value.trim();
  const total = readCount(form.elements.total.value, 1, MAX_TOTAL);

  let problem = null;
  if (!name) problem = ['name', '시험 이름을 입력하세요.'];
  else if (!isDate(date)) problem = ['date', '시험일을 선택하세요.'];
  else if (date < todayText()) problem = ['date', '시험일은 오늘이나 그 이후로 선택하세요.'];
  else if (total === null) problem = ['total', `전체 분량은 1부터 ${MAX_TOTAL.toLocaleString('ko-KR')}까지의 정수로 입력하세요.`];
  else if (!unit) problem = ['unit', '단위를 입력하세요. 예) 쪽, 강, 문제'];

  $('form-error').textContent = problem ? problem[1] : '';
  if (problem) {
    form.elements[problem[0]].focus();
    return;
  }
  state.exams.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, name, date, total, unit, logs: {} });
  save();
  form.reset();
  render();
});

// 앱을 켜 둔 채 날짜가 바뀌어도 다시 볼 때 오늘 기준으로 계산한다
document.addEventListener('visibilitychange', () => { if (!document.hidden && shownDate !== todayText()) render(); });
renderRestDays();
render();
