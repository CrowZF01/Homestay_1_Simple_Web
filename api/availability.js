/* ==========================================================================
   GET /api/availability
   Untuk pengunjung website: rentang tanggal yang sudah terisi, tanpa nama dan
   tanpa sumbernya. Hanya dari Booking.com dan Airbnb. Catatan pemilik di /admin sengaja
   tidak dipakai: itu untuk pemilik sendiri dan tidak ikut terhapus kalau tamunya batal.

   Kalau satu sumber gagal dibaca, endpoint ini membalas error, bukan data separuh:
   lebih baik website bilang "tanya kami" daripada menampilkan tanggal terisi sebagai kosong.
   ========================================================================== */

const { mergeStays, toJakartaDate, addDays } = require('./_ical');
const { CALENDARS, calendarLink, readCalendar } = require('./_sources');

const DAYS_AHEAD = 366;

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'method_not_allowed' });
  }

  const names = Object.keys(CALENDARS);
  const missing = names.filter((n) => !calendarLink(n)).map((n) => CALENDARS[n]);
  if (missing.length) {
    console.error('Availability: belum diisi di Vercel:', missing.join(', '));
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).json({ error: 'not_configured' });
  }

  try {
    const lists = await Promise.all(names.map((n) => readCalendar(n)));
    const now = new Date();
    const today = toJakartaDate(now);
    const until = addDays(today, DAYS_AHEAD);

    // Disimpan 15 menit di CDN Vercel, jadi kalender tidak dibaca ulang untuk tiap pengunjung
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=900, stale-while-revalidate=300');
    return res.status(200).json({
      updatedAt: now.toISOString(),
      until,
      booked: mergeStays(lists.flat(), today, until)
    });
  } catch (err) {
    console.error('Availability: gagal membaca kalender.', err.message);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: 'calendar_unavailable' });
  }
};
