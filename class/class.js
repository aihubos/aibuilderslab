'use strict';

const $ = selector => document.querySelector(selector);
const $$ = selector => Array.from(document.querySelectorAll(selector));
const dialog = $('#enroll');
const cards = $$('.cards article');
const year = 2027;
// Only published starting dates are selectable. The Google feed includes later sessions.
const courses = {
  free: {
    title: '무료 설치 체험반', detail: '수강료 0원 · 1회 2시간',
    times: [
      ['01-03', '15:30', '17:30'], ['01-14', '19:30', '21:30'],
      ['02-04', '19:30', '21:30'], ['02-14', '15:30', '17:30']
    ]
  },
  regular: {
    title: '4주 정규 입문반', detail: '총 120,000원 · 주 1회 2시간씩 4회',
    times: [
      ['01-05', '10:00', '12:00', '4기 오전반'], ['01-05', '19:30', '21:30', '4기 저녁반'],
      ['01-09', '15:30', '17:30', '4기 주말반'],
      ['02-16', '10:00', '12:00', '5기 오전반'], ['02-16', '19:30', '21:30', '5기 저녁반'],
      ['02-20', '15:30', '17:30', '5기 주말반']
    ]
  },
  oneday: {
    title: '하루 완성 원데이', detail: '150,000원 · 얼리버드 120,000원 · 점심 12:00~13:30',
    times: ['01-20', '01-24', '02-17', '02-21'].map(date => [date, '09:00', '16:30'])
  },
  online: {
    title: '격주 온라인 미팅', detail: '무료 · 온라인 AI 활용 사례 나눔',
    times: ['01-07', '01-21', '02-11', '02-25'].map(date => [date, '20:00', '22:00'])
  },
  coaching: {
    title: '1:1 맞춤 코칭', detail: '30분 20,000원 · 1시간 40,000원',
    inquiry: '월요일이나 수요일 낮에 예약 가능한 시간을 알려 주세요.'
  },
  mogakco: {
    title: '모각코', detail: '5,000원 · 매주 목요일',
    inquiry: '목요일 오전 또는 오후에 참여할 수 있는 일정을 알려 주세요.'
  },
  influencer: {
    title: '인플루언서반', detail: '4주 · 정원 4명 이내 · 사전 문의',
    inquiry: '개강 일정과 수강료를 안내해 주세요.'
  }
};

function makeSession(course, date, from, to, group = '') {
  const start = Date.parse(year + '-' + date + 'T' + from + ':00+09:00');
  const [month, day] = date.split('-').map(Number);
  const weekday = '일월화수목금토'[new Date(year, month - 1, day).getDay()];
  const label = month + '/' + day + '(' + weekday + ')';
  return {start, course, date, label, time: from + ' – ' + to, month, day, group};
}

const byStart = (a, b) => a.start - b.start;
const sessions = Object.entries(courses).flatMap(([course, info]) =>
  (info.times || []).map(args => makeSession(course, ...args))
).sort(byStart);

// These published dates also work when the live feed is unavailable or incomplete.
// Only the original enrollment sessions above accept applications.
const extras = [];
function addMeeting(course, date, from, to, title) {
  const item = makeSession(course, date, from, to);
  item.title = title;
  item.inquiry = course === 'coaching' || course === 'mogakco';
  extras.push(item);
}
addMeeting('regular', '01-06', '10:00', '12:00', '3기 오전반 4차시');
addMeeting('regular', '01-06', '19:00', '21:00', '3기 저녁반 4차시');
addMeeting('regular', '01-09', '10:00', '12:00', '3기 주말반 4차시');
for (const [tue, sat, group] of [
  ['01-12', '01-16', '4기 2차시'], ['01-19', '01-23', '4기 3차시'],
  ['01-26', '01-30', '4기 4차시'], ['02-23', '02-27', '5기 2차시']
]) {
  addMeeting('regular', tue, '10:00', '12:00', group + ' 오전반');
  addMeeting('regular', tue, '19:30', '21:30', group + ' 저녁반');
  addMeeting('regular', sat, '15:30', '17:30', group + ' 주말반');
}
for (const date of ['01-07','01-14','01-21','01-28','02-04','02-11','02-18','02-25']) {
  addMeeting('mogakco', date, '09:00', '13:00', '모각코 오전 · 정기 모임');
  addMeeting('mogakco', date, '14:00', '18:00', '모각코 오후 · 정기 모임');
}
// Published inquiry windows, excluding holidays, group classes and other unavailable days.
for (const date of ['01-11','01-13','01-18','01-25','01-27','02-01','02-03','02-10','02-15','02-22','02-24']) {
  addMeeting('coaching', date, '10:00', '16:00', '1:1 코칭 · 예약 문의');
}

const categories = {
  free: ['무료 체험', '무료'], regular: ['정규반', '정규'], oneday: ['원데이', '원데이'],
  online: ['온라인', '온라인'], mogakco: ['모각코', '모각코'], coaching: ['1:1 코칭', '코칭']
};
let liveExtras = [];
let filter = 'all';
let pickedDay = null;
let month = sessions.find(s => s.start > Date.now())?.month || 2;
let selected;
let active;

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function eventsForMonth() {
  // One entry per course and starting time. Preserve the original slot identity
  // so the correct class is preselected in the existing enrollment dialog.
  const unique = new Map();
  for (const s of [...extras, ...liveExtras, ...sessions]) {
    if (s.month !== month || (filter !== 'all' && filter !== s.course)) continue;
    // The feed splits a one-day course at lunch. Show one application for the day.
    const singleDay = s.course === 'oneday' && sessions.some(t => t.course === 'oneday' && t.date === s.date);
    unique.set(s.course + '/' + (singleDay ? s.date : s.start), s);
  }
  return [...unique.values()].sort(byStart);
}

function eventTitle(s) {
  return s.title || (s.group ? '정규반 · ' + s.group + ' 개강' : courses[s.course].title);
}

function makeAction(s) {
  if (s.start <= Date.now()) return node('span', '마감', 'expired');
  if (s.title && !s.inquiry) return node('span', '수강생용', 'expired');
  const action = node('button', s.inquiry ? '문의' : '신청', 'row-apply');
  action.setAttribute('aria-label', eventTitle(s) + ' ' + s.label + ' ' + s.time + ' ' + action.textContent);
  action.addEventListener('click', () => openForm(s.course, s));
  return action;
}

function showDay(day, reveal = false) {
  pickedDay = day;
  for (const button of $$('#month-grid button')) {
    button.setAttribute('aria-pressed', Number(button.dataset.day) === day);
  }
  const panel = $('#day-panel');
  panel.hidden = !day;
  $('.month-help').hidden = !!day;
  stickyAction();
  if (!day) return;
  const entries = eventsForMonth().filter(s => s.day === day);
  const dow = '일월화수목금토'[new Date(year, month - 1, day).getDay()];
  $('#day-title').textContent = month + '월 ' + day + '일 ' + dow + '요일 · ' + entries.length + '건';
  const list = $('#day-list');
  list.replaceChildren();
  if (!entries.length) list.append(node('p', '이날은 해당 일정이 없습니다.', 'empty-day'));
  for (const s of entries) {
    const row = node('div', '', 'day-item');
    row.dataset.kind = s.course;
    const hours = node('time', s.time);
    if (s.course === 'oneday' && !s.title) {
      hours.classList.add('split-hours');
      hours.replaceChildren(node('span', '09:00 – 12:00'), node('span', '13:30 – 16:30'));
    }
    row.append(hours, node('strong', eventTitle(s)), makeAction(s));
    list.append(row);
  }
  if (reveal) {
    panel.scrollIntoView({block:'nearest'});
  }
}

$('#day-close').addEventListener('click', () => {
  const current = $('#month-grid [aria-pressed="true"]');
  showDay(null);
  current?.focus();
});

function gridLabel(s) {
  if (s.course === 'regular') {
    const cohort = (s.title || s.group).match(/\d+기/)?.[0] || '정규';
    const part = s.title ? (s.title.match(/\d+차시/)?.[0] || '수업') : '개강';
    return cohort + ' ' + part;
  }
  if (s.course === 'coaching') return '코칭 문의';
  return categories[s.course][0];
}

function renderMonth(events) {
  const grid = $('#month-grid');
  // Keep each date button mounted while network results arrive or filters change.
  const reuse = grid.dataset.view === String(month);
  const offset = new Date(year, month - 1, 1).getDay();
  const days = new Date(year, month, 0).getDate();
  const count = Math.ceil((offset + days) / 7) * 7;
  const today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
  const cells = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const day = i - offset + 1;
    if (day < 1 || day > days) {
      if (!reuse) cells.append(node('div', '', 'off-month'));
      continue;
    }
    const entries = events.filter(item => item.day === day);
    const button = reuse ? grid.children[i] : node('button', '', 'month-day');
    button.dataset.day = day;
    button.setAttribute('aria-controls', 'day-panel');
    const weekday = '일월화수목금토'[i % 7];
    const dateLabel = month + '월 ' + day + '일 ' + weekday + '요일';
    const summary = entries.map(s => s.time + ' ' + eventTitle(s)).join(', ');
    const description = dateLabel + ', ' + (summary || '일정 없음');
    if (reuse && button.getAttribute('aria-label') === description) continue;
    button.setAttribute('aria-label', description);
    if (today === [year, String(month).padStart(2,'0'), String(day).padStart(2,'0')].join('-')) {
      button.setAttribute('aria-current', 'date');
    }
    if (!reuse) button.append(node('span', String(day), 'day-num'));
    const items = node('span', '', 'day-events');
    const grouped = new Map();
    for (const s of entries) {
      const badge = node('span', '', 'entry entry-full');
      badge.dataset.kind = s.course;
      badge.append(node('span', s.time.slice(0,5)), node('b', gridLabel(s)));
      items.append(badge);
      grouped.set(s.course, (grouped.get(s.course) || 0) + 1);
    }
    for (const [key, size] of grouped) {
      const badge = node('span', categories[key][1], 'entry entry-short');
      badge.dataset.kind = key;
      if (size > 1) badge.append(node('b', '×' + size));
      items.append(badge);
    }
    if (reuse) {
      button.lastElementChild.replaceWith(items);
    } else {
      button.append(items);
      cells.append(button);
    }
  }
  if (!reuse) {
    grid.replaceChildren(cells);
    grid.dataset.view = month;
  }
  showDay(pickedDay);
}

$('#month-grid').addEventListener('click', event => {
  const button = event.target.closest('button[data-day]');
  if (!button) return;
  const day = Number(button.dataset.day);
  showDay(pickedDay === day ? null : day, true);
});

function renderSchedule() {
  $('#schedule-title').textContent = year + '년 ' + month + '월 일정';
  $$('#month-key button').forEach(btn => btn.setAttribute('aria-pressed', btn.dataset.kind === filter));
  const events = eventsForMonth();
  renderMonth(events);
  const calendar = $('#calendar');
  calendar.replaceChildren();
  const inquiryOnly = filter === 'coaching' || filter === 'mogakco';
  $('#list-title').textContent = filter === 'all' ? '수강 신청 일정' :
    categories[filter][0] + (inquiryOnly ? ' 문의 일정' : ' 신청 일정');
  $('.schedule-list-title span').textContent = '한국 시간 기준' +
    (filter === 'all' || filter === 'regular' ? ' · 정규반은 개강일 표시' : '');
  for (const s of events) {
    // Preserve the registration list. Continuing sessions only appear in the calendar.
    if (s.title && !(s.inquiry && inquiryOnly)) continue;
    const row = node('div', '', 'date-row');
    row.dataset.kind = s.course;
    const name = node('div', '', 'row-title');
    name.append(node('strong', s.title || courses[s.course].title));
    if (s.group) name.append(node('span', s.group + ' 개강'));
    row.append(node('b', s.label), name, node('time', s.time), makeAction(s));
    calendar.append(row);
  }
  if (!calendar.children.length) calendar.append(node('p', '이번 달에는 해당 신청 일정이 없습니다.', 'empty-day'));
}

for (const key of ['all', ...Object.keys(categories)]) {
  const button = node('button', key === 'all' ? '전체' : categories[key][0]);
  button.dataset.kind = key;
  button.setAttribute('aria-controls', 'month-grid calendar');
  button.addEventListener('click', () => {
    filter = key === filter ? 'all' : key;
    pickedDay = null;
    renderSchedule();
  });
  $('#month-key').append(button);
}

function renderDates() {
  const now = Date.now();
  const list = sessions.filter(s => s.month === month);
  $$('[data-month]').forEach(button => {
    button.setAttribute('aria-pressed', Number(button.dataset.month) === month);
  });
  for (const card of cards) {
    const course = card.dataset.course;
    const dates = [...new Set(list.filter(s => s.course === course && s.start > now).map(s => s.label))];
    card.querySelector('.dates span').textContent = dates.length
      ? dates.join('  ·  ') + (course === 'regular' ? ' 개강' : '')
      : month + '월 일정 종료';
    card.querySelector('.short-label').textContent = dates.length ? '신청' : '문의';
    card.querySelector('.pick span').textContent = dates.length ? '일정 선택하고 신청' : '다른 일정 문의';
  }
  pickedDay = null;
  renderSchedule();
  $('#month-status').textContent = year + '년 ' + month + '월 개강 일정입니다.';
  const current = sessions.some(s => s.start > now && s.course !== 'online');
  $('#course-title').textContent = current ? '모집 중인 수업' : '수업 안내';
  if (!current) $('.opening').lastChild.textContent = '동탄 AI 실습 클래스';
}

$$('[data-month]').forEach(button => button.addEventListener('click', () => {
  month = Number(button.dataset.month);
  renderDates();
}));
renderDates();

function chooseProgram(key) {
  $$('[data-program]').forEach(button => {
    const show = button.dataset.program === key;
    button.setAttribute('aria-pressed', show);
    document.getElementById(button.getAttribute('aria-controls')).hidden = !show;
  });
}
$$('[data-program]').forEach(btn => btn.addEventListener('click', () => chooseProgram(btn.dataset.program)));

function setMessage(slot) {
  selected = slot;
  const course = courses[active];
  const text = ['안녕하세요, 제레미님!'];
  if (slot?.inquiry) {
    const date = slot.label.replace('/', '월 ').replace('(', '일(');
    text.push(course.title + ' 문의드립니다.', year + '년 ' + date + ' ' + slot.time);
    text.push(active === 'coaching' ? '이 시간대에 예약 가능한 시간이 있을까요?' : '이 모임에 참여할 수 있을까요?');
  } else if (slot) {
    const name = [course.title, slot.group].filter(Boolean).join(' ');
    const date = slot.label.replace('/', '월 ').replace('(', '일(');
    text.push(name + ' 신청합니다.', year + '년 ' + date + ' ' + slot.time);
    text.push(active === 'oneday' ? '잔여석과 얼리버드 적용 여부가 궁금해요.' : '남은 자리가 있을까요?');
  } else {
    text.push('AI빌더스랩 ' + course.title + ' 문의드립니다.', course.inquiry || '다음 모집 일정을 알려 주세요.');
  }
  const field = $('#message');
  field.value = text.join('\n');
  if (dialog.open) fitMessage();
  $('#copy-status').textContent = '';
  $('#send').hidden = false;
  $('#manual').hidden = true;
}

function fitMessage() {
  const field = $('#message');
  field.style.height = 'auto';
  field.style.height = field.scrollHeight + 'px';
}

function openForm(key, requested) {
  active = key;
  const course = courses[key];
  const choices = $('#choices');
  const available = sessions.filter(s => s.course === key && s.start > Date.now());
  const first = (requested?.inquiry || available.includes(requested)) ? requested :
    available.find(s => s.month === month) || available[0];
  // Keep the month the visitor picked first in the sheet, including on short screens.
  available.sort((a, b) => Number(b.month === month) - Number(a.month === month));
  $('#apply-title').textContent = course.title;
  $('label[for="message"]').textContent = course.inquiry ? '문의 문구' : '신청 문구';
  $('#apply-detail').textContent = course.detail;
  $('#options').hidden = !available.length;
  $('#no-dates').hidden = !!available.length;
  $('#no-dates').textContent = first?.inquiry ? first.label + ' ' + first.time + ' · ' +
    (key === 'coaching' ? '예약 시간 협의' : '정기 모임') : course.inquiry ? '카카오톡으로 일정을 상담해 주세요.' : '예정된 수업이 없습니다. 다음 일정을 문의해 주세요.';
  choices.replaceChildren();
  for (const s of available) {
    const label = node('label', '', 'option');
    const control = node('input');
    control.type = 'radio';
    control.name = 'session';
    control.value = s.start;
    control.checked = s === first;
    control.addEventListener('change', () => setMessage(s));
    label.append(control, node('b', s.label), node('span', s.time), node('small', s.group));
    choices.append(label);
  }
  setMessage(first);
  if (!dialog.open) dialog.showModal();
  fitMessage();
  $('.sheet-body').scrollTop = 0;
  document.body.classList.add('dialog-open');
}

$$('[data-apply]').forEach(btn => btn.addEventListener('click', () => openForm(btn.dataset.apply)));
$('#dismiss').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => document.body.classList.remove('dialog-open'));
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const box = dialog.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
});

// Stay in the current tab after copying to avoid mobile pop-up blockers.
// A rejected clipboard request always leaves a selectable message and a direct link.
$('#send').addEventListener('click', async () => {
  if (selected && selected.start <= Date.now()) {
    openForm(active);
    $('#copy-status').textContent = '이미 시작한 수업입니다. 일정을 다시 확인해 주세요.';
    return;
  }
  const action = $('#send');
  const field = $('#message');
  const message = field.value;
  action.disabled = true;
  try {
    await navigator.clipboard.writeText(message);
    if (!dialog.open || field.value !== message) return;
    $('#copy-status').textContent = '복사했어요. 카카오톡에 붙여넣고 보내 주세요.';
    window.location.assign($('#kakao').href);
  } catch {
    if (!dialog.open || field.value !== message) return;
    field.focus();
    field.select();
    field.setSelectionRange(0, message.length);
    $('#copy-status').textContent = '자동 복사가 제한됐어요. 위 문구를 길게 눌러 복사한 뒤 카카오톡을 열어 주세요.';
    action.hidden = true;
    $('#manual').hidden = false;
  } finally {
    action.disabled = false;
  }
});

$('#copy-address').addEventListener('click', async () => {
  const address = $('#address');
  try {
    await navigator.clipboard.writeText(address.textContent);
    $('#address-status').textContent = '주소를 복사했어요.';
  } catch {
    const range = document.createRange();
    range.selectNodeContents(address);
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(range);
    $('#address-status').textContent = '위 주소를 선택해 복사해 주세요.';
  }
});

const toggle = $('.nav-toggle');
function menu(open) {
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
  $('#nav').classList.toggle('visible', open);
}
toggle.addEventListener('click', () => menu(toggle.getAttribute('aria-expanded') !== 'true'));
document.addEventListener('click', e => { if (!toggle.contains(e.target)) menu(false); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
    menu(false);
    toggle.focus();
  }
});
$('header').addEventListener('focusout', e => {
  if (e.relatedTarget && !$('header').contains(e.relatedTarget)) menu(false);
});

function stickyAction() {
  const readingDay = pickedDay && $('#day-panel').getBoundingClientRect().bottom > 80;
  $('.dock').hidden = readingDay || $('#tracks').getBoundingClientRect().bottom > 90;
}
window.addEventListener('scroll', stickyAction, {passive: true});
window.addEventListener('resize', () => {
  stickyAction();
  if (dialog.open) fitMessage();
});
stickyAction();

// Supplement the monthly overview without turning continuing classes into application slots.
let fetching = false;
async function syncCalendar() {
  if (fetching) return;
  fetching = true;
  const status = $('#cal-status');
  const list = $('#live-list');
  list.replaceChildren();
  status.textContent = '구글 캘린더에서 1·2월 일정을 불러오는 중입니다.';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const url = 'https://aibl-calendar-sync.report-request-board.workers.dev/?start=2027-01-01&end=2027-02-28&_=' + Date.now();
    const response = await fetch(url, {cache:'no-store', signal:controller.signal});
    if (!response.ok) throw Error();
    const data = await response.json();
    if (!data.ok || !Array.isArray(data.events)) throw Error();
    const events = data.events.filter(e => ['free','regular','oneday','mogakco','online','coaching'].includes(e.cat)
      && /^2027-0[12]-\d{2}$/.test(e.date) && e.short && e.time);
    const additions = [];
    for (const e of events) {
      const match = e.time.match(/^(\d{1,2}:\d{2})\s*[~–—-]\s*(\d{1,2}:\d{2})/);
      if (!match) continue;
      const event = makeSession(e.cat, e.date.slice(5), match[1].padStart(5, '0'), match[2].padStart(5, '0'));
      if (!Number.isFinite(event.start)) continue;
      event.title = e.short;
      event.inquiry = ['mogakco', 'coaching'].includes(e.cat);
      const published = [...sessions, ...extras].some(s =>
        s.course === event.course && s.start === event.start && s.time === event.time);
      if (!published) additions.push(event);
    }
    if (liveExtras.length || additions.length) {
      liveExtras = additions;
      renderMonth(eventsForMonth());
    }
    status.textContent = '1·2월 공개 일정 ' + events.length + '건 · 달력에 아직 등록되지 않은 수업도 있습니다.';
    for (const e of events) {
      const row = node('div', '', 'live-row');
      row.append(node('b', e.date.slice(5).replace('-', '/')), node('span', e.short), node('span', e.time));
      list.append(row);
    }
  } catch {
    status.textContent = '캘린더를 불러오지 못했습니다. 위 개강 일정이나 아래 월별 달력을 확인해 주세요.';
  } finally {
    clearTimeout(timeout);
    fetching = false;
  }
}
$('#live').addEventListener('toggle', () => {
  if ($('#live').open) syncCalendar();
});
syncCalendar();
