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

  import('/lounge/showcase/counts.js?v=20261221-4cohorts').then(({ updateCounts }) => {
    updateCounts();
    addEventListener('pageshow', event => { if (event.persisted) updateCounts(); });
  }).catch(() => {}); // Both links stay usable without counts.
})();

(() => {
  const tabs = [...document.querySelectorAll('.filters button:not([hidden])')];
  const publishedPanels = new Set(tabs.map(button => button.getAttribute('aria-controls')));
  function chooseTab(active) {
    for (const button of tabs) {
      const selected = button === active;
      button.setAttribute('aria-pressed', String(selected));
      document.getElementById(button.getAttribute('aria-controls')).hidden = !selected;
    }
  }
  for (const button of tabs) button.addEventListener('click', () => chooseTab(button));
  function openResourceLink() {
    const panel = location.hash.slice(1);
    const linked = tabs.find(button => button.getAttribute('aria-controls') === panel);
    if (linked) chooseTab(linked);
    if (panel && document.getElementById(panel)?.classList.contains('lesson-grid')) {
      document.getElementById('resources').scrollIntoView({block:'start'});
    }
  }
  chooseTab(tabs[0]);
  openResourceLink();
  window.addEventListener('hashchange', openResourceLink);

  const input = document.getElementById('query');
  const results = document.getElementById('matches');
  const list = results.querySelector('.match-list');
  const more = document.getElementById('load-more');
  const types = results.querySelector('.result-types');
  const suggestions = document.querySelector('.suggestions');
  const resultCount = document.getElementById('result-count');
  const records = new Map();
  const normalize = text => text.normalize('NFC').toLowerCase().replace(/\s/g, '');
  function add(label, title, url, keywords = '', newTab = false) {
    const type = label.startsWith('리포트') ? '리포트'
      : label.startsWith('프롬프트') ? '프롬프트'
      : label.startsWith('커뮤니티') ? '커뮤니티' : label;
    const name = normalize(title);
    const detail = normalize(keywords);
    records.set(url, {label, type, title, url, newTab, name, detail, text:name + detail + normalize(label)});
  }
  for (const el of document.querySelectorAll('.lesson-grid a, .links a, .videos a, .event-films a')) {
    const panel = el.closest('.lesson-grid');
    if (panel && !publishedPanels.has(panel.id)) continue;
    const title = el.querySelector('strong')?.textContent;
    if (title) add(el.closest('section')?.querySelector('h2')?.textContent || '모임 영상', title,
      el.getAttribute('href'), [el.querySelector('span')?.textContent, el.dataset.keywords].join(' '), el.target === '_blank');
  }
  add('프롬프트', '레비 사이버펑크 영상 연출 가이드', '/lounge/community/#prompt-board/prompt-lebi-cyber', '카메라워크 촬영 장면 전환');
  add('프롬프트', 'AI 숏드라마 제작 가이드', '/lounge/community/#prompt-board/prompt-short-drama-factory', '10초 영상');
  add('프롬프트', '프롬프트 전체 보기', '/lounge/community/#prompt-board');
  add('커뮤니티', '모임 일정', '/lounge/community/#calendar');
  add('커뮤니티', '자유게시판', '/lounge/community/#board');
  for (const link of document.querySelectorAll('.cohort-actions a')) {
    add('수강생 작품', link.getAttribute('aria-label'), link.getAttribute('href'));
  }
  add('커뮤니티', '빌더버스 입장', '/builderbus');
  let loading, incomplete = false, pending = false, limit = 8, chosenType = '';
  function loadCatalogs() {
    if (loading) return;
    pending = true;
    loading = Promise.allSettled([
      import('./community/lookbook-data.js').then(({BRANDS}) => {
        for (const brand of BRANDS) add('브랜드 룩북', [brand.brand_ko,brand.brand].filter(Boolean).join(' · '),
          '/lounge/community/#lookbook/' + encodeURIComponent(brand.slug), (brand.industry || []).join(' '));
      }),
      fetch('./reports/catalog.json').then(response => response.json()).then(reports => {
        for (const item of reports) add('리포트 · ' + item.category, item.title, item.url, item.summary);
      })
    ]).then(status => {
      pending = false;
      incomplete = status.some(result => result.status === 'rejected');
      render();
    });
  }
  function render() {
    const keywords = input.value.trim().toLowerCase().split(/\s+/).map(normalize);
    results.hidden = !keywords[0];
    if (results.hidden) return;
    // Prioritize a resource's own title over words shared by its whole category.
    const term = keywords.join('');
    function rank(item) {
      if (item.name === term || item.name === term + '전체보기') return 0;
      if (item.name.startsWith(term)) return 1;
      if (keywords.every(word => item.name.includes(word))) return 2;
      if (keywords.every(word => item.detail.includes(word))) return 3;
      return 4;
    }
    const all = [...records.values()].filter(item => keywords.every(word => item.text.includes(word)))
      .sort((a,b) => rank(a) - rank(b));
    const counts = new Map([['', all.length]]);
    for (const {type} of all) counts.set(type, (counts.get(type) || 0) + 1);
    if (!counts.has(chosenType)) chosenType = '';
    const hits = chosenType ? all.filter(item => item.type === chosenType) : all;
    resultCount.textContent = pending ? '자료를 찾고 있어요' : '검색 결과 ' + hits.length + '개';
    types.hidden = counts.size <= 2;
    const focused = types.contains(document.activeElement) ? document.activeElement.dataset.type : undefined;
    types.replaceChildren(...[...counts].map(([type, count]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.type = type;
      btn.textContent = (type || '전체') + ' ' + count;
      btn.setAttribute('aria-pressed', String(chosenType === type));
      return btn;
    }));
    if (focused !== undefined) [...types.children].find(b => b.dataset.type === focused)?.focus({preventScroll:true});
    list.replaceChildren();
    for (const hit of hits.slice(0,limit)) {
      const link = document.createElement('a');
      link.href = hit.url;
      if (hit.newTab) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
      const label = document.createElement('span');
      label.textContent = hit.label;
      const title = document.createElement('strong');
      title.textContent = hit.title;
      link.append(label,title);
      list.append(link);
    }
    if ((!hits.length && !pending) || incomplete) {
      const notice = document.createElement('p');
      notice.textContent = incomplete ? '일부 목록을 불러오지 못했어요. 아래 메뉴에서 자료를 열어 보세요.' : '검색어를 줄이거나 다른 단어로 찾아보세요.';
      list.append(notice);
    }
    more.hidden = hits.length <= limit;
  }
  types.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button) return;
    chosenType = button.dataset.type;
    limit = 8;
    render();
  });
  suggestions.hidden = false;
  suggestions.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button) return;
    input.value = button.textContent;
    input.form.requestSubmit();
  });
  function search() {
    chosenType = '';
    limit = 8;
    loadCatalogs();
    render();
  }
  input.addEventListener('focus', loadCatalogs);
  input.addEventListener('input', search);
  input.form.addEventListener('submit', event => {
    event.preventDefault();
    if (!input.value.trim()) return input.focus();
    search();
    resultCount.focus({preventScroll:true});
    results.scrollIntoView({block:'start'});
  });
  more.addEventListener('click', () => { limit += 16; render(); });
  function clear() { input.value = ''; render(); input.focus(); }
  document.getElementById('reset-query').addEventListener('click', clear);
  input.addEventListener('keydown', event => { if (event.key === 'Escape') clear(); });
  document.addEventListener('keydown', event => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.isComposing ||
        event.target.closest('input, textarea, [contenteditable]')) return;
    event.preventDefault();
    input.focus();
    input.select();
  });
  if (input.value) { loadCatalogs(); render(); }
})();
