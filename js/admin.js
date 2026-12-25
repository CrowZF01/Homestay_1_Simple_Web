/* ==========================================================================
   BUKU TAMU PEMILIK (/admin)
   - Kalender: otomatis dari Booking.com dan Airbnb, hanya untuk dilihat.
   - Keuangan: harga, DP, dan pelunasan per tamu, dicatat pemilik.
   Data disimpan di Supabase; aturan siapa boleh apa ada di supabase/owner.sql.
   ========================================================================== */
'use strict';
{
  const DAY = 86400000;
  const $ = (id) => document.getElementById(id);
  const sheet = $('sheet');

  /* ---- Tanggal: selalu teks YYYY-MM-DD, jadi tidak pernah bergeser karena zona waktu ---- */
  const toTime = (iso) => Date.parse(iso + 'T00:00:00Z');
  const addDays = (iso, n) => new Date(toTime(iso) + n * DAY).toISOString().slice(0, 10);
  const nights = (a, b) => Math.round((toTime(b) - toTime(a)) / DAY);
  const addMonths = (iso, n) => {
    const d = new Date(toTime(iso));
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1)).toISOString().slice(0, 10);
  };
  const format = (options) => {
    const f = new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', ...options });
    return (iso) => f.format(toTime(iso));
  };
  const longDay = format({ weekday: 'long', day: 'numeric', month: 'long' });
  const shortDay = format({ weekday: 'short', day: 'numeric', month: 'short' });
  const monthYear = format({ month: 'long', year: 'numeric' });
  const monthShort = format({ month: 'short' });
  const jakartaToday = () => new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date());

  const rupiah = (n) => 'Rp\u00a0' + Number(n).toLocaleString('id-ID');
  // Semua teks dari database lewat sini sebelum masuk ke halaman
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

  const SITES = { booking: 'Booking.com', airbnb: 'Airbnb' };
  const SOURCES = { booking: 'Booking.com', airbnb: 'Airbnb', offline: 'Offline', agoda: 'Agoda' };

  let today = jakartaToday();
  const state = {
    view: 'calendar',
    calMonth: today.slice(0, 7) + '-01',
    monMonth: today.slice(0, 7) + '-01',
    mode: 'month',      // Keuangan: month | year | todo
    filter: 'all',      // all | due | salah satu SOURCES
    newest: true,       // urutan daftar di Keuangan
    book: [],           // catatan pemilik, satu baris per tamu
    feeds: null         // { booking: { ok, stays }, airbnb: { ok, stays } }; null = belum terbaca
  };

  /* ==== Koneksi ==== */

  // Kunci penyimpanan sendiri: login pemilik tidak ikut terpakai di halaman untuk tamu
  let db = null;
  try {
    db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { storageKey: 'acrolia-pemilik' } });
  } catch (err) {
    console.warn('Supabase tidak bisa dimuat:', err.message);
  }

  /** Hasil Supabase -> data, atau lempar error dengan kalimat yang bisa dibaca pemilik. */
  async function ask(query) {
    const { data, error } = await query;
    if (!error) return data;
    const known = {
      '23P01': 'Sebagian tanggal ini sudah ada di catatan lain. Cek lagi tanggalnya.',
      PGRST205: 'Tabelnya belum dibuat di Supabase. Jalankan supabase/owner.sql dulu.',
      42501: 'Akun ini tidak punya izin mengubah buku tamu.'
    }[error.code];
    if (error.code === 'PGRST301' || error.code === 'PGRST303') showLogin('Waktu masuk sudah habis. Silakan masuk lagi.');
    throw new Error(known || 'Gagal tersambung. Cek internet, lalu coba lagi.');
  }

  async function loadBook() {
    state.book = await ask(db.from('bookings').select('*').order('check_in', { ascending: false }).limit(1000));
    state.book.reverse();
    blockCache = null;
  }

  async function loadFeeds() {
    try {
      const { data } = await db.auth.getSession();
      const res = await fetch('/api/owner-calendar', { headers: { Authorization: `Bearer ${data.session.access_token}` } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.feeds = await res.json();
    } catch (err) {
      console.warn('Kalender Booking.com dan Airbnb tidak terbaca:', err.message);
      state.feeds = { booking: { ok: false, stays: [] }, airbnb: { ok: false, stays: [] } };
    }
    blockCache = null;
  }

  /* ==== Masuk dan keluar ==== */

  function only(id) {
    for (const part of ['boot', 'login', 'app']) $(part).hidden = part !== id;
  }

  function showLogin(message) {
    sheet.close();
    only('login');
    $('loginErr').textContent = message || '';
    $('loginErr').hidden = !message;
  }

  async function open() {
    const owner = await ask(db.rpc('is_owner'));
    if (!owner) {
      await db.auth.signOut({ scope: 'local' });
      return showLogin('Akun ini belum terdaftar sebagai pemilik.');
    }
    await refresh();
    only('app');
  }

  async function refresh() {
    today = jakartaToday();
    await loadBook();
    render();
    loadFeeds().then(render);
  }

  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const button = e.target.querySelector('button');
    button.disabled = true;
    $('loginErr').hidden = true;
    try {
      const { error } = await db.auth.signInWithPassword({ email: $('email').value.trim(), password: $('password').value });
      if (error) {
        throw new Error(error.code === 'invalid_credentials' ? 'Email atau kata sandi salah.'
          : error.status === 429 ? 'Terlalu banyak percobaan. Tunggu beberapa menit, lalu coba lagi.'
            : 'Gagal tersambung. Cek internet, lalu coba lagi.');
      }
      $('password').value = '';
      await open();
    } catch (err) {
      showLogin(err.message);
    }
    button.disabled = false;
  });

  $('logout').addEventListener('click', async () => {
    await db.auth.signOut({ scope: 'local' });
    Object.assign(state, { book: [], feeds: null });
    blockCache = null;
    showLogin();
  });

  /* ==== Kalender ==== */

  const feedAt = (site, day, guestOnly) =>
    state.feeds?.[site].stays.find((s) => s.start <= day && day < s.end && (!guestOnly || s.guest));

  // Dari mana tamunya, kalau belum dicatat pemilik:
  // - "Reserved" di Airbnb: tamu Airbnb.
  // - Diblokir di Airbnb: pemilik sendiri yang menutupnya, jadi dianggap tamu offline.
  // - Hanya ada di Booking.com: tamu Booking.com. Airbnb ikut menutup tanggalnya, tapi tidak
  //   menuliskan tutupan titipan itu di kalendernya, jadi tidak tertukar dengan yang di atas.
  function nightAt(day) {
    const row = state.book.find((b) => b.check_in <= day && day < b.check_out);
    if (row) return { source: row.source, key: 'c' + row.id, row };
    const guest = feedAt('airbnb', day, true);
    if (guest) return { source: 'airbnb', key: 'a' + guest.start, feed: guest };
    const blocked = feedAt('airbnb', day);
    if (blocked) return { source: 'offline', key: 't' + blocked.start, feed: blocked };
    const booking = feedAt('booking', day);
    return booking ? { source: 'booking', key: 'b' + booking.start, feed: booking } : null;
  }

  /** Semua malam terisi, yang berurutan milik satu tamu jadi satu batang. */
  let blockCache = null; // dikosongkan setiap datanya berubah
  function blocks() {
    if (blockCache) return blockCache;
    const list = [];
    const first = state.book[0]?.check_in;
    const to = addDays(today, 760);
    for (let day = first && first < today ? first : addDays(today, -30); day < to; day = addDays(day, 1)) {
      const night = nightAt(day);
      const last = list[list.length - 1];
      if (night && last?.key === night.key && last.end === day) last.end = addDays(day, 1);
      else if (night) list.push({ ...night, start: day, end: addDays(day, 1) });
    }
    blockCache = list;
    return list;
  }

  const HINTS = {
    airbnb: '',
    offline: 'Tanggal ini kamu blokir di Airbnb, jadi dianggap tamu offline.',
    booking: 'Tanggal ini tertutup di Booking.com. Ganti kalau tamunya dari Agoda, atau kamu sendiri yang menutupnya.'
  };
  const blockAt = (day) => blocks().find((b) => b.start <= day && day < b.end);
  const blockName = (b) => b.row?.name || SOURCES[b.source];
  const airbnbGuest = (from, to) => state.feeds?.airbnb.stays.find((s) => s.guest && s.start < to && from < s.end);

  // Tercatat ada tamu, tapi ada malam yang masih bisa dipesan orang lain di kedua situs
  function stillOpen(row) {
    if (!state.feeds || Object.values(state.feeds).some((f) => !f.ok)) return false;
    for (let day = row.check_in < today ? today : row.check_in; day < row.check_out; day = addDays(day, 1)) {
      if (!feedAt('booking', day) && !feedAt('airbnb', day)) return true;
    }
    return false;
  }

  function weekHTML(week) {
    const cells = week.map((day) => {
      if (!day) return '<span></span>';
      const night = nightAt(day);
      const cls = ['day', day < today && 'past', day === today && 'now'].filter(Boolean).join(' ');
      const number = `<b>${Number(day.slice(8))}</b>`;
      return night
        ? `<button type="button" class="${cls}" data-day="${day}" aria-label="${longDay(day)}, terisi, ${esc(blockName(night))}">${number}</button>`
        : `<span class="${cls}">${number}</span>`;
    }).join('');

    const first = week.findIndex(Boolean);
    const last = 6 - [...week].reverse().findIndex(Boolean);
    const start = week[first];
    const end = addDays(week[last], 1);
    const bars = blocks().filter((b) => b.start < end && b.end >= start).map((b) => {
      const begins = b.start >= start;
      const ends = b.end < end;
      const left = begins ? first + nights(start, b.start) + 0.5 : first;
      const right = ends ? first + nights(start, b.end) + 0.5 : last + 1;
      if (right <= left) return '';
      const cls = ['bar', b.source, begins && 'a', ends && 'z', b.end <= today && 'gone'].filter(Boolean).join(' ');
      return `<span class="${cls}" style="left:calc(${(left / 7) * 100}% + ${begins ? 2 : 0}px);width:calc(${((right - left) / 7) * 100}% - ${(begins ? 2 : 0) + (ends ? 2 : 0)}px)">${right - left >= 1 ? esc(blockName(b)) : ''}</span>`;
    }).join('');
    return `<div class="week">${cells}${bars}</div>`;
  }

  function monthHTML(first) {
    const offset = (new Date(toTime(first)).getUTCDay() + 6) % 7; // minggu dimulai hari Senin
    const length = nights(first, addMonths(first, 1));
    let html = `<div class="dow" aria-hidden="true">${['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((d) => `<span>${d}</span>`).join('')}</div>`;
    for (let i = -offset; i < length; i += 7) {
      html += weekHTML(Array.from({ length: 7 }, (_, k) => (i + k >= 0 && i + k < length ? addDays(first, i + k) : null)));
    }
    return html;
  }

  function noticesHTML() {
    if (!state.feeds) return '<p class="notice soft">Mengambil tanggal dari Booking.com dan Airbnb.</p>';
    const out = [];
    const broken = Object.keys(SITES).filter((site) => !state.feeds[site].ok);
    if (broken.length) {
      out.push(`<p class="notice"><b>Kalender ${broken.map((site) => SITES[site]).join(' dan ')} sedang tidak terbaca.</b> Tanggal dari sana tidak terlihat di sini. Cek aplikasinya dulu sebelum menerima tamu.</p>`);
    }
    for (const row of state.book.filter((b) => b.check_out > today)) {
      const dates = `${shortDay(row.check_in)} sampai ${shortDay(row.check_out)}`;
      const guest = airbnbGuest(row.check_in, row.check_out);
      if (guest && (guest.end !== row.check_out || (guest.start !== row.check_in && guest.start > today))) {
        out.push(`<p class="notice"><b>Tanggalnya beda dengan Airbnb.</b> Di catatan ${dates}, di Airbnb ${shortDay(guest.start)} sampai ${shortDay(guest.end)}. Kalau tamunya mengubah tanggal, perbaiki catatannya.</p>`);
      } else if (stillOpen(row)) {
        out.push(`<p class="notice"><b>${dates} masih bisa dipesan orang lain.</b> Sudah ada di catatan, tapi belum tertutup di Booking.com dan Airbnb. Tutup tanggalnya di sana, atau hapus catatannya kalau tamunya batal.</p>`);
      }
    }
    return out.join('');
  }

  function todayHTML() {
    const now = blockAt(today);
    if (now) return `<p>Malam ini terisi</p><p class="big">${esc(blockName(now))}</p><p>Pulang ${longDay(now.end)}.</p>`;
    const unsure = !state.feeds || Object.values(state.feeds).some((f) => !f.ok);
    const next = blocks().find((b) => b.start > today);
    return `<p>Malam ini</p><p class="big">${unsure ? 'Belum diketahui' : 'Rumah kosong'}</p>
      <p>${next ? `Berikutnya: ${esc(blockName(next))}, ${longDay(next.start)}.` : 'Belum ada tamu berikutnya.'}</p>`;
  }

  const firstMonth = () => (state.book[0] && state.book[0].check_in < today ? state.book[0].check_in : today).slice(0, 7) + '-01';

  function renderCalendar() {
    const month = state.calMonth;
    const next = addMonths(month, 1);
    $('notices').innerHTML = noticesHTML();
    $('today').innerHTML = todayHTML();
    $('calName').textContent = monthYear(month);
    $('calPrev').disabled = month <= firstMonth();
    $('calNext').disabled = month >= addMonths(today, 12);
    $('month').innerHTML = monthHTML(month);

    $('calKey').innerHTML = Object.entries(SOURCES)
      .filter(([key]) => key !== 'agoda' || state.book.some((b) => b.source === 'agoda'))
      .map(([key, name]) => `<li class="${key}">${name}</li>`).join('');

    const list = blocks().filter((b) => b.start < next && b.end > month && b.end > today);
    $('listHead').hidden = next <= today;
    $('listHead').textContent = `Tamu di ${monthYear(month)}`;
    $('guests').innerHTML = list.map((b) => `<button type="button" class="row ${b.source}" data-day="${b.start}">
        <span class="date"><b>${Number(b.start.slice(8))}</b><small>${monthShort(b.start)}</small></span>
        <span><strong>${esc(blockName(b))}</strong><span class="sub">${b.row?.name ? SOURCES[b.source] + ', ' : ''}${nights(b.start, b.end)} malam, pulang ${shortDay(b.end)}</span></span>
        <span aria-hidden="true">›</span></button>`).join('') || (next <= today ? '' : '<p class="empty">Belum ada tanggal terisi.</p>');
  }

  function openDay(day) {
    const b = blockAt(day);
    const { row } = b;
    const guest = b.source === 'airbnb' ? airbnbGuest(b.start, b.end) : null;
    openSheet(esc(row?.name) || `Terisi, ${SOURCES[b.source]}`, `
      <dl>${row?.name ? `<div><dt>Dari</dt><dd>${SOURCES[b.source]}</dd></div>` : ''}
      <div><dt>Datang</dt><dd>${longDay(b.start)}</dd></div>
      <div><dt>Pulang</dt><dd>${longDay(b.end)}</dd></div>
      <div><dt>Lama</dt><dd>${nights(b.start, b.end)} malam</dd></div>
      ${guest?.phone ? `<div><dt>Nomor HP</dt><dd>berakhiran ${esc(guest.phone)}</dd></div>` : ''}
      ${row ? `<div><dt>Harga</dt><dd>${row.amount === null ? 'belum diisi' : rupiah(row.amount)}</dd></div>
      <div><dt>Status</dt><dd>${status(row)}</dd></div>` : ''}
      ${row?.note ? `<div><dt>Catatan</dt><dd>${esc(row.note)}</dd></div>` : ''}</dl>
      ${b.feed ? `<p class="hint">Terisi otomatis. ${HINTS[b.source]} Perubahan tanggal dan pembatalan dilakukan di aplikasi ${b.source === 'booking' ? 'Booking.com' : 'Airbnb'}, lalu ikut berubah di sini dalam beberapa jam.</p>` : ''}
      <div class="actions">
        <button type="button" class="btn main" id="edit">${row ? 'Ubah catatan' : 'Catat harganya'}</button>
        ${guest?.link ? `<a class="btn" href="${esc(guest.link)}" target="_blank" rel="noopener noreferrer">Buka reservasi di Airbnb</a>` : ''}
      </div>`);
    $('edit').onclick = () => bookForm(row || toRecord(b));
  }

  /* ==== Keuangan ==== */

  // Seperti catatan pemilik selama ini: satu tamu dihitung di bulan datangnya
  const inMonth = (iso, month) => iso.slice(0, 7) === month.slice(0, 7);
  const sum = (rows) => rows.reduce((total, r) => total + (r.amount || 0), 0);
  const range = (a, b) => `${Number(a.slice(8))}-${Number(b.slice(8))}, ${nights(a, b)} malam`; // cara tulis pemilik: 22-27
  const nightCount = (rows) => rows.reduce((total, r) => total + nights(r.check_in, r.check_out), 0);
  const owed = (r) => (r.paid ? 0 : Math.max(0, (r.amount || 0) - (r.dp || 0)));
  const status = (r) => (r.paid ? 'Lunas' : r.dp ? `DP ${rupiah(r.dp)}, kurang ${rupiah(owed(r))}` : 'Belum lunas');

  // Satu daftar: catatan pemilik, dan tamu dari kalender yang harganya belum dicatat
  const entries = () => [
    ...state.book.map((row) => ({ row, start: row.check_in, end: row.check_out, source: row.source })),
    ...blocks().filter((b) => !b.row)
  ].sort((a, b) => (a.start < b.start ? -1 : 1));
  const toRecord = (b) => ({ check_in: b.start, check_out: b.end, source: b.source, hint: HINTS[b.source] });
  const noPrice = (x) => !x.row || x.row.amount === null;
  const isDue = (x) => noPrice(x) || !x.row.paid;

  function entryHTML(x) {
    const { row } = x;
    const right = noPrice(x) ? 'Isi harga'
      : `${rupiah(row.amount)}<small class="${row.paid ? 'paid' : 'due'}">${row.paid ? 'Lunas' : row.dp ? `Kurang ${rupiah(owed(row))}` : 'Belum lunas'}</small>`;
    return `<button type="button" class="row ${x.source}${noPrice(x) ? ' todo' : ''}" ${row ? `data-row="${row.id}"` : `data-block="${x.start}"`}>
      <span class="date"><b>${Number(x.start.slice(8))}</b><small>${monthShort(x.start)}</small></span>
      <span><strong>${esc(row?.name || SOURCES[x.source])}</strong><span class="sub">${row?.name ? SOURCES[x.source] + ', ' : ''}${range(x.start, x.end)}${state.mode === 'todo' && x.start.slice(0, 4) !== today.slice(0, 4) ? ', ' + x.start.slice(0, 4) : ''}</span></span>
      <span class="end">${right}</span></button>`;
  }

  const splitHTML = (rows) => {
    const total = sum(rows);
    return `<ul class="split">${Object.keys(SOURCES).map((key) => [key, rows.filter((r) => r.source === key)]).filter(([, list]) => list.length)
      .sort((a, b) => sum(b[1]) - sum(a[1]))
      .map(([key, list]) => `<li><p class="line"><span>${SOURCES[key]}, ${nightCount(list)} malam</span><b>${rupiah(sum(list))}</b></p>
        <div class="meter ${key}"><i style="width:${total ? (sum(list) / total) * 100 : 0}%"></i></div></li>`).join('')}</ul>`;
  };

  function renderMoney() {
    const { mode } = state;
    const all = entries();
    const due = all.filter(isDue);
    $('todoCount').textContent = due.length || '';
    document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
    $('moneyCard').hidden = mode === 'todo';
    $('filters').hidden = $('sort').hidden = $('other').hidden = mode !== 'month';
    if (mode === 'month') renderMonth(all);
    else if (mode === 'year') renderYear();
    else renderTodo(due);
  }

  function renderMonth(all) {
    const month = state.monMonth;
    const here = all.filter((x) => inMonth(x.start, month));
    const match = (key) => here.filter((x) => key === 'all' || (key === 'due' ? isDue(x) : x.source === key));
    const shown = match(state.filter);
    const rows = shown.filter((x) => x.row).map((x) => x.row);
    const unpaid = rows.reduce((n, r) => n + owed(r), 0);
    const missing = shown.filter(noPrice).length;
    $('monName').textContent = monthYear(month);
    $('monPrev').disabled = month <= firstMonth();
    $('monNext').disabled = month >= addMonths(today, 24);
    $('total').innerHTML = `<p class="amount">${rupiah(sum(rows))}</p>
      <p class="hint">${shown.length} tamu, ${shown.reduce((n, x) => n + nights(x.start, x.end), 0)} malam${missing ? `, ${missing} belum ada harganya` : ''}</p>
      ${unpaid ? `<p class="unpaid">Belum lunas ${rupiah(unpaid)}</p>` : ''}`;

    // Saringan yang kosong di bulan ini tidak ditampilkan, kecuali sedang dipilih
    const names = { all: 'Semua', due: 'Perlu diurus', ...SOURCES };
    $('filters').innerHTML = Object.entries(names)
      .filter(([key]) => key === 'all' || key === state.filter || match(key).length)
      .map(([key, name]) => `<button type="button" data-filter="${key}" aria-pressed="${key === state.filter}">${name} <small>${match(key).length}</small></button>`).join('');
    $('sort').textContent = state.newest ? 'Terbaru di atas' : 'Terlama di atas';
    $('moneyList').innerHTML = (state.newest ? [...shown].reverse() : shown).map(entryHTML).join('')
      || `<p class="empty">${here.length ? 'Tidak ada yang cocok dengan saringan ini.' : 'Belum ada tamu di bulan ini.'}</p>`;
  }

  function renderYear() {
    const month = state.monMonth;
    const year = month.slice(0, 4);
    const inYear = state.book.filter((r) => r.check_in.slice(0, 4) === year);
    const months = Array.from({ length: 12 }, (_, i) => {
      const first = addMonths(`${year}-01-01`, i);
      const list = inYear.filter((r) => inMonth(r.check_in, first));
      return [first, sum(list), nightCount(list)];
    });
    const most = Math.max(1, ...months.map(([, n]) => n));
    $('monName').textContent = year;
    $('monPrev').disabled = year <= firstMonth().slice(0, 4);
    $('monNext').disabled = year >= addMonths(today, 24).slice(0, 4);
    $('total').innerHTML = `<p class="amount">${rupiah(sum(inYear))}</p>
      <p class="hint">${inYear.length} tamu, ${nightCount(inYear)} malam</p>${inYear.length ? splitHTML(inYear) : ''}`;
    $('moneyList').innerHTML = `<section class="card year"><p class="hint">Ketuk bulan untuk melihat tamunya.</p>
      <div class="months">${months.map(([first, n, count]) => `<button type="button" data-month="${first}"${inMonth(first, today) ? ' aria-current="true"' : ''}>
        <span>${monthShort(first)}</span><span class="meter"><i style="width:${(n / most) * 100}%"></i></span>
        <span class="num zero">${count ? count + ' mlm' : ''}</span><span class="num${n ? '' : ' zero'}">${n ? rupiah(n) : 'belum ada'}</span></button>`).join('')}</div></section>`;
  }

  // Lintas bulan, yang paling dekat tanggalnya di atas
  function renderTodo(due) {
    const price = due.filter(noPrice);
    const pay = due.filter((x) => !noPrice(x));
    const part = (title, hint, list) => (list.length ? `<h2 class="listhead">${title}</h2><p class="hint">${hint}</p>${list.map(entryHTML).join('')}` : '');
    $('moneyList').innerHTML = part('Belum ada harganya', 'Ketuk untuk mengisi harganya.', price)
      + part('Belum lunas', `Total yang belum masuk ${rupiah(pay.reduce((n, x) => n + owed(x.row), 0))}. Kalau sudah dibayar, ketuk lalu centang "Sudah lunas".`, pay)
      || '<p class="empty">Semua tamu sudah ada harganya dan sudah lunas.</p>';
  }

  const dots = (n) => (n === null || n === undefined ? '' : Number(n).toLocaleString('id-ID'));
  const plain = (input) => { const digits = input.value.replace(/\D/g, ''); return digits ? Number(digits) : null; };

  function bookForm(r) {
    let count = nights(r.check_in, r.check_out);
    openSheet(r.id ? 'Ubah catatan' : 'Catat tamu', `
      <form id="form">
        <fieldset><legend>Dari mana</legend><div class="chips">${Object.entries(SOURCES).map(([key, name]) =>
          `<label><input type="radio" name="source" value="${key}"${key === r.source ? ' checked' : ''} /><span>${name}</span></label>`).join('')}</div>${r.hint ? `<p class="hint">${r.hint}</p>` : ''}</fieldset>
        <label for="amount">Harga total</label>
        <div class="money"><span aria-hidden="true">Rp</span><input id="amount" inputmode="numeric" autocomplete="off" maxlength="14" value="${dots(r.amount)}" /></div>
        <label class="check"><input type="checkbox" id="paid"${r.paid ? ' checked' : ''} /><span>Sudah lunas</span></label>
        <div id="dpBox"><label for="dp">DP yang sudah masuk <small>(kalau ada)</small></label>
          <div class="with"><input id="dp" inputmode="numeric" autocomplete="off" maxlength="14" value="${dots(r.dp)}" /><button type="button" class="btn" id="half">50%</button></div></div>
        <label for="in">Datang tanggal</label>
        <input id="in" type="date" value="${r.check_in}" required />
        <p class="label" id="nightsLabel">Berapa malam</p>
        <div class="stepper" role="group" aria-labelledby="nightsLabel">
          <button type="button" id="less" aria-label="Kurangi satu malam">−</button>
          <output id="count"></output>
          <button type="button" id="more" aria-label="Tambah satu malam">+</button>
          <span id="leave" role="status"></span>
        </div>
        <label for="name">Nama tamu <small>(boleh kosong)</small></label>
        <input id="name" maxlength="80" autocomplete="off" value="${esc(r.name)}" />
        <label for="note">Catatan <small>(boleh kosong)</small></label>
        <textarea id="note" maxlength="300">${esc(r.note)}</textarea>
        <p class="hint">Misalnya "extra bed 3" atau "late check-out 450.000".</p>
        <p class="err" id="formErr" role="alert" hidden></p>
        ${r.id ? '<div class="actions"><button type="button" class="btn danger" id="del">Hapus catatan</button></div>' : ''}
        <div class="save"><button class="btn main" type="submit">Simpan</button></div>
      </form>`);

    const update = () => {
      $('count').textContent = `${count} malam`;
      $('less').disabled = count <= 1;
      $('leave').textContent = $('in').value ? `Pulang ${shortDay(addDays($('in').value, count))}` : '';
      $('dpBox').hidden = $('paid').checked && !plain($('dp'));
    };
    for (const id of ['amount', 'dp']) { // 1500000 ditulis 1.500.000 sambil mengetik
      $(id).oninput = () => { $(id).value = dots(($(id).value.replace(/\D/g, '').slice(0, 10)) || null); };
    }
    $('half').onclick = () => { $('dp').value = dots(plain($('amount')) && Math.round(plain($('amount')) / 2)); };
    $('paid').onchange = update;
    $('in').onchange = update;
    $('less').onclick = () => { count--; update(); };
    $('more').onclick = () => { count = Math.min(count + 1, 365); update(); };
    update();

    if (r.id) confirmDelete('Ketuk lagi untuk menghapus', 'Catatan dihapus.', async () => {
      await ask(db.from('bookings').delete().eq('id', r.id));
      await loadBook();
    });
    onSave(async () => {
      const row = {
        check_in: $('in').value,
        check_out: addDays($('in').value, count),
        source: sheet.querySelector('[name=source]:checked')?.value,
        amount: plain($('amount')),
        dp: plain($('dp')),
        paid: $('paid').checked,
        name: $('name').value.trim(),
        note: $('note').value.trim()
      };
      if (!row.source) throw new Error('Pilih dulu tamunya dari mana.');
      if (row.dp && row.dp > (row.amount || 0)) throw new Error('DP lebih besar dari harga total. Cek lagi angkanya.');
      await ask(r.id ? db.from('bookings').update(row).eq('id', r.id) : db.from('bookings').insert(row));
      await loadBook();
      if (state.view === 'money' && state.mode === 'month') state.monMonth = row.check_in.slice(0, 7) + '-01';
      render();
      sheet.close();
      toast('Tersimpan.');
    });
  }

  /* ==== Lembar isian ==== */

  function openSheet(title, body) {
    sheet.innerHTML = `<div class="sheethead"><h2 id="sheetTitle" tabindex="-1">${title}</h2><button type="button" class="link" id="close">Tutup</button></div>${body}`;
    $('close').onclick = () => sheet.close();
    if (!sheet.open) sheet.showModal();
    sheet.scrollTop = 0;
    $('sheetTitle').focus({ preventScroll: true }); // papan ketik HP tidak langsung menutupi layar
  }

  function onSave(save) {
    const form = $('form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const button = form.querySelector('[type=submit]');
      button.disabled = true;
      button.textContent = 'Menyimpan';
      $('formErr').hidden = true;
      try { await save(); } catch (err) {
        if (!form.isConnected) return;
        $('formErr').textContent = err.message;
        $('formErr').hidden = false;
        $('formErr').scrollIntoView({ block: 'center' });
      }
      button.disabled = false;
      button.textContent = 'Simpan';
    });
  }

  /** Tombol hapus: ketukan pertama bertanya, ketukan kedua menghapus. */
  function confirmDelete(question, done, remove) {
    const button = $('del');
    let sure = false;
    button.onclick = async () => {
      if (!sure) { sure = true; button.textContent = question; return; }
      button.disabled = true;
      try {
        await remove();
        render();
        sheet.close();
        toast(done);
      } catch (err) {
        button.disabled = false;
        button.textContent = err.message;
        sure = false;
      }
    };
  }

  let toastTimer;
  function toast(text) {
    $('toast').textContent = text;
    $('toast').classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3500);
  }

  /* ==== Tampilan ==== */

  function render() {
    if (state.view === 'calendar') renderCalendar(); else renderMoney();
  }

  function setView(view) {
    state.view = view;
    $('viewCalendar').hidden = view !== 'calendar';
    $('viewMoney').hidden = view !== 'money';
    $('title').textContent = view === 'calendar' ? 'Kalender' : 'Keuangan';
    document.querySelectorAll('nav [data-view]').forEach((b) => {
      if (b.dataset.view === view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    window.scrollTo(0, 0);
    render();
  }

  document.querySelector('nav').addEventListener('click', (e) => {
    const button = e.target.closest('[data-view]');
    if (button) setView(button.dataset.view);
  });
  $('viewCalendar').addEventListener('click', (e) => {
    const button = e.target.closest('[data-day]');
    if (button) openDay(button.dataset.day);
  });
  $('viewMoney').addEventListener('click', (e) => {
    const row = e.target.closest('[data-row]');
    const block = e.target.closest('[data-block]');
    const month = e.target.closest('[data-month]');
    if (row) bookForm(state.book.find((r) => r.id === Number(row.dataset.row)));
    if (block) bookForm(toRecord(blockAt(block.dataset.block)));
    if (month) { Object.assign(state, { mode: 'month', filter: 'all', monMonth: month.dataset.month }); render(); window.scrollTo(0, 0); }
    const mode = e.target.closest('[data-mode]');
    const filter = e.target.closest('[data-filter]');
    if (mode) { state.mode = mode.dataset.mode; render(); window.scrollTo(0, 0); }
    if (filter) {
      const left = $('filters').scrollLeft;
      state.filter = filter.dataset.filter;
      render();
      $('filters').scrollLeft = left;
      $('filters').querySelector('[aria-pressed=true]').focus({ preventScroll: true });
    }
  });
  const step = (id, key, n) => $(id).addEventListener('click', () => { state[key] = addMonths(state[key], n); render(); });
  step('calPrev', 'calMonth', -1);
  step('calNext', 'calMonth', 1);
  const stepMoney = (n) => { state.monMonth = addMonths(state.monMonth, state.mode === 'year' ? 12 * n : n); render(); };
  $('monPrev').addEventListener('click', () => stepMoney(-1));
  $('monNext').addEventListener('click', () => stepMoney(1));
  $('sort').addEventListener('click', () => { state.newest = !state.newest; render(); });
  $('addMoney').addEventListener('click', () => {
    const start = inMonth(today, state.monMonth) ? today : state.monMonth;
    bookForm({ check_in: start, check_out: addDays(start, 1), source: 'offline' });
  });
  sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });

  // Dibuka lagi setelah lama di latar belakang: ambil data terbaru
  let seen = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { seen = Date.now(); return; }
    if (!$('app').hidden && !sheet.open && Date.now() - seen > 5 * 60000) refresh().catch((err) => toast(err.message));
  });

  setView('calendar');
  (async () => {
    if (!db) {
      $('boot').textContent = 'Halaman ini tidak bisa tersambung ke penyimpanannya. Matikan pemblokir iklan untuk website ini, lalu muat ulang.';
      return;
    }
    const { data } = await db.auth.getSession();
    if (!data.session) return showLogin();
    try { await open(); } catch (err) { $('boot').textContent = err.message; }
  })();
}
