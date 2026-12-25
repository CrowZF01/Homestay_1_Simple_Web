// Jalankan: node --test tests/availability.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { parseIcs, mergeStays } = require('../api/_ical');
const handler = require('../api/availability');
const ownerHandler = require('../api/owner-calendar');

const cal = (...events) =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', ...events.flatMap((e) => ['BEGIN:VEVENT', ...e, 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');

// Bentuk event mengikuti gaya masing-masing platform; isinya karangan
const airbnb = cal([
  'DTEND;VALUE=DATE:20270114', 'DTSTART;VALUE=DATE:20270112', 'UID:contoh-1@airbnb.com',
  'DESCRIPTION:Reservation URL: https://www.airbnb.com/hosting/reservations/details/CONTOH\\nPhone Number (La',
  ' st 4 Digits): 0000', 'SUMMARY:Reserved'
]);
const booking = cal(['DTSTART;VALUE=DATE:20270114', 'DTEND;VALUE=DATE:20270116', 'UID:contoh-2@booking.com', 'SUMMARY:CLOSED - Not available']);

test('tanggal check-out tetap kosong', () => {
  assert.deepEqual(parseIcs(airbnb), [{ start: '2027-01-12', end: '2027-01-14' }]);
});

test('tamu Airbnb dibedakan dari tanggal yang hanya ditutup', () => {
  const closed = cal(['DTSTART;VALUE=DATE:20270201', 'DTEND;VALUE=DATE:20270203', 'SUMMARY:Airbnb (Not available)']);
  assert.deepEqual(parseIcs(airbnb, true)[0], {
    start: '2027-01-12', end: '2027-01-14', guest: true, phone: '0000',
    link: 'https://www.airbnb.com/hosting/reservations/details/CONTOH'
  });
  assert.equal(parseIcs(closed, true)[0].guest, false);
  assert.equal(parseIcs(booking, true)[0].guest, false);
  const foreign = cal(['DTSTART;VALUE=DATE:20270201', 'SUMMARY:Reserved', 'DESCRIPTION:Reservation URL: https://www.airbnb.com.contoh.net/hosting/reservations/details/X']);
  assert.equal(parseIcs(foreign, true)[0].link, undefined);
});

test('event seharian Google yang berstatus Free tetap dihitung terisi', () => {
  const g = cal(['DTSTART;VALUE=DATE:20270120', 'DTEND;VALUE=DATE:20270122', 'TRANSP:TRANSPARENT', 'SUMMARY:Bu Contoh (WA)',
    'BEGIN:VALARM', 'TRIGGER:-P1D', 'DTSTART:19700101T000000', 'END:VALARM']);
  assert.deepEqual(parseIcs(g), [{ start: '2027-01-20', end: '2027-01-22' }]);
});

test('event berjam memakai tanggal Jogja', () => {
  // 14.00 WIB tanggal 12 sampai 11.00 WIB tanggal 14
  const utc = cal(['DTSTART:20270112T070000Z', 'DTEND:20270114T040000Z']);
  const local = cal(['DTSTART;TZID=Asia/Jakarta:20270112T140000', 'DTEND;TZID=Asia/Jakarta:20270114T110000']);
  // 23.00 UTC tanggal 11 sudah tanggal 12 di Jogja
  const late = cal(['DTSTART:20270111T230000Z', 'DTEND:20270113T010000Z']);
  assert.deepEqual(parseIcs(utc), [{ start: '2027-01-12', end: '2027-01-14' }]);
  assert.deepEqual(parseIcs(local), [{ start: '2027-01-12', end: '2027-01-14' }]);
  assert.deepEqual(parseIcs(late), [{ start: '2027-01-12', end: '2027-01-13' }]);
});

test('event tanpa akhir atau di hari yang sama menutup satu malam', () => {
  assert.deepEqual(parseIcs(cal(['DTSTART;VALUE=DATE:20270131'])), [{ start: '2027-01-31', end: '2027-02-01' }]);
  assert.deepEqual(parseIcs(cal(['DTSTART:20270131T020000Z', 'DTEND:20270131T050000Z'])), [{ start: '2027-01-31', end: '2027-02-01' }]);
  assert.deepEqual(parseIcs(cal(['DTSTART;VALUE=DATE:20270131', 'DURATION:P3D'])), [{ start: '2027-01-31', end: '2027-02-03' }]);
});

test('booking yang dibatalkan tidak menutup tanggal', () => {
  assert.deepEqual(parseIcs(cal(['DTSTART;VALUE=DATE:20270131', 'STATUS:CANCELLED'])), []);
});

test('halaman HTML, file terpotong, dan tanggal rusak dianggap error, bukan kosong', () => {
  assert.throws(() => parseIcs('<html>Login</html>'));
  assert.throws(() => parseIcs(airbnb.slice(0, -10)));
  assert.throws(() => parseIcs(cal(['DTSTART:besok'])));
});

test('kalender kosong yang sah berarti semua tanggal kosong', () => {
  assert.deepEqual(parseIcs(cal()), []);
});

test('gabungan: tumpang tindih dan bersambung disatukan, yang lewat dibuang', () => {
  const stays = [
    { start: '2027-01-14', end: '2027-01-16' }, { start: '2027-01-12', end: '2027-01-14' },
    { start: '2027-01-12', end: '2027-01-13' }, { start: '2026-12-01', end: '2026-12-05' },
    { start: '2026-12-30', end: '2027-01-02' }, { start: '2028-05-01', end: '2028-05-03' }
  ];
  assert.deepEqual(mergeStays(stays, '2027-01-01', '2028-01-01'), [
    { start: '2027-01-01', end: '2027-01-02' }, { start: '2027-01-12', end: '2027-01-16' }
  ]);
});

// ---- Endpoint ----
const future = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const compact = (iso) => iso.replace(/-/g, '');
const feeds = {};
const database = {}; // Supabase tiruan: alamat -> (req) => [status, isi]
let server;
let base;

test.before(async () => {
  server = http.createServer((req, res) => {
    const db = database[req.url];
    if (db) { const [code, body] = db(req); res.statusCode = code; return res.end(JSON.stringify(body)); }
    const feed = feeds[req.url];
    if (!feed) { res.statusCode = 404; return res.end('not found'); }
    res.end(feed);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

test.beforeEach(() => {
  database['/rest/v1/rpc/booked_dates'] = () => [200, []];
  database['/rest/v1/rpc/is_owner'] = (req) => {
    const token = req.headers.authorization;
    return token === 'Bearer pemilik' ? [200, true] : token === 'Bearer orang-lain' ? [200, false] : [401, { code: 'PGRST301' }];
  };
});

async function call(env, { method = 'GET', to = handler, token } = {}) {
  for (const k of ['ICAL_BOOKING', 'ICAL_AIRBNB']) delete process.env[k];
  Object.assign(process.env, { SUPABASE_URL: base }, env);
  const out = { headers: {}, logs: [] };
  const res = {
    setHeader: (k, v) => { out.headers[k.toLowerCase()] = v; },
    status(c) { out.status = c; return this; },
    json(b) { out.body = b; return this; }
  };
  const { error, warn } = console;
  console.error = console.warn = (...a) => out.logs.push(a.join(' '));
  try { await to({ method, headers: token ? { authorization: `Bearer ${token}` } : {} }, res); } finally { Object.assign(console, { error, warn }); }
  return out;
}

test('endpoint menggabungkan kalender dan catatan pemilik, dan hanya membalas tanggal', async () => {
  const ev = (a, b, extra = []) => cal([`DTSTART;VALUE=DATE:${compact(future(a))}`, `DTEND;VALUE=DATE:${compact(future(b))}`, ...extra]);
  feeds['/b.ics'] = ev(10, 12);
  feeds['/a.ics'] = ev(12, 14, ['DESCRIPTION:Phone Number (Last 4 Digits): 9876']);
  database['/rest/v1/rpc/booked_dates'] = () => [200, [{ check_in: future(30), check_out: future(32) }]];
  const r = await call({ ICAL_BOOKING: base + '/b.ics', ICAL_AIRBNB: base + '/a.ics' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.booked, [{ start: future(10), end: future(14) }, { start: future(30), end: future(32) }]);
  assert.deepEqual(Object.keys(r.body).sort(), ['booked', 'until', 'updatedAt']);
  assert.doesNotMatch(JSON.stringify(r.body), /9876|127\.0\.0\.1/);
  assert.match(r.headers['cache-control'], /s-maxage=900/);
});

test('satu kalender gagal = error tanpa cache, dan link tidak bocor ke log', async () => {
  feeds['/a.ics'] = cal();
  const r = await call({ ICAL_BOOKING: base + '/rahasia-token.ics', ICAL_AIRBNB: base + '/a.ics' });
  assert.equal(r.status, 502);
  assert.equal(r.body.booked, undefined);
  assert.equal(r.headers['cache-control'], 'no-store');
  assert.match(r.logs.join(), /ICAL_BOOKING: HTTP 404/);
  assert.doesNotMatch(r.logs.join() + JSON.stringify(r.body), /rahasia-token/);
});

test('link yang tidak bisa dibuka juga tidak bocor', async () => {
  const r = await call({ ICAL_BOOKING: 'bukan-link-rahasia', ICAL_AIRBNB: base + '/a.ics' });
  assert.equal(r.status, 502);
  assert.doesNotMatch(r.logs.join(), /bukan-link-rahasia/);
});

test('belum diatur = 503, metode lain = 405', async () => {
  assert.equal((await call({ ICAL_AIRBNB: base + '/a.ics' })).status, 503);
  assert.equal((await call({}, { method: 'POST' })).status, 405);
});

test('catatan pemilik tidak terbaca = error, bukan dianggap kosong', async () => {
  feeds['/a.ics'] = feeds['/b.ics'] = cal();
  const env = { ICAL_BOOKING: base + '/b.ics', ICAL_AIRBNB: base + '/a.ics' };
  database['/rest/v1/rpc/booked_dates'] = () => [500, {}];
  assert.equal((await call(env)).status, 502);
  // Database belum disiapkan sama sekali: kalender tetap jalan
  database['/rest/v1/rpc/booked_dates'] = () => [404, { code: 'PGRST202' }];
  assert.equal((await call(env)).status, 200);
});

test('kalender pemilik hanya untuk pemilik yang login', async () => {
  const env = { ICAL_BOOKING: base + '/b.ics', ICAL_AIRBNB: base + '/a.ics' };
  for (const [token, status] of [[undefined, 401], ['basi', 401], ['orang-lain', 403]]) {
    const r = await call(env, { to: ownerHandler, token });
    assert.equal(r.status, status);
    assert.equal(r.body.airbnb, undefined);
  }
});

test('kalender pemilik: satu yang gagal ditandai, yang lain tetap dikirim', async () => {
  feeds['/a.ics'] = airbnb;
  const r = await call({ ICAL_BOOKING: base + '/rahasia-token.ics', ICAL_AIRBNB: base + '/a.ics' }, { to: ownerHandler, token: 'pemilik' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, {
    booking: { ok: false, stays: [] },
    airbnb: { ok: true, stays: parseIcs(airbnb, true) }
  });
  assert.match(r.headers['cache-control'], /no-store/);
  assert.doesNotMatch(r.logs.join(), /rahasia-token/);
});
