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
  return {
    exams: exams.filter((e) => e && typeof e.id === 'string' && typeof e.name === 'string' &&
      typeof e.unit === 'string' && typeof e.date === 'string' && isDate(e.date) && isCount(e.total, 1)),
  };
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
function countStudyDays(from, to) {
  return Math.max(0, Math.round((to - from) / DAY) + 1);
}
function makePlan(exam, today) {
  const now = toTime(today);
  const end = toTime(exam.date);
  const studyDays = countStudyDays(now, end);
  return {
    daysLeft: Math.round((end - now) / DAY),
    studyDays,
    remaining: exam.total,
    goal: studyDays ? Math.ceil(exam.total / studyDays) : 0,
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
  } else {
    card.append(el('p', 'goal-label', '오늘 목표'), el('p', 'goal', amount(plan.goal)));
  }
  card.append(el('p', 'sub detail', `남은 분량 ${amount(plan.remaining)} / 전체 ${amount(exam.total)}, 남은 공부일 ${plan.studyDays}일`));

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

function render() {
  const today = todayText();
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
  state.exams.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, name, date, total, unit });
  save();
  form.reset();
  render();
});

// 앱을 켜 둔 채 날짜가 바뀌어도 다시 볼 때 오늘 기준으로 계산한다
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
render();
