// app-beauty.js - Beauty & Grooming (Gunting Rambut, Salon & Makeup / MUA)
// Sistem Top-Up Saldo Aktivasi (Tanpa Iuran Bulanan) + Potong Otomatis per Order sesuai Tarif Admin Pusat di service_zones.

const BEAUTY_CATEGORIES = [
  { key: 'barber', icon: '💈', title: 'Gunting Rambut', shortDesc: 'Barber ke rumah / pangkas', badgeBg: 'bg-blue-100 text-dopen' },
  { key: 'salon', icon: '💇‍♀️', title: 'Salon', shortDesc: 'Creambath, blow & perawatan', badgeBg: 'bg-pink-100 text-pink-800' },
  { key: 'makeup', icon: '💄', title: 'Makeup / MUA', shortDesc: 'Wisuda, pesta & acara', badgeBg: 'bg-amber-100 text-amber-900' }
];

let beautySelectedCategory = 'all';
let beautySelectedProvider = null;
let beautySelectedServiceIds = [];

function getBeautyZoneConfig(zoneObj) {
  const z = zoneObj || window.DOPEN_STATE?.activeZone || {};
  return {
    minActiveBalance: Math.max(0, Number(z.beauty_min_active_balance ?? 20000)),
    fees: {
      barber: Math.max(0, Number(z.beauty_fee_barber ?? 2000)),
      salon: Math.max(0, Number(z.beauty_fee_salon ?? 3000)),
      makeup: Math.max(0, Number(z.beauty_fee_makeup ?? 10000))
    }
  };
}

function bgEscHtml(val) {
  return String(val ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}

function bgEscJs(val) {
  return String(val ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function bgFmtRp(val) {
  return 'Rp ' + (Number(val) || 0).toLocaleString('id-ID');
}

function bgWaPhone(raw) {
  let c = String(raw || '').replace(/[^\d]/g, '');
  if (!c) return '';
  if (c.startsWith('0')) c = '62' + c.slice(1);
  return c;
}

function bgGetCatMeta(catKey) {
  return BEAUTY_CATEGORIES.find(c => c.key === catKey) || BEAUTY_CATEGORIES[0];
}

function bgGenderLabel(g) {
  if (g === 'wanita') return '👩 Khusus Wanita';
  if (g === 'pria') return '👨 Khusus Pria';
  return '👥 Pria & Wanita';
}

function bgModeLabel(m) {
  if (m === 'home_service') return '🏠 Panggil ke Rumah';
  if (m === 'studio') return '🏪 Datang ke Tempat';
  return '🏠 Rumah / 🏪 Tempat';
}

function isProviderBalanceActive(prov, minBalance) {
  if (!minBalance || minBalance <= 0) return true;
  if (prov?.owner && typeof prov.owner.wallet_balance === 'number') {
    return prov.owner.wallet_balance >= minBalance;
  }
  return true;
}

// =========================================================================
// 1. SEKSI KHUSUS "BEAUTY & GROOMING" DI BERANDA (DI BAWAH IKLAN, TERPISAH)
// =========================================================================
function renderBeautyGroomingHomeSection(zoneObj) {
  const isEnabled = Boolean(zoneObj?.enabled_services?.beauty_grooming);
  if (!isEnabled) return '';

  return `
    <div class="mb-4 rounded-3xl bg-gradient-to-br from-[#062254] via-[#0E4AB0] to-[#1264D8] p-3.5 border-2 border-amber-400 shadow-md text-white animate-dopen-card">
      <div class="flex justify-between items-start gap-2 mb-2.5">
        <div>
          <span class="px-2 py-0.5 rounded-full bg-amber-400 text-slate-900 font-black text-[9px] uppercase tracking-wider">LAYANAN PERAWATAN &amp; PENAMPILAN</span>
          <div class="text-sm font-black mt-1 tracking-tight">Beauty &amp; Grooming</div>
          <div class="text-[10px] text-blue-100 font-semibold">Gunting Rambut • Salon • Makeup (MUA) • ${bgEscHtml(zoneObj?.zone_name || '')}</div>
        </div>
        <button type="button" onclick="openBeautyGroomingCatalog('all')" class="px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-amber-300/70 text-amber-200 font-black text-[10px] shrink-0">
          Lihat Semua →
        </button>
      </div>

      <div class="grid grid-cols-3 gap-2">
        ${BEAUTY_CATEGORIES.map(c => `
          <button type="button" onclick="openBeautyGroomingCatalog('${c.key}')" class="p-2.5 rounded-2xl bg-white/95 hover:bg-white text-slate-800 border-2 border-amber-300/80 flex flex-col items-center text-center shadow transition active:scale-95">
            <span class="text-2xl leading-none">${c.icon}</span>
            <div class="text-[11px] font-black text-dopen mt-1.5 leading-tight">${c.title}</div>
            <div class="text-[9px] text-slate-500 mt-0.5 leading-tight line-clamp-2">${c.shortDesc}</div>
          </button>
        `).join('')}
      </div>

      <div class="mt-2.5 pt-2 border-t border-white/15 flex justify-between items-center gap-2 text-[10px]">
        <span class="text-blue-100">Punya keahlian Barber, Salon, atau MUA?</span>
        <button type="button" onclick="openBeautyPartnerPortal()" class="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-900 font-black shrink-0">
          + Daftar / Panel Mitra
        </button>
      </div>
    </div>
  `;
}

// =========================================================================
// 2. HALAMAN KATALOG, DETAIL PAKET & BOOKING PELANGGAN
// =========================================================================
async function openBeautyGroomingCatalog(catKey = 'all') {
  if (typeof toggleCustomerMapPicker === 'function') toggleCustomerMapPicker(false);
  beautySelectedCategory = catKey || 'all';
  beautySelectedProvider = null;
  beautySelectedServiceIds = [];
  await renderBeautyCatalogView();
}

async function renderBeautyCatalogView() {
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');
  if (!panel || !st?.activeZone) return;

  const cfg = getBeautyZoneConfig(st.activeZone);

  if (typeof setDopenLoading === 'function') setDopenLoading(true);
  try {
    const [{ data: providers }, { data: myBookings }] = await Promise.all([
      window.sb
        .from('beauty_providers')
        .select('*, beauty_services(*), owner:profiles!user_id(wallet_balance)')
        .eq('zone_id', st.activeZone.id)
        .eq('verification_status', 'verified')
        .order('completed_orders_count', { ascending: false }),
      window.sb
        .from('beauty_bookings')
        .select('*, provider:beauty_providers!provider_id(business_name, phone, address)')
        .eq('customer_id', st.user.id)
        .in('status', ['pending', 'accepted'])
        .order('created_at', { ascending: false })
        .limit(5)
    ]);

    const activeProviders = (providers || []).filter(p =>
      p.is_open &&
      isProviderBalanceActive(p, cfg.minActiveBalance) &&
      (beautySelectedCategory === 'all' || p.category === beautySelectedCategory)
    );

    const openBookings = myBookings || [];

    panel.innerHTML = `
      ${typeof renderEmbeddedUserStrip === 'function' ? renderEmbeddedUserStrip() : ''}

      <div class="bg-gradient-to-r from-[#051E4A] to-[#1264D8] text-white rounded-3xl p-4 mb-3 border-2 border-amber-400 shadow-md flex justify-between items-center gap-2 animate-dopen-card">
        <div>
          <div class="text-[10px] font-black uppercase tracking-widest text-amber-300">Beauty &amp; Grooming • ${bgEscHtml(st.activeZone.zone_name)}</div>
          <h3 class="text-base font-black">Gunting Rambut, Salon &amp; Makeup</h3>
        </div>
        <button type="button" onclick="renderCustomerForm()" class="px-3 py-1.5 rounded-xl bg-slate-900/80 text-white border border-white/25 text-xs font-extrabold shrink-0">← Beranda</button>
      </div>

      ${openBookings.length > 0 ? `
        <div class="mb-3 space-y-2 animate-dopen-card">
          <div class="text-xs font-black text-dopen">Booking Aktif Anda (${openBookings.length})</div>
          ${openBookings.map(b => {
            const unlockedWa = b.status === 'accepted' ? bgWaPhone(b.provider?.phone) : '';
            const waMsg = encodeURIComponent(`Halo Kak ${b.provider?.business_name || ''}, saya pelanggan Dopen dengan kode booking ${b.booking_code} (${b.items_summary}).`);
            return `
              <div class="p-3 bg-amber-50/90 border-2 border-amber-400 rounded-2xl text-xs space-y-1.5 shadow-sm">
                <div class="flex justify-between items-center gap-2">
                  <span class="font-black text-dopen">${bgEscHtml(b.booking_code)} • ${bgEscHtml(b.provider?.business_name || 'Mitra')}</span>
                  <span class="px-2 py-0.5 rounded-lg font-black text-[9px] uppercase ${b.status === 'accepted' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-200 text-amber-900'}">${b.status === 'accepted' ? '✓ DITERIMA' : '⏳ MENUNGGU MITRA'}</span>
                </div>
                <div class="text-slate-700 font-semibold">${bgEscHtml(b.items_summary)} • <strong class="text-dopen">${bgFmtRp(b.total_price)}</strong></div>
                <div class="text-[10px] text-slate-600">Jadwal: <strong>${bgEscHtml(b.scheduled_date)} pukul ${bgEscHtml(b.scheduled_time)}</strong> • ${b.visit_mode === 'home_service' ? 'Panggil ke Rumah' : 'Datang ke Tempat'}</div>
                <div class="flex gap-2 pt-1">
                  ${unlockedWa ? `<a href="https://wa.me/${unlockedWa}?text=${waMsg}" target="_blank" class="flex-1 text-center py-2 rounded-xl bg-emerald-600 text-white font-extrabold text-[11px]">💬 Chat WA Mitra</a>` : `<div class="flex-1 text-center py-1.5 rounded-xl bg-white border border-amber-300 text-[10px] text-amber-900 font-bold">Kontak WA terbuka setelah mitra menerima pesanan</div>`}
                  ${b.status === 'pending' ? `<button type="button" onclick="cancelCustomerBeautyBooking('${b.id}')" class="px-3 py-1.5 rounded-xl bg-slate-200 text-slate-700 font-bold text-[10px]">Batal</button>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : ''}

      <div class="flex gap-1.5 overflow-x-auto pb-2 mb-3">
        <button type="button" onclick="beautySelectedCategory='all'; renderBeautyCatalogView();" class="px-3 py-1.5 rounded-xl text-xs font-black border shrink-0 transition ${beautySelectedCategory === 'all' ? 'bg-dopen text-white border-amber-400 shadow' : 'bg-white text-slate-700 border-slate-200'}">Semua</button>
        ${BEAUTY_CATEGORIES.map(c => `
          <button type="button" onclick="beautySelectedCategory='${c.key}'; renderBeautyCatalogView();" class="px-3 py-1.5 rounded-xl text-xs font-black border shrink-0 transition ${beautySelectedCategory === c.key ? 'bg-dopen text-white border-amber-400 shadow' : 'bg-white text-slate-700 border-slate-200'}">${c.icon} ${c.title}</button>
        `).join('')}
      </div>

      <div class="space-y-2.5 mb-4">
        ${activeProviders.map(p => {
          const cat = bgGetCatMeta(p.category);
          const svcs = (p.beauty_services || []).filter(s => s.is_available);
          const minPrice = svcs.length > 0 ? Math.min(...svcs.map(s => Number(s.price) || 0)) : 0;
          return `
            <div onclick="openBeautyProviderDetail('${p.id}')" class="p-3.5 bg-white border-2 border-slate-200 hover:border-amber-400 rounded-2xl flex gap-3 items-center cursor-pointer shadow-sm transition animate-dopen-card">
              ${p.portfolio_url
                ? `<img src="${p.portfolio_url}" class="w-16 h-16 rounded-2xl object-cover border-2 border-amber-300 shrink-0" alt="Portofolio" />`
                : `<div class="w-16 h-16 rounded-2xl bg-blue-50 border-2 border-blue-200 flex items-center justify-center text-2xl shrink-0">${cat.icon}</div>`}
              <div class="flex-1 min-w-0 text-xs">
                <div class="flex flex-wrap items-center gap-1">
                  <span class="px-2 py-0.5 rounded-md font-black text-[9px] ${cat.badgeBg}">${cat.title}</span>
                  <span class="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold text-[9px]">${bgGenderLabel(p.target_gender)}</span>
                </div>
                <div class="font-black text-sm text-slate-900 truncate mt-1">${bgEscHtml(p.business_name)}</div>
                <div class="text-[10px] text-slate-500 truncate">${bgModeLabel(p.service_mode)} • ${bgEscHtml(p.address || st.activeZone.zone_name)}</div>
                <div class="flex justify-between items-center mt-1.5">
                  <span class="font-black text-dopen text-xs">${minPrice > 0 ? `Mulai ${bgFmtRp(minPrice)}` : 'Lihat Paket'}</span>
                  <span class="text-[10px] font-extrabold text-emerald-700">✓ ${p.completed_orders_count || 0} order selesai</span>
                </div>
              </div>
            </div>
          `;
        }).join('') || `
          <div class="bg-blue-50/70 border-2 border-dashed border-amber-400 rounded-3xl p-6 text-center space-y-2 text-xs">
            <div class="text-2xl">💈💇‍♀️💄</div>
            <div class="font-black text-dopen text-sm">Belum Ada Mitra Aktif di Kategori Ini</div>
            <p class="text-slate-600">Anda atau kenalan Anda punya keahlian Gunting Rambut, Salon, atau Makeup di <strong>${bgEscHtml(st.activeZone.zone_name)}</strong>? Daftar sekarang, tanpa iuran bulanan!</p>
            <button type="button" onclick="openBeautyPartnerPortal()" class="px-4 py-2.5 rounded-xl bg-dopen text-white font-black border border-amber-400 shadow">+ Daftar Jadi Mitra Sekarang</button>
          </div>
        `}
      </div>

      <button type="button" onclick="openBeautyPartnerPortal()" class="w-full py-3 rounded-2xl bg-amber-50 hover:bg-amber-100 text-amber-900 border-2 border-amber-400 font-black text-xs">
        💼 Punya Keahlian Barber / Salon / MUA? Kelola atau Daftar Mitra di Sini
      </button>
    `;
  } finally {
    if (typeof setDopenLoading === 'function') setDopenLoading(false);
  }
}

async function openBeautyProviderDetail(providerId) {
  const panel = document.getElementById('rolePanel');
  if (!panel) return;
  if (typeof setDopenLoading === 'function') setDopenLoading(true);
  try {
    const { data: prov } = await window.sb
      .from('beauty_providers')
      .select('*, beauty_services(*)')
      .eq('id', providerId)
      .single();
    if (!prov) return showDopenToast('Data mitra tidak ditemukan.', 'error');

    beautySelectedProvider = prov;
    beautySelectedServiceIds = [];
    renderBeautyProviderDetailBox();
  } finally {
    if (typeof setDopenLoading === 'function') setDopenLoading(false);
  }
}

function toggleBeautyServicePick(svcId) {
  if (beautySelectedServiceIds.includes(svcId)) {
    beautySelectedServiceIds = beautySelectedServiceIds.filter(id => id !== svcId);
  } else {
    beautySelectedServiceIds.push(svcId);
  }
  renderBeautyProviderDetailBox();
}

function renderBeautyProviderDetailBox() {
  const panel = document.getElementById('rolePanel');
  const p = beautySelectedProvider;
  if (!panel || !p) return;

  const cat = bgGetCatMeta(p.category);
  const svcs = (p.beauty_services || []).filter(s => s.is_available);
  const picked = svcs.filter(s => beautySelectedServiceIds.includes(s.id));
  const totalPrice = picked.reduce((sum, s) => sum + (Number(s.price) || 0), 0);
  const todayStr = new Date().toISOString().slice(0, 10);

  panel.innerHTML = `
    ${typeof renderEmbeddedUserStrip === 'function' ? renderEmbeddedUserStrip() : ''}

    <div class="bg-white border-2 border-amber-400 rounded-3xl p-4 space-y-3 text-xs shadow-md animate-dopen-card">
      <div class="flex justify-between items-start gap-2 pb-2.5 border-b border-slate-200">
        <div class="flex gap-3 items-center min-w-0">
          ${p.portfolio_url ? `<img src="${p.portfolio_url}" class="w-16 h-16 rounded-2xl object-cover border-2 border-amber-400 shrink-0" />` : `<div class="w-16 h-16 rounded-2xl bg-blue-50 flex items-center justify-center text-2xl shrink-0">${cat.icon}</div>`}
          <div class="min-w-0">
            <span class="px-2 py-0.5 rounded-md font-black text-[9px] ${cat.badgeBg}">${cat.title} • ${bgGenderLabel(p.target_gender)}</span>
            <h3 class="font-black text-base text-slate-900 truncate mt-0.5">${bgEscHtml(p.business_name)}</h3>
            <div class="text-[10px] text-slate-500">${bgModeLabel(p.service_mode)} • ${bgEscHtml(p.address || '-')}</div>
          </div>
        </div>
        <button type="button" onclick="renderBeautyCatalogView()" class="px-2.5 py-1.5 rounded-xl bg-slate-100 text-slate-700 font-bold shrink-0">← Kembali</button>
      </div>

      ${p.bio ? `<p class="text-[11px] text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-200">${bgEscHtml(p.bio)}</p>` : ''}

      <div class="space-y-1.5">
        <div class="font-black text-dopen">Pilih Paket Layanan (Harga Ditentukan Mitra):</div>
        ${svcs.map(s => {
          const isOn = beautySelectedServiceIds.includes(s.id);
          return `
            <button type="button" onclick="toggleBeautyServicePick('${s.id}')" class="w-full p-3 rounded-2xl border-2 text-left flex justify-between items-center gap-2 transition ${isOn ? 'bg-blue-50 border-amber-400 shadow-sm' : 'bg-white border-slate-200 hover:border-blue-300'}">
              <div>
                <div class="font-extrabold text-slate-900">${isOn ? '✓ ' : ''}${bgEscHtml(s.service_name)}</div>
                <div class="text-[10px] text-slate-500">Est. ${s.duration_minutes || 30} menit</div>
              </div>
              <div class="font-black text-dopen text-sm shrink-0">${bgFmtRp(s.price)}</div>
            </button>
          `;
        }).join('') || '<p class="text-center text-slate-400 py-4">Mitra belum menambahkan daftar harga paket.</p>'}
      </div>

      ${picked.length > 0 ? `
        <div class="p-3 bg-blue-50/70 border-2 border-amber-400 rounded-2xl space-y-2.5">
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="text-[10px] font-bold text-slate-600">Tanggal</label>
              <input id="bgBookDate" type="date" value="${todayStr}" class="dopen-input mt-0.5 bg-white" />
            </div>
            <div>
              <label class="text-[10px] font-bold text-slate-600">Jam Layanan</label>
              <input id="bgBookTime" type="time" value="10:00" class="dopen-input mt-0.5 bg-white" />
            </div>
          </div>

          <div>
            <label class="text-[10px] font-bold text-slate-600">Lokasi Layanan</label>
            <select id="bgBookMode" class="dopen-input mt-0.5 bg-white">
              ${p.service_mode !== 'studio' ? `<option value="home_service">🏠 Panggil Mitra ke Rumah Saya</option>` : ''}
              ${p.service_mode !== 'home_service' ? `<option value="studio">🏪 Saya Datang ke Tempat Mitra</option>` : ''}
            </select>
          </div>

          <input id="bgBookAddress" type="text" placeholder="Alamat lengkap & patokan rumah (untuk panggilan ke rumah)..." class="dopen-input bg-white" />
          <input id="bgBookNotes" type="text" placeholder="Catatan tambahan (opsional, cth: model potongan / tema makeup)..." class="dopen-input bg-white" />

          <div class="flex justify-between items-center pt-1.5 border-t border-blue-200">
            <span class="font-bold text-slate-700">Total Bayar ke Mitra (${picked.length} paket)</span>
            <span class="text-base font-black text-dopen">${bgFmtRp(totalPrice)}</span>
          </div>
          <div class="text-[10px] text-slate-600 leading-snug">
            <strong>Peran Dopen (Perantara):</strong> Pembayaran jasa dibayarkan langsung ke mitra sesuai harga tertera. Nomor WA mitra otomatis terbuka setelah pesanan disetujui.
          </div>

          <button id="btnSubmitBgBooking" type="button" onclick="submitBeautyBooking()" class="w-full bg-dopen hover:bg-blue-700 text-white font-black py-3 rounded-2xl border-2 border-amber-400 shadow">
            Kirim Pesanan Booking
          </button>
        </div>
      ` : `<div class="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-center text-[11px] font-bold text-slate-500">Pilih minimal 1 paket di atas untuk melanjutkan booking</div>`}
    </div>
  `;
}

async function submitBeautyBooking() {
  const st = window.DOPEN_STATE;
  const p = beautySelectedProvider;
  if (!p) return;

  const svcs = (p.beauty_services || []).filter(s => beautySelectedServiceIds.includes(s.id));
  if (svcs.length === 0) return showDopenToast('Pilih minimal 1 paket layanan!', 'error');

  const dateVal = document.getElementById('bgBookDate')?.value;
  const timeVal = document.getElementById('bgBookTime')?.value;
  const visitMode = document.getElementById('bgBookMode')?.value || 'home_service';
  const addrVal = (document.getElementById('bgBookAddress')?.value || '').trim();
  const notesVal = (document.getElementById('bgBookNotes')?.value || '').trim();
  if (!dateVal || !timeVal) return showDopenToast('Pilih tanggal dan jam terlebih dahulu!', 'error');
  if (visitMode === 'home_service' && !addrVal) return showDopenToast('Isi alamat / patokan rumah Anda!', 'error');

  const cfg = getBeautyZoneConfig(st.activeZone);
  const totalPrice = svcs.reduce((sum, s) => sum + (Number(s.price) || 0), 0);
  const summary = svcs.map(s => s.service_name).join(', ');
  const fee = Number(cfg.fees[p.category] ?? cfg.fees.barber);

  const btn = document.getElementById('btnSubmitBgBooking');
  if (btn) { btn.disabled = true; btn.innerText = 'Mengirim pesanan...'; }
  try {
    const { error } = await window.sb.from('beauty_bookings').insert([{
      booking_code: 'DPN-BG' + Date.now().toString().slice(-5),
      zone_id: st.activeZone.id,
      provider_id: p.id,
      customer_id: st.user.id,
      customer_name: st.profile?.full_name || 'Pelanggan Dopen',
      customer_phone: st.profile?.phone || '',
      category: p.category,
      items_summary: summary,
      total_price: totalPrice,
      platform_order_fee: fee,
      visit_mode: visitMode,
      scheduled_date: dateVal,
      scheduled_time: timeVal,
      customer_address: addrVal,
      notes: notesVal,
      status: 'pending'
    }]);

    if (error) return showDopenAlert('Gagal Booking', error.message);
    showDopenToast('Pesanan dikirim! Menunggu konfirmasi dari mitra.');
    await renderBeautyCatalogView();
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = 'Kirim Pesanan Booking'; }
  }
}

async function cancelCustomerBeautyBooking(bookingId) {
  const ok = await showDopenConfirm('Batalkan Booking?', 'Pesanan ini akan dibatalkan sebelum diproses mitra.', 'Ya, Batalkan', 'Tutup');
  if (!ok) return;
  await window.sb.from('beauty_bookings').update({ status: 'cancelled' }).eq('id', bookingId);
  showDopenToast('Booking dibatalkan.');
  renderBeautyCatalogView();
}

// =========================================================================
// 3. PORTAL PENDAFTARAN & PANEL KELOLA MITRA (TOP-UP SALDO AKTIVASI)
// =========================================================================
async function openBeautyPartnerPortal() {
  if (typeof toggleCustomerMapPicker === 'function') toggleCustomerMapPicker(false);
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');
  if (!panel || !st?.user || !st?.activeZone) return;

  const cfg = getBeautyZoneConfig(st.activeZone);

  if (typeof setDopenLoading === 'function') setDopenLoading(true);
  try {
    if (typeof refreshProfile === 'function') await refreshProfile();
    const { data: myProv } = await window.sb
      .from('beauty_providers')
      .select('*, beauty_services(*)')
      .eq('user_id', st.user.id)
      .maybeSingle();

    if (!myProv) {
      panel.innerHTML = `
        ${typeof renderEmbeddedUserStrip === 'function' ? renderEmbeddedUserStrip() : ''}
        <div class="bg-white border-2 border-amber-400 rounded-3xl p-4 space-y-3 text-xs shadow-md animate-dopen-card">
          <div class="flex justify-between items-center pb-2 border-b border-slate-200">
            <div>
              <span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-black text-[9px] uppercase">TANPA IURAN BULANAN • SALDO TIDAK HANGUS</span>
              <h3 class="font-black text-base text-dopen mt-0.5">Daftar Mitra Beauty &amp; Grooming</h3>
            </div>
            <button type="button" onclick="renderCustomerForm()" class="px-2.5 py-1.5 rounded-xl bg-slate-100 font-bold">✕</button>
          </div>

          <div class="p-2.5 bg-blue-50 border border-blue-200 rounded-xl text-[11px] text-slate-700 leading-relaxed">
            <strong>Sistem Saldo Aktivasi:</strong> Tidak ada biaya bulanan! Cukup jaga saldo dompet minimal <strong>${bgFmtRp(cfg.minActiveBalance)}</strong> agar etalase Anda aktif tampil. Saldo hanya terpotong otomatis saat Anda menerima pesanan (Barber ${bgFmtRp(cfg.fees.barber)} • Salon ${bgFmtRp(cfg.fees.salon)} • MUA ${bgFmtRp(cfg.fees.makeup)}).
          </div>

          <input id="bpRegName" type="text" placeholder="Nama Usaha / Nama Pribadi (cth: Barber Mas Bro / Rias Mama Ana)" class="dopen-input" />
          <div class="grid grid-cols-2 gap-2">
            <select id="bpRegCat" class="dopen-input">
              <option value="barber">💈 Gunting Rambut (Barber)</option>
              <option value="salon">💇‍♀️ Salon Perawatan</option>
              <option value="makeup">💄 Makeup / MUA</option>
            </select>
            <select id="bpRegGender" class="dopen-input">
              <option value="umum">👥 Pria &amp; Wanita</option>
              <option value="pria">👨 Khusus Pria</option>
              <option value="wanita">👩 Khusus Wanita</option>
            </select>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <select id="bpRegMode" class="dopen-input">
              <option value="both">🏠 Ke Rumah &amp; 🏪 Di Tempat</option>
              <option value="home_service">🏠 Panggil ke Rumah Saja</option>
              <option value="studio">🏪 Datang ke Tempat Saja</option>
            </select>
            <input id="bpRegPhone" type="tel" value="${bgEscHtml(st.profile?.phone || '')}" placeholder="No. WhatsApp Aktif *" class="dopen-input" />
          </div>
          <input id="bpRegAddress" type="text" placeholder="Alamat / Desa / Kelurahan di ${bgEscHtml(st.activeZone.zone_name)}..." class="dopen-input" />
          <textarea id="bpRegBio" rows="2" placeholder="Ceritakan singkat keahlian atau pengalaman Anda..." class="dopen-input"></textarea>

          <div class="grid grid-cols-2 gap-2">
            <label class="block border-2 border-dashed border-amber-400 bg-blue-50/40 rounded-xl p-2.5 text-center cursor-pointer font-bold text-dopen">
              <span id="bpKtpLbl">📷 Foto KTP *</span>
              <input id="bpKtpFile" type="file" accept="image/*" onchange="document.getElementById('bpKtpLbl').innerText = this.files[0]?.name || 'KTP dipilih'" class="hidden" />
            </label>
            <label class="block border-2 border-dashed border-amber-400 bg-blue-50/40 rounded-xl p-2.5 text-center cursor-pointer font-bold text-dopen">
              <span id="bpPortLbl">📷 Foto Hasil Kerja</span>
              <input id="bpPortFile" type="file" accept="image/*" onchange="document.getElementById('bpPortLbl').innerText = this.files[0]?.name || 'Foto dipilih'" class="hidden" />
            </label>
          </div>

          <button id="btnRegBeauty" type="button" onclick="registerBeautyProvider()" class="w-full bg-dopen hover:bg-blue-700 text-white font-black py-3 rounded-2xl border-2 border-amber-400 shadow">
            Kirim Pendaftaran Mitra
          </button>
        </div>
      `;
      return;
    }

    if (myProv.verification_status !== 'verified') {
      panel.innerHTML = `
        ${typeof renderEmbeddedUserStrip === 'function' ? renderEmbeddedUserStrip() : ''}
        <div class="bg-amber-50 border-2 border-amber-400 rounded-3xl p-5 text-center space-y-2.5 text-xs animate-dopen-card">
          <div class="text-3xl">${myProv.verification_status === 'rejected' ? '⚠️' : '⏳'}</div>
          <div class="font-black text-base text-slate-900">${myProv.verification_status === 'rejected' ? 'Pendaftaran Belum Disetujui' : 'Menunggu Verifikasi Admin'}</div>
          <p class="text-slate-600">Usaha <strong>${bgEscHtml(myProv.business_name)}</strong> sedang diperiksa Admin. Begitu disetujui, cukup Top-Up saldo aktivasi min. <strong>${bgFmtRp(cfg.minActiveBalance)}</strong> lalu isi daftar paket harga Anda!</p>
          <button type="button" onclick="renderCustomerForm()" class="px-4 py-2 rounded-xl bg-dopen text-white font-extrabold">Kembali ke Beranda</button>
        </div>
      `;
      return;
    }

    const { data: incoming } = await window.sb
      .from('beauty_bookings')
      .select('*')
      .eq('provider_id', myProv.id)
      .in('status', ['pending', 'accepted'])
      .order('created_at', { ascending: false });

    const orders = incoming || [];
    const svcs = myProv.beauty_services || [];
    const curBal = Number(st.profile?.wallet_balance || 0);
    const isBalEnough = curBal >= cfg.minActiveBalance;
    const feePerOrder = Number(cfg.fees[myProv.category] ?? cfg.fees.barber);

    panel.innerHTML = `
      ${typeof renderEmbeddedUserStrip === 'function' ? renderEmbeddedUserStrip() : ''}

      <div class="bg-gradient-to-r from-[#051E4A] to-[#1264D8] text-white rounded-3xl p-4 mb-3 border-2 border-amber-400 flex justify-between items-center gap-2 animate-dopen-card">
        <div>
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="px-2 py-0.5 rounded bg-emerald-400 text-slate-900 font-black text-[9px] uppercase">MITRA BEAUTY &amp; GROOMING</span>
            <span class="px-2 py-0.5 rounded font-black text-[9px] uppercase ${isBalEnough ? 'bg-white/20 text-emerald-200' : 'bg-red-500 text-white'}">${isBalEnough ? '✓ SALDO AKTIF' : '⚠ PERLU TOP-UP'}</span>
          </div>
          <h3 class="text-base font-black mt-0.5">${bgEscHtml(myProv.business_name)}</h3>
          <div class="text-[10px] text-blue-100">Saldo Aktivasi: <strong>${bgFmtRp(curBal)}</strong> (Min. ${bgFmtRp(cfg.minActiveBalance)}) • Potong/order: <strong>${bgFmtRp(feePerOrder)}</strong></div>
        </div>
        <div class="flex flex-col gap-1 shrink-0">
          <button type="button" onclick="toggleBeautyProviderOpen('${myProv.id}', ${Boolean(myProv.is_open)})" class="px-3 py-1.5 rounded-xl font-black text-[10px] ${myProv.is_open ? 'bg-emerald-400 text-slate-900' : 'bg-slate-800 text-amber-300 border border-amber-400'}">${myProv.is_open ? '● BUKA' : '○ TUTUP'}</button>
          <button type="button" onclick="renderCustomerForm()" class="px-3 py-1 rounded-xl bg-white/15 text-white text-[10px] font-bold">Beranda</button>
        </div>
      </div>

      ${!isBalEnough ? `
        <div class="bg-red-50 border-2 border-red-400 rounded-2xl p-3 mb-3 flex justify-between items-center gap-2 text-xs animate-dopen-card">
          <div>
            <div class="font-black text-red-800">Etalase Sementara Disembunyikan</div>
            <div class="text-[10px] text-red-700">Saldo Anda (${bgFmtRp(curBal)}) di bawah batas aktivasi <strong>${bgFmtRp(cfg.minActiveBalance)}</strong>. Top-Up saldo agar etalase langsung muncul kembali di HP pelanggan!</div>
          </div>
          <button type="button" onclick="switchTab('wallet')" class="px-3 py-2 rounded-xl bg-red-600 text-white font-black text-[10px] shrink-0">Top-Up</button>
        </div>
      ` : ''}

      <!-- PESANAN MASUK -->
      <div class="bg-white border-2 border-amber-400 rounded-3xl p-4 mb-3 text-xs space-y-2.5 shadow-sm">
        <div class="font-black text-sm text-dopen">Booking Masuk &amp; Sedang Berjalan (${orders.length})</div>
        ${orders.map(o => {
          const cWa = bgWaPhone(o.customer_phone);
          return `
            <div class="p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-1.5">
              <div class="flex justify-between items-center">
                <strong class="text-dopen">${bgEscHtml(o.booking_code)} • ${bgEscHtml(o.customer_name)}</strong>
                <span class="font-black text-emerald-700">${bgFmtRp(o.total_price)}</span>
              </div>
              <div class="font-bold text-slate-800">${bgEscHtml(o.items_summary)}</div>
              <div class="text-[10px] text-slate-600">Jadwal: <strong>${bgEscHtml(o.scheduled_date)} • ${bgEscHtml(o.scheduled_time)}</strong> (${o.visit_mode === 'home_service' ? 'Ke Rumah' : 'Ke Tempat'})</div>
              ${o.customer_address ? `<div class="text-[10px] text-slate-600">Alamat: ${bgEscHtml(o.customer_address)}</div>` : ''}
              ${o.notes ? `<div class="text-[10px] text-amber-800 font-semibold">Catatan: ${bgEscHtml(o.notes)}</div>` : ''}
              <div class="flex gap-2 pt-1">
                ${o.status === 'pending' ? `
                  <button type="button" onclick="acceptBeautyBooking('${o.id}', ${Number(o.platform_order_fee || 0)})" class="flex-1 bg-dopen text-white font-black py-2 rounded-xl border border-amber-400">✓ Terima (Potong ${bgFmtRp(o.platform_order_fee)})</button>
                  <button type="button" onclick="cancelCustomerBeautyBooking('${o.id}')" class="px-3 bg-slate-200 text-slate-700 font-bold py-2 rounded-xl">Tolak</button>
                ` : `
                  ${cWa ? `<a href="https://wa.me/${cWa}" target="_blank" class="flex-1 text-center bg-emerald-600 text-white font-black py-2 rounded-xl">💬 WA Pelanggan</a>` : ''}
                  <button type="button" onclick="completeBeautyBooking('${o.id}', '${myProv.id}')" class="flex-1 bg-dopen text-white font-black py-2 rounded-xl border border-amber-400">✓ Selesai</button>
                `}
              </div>
            </div>
          `;
        }).join('') || '<p class="text-slate-400 text-center py-4">Belum ada booking masuk saat ini.</p>'}
      </div>

      <!-- KELOLA PAKET & HARGA SENDIRI -->
      <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 text-xs space-y-2.5 shadow-sm">
        <div class="font-black text-sm text-dopen">Daftar Paket &amp; Harga Anda (${svcs.length})</div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input id="bsNewName" type="text" placeholder="Nama Paket (cth: Potong + Cuci)" class="dopen-input sm:col-span-1" />
          <input id="bsNewPrice" type="number" placeholder="Harga (Rp)" class="dopen-input" />
          <input id="bsNewDur" type="number" value="30" placeholder="Durasi (menit)" class="dopen-input" />
        </div>
        <button type="button" onclick="addBeautyServiceItem('${myProv.id}')" class="w-full bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400">+ Tambah Paket Layanan</button>

        <div class="space-y-1.5 pt-1">
          ${svcs.map(s => `
            <div class="p-2.5 bg-slate-50 border border-slate-200 rounded-xl flex justify-between items-center gap-2">
              <div>
                <div class="font-extrabold text-slate-800">${bgEscHtml(s.service_name)}</div>
                <div class="text-[10px] text-dopen font-black">${bgFmtRp(s.price)} • ${s.duration_minutes || 30} mnt</div>
              </div>
              <button type="button" onclick="deleteBeautyServiceItem('${s.id}')" class="px-2.5 py-1 rounded-lg bg-slate-200 hover:bg-red-100 hover:text-red-700 font-bold text-[10px]">Hapus</button>
            </div>
          `).join('') || '<p class="text-slate-400 text-center py-3">Tambahkan minimal 1 paket agar pelanggan dapat memesan!</p>'}
        </div>
      </div>
    `;
  } finally {
    if (typeof setDopenLoading === 'function') setDopenLoading(false);
  }
}

async function registerBeautyProvider() {
  const st = window.DOPEN_STATE;
  const business_name = document.getElementById('bpRegName')?.value.trim();
  const category = document.getElementById('bpRegCat')?.value || 'barber';
  const target_gender = document.getElementById('bpRegGender')?.value || 'umum';
  const service_mode = document.getElementById('bpRegMode')?.value || 'both';
  const phone = document.getElementById('bpRegPhone')?.value.trim();
  const address = document.getElementById('bpRegAddress')?.value.trim() || '';
  const bio = document.getElementById('bpRegBio')?.value.trim() || '';
  const ktpFile = document.getElementById('bpKtpFile')?.files?.[0];
  const portFile = document.getElementById('bpPortFile')?.files?.[0];

  if (!business_name || !phone) return showDopenToast('Nama usaha dan Nomor WA wajib diisi!', 'error');
  if (!ktpFile) return showDopenToast('Upload foto KTP untuk keamanan pelanggan!', 'error');

  const btn = document.getElementById('btnRegBeauty');
  if (btn) { btn.disabled = true; btn.innerText = 'Mengirim...'; }
  try {
    const ktp_url = await compressProductImage(ktpFile, 600);
    const portfolio_url = portFile ? await compressProductImage(portFile, 640) : null;

    const { error } = await window.sb.from('beauty_providers').insert([{
      user_id: st.user.id,
      zone_id: st.activeZone.id,
      business_name,
      category,
      target_gender,
      service_mode,
      phone,
      address,
      bio,
      ktp_url,
      portfolio_url,
      verification_status: 'pending'
    }]);

    if (error) return showDopenAlert('Gagal Mendaftar', error.message);
    showDopenToast('Pendaftaran Mitra Beauty & Grooming terkirim! Menunggu persetujuan Admin.');
    openBeautyPartnerPortal();
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = 'Kirim Pendaftaran Mitra'; }
  }
}

async function toggleBeautyProviderOpen(provId, curOpen) {
  await window.sb.from('beauty_providers').update({ is_open: !curOpen }).eq('id', provId);
  showDopenToast(!curOpen ? 'Status layanan BUKA' : 'Status layanan TUTUP');
  openBeautyPartnerPortal();
}

async function addBeautyServiceItem(provId) {
  const name = document.getElementById('bsNewName')?.value.trim();
  const price = Math.max(5000, Number(document.getElementById('bsNewPrice')?.value) || 0);
  const dur = Math.max(10, Number(document.getElementById('bsNewDur')?.value) || 30);
  if (!name || price <= 0) return showDopenToast('Isi nama paket dan harga yang benar!', 'error');

  const { error } = await window.sb.from('beauty_services').insert([{
    provider_id: provId,
    service_name: name,
    price,
    duration_minutes: dur
  }]);
  if (error) return showDopenAlert('Gagal Tambah Paket', error.message);
  showDopenToast(`Paket "${name}" ditambahkan!`);
  openBeautyPartnerPortal();
}

async function deleteBeautyServiceItem(svcId) {
  await window.sb.from('beauty_services').delete().eq('id', svcId);
  showDopenToast('Paket dihapus.');
  openBeautyPartnerPortal();
}

async function acceptBeautyBooking(bookingId, orderFee) {
  const st = window.DOPEN_STATE;
  if (typeof refreshProfile === 'function') await refreshProfile();
  const curBal = Number(st.profile?.wallet_balance || 0);
  const fee = Number(orderFee) || 0;

  if (fee > 0 && curBal < fee) {
    return showDopenAlert('Saldo Aktivasi Belum Cukup', `Saldo dompet Anda (${bgFmtRp(curBal)}) belum mencukupi untuk potongan otomatis ${bgFmtRp(fee)}. Silakan Top-Up terlebih dahulu di menu Dompet.`);
  }

  const { error } = await window.sb.from('beauty_bookings').update({ status: 'accepted' }).eq('id', bookingId);
  if (error) return showDopenAlert('Gagal Terima Booking', error.message);

  if (fee > 0) {
    const nextBal = curBal - fee;
    await window.sb.from('profiles').update({ wallet_balance: nextBal }).eq('id', st.user.id);
    try {
      await window.sb.from('wallet_transactions').insert([{
        user_id: st.user.id,
        type: 'commission',
        amount: -fee,
        balance_after: nextBal,
        notes: 'Potongan otomatis order Beauty & Grooming'
      }]);
    } catch (e) {}
    if (typeof refreshProfile === 'function') await refreshProfile();
  }

  showDopenToast(`Booking diterima! Saldo terpotong otomatis ${bgFmtRp(fee)} & kontak WA terbuka.`);
  openBeautyPartnerPortal();
}

async function completeBeautyBooking(bookingId, provId) {
  await window.sb.from('beauty_bookings').update({ status: 'completed' }).eq('id', bookingId);
  const { data: prov } = await window.sb.from('beauty_providers').select('completed_orders_count').eq('id', provId).single();
  await window.sb.from('beauty_providers').update({ completed_orders_count: (Number(prov?.completed_orders_count) || 0) + 1 }).eq('id', provId);
  showDopenToast('Layanan selesai! Jumlah order aktif Anda bertambah.');
  openBeautyPartnerPortal();
}

// =========================================================================
// 4. MODAL KELOLA & VERIFIKASI MITRA UNTUK ADMIN (MONITOR SALDO AKTIVASI)
// =========================================================================
async function openAdminBeautyProvidersModal(zoneId, zoneName) {
  const modal = document.getElementById('dopenCustomDialog');
  const box = document.getElementById('dopenCustomDialogBox');
  if (!modal || !box) return;

  const [{ data: zRow }, { data: list }] = await Promise.all([
    window.sb.from('service_zones').select('beauty_min_active_balance, beauty_fee_barber, beauty_fee_salon, beauty_fee_makeup').eq('id', zoneId).single(),
    window.sb.from('beauty_providers').select('*, owner:profiles!user_id(wallet_balance)').eq('zone_id', zoneId).order('created_at', { ascending: false })
  ]);

  const cfg = getBeautyZoneConfig(zRow || {});
  const items = list || [];

  box.innerHTML = `
    <div class="text-left space-y-2.5 text-xs max-h-[75vh] overflow-y-auto">
      <div class="flex justify-between items-center pb-2 border-b border-slate-200">
        <div>
          <span class="px-2 py-0.5 rounded bg-blue-100 text-dopen font-black text-[9px] uppercase">KELOLA MITRA • SALDO AKTIVASI MIN. ${bgFmtRp(cfg.minActiveBalance)}</span>
          <div class="font-black text-sm text-slate-900">Beauty &amp; Grooming • ${bgEscHtml(zoneName)} (${items.length})</div>
        </div>
        <button type="button" onclick="document.getElementById('dopenCustomDialog').classList.add('hidden')" class="px-2.5 py-1 rounded-lg bg-slate-100 font-bold">✕</button>
      </div>

      ${items.map(p => {
        const cat = bgGetCatMeta(p.category);
        const bal = Number(p.owner?.wallet_balance || 0);
        const balOk = bal >= cfg.minActiveBalance;
        return `
          <div class="p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-1.5">
            <div class="flex justify-between items-center gap-2">
              <strong class="text-slate-900">${cat.icon} ${bgEscHtml(p.business_name)}</strong>
              <span class="px-2 py-0.5 rounded font-black text-[9px] uppercase ${p.verification_status === 'verified' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}">${p.verification_status}</span>
            </div>
            <div class="text-[10px] text-slate-600">${bgGenderLabel(p.target_gender)} • WA: ${bgEscHtml(p.phone)}</div>
            <div class="text-[10px] font-bold ${balOk ? 'text-emerald-700' : 'text-red-600'}">
              Saldo Dompet: ${bgFmtRp(bal)} (${balOk ? '✓ Aktif Tampil' : '⚠ Belum Memenuhi Min. Aktivasi'}) • Order Selesai: ${p.completed_orders_count || 0}
            </div>
            <div class="flex gap-2">
              ${p.ktp_url ? `<a href="${p.ktp_url}" target="_blank" class="text-[10px] text-dopen underline font-bold">Lihat KTP</a>` : ''}
              ${p.portfolio_url ? `<a href="${p.portfolio_url}" target="_blank" class="text-[10px] text-dopen underline font-bold">Lihat Portofolio</a>` : ''}
            </div>
            <div class="flex flex-wrap gap-1.5 pt-1">
              ${p.verification_status !== 'verified' ? `<button type="button" onclick="adminVerifyBeautyProvider('${p.id}', 'verified', '${zoneId}', '${bgEscJs(zoneName)}')" class="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-black text-[10px]">✓ Setujui Mitra</button>` : ''}
              ${p.verification_status !== 'rejected' ? `<button type="button" onclick="adminVerifyBeautyProvider('${p.id}', 'rejected', '${zoneId}', '${bgEscJs(zoneName)}')" class="px-2.5 py-1 rounded-lg bg-slate-200 text-red-700 font-bold text-[10px]">Tolak / Nonaktifkan</button>` : ''}
            </div>
          </div>
        `;
      }).join('') || '<p class="text-center text-slate-400 py-6">Belum ada pendaftar Mitra Beauty &amp; Grooming di wilayah ini.</p>'}
    </div>
  `;
  modal.classList.remove('hidden');
}

async function adminVerifyBeautyProvider(provId, nextStatus, zoneId, zoneName) {
  await window.sb.from('beauty_providers').update({ verification_status: nextStatus }).eq('id', provId);
  showDopenToast(nextStatus === 'verified' ? 'Mitra disetujui! Etalase otomatis aktif begitu saldo aktivasi mencukupi.' : 'Status mitra diperbarui.');
  openAdminBeautyProvidersModal(zoneId, zoneName);
}
