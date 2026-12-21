(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const root = document.documentElement;
  const menu = $('[data-menu-toggle]');
  function closeMenu() {
    if (menu.getAttribute('aria-expanded') === 'true') menu.click();
  }
  document.addEventListener('click', e => {
    if (!e.target.closest('[data-menu-toggle], [data-site-nav]')) closeMenu();
  });
  $('header').addEventListener('focusout', e => {
    if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) closeMenu();
  });

  // A native scroll surface keeps touch, keyboard and pointer navigation in sync.
  const stories = $('#stories');
  const [back, next] = $$('.slide-controls button');
  const meter = $('.slide-progress');
  const animated = () => root.dataset.motion === 'playing';
  function updateRail() {
    const extent = stories.scrollWidth - stories.clientWidth;
    const fraction = stories.clientWidth / Math.max(stories.scrollWidth, 1);
    back.disabled = stories.scrollLeft < 2;
    next.disabled = stories.scrollLeft >= extent - 2;
    meter.hidden = extent < 2;
    meter.style.setProperty('--length', 100 * fraction + '%');
    meter.style.setProperty('--pos', 100 * stories.scrollLeft / Math.max(1, stories.clientWidth) + '%');
  }
  function move(count) {
    const step = stories.children[1].offsetLeft - stories.children[0].offsetLeft;
    stories.scrollBy({left:step * count, behavior:animated() ? 'smooth' : 'instant'});
  }
  for (const button of [back, next]) {
    button.addEventListener('click', () => move(Number(button.dataset.move)));
  }
  stories.addEventListener('scroll', updateRail, {passive:true});
  stories.addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    if (e.target !== stories) {
      const current = e.target.closest('li');
      const item = e.key === 'ArrowLeft' ? current.previousElementSibling : current.nextElementSibling;
      item?.querySelector('a').focus();
    } else move(e.key === 'ArrowLeft' ? -1 : 1);
  });
  new ResizeObserver(updateRail).observe(stories);
  updateRail();

  // Remove inactive players so a video in a hidden tab never keeps playing.
  const toggles = $$('.choices button');
  const previews = new Map($$('.ytg-card').map(card => [card,card.querySelector('a[data-yt]').cloneNode(true)]));
  function selectExamples(id) {
    for (const button of toggles) {
      const target = document.getElementById(button.getAttribute('aria-controls'));
      button.setAttribute('aria-pressed', String(id === target.id));
      target.hidden = id !== target.id;
      if (target.hidden) {
        for (const frame of target.querySelectorAll('iframe')) {
          frame.replaceWith(previews.get(frame.closest('.ytg-card')).cloneNode(true));
        }
      }
    }
  }
  for (const button of toggles) {
    button.addEventListener('click', () => selectExamples(button.getAttribute('aria-controls')));
  }
  function followFragment() {
    const id = location.hash.slice(1);
    if (id === 'earlier') $('#earlier').open = true;
    if (toggles.some(btn => btn.getAttribute('aria-controls') === id)) {
      selectExamples(id);
      document.getElementById(id).scrollIntoView({block:'start'});
    }
  }
  selectExamples('examples');
  followFragment();
  window.addEventListener('hashchange', followFragment);

  if ('IntersectionObserver' in window) {
    const enter = new IntersectionObserver(entries => {
      for (const item of entries) {
        if (!item.isIntersecting) continue;
        if (animated() && item.boundingClientRect.top > 100) item.target.classList.add('enter');
        enter.unobserve(item.target);
      }
    }, {threshold:.04});
    $$('.heading, .courses, .community, .business, .faq').forEach(el => enter.observe(el));
  }

  // Like /class/, publish January only. Keep dates in Korea time, and group
  // morning and afternoon practice as a single day on the home page.
  const month = '2027-01';
  const courseLinks = $$('.courses [data-course]');
  const status = $('#sync-status');
  let busy = false;
  let lastRead = 0;
  function present(items) {
    const dates = new Map(courseLinks.map(a => [a.dataset.course, new Map()]));
    const now = Date.now();
    for (const e of items) {
      if (!dates.has(e?.cat) || !e.date?.startsWith(month + '-') || !/^\d{4}-\d{2}-(0[1-9]|[12]\d|3[01])$/.test(e.date)) continue;
      const title = e.title || e.short || '';
      if (/마감|취소|휴강|모집\s*종료|코칭/.test(title)) continue;
      const lesson = title.match(/(\d+)\s*(?:차시|회차|주차)/)?.[1];
      if (e.cat === 'regular' && (lesson ? Number(lesson) !== 1 : !/개강|첫\s*수업/.test(title))) continue;
      const match = e.time?.match(/^(\d{1,2}:\d{2})\s*[~–—-]\s*\d{1,2}:\d{2}$/);
      if (!match) continue;
      const start = Date.parse(e.date + 'T' + match[1].padStart(5,'0') + ':00+09:00');
      if (!Number.isFinite(start)) continue;
      const days = dates.get(e.cat);
      const current = days.get(e.date) || {starts:new Set(), split:false};
      current.starts.add(start);
      current.split ||= /오전|오후/.test(title);
      days.set(e.date, current);
    }
    for (const link of courseLinks) {
      const key = link.dataset.course;
      const labels = [];
      for (const [date, info] of [...dates.get(key)].sort(([a],[b]) => a.localeCompare(b))) {
        const available = key === 'oneday'
          ? Math.min(...info.starts) > now && (!info.split || info.starts.size > 1)
          : Math.max(...info.starts) > now;
        if (!available) continue;
        const day = '일월화수목금토'[new Date(date).getUTCDay()];
        labels.push(Number(date.slice(5,7)) + '/' + Number(date.slice(-2)) + '(' + day + ')');
      }
      const caption = labels.length ? labels.join(' · ') + (key === 'regular' ? ' 개강' : '') : '다음 일정 문의';
      const line = link.querySelector('strong');
      if (line.textContent !== caption) line.textContent = caption;
    }
    status.textContent = '2027년 1월 · 한국 시간 기준 · 구글 캘린더 연동 중';
  }
  async function refresh() {
    if (busy || document.hidden) return;
    busy = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const url = new URL('https://aibl-calendar-sync.report-request-board.workers.dev/');
      url.searchParams.set('start',month+'-01');
      url.searchParams.set('end',month+'-31');
      url.searchParams.set('_',Date.now());
      const response = await fetch(url,{cache:'no-store',signal:controller.signal});
      if (!response.ok) throw Error();
      const data = await response.json();
      if (!data.ok || !Array.isArray(data.events)) throw Error();
      present(data.events);
      lastRead = Date.now();
    } catch {
      status.textContent = (lastRead ? '마지막으로 확인한 참고용 일정입니다. ' : '') + '최신 일정은 수강 신청 페이지에서 확인하세요.';
    } finally {
      clearTimeout(timer);
      busy = false;
    }
  }
  window.addEventListener('pageshow', e => { if(e.persisted) refresh(); });
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('online',refresh);
  window.addEventListener('focus',() => { if(Date.now() - lastRead > 1000) refresh(); });
  setInterval(refresh,15000);
  refresh();
})();
