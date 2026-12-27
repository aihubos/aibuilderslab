// Shared interaction layer for the three landing pages. Content is usable without it.
(() => {
  const root = document.documentElement;
  const groupUrl = window.AI_BUILDERS_CONFIG?.application?.daangn;
  if (groupUrl?.startsWith('https://www.daangn.com/kr/group/')) {
    document.querySelectorAll('[data-daangn-group]').forEach(link => { link.href = groupUrl; });
  }
  const header = document.querySelector('header');
  const hero = document.querySelector('.hero');
  const stage = hero.querySelector('.hero-art');
  const nav = [...header.querySelectorAll('nav a[href^="#"]')]
    .map(link => ({link, section: document.getElementById(link.hash.slice(1))}))
    .filter(item => item.section);
  let scheduled = false;
  function paintHeader() {
    scheduled = false;
    const cursor = header.offsetHeight + 65;
    const max = root.scrollHeight - innerHeight;
    const progress = max > 0 ? Math.max(0, Math.min(1, scrollY / max)) : 0;
    const current = nav.find(({section}) => {
      const rect = section.getBoundingClientRect();
      return rect.top <= cursor && rect.bottom > cursor;
    });
    header.style.setProperty('--read', progress);
    header.classList.toggle('raised', scrollY > 8);
    for (const item of nav) {
      if (item === current) item.link.setAttribute('aria-current','location');
      else item.link.removeAttribute('aria-current');
    }
  }
  function invalidate() {
    if (!scheduled) requestAnimationFrame(paintHeader);
    scheduled = true;
  }
  window.addEventListener('scroll', invalidate, {passive:true});
  window.addEventListener('resize', invalidate);
  new ResizeObserver(invalidate).observe(document.body);
  paintHeader();

  const pointer = matchMedia('(hover:hover) and (pointer:fine)');
  function resetStage() {
    stage.style.removeProperty('--shift-x');
    stage.style.removeProperty('--shift-y');
  }
  hero.addEventListener('pointermove', event => {
    if (root.dataset.motion !== 'playing' || !pointer.matches) return;
    const rect = hero.getBoundingClientRect();
    stage.style.setProperty('--shift-x', ((event.clientX - rect.left) / rect.width - .5) * 22 + 'px');
    stage.style.setProperty('--shift-y', ((event.clientY - rect.top) / rect.height - .5) * 14 + 'px');
  });
  hero.addEventListener('pointerleave', resetStage);
  const motionControl = document.getElementById('motion-control');
  motionControl.addEventListener('click', resetStage);
  // Narrow headers hide the round toggle; a text button elsewhere drives the same control.
  const proxies = [...document.querySelectorAll('[data-motion-proxy]')];
  if (proxies.length) {
    const label = () => proxies.forEach(button => {
      button.textContent = root.dataset.motion === 'paused' ? '움직임 재생' : '움직임 멈추기';
    });
    proxies.forEach(button => {
      button.hidden = false;
      button.addEventListener('click', () => motionControl.click());
    });
    new MutationObserver(label).observe(root, {attributes:true, attributeFilter:['data-motion']});
    label();
  }
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      reveal.unobserve(entry.target);
      if (root.dataset.motion === 'playing' && entry.boundingClientRect.top > 80) {
        entry.target.classList.add('lab-reveal');
      }
    }
  }, {rootMargin:'0px 0px -20px'});
  document.querySelectorAll('.quick-courses, .office, .shortcuts, .lesson-grid, .resources, .readings, .cards, .block, .cohort-tile')
    .forEach(el => reveal.observe(el));
})();
