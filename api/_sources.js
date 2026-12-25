/* ==========================================================================
   Sumber tanggal terisi: kalender Booking.com dan Airbnb (iCal), dan tanggal
   yang dicoret pemilik di /admin (Supabase).

   Link .ics bersifat rahasia dan disimpan di Vercel > Settings > Environment Variables:
     ICAL_BOOKING    link ekspor dari Booking.com
     ICAL_AIRBNB     link ekspor dari Airbnb
   ========================================================================== */

const { parseIcs } = require('./_ical');

const CALENDARS = { booking: 'ICAL_BOOKING', airbnb: 'ICAL_AIRBNB' };
const TIMEOUT_MS = 8000;

// Kunci "publishable" memang untuk umum, sama dengan di connection/supabase.js.
// Yang menjaga datanya adalah aturan di supabase/owner.sql.
const supabase = () => ({
  url: process.env.SUPABASE_URL || 'https://lfuzqcznemwhjsvdpwml.supabase.co',
  key: process.env.SUPABASE_KEY || 'sb_publishable__ek2Ri_yHuAdqgOxlX3E-w_LzBE8wX2'
});

const calendarLink = (name) => (process.env[CALENDARS[name]] || '').trim();

async function readCalendar(name, withGuest = false) {
  const env = CALENDARS[name];
  let reason = 'network';
  try {
    const res = await fetch(calendarLink(name), {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'User-Agent': 'AcroliaHomestay-Availability/1.0', Accept: 'text/calendar, */*' }
    });
    reason = `HTTP ${res.status}`;
    if (!res.ok) throw new Error(reason);
    const text = await res.text();
    reason = 'isinya bukan kalender iCal yang utuh';
    return parseIcs(text, withGuest);
  } catch (err) {
    // Pesan asli err bisa memuat link rahasianya, jadi hanya alasan umum yang dicatat
    throw new Error(`${env}: ${err.name === 'TimeoutError' ? 'timeout' : reason}`);
  }
}

/** Panggil fungsi di database. token = milik orang yang sedang login (kosong = pengunjung). */
function callDatabase(fn, token) {
  const { url, key } = supabase();
  return fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { apikey: key, Authorization: `Bearer ${token || key}`, 'Content-Type': 'application/json' },
    body: '{}'
  });
}

/** Tanggal yang dicoret pemilik: [{ start, end }], tanpa nama dan catatan. */
async function readOwnerDates() {
  const res = await callDatabase('booked_dates');
  if (res.status === 404 && (await res.json().catch(() => ({}))).code === 'PGRST202') {
    console.warn('Availability: supabase/owner.sql belum dijalankan, tanggal dari /admin dilewati.');
    return [];
  }
  if (!res.ok) throw new Error(`Supabase: HTTP ${res.status}`);
  return (await res.json()).map((s) => ({ start: s.check_in, end: s.check_out }));
}

module.exports = { CALENDARS, calendarLink, readCalendar, readOwnerDates, callDatabase };
