/* ==========================================================================
   AVAILABILITY CALENDAR (index.html)
   Read-only: guests see which nights are taken, nothing can be chosen or booked here.
   Booked dates come from /api/availability (see api/availability.js).
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  const MONTHS_AHEAD = 12;
  const DAY = 86400000;

  const $ = (id) => document.getElementById(id);
  const root = $('calendar');
  if (!root) return;

  // All dates are plain YYYY-MM-DD strings, so the visitor's own time zone never shifts a day
  const toTime = (iso) => Date.parse(iso + 'T00:00:00Z');
  const addDays = (iso, n) => new Date(toTime(iso) + n * DAY).toISOString().slice(0, 10);
  const monthName = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' });

  // Today in Yogyakarta
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date());

  const firstMonth = today.slice(0, 7) + '-01';
  const addMonths = (iso, n) => {
    const d = new Date(toTime(iso));
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1)).toISOString().slice(0, 10);
  };

  const booked = new Set(); // nights that are taken, by check-in date
  let status = 'loading';   // loading | live | offline
  let month = 0;            // first visible month, counted from this month

  const visibleMonths = () => (window.matchMedia('(min-width: 1100px), (min-width: 640px) and (max-width: 960px)').matches ? 2 : 1);

  function dayHTML(iso) {
    const cls = ['day'];
    let note = '';
    if (iso < today) cls.push('is-past');
    else if (booked.has(iso)) { cls.push('is-booked'); note = ', booked'; }
    if (iso === today) { cls.push('is-today'); note += ', today'; }
    return `<td><span class="${cls.join(' ')}">${Number(iso.slice(8))}${note && `<span class="sr-only">${note}</span>`}</span></td>`;
  }

  function monthHTML(first) {
    const offset = (new Date(toTime(first)).getUTCDay() + 6) % 7; // weeks start on Monday
    const next = addMonths(first, 1);
    const cells = Array(offset).fill('<td></td>');
    for (let day = first; day < next; day = addDays(day, 1)) cells.push(dayHTML(day));
    while (cells.length < 42) cells.push('<td></td>'); // always six rows, so the page doesn't jump
    let rows = '';
    for (let i = 0; i < 42; i += 7) rows += `<tr>${cells.slice(i, i + 7).join('')}</tr>`;
    const days = [['Mon', 'Mo'], ['Tue', 'Tu'], ['Wed', 'We'], ['Thu', 'Th'], ['Fri', 'Fr'], ['Sat', 'Sa'], ['Sun', 'Su']];
    return `<table class="month"><caption>${monthName.format(toTime(first))}</caption>
      <thead><tr>${days.map(([l, s]) => `<th scope="col" abbr="${l}">${s}</th>`).join('')}</tr></thead>
      <tbody>${rows}</tbody></table>`;
  }

  let shown = 0;
  function render() {
    shown = visibleMonths();
    const lastStart = MONTHS_AHEAD - shown;
    month = Math.max(0, Math.min(month, lastStart));
    let html = '';
    for (let i = 0; i < shown; i++) html += monthHTML(addMonths(firstMonth, month + i));
    $('calMonths').innerHTML = html;
    $('calPrev').disabled = month === 0;
    $('calNext').disabled = month === lastStart;
    root.classList.toggle('is-loading', status === 'loading');
    root.classList.toggle('is-offline', status === 'offline');
  }

  $('calPrev').addEventListener('click', () => { month--; render(); });
  $('calNext').addEventListener('click', () => { month++; render(); });
  window.addEventListener('resize', () => { if (visibleMonths() !== shown) render(); });

  async function load() {
    try {
      const res = await fetch('/api/availability', { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!Array.isArray(data.booked)) throw new Error('unexpected response');
      for (const { start, end } of data.booked) {
        for (let day = start; day < end; day = addDays(day, 1)) booked.add(day);
      }
      status = 'live';
      const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' }).format(new Date(data.updatedAt));
      $('calStatus').textContent = `Updated at ${time} WIB. New bookings can take a few hours to appear.`;
    } catch (err) {
      // Never show unknown dates as free: say so
      console.warn('Availability could not be loaded:', err.message);
      status = 'offline';
      $('calKey').hidden = true;
      $('calStatus').textContent = 'We can\'t show booked dates right now. Ask us on WhatsApp and we will check your dates.';
    }
    render();
  }

  render();
  load();
});
