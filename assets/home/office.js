(() => {
  const tour = document.getElementById('office-tour');
  const toggle = document.getElementById('office-toggle');
  const root = document.documentElement;
  if (!tour || !toggle || !tour.canPlayType('video/mp4')) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let enabled = !reduce.matches && !navigator.connection?.saveData;
  let visible = !('IntersectionObserver' in window);
  let failed = false;
  tour.muted = true;
  function updateControl() {
    const label = tour.paused ? '빌더버스 영상 재생' : '빌더버스 영상 일시정지';
    toggle.toggleAttribute('data-playing', !tour.paused);
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
  }
  function sync() {
    if (failed) return;
    if (!enabled || !visible || document.hidden) {
      tour.pause();
      return;
    }
    tour.play().catch(() => updateControl());
  }
  function usePoster() {
    if (tour.currentSrc && !tour.error) return;
    failed = true;
    toggle.hidden = true;
    const poster = document.createElement('img');
    poster.src = tour.poster;
    poster.alt = '빌더버스 가상 사무실';
    poster.style.width = poster.style.height = '100%';
    poster.style.objectFit = 'cover';
    tour.replaceWith(poster);
  }
  tour.addEventListener('error', usePoster);
  tour.querySelector('source:last-child').addEventListener('error', usePoster);
  tour.addEventListener('play', updateControl);
  tour.addEventListener('pause', updateControl);
  toggle.addEventListener('click', () => {
    enabled = tour.paused;
    sync();
  });
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pageshow', sync);
  new MutationObserver(() => {
    enabled = root.dataset.motion === 'playing' && !navigator.connection?.saveData;
    sync();
  }).observe(root, { attributes: true, attributeFilter: ['data-motion'] });
  if (!visible) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }).observe(tour);
  }
  toggle.hidden = false;
  updateControl();
  sync();
})();
