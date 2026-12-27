'use strict';

const $ = selector => document.querySelector(selector);
const $$ = selector => Array.from(document.querySelectorAll(selector));
const dialog = $('#enroll');
const cards = $$('.cards article');
const year = 2027;
const month = 1;
const publishedMonth = year + '-' + String(month).padStart(2, '0');
const lastDay = new Date(year, month, 0).getDate();
// Only January is published. Each successful response replaces the entire schedule.
const courses = {
  free: {title:'무료 설치 체험반', detail:'수강료 0원 · 1회 2시간'},
  regular: {title:'4주 정규 입문반', detail:'총 120,000원 · 주 1회 2시간씩 4회'},
  oneday: {title:'하루 완성 원데이', detail:'하루 150,000원 · 1/3(일) 23:59까지 120,000원'},
  online: {title:'격주 온라인 미팅', detail:'무료 · 온라인 AI 활용 사례 나눔'},
  coaching: {
    title:'1:1 맞춤 코칭', detail:'1시간 40,000원 · 30분 20,000원 · 일정 협의',
    inquiry:'배우고 싶은 주제와 가능한 일정을 상담하고 싶어요.'
  },
  mogakco: {
    title:'모각코', detail:'5,000원 · 정기 모임',
    inquiry:'참여할 수 있는 일정을 알려 주세요.'
  },
  influencer: {
    title:'인플루언서반', detail:'4주 · 정원 4명 이내 · 사전 문의',
    inquiry:'개강 일정과 수강료를 안내해 주세요.'
  }
};
const categories = {
  free:['무료 체험', '무료'], regular:['정규반', '정규'], oneday:['원데이', '원데이'],
  online:['온라인', '온라인'], mogakco:['모각코', '모각코']
};
let sessions = [];
let syncState = 'loading';
let filter = 'all';
let pickedDay = null;
let selected;
let active;
// Only honor links to published course cards. The calendar decides which dates
// can be selected, including when the visitor lands here from the home page.
const linkedCourse = new URLSearchParams(location.search).get('course');
let linkedCard = cards.find(card => card.dataset.course === linkedCourse);

function parseCalendar(events) {
  const unique = new Map();
  for (const e of events) {
    if (!e || !Object.hasOwn(categories, e.cat) || typeof e.date !== 'string' ||
        !e.date.startsWith(publishedMonth + '-') || !/^\d{4}-\d\d-\d\d$/.test(e.date)) continue;
    const day = Number(e.date.slice(-2));
    const match = String(e.time).match(/^([01]?\d|2[0-3]):([0-5]\d)\s*[~–—-]\s*([01]?\d|2[0-3]):([0-5]\d)$/);
    if (!match || day < 1 || day > lastDay) continue;
    const from = match[1].padStart(2,'0') + ':' + match[2];
    const to = match[3].padStart(2,'0') + ':' + match[4];
    const name = String(e.title || e.short || '');
    if (to <= from || /취소|휴강|코칭|1\s*[:대]\s*1/.test(name)) continue;
    const course = e.cat;
    const start = Date.parse(e.date + 'T' + from + ':00+09:00');
    const label = month + '/' + day + '(' + '일월화수목금토'[new Date(year, month - 1, day).getDay()] + ')';
    const slot = {course, day, start, label, time: from + ' – ' + to, group:'', closed:/마감|모집\s*종료/.test(name)};
    if (course === 'regular') {
      const cohort = name.match(/\d+\s*기/)?.[0];
      const group = name.match(/(주말|오전|오후|저녁|평일|야간)\s*반/)?.[0];
      const lesson = name.match(/(\d+)\s*(?:차시|회차|주차)/)?.[1];
      slot.group = [cohort, group].filter(Boolean).join(' ') || '정규반';
      if (lesson ? Number(lesson) !== 1 : !/개강|첫\s*수업/.test(name)) {
        slot.title = slot.group + (lesson ? ' ' + lesson + '차시' : ' 수업');
        slot.inquiry = true;
      }
    }
    if (course === 'mogakco') {
      slot.inquiry = true;
      slot.title = '모각코 ' + (from < '12:00' ? '오전' : '오후') + ' · 정기 모임';
    }
    if (course === 'oneday') slot.part = /오전|오후/.test(name);
    unique.set([course, start, slot.group].join('/'), slot);
  }

  // The two practice blocks are one registration. Keep their actual times in the message.
  const days = new Map();
  const result = [];
  for (const slot of [...unique.values()].sort((a, b) => a.start - b.start)) {
    if (slot.course !== 'oneday') {
      result.push(slot);
      continue;
    }
    const existing = days.get(slot.day);
    if (existing) {
      existing.time += ' / ' + slot.time;
      existing.closed ||= slot.closed;
      existing.part = false;
    } else {
      days.set(slot.day, slot);
      result.push(slot);
    }
  }
  return result;
}

function sessionHours(slot, tag = 'time') {
  const hours = node(tag, slot.time);
  const ranges = slot.time.split(' / ');
  if (ranges.length > 1) {
    hours.className = 'split-hours';
    hours.replaceChildren(...ranges.map(range => node('span', range)));
  }
  return hours;
}

function canApply(slot) {
  return syncState === 'ready' && !slot.title && !slot.closed && !slot.part && slot.start > Date.now();
}

function eventsForMonth() {
  return sessions.filter(s => filter === 'all' || filter === s.course);
}

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function eventTitle(s) {
  return s.title || (s.group ? '정규반 · ' + s.group + ' 개강' : courses[s.course].title);
}

function makeAction(s) {
  if (s.closed || s.start <= Date.now()) return node('span', '마감', 'expired');
  if (s.part) return node('span', '시간 확인 중', 'expired');
  const inquiry = s.inquiry || syncState !== 'ready';
  const action = node('button', inquiry ? (s.inquiry ? '참여 문의' : '문의') : '신청', 'row-apply');
  action.setAttribute('aria-label', eventTitle(s) + ' ' + s.label + ' ' + s.time + ' ' + action.textContent);
  action.addEventListener('click', () => openForm(s.course, syncState === 'ready' ? s : null));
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
    let action = makeAction(s);
    if (s.course === 'regular' && canApply(s)) {
      const pair = node('div', '', 'day-actions');
      pair.append(makeAction({...s, title:s.group + ' 1차시', inquiry:true}), action);
      action = pair;
    }
    row.append(sessionHours(s), node('strong', eventTitle(s)), action);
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
  return categories[s.course][0];
}

function renderMonth(events) {
  const grid = $('#month-grid');
  // Keep each date button mounted while network results arrive or filters change.
  const reuse = grid.dataset.view === String(month);
  const offset = new Date(year, month - 1, 1).getDay();
  const days = lastDay;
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
  $('#list-title').textContent = filter === 'all' ? '수강 신청 일정' :
    filter === 'regular' ? '정규반 신청·참여 문의' :
    categories[filter][0] + (filter === 'mogakco' ? ' 문의 일정' : ' 신청 일정');
  $('.schedule-list-title span').textContent = '한국 시간 기준' +
    (filter === 'all' ? ' · 정규반은 개강일 표시' : filter === 'regular' ? ' · 모든 차시 참여 문의 가능' : '');
  for (const s of events) {
    // The combined list stays compact. Filtering shows individual meetings as well.
    if (s.inquiry && filter === 'all') continue;
    const row = node('div', '', 'date-row');
    row.dataset.kind = s.course;
    const name = node('div', '', 'row-title');
    name.append(node('strong', s.title || courses[s.course].title));
    if (s.group && !s.inquiry) name.append(node('span', s.group + ' 개강'));
    row.append(node('b', s.label), name, sessionHours(s), makeAction(s));
    calendar.append(row);
  }
  if (!calendar.children.length) {
    const empty = syncState === 'loading' ? '일정을 확인하고 있습니다.' : syncState === 'error'
      ? '최신 일정은 카카오톡으로 확인해 주세요.' : '이번 달에는 해당 신청 일정이 없습니다.';
    calendar.append(node('p', empty, 'empty-day'));
  }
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

function renderLessonTimes() {
  // Show the shared timetable only while all the one-day dates agree.
  const times = [...new Set(sessions.filter(s => s.course === 'oneday' && canApply(s)).map(s => s.time))];
  const blocks = times.length === 1 ? times[0].split(' / ') : [];
  const lessonTimes = blocks.length === 2 ? [
    blocks[0], blocks[0].slice(-5) + ' – ' + blocks[1].slice(0, 5), blocks[1]
  ] : [];
  $$('#tab-oneday .lessons h3').forEach((heading, index) => {
    heading.dataset.topic ||= heading.textContent;
    heading.textContent = (lessonTimes[index] ? lessonTimes[index] + ' · ' : '') + heading.dataset.topic;
  });
}

function renderDates() {
  const loading = syncState === 'loading';
  const offline = syncState === 'error';
  $('.cards').setAttribute('aria-busy', String(loading));
  for (const card of cards) {
    const course = card.dataset.course;
    const slots = sessions.filter(s => s.course === course && canApply(s));
    const dates = [...new Set(slots.map(s => s.label))];
    const row = card.querySelector('.dates');
    if (dates.length) {
      // Multiple sessions on a date still lead to the complete time picker.
      const options = dates.map(date => {
        const button = node('button', date, 'pick-date');
        button.type = 'button';
        button.setAttribute('aria-label', courses[course].title + ' ' + date + ' 선택');
        button.addEventListener('click', () => openForm(course, slots.find(s => s.label === date)));
        return button;
      });
      if (course === 'regular') options.unshift(node('small', '개강'));
      row.replaceChildren(...options);
    } else {
      row.textContent = loading ? '일정 확인 중' : offline ? '카카오톡으로 일정 문의' : '다음 일정 문의';
    }
    card.querySelector('.short-label').textContent = dates.length ? '신청' : loading ? '확인 중' : '문의';
    const action = dates.length ? '일정 선택하고 신청' : loading ? '일정 확인 중' : '일정 문의';
    card.querySelector('.pick span').textContent = action;
    card.querySelector('.pick').setAttribute('aria-label', courses[course].title + ' ' + action);
  }
  for (const button of $$('[data-apply]')) {
    const course = button.dataset.apply;
    button.disabled = loading && course in categories;
    if (button.matches('.pick')) continue;
    const title = {free:'무료 체험', regular:'4주 정규반', oneday:'원데이', online:'온라인 미팅'}[course];
    if (title) button.firstChild.textContent = title + (sessions.some(s => s.course === course && canApply(s)) ? ' 신청' : ' 문의');
  }
  const current = sessions.some(s => s.course !== 'online' && canApply(s));
  $('#course-title').textContent = current ? '모집 중인 수업' : '수업 안내';
  $('.opening').lastChild.textContent = current ? year + '년 ' + month + '월 수강생 모집' : '동탄 AI 실습 클래스';
  const state = $('#sync-state');
  state.dataset.state = syncState;
  state.textContent = loading ? '일정 확인 중' : offline ? '연결 재시도 중' : '구글 캘린더 연동 중';
  $('#sync-warning').hidden = !offline;
  $('#sync-warning').textContent = offline ? (lastSuccess ?
    koreaTime(lastSuccess).slice(5, 16).replace('-', '/') + '에 확인한 참고용 일정입니다. ' : '') +
    '최신 일정은 카카오톡으로 문의해 주세요.' : '';
  $('#schedule-note').hidden = offline;
  $('#month-status').textContent = offline ? '캘린더 연결이 끊겼습니다.' : state.textContent;
  renderLessonTimes();
  renderSchedule();
  const list = $('#live-list');
  list.replaceChildren();
  for (const s of sessions) {
    const row = node('div', '', 'live-row');
    row.append(node('b', s.label.split('(')[0]), node('span', eventTitle(s) + (s.closed ? ' · 마감' : '')), sessionHours(s, 'span'));
    list.append(row);
  }
}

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
    text.push(slot.title + ' 참여 문의드립니다.', year + '년 ' + date + ' ' + slot.time);
    text.push(active === 'regular' ? '이 차시에 참여할 수 있을까요?' : '이 모임에 참여할 수 있을까요?');
  } else if (slot) {
    const name = [course.title, slot.group].filter(Boolean).join(' ');
    const date = slot.label.replace('/', '월 ').replace('(', '일(');
    text.push(name + ' 신청합니다.', year + '년 ' + date + (active === 'oneday' ? '\n' : ' ') + slot.time);
    text.push(active === 'oneday' ? '잔여석과 얼리버드 적용 여부가 궁금해요.' : '남은 자리가 있을까요?');
  } else {
    text.push('AI빌더스랩 ' + course.title + ' 문의드립니다.', course.inquiry || '신청 가능한 일정을 알려 주세요.');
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

function openForm(key, requested, refresh = false) {
  linkedCard = null;
  if (!refresh && cards.some(card => card.dataset.course === key)) chooseProgram(key);
  if (!refresh && syncState === 'ready' && key in categories && Date.now() - lastSuccess > 2000) syncCalendar();
  active = key;
  const course = courses[key];
  const choices = $('#choices');
  const available = requested?.inquiry ? [] : sessions.filter(s => s.course === key && canApply(s));
  const first = requested || (refresh ? null : available[0]);
  const invalid = refresh && !first && available.length > 0;
  $('#apply-title').textContent = first?.inquiry ? first.title : course.title;
  $('label[for="message"]').textContent = available.length ? '신청 문구' : '문의 문구';
  $('#apply-detail').textContent = course.detail;
  $('#choice-summary').hidden = syncState !== 'error' || !(key in categories);
  $('#choice-summary').textContent = '캘린더 연결을 다시 시도하고 있어요.';
  $('#options').hidden = !available.length;
  $('#choice-title').textContent = key === 'oneday' ? '희망 날짜 선택' : '희망 일정 선택';
  $('#no-dates').hidden = !!available.length;
  $('#no-dates').textContent = first?.inquiry ? first.label + ' ' + first.time + ' · 참여 문의'
    : syncState === 'error' ? '최신 일정은 카카오톡으로 확인해 주세요.'
    : course.inquiry ? '카카오톡으로 일정을 상담해 주세요.' : '현재 신청 가능한 수업이 없습니다. 다음 일정을 문의해 주세요.';
  choices.replaceChildren();
  for (const s of available) {
    const label = node('label', '', key === 'oneday' ? 'option oneday' : 'option');
    const control = node('input');
    control.type = 'radio';
    control.name = 'session';
    control.value = s.start;
    control.checked = s === first;
    control.addEventListener('change', () => setMessage(s));
    label.append(control, node('b', s.label), sessionHours(s, 'span'));
    if (key !== 'oneday') label.append(node('small', s.group));
    choices.append(label);
  }
  setMessage(first);
  if (invalid) {
    $('#message').value = '희망 일정을 선택해 주세요.';
    $('#send').hidden = true;
  }
  if (refresh) $('#copy-status').textContent = invalid ? '일정이 바뀌었습니다. 날짜를 다시 골라 주세요.' : '최신 일정을 확인해 주세요.';
  if (!dialog.open) dialog.showModal();
  fitMessage();
  if (!refresh || invalid) $('.sheet-body').scrollTop = 0;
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
    openForm(active, null, true);
    $('#copy-status').textContent = '이미 시작한 수업입니다. 일정을 다시 확인해 주세요.';
    return;
  }
  if (selected && Date.now() - lastSuccess > pollMs) {
    syncCalendar();
    $('#copy-status').textContent = '일정을 확인하고 있습니다. 잠시 후 한 번 더 눌러 주세요.';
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

// One source for cards, the month, the list and all open enrollment forms.
const pollMs = 15000;
const cacheKey = 'aibl-public-classes-v1-' + publishedMonth;
let fetching = false;
let lastSuccess = 0;
let lastView = '';

function koreaTime(ms) {
  return new Date(ms + 9 * 3600000).toISOString().replace('T', ' ');
}

// Store only the public lesson rows. Never cache raw calendar entries or enable
// registration from a previous response after a failed request.
function restoreLastSchedule() {
  try {
    const cached = JSON.parse(localStorage.getItem(cacheKey));
    if (!cached || !Number.isFinite(cached.at) || !Array.isArray(cached.rows)) return;
    const rows = cached.rows.filter(s => s && Object.hasOwn(categories, s.course) &&
      Number.isFinite(s.start) && koreaTime(s.start).startsWith(publishedMonth + '-') &&
      typeof s.label === 'string' && typeof s.time === 'string' && typeof s.group === 'string');
    lastSuccess = cached.at;
    sessions = rows;
  } catch { /* Private browsing can block local storage. */ }
}

function updateView(next, state) {
  // Skip DOM updates on unchanged polls, but expire classes when they start.
  const now = Date.now();
  const view = JSON.stringify([state, next, next.filter(s => s.start <= now).length]);
  if (view === lastView) return;
  const before = sessions;
  const oldState = syncState;
  lastView = view;
  syncState = state;
  sessions = next;
  renderDates();
  if (linkedCard && state !== 'loading') {
    const card = linkedCard;
    const url = new URL(location.href);
    url.searchParams.delete('course');
    history.replaceState(history.state, '', url);
    card.querySelector('.pick').focus({preventScroll:true});
    openForm(card.dataset.course);
    return;
  }
  if (!dialog.open || !(active in categories)) return;
  const matching = next.find(s => selected && s.course === active && s.start === selected.start &&
    s.time === selected.time && s.group === selected.group && !s.closed && s.start > now &&
    state === 'ready' && (s.inquiry ? s.title === selected.title : canApply(s)));
  const current = matching && selected.inquiry ? selected : matching;
  const forCourse = items => JSON.stringify(items.filter(s => s.course === active));
  if (oldState !== state || (selected && !current) || forCourse(before) !== forCourse(next)
      || (!current?.inquiry && $('#choices').childElementCount !== next.filter(s => s.course === active && canApply(s)).length)) {
    openForm(active, current, true);
  }
}

async function syncCalendar() {
  if (fetching || document.hidden) return;
  fetching = true;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  let next;
  try {
    const url = new URL('https://aibl-calendar-sync.report-request-board.workers.dev/');
    url.searchParams.set('start', publishedMonth + '-01');
    url.searchParams.set('end', publishedMonth + '-' + lastDay);
    url.searchParams.set('_', Date.now());
    const response = await fetch(url, {cache:'no-store', signal:controller.signal});
    if (!response.ok) throw Error();
    const data = await response.json();
    if (!data.ok || !Array.isArray(data.events)) throw Error();
    next = parseCalendar(data.events);
  } catch {
    if (!lastSuccess) restoreLastSchedule();
    updateView(sessions, 'error');
    $('#cal-status').textContent = lastSuccess ? '연결이 끊겨 마지막으로 확인한 일정을 보여드립니다.' : '구글 캘린더에 다시 연결하고 있습니다.';
    return;
  } finally {
    clearTimeout(timeout);
    fetching = false;
  }
  lastSuccess = Date.now();
  try {
    localStorage.setItem(cacheKey, JSON.stringify({at:lastSuccess, rows:next}));
  } catch { /* Still keep the latest response in memory. */ }
  updateView(next, 'ready');
  const clock = koreaTime(lastSuccess).slice(11, 19);
  $('#cal-status').textContent = month + '월 수업·모임 ' + sessions.length + '건 · ' + clock + ' 확인 (한국 시간)';
}

$('#live').addEventListener('toggle', () => { if ($('#live').open) syncCalendar(); });
document.addEventListener('visibilitychange', syncCalendar);
window.addEventListener('pageshow', event => { if (event.persisted) syncCalendar(); });
window.addEventListener('online', syncCalendar);
window.addEventListener('focus', () => { if (Date.now() - lastSuccess > 1000) syncCalendar(); });
setInterval(syncCalendar, pollMs);
updateView([], 'loading');
syncCalendar();
