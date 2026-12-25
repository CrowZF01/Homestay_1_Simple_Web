/* ==========================================================================
   GET /api/owner-calendar
   Untuk halaman /admin: tanggal dari Booking.com dan Airbnb secara terpisah.
   Hanya untuk pemilik yang sudah login; tokennya dicek ke Supabase.

   Berbeda dari /api/availability, satu kalender yang gagal ditandai (ok: false)
   dan yang lain tetap dikirim, supaya pemilik tahu persis mana yang bermasalah.
   ========================================================================== */

const { CALENDARS, calendarLink, readCalendar, callDatabase } = require('./_sources');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'method_not_allowed' });
  }

  const token = /^Bearer (\S+)$/.exec(req.headers.authorization || '')?.[1];
  if (!token) return res.status(401).json({ error: 'login_required' });
  try {
    const check = await callDatabase('is_owner', token);
    if (check.status === 401) return res.status(401).json({ error: 'login_required' });
    if (!check.ok) throw new Error(`Supabase: HTTP ${check.status}`);
    if ((await check.json()) !== true) return res.status(403).json({ error: 'not_owner' });
  } catch (err) {
    console.error('Owner calendar: gagal mengecek login.', err.message);
    return res.status(502).json({ error: 'login_check_failed' });
  }

  const entries = await Promise.all(Object.keys(CALENDARS).map(async (name) => {
    if (!calendarLink(name)) return [name, { ok: false, stays: [] }];
    try {
      return [name, { ok: true, stays: await readCalendar(name, true) }];
    } catch (err) {
      console.error('Owner calendar:', err.message);
      return [name, { ok: false, stays: [] }];
    }
  }));
  return res.status(200).json(Object.fromEntries(entries));
};
