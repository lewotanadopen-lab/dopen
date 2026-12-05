// app-customer.js - Modul Pelanggan Dopen (Pencarian Suara 🎤, Patokan Lokal Bergambar, Fallback Tandai Peta, Validasi Multi-Kantong & Anti-Selat, Kunci COD UMKM, WA Driver & Rating)
let selectedMerchant = null;
let selectedShopCategory = 'Semua';
let productSearchQuery = '';
let foodCart = {};
let gallonQty = 1;
let gallonDepotMode = 'nearest';
let selectedPraiseStatus = 'puas';
let selectedStarRating = 5;
let selectedBadges = [];
let showCancelModal = false;
let extraStops = [];
let selectedCarSubtype = 'mobil_kecil';
let selectedCargoSubtype = 'motor_kurir';
let selectedPaymentMethod = 'cash';
let isServiceExpanded = false;
let isOrderForOther = false;
let lastTerrainInfo = { extraAmount: 0, matchedAreas: [] };

// State Patokan Lokal & Pencarian Suara (Inklusif Ramah Pengguna)
let cachedZoneLandmarks = [];
let lastOsmSearchResults = [];
let custLocSearchTimer = null;
let activeVoiceRecognition = null;
let activeVoiceTarget = null;

const CUST_LANDMARK_ICONS = {
  pelabuhan: '⚓',
  pasar: '🛒',
  kesehatan: '🏥',
  sekolah: '🏫',
  ibadah: '⛪',
  kantor: '🏢',
  perempatan: '🚦',
  umum: '📍'
};

function safeMoney(val) {
  const num = Number(val);
  return Number.isFinite(num) ? Math.max(0, num) : 0;
}

function formatWaPhone(rawPhone) {
  let clean = String(rawPhone || '').replace(/[^\d]/g, '');
  if (!clean) return '';
  if (clean.startsWith('0')) clean = '62' + clean.slice(1);
  return clean;
}

function escCustHtml(val) {
  return String(val ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}

async function loadCustomerZoneLandmarks(zoneId) {
  if (!zoneId) {
    cachedZoneLandmarks = [];
    return [];
  }
  try {
    const { data } = await window.sb
      .from('zone_landmarks')
      .select('*')
      .eq('zone_id', zoneId)
      .order('name', { ascending: true });
    cachedZoneLandmarks = data || [];
  } catch (e) {
    cachedZoneLandmarks = [];
  }
  return cachedZoneLandmarks;
}

// =========================================================================
// PENCARIAN SUARA (MICROPHONE) & PATOKAN LOKAL BERGAMBAR + FALLBACK PETA
// =========================================================================
function startVoiceLocationSearch(targetType) {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    return showDopenAlert(
      'Pencarian Suara Belum Didukung',
      'Browser HP ini belum mendukung mikrofon suara. Silakan gunakan tombol <strong>Patokan Cepat Bergambar</strong> atau ketuk langsung titik lokasi di peta.'
    );
  }

  if (activeVoiceRecognition) {
    try { activeVoiceRecognition.stop(); } catch (e) {}
    activeVoiceRecognition = null;
    if (activeVoiceTarget === targetType) {
      activeVoiceTarget = null;
      updateVoiceBtnVisual(targetType, false);
      return;
    }
  }

  const rec = new SpeechRec();
  rec.lang = 'id-ID';
  rec.interimResults = false;
  rec.maxAlternatives = 1;

  activeVoiceRecognition = rec;
  activeVoiceTarget = targetType;
  updateVoiceBtnVisual(targetType, true);
  showDopenToast(targetType === 'pickup' ? '🎤 Sebutkan tempat jemput Anda...' : '🎤 Sebutkan tujuan Anda (cth: Pasar, Pelabuhan)...');

  rec.onresult = (event) => {
    const rawSpoken = event.results?.[0]?.[0]?.transcript || '';
    // Bersihkan kata sambung umum agar langsung cocok dengan nama tempat
    const cleaned = rawSpoken
      .replace(/^(tolong\s+)?(saya\s+)?(mau\s+)?(antar\s+|antarkan\s+|jemput\s+|pergi\s+)?(ke\s+|di\s+)?/i, '')
      .trim() || rawSpoken.trim();

    const inp = document.getElementById(targetType === 'pickup' ? 'pickupText' : 'dropoffText');
    if (inp) {
      inp.value = cleaned;
      inp.focus();
    }
    showDopenToast(`Suara terbaca: "${cleaned}"`);
    handleCustomerLocationInput(cleaned, targetType, true);
  };

  rec.onerror = (ev) => {
    if (ev.error === 'not-allowed') {
      showDopenAlert('Izin Mikrofon Diperlukan', 'Izinkan akses mikrofon di browser HP Anda agar bisa mencari tujuan lewat suara.');
    } else if (ev.error === 'no-speech') {
      showDopenToast('Suara tidak terdengar. Tekan 🎤 lagi lalu bicara lebih dekat.', 'error');
    } else {
      showDopenToast('Gagal menangkap suara. Coba ulangi atau pilih Patokan Cepat.', 'error');
    }
  };

  rec.onend = () => {
    updateVoiceBtnVisual(targetType, false);
    activeVoiceRecognition = null;
    activeVoiceTarget = null;
  };

  try {
    rec.start();
  } catch (e) {
    updateVoiceBtnVisual(targetType, false);
    activeVoiceRecognition = null;
    activeVoiceTarget = null;
  }
}

function updateVoiceBtnVisual(targetType, listening) {
  const btn = document.getElementById(targetType === 'pickup' ? 'btnVoicePickup' : 'btnVoiceDropoff');
  if (!btn) return;
  btn.classList.toggle('bg-red-500', listening);
  btn.classList.toggle('text-white', listening);
  btn.classList.toggle('animate-pulse', listening);
  btn.classList.toggle('bg-blue-50', !listening);
  btn.classList.toggle('text-dopen', !listening);
}

function pickLocalLandmark(targetType, idx) {
  const lm = cachedZoneLandmarks[idx];
  if (!lm) return;
  const box = document.getElementById('addressSuggestions');
  if (box) box.classList.add('hidden');
  selectSearchedPlace(targetType, Number(lm.lat), Number(lm.lng), lm.name);
}

function pickOsmSearchResult(targetType, idx) {
  const item = lastOsmSearchResults[idx];
  if (!item) return;
  const box = document.getElementById('addressSuggestions');
  if (box) box.classList.add('hidden');
  selectSearchedPlace(targetType, Number(item.lat), Number(item.lon), item.display_name.split(',').slice(0, 2).join(', '));
}

function activateManualMapPin(targetType) {
  const box = document.getElementById('addressSuggestions');
  if (box) box.classList.add('hidden');
  mapClickMode = targetType;
  showDopenToast(
    targetType === 'pickup'
      ? '📍 Geser & ketuk langsung pada peta untuk menentukan Titik Jemput!'
      : '📍 Geser & ketuk langsung pada peta untuk menentukan Titik Tujuan!'
  );
}

function renderCustomerSuggestionsDropdown(targetType, query, osmLoading, osmItems) {
  const box = document.getElementById('addressSuggestions');
  if (!box) return;

  const qLower = query.toLowerCase();
  const matchedLandmarks = cachedZoneLandmarks
    .map((lm, origIdx) => ({ ...lm, _origIdx: origIdx }))
    .filter(lm => (lm.name || '').toLowerCase().includes(qLower));

  const savedMatches = getSavedPlaces()
    .map((pl, origIdx) => ({ ...pl, _origIdx: origIdx }))
    .filter(pl => (pl.name || '').toLowerCase().includes(qLower));

  lastOsmSearchResults = Array.isArray(osmItems) ? osmItems : [];

  const localHtml = matchedLandmarks.map(lm => `
    <button type="button" onclick="pickLocalLandmark('${targetType}', ${lm._origIdx})" class="w-full text-left px-3 py-2.5 hover:bg-blue-50 border-b border-slate-100 flex items-center gap-2.5 text-xs">
      <span class="w-7 h-7 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-sm shrink-0">${CUST_LANDMARK_ICONS[lm.category] || '📍'}</span>
      <div class="min-w-0 flex-1">
        <div class="font-extrabold text-slate-900 truncate">${escCustHtml(lm.name)}</div>
        <div class="text-[10px] text-dopen font-bold">Patokan Resmi Dopen</div>
      </div>
    </button>
  `).join('');

  const savedHtml = savedMatches.map(pl => `
    <button type="button" onclick="document.getElementById('addressSuggestions')?.classList.add('hidden'); applySavedPlace('${targetType}', ${pl._origIdx})" class="w-full text-left px-3 py-2 hover:bg-amber-50 border-b border-slate-100 flex items-center gap-2 text-xs">
      <span class="text-amber-500 font-black">★</span>
      <span class="font-bold text-slate-800 truncate">${escCustHtml(pl.name)}</span>
      <span class="text-[9px] text-slate-400 ml-auto">Tersimpan</span>
    </button>
  `).join('');

  const osmHtml = lastOsmSearchResults.map((item, idx) => {
    const shortName = item.display_name.split(',').slice(0, 3).join(', ');
    return `
      <button type="button" onclick="pickOsmSearchResult('${targetType}', ${idx})" class="w-full text-left px-3 py-2 hover:bg-slate-50 border-b border-slate-100 text-xs">
        <div class="font-bold text-slate-800 truncate">${escCustHtml(shortName)}</div>
        <div class="text-[9px] text-slate-400 truncate">${escCustHtml(item.display_name)}</div>
      </button>
    `;
  }).join('');

  const hasAny = Boolean(localHtml || savedHtml || osmHtml);

  box.innerHTML = `
    ${localHtml}
    ${savedHtml}
    ${osmHtml}
    ${osmLoading ? `<div class="px-3 py-2 text-[10px] text-slate-400 font-semibold text-center">Mencari di peta global...</div>` : ''}
    ${!hasAny && !osmLoading ? `<div class="px-3 py-2 text-[11px] text-amber-800 bg-amber-50 font-bold text-center">Nama "${escCustHtml(query)}" belum terdaftar di peta.</div>` : ''}
    <button type="button" onclick="activateManualMapPin('${targetType}')" class="w-full px-3 py-2.5 bg-blue-50 hover:bg-blue-100 text-dopen font-black text-xs text-center flex items-center justify-center gap-1.5">
      <span>📍</span>
      <span>Tidak ketemu? Ketuk Peta untuk Tandai Lokasi Sendiri</span>
    </button>
  `;
  box.classList.remove('hidden');
}

function handleCustomerLocationInput(rawVal, targetType, immediate = false) {
  const q = String(rawVal || '').trim();
  const box = document.getElementById('addressSuggestions');
  if (custLocSearchTimer) clearTimeout(custLocSearchTimer);

  if (q.length < 2) {
    if (box) box.classList.add('hidden');
    return;
  }

  // Tampilkan Patokan Lokal Dopen & Lokasi Tersimpan secara instan (0 ms)
  renderCustomerSuggestionsDropdown(targetType, q, true, []);

  const runOsmFetch = async () => {
    try {
      const zoneHint = window.DOPEN_STATE?.activeZone?.zone_name || 'Nusa Tenggara Timur';
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=4&countrycodes=id&q=${encodeURIComponent(q + ', ' + zoneHint)}`;
      let res = await fetch(url);
      let items = await res.json();
      if (!Array.isArray(items) || items.length === 0) {
        res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=4&countrycodes=id&q=${encodeURIComponent(q)}`);
        items = await res.json();
      }
      renderCustomerSuggestionsDropdown(targetType, q, false, Array.isArray(items) ? items : []);
    } catch (e) {
      renderCustomerSuggestionsDropdown(targetType, q, false, []);
    }
  };

  if (immediate) runOsmFetch();
  else custLocSearchTimer = setTimeout(runOsmFetch, 450);
}

// Validasi Pin Tujuan & Titik Singgah terhadap Poligon Kantong Zona & Grup Daratan
function evaluateRouteGeofenceValidation() {
  const st = window.DOPEN_STATE;
  if (!st.dropoffCoords || typeof validateDropoffCoordsForZone !== 'function') {
    return { allowed: true };
  }

  let pickupZone = st.activeZone;
  if (st.pickupCoords && typeof findZoneForCoords === 'function') {
    const detectedPickup = findZoneForCoords(st.pickupCoords.lat, st.pickupCoords.lng, st.allZones);
    if (detectedPickup) {
      pickupZone = detectedPickup;
    } else if (typeof hasZonePolygon === 'function' && hasZonePolygon(st.activeZone?.polygon_coords)) {
      return {
        allowed: false,
        reason: `Titik jemput berada di luar kantong area layanan ${st.activeZone.zone_name}. Geser pin jemput ke dalam area pemukiman aktif.`
      };
    }
  }

  const dropCheck = validateDropoffCoordsForZone(
    st.dropoffCoords.lat,
    st.dropoffCoords.lng,
    pickupZone,
    st.allZones
  );
  if (!dropCheck.allowed) return dropCheck;

  for (let i = 0; i < extraStops.length; i++) {
    const s = extraStops[i];
    if (s && Number.isFinite(Number(s.lat)) && Number.isFinite(Number(s.lng))) {
      const stopCheck = validateDropoffCoordsForZone(Number(s.lat), Number(s.lng), pickupZone, st.allZones);
      if (!stopCheck.allowed) {
        return {
          allowed: false,
          reason: `Titik singgah ke-${i + 1} berada di luar area layanan: ${stopCheck.reason}`
        };
      }
    }
  }

  return dropCheck;
}

function resetCustomerDraft() {
  const st = window.DOPEN_STATE;
  st.dropoffCoords = null;
  st.distanceKm = 0;
  st.grossFare = 0;
  st.discount = 0;
  st.finalFare = 0;
  st.promoId = null;
  extraStops = [];
  foodCart = {};
  selectedMerchant = null;
  isOrderForOther = false;
  isServiceExpanded = false;
  selectedPaymentMethod = 'cash';
  lastTerrainInfo = { extraAmount: 0, matchedAreas: [] };
  if (typeof setPickupRadarPulse === 'function') setPickupRadarPulse(false);
  if (typeof resetMapRoute === 'function') resetMapRoute();
  toggleCustomerMapPicker(false);
  renderCustomerForm();
}

function getSavedPlaces() {
  try { return JSON.parse(localStorage.getItem('dopen_saved_places') || '[]'); }
  catch (e) { return []; }
}

async function saveCustomPlace(targetType) {
  const st = window.DOPEN_STATE;
  const coords = targetType === 'pickup' ? st.pickupCoords : st.dropoffCoords;
  if (!coords) return showDopenToast('Ketuk lokasi pada peta terlebih dahulu untuk menyimpannya!', 'error');

  const labelName = await showDopenPrompt('Beri Nama Lokasi', 'cth: Rumah Naikolan, Kios Mama, Kantor');
  if (!labelName) return;

  const list = getSavedPlaces();
  list.unshift({ name: labelName, lat: coords.lat, lng: coords.lng });
  localStorage.setItem('dopen_saved_places', JSON.stringify(list.slice(0, 8)));
  showDopenToast(`Lokasi "${labelName}" tersimpan!`);
  renderTransportAndCourierArea();
}

function applySavedPlace(targetType, idx) {
  const place = getSavedPlaces()[idx];
  if (!place) return;
  selectSearchedPlace(targetType, place.lat, place.lng, place.name);
}

async function checkOrderEligibility() {
  const st = window.DOPEN_STATE;
  await refreshProfile();
  const prof = st.profile;

  if (prof?.is_suspended) {
    const penaltyText = safeMoney(prof.pending_penalty_amount) > 0
      ? ` Kewajiban penyelesaian kerugian tercatat sebesar Rp ${safeMoney(prof.pending_penalty_amount).toLocaleString('id-ID')}.`
      : '';
    await showDopenAlert(
      'Akun Sementara Diblokir',
      `${prof.suspension_reason || 'Akun Anda sedang ditangguhkan sementara.'}${penaltyText} Silakan hubungi Admin Posko Dopen untuk klarifikasi agar blokir dapat dicabut.`,
      'Mengerti'
    );
    return false;
  }

  if (typeof getZoneCurfewStatus === 'function') {
    const status = getZoneCurfewStatus(st.activeZone);
    if (status.blocked) {
      await showDopenAlert(status.reason || 'Layanan Sementara Dihentikan', status.message, 'Saya Mengerti');
      return false;
    }
  }
  return true;
}

async function selectService(type) {
  if (!(await checkOrderEligibility())) return;
  window.DOPEN_STATE.selectedService = type;
  isServiceExpanded = true;
  selectedMerchant = null;
  productSearchQuery = '';
  foodCart = {};
  extraStops = [];
  selectedPaymentMethod = 'cash';

  toggleCustomerMapPicker(true, 'dropoff');
  if (typeof resetMapRoute === 'function' && window.DOPEN_STATE.dropoffCoords) calculateRouteAndFare();
  renderCustomerForm();
}

function getEnabledServicesMap(zone) {
  const defaults = {
    ojek_motor: true,
    mobil: true,
    kurir_barang: true,
    dopen_food: true,
    titip_belanja: true,
    isi_galon: true,
    air_tangki: false,
    tambal_ban: false,
    laundry: false,
    gunting_rambut: false
  };
  const raw = zone?.enabled_services;
  if (!raw || typeof raw !== 'object') return defaults;
  return { ...defaults, ...raw };
}

async function fetchUmkmProductsSafe(merchantId = null) {
  let rows = [];
  try {
    let q = window.sb
      .from('products')
      .select('*, merchant:merchants!merchant_id(id, shop_name, is_open, verification_status)')
      .eq('is_available', true);
    if (merchantId) q = q.eq('merchant_id', merchantId);
    const { data, error } = await q;
    if (!error && Array.isArray(data) && data.length > 0) rows = data;
  } catch (e) {}

  if (rows.length === 0) {
    try {
      let q2 = window.sb
        .from('merchant_products')
        .select('*, merchant:merchants!merchant_id(id, shop_name, is_open, verification_status)')
        .eq('is_available', true);
      if (merchantId) q2 = q2.eq('merchant_id', merchantId);
      const { data: d2, error: err2 } = await q2;
      if (!err2 && Array.isArray(d2)) rows = d2;
    } catch (e) {}
  }
  return rows;
}

async function renderCustomerForm() {
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');

  if (!isZoneAvailable || !st.activeZone) {
    if (typeof renderInactiveRegionGreetingCard === 'function') {
      await renderInactiveRegionGreetingCard(panel);
    } else {
      panel.innerHTML = `${renderEmbeddedUserStrip()}<div class="bg-blue-50 border-2 border-amber-400 rounded-2xl p-5 text-center space-y-2"><div class="text-base font-black text-dopen">Wilayah Belum Aktif</div><p class="text-sm text-slate-600">Layanan Dopen belum dibuka di lokasi Anda saat ini.</p></div>`;
    }
    return;
  }

  await Promise.all([
    typeof loadTerrainSurcharges === 'function' ? loadTerrainSurcharges(st.activeZone.id) : Promise.resolve(),
    loadCustomerZoneLandmarks(st.activeZone.id)
  ]);

  const suspendedBanner = st.profile?.is_suspended ? `
    <div class="bg-slate-900 text-amber-300 border-2 border-amber-400 rounded-2xl p-3.5 mb-3 text-xs shadow-sm animate-dopen-card">
      <div class="font-black mb-1">${DOPEN_ICONS.shield} AKUN DIBLOKIR SEMENTARA</div>
      <p class="leading-relaxed text-amber-100">${st.profile.suspension_reason || 'Akun Anda memerlukan klarifikasi dengan Admin Posko Dopen.'}</p>
      ${safeMoney(st.profile.pending_penalty_amount) > 0 ? `<div class="mt-1 font-extrabold text-amber-300">Tanggungan Klarifikasi: Rp ${safeMoney(st.profile.pending_penalty_amount).toLocaleString('id-ID')}</div>` : ''}
    </div>
  ` : '';

  const curfew = typeof getZoneCurfewStatus === 'function'
    ? getZoneCurfewStatus(st.activeZone)
    : { blocked: false, reason: '', message: '' };

  if (curfew.blocked) {
    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}
      ${suspendedBanner}
      <div class="bg-amber-50 border-2 border-amber-400 rounded-3xl p-5 text-center space-y-2.5 shadow-md animate-dopen-card">
        <div class="w-12 h-12 rounded-2xl bg-slate-900 text-amber-300 flex items-center justify-center mx-auto font-black">${DOPEN_ICONS.shield}</div>
        <div class="text-xs font-black uppercase tracking-wider text-amber-800">${curfew.reason}</div>
        <div class="text-base font-black text-slate-900">Layanan Dopen Sementara Nonaktif</div>
        <p class="text-xs text-slate-700 leading-relaxed">${curfew.message}</p>
        <button onclick="renderCustomerForm()" class="mt-2 px-4 py-2 rounded-xl bg-dopen text-white text-xs font-extrabold border border-amber-400">Periksa Status Kembali</button>
      </div>
    `;
    return;
  }

  const allCatalogServices = [
    { id: 'ojek_motor', icon: DOPEN_ICONS.motor3d, title: 'Motor', desc: 'Cepat & hemat', defaultActive: true },
    { id: 'mobil', icon: DOPEN_ICONS.mobil3d, title: 'Mobil', desc: 'Nyaman ber-AC', defaultActive: true },
    { id: 'kurir_barang', icon: DOPEN_ICONS.kurir3d, title: 'Angkut Barang', desc: 'Paket & material', defaultActive: true },
    { id: 'dopen_food', icon: DOPEN_ICONS.umkm3d, title: 'UMKM', desc: 'Belanja lokal', defaultActive: true },
    { id: 'titip_belanja', icon: DOPEN_ICONS.titip3d, title: 'Titip Belanja', desc: 'Jasa ke pasar', defaultActive: true },
    { id: 'isi_galon', icon: DOPEN_ICONS.galon3d, title: 'Galon PP', desc: 'Isi ulang air', defaultActive: true },
    { id: 'air_tangki', icon: DOPEN_ICONS.airTangki3d, title: 'Air Tangki', desc: 'Air bersih 5000L', defaultActive: false },
    { id: 'tambal_ban', icon: DOPEN_ICONS.tambalBan3d, title: 'Tambal Ban', desc: 'Panggilan darurat', defaultActive: false },
    { id: 'laundry', icon: DOPEN_ICONS.laundry3d, title: 'Laundry', desc: 'Cuci antar-jemput', defaultActive: false },
    { id: 'gunting_rambut', icon: DOPEN_ICONS.barber3d, title: 'Gunting Rambut', desc: 'Barber ke rumah', defaultActive: false }
  ];

  const zoneFlags = getEnabledServicesMap(st.activeZone);
  const activeServices = allCatalogServices.filter(s => Boolean(zoneFlags[s.id]));
  const inactiveCatalog = allCatalogServices.filter(s => !Boolean(zoneFlags[s.id]));

  const upcomingServices = [
    ...inactiveCatalog.map(ic => ({ icon: ic.icon, title: ic.title, desc: ic.desc })),
    { icon: DOPEN_ICONS.ticket3d, title: 'Tiketing', desc: 'Kapal & Travel' },
    { icon: DOPEN_ICONS.hotel3d, title: 'Hotel', desc: 'Booking kamar' },
    { icon: DOPEN_ICONS.hotel3d, title: 'Penginapan', desc: 'Homestay harian' },
    { icon: DOPEN_ICONS.hotel3d, title: 'Kos-Kosan', desc: 'Sewa bulanan' },
    { icon: DOPEN_ICONS.wisata3d, title: 'Wisata', desc: 'Paket tour NTT' }
  ];

  if (!isServiceExpanded) {
    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}
      ${suspendedBanner}

      <div class="text-xs font-extrabold text-slate-700 mb-2">Layanan Utama Dopen (${st.activeZone.zone_name})</div>
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mb-4">
        ${activeServices.map(s => `
          <button onclick="selectService('${s.id}')" class="p-3.5 rounded-2xl flex flex-col items-center justify-center text-center menu-emboss text-slate-700">
            ${s.icon}
            <div class="text-xs font-extrabold mt-1.5 leading-tight">${s.title}</div>
            <div class="text-[10px] font-medium text-slate-500 mt-0.5 leading-tight">${s.desc}</div>
          </button>
        `).join('')}
      </div>

      <div class="mb-4">
        <div class="flex justify-between items-center mb-2">
          <span class="text-xs font-extrabold text-dopen">Promo &amp; Sorotan Mitra UMKM</span>
          <span class="text-[10px] font-bold text-slate-400">Geser →</span>
        </div>
        <div id="homePromoCarousel" class="min-h-[88px]"></div>
      </div>

      <div class="text-xs font-extrabold text-slate-500 mb-2">Segera Hadir di Dopen</div>
      <div class="grid grid-cols-3 gap-2">
        ${upcomingServices.map(u => `
          <button type="button" onclick="showDopenAlert('${u.title}', 'Layanan ${u.title} (${u.desc}) sedang dalam tahap persiapan dan segera hadir di Dopen!')" class="p-2.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col items-center text-center opacity-90 hover:opacity-100 transition">
            ${u.icon}
            <div class="text-[11px] font-extrabold text-slate-700 mt-1 leading-tight">${u.title}</div>
            <div class="text-[9px] text-slate-400 mt-0.5 leading-tight">${u.desc}</div>
          </button>
        `).join('')}
      </div>
    `;

    if (typeof setDopenLoading === 'function') setDopenLoading(true);
    try {
      const [{ data: promos }, { data: featuredShops }] = await Promise.all([
        window.sb.from('promos').select('*').eq('is_active', true).limit(4),
        window.sb.from('merchants').select('*').eq('is_open', true).limit(8)
      ]);

      const cityPromos = (promos || []).filter(p => !p.zone_id || p.zone_id === st.activeZone.id);
      const cityShops = (featuredShops || []).filter(s =>
        (!s.zone_id || s.zone_id === st.activeZone.id) &&
        (!s.verification_status || s.verification_status === 'verified')
      );

      const carouselEl = document.getElementById('homePromoCarousel');
      if (carouselEl) {
        const promoSlides = cityPromos.map(p => `
          <div onclick="switchTab('wallet')" class="min-w-[240px] bg-dopen-hero text-white p-3.5 rounded-2xl border-2 border-amber-400 shadow-md shrink-0 cursor-pointer flex flex-col justify-between animate-dopen-card">
            <div>
              <span class="px-2 py-0.5 rounded bg-amber-400 text-slate-900 font-black text-[9px] uppercase">VOUCHER PROMO</span>
              <div class="font-black text-base text-amber-300 mt-1.5 tracking-wide">${p.code}</div>
              <p class="text-[11px] text-blue-100 line-clamp-2 mt-0.5">${p.description}</p>
            </div>
            <div class="text-[10px] font-extrabold text-amber-200 mt-2">Pakai di menu perjalanan →</div>
          </div>
        `).join('');

        const umkmAdSlides = cityShops.map(s => `
          <div onclick="selectService('dopen_food'); setTimeout(() => openMerchantShop('${s.id}'), 250);" class="min-w-[240px] bg-gradient-to-br from-amber-50 to-blue-50 p-3.5 rounded-2xl border-2 border-amber-400 shadow-md shrink-0 cursor-pointer flex flex-col justify-between animate-dopen-card">
            <div>
              <span class="px-2 py-0.5 rounded ${s.is_featured_ad ? 'bg-amber-400 text-slate-900 font-black' : 'bg-dopen text-white font-extrabold'} text-[9px] uppercase">${s.is_featured_ad ? 'IKLAN SPONSOR UMKM' : 'MITRA UMKM PILIHAN'}</span>
              <div class="font-extrabold text-sm text-slate-900 mt-1.5 truncate">${s.shop_name}</div>
              <p class="text-[11px] text-slate-600 truncate mt-0.5">${s.category} • ${s.address || 'Mitra Terverifikasi'}</p>
            </div>
            <div class="text-[10px] font-extrabold text-dopen mt-2">Kunjungi Etalase Toko →</div>
          </div>
        `).join('');

        const fallbackSlide = (!promoSlides && !umkmAdSlides) ? `
          <div class="min-w-[260px] bg-dopen-hero text-white p-3.5 rounded-2xl border-2 border-amber-400 shadow-md shrink-0 animate-dopen-card">
            <span class="px-2 py-0.5 rounded bg-amber-400 text-slate-900 font-black text-[9px] uppercase">SLOT IKLAN UMKM</span>
            <div class="font-extrabold text-sm mt-1.5">Promosikan Usaha Anda di Dopen!</div>
            <p class="text-[11px] text-blue-100 mt-0.5">Jangkau ribuan pelanggan lokal setiap hari.</p>
          </div>
        ` : '';

        carouselEl.innerHTML = `<div class="flex gap-2.5 overflow-x-auto pb-2">${promoSlides}${umkmAdSlides}${fallbackSlide}</div>`;
      }
    } finally {
      if (typeof setDopenLoading === 'function') setDopenLoading(false);
    }
    return;
  }

  panel.innerHTML = `
    <div class="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-slate-200/80 animate-dopen-card">
      <div class="flex items-center gap-1.5 overflow-x-auto">
        ${activeServices.map(s => `
          <button onclick="selectService('${s.id}')" class="px-2.5 py-1.5 rounded-xl flex items-center gap-1 shrink-0 border transition ${st.selectedService === s.id ? 'bg-dopen text-white border-amber-400 shadow-sm' : 'bg-white/90 text-slate-700 border-slate-200'}">
            <span class="text-[11px] font-extrabold">${s.title}</span>
          </button>
        `).join('')}
      </div>
      <button onclick="resetCustomerDraft()" class="px-2.5 py-1.5 rounded-xl bg-slate-800 text-white text-[10px] font-extrabold shrink-0">
        ✕ Menu
      </button>
    </div>
    <div id="serviceDynamicArea"></div>
  `;

  if (st.selectedService === 'dopen_food') await renderDopenUmkmCatalog();
  else if (st.selectedService === 'titip_belanja') renderTitipBelanjaForm();
  else if (st.selectedService === 'isi_galon') renderDopenGalonForm();
  else renderTransportAndCourierArea();
}

function renderModernPaymentSelector(onChangeCallback = 'renderTransportAndCourierArea', opts = {}) {
  const forceNonCash = Boolean(opts.forceNonCash);
  const maxCod = safeMoney(opts.maxCodAmount || 75000);
  if (forceNonCash) selectedPaymentMethod = 'wallet_qr';

  return `
    <div class="mt-2.5">
      <div class="text-[11px] font-extrabold text-slate-700 mb-1">Metode Pembayaran:</div>
      <div class="grid grid-cols-2 gap-2">
        ${forceNonCash ? `
          <div class="p-2 rounded-xl border-2 border-slate-200 bg-slate-100 text-slate-400 text-left opacity-75 cursor-not-allowed">
            <div class="font-extrabold text-xs">🔒 Tunai (Terkunci)</div>
            <div class="text-[9px]">Maks COD Rp ${maxCod.toLocaleString('id-ID')}</div>
          </div>
        ` : `
          <button type="button" onclick="selectedPaymentMethod='cash'; ${onChangeCallback}();" class="p-2 rounded-xl border-2 text-left transition ${selectedPaymentMethod === 'cash' ? 'bg-blue-50/95 border-amber-400 text-dopen shadow-sm' : 'bg-white/90 border-slate-200 text-slate-600'}">
            <div class="font-extrabold text-xs">Tunai (Cash)</div>
            <div class="text-[9px] text-slate-500">Bayar langsung</div>
          </button>
        `}
        <button type="button" onclick="selectedPaymentMethod='wallet_qr'; ${onChangeCallback}();" class="p-2 rounded-xl border-2 text-left transition ${selectedPaymentMethod === 'wallet_qr' ? 'bg-blue-50/95 border-amber-400 text-dopen shadow-sm' : 'bg-white/90 border-slate-200 text-slate-600'}">
          <div class="font-extrabold text-xs">Dopen Pay QR</div>
          <div class="text-[9px] text-slate-500">Potong saldo otomatis</div>
        </button>
      </div>
      ${forceNonCash ? `
        <div class="mt-1.5 p-2 rounded-xl bg-amber-50 border border-amber-300 text-[10px] text-amber-900 font-bold leading-snug">
          ${DOPEN_ICONS.shield} Pesanan UMKM di atas Rp ${maxCod.toLocaleString('id-ID')} wajib menggunakan <strong>Dopen Pay QR</strong> demi keamanan transaksi bersama.
        </div>
      ` : ''}
    </div>
  `;
}

function addExtraStop() {
  if (extraStops.length >= 3) return showDopenToast('Maksimal 3 titik singgah.', 'error');
  extraStops.push({ address: '', lat: null, lng: null });
  renderTransportAndCourierArea();
}

async function removeExtraStop(idx) {
  extraStops.splice(idx, 1);
  if (window.DOPEN_STATE.dropoffCoords) await calculateRouteAndFare();
  else renderTransportAndCourierArea();
}

function updateExtraStopText(idx, val) { if (extraStops[idx]) extraStops[idx].address = val; }

function pickStopOnMap(idx) {
  mapClickMode = 'stop';
  activeStopMapIndex = idx;
  showDopenToast(`Ketuk titik singgah ke-${idx + 1} pada peta!`);
}

async function setStopCoordsFromMap(idx, name, lat, lng) {
  if (!extraStops[idx]) extraStops[idx] = { address: name, lat, lng };
  else { extraStops[idx].address = name; extraStops[idx].lat = lat; extraStops[idx].lng = lng; }
  if (window.DOPEN_STATE.dropoffCoords) await calculateRouteAndFare();
  else renderTransportAndCourierArea();
}

function getFleetFareMultiplier() {
  const svc = window.DOPEN_STATE.selectedService;
  if (svc === 'mobil') {
    if (selectedCarSubtype === 'mobil_sedang') return 1.15;
    if (selectedCarSubtype === 'mobil_besar') return 1.4;
    return 1;
  }
  if (svc === 'kurir_barang') {
    if (selectedCargoSubtype === 'pick_up') return 2.2;
    if (selectedCargoSubtype === 'dump_truck') return 4.0;
    return 1;
  }
  return 1;
}

function computeRouteTerrainInfo(baseAdjustedFare) {
  const st = window.DOPEN_STATE;
  const pts = [
    st.pickupCoords,
    st.dropoffCoords,
    ...extraStops.filter(s => s && s.lat && s.lng)
  ];
  if (typeof evaluateTerrainSurcharge === 'function') {
    return evaluateTerrainSurcharge(baseAdjustedFare, pts, st.activeZone?.id || null);
  }
  return { extraAmount: 0, matchedAreas: [] };
}

function renderTransportAndCourierArea() {
  const st = window.DOPEN_STATE;
  const validStopsCount = extraStops.filter(s => s && (s.address.trim().length > 0 || (s.lat && s.lng))).length;
  const isDetour = safeMoney(st.detourKm) > 0.5;
  const extraStopFee = (validStopsCount > 0 && isDetour) ? (validStopsCount * 2500) : 0;

  const baseGross = safeMoney(st.grossFare);
  const discountVal = safeMoney(st.discount);
  const mult = getFleetFareMultiplier();
  const adjustedGross = Math.round((baseGross * mult) / 500) * 500;
  const terrain = computeRouteTerrainInfo(adjustedGross);
  lastTerrainInfo = terrain;

  const totalWithStops = Math.max(0, adjustedGross + terrain.extraAmount - discountVal) + extraStopFee;
  const savedPlaces = getSavedPlaces();

  const isStage2Complete = Boolean(st.dropoffCoords && safeMoney(st.distanceKm) > 0);
  const geoCheck = isStage2Complete ? evaluateRouteGeofenceValidation() : { allowed: true };

  const carOptions = [
    { id: 'mobil_kecil', title: 'Mobil Kecil', desc: '1-4 Penumpang', price: Math.round((baseGross * 1.0) / 500) * 500 },
    { id: 'mobil_sedang', title: 'Mobil Sedang', desc: '5-7 Penumpang', price: Math.round((baseGross * 1.15) / 500) * 500 },
    { id: 'mobil_besar', title: 'Mobil Besar', desc: 'Minibus / Grup', price: Math.round((baseGross * 1.4) / 500) * 500 }
  ];

  const cargoOptions = [
    { id: 'motor_kurir', title: 'Motor Kurir', desc: 'Paket ringan' },
    { id: 'pick_up', title: 'Pick Up', desc: 'Pindahan/Semen' },
    { id: 'dump_truck', title: 'Dump Truck', desc: 'Pasir/Proyek' }
  ];

  const micSvg = `<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>`;

  document.getElementById('serviceDynamicArea').innerHTML = `
    <div class="space-y-2 mb-2.5 relative animate-dopen-card">
      <!-- INPUT JEMPUT + TOMBOL SUARA MIC + SIMPAN -->
      <div class="flex gap-1.5 items-center">
        <span class="w-6 h-6 rounded-full bg-dopen text-white border border-amber-400 text-[11px] font-black flex items-center justify-center shrink-0">J</span>
        <div class="relative flex-1">
          <input id="pickupText" onfocus="mapClickMode='pickup'" oninput="handleCustomerLocationInput(this.value, 'pickup')" type="text" placeholder="Ketik, sebut suara, atau ketuk peta..." class="w-full pl-3 pr-9 py-2 bg-white/95 border border-slate-300 focus:border-amber-500 rounded-xl text-xs font-semibold focus:outline-none" />
          <button id="btnVoicePickup" type="button" onclick="startVoiceLocationSearch('pickup')" title="Sebutkan lokasi jemput pakai suara" class="absolute right-1 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg bg-blue-50 hover:bg-blue-100 text-dopen flex items-center justify-center transition active:scale-90">
            ${micSvg}
          </button>
        </div>
        <button type="button" onclick="saveCustomPlace('pickup')" title="Simpan lokasi jemput" class="text-[10px] bg-amber-100 text-amber-900 px-2 py-2 rounded-xl font-extrabold shrink-0">★</button>
      </div>

      ${extraStops.map((stopObj, idx) => `
        <div class="flex gap-1.5 items-center pl-2">
          <span class="w-5 h-5 rounded-full bg-amber-400 text-slate-900 text-[10px] font-black flex items-center justify-center shrink-0">${idx + 1}</span>
          <input type="text" value="${stopObj.address || ''}" onfocus="pickStopOnMap(${idx})" oninput="updateExtraStopText(${idx}, this.value)" placeholder="Singgah ke-${idx + 1}..." class="w-full px-2.5 py-1.5 border border-amber-400 bg-amber-50/90 rounded-xl text-xs font-semibold focus:outline-none" />
          <button type="button" onclick="pickStopOnMap(${idx})" class="text-[10px] bg-blue-100 text-dopen px-2 py-1.5 rounded-lg font-extrabold shrink-0">Peta</button>
          <button type="button" onclick="removeExtraStop(${idx})" class="w-6 h-7 rounded-lg bg-slate-200 text-slate-700 font-bold text-xs shrink-0">✕</button>
        </div>
      `).join('')}

      <!-- INPUT TUJUAN + TOMBOL SUARA MIC + PILIH PETA / SIMPAN -->
      <div class="flex gap-1.5 items-center">
        <span class="w-6 h-6 rounded-full bg-white text-dopen border-2 border-amber-500 text-[11px] font-black flex items-center justify-center shrink-0">T</span>
        <div class="relative flex-1">
          <input id="dropoffText" onfocus="mapClickMode='dropoff'" oninput="handleCustomerLocationInput(this.value, 'dropoff')" type="text" placeholder="Mau ke mana? Ketik atau tekan 🎤..." class="w-full pl-3 pr-9 py-2 bg-white/95 border border-slate-300 focus:border-amber-500 rounded-xl text-xs font-semibold focus:outline-none" />
          <button id="btnVoiceDropoff" type="button" onclick="startVoiceLocationSearch('dropoff')" title="Sebutkan tujuan pakai suara" class="absolute right-1 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg bg-blue-50 hover:bg-blue-100 text-dopen flex items-center justify-center transition active:scale-90">
            ${micSvg}
          </button>
        </div>
        ${st.dropoffCoords
          ? `<button type="button" onclick="saveCustomPlace('dropoff')" title="Simpan nama tujuan ini" class="text-[10px] bg-amber-100 text-amber-900 px-2 py-2 rounded-xl font-extrabold shrink-0">+ Namai</button>`
          : `<button type="button" onclick="activateManualMapPin('dropoff')" title="Tandai langsung di peta" class="text-[10px] bg-blue-100 text-dopen px-2 py-2 rounded-xl font-extrabold shrink-0">📍 Peta</button>`}
      </div>

      <!-- DAFTAR SARAN (PATOKAN LOKAL + PETA GLOBAL + FALLBACK TANDAI PETA) -->
      <div id="addressSuggestions" class="hidden bg-white border-2 border-amber-400 rounded-xl shadow-lg max-h-52 overflow-y-auto z-30"></div>

      <!-- TOMBOL CEPAT PATOKAN LOKAL BERGAMBAR (RAMAH PELANGGAN TANPA KETIK) -->
      ${cachedZoneLandmarks.length > 0 ? `
        <div class="space-y-1 pt-0.5">
          <div class="text-[10px] font-extrabold text-slate-600">Pilih Cepat Tujuan (${st.activeZone?.zone_name}):</div>
          <div class="flex gap-1.5 overflow-x-auto pb-1">
            ${cachedZoneLandmarks.map((lm, i) => `
              <button type="button" onclick="pickLocalLandmark('dropoff', ${i})" class="px-2.5 py-1.5 rounded-xl bg-white/95 hover:bg-blue-50 text-slate-800 border-2 border-blue-200 hover:border-amber-400 text-[11px] font-extrabold shrink-0 flex items-center gap-1 shadow-sm transition active:scale-95">
                <span>${CUST_LANDMARK_ICONS[lm.category] || '📍'}</span>
                <span>${escCustHtml(lm.name)}</span>
              </button>
            `).join('')}
          </div>
        </div>
      ` : ''}

      ${savedPlaces.length > 0 ? `
        <div class="flex gap-1.5 overflow-x-auto py-0.5">
          ${savedPlaces.map((pl, i) => `<button type="button" onclick="applySavedPlace('dropoff', ${i})" class="px-2.5 py-1 rounded-full bg-amber-50/95 text-amber-900 border border-amber-300 text-[10px] font-extrabold shrink-0">★ ${escCustHtml(pl.name)}</button>`).join('')}
        </div>
      ` : ''}

      <div class="flex flex-wrap gap-1.5 pt-0.5">
        <button type="button" onclick="isOrderForOther=false; renderTransportAndCourierArea();" class="px-2.5 py-1 rounded-xl text-[11px] font-extrabold border transition ${!isOrderForOther ? 'bg-dopen text-white border-amber-400' : 'bg-white/90 text-slate-700 border-slate-200'}">
          Untuk Sendiri
        </button>
        <button type="button" onclick="isOrderForOther=true; renderTransportAndCourierArea();" class="px-2.5 py-1 rounded-xl text-[11px] font-extrabold border transition ${isOrderForOther ? 'bg-dopen text-white border-amber-400' : 'bg-white/90 text-slate-700 border-slate-200'}">
          Untuk Orang Lain
        </button>
        ${(st.selectedService === 'ojek_motor' || st.selectedService === 'mobil') && extraStops.length < 3 ? `
          <button type="button" onclick="addExtraStop()" class="px-2.5 py-1 rounded-xl text-[11px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300">
            + Titik Singgah
          </button>
        ` : ''}
      </div>

      ${isOrderForOther ? `
        <div class="grid grid-cols-2 gap-2 bg-amber-50/95 p-2 rounded-xl border border-amber-300 animate-dopen-card">
          <input id="passengerNameInput" type="text" placeholder="Nama Penumpang..." class="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold" />
          <input id="passengerPhoneInput" type="tel" placeholder="No. WA Penumpang..." class="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold" />
        </div>
      ` : ''}
    </div>

    ${st.selectedService === 'kurir_barang' ? `
      <div class="space-y-2 mb-2.5 animate-dopen-card">
        <div class="grid grid-cols-3 gap-1.5">
          ${cargoOptions.map(cg => `
            <button type="button" onclick="selectedCargoSubtype='${cg.id}'; renderTransportAndCourierArea();" class="p-2 rounded-xl border-2 text-center transition ${selectedCargoSubtype === cg.id ? 'bg-blue-50 border-amber-400 shadow-sm' : 'bg-white/90 border-slate-200'}">
              <div class="font-extrabold text-[11px] ${selectedCargoSubtype === cg.id ? 'text-dopen' : 'text-slate-800'}">${cg.title}</div>
              <div class="text-[9px] text-slate-500">${cg.desc}</div>
            </button>
          `).join('')}
        </div>
        <input id="itemDescInput" type="text" placeholder="Rincian barang / material..." class="w-full px-3 py-2 bg-white/95 border border-slate-200 rounded-xl text-xs" />
        <div class="grid grid-cols-2 gap-2">
          <input id="recipientNameInput" type="text" placeholder="Nama Penerima" class="w-full px-3 py-1.5 bg-white/95 border border-slate-200 rounded-xl text-xs" />
          <input id="recipientPhoneInput" type="tel" placeholder="No. HP Penerima" class="w-full px-3 py-1.5 bg-white/95 border border-slate-200 rounded-xl text-xs" />
        </div>
      </div>
    ` : ''}

    ${!isStage2Complete ? `
      <div class="bg-blue-50/90 border border-amber-300 rounded-xl p-2.5 text-center text-[11px] font-bold text-dopen">
        Tekan <strong>🎤 Suara</strong>, pilih <strong>Patokan Cepat</strong>, atau ketuk langsung pada peta untuk menentukan tujuan
      </div>
    ` : `
      <div id="fareSummaryBox" class="bg-white/95 backdrop-blur-md border-2 ${geoCheck.allowed ? 'border-amber-400' : 'border-red-500'} rounded-2xl p-3 text-xs shadow-xl space-y-2 animate-dopen-card">
        ${!geoCheck.allowed ? `
          <div class="p-2.5 rounded-xl bg-red-50 border-2 border-red-400 text-red-800 text-[11px] font-bold leading-snug">
            ⛔ <strong>Area Tujuan Tidak Terjangkau:</strong> ${geoCheck.reason}
          </div>
        ` : geoCheck.crossZone ? `
          <div class="p-2 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 text-[10px] font-extrabold">
            ✓ Rute Lintas Wilayah Terbuka (${st.activeZone?.zone_name} → ${geoCheck.targetZone?.zone_name})
          </div>
        ` : geoCheck.pocketName ? `
          <div class="p-1.5 px-2.5 rounded-xl bg-blue-50 border border-blue-200 text-dopen text-[10px] font-bold">
            📍 Tujuan di Kantong Zona: <strong>${geoCheck.pocketName}</strong>
          </div>
        ` : ''}

        ${st.selectedService === 'mobil' ? `
          <div>
            <div class="text-[11px] font-extrabold text-dopen mb-1.5">Pilih Jenis Mobil &amp; Tarif (${safeMoney(st.distanceKm)} km):</div>
            <div class="grid grid-cols-3 gap-1.5">
              ${carOptions.map(c => `
                <button type="button" onclick="selectedCarSubtype='${c.id}'; renderTransportAndCourierArea();" class="p-2 rounded-xl border-2 text-center transition ${selectedCarSubtype === c.id ? 'bg-blue-50 border-amber-400 shadow-sm' : 'bg-white border-slate-200'}">
                  <div class="font-extrabold text-[11px] ${selectedCarSubtype === c.id ? 'text-dopen' : 'text-slate-800'}">${c.title}</div>
                  <div class="text-[9px] text-slate-500">${c.desc}</div>
                  <div class="text-[10px] font-black text-dopen mt-1">Rp ${c.price.toLocaleString('id-ID')}</div>
                </button>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <div class="space-y-1 pt-1">
          <div class="flex justify-between"><span class="text-slate-600">Total Jarak Rute</span><strong id="distDisplay">${safeMoney(st.distanceKm)} km</strong></div>
          <div class="flex justify-between"><span class="text-slate-600">Tarif Armada</span><span id="grossFareDisplay">Rp ${adjustedGross.toLocaleString('id-ID')}</span></div>
          ${terrain.extraAmount > 0 ? `<div class="flex justify-between text-amber-800 font-bold"><span>Medan (${terrain.matchedAreas.join(', ')})</span><strong>+ Rp ${terrain.extraAmount.toLocaleString('id-ID')}</strong></div>` : ''}
          ${validStopsCount > 0 ? `<div class="flex justify-between ${extraStopFee === 0 ? 'text-dopen font-bold' : 'text-slate-700'}"><span>Singgah (${validStopsCount} titik • ${extraStopFee === 0 ? 'Searah' : 'Memutar'})</span><strong>${extraStopFee === 0 ? 'GRATIS (Rp 0)' : '+ Rp ' + extraStopFee.toLocaleString('id-ID')}</strong></div>` : ''}
          <div class="flex justify-between text-amber-700 font-semibold"><span>Diskon Promo</span><span id="discountDisplay">- Rp ${discountVal.toLocaleString('id-ID')}</span></div>
          <div class="flex justify-between text-base font-black text-dopen border-t border-blue-200 pt-1.5"><span>Total Bayar</span><span id="finalFareDisplay">Rp ${totalWithStops.toLocaleString('id-ID')}</span></div>
        </div>

        <input id="customerLandmarkNote" type="text" placeholder="Patokan jemput/rumah (opsional, cth: Depan Kios, Pagar Biru)..." class="w-full px-2.5 py-1.5 border border-slate-200 rounded-xl text-xs bg-slate-50 font-semibold" />

        <div class="flex gap-1.5"><input id="promoInput" type="text" placeholder="Kode promo..." class="w-full px-2.5 py-1.5 border border-slate-200 rounded-xl text-xs uppercase bg-white font-bold" /><button onclick="applyPromoCode()" class="bg-slate-800 text-white text-xs px-3 py-1.5 rounded-xl font-bold">Pakai</button></div>
        <p id="promoMsg" class="hidden"></p>
        ${renderModernPaymentSelector('renderTransportAndCourierArea')}

        <div class="grid grid-cols-3 gap-2 pt-1.5">
          <button type="button" onclick="resetCustomerDraft()" class="col-span-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold py-3 rounded-xl border border-slate-300 text-xs transition">
            Batal
          </button>
          <button type="button" ${geoCheck.allowed ? '' : 'disabled'} onclick="submitOrder()" class="col-span-2 font-extrabold py-3 rounded-xl text-xs transition ${geoCheck.allowed ? 'bg-dopen hover:bg-blue-700 text-white border-2 border-amber-400 shadow-md' : 'bg-slate-300 text-slate-500 border border-slate-300 cursor-not-allowed'}">
            ${geoCheck.allowed ? 'Pesan Sekarang' : 'Geser Pin Tujuan'}
          </button>
        </div>
      </div>
    `}
  `;
  syncAddressInputs();
}

function renderTitipBelanjaForm() {
  const st = window.DOPEN_STATE;
  const deliveryFee = safeMoney(st.activeZone?.min_fare_bike || 8000);
  const maxCod = Math.min(100000, safeMoney(st.activeZone?.merchant_cod_max_amount ?? 75000));

  document.getElementById('serviceDynamicArea').innerHTML = `
    <div class="space-y-2 mb-2.5 text-xs animate-dopen-card">
      <div class="font-extrabold text-dopen">Titip Belanja Pasar &amp; Kios</div>
      <input id="titipMarketName" oninput="checkTitipStage2Ready()" type="text" placeholder="Nama Pasar / Kios (cth: Pasar Oebobo)..." class="w-full px-3 py-2 bg-white/95 border border-slate-300 rounded-xl font-semibold" />
      <textarea id="titipListInput" oninput="checkTitipStage2Ready()" rows="2" placeholder="Daftar belanjaan (cth: Kangkung 2 ikat, Tomat 1 tumpuk)..." class="w-full px-3 py-2 bg-white/95 border border-slate-300 rounded-xl"></textarea>
      <input id="titipBudgetInput" oninput="checkTitipStage2Ready()" type="number" placeholder="Perkiraan total belanja Rp (maks. tunai Rp ${maxCod.toLocaleString('id-ID')})" class="w-full px-3 py-2 bg-white/95 border border-slate-300 rounded-xl font-semibold" />
    </div>

    <div id="titipStage3Box" class="hidden bg-white/95 backdrop-blur-md border-2 border-amber-400 rounded-2xl p-3 text-xs space-y-1 shadow-xl animate-dopen-card">
      <div class="flex justify-between"><span class="text-slate-600">Ongkir Jasa Belanja</span><strong>Rp ${deliveryFee.toLocaleString('id-ID')}</strong></div>
      <div class="flex justify-between"><span class="text-slate-600">Est. Talangan Belanja</span><strong id="titipEstBudgetText">Rp 0</strong></div>
      <div class="flex justify-between text-base font-black text-dopen border-t border-blue-200 pt-1.5"><span>Total Bayar</span><span id="titipGrandTotalText">Rp ${deliveryFee.toLocaleString('id-ID')}</span></div>
      <div class="grid grid-cols-3 gap-2 pt-2">
        <button type="button" onclick="resetCustomerDraft()" class="col-span-1 bg-slate-100 text-slate-700 font-extrabold py-2.5 rounded-xl border border-slate-300">Batal</button>
        <button type="button" onclick="submitTitipBelanjaOrder()" class="col-span-2 bg-dopen text-white font-extrabold py-2.5 rounded-xl border-2 border-amber-400 shadow">Pesan Sekarang</button>
      </div>
    </div>
  `;
}

function checkTitipStage2Ready() {
  const st = window.DOPEN_STATE;
  const market = document.getElementById('titipMarketName')?.value.trim();
  const list = document.getElementById('titipListInput')?.value.trim();
  const budget = safeMoney(document.getElementById('titipBudgetInput')?.value);
  const box = document.getElementById('titipStage3Box');
  if (!box) return;

  if (market && list) {
    box.classList.remove('hidden');
    const deliveryFee = safeMoney(st.activeZone?.min_fare_bike || 8000);
    document.getElementById('titipEstBudgetText').innerText = `Rp ${budget.toLocaleString('id-ID')}`;
    document.getElementById('titipGrandTotalText').innerText = `Rp ${(deliveryFee + budget).toLocaleString('id-ID')}`;
  } else {
    box.classList.add('hidden');
  }
}

async function submitTitipBelanjaOrder() {
  if (!(await checkOrderEligibility())) return;
  const st = window.DOPEN_STATE;
  const marketName = document.getElementById('titipMarketName').value.trim();
  const listText = document.getElementById('titipListInput').value.trim();
  const budget = safeMoney(document.getElementById('titipBudgetInput').value);
  const maxCod = Math.min(100000, safeMoney(st.activeZone?.merchant_cod_max_amount ?? 75000));
  if (!marketName || !listText) return showDopenToast('Nama pasar dan daftar belanjaan wajib diisi!', 'error');
  if (budget > maxCod) return showDopenToast(`Maksimal titip belanja tunai Rp ${maxCod.toLocaleString('id-ID')}.`, 'error');

  const deliveryFee = safeMoney(st.activeZone?.min_fare_bike || 8000);
  const commPct = safeMoney(st.activeZone?.commission_pct || 15);
  const platformFee = Math.round((deliveryFee * commPct) / 100);

  const { data, error } = await window.sb.from('orders').insert([{
    order_code: 'DPN-B' + Date.now().toString().slice(-5), customer_id: st.user.id, zone_id: st.activeZone.id,
    service_type: 'titip_belanja', pickup_address: `Belanja di ${marketName}`, pickup_lat: st.pickupCoords.lat, pickup_lng: st.pickupCoords.lng,
    dropoff_address: 'Antar ke Lokasi Pembeli', dropoff_lat: st.pickupCoords.lat, dropoff_lng: st.pickupCoords.lng,
    stops_info: `${listText} (Est: Rp ${budget.toLocaleString('id-ID')})`,
    item_description: `${listText} (Est: Rp ${budget.toLocaleString('id-ID')})`, distance_km: 1.5, shopping_budget: budget,
    gross_fare: deliveryFee, final_fare: deliveryFee + budget, platform_fee: platformFee, driver_net_income: deliveryFee - platformFee,
    payment_method: 'cash', payment_status: 'unpaid', status: 'searching'
  }]).select().single();

  if (error) showDopenAlert('Gagal Memesan', error.message);
  else { st.activeOrder = data; renderCustomerActiveOrder(); }
}

function updateGallonQty(delta) {
  gallonQty = Math.min(3, Math.max(1, gallonQty + delta));
  renderDopenGalonForm();
}

function renderDopenGalonForm() {
  const st = window.DOPEN_STATE;
  const basePpDelivery = Math.max(10000, safeMoney(st.activeZone?.min_fare_bike || 8000) + 2000);
  const totalDeliveryFee = basePpDelivery + ((gallonQty - 1) * 2500);
  const refillEstimate = gallonQty * 6000;
  const grandTotal = totalDeliveryFee + refillEstimate;

  document.getElementById('serviceDynamicArea').innerHTML = `
    <div class="space-y-2.5 mb-2.5 text-xs animate-dopen-card">
      <div class="bg-white/95 p-2.5 rounded-xl border border-slate-200 flex justify-between items-center">
        <span class="font-bold text-slate-800">Jumlah Galon Kosong</span>
        <div class="flex items-center gap-3">
          <button onclick="updateGallonQty(-1)" class="w-7 h-7 rounded-lg bg-slate-200 font-black">-</button>
          <span class="font-black text-base text-dopen">${gallonQty}</span>
          <button onclick="updateGallonQty(1)" class="w-7 h-7 rounded-lg bg-dopen text-white font-black border border-amber-400">+</button>
        </div>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <button onclick="gallonDepotMode='nearest'; renderDopenGalonForm();" class="p-2 rounded-xl border-2 text-left ${gallonDepotMode === 'nearest' ? 'bg-dopen text-white border-amber-400' : 'bg-white/95 text-slate-600 border-slate-200'}">
          <div class="font-extrabold">Depot Terdekat</div>
        </button>
        <button onclick="gallonDepotMode='custom'; renderDopenGalonForm();" class="p-2 rounded-xl border-2 text-left ${gallonDepotMode === 'custom' ? 'bg-dopen text-white border-amber-400' : 'bg-white/95 text-slate-600 border-slate-200'}">
          <div class="font-extrabold">Depot Langganan</div>
        </button>
      </div>
      ${gallonDepotMode === 'custom' ? `<input id="customDepotInput" type="text" placeholder="Nama & alamat depot..." class="w-full px-3 py-2 bg-white/95 border border-slate-200 rounded-xl" />` : ''}
      <input id="gallonHomeAddr" type="text" value="Rumah Saya (${st.pickupCoords.lat.toFixed(4)}, ${st.pickupCoords.lng.toFixed(4)})" class="w-full px-3 py-2 bg-white/95 border border-slate-200 rounded-xl" />
    </div>

    <div class="bg-white/95 backdrop-blur-md border-2 border-amber-400 rounded-2xl p-3 text-xs space-y-1 shadow-xl animate-dopen-card">
      <div class="flex justify-between"><span class="text-slate-600">Ongkir PP (${gallonQty} galon)</span><strong>Rp ${totalDeliveryFee.toLocaleString('id-ID')}</strong></div>
      <div class="flex justify-between"><span class="text-slate-600">Est. Isi Air</span><strong>Rp ${refillEstimate.toLocaleString('id-ID')}</strong></div>
      <div class="flex justify-between text-base font-black text-dopen border-t border-blue-200 pt-1.5"><span>Total Bayar</span><span>Rp ${grandTotal.toLocaleString('id-ID')}</span></div>
      ${renderModernPaymentSelector('renderDopenGalonForm')}
      <div class="grid grid-cols-3 gap-2 pt-2">
        <button type="button" onclick="resetCustomerDraft()" class="col-span-1 bg-slate-100 text-slate-700 font-extrabold py-2.5 rounded-xl border border-slate-300">Batal</button>
        <button type="button" onclick="submitGallonOrder(${totalDeliveryFee}, ${refillEstimate})" class="col-span-2 bg-dopen text-white font-extrabold py-2.5 rounded-xl border-2 border-amber-400 shadow">Pesan Galon</button>
      </div>
    </div>
  `;
}

async function submitGallonOrder(deliveryFee, refillEstimate) {
  if (!(await checkOrderEligibility())) return;
  const st = window.DOPEN_STATE;
  const homeAddr = document.getElementById('gallonHomeAddr').value.trim();
  const depotName = gallonDepotMode === 'custom' ? (document.getElementById('customDepotInput')?.value.trim() || 'Depot Air Langganan') : 'Depot Air Terdekat';
  const commPct = safeMoney(st.activeZone?.commission_pct || 15);
  const platformFee = Math.round((deliveryFee * commPct) / 100);

  const { data, error } = await window.sb.from('orders').insert([{
    order_code: 'DPN-G' + Date.now().toString().slice(-5), customer_id: st.user.id, zone_id: st.activeZone.id,
    service_type: 'isi_galon', gallon_count: gallonQty, pickup_address: `${homeAddr} (${gallonQty} Galon Kosong)`,
    pickup_lat: st.pickupCoords.lat, pickup_lng: st.pickupCoords.lng, dropoff_address: `${depotName} → ${homeAddr}`,
    dropoff_lat: st.pickupCoords.lat, dropoff_lng: st.pickupCoords.lng, item_description: `Isi ${gallonQty} Galon PP di ${depotName}`,
    distance_km: 2.0, shopping_budget: refillEstimate, gross_fare: deliveryFee, final_fare: deliveryFee + refillEstimate,
    platform_fee: platformFee, driver_net_income: deliveryFee - platformFee, payment_method: selectedPaymentMethod,
    payment_status: 'unpaid', status: 'searching'
  }]).select().single();

  if (error) showDopenAlert('Gagal Memesan', error.message);
  else { st.activeOrder = data; renderCustomerActiveOrder(); }
}

async function renderDopenUmkmCatalog() {
  const st = window.DOPEN_STATE;
  const area = document.getElementById('serviceDynamicArea');

  if (typeof setDopenLoading === 'function') setDopenLoading(true);
  try {
    if (!selectedMerchant) {
      const categories = ['Semua', 'Kuliner & Makanan', 'Minuman & Kopi', 'Sembako & Kios', 'Pasar Segar', 'Apotek & Kesehatan', 'Lainnya'];
      const [{ data: shops }, allProducts] = await Promise.all([
        window.sb.from('merchants').select('*').eq('is_open', true),
        fetchUmkmProductsSafe(null)
      ]);
      const zoneShops = (shops || []).filter(s =>
        (!s.zone_id || s.zone_id === st.activeZone?.id) &&
        (!s.verification_status || s.verification_status === 'verified')
      );
      const filteredShops = zoneShops.filter(s => selectedShopCategory === 'Semua' || (s.category || '').toLowerCase().includes(selectedShopCategory.split(' ')[0].toLowerCase()));
      const searchedProducts = productSearchQuery.trim().length >= 2
        ? (allProducts || []).filter(p => p.merchant?.is_open && (!p.merchant?.verification_status || p.merchant.verification_status === 'verified') && (p.name || '').toLowerCase().includes(productSearchQuery.toLowerCase()))
        : [];

      area.innerHTML = `
        <div class="animate-dopen-card">
          <div class="mb-2"><input type="text" value="${productSearchQuery}" oninput="productSearchQuery=this.value; renderDopenUmkmCatalog();" placeholder="Cari menu kuliner, kopi, sembako..." class="w-full px-3 py-2 bg-white/95 border border-slate-300 rounded-xl text-xs font-semibold focus:outline-none" /></div>
          ${productSearchQuery.trim().length >= 2 ? `<div class="space-y-1.5 max-h-48 overflow-y-auto">${searchedProducts.map(p => `<button onclick="openMerchantShop('${p.merchant.id}')" class="w-full text-left p-2 bg-white/95 border border-slate-200 rounded-xl flex gap-2.5 items-center text-xs">${p.image_url ? `<img src="${p.image_url}" class="w-11 h-11 rounded-lg object-cover shrink-0" />` : `<div class="w-11 h-11 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">${DOPEN_ICONS.umkm3d}</div>`}<div class="flex-1 min-w-0"><div class="font-bold truncate">${p.name}</div><div class="text-dopen font-extrabold">Rp ${safeMoney(p.price).toLocaleString('id-ID')}</div><div class="text-[10px] text-slate-500">${p.merchant.shop_name}</div></div></button>`).join('') || '<p class="text-xs text-slate-500 text-center py-3">Tidak ditemukan.</p>'}</div>` : `
            <div class="flex gap-1.5 overflow-x-auto pb-2 mb-2">${categories.map(c => `<button onclick="selectedShopCategory='${c}'; renderDopenUmkmCatalog();" class="px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 border transition ${selectedShopCategory === c ? 'bg-dopen text-white border-amber-400' : 'bg-white/95 text-slate-600 border-slate-200'}">${c}</button>`).join('')}</div>
            <div class="space-y-1.5 max-h-48 overflow-y-auto">${filteredShops.map(s => `<button onclick="openMerchantShop('${s.id}')" class="w-full text-left p-3 bg-white/95 border border-slate-200 hover:border-amber-400 rounded-xl flex justify-between items-center"><div><div class="font-extrabold text-xs text-slate-800">${s.shop_name}</div><div class="text-[10px] text-amber-700 font-bold">${s.category || 'UMKM'} • ${s.address || 'Terverifikasi'}</div></div><span class="text-[11px] font-extrabold text-dopen bg-blue-50 px-2.5 py-1 rounded-lg">Buka</span></button>`).join('') || '<p class="text-xs text-slate-500 text-center py-4">Belum ada mitra UMKM buka di kategori ini.</p>'}</div>
          `}
        </div>
      `;
      return;
    }

    const products = await fetchUmkmProductsSafe(selectedMerchant.id);
    const foodSubtotal = Object.values(foodCart).reduce((sum, item) => sum + (safeMoney(item.price) * safeMoney(item.qty)), 0);
    const deliveryFee = safeMoney(st.grossFare) || safeMoney(st.activeZone?.min_fare_bike || 8000);
    const grandTotal = foodSubtotal + deliveryFee;
    const hasCartItems = foodSubtotal > 0;
    const maxCodAmount = safeMoney(st.activeZone?.merchant_cod_max_amount ?? 75000);
    const mustNonCash = maxCodAmount > 0 && foodSubtotal > maxCodAmount;

    area.innerHTML = `
      <div class="animate-dopen-card">
        <div class="bg-blue-50/95 border border-amber-300 rounded-xl p-2.5 mb-2 flex justify-between items-center">
          <div><div class="font-extrabold text-xs text-dopen">${selectedMerchant.shop_name}</div><div class="text-[10px] text-slate-600">${selectedMerchant.address || '-'}</div></div>
          <button onclick="selectedMerchant=null; foodCart={}; renderDopenUmkmCatalog();" class="text-[11px] bg-white text-slate-700 px-2.5 py-1 rounded-lg border border-slate-200 font-bold">Ganti Toko</button>
        </div>
        <div class="space-y-2 mb-2.5 max-h-44 overflow-y-auto">
          ${(products || []).map(p => {
            const qty = foodCart[p.id]?.qty || 0, unitLabel = p.unit || 'porsi';
            return `<div class="p-2 bg-white/95 border border-slate-200 rounded-xl flex gap-2.5 items-center text-xs">${p.image_url ? `<img src="${p.image_url}" class="w-12 h-12 rounded-lg object-cover shrink-0" />` : `<div class="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">${DOPEN_ICONS.umkm3d}</div>`}<div class="flex-1 min-w-0"><div class="font-bold truncate">${p.name}</div><div class="text-dopen font-extrabold">Rp ${safeMoney(p.price).toLocaleString('id-ID')} / ${unitLabel}</div>${p.material_type ? `<div class="text-[9px] font-bold ${p.has_delivery_fleet ? 'text-emerald-700' : 'text-amber-700'}">${p.has_delivery_fleet ? '✓ Armada Toko Siap' : '⚠ Butuh Pick Up/Truck'}</div>` : ''}<div class="flex items-center gap-2 mt-1">${qty > 0 ? `<button onclick="updateFoodCart('${p.id}', '${(p.name || '').replace(/'/g, "\\'")}', ${p.price}, '${unitLabel}', -1)" class="w-6 h-6 rounded bg-slate-200 font-bold">-</button><span class="font-bold">${qty}</span>` : ''}<button onclick="updateFoodCart('${p.id}', '${(p.name || '').replace(/'/g, "\\'")}', ${p.price}, '${unitLabel}', 1)" class="px-2.5 h-6 rounded bg-dopen text-white font-bold text-[10px]">+ Tambah</button></div></div></div>`;
          }).join('') || '<p class="text-xs text-slate-500 text-center py-3">Belum ada produk tersedia.</p>'}
        </div>

        ${hasCartItems ? `
          <input id="foodDeliveryAddr" type="text" value="Lokasi Saya (${st.pickupCoords.lat.toFixed(4)}, ${st.pickupCoords.lng.toFixed(4)})" class="w-full px-3 py-2 bg-white/95 border border-slate-200 rounded-xl text-xs mb-2" />
          <div class="bg-white/95 backdrop-blur-md border-2 border-amber-400 rounded-2xl p-3 text-xs space-y-1 shadow-xl">
            <div class="flex justify-between"><span class="text-slate-600">Total Belanja</span><strong>Rp ${foodSubtotal.toLocaleString('id-ID')}</strong></div>
            <div class="flex justify-between"><span class="text-slate-600">Ongkir Dopen (${safeMoney(st.distanceKm) || 1} km)</span><strong>Rp ${deliveryFee.toLocaleString('id-ID')}</strong></div>
            <div class="flex justify-between text-base font-black text-dopen border-t border-blue-200 pt-1.5"><span>Total Bayar</span><span>Rp ${grandTotal.toLocaleString('id-ID')}</span></div>
            ${renderModernPaymentSelector('renderDopenUmkmCatalog', { forceNonCash: mustNonCash, maxCodAmount })}
            <div class="grid grid-cols-3 gap-2 pt-2">
              <button type="button" onclick="resetCustomerDraft()" class="col-span-1 bg-slate-100 text-slate-700 font-extrabold py-2.5 rounded-xl border border-slate-300">Batal</button>
              <button type="button" onclick="submitFoodOrder(${foodSubtotal}, ${deliveryFee})" class="col-span-2 bg-dopen text-white font-extrabold py-2.5 rounded-xl border-2 border-amber-400 shadow">Pesan &amp; Antar</button>
            </div>
          </div>
        ` : `<div class="text-center text-[11px] font-bold text-dopen bg-blue-50/90 p-2 rounded-xl border border-amber-300">Pilih produk terlebih dahulu untuk melihat total bayar</div>`}
      </div>
    `;
  } finally {
    if (typeof setDopenLoading === 'function') setDopenLoading(false);
  }
}

async function openMerchantShop(merchantId) {
  const st = window.DOPEN_STATE;
  if (typeof setDopenLoading === 'function') setDopenLoading(true);
  try {
    const { data: shop } = await window.sb.from('merchants').select('*').eq('id', merchantId).single();
    if (!shop) return;
    selectedMerchant = shop;
    if (Number(shop.lat) && Number(shop.lng)) {
      const customerLoc = { ...st.pickupCoords };
      st.pickupCoords = { lat: Number(shop.lat), lng: Number(shop.lng) };
      setDropoffPin(customerLoc.lat, customerLoc.lng);
      await calculateRouteAndFare();
      st.pickupCoords = customerLoc;
    }
    renderDopenUmkmCatalog();
  } finally {
    if (typeof setDopenLoading === 'function') setDopenLoading(false);
  }
}

function updateFoodCart(id, name, price, unit, delta) {
  if (!foodCart[id]) foodCart[id] = { name, price: safeMoney(price), unit, qty: 0 };
  foodCart[id].qty += delta;
  if (foodCart[id].qty <= 0) delete foodCart[id];
  renderDopenUmkmCatalog();
}

async function submitFoodOrder(foodSubtotal, deliveryFee) {
  if (!(await checkOrderEligibility())) return;
  const st = window.DOPEN_STATE;
  const itemsList = Object.values(foodCart);
  if (itemsList.length === 0) return showDopenToast('Pilih minimal 1 produk!', 'error');

  if (typeof validateDropoffCoordsForZone === 'function' && st.pickupCoords) {
    const deliveryGeo = validateDropoffCoordsForZone(st.pickupCoords.lat, st.pickupCoords.lng, st.activeZone, st.allZones);
    if (!deliveryGeo.allowed) {
      return showDopenAlert('Alamat Pengantaran di Luar Area', deliveryGeo.reason);
    }
  }

  const maxCodAmount = safeMoney(st.activeZone?.merchant_cod_max_amount ?? 75000);
  const mustNonCash = maxCodAmount > 0 && foodSubtotal > maxCodAmount;
  const finalPayMethod = mustNonCash ? 'wallet_qr' : selectedPaymentMethod;

  if (mustNonCash && safeMoney(st.profile?.wallet_balance) < (foodSubtotal + deliveryFee)) {
    const proceed = await showDopenConfirm(
      'Wajib Dopen Pay QR',
      `Pesanan UMKM di atas Rp ${maxCodAmount.toLocaleString('id-ID')} wajib non-tunai (Dopen Pay QR). Saldo Anda saat ini Rp ${safeMoney(st.profile?.wallet_balance).toLocaleString('id-ID')}. Tetap buat pesanan lalu bayar via QR?`,
      'Lanjut Buat Pesanan',
      'Batal'
    );
    if (!proceed) return;
  }

  const summaryText = itemsList.map(i => `${i.qty} ${i.unit} ${i.name}`).join(', ');
  const drvCommPct = safeMoney(st.activeZone?.commission_pct || 15);
  const merchCommPct = safeMoney(st.activeZone?.merchant_commission_pct || 10);
  const platformFee = Math.round((deliveryFee * drvCommPct) / 100) + Math.round((foodSubtotal * merchCommPct) / 100);

  const { data, error } = await window.sb.from('orders').insert([{
    order_code: 'DPN-P' + Date.now().toString().slice(-5),
    customer_id: st.user.id,
    merchant_id: selectedMerchant.id,
    zone_id: st.activeZone.id,
    service_type: 'dopen_food',
    pickup_address: `${selectedMerchant.shop_name} (${selectedMerchant.address || '-'})`,
    pickup_lat: Number(selectedMerchant.lat) || st.pickupCoords.lat,
    pickup_lng: Number(selectedMerchant.lng) || st.pickupCoords.lng,
    dropoff_address: document.getElementById('foodDeliveryAddr').value.trim(),
    dropoff_lat: st.pickupCoords.lat,
    dropoff_lng: st.pickupCoords.lng,
    stops_info: summaryText,
    item_description: summaryText,
    distance_km: safeMoney(st.distanceKm) || 1,
    food_subtotal: foodSubtotal,
    gross_fare: deliveryFee,
    final_fare: foodSubtotal + deliveryFee,
    platform_fee: platformFee,
    driver_net_income: Math.max(0, deliveryFee - Math.round((deliveryFee * drvCommPct) / 100)),
    payment_method: finalPayMethod,
    payment_status: 'unpaid',
    status: 'searching'
  }]).select().single();

  if (error) showDopenAlert('Gagal Memesan', error.message);
  else { st.activeOrder = data; renderCustomerActiveOrder(); }
}

function setCustomerStarRating(stars) {
  selectedStarRating = Math.min(5, Math.max(1, Number(stars) || 5));
  selectedPraiseStatus = selectedStarRating >= 4 ? 'puas' : 'kendala';
  selectedBadges = [];
  renderCustomerActiveOrder();
}

function togglePraiseStatus(status) {
  selectedPraiseStatus = status;
  selectedStarRating = status === 'puas' ? 5 : 2;
  selectedBadges = [];
  renderCustomerActiveOrder();
}

function toggleBadgeTag(tag) {
  if (selectedBadges.includes(tag)) selectedBadges = selectedBadges.filter(t => t !== tag);
  else selectedBadges.push(tag);
  renderCustomerActiveOrder();
}

function computeOrderCancelCompCap(orderObj, zoneObj) {
  if (!orderObj || !orderObj.driver_id) return 0;
  if (orderObj.status !== 'accepted' && orderObj.status !== 'arrived_pickup') return 0;
  const isCar = orderObj.service_type === 'mobil';
  if (isCar) {
    const carCap = safeMoney(zoneObj?.car_cancel_max_comp ?? 15000);
    return Math.min(carCap, Math.round((safeMoney(orderObj.gross_fare) * 25) / 100));
  }
  const compPct = safeMoney(zoneObj?.cancel_compensation_pct ?? 40);
  return Math.min(10000, Math.round((safeMoney(orderObj.gross_fare) * compPct) / 100));
}

async function renderCustomerActiveOrder() {
  const st = window.DOPEN_STATE;
  const o = st.activeOrder;
  if (!o) return renderCustomerForm();

  if (typeof setPickupRadarPulse === 'function') {
    setPickupRadarPulse(o.status === 'searching');
  }

  const estCompensation = computeOrderCancelCompCap(o, st.activeZone);

  let driverCardHtml = '';
  if (o.driver_id) {
    const { data: drv } = await window.sb.from('profiles').select('full_name, phone, avatar_url, total_trips, avg_rating').eq('id', o.driver_id).single();
    const { data: loc } = await window.sb.from('driver_locations').select('plate_number, vehicle_brand').eq('driver_id', o.driver_id).single();
    if (drv) {
      const tier = getDriverTierBadge(drv.total_trips, drv.avg_rating);
      const drvAvatar = drv.avatar_url || 'icon-dopen.png?v=2';
      const waPhone = formatWaPhone(drv.phone);
      const waMsg = encodeURIComponent(`Halo Kak ${drv.full_name}, saya pelanggan Dopen untuk order ${o.order_code}.`);

      driverCardHtml = `
        <div class="bg-white/95 border-2 border-amber-300 rounded-xl p-2.5 mt-2 space-y-2">
          <div class="flex justify-between items-center gap-2">
            <div class="flex items-center gap-2">
              <img src="${drvAvatar}" class="w-10 h-10 rounded-xl object-cover border border-amber-400 shrink-0" />
              <div>
                <div class="font-extrabold text-xs text-slate-800">${drv.full_name}</div>
                <div class="text-[10px] text-dopen font-bold">${DOPEN_ICONS.shield} ${tier.tierName} • ★ ${Number(drv.avg_rating || 5).toFixed(1)}</div>
              </div>
            </div>
            <div class="text-right">
              <div class="text-xs font-black text-slate-800">${loc?.plate_number || '-'}</div>
              <div class="text-[10px] text-slate-500">${loc?.vehicle_brand || 'Mitra Dopen'}</div>
            </div>
          </div>
          ${waPhone && o.status !== 'completed' && o.status !== 'cancelled' ? `
            <div class="grid grid-cols-2 gap-1.5 pt-1.5 border-t border-slate-100">
              <a href="https://wa.me/${waPhone}?text=${waMsg}" target="_blank" class="text-center py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px]">💬 Chat WA Driver</a>
              <a href="tel:${drv.phone}" class="text-center py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-dopen border border-blue-200 font-extrabold text-[11px]">📞 Telepon Driver</a>
            </div>
          ` : ''}
        </div>
      `;
    }
  }

  const isGalon = o.service_type === 'isi_galon';
  const labels = {
    searching: 'Mencari Mitra terdekat...',
    accepted: isGalon ? 'Mitra menjemput galon kosong...' : 'Mitra menuju titik jemput...',
    preparing: 'Mitra UMKM sedang menyiapkan pesanan Anda...',
    ready_for_pickup: 'Pesanan selesai disiapkan, siap diambil Driver!',
    arrived_pickup: isGalon ? 'Galon dijemput, menuju depot...' : 'Mitra tiba di lokasi!',
    on_trip: isGalon ? 'Galon terisi, diantar kembali...' : 'Dalam perjalanan ke tujuan...',
    completed: 'Pengantaran Selesai!',
    disputed: 'Dalam Penanganan Posko'
  };
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=190x190&color=1264D8&bgcolor=FFFFFF&data=${encodeURIComponent(`DOPENPAY|${o.id}|${o.order_code}|${safeMoney(o.final_fare)}`)}`;
  const shareText = encodeURIComponent(`Pantau perjalanan Dopen (${o.order_code}): https://maps.google.com/?q=${o.dropoff_lat},${o.dropoff_lng}`);
  const praiseTags = selectedPraiseStatus === 'puas'
    ? ['Tepat Waktu', 'Berkendara Aman', 'Ramah & Sopan', 'Barang Utuh']
    : ['Titik Jemput Meleset', 'Terlambat Jemput', 'Berkendara Kurang Aman', 'Kurang Ramah'];
  const canCustomerCancel = o.status === 'searching' || o.status === 'accepted';
  const cancelReasons = ['Salah titik jemput / tujuan', 'Perubahan rencana perjalanan', 'Menunggu terlalu lama', 'Driver meminta dibatalkan'];

  document.getElementById('rolePanel').innerHTML = `
    <div class="bg-white/95 backdrop-blur-md border-2 border-amber-400 rounded-2xl p-3.5 mb-2.5 shadow-md animate-dopen-card">
      <div class="flex justify-between items-center mb-1"><span class="text-xs font-black text-dopen">${o.order_code}</span><span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-dopen text-white border border-amber-400 uppercase">${(o.vehicle_subtype || o.service_type).replace('_', ' ')}</span></div>
      <p class="text-sm font-extrabold text-slate-800 mb-1.5">${labels[o.status] || o.status}</p>
      <div class="text-xs text-slate-600 space-y-1 border-t border-blue-200 pt-1.5">
        <div><strong>Asal:</strong> ${o.pickup_address}</div>
        ${o.stops_info ? `<div class="text-amber-800 font-bold"><strong>Info/Singgah:</strong> ${o.stops_info}</div>` : ''}
        <div><strong>Tujuan:</strong> ${o.dropoff_address}</div>
        ${o.recipient_name ? `<div class="text-dopen font-bold"><strong>Penumpang/Penerima:</strong> ${o.recipient_name} (${o.recipient_phone || '-'})</div>` : ''}
        <div class="flex justify-between items-center pt-1"><span class="text-sm"><strong>Total:</strong> <strong class="text-dopen">Rp ${safeMoney(o.final_fare).toLocaleString('id-ID')}</strong></span><span class="px-2 py-0.5 rounded text-[10px] font-extrabold ${o.payment_status === 'paid' ? 'bg-dopen text-white' : 'bg-white text-slate-700 border border-slate-300'}">${o.payment_status === 'paid' ? 'LUNAS' : 'BELUM BAYAR'}</span></div>
      </div>
      ${driverCardHtml}
      ${o.status !== 'completed' && o.status !== 'cancelled' ? `
        <div class="grid grid-cols-2 gap-2 mt-2.5 pt-2 border-t border-blue-200">
          <a href="https://wa.me/?text=${shareText}" target="_blank" class="text-center bg-white text-dopen border border-amber-400 py-2 rounded-xl text-xs font-extrabold">${DOPEN_ICONS.share} Bagikan Rute</a>
          <button onclick="triggerCustomerSOS('${o.id}')" class="bg-slate-800 text-white py-2 rounded-xl text-xs font-extrabold">${DOPEN_ICONS.shield} ${o.sos_alert ? 'SOS TERKIRIM' : 'Darurat SOS'}</button>
        </div>
        ${o.driver_id ? `<button onclick="reportDriverIdentityMismatch('${o.id}', '${o.driver_id}')" class="w-full mt-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-400 py-2 rounded-xl text-[11px] font-extrabold">⚠ Lapor Wajah / Plat Motor Berbeda (Anti-Joki)</button>` : ''}
      ` : ''}
    </div>

    ${o.payment_status !== 'paid' && o.status !== 'cancelled' && (o.payment_method === 'wallet_qr' || o.payment_method === 'wallet_qr_request' || o.driver_id) ? `<div class="bg-white/95 border-2 border-amber-400 rounded-2xl p-3 mb-2.5 text-center shadow"><div class="text-xs font-black text-dopen uppercase mb-1">${DOPEN_ICONS.qris} Bayar Pakai Saldo (Dopen Pay QR)</div><img src="${qrImageUrl}" class="w-36 h-36 mx-auto border-2 border-blue-100 rounded-2xl p-1 my-1.5" /><button onclick="approveCustomerWalletQrPay('${o.id}')" class="w-full bg-dopen text-white font-extrabold py-2.5 rounded-xl text-xs border border-amber-400 shadow">Setujui Potong Saldo (Rp ${safeMoney(o.final_fare).toLocaleString('id-ID')})</button></div>` : ''}
    ${o.proof_photo_url ? `<div class="bg-white border border-slate-200 rounded-2xl p-3 mb-2.5 text-center"><div class="text-xs font-bold text-dopen mb-1">Bukti Serah-Terima</div><img src="${o.proof_photo_url}" class="w-full max-h-40 object-cover rounded-xl border" /></div>` : ''}
    ${canCustomerCancel && !showCancelModal ? `<button onclick="showCancelModal=true; renderCustomerActiveOrder();" class="w-full bg-white/95 hover:bg-slate-200 text-slate-800 font-extrabold py-2.5 rounded-2xl border border-slate-300 text-xs shadow">Batalkan Pesanan</button>` : ''}

    ${canCustomerCancel && showCancelModal ? `
      <div class="bg-white/95 backdrop-blur-xl border-2 border-amber-400 rounded-2xl p-3.5 space-y-2 text-xs shadow-xl animate-dopen-card">
        <div class="font-extrabold text-slate-900">Pilih Alasan Pembatalan:</div>
        <div class="space-y-1">
          ${cancelReasons.map((r, i) => `
            <label class="flex items-center gap-2 p-2 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-700 cursor-pointer">
              <input type="radio" name="cancelReasonRadio" value="${r}" ${i === 0 ? 'checked' : ''} class="accent-blue-600" />
              <span>${r}</span>
            </label>
          `).join('')}
        </div>
        <input id="cancelReasonNote" type="text" placeholder="Keterangan tambahan..." class="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-xs" />
        ${estCompensation > 0 ? `<div class="bg-amber-50 border border-amber-300 rounded-xl p-2 text-amber-900">Kompensasi bensin mitra <strong>Rp ${estCompensation.toLocaleString('id-ID')}</strong> otomatis diberikan ke saldo mitra.</div>` : ''}
        <div class="grid grid-cols-2 gap-2"><button onclick="showCancelModal=false; renderCustomerActiveOrder();" class="bg-slate-100 text-slate-700 font-bold py-2 rounded-xl">Kembali</button><button id="btnConfirmCancel" onclick="confirmCustomerCancel(${estCompensation})" class="bg-slate-900 text-white font-extrabold py-2 rounded-xl">Ya, Batalkan</button></div>
      </div>
    ` : ''}

    ${o.status === 'completed' ? `
      <div class="bg-white/95 border-2 border-amber-300 rounded-2xl p-3.5 text-xs space-y-3 animate-dopen-card">
        <div class="text-center">
          <div class="font-extrabold text-slate-800 mb-1.5">Beri Bintang &amp; Apresiasi Pelayanan Mitra:</div>
          <div class="flex justify-center gap-1.5">
            ${[1, 2, 3, 4, 5].map(star => `
              <button type="button" onclick="setCustomerStarRating(${star})" class="w-10 h-10 rounded-xl text-xl font-black transition active:scale-95 border-2 ${star <= selectedStarRating ? 'bg-amber-400 text-slate-900 border-amber-500 shadow' : 'bg-slate-50 text-slate-300 border-slate-200'}">★</button>
            `).join('')}
          </div>
          <div class="text-[10px] font-bold text-dopen mt-1">${selectedStarRating} / 5 Bintang (${selectedPraiseStatus === 'puas' ? 'Pelayanan Memuaskan' : 'Ada Kendala'})</div>
        </div>
        <div class="flex flex-wrap gap-1.5">${praiseTags.map(tag => `<button onclick="toggleBadgeTag('${tag}')" class="px-2.5 py-1 rounded-full font-bold border ${selectedBadges.includes(tag) ? 'bg-blue-50 text-dopen border-amber-400' : 'bg-slate-50 text-slate-600 border-slate-200'}">${selectedBadges.includes(tag) ? '✓ ' : '+ '}${tag}</button>`).join('')}</div>
        <input id="praiseComment" type="text" placeholder="Tulis catatan atau apresiasi Anda..." class="w-full px-3 py-2 border border-slate-200 rounded-xl" />
        <button onclick="submitPraiseAndFinish()" class="w-full bg-dopen text-white font-extrabold py-3 rounded-xl border-2 border-amber-400 shadow">Kirim Rating &amp; Selesai</button>
      </div>
    ` : ''}

    ${o.status === 'disputed' ? `<div class="bg-amber-50 border border-amber-300 rounded-2xl p-3 mb-2 text-xs text-amber-900 font-semibold">${o.incident_note || 'Pesanan sedang ditinjau oleh Posko Admin Dopen.'}</div><button onclick="finishReview()" class="w-full bg-dopen text-white font-extrabold py-3 rounded-xl text-xs">Kembali ke Beranda</button>` : ''}
  `;
}

async function reportDriverIdentityMismatch(orderId, driverId) {
  const ok = await showDopenConfirm(
    'Laporkan Wajah / Plat Motor Berbeda?',
    'Jika orang yang datang tidak sesuai foto profil atau nomor plat berbeda, akun driver akan langsung diblokir sementara & ditinjau Posko Dopen.',
    'Ya, Laporkan',
    'Batal'
  );
  if (!ok) return;

  const detail = await showDopenPrompt('Detail Ketidaksesuaian', 'cth: Wajah berbeda dengan foto profil / plat motor beda...');
  const noteText = `[ANTI-JOKI] Wajah atau plat motor berbeda: ${detail || 'Dilaporkan pelanggan'}`;

  await window.sb.from('orders').update({
    status: 'disputed',
    sos_alert: true,
    incident_type: 'identity_mismatch',
    incident_note: noteText
  }).eq('id', orderId);

  await window.sb.from('driver_locations').update({
    is_online: false,
    queue_entered_at: null
  }).eq('driver_id', driverId);

  await window.sb.from('profiles').update({
    is_suspended: true,
    suspension_reason: 'Akun diblokir sementara akibat laporan ketidaksesuaian wajah/plat motor (anti-joki). Hubungi Admin untuk klarifikasi identitas asli.'
  }).eq('id', driverId);

  const { data: updated } = await window.sb.from('orders').select('*').eq('id', orderId).single();
  if (updated) window.DOPEN_STATE.activeOrder = updated;

  await showDopenAlert('Laporan Terkirim', 'Laporan telah diteruskan ke Posko Admin Dopen dan akun terkait telah diblokir sementara hingga diklarifikasi.');
  renderCustomerActiveOrder();
}

async function confirmCustomerCancel(compensationAmount) {
  const st = window.DOPEN_STATE, o = st.activeOrder;
  if (!o) return;
  const { data: freshOrder } = await window.sb.from('orders').select('*').eq('id', o.id).single();
  const targetOrder = freshOrder || o;
  const checkedRadio = document.querySelector('input[name="cancelReasonRadio"]:checked');
  const reasonMain = checkedRadio ? checkedRadio.value : 'Dibatalkan pelanggan';
  const reasonNote = document.getElementById('cancelReasonNote')?.value.trim();
  const fullReason = reasonNote ? `${reasonMain} (${reasonNote})` : reasonMain;
  const calcComp = computeOrderCancelCompCap(targetOrder, st.activeZone);
  const finalComp = (reasonMain !== 'Driver meminta dibatalkan' && targetOrder.driver_id && (targetOrder.status === 'accepted' || targetOrder.status === 'arrived_pickup'))
    ? Math.max(safeMoney(compensationAmount), calcComp)
    : 0;

  await window.sb.from('orders').update({
    status: 'cancelled',
    cancel_reason: fullReason,
    cancel_compensation: finalComp
  }).eq('id', targetOrder.id);

  if (targetOrder.driver_id && finalComp > 0) {
    if (typeof creditDriverCompensation === 'function') {
      await creditDriverCompensation(
        targetOrder.driver_id,
        finalComp,
        'cancel_compensation',
        targetOrder.id,
        `Kompensasi Bensin Order Batal ${targetOrder.order_code}`
      );
    }
    try {
      await window.sb.rpc('grant_cancel_compensation', {
        p_order_id: targetOrder.id,
        p_driver_id: targetOrder.driver_id,
        p_amount: finalComp
      });
    } catch (e) {}
  }

  showCancelModal = false;
  st.activeOrder = null;
  resetCustomerDraft();
  await showDopenAlert(
    'Pesanan Dibatalkan',
    finalComp > 0
      ? `Pesanan berhasil dibatalkan. Kompensasi bensin Rp ${finalComp.toLocaleString('id-ID')} telah masuk ke saldo Dopen mitra.`
      : 'Pesanan Anda telah berhasil dibatalkan.'
  );
}

async function submitPraiseAndFinish() {
  const st = window.DOPEN_STATE, o = st.activeOrder;
  const commentText = document.getElementById('praiseComment')?.value.trim() || '';
  if (selectedPraiseStatus === 'kendala' && selectedBadges.length === 0 && !commentText) {
    return showDopenToast('Pilih minimal 1 poin kendala atau tulis catatan.', 'error');
  }

  const onlyPinMismatch = selectedPraiseStatus === 'kendala'
    && selectedBadges.length > 0
    && selectedBadges.every(b => b === 'Titik Jemput Meleset')
    && !commentText;

  const finalRating = onlyPinMismatch ? Math.max(4, selectedStarRating) : selectedStarRating;
  const fullComment = `[${selectedPraiseStatus.toUpperCase()} • ★${finalRating}] ${selectedBadges.join(', ')}${commentText ? ' — ' + commentText : ''}`;

  if (o?.driver_id) {
    try {
      const { error: rpcErr } = await window.sb.rpc('submit_customer_driver_review', {
        p_order_id: o.id,
        p_driver_id: o.driver_id,
        p_rating: finalRating,
        p_comment: fullComment
      });
      if (rpcErr) {
        await window.sb.from('reviews').insert([{
          order_id: o.id,
          reviewer_id: st.user.id,
          target_id: o.driver_id,
          rating: finalRating,
          comment: fullComment
        }]);
      }
    } catch (e) {}
  }

  selectedPraiseStatus = 'puas';
  selectedStarRating = 5;
  selectedBadges = [];
  showDopenToast('Terima kasih! Penilaian bintang Anda langsung memperbarui rating mitra.');
  await finishReview();
}

async function triggerCustomerSOS(orderId) {
  const ok = await showDopenConfirm('Kirim Sinyal Darurat SOS?', 'Posko Admin Dopen akan segera menerima lokasi dan detail perjalanan Anda.', 'Kirim SOS Sekarang', 'Batal');
  if (!ok) return;
  const { data } = await window.sb.from('orders').update({ sos_alert: true }).eq('id', orderId).select().single();
  if (data) { window.DOPEN_STATE.activeOrder = data; showDopenAlert('Sinyal SOS Terkirim!', 'Tim Posko Dopen telah menerima peringatan darurat Anda.'); renderCustomerActiveOrder(); }
}

async function finishReview() {
  window.DOPEN_STATE.activeOrder = null;
  resetCustomerDraft();
}

async function applyPromoCode() {
  const st = window.DOPEN_STATE, code = document.getElementById('promoInput').value.trim().toUpperCase(), promoMsg = document.getElementById('promoMsg');
  if (!code) return;
  const { data: promo, error } = await window.sb.from('promos').select('*').eq('code', code).eq('is_active', true).single();
  if (error || !promo) { promoMsg.innerText = 'Kode promo tidak valid.'; promoMsg.className = 'text-xs text-slate-500 mt-1'; st.discount = 0; st.promoId = null; }
  else {
    st.discount = promo.discount_type === 'fixed' ? safeMoney(promo.discount_value) : Math.min(safeMoney(promo.max_discount), (safeMoney(st.grossFare) * safeMoney(promo.discount_value)) / 100);
    st.promoId = promo.id; promoMsg.innerText = `Hemat Rp ${safeMoney(st.discount).toLocaleString('id-ID')}!`; promoMsg.className = 'text-xs text-dopen font-bold mt-1';
  }
  recalculateFare();
  renderTransportAndCourierArea();
}

async function submitOrder() {
  if (!(await checkOrderEligibility())) return;
  const st = window.DOPEN_STATE;
  if (!st.dropoffCoords || safeMoney(st.distanceKm) <= 0) return showDopenToast('Tentukan titik tujuan terlebih dahulu!', 'error');

  const geoCheck = evaluateRouteGeofenceValidation();
  if (!geoCheck.allowed) {
    return showDopenAlert('Tujuan di Luar Area Layanan', geoCheck.reason);
  }

  const validStops = extraStops.map(s => s.address.trim()).filter(Boolean);
  const extraStopFee = (validStops.length > 0 && safeMoney(st.detourKm) > 0.5) ? (validStops.length * 2500) : 0;

  const mult = getFleetFareMultiplier();
  const adjustedGross = Math.round((safeMoney(st.grossFare) * mult) / 500) * 500;
  const terrain = computeRouteTerrainInfo(adjustedGross);
  const totalGross = adjustedGross + terrain.extraAmount + extraStopFee;
  const totalFinal = Math.max(0, adjustedGross + terrain.extraAmount - safeMoney(st.discount)) + extraStopFee;

  const commPct = st.selectedService === 'mobil'
    ? safeMoney(st.activeZone?.car_commission_standard_pct ?? 18)
    : safeMoney(st.activeZone?.commission_pct ?? 15);
  const platformFee = Math.round((totalGross * commPct) / 100);

  const chosenSubtype = st.selectedService === 'mobil'
    ? selectedCarSubtype
    : (st.selectedService === 'kurir_barang' ? selectedCargoSubtype : 'motor_standar');

  const passengerName = isOrderForOther
    ? (document.getElementById('passengerNameInput')?.value.trim() || '')
    : (document.getElementById('recipientNameInput')?.value.trim() || '');
  const passengerPhone = isOrderForOther
    ? (document.getElementById('passengerPhoneInput')?.value.trim() || '')
    : (document.getElementById('recipientPhoneInput')?.value.trim() || '');
  const landmarkNote = document.getElementById('customerLandmarkNote')?.value.trim() || '';

  const noteParts = [];
  if (landmarkNote) noteParts.push(`Patokan: ${landmarkNote}`);
  if (terrain.matchedAreas.length > 0) noteParts.push(`Medan: ${terrain.matchedAreas.join(', ')} (+Rp ${terrain.extraAmount.toLocaleString('id-ID')})`);
  if (isOrderForOther && passengerName) noteParts.push(`Jemput Tamu: ${passengerName}`);
  if (st.selectedService === 'kurir_barang' && document.getElementById('itemDescInput')?.value) {
    noteParts.unshift(document.getElementById('itemDescInput').value.trim());
  }

  const { data, error } = await window.sb.from('orders').insert([{
    order_code: 'DPN-' + Date.now().toString().slice(-6), customer_id: st.user.id, zone_id: st.activeZone.id, service_type: st.selectedService,
    vehicle_subtype: chosenSubtype,
    pickup_address: document.getElementById('pickupText').value.trim() || 'Titik Jemput', pickup_lat: st.pickupCoords.lat, pickup_lng: st.pickupCoords.lng,
    dropoff_address: document.getElementById('dropoffText').value.trim() || 'Titik Tujuan', dropoff_lat: st.dropoffCoords.lat, dropoff_lng: st.dropoffCoords.lng,
    stops_info: validStops.length > 0 ? `${validStops.join(' → ')} (${extraStopFee === 0 ? 'Searah' : 'Memutar'})` : null, stops_count: validStops.length,
    item_description: noteParts.length > 0 ? noteParts.join(' • ') : null,
    recipient_name: passengerName || null,
    recipient_phone: passengerPhone || null,
    distance_km: safeMoney(st.distanceKm), gross_fare: totalGross, promo_id: st.promoId, discount_amount: safeMoney(st.discount), final_fare: totalFinal,
    platform_fee: platformFee, driver_net_income: totalGross - platformFee, payment_method: selectedPaymentMethod,
    payment_status: 'unpaid', status: 'searching'
  }]).select().single();

  if (error) showDopenAlert('Gagal Memesan', error.message);
  else { st.activeOrder = data; renderCustomerActiveOrder(); }
}
