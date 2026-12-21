// Recheck after uploads, edits and back navigation. Never turn a failed request into a zero.
let latest = 0;
export async function updateCounts() {
  const ticket = ++latest;
  try {
    const res = await fetch('/lounge/api/stats', { cache: 'no-store' });
    if (!res.ok) return;
    const { cohorts } = await res.json();
    if (ticket !== latest) return;
    for (const { cohort, entries } of cohorts) {
      if (!/^[1-4]$/.test(cohort) || !Number.isInteger(entries)) continue;
      const label = document.querySelector(`[data-count="${cohort}"]`);
      if (label) label.textContent = `작품 ${entries.toLocaleString('ko-KR')}개`;
    }
  } catch { /* Navigation does not depend on live totals. */ }
}
