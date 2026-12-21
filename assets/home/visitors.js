(() => {
  const blocks = document.querySelectorAll('[data-visit-counts]');
  if (!blocks.length) return;
  const key = 'aibl-home-visit-v1';
  let countedDay, inFlight = false;
  let lastUpdate = 0;
  const format = new Intl.NumberFormat('ko-KR');
  function tokenFor(day) {
    try {
      const saved = localStorage.getItem(key) || '';
      if (saved.startsWith(day + '/') && saved.length === 47) return saved.slice(11);
      if (!crypto.randomUUID) return null;
      const token = crypto.randomUUID();
      localStorage.setItem(key, day + '/' + token);
      return token;
    } catch {
      return null;
    }
  }
  async function request(day, token) {
    const options = token ? {method:'POST',headers:{'X-Visit':'home','X-Visit-Day':day},body:token} : {};
    const response = await fetch('/api/home-visits',{
      ...options,cache:'no-store',credentials:'omit',signal:window.AbortSignal?.timeout?.(7000)
    });
    if (!response.ok) throw new Error('Visit service unavailable');
    const data = await response.json();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.day) || !Number.isSafeInteger(data.today) ||
        !Number.isSafeInteger(data.total) || data.today < 0 || data.total < data.today) {
      throw new Error('Invalid visit counts');
    }
    return data;
  }
  async function refresh() {
    if (document.hidden || document.prerendering || inFlight) return;
    if (Date.now()-lastUpdate < 20000) return;
    inFlight = true;
    try {
      // The server supplies the KST date, including when a device clock is wrong.
      let data = await request();
      for (let attempt = 0; attempt < 2 && countedDay !== data.day; attempt++) {
        const day = data.day;
        const token = navigator.locks
          ? await navigator.locks.request(key, () => tokenFor(day)).catch(() => tokenFor(day))
          : tokenFor(day);
        if (!token) break;
        data = await request(day, token);
        if (data.day === day) countedDay = day;
      }
      lastUpdate = Date.now();
      for (const block of blocks) {
        block.querySelector('[data-visit-today]').textContent = format.format(data.today);
        block.querySelector('[data-visit-total]').textContent = format.format(data.total);
      }
    } catch { /* Keep the last confirmed numbers while offline. */ }
    finally { inFlight = false; }
  }
  document.addEventListener('visibilitychange',refresh);
  document.addEventListener('prerenderingchange',refresh);
  window.addEventListener('pageshow',refresh);
  window.addEventListener('online',refresh);
  setInterval(refresh,60000);
  refresh();
})();
