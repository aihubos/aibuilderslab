(() => {
  const header = document.querySelector('header');
  const toggle = document.getElementById('menu');
  const nav = document.getElementById('nav');
  const mobile = window.matchMedia('(max-width: 800px)');

  function setMenu(open) {
    header.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
    if (open) nav.querySelector('a').focus({preventScroll:true});
  }

  toggle.hidden = false;
  toggle.addEventListener('click', () => setMenu(!header.classList.contains('open')));
  document.addEventListener('click', event => {
    if (!toggle.contains(event.target)) setMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && header.classList.contains('open')) {
      setMenu(false);
      toggle.focus();
    }
  });
  header.addEventListener('focusout', event => {
    if (event.relatedTarget && !header.contains(event.relatedTarget)) setMenu(false);
  });
  mobile.addEventListener('change', () => setMenu(false));

  // Keep cohort links usable even when their public collection is empty or offline.
  async function showWorks(link) {
    const cohort = link.dataset.cohort;
    try {
      const response = await fetch('/lounge/api/entries?cohort=' + cohort, {cache:'no-store'});
      if (!response.ok) return;
      const {entries} = await response.json();
      const works = entries.filter(item => !item.hidden && item.title);
      const label = link.querySelector('strong');
      const summary = link.querySelector(':scope > div > span');
      if (works.length) {
        label.textContent = cohort + '기 작품 ' + works.length + '개 보기';
        summary.textContent = works.slice(0, 3).map(item => item.title).join(' · ');
      } else {
        label.textContent = cohort + '기 첫 작품 올리기';
        summary.textContent = '직접 만든 영상이나 링크를 공유해 주세요.';
        link.href = '/lounge/upload/?cohort=' + cohort;
      }
    } catch {
      // The original link and introduction remain in place.
    }
  }
  document.querySelectorAll('.works a').forEach(showWorks);
})();

(() => {
  const tabs = [...document.querySelectorAll('.filters button')];
  function chooseTab(active) {
    for (const button of tabs) {
      const selected = button === active;
      button.setAttribute('aria-pressed', String(selected));
      document.getElementById(button.getAttribute('aria-controls')).hidden = !selected;
    }
  }
  for (const button of tabs) button.addEventListener('click', () => chooseTab(button));
  chooseTab(tabs.find(button => '#' + button.getAttribute('aria-controls') === location.hash) || tabs[0]);

  const input = document.getElementById('query');
  const results = document.getElementById('matches');
  const list = results.querySelector('.match-list');
  const more = document.getElementById('load-more');
  const records = new Map();
  const normalize = text => text.normalize('NFC').toLowerCase().replace(/\s/g, '');
  function add(label, title, url, keywords = '') {
    records.set(url, {label, title, url, text:normalize([title,label,keywords].join(' '))});
  }
  for (const el of document.querySelectorAll('.lesson-grid a, .links a, .works a, .videos a, .event-films a')) {
    const title = el.querySelector('strong')?.textContent;
    if (title) add(el.closest('section')?.querySelector('h2')?.textContent || '모임 영상', title,
      el.getAttribute('href'), el.querySelector('span')?.textContent || '');
  }
  add('프롬프트', '레비 사이버펑크 영상 연출 가이드', '/lounge/community/#prompt-board/prompt-lebi-cyber', '카메라워크 촬영 장면 전환');
  add('프롬프트', 'AI 숏드라마 제작 가이드', '/lounge/community/#prompt-board/prompt-short-drama-factory', '10초 영상');
  add('프롬프트', '프롬프트 전체 보기', '/lounge/community/#prompt-board');
  add('커뮤니티', '모임 일정', '/lounge/community/#calendar');
  add('커뮤니티', '자유게시판', '/lounge/community/#board');
  add('커뮤니티', '빌더버스 입장', '/builderbus');
  let loading, incomplete = false, limit = 8;
  function loadCatalogs() {
    if (loading) return;
    loading = Promise.allSettled([
      import('./community/lookbook-data.js').then(({BRANDS}) => {
        for (const brand of BRANDS) add('브랜드 룩북', [brand.brand_ko,brand.brand].filter(Boolean).join(' · '),
          '/lounge/community/#lookbook/' + encodeURIComponent(brand.slug), (brand.industry || []).join(' '));
      }),
      fetch('./reports/catalog.json').then(response => response.json()).then(reports => {
        for (const item of reports) add('리포트 · ' + item.category, item.title, item.url, item.summary);
      })
    ]).then(status => {
      incomplete = status.some(result => result.status === 'rejected');
      render();
    });
  }
  function render() {
    const keywords = input.value.trim().toLowerCase().split(/\s+/).map(normalize);
    results.hidden = !keywords[0];
    if (results.hidden) return;
    const hits = [...records.values()].filter(item => keywords.every(word => item.text.includes(word)));
    document.getElementById('result-count').textContent = '검색 결과 ' + hits.length + '개';
    list.replaceChildren();
    for (const hit of hits.slice(0,limit)) {
      const link = document.createElement('a');
      link.href = hit.url;
      const label = document.createElement('span');
      label.textContent = hit.label;
      const title = document.createElement('strong');
      title.textContent = hit.title;
      link.append(label,title);
      list.append(link);
    }
    if (!hits.length || incomplete) {
      const notice = document.createElement('p');
      notice.textContent = incomplete ? '일부 목록을 불러오지 못했어요. 아래 메뉴에서 자료를 열어 보세요.' : '검색어를 줄이거나 다른 단어로 찾아보세요.';
      list.append(notice);
    }
    more.hidden = hits.length <= limit;
  }
  input.addEventListener('focus', loadCatalogs);
  input.addEventListener('input', () => { limit = 8; loadCatalogs(); render(); });
  input.form.addEventListener('submit', event => {
    event.preventDefault();
    if (!input.value.trim()) return input.focus();
    loadCatalogs();
    render();
    input.blur();
    results.scrollIntoView({block:'start'});
  });
  more.addEventListener('click', () => { limit += 16; render(); });
  function clear() { input.value = ''; render(); input.focus(); }
  document.getElementById('reset-query').addEventListener('click', clear);
  input.addEventListener('keydown', event => { if (event.key === 'Escape') clear(); });
  if (input.value) { loadCatalogs(); render(); }
})();
