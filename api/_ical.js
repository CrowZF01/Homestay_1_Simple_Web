/* ==========================================================================
   Membaca kalender iCal (.ics) dan mengubahnya jadi daftar malam yang terisi.

   Satu "malam" ditulis sebagai tanggal check-in malam itu: malam 2027-01-12
   artinya tamu tidur dari tanggal 12 ke tanggal 13.
   File berawalan "_" tidak dijadikan endpoint oleh Vercel.
   ========================================================================== */

const DAY = 86400000;
const ZONE = 'Asia/Jakarta';

const jakartaDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit'
});

/** Tanggal di Jogja (YYYY-MM-DD) untuk satu waktu. */
function toJakartaDate(date) {
  return jakartaDate.format(date);
}

function addDays(iso, n) {
  return new Date(Date.parse(iso + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
}

/** "20270112", "20270112T140000", atau "20270112T070000Z" -> { date, allDay } */
function parseDate(value) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, s, utc] = m;
  const date = utc
    ? toJakartaDate(new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +(s || 0))))
    : `${y}-${mo}-${d}`;
  if (Number.isNaN(Date.parse(date + 'T00:00:00Z'))) return null;
  return { date, allDay: h === undefined };
}

/** Isi file .ics -> [{ start, end }], end = tanggal check-out (malamnya kosong).
    withGuest menambahkan keterangan untuk pemilik, lihat guestInfo. */
function parseIcs(text, withGuest = false) {
  if (!/BEGIN:VCALENDAR/i.test(text) || !/END:VCALENDAR/i.test(text)) {
    // Link yang salah atau kedaluwarsa sering membalas halaman HTML. Jangan dianggap "kosong".
    throw new Error('not a complete iCal file');
  }

  // Baris panjang di iCal dilipat: sambungannya diawali spasi atau tab
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const stays = [];
  let event = null;
  let depth = 0; // VALARM dan sejenisnya di dalam VEVENT dilewati

  for (const line of lines) {
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const name = line.slice(0, colon).split(';')[0].toUpperCase();
    const value = line.slice(colon + 1);

    if (name === 'BEGIN') {
      if (value.trim().toUpperCase() === 'VEVENT') { event = {}; depth = 0; }
      else if (event) depth++;
      continue;
    }
    if (name === 'END') {
      if (event && value.trim().toUpperCase() === 'VEVENT') {
        const stay = toStay(event);
        if (stay) stays.push(withGuest ? { ...stay, ...guestInfo(event) } : stay);
        event = null;
      } else if (event) depth--;
      continue;
    }
    if (event && depth === 0) event[name] = value;
  }
  return stays;
}

/** guest: true kalau ada tamu, bukan sekadar ditutup. Hanya Airbnb yang membedakannya ("Reserved")
    dan menyertakan link reservasi; Booking.com menulis "CLOSED" untuk keduanya. */
function guestInfo(event) {
  const info = { guest: /^reserved/i.test((event.SUMMARY || '').trim()) };
  const link = /https:\/\/www\.airbnb\.[a-z.]{2,6}\/hosting\/reservations\/details\/[A-Za-z0-9]+/.exec(event.DESCRIPTION || '');
  const phone = /Last 4 Digits\):\s*(\d{4})(?!\d)/i.exec(event.DESCRIPTION || '');
  if (link) info.link = link[0];
  if (phone) info.phone = phone[1];
  return info;
}

function toStay(event) {
  if ((event.STATUS || '').trim().toUpperCase() === 'CANCELLED') return null;
  // Catatan: TRANSP:TRANSPARENT sengaja diabaikan. Google Calendar menandai semua event
  // seharian sebagai "Free", padahal di sini event itu berarti ada tamu.

  const from = parseDate(event.DTSTART || '');
  if (!from) throw new Error('event without a readable start date');

  let end = null;
  if (event.DTEND) {
    const to = parseDate(event.DTEND);
    if (!to) throw new Error('event with an unreadable end date');
    end = to.date;
  } else {
    const days = /^P(?:(\d+)W)?(?:(\d+)D)?/.exec((event.DURATION || '').trim());
    end = addDays(from.date, days ? (+days[1] || 0) * 7 + (+days[2] || 0) : 0);
  }
  // Event di hari yang sama (atau tanpa akhir) tetap menutup satu malam
  if (end <= from.date) end = addDays(from.date, 1);
  return { start: from.date, end };
}

/** Gabungkan semua kalender: buang yang sudah lewat, satukan yang tumpang tindih atau bersambung. */
function mergeStays(stays, today, until) {
  const list = stays
    .filter((s) => s.end > today && s.start < until)
    .map((s) => ({ start: s.start < today ? today : s.start, end: s.end > until ? until : s.end }))
    .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));

  const merged = [];
  for (const s of list) {
    const last = merged[merged.length - 1];
    if (last && s.start <= last.end) {
      if (s.end > last.end) last.end = s.end;
    } else {
      merged.push({ ...s });
    }
  }
  return merged;
}

module.exports = { parseIcs, mergeStays, toJakartaDate, addDays };
