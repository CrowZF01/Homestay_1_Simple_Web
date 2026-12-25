/* Pratinjau di komputer sendiri, termasuk /api.
   Jalankan dari folder proyek:
     node tests/preview.js          tanggal contoh (karangan)
     node tests/preview.js error    tampilan saat kalender gagal dibaca
   Lalu buka http://localhost:4173. Berhenti dengan Ctrl+C.
   Hati-hati: login dan data di /admin memakai Supabase yang ASLI, juga dari sini. */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const APIS = { '/api/availability': require('../api/availability'), '/api/owner-calendar': require('../api/owner-calendar') };

const ROOT = path.join(__dirname, '..');
const PORT = 4173;
const failing = process.argv[2] === 'error';
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg'
};

// Booking contoh: [mulai, selesai] dalam hari dari sekarang
const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10).replace(/-/g, '');
const calendar = (stays, summary) => ['BEGIN:VCALENDAR',
  ...stays.flatMap(([a, b]) => ['BEGIN:VEVENT', `DTSTART;VALUE=DATE:${day(a)}`, `DTEND;VALUE=DATE:${day(b)}`, `SUMMARY:${summary}`, 'END:VEVENT']),
  'END:VCALENDAR'].join('\r\n');
const SAMPLES = {
  '/_contoh/booking.ics': calendar([[2, 5], [9, 12], [24, 26], [47, 50]], 'CLOSED - Not available'),
  '/_contoh/airbnb.ics': calendar([[5, 7], [17, 19], [33, 37], [61, 64]], 'Reserved')
};
process.env.ICAL_BOOKING = `http://127.0.0.1:${PORT}/_contoh/${failing ? 'tidak-ada' : 'booking'}.ics`;
process.env.ICAL_AIRBNB = `http://127.0.0.1:${PORT}/_contoh/airbnb.ics`;
process.env.SUPABASE_URL = `http://127.0.0.1:${PORT}/_contoh`; // hanya untuk /api: catatan contoh
const iso = (n) => day(n).replace(/(....)(..)(..)/, '$1-$2-$3');
SAMPLES['/_contoh/rest/v1/rpc/booked_dates'] = JSON.stringify([{ check_in: iso(14), check_out: iso(15) }, { check_in: iso(40), check_out: iso(42) }]);
SAMPLES['/_contoh/rest/v1/rpc/is_owner'] = 'true';

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (SAMPLES[url]) return res.end(SAMPLES[url]);
  if (APIS[url]) {
    res.status = (code) => { res.statusCode = code; return res; };
    res.json = (body) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); };
    return APIS[url](req, res);
  }
  const file = path.join(ROOT, url === '/admin' ? 'admin/index.html' : url.endsWith('/') ? url + 'index.html' : url);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.statusCode = 404;
    return res.end('Not found');
  }
  res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
  res.setHeader('Cache-Control', 'no-store');
  fs.createReadStream(file).pipe(res);
});

server.on('error', (err) => {
  console.error(err.code === 'EADDRINUSE' ? `Port ${PORT} sedang dipakai. Tutup pratinjau yang lama dulu.` : err.message);
  process.exit(1);
});
server.listen(PORT, '127.0.0.1', () => {
  console.log(`Buka http://localhost:${PORT}/#availability`);
  console.log(failing ? 'Mode: kalender gagal dibaca.' : 'Tanggal terisi di sini hanya CONTOH, bukan booking asli.');
});
