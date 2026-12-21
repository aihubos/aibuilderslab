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
