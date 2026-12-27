// Builders Lounge home: menu, example filter, showcase count and site-wide search.
(() => {
  const header = document.querySelector('header');
  const toggle = document.getElementById('menu');
  const nav = document.getElementById('nav');
  const narrow = window.matchMedia('(max-width: 980px)');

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
  narrow.addEventListener('change', () => setMenu(false));
  const raise = () => header.classList.toggle('raised', scrollY > 8);
  addEventListener('scroll', raise, {passive:true});
  raise();

  // The total is a courtesy. A failed request leaves the sentence as written.
  const total = document.querySelector('[data-total-count]');
  async function updateTotal() {
    try {
      const response = await fetch('/lounge/api/stats', {cache:'no-store'});
      if (!response.ok) return;
      const {cohorts} = await response.json();
      const sum = cohorts.reduce((count, row) => count + (Number.isInteger(row.entries) ? row.entries : 0), 0);
      if (sum > 0) total.textContent = '1~4기 수강생이 올린 작품 ' + sum.toLocaleString('ko-KR') + '개';
    } catch { /* Links work without the number. */ }
  }
  if (total) {
    updateTotal();
    addEventListener('pageshow', event => { if (event.persisted) updateTotal(); });
  }

  const kinds = document.querySelector('.chips[data-filter]');
  if (kinds) {
    const cards = [...document.querySelectorAll('#example-list [data-kind]')];
    kinds.hidden = false;
    kinds.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      for (const other of kinds.children) other.setAttribute('aria-pressed', String(other === button));
      for (const card of cards) card.hidden = !!button.dataset.kind && card.dataset.kind !== button.dataset.kind;
    });
  }
})();

(() => {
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
  for (const el of document.querySelectorAll('[data-group] a')) {
    const title = el.querySelector('strong')?.textContent;
    if (!title) continue;
    add(el.closest('[data-group]').dataset.group, title, el.getAttribute('href'),
      [el.querySelector('small')?.textContent, el.querySelector('span')?.textContent, el.dataset.keywords].join(' '), el.target === '_blank');
  }
  add('프롬프트', '레비 사이버펑크 영상 연출 가이드', '/lounge/community/#prompt-board/prompt-lebi-cyber', '카메라워크 촬영 장면 전환');
  add('프롬프트', 'AI 숏드라마 제작 가이드', '/lounge/community/#prompt-board/prompt-short-drama-factory', '10초 영상');
  add('프롬프트', '프롬프트 전체 보기', '/lounge/community/#prompt-board');
  add('커뮤니티', '모임 일정', '/lounge/community/#calendar');
  add('커뮤니티', '자유게시판', '/lounge/community/#board');
  add('커뮤니티', 'AI 질문', '/lounge/community/?category=ai_question#board', '실습하다 막힌 부분 물어보기');
  add('커뮤니티', '정보 공유', '/lounge/community/?category=knowledge_share#board', '도구와 활용법');
  add('커뮤니티', '빌더버스 입장', '/builderbus');
  add('수강생 작품', '수강생 작품 전체 보기', '/lounge/showcase/', '1기 2기 3기 4기 쇼케이스');
  add('수강생 작품', '내 작품 올리기', '/lounge/upload/', '결과물 등록');
  add('샘플 영상', '수업 샘플 영상', '/lounge/samples/', '쇼츠 숏드라마 매장 홍보');
  add('샘플 영상', 'AI 빌더스랩 2026 송년의 밤', 'https://youtu.be/nsJXE8Pnc24', '모임 영상 유튜브', true);
  add('커리큘럼', '1기 커리큘럼', '/lounge/cohorts/1/cohort1.html');
  add('커리큘럼', '2기 커리큘럼', '/lounge/cohorts/2/');
  add('커리큘럼', '3기 커리큘럼', '/lounge/cohorts/3/');
  add('커리큘럼', '기수별 안내', '/lounge/apply/', '기수 신청');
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
