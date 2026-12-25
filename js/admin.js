/* ==========================================================================
   BUKU TAMU PEMILIK (/admin)
   - Kalender: tanggal dari Booking.com dan Airbnb (terkunci) dan yang dicoret sendiri.
   - Uang masuk: dicatat sendiri oleh pemilik.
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

  const rupiah = (n) => 'Rp ' + Number(n).toLocaleString('id-ID');
  // Semua teks dari database lewat sini sebelum masuk ke halaman
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

  const SITES = { booking: 'Booking.com', airbnb: 'Airbnb' };
  const PAYERS = { whatsapp: 'WhatsApp / langsung', booking: 'Booking.com', airbnb: 'Airbnb', agoda: 'Agoda', lain: 'Lainnya' };

  let today = jakartaToday();
  const state = {
    view: 'calendar',
    calMonth: today.slice(0, 7) + '-01',
    monMonth: today.slice(0, 7) + '-01',
    stays: [],
    feeds: null,        // { booking: { ok, stays }, airbnb: { ok, stays } }; null = belum terbaca
    income: [],         // satu tahun, sesuai incomeYear
    incomeYear: null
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
      '23P01': 'Tanggal ini bertabrakan dengan yang sudah kamu coret. Cek lagi kalendernya.',
      PGRST205: 'Tabelnya belum dibuat di Supabase. Jalankan supabase/owner.sql dulu.',
      42501: 'Akun ini tidak punya izin mengubah buku tamu.'
    }[error.code];
    if (error.code === 'PGRST301' || error.code === 'PGRST303') showLogin('Waktu masuk sudah habis. Silakan masuk lagi.');
    throw new Error(known || 'Gagal tersambung. Cek internet, lalu coba lagi.');
  }

  async function loadStays() {
    state.stays = await ask(db.from('stays').select('*').gte('check_out', addMonths(today, -12)).order('check_in'));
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

  async function loadIncome(year) {
    const rows = await ask(db.from('income').select('*')
      .gte('paid_on', `${year}-01-01`).lte('paid_on', `${year}-12-31`)
      .order('paid_on', { ascending: false }).order('id', { ascending: false }));
    if (year !== state.monMonth.slice(0, 4)) return; // sudah pindah tahun lagi
    state.income = rows;
    state.incomeYear = year;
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
    await loadStays();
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
    Object.assign(state, { stays: [], feeds: null, income: [], incomeYear: null });
    blockCache = null;
    showLogin();
  });

  /* ==== Kalender ==== */

  const label = (s) => s.name || 'Dicoret';
  const manualAt = (day) => state.stays.find((s) => s.check_in <= day && day < s.check_out);
  const feedAt = (site, day, guestOnly) =>
    state.feeds?.[site].stays.find((s) => s.start <= day && day < s.end && (!guestOnly || s.guest));

  // Booking.com dan Airbnb saling menutup tanggal, jadi satu tamu bisa muncul di dua kalender.
  // Yang ditampilkan: coretan sendiri, lalu tamu Airbnb, lalu Booking.com, lalu tanggal yang ditutup di Airbnb.
  function nightAt(day) {
    const own = manualAt(day);
    if (own) return { type: 'own', key: 'own' + own.id, stay: own };
    const guest = feedAt('airbnb', day, true);
    if (guest) return { type: 'airbnb', key: 'a' + guest.start, stay: guest };
    const booking = feedAt('booking', day);
    if (booking) return { type: 'booking', key: 'b' + booking.start, stay: booking };
    const closed = feedAt('airbnb', day);
    return closed ? { type: 'airbnb', key: 'c' + closed.start, stay: closed } : null;
  }

  /** Semua malam terisi, yang berurutan milik satu booking jadi satu batang. */
  let blockCache = null; // dikosongkan setiap datanya berubah
  function blocks() {
    if (blockCache) return blockCache;
    const list = [];
    const to = addDays(today, 760);
    for (let day = addDays(today, -400); day < to; day = addDays(day, 1)) {
      const night = nightAt(day);
      const last = list[list.length - 1];
      if (night && last?.key === night.key && last.end === day) last.end = addDays(day, 1);
      else if (night) list.push({ ...night, start: day, end: addDays(day, 1) });
    }
    blockCache = list;
    return list;
  }

  const blockName = (b) => (b.type === 'own' ? label(b.stay) : SITES[b.type]);

  // Situs yang belum menutup tanggal coretan ini, supaya pemilik tahu masih bisa dipesan di sana
  const openOn = (s) => Object.keys(SITES).filter((site) => {
    if (!state.feeds?.[site].ok) return false;
    for (let day = s.check_in < today ? today : s.check_in; day < s.check_out; day = addDays(day, 1)) {
      if (!feedAt(site, day)) return true;
    }
    return false;
  });
  const siteNames = (list) => list.map((site) => SITES[site]).join(' dan ');

  function airbnbGuestIn(from, to) {
    for (let day = from; day < to; day = addDays(day, 1)) {
      const guest = feedAt('airbnb', day, true);
      if (guest) return guest;
    }
    return null;
  }

  function weekHTML(week) {
    const cells = week.map((day) => {
      if (!day) return '<span></span>';
      const night = nightAt(day);
      const cls = ['day', day < today && 'past', day === today && 'now'].filter(Boolean).join(' ');
      const off = day < today && !night;
      return `<button type="button" class="${cls}" data-day="${day}"${off ? ' disabled' : ''}
        aria-label="${longDay(day)}, ${night ? 'terisi, ' + esc(blockName(night)) : 'kosong'}"><b>${Number(day.slice(8))}</b></button>`;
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
      const cls = ['bar', b.type, begins && 'a', ends && 'z', b.end <= today && 'gone'].filter(Boolean).join(' ');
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
      out.push(`<p class="notice"><b>Kalender ${siteNames(broken)} sedang tidak terbaca.</b> Tanggal dari sana tidak terlihat di sini. Cek aplikasinya dulu sebelum menerima tamu.</p>`);
    }
    for (const s of state.stays.filter((x) => x.check_out > today)) {
      const guest = airbnbGuestIn(s.check_in, s.check_out);
      if (guest) out.push(`<p class="notice"><b>Ada tanggal bentrok.</b> ${esc(label(s))} (${shortDay(s.check_in)} sampai ${shortDay(s.check_out)}) bertabrakan dengan tamu Airbnb (${shortDay(guest.start)} sampai ${shortDay(guest.end)}).</p>`);
    }
    return out.join('');
  }

  function todayHTML() {
    const now = blocks().find((b) => b.start <= today && today < b.end);
    if (now) return `<p>Malam ini terisi</p><p class="big">${esc(blockName(now))}</p><p>Sampai ${longDay(now.end)}.</p>`;
    const unsure = !state.feeds || Object.values(state.feeds).some((f) => !f.ok);
    const next = blocks().find((b) => b.start > today);
    return `<p>Malam ini</p><p class="big">${unsure ? 'Belum ada catatan' : 'Rumah kosong'}</p>
      <p>${next ? `Berikutnya: ${esc(blockName(next))}, ${longDay(next.start)}.` : 'Belum ada tamu berikutnya.'}</p>`;
  }

  function renderCalendar() {
    const month = state.calMonth;
    const next = addMonths(month, 1);
    $('notices').innerHTML = noticesHTML();
    $('today').innerHTML = todayHTML();
    $('calName').textContent = monthYear(month);
    $('calPrev').disabled = month <= addMonths(today, -12);
    $('calNext').disabled = month >= addMonths(today, 12);
    $('month').innerHTML = monthHTML(month);

    const list = blocks().filter((b) => b.start < next && b.end > month && b.end > today);
    $('listHead').textContent = `Terisi di ${monthYear(month)}`;
    $('stays').innerHTML = list.map((b) => {
      const missing = b.type === 'own' ? openOn(b.stay) : [];
      const sub = `${nights(b.start, b.end)} malam, pulang ${shortDay(b.end)}`;
      return `<button type="button" class="row ${b.type}" data-day="${b.start}">
        <span class="date"><b>${Number(b.start.slice(8))}</b><small>${monthShort(b.start)}</small></span>
        <span><strong>${esc(blockName(b))}</strong><span class="sub">${sub}</span>${missing.length ? `<span class="todo">Masih bisa dipesan di ${siteNames(missing)}</span>` : ''}</span>
        <span aria-hidden="true">›</span></button>`;
    }).join('') || '<p class="empty">Belum ada tanggal terisi.</p>';
  }

  function openDay(day) {
    const night = nightAt(day);
    if (!night) return stayForm({ check_in: day, check_out: addDays(day, 1), name: '', note: '' });
    if (night.type === 'own') return stayDetail(night.stay);
    const site = SITES[night.type];
    const block = blocks().find((b) => b.start <= day && day < b.end);
    const closedOnly = night.type === 'airbnb' && !night.stay.guest;
    openSheet(closedOnly ? 'Ditutup di Airbnb' : `Terisi di ${site}`, `
      <dl><div><dt>Datang</dt><dd>${longDay(block.start)}</dd></div>
      <div><dt>Pulang</dt><dd>${longDay(block.end)}</dd></div>
      <div><dt>Lama</dt><dd>${nights(block.start, block.end)} malam</dd></div></dl>
      <p class="hint"><b>Terisi otomatis dan tidak bisa diubah di sini.</b> Kalau ada perubahan atau pembatalan, lakukan di aplikasi ${site}. Kalender ini akan ikut berubah dalam beberapa jam. Nama tamunya juga hanya ada di sana.</p>`);
  }

  function stayDetail(s) {
    const missing = s.check_out > today ? openOn(s) : [];
    const shut = Object.keys(SITES).filter((site) => state.feeds?.[site].ok && !missing.includes(site));
    openSheet(esc(label(s)), `
      <dl><div><dt>Datang</dt><dd>${longDay(s.check_in)}</dd></div>
      <div><dt>Pulang</dt><dd>${longDay(s.check_out)}</dd></div>
      <div><dt>Lama</dt><dd>${nights(s.check_in, s.check_out)} malam</dd></div>
      ${s.note ? `<div><dt>Catatan</dt><dd>${esc(s.note)}</dd></div>` : ''}</dl>
      ${missing.length ? `<p class="notice soft"><b>Tutup juga di ${siteNames(missing)}.</b> Tanggal ini masih terlihat kosong di sana, jadi orang lain masih bisa memesannya. Kalau baru saja ditutup, tunggu beberapa jam.</p>` : ''}
      ${!missing.length && shut.length && s.check_out > today ? `<p class="hint">Sudah tertutup juga di ${siteNames(shut)}.</p>` : ''}
      <div class="actions">
        <button type="button" class="btn" id="edit">Ubah</button>
        <button type="button" class="btn" id="paid">Catat uang masuk dari tamu ini</button>
        <button type="button" class="btn danger" id="del">Hapus coretan</button>
      </div>`);
    $('edit').onclick = () => stayForm(s);
    $('paid').onclick = () => { setView('money'); moneyForm({ note: s.name }); };
    confirmDelete('Ketuk lagi untuk menghapus', 'Coretan dihapus. Tanggalnya kosong lagi.', async () => {
      await ask(db.from('stays').delete().eq('id', s.id));
      await loadStays();
    });
  }

  function stayForm(s) {
    let count = nights(s.check_in, s.check_out);
    openSheet(s.id ? 'Ubah coretan' : 'Coret tanggal', `
      <form id="form">
        <label for="in">Mulai tanggal</label>
        <input id="in" type="date" value="${s.check_in}" required />
        <p class="label" id="nightsLabel">Berapa malam</p>
        <div class="stepper" role="group" aria-labelledby="nightsLabel">
          <button type="button" id="less" aria-label="Kurangi satu malam">−</button>
          <output id="count"></output>
          <button type="button" id="more" aria-label="Tambah satu malam">+</button>
        </div>
        <p class="sum" id="sum" role="status"></p>
        <label for="name">Nama tamu atau alasan <small>(boleh kosong)</small></label>
        <input id="name" maxlength="80" autocomplete="off" value="${esc(s.name)}" />
        <p class="hint">Misalnya "Bu Rina" atau "Perbaikan AC".</p>
        <label for="note">Catatan <small>(boleh kosong)</small></label>
        <textarea id="note" maxlength="500">${esc(s.note)}</textarea>
        <p class="hint">Hanya kamu yang bisa melihat nama dan catatan. Di website, tamu hanya melihat tanggalnya tercoret.</p>
        <p class="err" id="formErr" role="alert" hidden></p>
        <div class="actions"><button class="btn main" type="submit">Simpan</button></div>
      </form>`);

    const read = () => ({ check_in: $('in').value, check_out: $('in').value && addDays($('in').value, count) });
    const update = () => {
      const { check_in, check_out } = read();
      $('count').textContent = `${count} malam`;
      $('less').disabled = count <= 1;
      if (!check_in) { $('sum').textContent = 'Pilih tanggal mulainya dulu.'; return; }
      const shut = Object.keys(SITES).filter((site) => {
        for (let d = check_in; d < check_out; d = addDays(d, 1)) if (feedAt(site, d)) return true;
        return false;
      });
      $('sum').innerHTML = `Pulang <b>${longDay(check_out)}</b>. Malam itu sudah bisa untuk tamu lain.`
        + (shut.length ? `<br>Sebagian tanggal ini sudah tertutup di ${siteNames(shut)}. Simpan hanya kalau memang kamu yang menutupnya.` : '');
    };
    $('in').onchange = update;
    $('less').onclick = () => { count--; update(); };
    $('more').onclick = () => { count = Math.min(count + 1, 365); update(); };
    update();

    onSave(async () => {
      const row = { ...read(), name: $('name').value.trim(), note: $('note').value.trim() };
      const guest = airbnbGuestIn(row.check_in, row.check_out);
      if (guest) throw new Error(`Sudah ada tamu Airbnb dari ${shortDay(guest.start)} sampai ${shortDay(guest.end)}. Pilih tanggal lain.`);
      const saved = await ask(s.id
        ? db.from('stays').update(row).eq('id', s.id).select().single()
        : db.from('stays').insert(row).select().single());
      await loadStays();
      state.calMonth = row.check_in.slice(0, 7) + '-01';
      render();
      toast('Tersimpan. Muncul di website paling lama 20 menit.');
      if (openOn(saved).length) stayDetail(saved); else sheet.close();
    });
  }

  /* ==== Uang masuk ==== */

  const sum = (rows) => rows.reduce((total, r) => total + Number(r.amount), 0);

  async function showMoney() {
    const year = state.monMonth.slice(0, 4);
    if (state.incomeYear !== year) {
      state.income = [];
      state.incomeYear = null;
      renderMoney();
      try { await loadIncome(year); } catch (err) {
        $('total').innerHTML = `<p class="notice">${esc(err.message)}</p>`;
        return;
      }
    }
    renderMoney();
  }

  function renderMoney() {
    const month = state.monMonth;
    const ready = state.incomeYear === month.slice(0, 4);
    const rows = state.income.filter((r) => r.paid_on.slice(0, 7) === month.slice(0, 7));
    const total = sum(rows);
    $('monName').textContent = monthYear(month);
    $('monNext').disabled = month >= addMonths(today, 12);
    $('monPrev').disabled = month <= '2020-01-01';

    const bySource = Object.keys(PAYERS)
      .map((key) => [key, sum(rows.filter((r) => r.source === key))])
      .filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
    $('total').innerHTML = !ready ? '<p class="empty">Mengambil catatan.</p>' : `
      <p class="amount">${rupiah(total)}</p>
      <p class="hint">${rows.length ? `dari ${rows.length} catatan di bulan ini` : 'Belum ada uang masuk yang dicatat di bulan ini.'}</p>
      ${bySource.length ? `<ul class="split">${bySource.map(([key, n]) => `<li><p class="line"><span>${PAYERS[key]}</span><b>${rupiah(n)}</b></p>
        <div class="meter ${key}"><i style="width:${(n / total) * 100}%"></i></div></li>`).join('')}</ul>` : ''}`;

    $('moneyList').innerHTML = rows.map((r) => `<button type="button" class="row ${r.source}" data-money="${r.id}">
      <span class="date"><b>${Number(r.paid_on.slice(8))}</b><small>${monthShort(r.paid_on)}</small></span>
      <span><strong>${esc(r.note || PAYERS[r.source])}</strong>${r.note ? `<span class="sub">${PAYERS[r.source]}</span>` : ''}</span>
      <span class="end">${rupiah(r.amount)}</span></button>`).join('');

    const year = month.slice(0, 4);
    const months = Array.from({ length: 12 }, (_, i) => {
      const first = addMonths(`${year}-01-01`, i);
      return [first, sum(state.income.filter((r) => r.paid_on.slice(0, 7) === first.slice(0, 7)))];
    });
    const most = Math.max(1, ...months.map(([, n]) => n));
    $('year').hidden = !ready;
    $('year').innerHTML = `<h2>Sepanjang ${year}</h2><p class="hint">Total ${rupiah(sum(state.income))}. Ketuk bulan untuk melihat isinya.</p>
      <div class="months">${months.map(([first, n]) => `<button type="button" data-month="${first}"${first === month ? ' aria-current="true"' : ''}>
        <span>${monthShort(first)}</span><span class="meter"><i style="width:${(n / most) * 100}%"></i></span>
        <span class="num${n ? '' : ' zero'}">${n ? rupiah(n) : 'belum ada'}</span></button>`).join('')}</div>`;
  }

  function moneyForm(r = {}) {
    const inMonth = state.monMonth.slice(0, 7) === today.slice(0, 7);
    const source = r.source || 'whatsapp';
    openSheet(r.id ? 'Ubah catatan uang' : 'Catat uang masuk', `
      <form id="form">
        <label for="amount">Jumlah</label>
        <div class="money"><span aria-hidden="true">Rp</span><input id="amount" inputmode="numeric" autocomplete="off" maxlength="14" required value="${r.amount ? Number(r.amount).toLocaleString('id-ID') : ''}" /></div>
        <fieldset><legend>Dari mana</legend><div class="chips">${Object.entries(PAYERS).map(([key, name]) =>
          `<label><input type="radio" name="source" value="${key}"${key === source ? ' checked' : ''} /><span>${name}</span></label>`).join('')}</div></fieldset>
        <label for="paidOn">Tanggal uang masuk</label>
        <input id="paidOn" type="date" required value="${r.paid_on || (inMonth ? today : state.monMonth)}" />
        <label for="moneyNote">Catatan <small>(boleh kosong)</small></label>
        <input id="moneyNote" maxlength="200" autocomplete="off" value="${esc(r.note)}" />
        <p class="hint">Misalnya "Bu Rina, DP" atau "Bu Rina, pelunasan".</p>
        <p class="err" id="formErr" role="alert" hidden></p>
        <div class="actions"><button class="btn main" type="submit">Simpan</button>
        ${r.id ? '<button type="button" class="btn danger" id="del">Hapus catatan</button>' : ''}</div>
      </form>`);
    const amount = $('amount');
    amount.oninput = () => { // 1500000 ditulis 1.500.000 sambil mengetik
      const digits = amount.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 10);
      amount.value = digits ? Number(digits).toLocaleString('id-ID') : '';
    };
    if (r.id) confirmDelete('Ketuk lagi untuk menghapus', 'Catatan dihapus.', async () => {
      await ask(db.from('income').delete().eq('id', r.id));
      await loadIncome(state.monMonth.slice(0, 4));
    });
    onSave(async () => {
      const row = {
        amount: Number(amount.value.replace(/\D/g, '')),
        source: sheet.querySelector('[name=source]:checked').value,
        paid_on: $('paidOn').value,
        note: $('moneyNote').value.trim()
      };
      if (!row.amount) throw new Error('Isi jumlah uangnya dulu.');
      await ask(r.id ? db.from('income').update(row).eq('id', r.id) : db.from('income').insert(row));
      state.monMonth = row.paid_on.slice(0, 7) + '-01';
      await loadIncome(row.paid_on.slice(0, 4));
      render();
      sheet.close();
      toast('Uang masuk tercatat.');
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
    if (state.view === 'calendar') renderCalendar(); else showMoney();
  }

  function setView(view) {
    state.view = view;
    $('viewCalendar').hidden = view !== 'calendar';
    $('viewMoney').hidden = view !== 'money';
    $('title').textContent = view === 'calendar' ? 'Kalender' : 'Uang masuk';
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
    const row = e.target.closest('[data-money]');
    const month = e.target.closest('[data-month]');
    if (row) moneyForm(state.income.find((r) => r.id === Number(row.dataset.money)));
    if (month) { state.monMonth = month.dataset.month; render(); window.scrollTo(0, 0); }
  });
  const step = (id, key, n) => $(id).addEventListener('click', () => { state[key] = addMonths(state[key], n); render(); });
  step('calPrev', 'calMonth', -1);
  step('calNext', 'calMonth', 1);
  step('monPrev', 'monMonth', -1);
  step('monNext', 'monMonth', 1);
  $('addMoney').addEventListener('click', () => moneyForm());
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
