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

  const animated = () => root.dataset.motion === 'playing';
  function followFragment() {
    if (location.hash === '#earlier') $('#earlier').open = true;
  }
  followFragment();
  window.addEventListener('hashchange', followFragment);

  // Keep the whole gallery visible and use one full-size player on all screens.
  const player = $('#player');
  const screen = $('#screen');
  $('.videos').addEventListener('click', event => {
    const link = event.target.closest('[data-yt]');
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (!/^[a-zA-Z0-9_-]{11}$/.test(link.dataset.yt)) return;
    event.preventDefault();
    const frame = document.createElement('iframe');
    frame.title = link.dataset.ytTitle;
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.src = 'https://www.youtube-nocookie.com/embed/' + link.dataset.yt + '?autoplay=1&playsinline=1&rel=0';
    player.classList.toggle('portrait', Boolean(link.closest('.ytg-short')));
    $('#player-title').textContent = frame.title;
    $('#player a').href = link.href;
    screen.replaceChildren(frame);
    player.showModal();
  });
  player.querySelector('button').addEventListener('click', () => player.close());
  player.addEventListener('close', () => screen.replaceChildren());
  player.addEventListener('click', event => { if (event.target === player) player.close(); });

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
      if (/취소|휴강|코칭|1\s*[:대]\s*1/.test(title)) continue;
      const closed = /마감|모집\s*종료/.test(title);
      if (closed && e.cat !== 'oneday') continue;
      const lesson = title.match(/(\d+)\s*(?:차시|회차|주차)/)?.[1];
      if (e.cat === 'regular' && (lesson ? Number(lesson) !== 1 : !/개강|첫\s*수업/.test(title))) continue;
      const match = String(e.time).match(/^((?:[01]?\d|2[0-3]):[0-5]\d)\s*[~–—-]\s*((?:[01]?\d|2[0-3]):[0-5]\d)$/);
      if (!match || match[1].padStart(5,'0') >= match[2].padStart(5,'0')) continue;
      const start = Date.parse(e.date + 'T' + match[1].padStart(5,'0') + ':00+09:00');
      if (!Number.isFinite(start)) continue;
      const days = dates.get(e.cat);
      const current = days.get(e.date) || {starts:new Set(), split:false};
      current.starts.add(start);
      current.split ||= /오전|오후/.test(title);
      current.closed ||= closed;
      days.set(e.date, current);
    }
    for (const link of courseLinks) {
      const key = link.dataset.course;
      const labels = [];
      for (const [date, info] of [...dates.get(key)].sort(([a],[b]) => a.localeCompare(b))) {
        const available = key === 'oneday'
          ? !info.closed && Math.min(...info.starts) > now && (!info.split || info.starts.size > 1)
          : Math.max(...info.starts) > now;
        if (!available) continue;
        const day = '일월화수목금토'[new Date(date).getUTCDay()];
        labels.push(Number(date.slice(5,7)) + '/' + Number(date.slice(-2)) + '(' + day + ')');
      }
      const caption = labels.length ? labels.join(' · ') + (key === 'regular' ? ' 개강' : '') : '다음 일정 문의';
      const line = link.querySelector('strong');
      if (line.textContent !== caption) line.textContent = caption;
      const quick = $('[data-quick="' + key + '"] small');
      const shortCaption = labels.length > 2 ? labels[0] + ' 외 ' + (labels.length - 1) + '일' : caption;
      if (quick.textContent !== shortCaption) quick.textContent = shortCaption;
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
      for (const label of $$('.quick-courses small')) label.textContent = '최신 일정 확인하기';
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

  const mobileActions = $('.mobile-actions');
  function updateActions() {
    const community = $('.group-row').getBoundingClientRect();
    mobileActions.hidden = $('.hero .actions').getBoundingClientRect().bottom > 55 ||
      (community.bottom > 55 && community.top < innerHeight) ||
      $('#final-cta').getBoundingClientRect().top < innerHeight;
  }
  const observer = new IntersectionObserver(updateActions, {rootMargin:'-55px 0px 0px'});
  for (const el of $$('.hero .actions, .group-row, #final-cta, footer')) observer.observe(el);
  updateActions();
})();
