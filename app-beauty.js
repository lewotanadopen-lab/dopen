// app-beauty.js - Beauty & Grooming Lengkap (Murni Pemesanan di Pelanggan + Panduan Mitra, Dashboard Khusus Role beauty_partner, Rating & Ulasan, Auto-Refresh + Nada Dering Mitra, & Buku Kas Super Admin / Admin Kota)

const BEAUTY_CATEGORIES = [
  { key: 'barber', icon: '💈', title: 'Gunting Rambut', shortDesc: 'Barber ke rumah / pangkas', badgeBg: 'bg-blue-100 text-dopen' },
  { key: 'salon', icon: '💇‍♀️', title: 'Salon', shortDesc: 'Creambath, blow & perawatan', badgeBg: 'bg-pink-100 text-pink-800' },
  { key: 'makeup', icon: '💄', title: 'Makeup / MUA', shortDesc: 'Wisuda, pesta & acara', badgeBg: 'bg-amber-100 text-amber-900' }
];

let beautySelectedCategory = 'all';
let beautySelectedProvider = null;
let beautySelectedServiceIds = [];
let beautyRatingDrafts = {}; // { [bookingId]: { stars: 5, tags: [] } }

// State Auto-Refresh & Nada Dering Mitra Beauty
let beautyPartnerPollInterval = null;
let beautyPartnerSeenIds = new Set();
let beautyPartnerPollInitialized = false;
let beautyAudioCtx = null;

// State Buku Kas Admin
let beautyCashbookFilterPeriod = 'all'; // 'today' | 'month' | 'all'
let beautyCashbookLastRows = [];
let beautyCashbookLastTitle = '';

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
// 0. AUDIO NADA DERING & AUTO-REFRESH KHUSUS MITRA BEAUTY
// =========================================================================
function playBeautyBookingTone(mode = 'new_booking') {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!beautyAudioCtx) beautyAudioCtx = new AudioCtx();
    if (beautyAudioCtx.state === 'suspended') beautyAudioCtx.resume();

    const now = beautyAudioCtx.currentTime;
    const beep = (freq, start, dur, gainVal = 0.25) => {
      const osc = beautyAudioCtx.createOscillator();
      const gain = beautyAudioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0.001, now + start);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
      osc.connect(gain);
      gain.connect(beautyAudioCtx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    };

    if (mode === 'new_booking') {
      beep(784, 0.00, 0.14, 0.26);
      beep(1046, 0.16, 0.14, 0.28);
      beep(1318, 0.32, 0.28, 0.30);
      if (navigator.vibrate) navigator.vibrate([250, 120, 250]);
    } else {
      beep(660, 0.00, 0.12, 0.18);
    }
  } catch (e) {}
}

function testBeautyPartnerRingtone() {
  playBeautyBookingTone('new_booking');
  showDopenToast('🔊 Nada dering booking aktif! Pastikan volume HP Anda menyala.');
}

function stopBeautyPartnerAutoRefresh() {
  if (beautyPartnerPollInterval) {
    clearInterval(beautyPartnerPollInterval);
    beautyPartnerPollInterval = null;
  }
}

function startBeautyPartnerAutoRefresh(providerId) {
  stopBeautyPartnerAutoRefresh();
  beautyPartnerPollInterval = setInterval(async () => {
    // Berhenti otomatis jika mitra pindah dari halaman panel
    if (!document.getElementById('beautyPartnerOrdersAnchor')) {
      stopBeautyPartnerAutoRefresh();
      return;
    }
    try {
      const { data: pendingRows } = await window.sb
        .from('beauty_bookings')
        .select('id')
        .eq('provider_id', providerId)
        .eq('status', 'pending');

      const ids = (pendingRows || []).map(r => r.id);
      let hasNew = false;
      ids.forEach(id => {
        if (!beautyPartnerSeenIds.has(id)) {
          if (beautyPartnerPollInitialized) hasNew = true;
          beautyPartnerSeenIds.add(id);
        }
      });
      beautyPartnerPollInitialized = true;

      if (hasNew) {
        playBeautyBookingTone('new_booking');
        showDopenToast('🔔 Booking Beauty & Grooming baru masuk!');
        openBeautyPartnerPortal(true);
      }
    } catch (e) {}
  }, 12000);
}

// =========================================================================
// 1. SEKSI KHUSUS "BEAUTY & GROOMING" DI BERANDA PELANGGAN (MURNI PEMESANAN + PANDUAN)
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
        <button type="button" onclick="openBeautyRegistrationGuideModal()" class="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-900 font-black shrink-0">
          ℹ️ Panduan Jadi Mitra
        </button>
      </div>
    </div>
  `;
}

async function openBeautyRegistrationGuideModal() {
  const modal = document.getElementById('dopenCustomDialog');
  const box = document.getElementById('dopenCustomDialogBox');
  if (!modal || !box) return;

  const st = window.DOPEN_STATE;
  const cfg = getBeautyZoneConfig(st?.activeZone);

  // Cek apakah akun ini sempat terdaftar sebelumnya sebagai mitra saat uji coba
  let existingProv = null;
  try {
    if (st?.user?.id) {
      const { data } = await window.sb.from('beauty_providers').select('id, business_name').eq('user_id', st.user.id).maybeSingle();
      existingProv = data;
    }
  } catch (e) {}

  box.innerHTML = `
    <div class="text-left space-y-3 text-xs max-h-[80vh] overflow-y-auto">
      <div class="flex justify-between items-start gap-2 pb-2 border-b border-slate-200">
        <div>
          <span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-black text-[9px] uppercase">TANPA IURAN BULANAN</span>
          <div class="font-black text-base text-dopen mt-0.5">Panduan Daftar Mitra Beauty &amp; Grooming</div>
        </div>
        <button type="button" onclick="document.getElementById('dopenCustomDialog').classList.add('hidden')" class="px-2.5 py-1 rounded-lg bg-slate-100 font-bold">✕</button>
      </div>

      <div class="p-3 bg-blue-50/80 border border-blue-200 rounded-2xl text-[11px] text-slate-700 leading-relaxed">
        Dopen membuka peluang bagi siapa saja yang ahli di bidang <strong>Gunting Rambut (Barber)</strong>, <strong>Salon</strong>, atau <strong>Makeup / MUA</strong>. Anda bebas mengatur daftar paket dan harga sendiri!
      </div>

      <div class="space-y-2">
        <div class="font-black text-slate-800">4 Langkah Mudah Bergabung:</div>
        <div class="p-2.5 bg-slate-50 border border-slate-200 rounded-xl flex gap-2.5 items-start">
          <span class="w-6 h-6 rounded-full bg-dopen text-white font-black flex items-center justify-center shrink-0">1</span>
          <div><strong>Buat Akun Mitra Baru:</strong> Keluar dari akun Pelanggan ini, pilih menu <strong>Daftar Akun Baru</strong>, lalu pilih peran <strong>"Mitra Beauty &amp; Grooming"</strong>.</div>
        </div>
        <div class="p-2.5 bg-slate-50 border border-slate-200 rounded-xl flex gap-2.5 items-start">
          <span class="w-6 h-6 rounded-full bg-dopen text-white font-black flex items-center justify-center shrink-0">2</span>
          <div><strong>Lengkapi Profil &amp; KTP:</strong> Isi nama usaha, bidang keahlian, nomor WA aktif, upload foto <strong>KTP</strong> &amp; contoh hasil kerja untuk verifikasi Admin Kota.</div>
        </div>
        <div class="p-2.5 bg-slate-50 border border-slate-200 rounded-xl flex gap-2.5 items-start">
          <span class="w-6 h-6 rounded-full bg-dopen text-white font-black flex items-center justify-center shrink-0">3</span>
          <div><strong>Top-Up Saldo Aktivasi (Tidak Hangus):</strong> Isi saldo dompet min. <strong>${bgFmtRp(cfg.minActiveBalance)}</strong> agar etalase Anda tampil. Tidak ada biaya bulanan!</div>
        </div>
        <div class="p-2.5 bg-slate-50 border border-slate-200 rounded-xl flex gap-2.5 items-start">
          <span class="w-6 h-6 rounded-full bg-dopen text-white font-black flex items-center justify-center shrink-0">4</span>
          <div><strong>Atur Harga &amp; Terima Booking:</strong> Masukkan daftar paket harga sendiri. Saldo hanya terpotong otomatis saat Anda menerima pesanan (Barber ${bgFmtRp(cfg.fees.barber)} • Salon ${bgFmtRp(cfg.fees.salon)} • MUA ${bgFmtRp(cfg.fees.makeup)}).</div>
        </div>
      </div>

      ${existingProv ? `
        <button type="button" onclick="document.getElementById('dopenCustomDialog').classList.add('hidden'); openBeautyPartnerPortal();" class="w-full py-2.5 rounded-xl bg-amber-100 text-amber-900 border border-amber-400 font-black text-xs">
          Buka Panel Mitra Terdaftar (${bgEscHtml(existingProv.business_name)})
        </button>
      ` : ''}

      <div class="grid grid-cols-2 gap-2 pt-1">
        <button type="button" onclick="document.getElementById('dopenCustomDialog').classList.add('hidden')" class="py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold">Tutup</button>
        <button type="button" onclick="document.getElementById('dopenCustomDialog').classList.add('hidden'); if (typeof logout === 'function') logout();" class="py-2.5 rounded-xl bg-dopen text-white font-black border border-amber-400 shadow">Keluar &amp; Daftar Mitra</button>
      </div>
    </div>
  `;
  modal.classList.remove('hidden');
}

// =========================================================================
// 2. HALAMAN KATALOG, DETAIL PAKET, BOOKING & RATING PELANGGAN (MURNI PEMESANAN)
// =========================================================================
async function openBeautyGroomingCatalog(catKey = 'all') {
  if (typeof toggleCustomerMapPicker === 'function') toggleCustomerMapPicker(false);
  beautySelectedCategory = catKey || 'all';
  beautySelectedProvider = null;
  beautySelectedServiceIds = [];
  await renderBeautyCatalogView();
}

function setBeautyRatingStar(bookingId, stars) {
  if (!beautyRatingDrafts[bookingId]) beautyRatingDrafts[bookingId] = { stars: 5, tags: [] };
  beautyRatingDrafts[bookingId].stars = Math.min(5, Math.max(1, Number(stars) || 5));
  renderBeautyCatalogView();
}

function toggleBeautyRatingTag(bookingId, tag) {
  if (!beautyRatingDrafts[bookingId]) beautyRatingDrafts[bookingId] = { stars: 5, tags: [] };
  const arr = beautyRatingDrafts[bookingId].tags;
  if (arr.includes(tag)) beautyRatingDrafts[bookingId].tags = arr.filter(t => t !== tag);
  else arr.push(tag);
  renderBeautyCatalogView();
}

async function submitBeautyCustomerReview(bookingId) {
  const draft = beautyRatingDrafts[bookingId] || { stars: 5, tags: [] };
  const note = (document.getElementById(`bgRevNote-${bookingId}`)?.value || '').trim();
  const fullReview = [draft.tags.join(', '), note].filter(Boolean).join(' — ') || 'Pelayanan memuaskan';

  const { data, error } = await window.sb.rpc('submit_beauty_booking_review', {
    p_booking_id: bookingId,
    p_rating: draft.stars,
    p_review: fullReview
  });

  if (error || !data?.ok) {
    return showDopenAlert('Gagal Kirim Rating', error?.message || data?.error || 'Terjadi kendala saat menyimpan ulasan.');
  }

  delete beautyRatingDrafts[bookingId];
  showDopenToast(`Terima kasih! Penilaian ★${draft.stars} Anda berhasil disimpan.`);
  renderBeautyCatalogView();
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
        .in('status', ['pending', 'accepted', 'completed'])
        .order('created_at', { ascending: false })
        .limit(8)
    ]);

    const activeProviders = (providers || []).filter(p =>
      p.is_open &&
      isProviderBalanceActive(p, cfg.minActiveBalance) &&
      (beautySelectedCategory === 'all' || p.category === beautySelectedCategory)
    );

    const openBookings = (myBookings || []).filter(b => b.status === 'pending' || b.status === 'accepted');
    const unratedCompleted = (myBookings || []).filter(b => b.status === 'completed' && !b.customer_rating);
    const reviewTags = ['Hasil Rapi', 'Ramah & Sopan', 'Tepat Waktu', 'Alat Bersih', 'Harga Sesuai'];

    panel.innerHTML = `
      ${typeof renderEmbeddedUserStrip === 'function' ? renderEmbeddedUserStrip() : ''}

      <div class="bg-gradient-to-r from-[#051E4A] to-[#1264D8] text-white rounded-3xl p-4 mb-3 border-2 border-amber-400 shadow-md flex justify-between items-center gap-2 animate-dopen-card">
        <div>
          <div class="text-[10px] font-black uppercase tracking-widest text-amber-300">Beauty &amp; Grooming • ${bgEscHtml(st.activeZone.zone_name)}</div>
          <h3 class="text-base font-black">Gunting Rambut, Salon &amp; Makeup</h3>
        </div>
        <button type="button" onclick="renderCustomerForm()" class="px-3 py-1.5 rounded-xl bg-slate-900/80 text-white border border-white/25 text-xs font-extrabold shrink-0">← Beranda</button>
      </div>

      <!-- KARTU BERI RATING UNTUK LAYANAN YANG BARU SELESAI -->
      ${unratedCompleted.map(b => {
        const draft = beautyRatingDrafts[b.id] || { stars: 5, tags: [] };
        return `
          <div class="mb-3 p-3.5 bg-white border-2 border-amber-400 rounded-2xl text-xs space-y-2.5 shadow-md animate-dopen-card">
            <div class="flex justify-between items-center">
              <span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-black text-[9px] uppercase">✓ LAYANAN SELESAI • BERI PENILAIAN</span>
              <span class="font-bold text-slate-400 text-[10px]">${bgEscHtml(b.booking_code)}</span>
            </div>
            <div class="font-black text-sm text-slate-900">${bgEscHtml(b.provider?.business_name || 'Mitra')} <span class="text-xs font-semibold text-slate-500">(${bgEscHtml(b.items_summary)})</span></div>
            <div class="flex justify-center gap-1.5 py-0.5">
              ${[1, 2, 3, 4, 5].map(star => `
                <button type="button" onclick="setBeautyRatingStar('${b.id}', ${star})" class="w-10 h-10 rounded-xl text-xl font-black border-2 transition active:scale-95 ${star <= draft.stars ? 'bg-amber-400 text-slate-900 border-amber-500 shadow' : 'bg-slate-50 text-slate-300 border-slate-200'}">★</button>
              `).join('')}
            </div>
            <div class="flex flex-wrap gap-1.5 justify-center">
              ${reviewTags.map(tag => `
                <button type="button" onclick="toggleBeautyRatingTag('${b.id}', '${bgEscJs(tag)}')" class="px-2.5 py-1 rounded-full font-bold text-[10px] border ${draft.tags.includes(tag) ? 'bg-blue-50 text-dopen border-amber-400' : 'bg-slate-50 text-slate-600 border-slate-200'}">${draft.tags.includes(tag) ? '✓ ' : '+ '}${tag}</button>
              `).join('')}
            </div>
            <input id="bgRevNote-${b.id}" type="text" placeholder="Tulis ulasan singkat Anda (opsional)..." class="dopen-input" />
            <button type="button" onclick="submitBeautyCustomerReview('${b.id}')" class="w-full bg-dopen text-white font-black py-2.5 rounded-xl border border-amber-400 shadow">
              Kirim Rating ★${draft.stars}
            </button>
          </div>
        `;
      }).join('')}

      <!-- BOOKING AKTIF PELANGGAN -->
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
          const ratingStr = Number(p.avg_rating || 5).toFixed(1);
          const rCount = Number(p.rating_count || 0);
          return `
            <div onclick="openBeautyProviderDetail('${p.id}')" class="p-3.5 bg-white border-2 border-slate-200 hover:border-amber-400 rounded-2xl flex gap-3 items-center cursor-pointer shadow-sm transition animate-dopen-card">
              ${p.portfolio_url
                ? `<img src="${p.portfolio_url}" class="w-16 h-16 rounded-2xl object-cover border-2 border-amber-300 shrink-0" alt="Portofolio" />`
                : `<div class="w-16 h-16 rounded-2xl bg-blue-50 border-2 border-blue-200 flex items-center justify-center text-2xl shrink-0">${cat.icon}</div>`}
              <div class="flex-1 min-w-0 text-xs">
                <div class="flex flex-wrap items-center gap-1">
                  <span class="px-2 py-0.5 rounded-md font-black text-[9px] ${cat.badgeBg}">${cat.title}</span>
                  <span class="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold text-[9px]">${bgGenderLabel(p.target_gender)}</span>
                  <span class="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900 font-black text-[9px]">★ ${ratingStr}${rCount > 0 ? ` (${rCount})` : ''}</span>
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
            <p class="text-slate-600">Mitra Beauty &amp; Grooming di <strong>${bgEscHtml(st.activeZone.zone_name)}</strong> akan segera tampil di sini setelah diverifikasi Admin.</p>
          </div>
        `}
      </div>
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
    const [{ data: prov }, { data: revRows }] = await Promise.all([
      window.sb.from('beauty_providers').select('*, beauty_services(*)').eq('id', providerId).single(),
      window.sb.from('beauty_bookings')
        .select('customer_name, customer_rating, customer_review, reviewed_at')
        .eq('provider_id', providerId)
        .not('customer_rating', 'is', null)
        .order('reviewed_at', { ascending: false })
        .limit(5)
    ]);
    if (!prov) return showDopenToast('Data mitra tidak ditemukan.', 'error');

    beautySelectedProvider = { ...prov, _recentReviews: revRows || [] };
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
  const reviews = p._recentReviews || [];

  panel.innerHTML = `
    ${typeof renderEmbeddedUserStrip === 'function' ? renderEmbeddedUserStrip() : ''}

    <div class="bg-white border-2 border-amber-400 rounded-3xl p-4 space-y-3 text-xs shadow-md animate-dopen-card">
      <div class="flex justify-between items-start gap-2 pb-2.5 border-b border-slate-200">
        <div class="flex gap-3 items-center min-w-0">
          ${p.portfolio_url ? `<img src="${p.portfolio_url}" class="w-16 h-16 rounded-2xl object-cover border-2 border-amber-400 shrink-0" />` : `<div class="w-16 h-16 rounded-2xl bg-blue-50 flex items-center justify-center text-2xl shrink-0">${cat.icon}</div>`}
          <div class="min-w-0">
            <div class="flex flex-wrap gap-1 items-center">
              <span class="px-2 py-0.5 rounded-md font-black text-[9px] ${cat.badgeBg}">${cat.title} • ${bgGenderLabel(p.target_gender)}</span>
              <span class="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900 font-black text-[9px]">★ ${Number(p.avg_rating || 5).toFixed(1)} (${p.rating_count || 0})</span>
            </div>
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

      ${reviews.length > 0 ? `
        <div class="pt-2 border-t border-slate-200 space-y-1.5">
          <div class="font-black text-slate-700 text-[11px]">Ulasan Pelanggan Terbaru (${reviews.length})</div>
          ${reviews.map(rv => `
            <div class="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
              <div class="flex justify-between items-center">
                <strong class="text-slate-800 text-[11px]">${bgEscHtml(rv.customer_name || 'Pelanggan')}</strong>
                <span class="text-amber-600 font-black text-[10px]">${'★'.repeat(Number(rv.customer_rating || 5))}</span>
              </div>
              <p class="text-[10px] text-slate-600 mt-0.5">${bgEscHtml(rv.customer_review || '-')}</p>
            </div>
          `).join('')}
        </div>
      ` : ''}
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
  if (window.DOPEN_STATE?.profile?.role === 'beauty_partner') openBeautyPartnerPortal();
  else renderBeautyCatalogView();
}

// =========================================================================
// 3. DASHBOARD KHUSUS AKUN MITRA BEAUTY & GROOMING (ROLE: beauty_partner)
// =========================================================================
async function openBeautyPartnerPortal(isSilent = false) {
  if (typeof toggleCustomerMapPicker === 'function') toggleCustomerMapPicker(false);
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');
  if (!panel || !st?.user) return;

  const isDedicatedRole = st.profile?.role === 'beauty_partner';
  const activeZone = st.activeZone || (st.allZones && st.allZones[0]) || null;
  const cfg = getBeautyZoneConfig(activeZone);

  if (!isSilent && typeof setDopenLoading === 'function') setDopenLoading(true);
  try {
    if (!isSilent && typeof refreshProfile === 'function') await refreshProfile();
    const { data: myProv } = await window.sb
      .from('beauty_providers')
      .select('*, beauty_services(*)')
      .eq('user_id', st.user.id)
      .maybeSingle();

    if (!myProv) {
      stopBeautyPartnerAutoRefresh();
      const zonesChoices = st.allZones || [];
      panel.innerHTML = `
        ${typeof renderEmbeddedUserStrip === 'function' ? renderEmbeddedUserStrip() : ''}
        <div class="bg-white border-2 border-amber-400 rounded-3xl p-4 space-y-3 text-xs shadow-md animate-dopen-card">
          <div class="flex justify-between items-center pb-2 border-b border-slate-200">
            <div>
              <span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-black text-[9px] uppercase">LANGKAH 1 • AKTIVASI MITRA BEAUTY &amp; GROOMING</span>
              <h3 class="font-black text-base text-dopen mt-0.5">Lengkapi Profil Usaha &amp; Berkas KTP</h3>
            </div>
            ${!isDedicatedRole ? `<button type="button" onclick="renderCustomerForm()" class="px-2.5 py-1.5 rounded-xl bg-slate-100 font-bold">✕</button>` : ''}
          </div>

          <div class="p-2.5 bg-blue-50 border border-blue-200 rounded-xl text-[11px] text-slate-700 leading-relaxed">
            <strong>Tanpa Iuran Bulanan:</strong> Cukup jaga saldo aktivasi min. <strong>${bgFmtRp(cfg.minActiveBalance)}</strong> (saldo tidak hangus). Saldo hanya terpotong otomatis saat Anda menerima pesanan (Barber ${bgFmtRp(cfg.fees.barber)} • Salon ${bgFmtRp(cfg.fees.salon)} • MUA ${bgFmtRp(cfg.fees.makeup)}).
          </div>

          ${zonesChoices.length > 0 ? `
            <div>
              <label class="text-[10px] font-bold text-slate-500 ml-1">Wilayah Layanan</label>
              <select id="bpRegZoneId" class="dopen-input mt-0.5">
                ${zonesChoices.map(z => `<option value="${z.id}" ${z.id === activeZone?.id ? 'selected' : ''}>${bgEscHtml(z.zone_name)}</option>`).join('')}
              </select>
            </div>
          ` : ''}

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
          <input id="bpRegAddress" type="text" placeholder="Alamat / Desa / Kelurahan..." class="dopen-input" />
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
            Kirim Pendaftaran Mitra ke Admin
          </button>
        </div>
      `;
      return;
    }

    if (myProv.verification_status !== 'verified') {
      stopBeautyPartnerAutoRefresh();
      panel.innerHTML = `
        ${typeof renderEmbeddedUserStrip === 'function' ? renderEmbeddedUserStrip() : ''}
        <div class="bg-amber-50 border-2 border-amber-400 rounded-3xl p-5 text-center space-y-2.5 text-xs animate-dopen-card">
          <div class="text-3xl">${myProv.verification_status === 'rejected' ? '⚠️' : '⏳'}</div>
          <div class="font-black text-base text-slate-900">${myProv.verification_status === 'rejected' ? 'Pendaftaran Belum Disetujui' : 'Menunggu Verifikasi Admin Kota'}</div>
          <p class="text-slate-600">Usaha <strong>${bgEscHtml(myProv.business_name)}</strong> sedang diperiksa Admin. Begitu disetujui, cukup Top-Up saldo aktivasi min. <strong>${bgFmtRp(cfg.minActiveBalance)}</strong> lalu isi daftar paket harga Anda!</p>
          <button type="button" onclick="openBeautyPartnerPortal()" class="px-4 py-2 rounded-xl bg-dopen text-white font-extrabold border border-amber-400">Cek Status Verifikasi</button>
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
    orders.filter(o => o.status === 'pending').forEach(o => beautyPartnerSeenIds.add(o.id));
    beautyPartnerPollInitialized = true;

    const svcs = myProv.beauty_services || [];
    const curBal = Number(st.profile?.wallet_balance || 0);
    const isBalEnough = curBal >= cfg.minActiveBalance;
    const feePerOrder = Number(cfg.fees[myProv.category] ?? cfg.fees.barber);

    panel.innerHTML = `
      ${typeof renderEmbeddedUserStrip === 'function' ? renderEmbeddedUserStrip() : ''}

      <div id="beautyPartnerOrdersAnchor" class="bg-gradient-to-r from-[#051E4A] to-[#1264D8] text-white rounded-3xl p-4 mb-3 border-2 border-amber-400 flex justify-between items-center gap-2 animate-dopen-card">
        <div>
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="px-2 py-0.5 rounded bg-emerald-400 text-slate-900 font-black text-[9px] uppercase">MITRA BEAUTY &amp; GROOMING</span>
            <span class="px-2 py-0.5 rounded font-black text-[9px] uppercase ${isBalEnough ? 'bg-white/20 text-emerald-200' : 'bg-red-500 text-white'}">${isBalEnough ? '✓ SALDO AKTIF' : '⚠ PERLU TOP-UP'}</span>
            <span class="px-2 py-0.5 rounded bg-amber-400 text-slate-900 font-black text-[9px]">★ ${Number(myProv.avg_rating || 5).toFixed(1)} (${myProv.rating_count || 0})</span>
          </div>
          <h3 class="text-base font-black mt-0.5">${bgEscHtml(myProv.business_name)}</h3>
          <div class="text-[10px] text-blue-100">Saldo: <strong>${bgFmtRp(curBal)}</strong> (Min. ${bgFmtRp(cfg.minActiveBalance)}) • Potong/order: <strong>${bgFmtRp(feePerOrder)}</strong></div>
        </div>
        <div class="flex flex-col gap-1 shrink-0">
          <button type="button" onclick="toggleBeautyProviderOpen('${myProv.id}', ${Boolean(myProv.is_open)})" class="px-3 py-1.5 rounded-xl font-black text-[10px] ${myProv.is_open ? 'bg-emerald-400 text-slate-900' : 'bg-slate-800 text-amber-300 border border-amber-400'}">${myProv.is_open ? '● BUKA' : '○ TUTUP'}</button>
          ${!isDedicatedRole ? `<button type="button" onclick="stopBeautyPartnerAutoRefresh(); renderCustomerForm();" class="px-3 py-1 rounded-xl bg-white/15 text-white text-[10px] font-bold">Beranda</button>` : ''}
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

      <!-- PESANAN MASUK + AUTO-REFRESH + NADA DERING -->
      <div class="bg-white border-2 border-amber-400 rounded-3xl p-4 mb-3 text-xs space-y-2.5 shadow-sm">
        <div class="flex flex-wrap justify-between items-center gap-2">
          <div class="flex items-center gap-1.5">
            <span class="font-black text-sm text-dopen">Booking Masuk (${orders.length})</span>
            <span class="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-black text-[9px]">● Auto 12d</span>
          </div>
          <div class="flex items-center gap-1.5">
            <button type="button" onclick="testBeautyPartnerRingtone()" class="px-2 py-1 rounded-lg bg-amber-50 border border-amber-300 text-amber-800 font-black text-[10px]">🔊 Tes Suara</button>
            <button type="button" onclick="openBeautyPartnerPortal()" class="px-2 py-1 rounded-lg bg-blue-50 text-dopen font-extrabold text-[10px]">Refresh</button>
          </div>
        </div>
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
        }).join('') || '<p class="text-slate-400 text-center py-4">Belum ada booking masuk. Radar otomatis mengecek pesanan baru setiap 12 detik.</p>'}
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

    startBeautyPartnerAutoRefresh(myProv.id);
  } finally {
    if (!isSilent && typeof setDopenLoading === 'function') setDopenLoading(false);
  }
}

async function registerBeautyProvider() {
  const st = window.DOPEN_STATE;
  const zone_id = document.getElementById('bpRegZoneId')?.value || st.activeZone?.id || st.allZones?.[0]?.id;
  const business_name = document.getElementById('bpRegName')?.value.trim();
  const category = document.getElementById('bpRegCat')?.value || 'barber';
  const target_gender = document.getElementById('bpRegGender')?.value || 'umum';
  const service_mode = document.getElementById('bpRegMode')?.value || 'both';
  const phone = document.getElementById('bpRegPhone')?.value.trim();
  const address = document.getElementById('bpRegAddress')?.value.trim() || '';
  const bio = document.getElementById('bpRegBio')?.value.trim() || '';
  const ktpFile = document.getElementById('bpKtpFile')?.files?.[0];
  const portFile = document.getElementById('bpPortFile')?.files?.[0];

  if (!zone_id) return showDopenToast('Wilayah layanan belum tersedia.', 'error');
  if (!business_name || !phone) return showDopenToast('Nama usaha dan Nomor WA wajib diisi!', 'error');
  if (!ktpFile) return showDopenToast('Upload foto KTP untuk keamanan pelanggan!', 'error');

  const btn = document.getElementById('btnRegBeauty');
  if (btn) { btn.disabled = true; btn.innerText = 'Mengirim...'; }
  try {
    const ktp_url = await compressProductImage(ktpFile, 600);
    const portfolio_url = portFile ? await compressProductImage(portFile, 640) : null;

    const { error } = await window.sb.from('beauty_providers').insert([{
      user_id: st.user.id,
      zone_id,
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
    showDopenToast('Pendaftaran Mitra terkirim! Menunggu persetujuan Admin Kota.');
    openBeautyPartnerPortal();
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = 'Kirim Pendaftaran Mitra ke Admin'; }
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
  showDopenToast('Layanan selesai! Pelanggan kini dapat memberikan bintang & ulasan.');
  openBeautyPartnerPortal();
}

// =========================================================================
// 4. MODAL KELOLA MITRA & BUKU KAS BEAUTY (SUPER ADMIN & ADMIN KOTA)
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
    <div class="text-left space-y-2.5 text-xs max-h-[78vh] overflow-y-auto">
      <div class="flex justify-between items-center pb-2 border-b border-slate-200">
        <div>
          <span class="px-2 py-0.5 rounded bg-blue-100 text-dopen font-black text-[9px] uppercase">KELOLA MITRA • MIN. SALDO ${bgFmtRp(cfg.minActiveBalance)}</span>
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
            <div class="text-[10px] text-slate-600">${bgGenderLabel(p.target_gender)} • WA: ${bgEscHtml(p.phone)} • ★ ${Number(p.avg_rating || 5).toFixed(1)} (${p.rating_count || 0} ulasan)</div>
            <div class="text-[10px] font-bold ${balOk ? 'text-emerald-700' : 'text-red-600'}">
              Saldo Dompet: ${bgFmtRp(bal)} (${balOk ? '✓ Aktif Tampil' : '⚠ Di Bawah Min. Aktivasi'}) • Order Selesai: ${p.completed_orders_count || 0}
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
  if (typeof logAdminActivity === 'function') {
    await logAdminActivity('VERIFY_BEAUTY_PARTNER', zoneName, `Status mitra Beauty diubah menjadi ${nextStatus}`, zoneId);
  }
  showDopenToast(nextStatus === 'verified' ? 'Mitra disetujui! Etalase otomatis aktif begitu saldo aktivasi mencukupi.' : 'Status mitra diperbarui.');
  openAdminBeautyProvidersModal(zoneId, zoneName);
}

// BUKU KAS & REKAP ORDER BEAUTY & GROOMING (SUPER ADMIN & ADMIN KOTA)
async function openAdminBeautyCashbookModal(zoneId, zoneName, period = null) {
  if (period) beautyCashbookFilterPeriod = period;
  const modal = document.getElementById('dopenCustomDialog');
  const box = document.getElementById('dopenCustomDialogBox');
  if (!modal || !box) return;

  let q = window.sb
    .from('beauty_bookings')
    .select('*, provider:beauty_providers!provider_id(business_name, category), zone:service_zones!zone_id(zone_name)')
    .order('created_at', { ascending: false })
    .limit(300);

  if (zoneId && zoneId !== 'ALL') {
    q = q.eq('zone_id', zoneId);
  }

  const { data: allRows, error } = await q;
  if (error) return showDopenAlert('Gagal Memuat Buku Kas Beauty', error.message);

  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const monthPrefix = now.toISOString().slice(0, 7);

  const rows = (allRows || []).filter(r => {
    const dt = String(r.created_at || '');
    if (beautyCashbookFilterPeriod === 'today') return dt.startsWith(todayIso);
    if (beautyCashbookFilterPeriod === 'month') return dt.startsWith(monthPrefix);
    return true;
  });

  beautyCashbookLastRows = rows;
  beautyCashbookLastTitle = zoneName || 'Semua Wilayah';

  const billedRows = rows.filter(r => r.status === 'accepted' || r.status === 'completed');
  const completedRows = rows.filter(r => r.status === 'completed');
  const totalFeeDopen = billedRows.reduce((s, r) => s + (Number(r.platform_order_fee) || 0), 0);
  const totalGmv = billedRows.reduce((s, r) => s + (Number(r.total_price) || 0), 0);
  const ratedRows = rows.filter(r => Number(r.customer_rating) > 0);
  const avgRating = ratedRows.length > 0
    ? (ratedRows.reduce((s, r) => s + Number(r.customer_rating), 0) / ratedRows.length).toFixed(1)
    : '-';

  const byCat = BEAUTY_CATEGORIES.map(c => {
    const sub = billedRows.filter(r => r.category === c.key);
    return {
      ...c,
      count: sub.length,
      gmv: sub.reduce((s, r) => s + (Number(r.total_price) || 0), 0),
      fee: sub.reduce((s, r) => s + (Number(r.platform_order_fee) || 0), 0)
    };
  });

  box.innerHTML = `
    <div class="text-left space-y-3 text-xs max-h-[82vh] overflow-y-auto">
      <div class="flex flex-wrap justify-between items-center gap-2 pb-2 border-b border-slate-200">
        <div>
          <span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-black text-[9px] uppercase">BUKU KAS BEAUTY &amp; GROOMING</span>
          <div class="font-black text-sm text-slate-900 mt-0.5">Rekap Potongan Otomatis • ${bgEscHtml(zoneName)}</div>
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" onclick="exportBeautyCashbookCsv()" class="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-black text-[10px]">⬇ CSV</button>
          <button type="button" onclick="document.getElementById('dopenCustomDialog').classList.add('hidden')" class="px-2.5 py-1.5 rounded-lg bg-slate-100 font-bold">✕</button>
        </div>
      </div>

      <div class="flex gap-1.5">
        ${[
          { k: 'today', l: 'Hari Ini' },
          { k: 'month', l: 'Bulan Ini' },
          { k: 'all', l: 'Semua Waktu' }
        ].map(p => `
          <button type="button" onclick="openAdminBeautyCashbookModal('${bgEscJs(zoneId || 'ALL')}', '${bgEscJs(zoneName)}', '${p.k}')" class="px-3 py-1.5 rounded-xl font-black text-[10px] border transition ${beautyCashbookFilterPeriod === p.k ? 'bg-dopen text-white border-amber-400' : 'bg-white text-slate-600 border-slate-200'}">${p.l}</button>
        `).join('')}
      </div>

      <div class="grid grid-cols-2 gap-2">
        <div class="p-3 rounded-2xl bg-gradient-to-br from-[#051E4A] to-[#1264D8] text-white border border-amber-400">
          <div class="text-[9px] font-bold text-amber-300 uppercase">Pendapatan Dopen (Potongan)</div>
          <div class="text-base font-black mt-0.5">${bgFmtRp(totalFeeDopen)}</div>
          <div class="text-[9px] text-blue-100">${billedRows.length} order diterima/selesai</div>
        </div>
        <div class="p-3 rounded-2xl bg-slate-50 border border-slate-200">
          <div class="text-[9px] font-bold text-slate-500 uppercase">Total Perputaran (GMV Mitra)</div>
          <div class="text-base font-black text-slate-900 mt-0.5">${bgFmtRp(totalGmv)}</div>
          <div class="text-[9px] text-slate-500">Selesai: ${completedRows.length} • Rating: ★ ${avgRating}</div>
        </div>
      </div>

      <div class="grid grid-cols-3 gap-1.5">
        ${byCat.map(c => `
          <div class="p-2 bg-blue-50/60 border border-blue-200 rounded-xl text-center">
            <div class="text-base leading-none">${c.icon}</div>
            <div class="font-black text-[10px] text-slate-800 mt-1">${c.title}</div>
            <div class="text-[11px] font-black text-dopen">${bgFmtRp(c.fee)}</div>
            <div class="text-[9px] text-slate-500">${c.count} order</div>
          </div>
        `).join('')}
      </div>

      <div class="space-y-1.5">
        <div class="font-black text-slate-700 text-[11px]">Riwayat Transaksi (${rows.length})</div>
        ${rows.slice(0, 50).map(r => `
          <div class="p-2.5 bg-white border border-slate-200 rounded-xl flex justify-between items-start gap-2">
            <div class="min-w-0">
              <div class="font-black text-slate-800 truncate">${bgEscHtml(r.booking_code)} • ${bgEscHtml(r.provider?.business_name || '-')}</div>
              <div class="text-[10px] text-slate-500 truncate">${bgEscHtml(r.customer_name)} • ${bgEscHtml(r.items_summary)}${r.zone?.zone_name ? ` • ${bgEscHtml(r.zone.zone_name)}` : ''}</div>
              <div class="text-[9px] text-slate-400">${bgEscHtml(r.scheduled_date)} ${bgEscHtml(r.scheduled_time)}${r.customer_rating ? ` • <span class="text-amber-600 font-bold">★ ${r.customer_rating}</span>` : ''}</div>
            </div>
            <div class="text-right shrink-0">
              <div class="font-black text-emerald-700">+${bgFmtRp(r.status === 'accepted' || r.status === 'completed' ? r.platform_order_fee : 0)}</div>
              <div class="text-[9px] text-slate-500">GMV ${bgFmtRp(r.total_price)}</div>
              <span class="px-1.5 py-0.5 rounded text-[8px] font-black uppercase ${r.status === 'completed' ? 'bg-emerald-100 text-emerald-800' : (r.status === 'accepted' ? 'bg-blue-100 text-dopen' : (r.status === 'cancelled' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-900'))}">${r.status}</span>
            </div>
          </div>
        `).join('') || '<p class="text-center text-slate-400 py-5">Belum ada transaksi Beauty &amp; Grooming pada periode ini.</p>'}
      </div>
    </div>
  `;
  modal.classList.remove('hidden');
}

function exportBeautyCashbookCsv() {
  if (!beautyCashbookLastRows.length) return showDopenToast('Belum ada data transaksi untuk diekspor.', 'error');
  const header = 'Kode,Tanggal,Wilayah,Mitra,Kategori,Pelanggan,Paket,Status,GMV_Mitra,Potongan_Dopen,Rating';
  const lines = beautyCashbookLastRows.map(r => {
    const fee = (r.status === 'accepted' || r.status === 'completed') ? (Number(r.platform_order_fee) || 0) : 0;
    const clean = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    return [
      clean(r.booking_code),
      clean(r.scheduled_date),
      clean(r.zone?.zone_name || beautyCashbookLastTitle),
      clean(r.provider?.business_name || '-'),
      clean(r.category),
      clean(r.customer_name),
      clean(r.items_summary),
      clean(r.status),
      Number(r.total_price) || 0,
      fee,
      r.customer_rating || ''
    ].join(',');
  });
  const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `buku-kas-beauty-${beautyCashbookFilterPeriod}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showDopenToast('Buku Kas Beauty & Grooming berhasil diunduh (.csv)!');
}
