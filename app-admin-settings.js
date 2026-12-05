// app-admin-settings.js - Pengaturan 4 Sub-Tab + Badge Angka Booking Menunggu & Verifikasi Mitra Beauty di Super Admin & Admin Kota
let adminSettingsSubTab = 'pricing';
let selectedPricingZoneId = null;
let selectedOpsZoneId = null;

const ALL_SERVICE_FLAGS = [
  { key: 'ojek_motor', label: 'Motor' },
  { key: 'mobil', label: 'Mobil' },
  { key: 'kurir_barang', label: 'Angkut Barang' },
  { key: 'dopen_food', label: 'UMKM' },
  { key: 'titip_belanja', label: 'Titip Belanja' },
  { key: 'isi_galon', label: 'Galon PP' },
  { key: 'air_tangki', label: 'Air Tangki' },
  { key: 'tambal_ban', label: 'Tambal Ban' },
  { key: 'laundry', label: 'Laundry' },
  { key: 'beauty_grooming', label: 'Beauty & Grooming' }
];

const LANDMARK_CATEGORIES = [
  { key: 'pelabuhan', icon: '⚓', label: 'Pelabuhan / Dermaga' },
  { key: 'pasar', icon: '🛒', label: 'Pasar / Pertokoan' },
  { key: 'kesehatan', icon: '🏥', label: 'Puskesmas / RS' },
  { key: 'sekolah', icon: '🏫', label: 'Sekolah / Kampus' },
  { key: 'ibadah', icon: '⛪', label: 'Tempat Ibadah' },
  { key: 'kantor', icon: '🏢', label: 'Kantor / Bank / Posko' },
  { key: 'perempatan', icon: '🚦', label: 'Simpang / Terminal' },
  { key: 'umum', icon: '📍', label: 'Patokan Umum / Desa' }
];

function getLandmarkIcon(catKey) {
  const found = LANDMARK_CATEGORIES.find(c => c.key === catKey);
  return found ? found.icon : '📍';
}

function escAttr(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;');
}

function escJsStr(val) {
  return String(val ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function readAdminNonNegNum(id, fallback) {
  const raw = document.getElementById(id)?.value;
  if (raw === '' || raw === undefined || raw === null) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.max(0, n) : fallback;
}

function parseZoneServices(raw) {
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
    beauty_grooming: false
  };
  if (!raw || typeof raw !== 'object') return defaults;
  return { ...defaults, ...raw };
}

async function refreshCachedActiveZones() {
  try {
    const { data: activeList } = await window.sb
      .from('service_zones')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: true });
    if (Array.isArray(activeList) && window.DOPEN_STATE) {
      window.DOPEN_STATE.allZones = activeList;
    }
  } catch (e) {}
}

function openTerrainPointPicker() {
  const lat = Number(document.getElementById('terrainLat')?.value) || -10.1772;
  const lng = Number(document.getElementById('terrainLng')?.value) || 123.6070;
  if (typeof openDopenPolygonModal !== 'function') {
    return showDopenToast('Modul peta (app-geofence.js) belum termuat.', 'error');
  }
  openDopenPolygonModal({
    mode: 'point',
    title: 'Pilih Titik Jalan Rusak / Tanjakan',
    latInputId: 'terrainLat',
    lngInputId: 'terrainLng',
    centerLat: lat,
    centerLng: lng
  });
}

function openPitstopPointPicker(zoneId, zoneName, fallbackLat, fallbackLng) {
  const lat = Number(document.getElementById(`pitLat-${zoneId}`)?.value) || Number(fallbackLat) || -10.1772;
  const lng = Number(document.getElementById(`pitLng-${zoneId}`)?.value) || Number(fallbackLng) || 123.6070;
  if (typeof openDopenPolygonModal !== 'function') {
    return showDopenToast('Modul peta (app-geofence.js) belum termuat.', 'error');
  }
  openDopenPolygonModal({
    mode: 'point',
    title: `Pilih Titik Posko Bengkel ${zoneName}`,
    defaultSearch: zoneName,
    latInputId: `pitLat-${zoneId}`,
    lngInputId: `pitLng-${zoneId}`,
    centerLat: lat,
    centerLng: lng
  });
}

function openLandmarkPointPicker(zoneName, fallbackLat, fallbackLng) {
  const lat = Number(document.getElementById('lmLat')?.value) || Number(fallbackLat) || -8.3872;
  const lng = Number(document.getElementById('lmLng')?.value) || Number(fallbackLng) || 123.1686;
  if (typeof openDopenPolygonModal !== 'function') {
    return showDopenToast('Modul peta (app-geofence.js) belum termuat.', 'error');
  }
  openDopenPolygonModal({
    mode: 'point',
    title: `Pilih Titik Patokan Lokal • ${zoneName}`,
    defaultSearch: zoneName,
    latInputId: 'lmLat',
    lngInputId: 'lmLng',
    centerLat: lat,
    centerLng: lng
  });
}

async function addZoneLandmark(zoneId, zoneName) {
  const name = document.getElementById('lmName')?.value.trim();
  const category = document.getElementById('lmCategory')?.value || 'umum';
  const lat = Number(document.getElementById('lmLat')?.value);
  const lng = Number(document.getElementById('lmLng')?.value);

  if (!name || !lat || !lng) {
    return showDopenToast('Isi nama patokan lalu klik "Pilih Titik di Peta"!', 'error');
  }

  const { error } = await window.sb.from('zone_landmarks').insert([{
    zone_id: zoneId,
    name,
    category,
    lat,
    lng
  }]);

  if (error) return showDopenAlert('Gagal Simpan Patokan Lokal', error.message);
  await logAdminActivity('ADD_LANDMARK', `${zoneName} • ${name}`, `Kategori ${category} (${lat}, ${lng})`, zoneId);
  showDopenToast(`Patokan "${name}" ditambahkan ke tombol cepat pelanggan!`);
  renderAdminSettingsTab();
}

async function deleteZoneLandmark(id, lmName, zoneId) {
  const { error } = await window.sb.from('zone_landmarks').delete().eq('id', id);
  if (error) return showDopenAlert('Gagal Hapus Patokan', error.message);
  await logAdminActivity('DELETE_LANDMARK', lmName, 'Patokan lokal dihapus', zoneId);
  showDopenToast(`Patokan "${lmName}" dihapus.`);
  renderAdminSettingsTab();
}

function renderZoneLandmarksCardHtml(zoneObj, landmarksList) {
  if (typeof renderEnhancedZoneLandmarksCardHtml === 'function') {
    return renderEnhancedZoneLandmarksCardHtml(zoneObj, landmarksList);
  }
  const zLandmarks = (landmarksList || []).filter(l => l.zone_id === zoneObj.id);
  return `
    <div class="bg-white border-2 border-amber-400 rounded-3xl p-4 text-xs shadow-sm space-y-3 animate-dopen-card">
      <div class="flex flex-wrap justify-between items-center gap-2 pb-2.5 border-b border-slate-200">
        <div>
          <span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-black text-[9px] uppercase">RAMAH PENGGUNA &amp; PENCARIAN SUARA</span>
          <div class="font-black text-sm text-dopen mt-1">Database Patokan Lokal (POI) • ${zoneObj.zone_name} (${zLandmarks.length})</div>
        </div>
        <button type="button" onclick="openLandmarkPointPicker('${escJsStr(zoneObj.zone_name)}', ${Number(zoneObj.center_lat) || -8.3872}, ${Number(zoneObj.center_lng) || 123.1686})" class="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-dopen text-amber-300 font-black text-[11px] border border-amber-400 shrink-0">
          📍 Pilih Titik di Peta
        </button>
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="space-y-2">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input id="lmName" type="text" placeholder="Nama Patokan..." class="dopen-input" />
            <select id="lmCategory" class="dopen-input">
              ${LANDMARK_CATEGORIES.map(c => `<option value="${c.key}">${c.icon} ${c.label}</option>`).join('')}
            </select>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <input id="lmLat" type="number" step="any" placeholder="Latitude" class="dopen-input" />
            <input id="lmLng" type="number" step="any" placeholder="Longitude" class="dopen-input" />
          </div>
          <button type="button" onclick="addZoneLandmark('${zoneObj.id}', '${escJsStr(zoneObj.zone_name)}')" class="w-full bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">+ Tambah Patokan Lokal</button>
        </div>
        <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-1.5 max-h-48 overflow-y-auto">
          ${zLandmarks.map(lm => `
            <div class="p-2 bg-white border border-slate-200 rounded-xl flex justify-between items-center gap-2">
              <div class="font-extrabold text-slate-800 truncate">${getLandmarkIcon(lm.category)} ${escAttr(lm.name)}</div>
              <button type="button" onclick="deleteZoneLandmark('${lm.id}', '${escJsStr(lm.name)}', '${zoneObj.id}')" class="px-2.5 py-1 rounded-lg bg-slate-200 text-slate-700 font-bold text-[10px]">Hapus</button>
            </div>
          `).join('') || '<p class="text-[11px] text-slate-400 text-center py-5">Belum ada patokan lokal.</p>'}
        </div>
      </div>
    </div>
  `;
}

async function toggleZoneActiveStatus(zoneId, zoneName, currentlyActive) {
  if (!isSuperAdmin()) return showDopenToast('Hanya Super Admin yang dapat mengubah status wilayah.', 'error');
  const nextActive = !currentlyActive;

  const ok = await showDopenConfirm(
    nextActive ? `Aktifkan Wilayah ${zoneName}?` : `Nonaktifkan Wilayah ${zoneName}?`,
    nextActive
      ? `Layanan Dopen di <strong>${zoneName}</strong> akan langsung terbuka untuk Pelanggan, Driver, dan UMKM sesuai batas poligon/radius yang tersimpan.`
      : `Wilayah <strong>${zoneName}</strong> akan masuk ke <strong>Mode Draft (Nonaktif)</strong>. Warga di lokasi ini sementara akan melihat kartu Sapaan Bahasa Daerah (Suara Ekspansi) hingga Anda aktifkan kembali.`,
    nextActive ? 'Ya, Aktifkan' : 'Ya, Nonaktifkan',
    'Batal'
  );
  if (!ok) return;

  const { error } = await window.sb.from('service_zones').update({ is_active: nextActive }).eq('id', zoneId);
  if (error) return showDopenAlert('Gagal Mengubah Status Wilayah', error.message);

  await refreshCachedActiveZones();
  await logAdminActivity('TOGGLE_CITY_STATUS', zoneName, nextActive ? 'Wilayah DIAKTIFKAN (Live)' : 'Wilayah DINONAKTIFKAN (Mode Draft)', zoneId);
  showDopenToast(nextActive ? `Wilayah ${zoneName} resmi AKTIF!` : `Wilayah ${zoneName} masuk ke Mode Draft (NONAKTIF).`);
  renderAdminSettingsTab();
}

async function renderAdminSettingsTab() {
  toggleCustomerMapPicker(false);
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');
  const isSuper = isSuperAdmin();

  if (typeof setDopenLoading === 'function') setDopenLoading(true);
  try {
    if (!isSuper) {
      const myZoneId = st.profile?.assigned_zone_id;
      const [{ data: myZone }, { data: myLandmarks }] = myZoneId
        ? await Promise.all([
            window.sb.from('service_zones').select('*').eq('id', myZoneId).single(),
            window.sb.from('zone_landmarks').select('*').eq('zone_id', myZoneId).order('name', { ascending: true })
          ])
        : [{ data: null }, { data: [] }];

      if (!myZone) {
        panel.innerHTML = `
          ${renderEmbeddedUserStrip()}
          <div class="bg-amber-50 border-2 border-amber-400 rounded-3xl p-6 text-center text-xs text-amber-900 font-bold">
            Wilayah tugas Admin Kota Anda belum ditetapkan oleh Super Admin.
          </div>
        `;
        return;
      }

      const cityName = myZone.zone_name;
      const bgEnabled = Boolean(myZone.enabled_services?.beauty_grooming);

      panel.innerHTML = `
        ${renderEmbeddedUserStrip()}
        <div class="bg-gradient-to-r from-[#051E4A] to-[#1264D8] text-white rounded-3xl p-4 mb-4 border-2 border-amber-400 shadow-md animate-dopen-card">
          <div class="text-[10px] font-black uppercase tracking-widest text-amber-300">Pusat Kendali Wilayah</div>
          <h3 class="text-lg font-black">Pengaturan Operasional, Beauty &amp; Patokan • ${cityName}</h3>
          <div class="text-[11px] text-blue-200 mt-0.5">Kelola mode order, jam rawan, verifikasi &amp; buku kas Beauty &amp; Grooming, serta database patokan warga.</div>
        </div>

        <!-- KARTU BEAUTY & GROOMING KHUSUS ADMIN KOTA + BADGE ANGKA MENUNGGU -->
        <div class="bg-white border-2 border-amber-400 rounded-3xl p-4 mb-4 text-xs shadow-sm space-y-3 animate-dopen-card">
          <div class="flex flex-wrap justify-between items-center gap-2">
            <div>
              <div class="flex items-center gap-1.5">
                <span class="px-2 py-0.5 rounded font-black text-[9px] uppercase ${bgEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}">${bgEnabled ? '✓ LAYANAN AKTIF' : 'BELUM DIAKTIFKAN PUSAT'}</span>
                <span class="px-2 py-0.5 rounded bg-blue-50 text-dopen font-black text-[9px] uppercase">BARBER • SALON • MUA</span>
              </div>
              <div class="font-black text-sm text-dopen mt-1">Beauty &amp; Grooming • ${cityName}</div>
              <div class="text-[10px] text-slate-500">Min. Saldo Aktivasi: <strong>${moneyFmt(myZone.beauty_min_active_balance ?? 20000)}</strong> • Potong/order: Barber ${moneyFmt(myZone.beauty_fee_barber ?? 2000)} / Salon ${moneyFmt(myZone.beauty_fee_salon ?? 3000)} / MUA ${moneyFmt(myZone.beauty_fee_makeup ?? 10000)}</div>
            </div>
            <div class="flex flex-wrap gap-2">
              <button type="button" onclick="openAdminBeautyProvidersModal('${myZone.id}', '${escJsStr(cityName)}')" class="relative inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-dopen hover:bg-blue-700 text-white font-black text-[11px] border border-amber-400 shadow">
                <span>💈 Kelola &amp; Verifikasi Mitra</span>
                <span data-bg-badge="zone_providers" data-bg-zone="${myZone.id}" class="hidden px-1.5 py-0.5 rounded-full bg-red-500 text-white font-black text-[9px] animate-pulse">0</span>
              </button>
              <button type="button" onclick="openAdminBeautyCashbookModal('${myZone.id}', '${escJsStr(cityName)}', 'pending')" class="relative inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[11px] shadow">
                <span>📒 Buku Kas &amp; Booking</span>
                <span data-bg-badge="zone_bookings" data-bg-zone="${myZone.id}" class="hidden px-1.5 py-0.5 rounded-full bg-red-500 text-white font-black text-[9px] animate-pulse">0</span>
              </button>
            </div>
          </div>
        </div>

        <div class="bg-white border-2 border-slate-200 rounded-3xl p-5 mb-4 space-y-4 text-xs shadow-sm animate-dopen-card">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div class="p-4 bg-blue-50/60 rounded-2xl border border-blue-200 space-y-2.5">
              <div class="font-black text-dopen text-sm">Mode Distribusi Order</div>
              <select id="cityDispatchMode-${myZone.id}" class="dopen-input">
                <option value="open_radar" ${myZone.dispatch_mode !== 'auto_fair' ? 'selected' : ''}>Mode Normal (Rebutan Radar)</option>
                <option value="auto_fair" ${myZone.dispatch_mode === 'auto_fair' ? 'selected' : ''}>Auto-Dispatch Adil (Antrean &amp; Jarak)</option>
              </select>
              <label class="flex items-center gap-2 font-bold text-slate-700 pt-1 cursor-pointer">
                <input id="cityFairActive-${myZone.id}" type="checkbox" ${myZone.fair_dispatch_active ? 'checked' : ''} class="accent-blue-600" />
                <span>Paksa Aktifkan Auto-Dispatch Adil Sekarang</span>
              </label>
            </div>

            <div class="p-4 bg-amber-50/70 rounded-2xl border border-amber-300 space-y-2.5">
              <div class="font-black text-amber-900 text-sm">Status Jam Rawan / Darurat Keamanan</div>
              <label class="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                <input id="cityCurfewEnabled-${myZone.id}" type="checkbox" ${myZone.curfew_enabled ? 'checked' : ''} class="accent-amber-600" />
                <span>Nonaktifkan Layanan (Darurat / Jam Rawan)</span>
              </label>
              <div class="grid grid-cols-2 gap-2">
                <div><span class="text-[10px] text-slate-500 font-bold">Mulai Jam (0-23)</span><input id="cityCurfewStart-${myZone.id}" type="number" min="0" max="23" value="${myZone.curfew_start_hour ?? 22}" class="dopen-input mt-0.5" /></div>
                <div><span class="text-[10px] text-slate-500 font-bold">Selesai Jam (0-23)</span><input id="cityCurfewEnd-${myZone.id}" type="number" min="0" max="23" value="${myZone.curfew_end_hour ?? 5}" class="dopen-input mt-0.5" /></div>
              </div>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div>
              <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Pesan Santun Saat Layanan Nonaktif / Jam Rawan</label>
              <input id="cityCurfewNotice-${myZone.id}" type="text" value="${escAttr(myZone.curfew_notice)}" placeholder="Pesan santun ke pelanggan &amp; driver..." class="dopen-input mt-0.5" />
            </div>
            <div>
              <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Pengumuman Lokal Kota (${cityName})</label>
              <input id="cityLocalNotice-${myZone.id}" type="text" value="${escAttr(myZone.city_notice)}" placeholder="cth: Info pengalihan jalan, cuaca ekstrem, jam posko..." class="dopen-input mt-0.5" />
            </div>
          </div>

          <button onclick="saveCityOperationsControl('${myZone.id}', '${escJsStr(cityName)}')" class="w-full bg-dopen hover:bg-blue-700 text-white font-extrabold py-3 rounded-2xl border-2 border-amber-400 shadow text-xs transition">
            Simpan Semua Pengaturan ${cityName}
          </button>
        </div>

        <div class="mb-4">${renderZoneLandmarksCardHtml(myZone, myLandmarks || [])}</div>

        <div class="bg-blue-50/70 border-2 border-amber-400 rounded-3xl p-4 text-xs space-y-2.5 shadow-sm animate-dopen-card">
          <div class="flex justify-between items-center">
            <div class="font-black text-sm text-dopen">SOP Standar Atribut, Branding &amp; Pencairan (${cityName})</div>
            <span class="px-2 py-0.5 rounded-lg bg-slate-800 text-amber-300 font-black text-[9px] uppercase">Ketetapan Pusat</span>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <div class="bg-white rounded-2xl p-3 border border-blue-200 space-y-1">
              <div class="font-black text-dopen">Dopen Kit Motor (${moneyFmt(myZone.kit_price_motor ?? 200000)})</div>
              <div class="text-slate-600">${myZone.kit_items_motor || '1x Jaket Resmi Dopen, 1x Helm SNI Dopen, 1x ID Card & Lanyard'}</div>
              <div class="text-[10px] font-bold text-amber-700 pt-1">DP Min ${myZone.kit_dp_pct ?? 50}% • Cicilan otomatis ${moneyFmt(myZone.kit_deduct_per_trip ?? 2000)}/trip</div>
            </div>
            <div class="bg-white rounded-2xl p-3 border border-blue-200 space-y-1">
              <div class="font-black text-dopen">Dopen Car Kit (${moneyFmt(myZone.kit_price_car ?? 150000)})</div>
              <div class="text-slate-600">${myZone.kit_items_car || '2x Kaos Polo Dopen, 1x ID Card & Lanyard, 1x Stiker Kaca QR Dopen'}</div>
              <div class="text-[10px] font-bold text-emerald-700 pt-1">Stiker Branding: ${myZone.car_branding_items || 'One-Way Vision + Pintu Samping'} (Min. ${myZone.car_branding_min_trips ?? 15} trip, cek foto tiap ${myZone.car_branding_verify_days ?? 30} hari)</div>
            </div>
          </div>
          <div class="bg-white rounded-2xl p-3 border border-slate-200 flex flex-wrap justify-between gap-2 text-[11px]">
            <span>Bank Utama Gratis Admin: <strong class="text-dopen">${myZone.primary_payout_bank || 'BRI'}</strong> (Bank lain BI-FAST ${moneyFmt(myZone.other_bank_admin_fee ?? 2500)})</span>
            <span>Min. Tarik: <strong>${moneyFmt(myZone.min_withdraw_amount ?? 50000)}</strong> • Jadwal: <strong>${myZone.payout_schedule_note || '11.00 & 16.00 WITA'}</strong></span>
          </div>
        </div>
      `;

      if (typeof refreshAdminBeautyBadges === 'function') refreshAdminBeautyBadges();
      return;
    }

    // ---------------- PENGATURAN SUPER ADMIN (4 SUB-TAB RAMPING) ----------------
    const [{ data: zones }, { data: bgSetting }, { data: usersList }, { data: terrainList }, { data: regPresets }, { data: allLandmarks }] = await Promise.all([
      window.sb.from('service_zones').select('*').order('created_at', { ascending: true }),
      window.sb.from('app_settings').select('setting_value').eq('setting_key', 'login_bg_url').single(),
      window.sb.from('profiles').select('id, full_name, role, assigned_zone_id').order('full_name', { ascending: true }),
      window.sb.from('zone_terrain_surcharges').select('*').order('created_at', { ascending: false }),
      window.sb.from('regional_greetings').select('region_name, center_lat, center_lng, radius_km').order('region_name', { ascending: true }),
      window.sb.from('zone_landmarks').select('*').order('name', { ascending: true })
    ]);

    const allZones = zones || [];
    const activeCount = allZones.filter(z => z.is_active).length;
    const draftCount = allZones.length - activeCount;
    const zoneMap = Object.fromEntries(allZones.map(z => [z.id, z.zone_name]));
    const candidates = (usersList || []).filter(u => u.id !== st.user.id && u.role !== 'super_admin');
    const terrains = terrainList || [];
    const nttPresets = regPresets || [];
    const landmarks = allLandmarks || [];
    window.DOPEN_DRAFT_POLYGON = null;

    if (!selectedPricingZoneId && allZones.length > 0) selectedPricingZoneId = allZones[0].id;
    const pz = allZones.find(z => z.id === selectedPricingZoneId) || allZones[0] || null;

    if (!selectedOpsZoneId && allZones.length > 0) selectedOpsZoneId = allZones[0].id;
    const oz = allZones.find(z => z.id === selectedOpsZoneId) || allZones[0] || null;

    const renderSelectedZoneControl = (z) => {
      if (!z) return '<p class="text-xs text-slate-400 text-center py-8">Belum ada wilayah terdaftar. Buka wilayah baru di tab Wilayah Baru &amp; RBAC.</p>';
      const svcFlags = parseZoneServices(z.enabled_services);
      const hasPoly = typeof hasZonePolygon === 'function'
        ? hasZonePolygon(z.polygon_coords)
        : (Array.isArray(z.polygon_coords) && z.polygon_coords.length >= 3);
      const polySummary = hasPoly
        ? (typeof getZonePolygonSummary === 'function' ? getZonePolygonSummary(z.polygon_coords) : '✓ POLIGON AKTIF')
        : `MODE RADIUS (${z.radius_km ?? 35} KM)`;
      const isLive = Boolean(z.is_active);

      return `
        <div class="p-4 rounded-3xl text-xs space-y-3.5 shadow-sm border-2 transition mb-4 animate-dopen-card ${isLive ? 'bg-white border-amber-400' : 'bg-slate-50/90 border-dashed border-slate-400'}">
          <div class="flex flex-wrap justify-between items-center gap-2.5 pb-3 border-b border-slate-200">
            <div class="flex flex-wrap items-center gap-2">
              <select onchange="selectedOpsZoneId=this.value; renderAdminSettingsTab();" class="px-3.5 py-2 rounded-xl bg-blue-50 text-dopen font-black text-xs border-2 border-amber-400">
                ${allZones.map(item => `<option value="${item.id}" ${item.id === z.id ? 'selected' : ''}>${item.is_active ? '🟢' : '⚪'} ${item.zone_name}${item.is_active ? '' : ' (DRAFT)'}</option>`).join('')}
              </select>

              <button
                type="button"
                onclick="toggleZoneActiveStatus('${z.id}', '${escJsStr(z.zone_name)}', ${isLive})"
                class="inline-flex items-center gap-2 pl-2.5 pr-1.5 py-1.5 rounded-full font-black text-[10px] border transition active:scale-95 ${isLive ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-400' : 'bg-slate-200 hover:bg-slate-300 text-slate-700 border-slate-400'}"
              >
                <span>${isLive ? 'AKTIF' : 'NONAKTIF (DRAFT)'}</span>
                <span class="w-8 h-4 rounded-full p-0.5 flex items-center transition ${isLive ? 'bg-emerald-500 justify-end' : 'bg-slate-400 justify-start'}">
                  <span class="w-3 h-3 rounded-full bg-white shadow"></span>
                </span>
              </button>

              <span class="px-2 py-1 rounded-lg font-black text-[10px] uppercase ${hasPoly ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}">
                ${polySummary}
              </span>
              ${z.landmass_group ? `<span class="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold text-[10px]">🏝️ ${escAttr(z.landmass_group)}</span>` : ''}
            </div>

            <div class="flex items-center gap-2">
              ${typeof dopenHelpBtn === 'function' ? dopenHelpBtn('zone_ops') : ''}
              <button type="button" onclick="openExistingZonePolygonEditor('${z.id}')" class="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-dopen text-amber-300 font-black text-[11px] border border-amber-400 shadow-sm transition">
                🗺️ ${hasPoly ? 'Edit Peta Poligon' : 'Gambar Poligon'} Full-Screen
              </button>
            </div>
          </div>

          ${!isLive ? `
            <div class="p-2.5 bg-amber-50 border border-amber-300 rounded-xl text-[11px] text-amber-900 font-semibold">
              Wilayah <strong>${z.zone_name}</strong> sedang dalam <strong>Mode Draft (Nonaktif)</strong>. Anda bebas menyempurnakan peta poligon, patokan lokal, &amp; tarif dulu sampai saklar digeser ke <strong>AKTIF</strong>.
            </div>
          ` : ''}

          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            <div class="p-3 bg-blue-50/70 rounded-2xl border border-blue-200 space-y-2">
              <div class="font-extrabold text-dopen">1. Batas Wilayah, Grup &amp; Kapasitas</div>
              <div>
                <label class="text-[10px] text-slate-500 font-bold">Grup Daratan / Pulau</label>
                <input id="landmass-${z.id}" type="text" value="${escAttr(z.landmass_group || '')}" placeholder="cth: Daratan Timor / Pulau Adonara" class="dopen-input mt-0.5" />
              </div>
              <div class="grid grid-cols-3 gap-1.5">
                <div><label class="text-[9px] text-slate-500 font-bold">Radius (KM)</label><input id="radKm-${z.id}" type="number" value="${z.radius_km ?? 35}" class="dopen-input mt-0.5" /></div>
                <div><label class="text-[9px] text-slate-500 font-bold">Max Driver</label><input id="maxDrv-${z.id}" type="number" value="${z.max_online_drivers ?? 50}" class="dopen-input mt-0.5" /></div>
                <div><label class="text-[9px] text-slate-500 font-bold">No. Darurat</label><input id="emgPhone-${z.id}" type="text" value="${z.emergency_phone || '110'}" class="dopen-input mt-0.5" /></div>
              </div>
            </div>

            <div class="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
              <div class="font-extrabold text-slate-800">2. Rekening 1 Pintu, Plafon &amp; Selfie</div>
              <input id="hqAcc-${z.id}" type="text" value="${escAttr(z.hq_bank_account || 'Rekening Resmi Dopen (1 Pintu Pusat)')}" placeholder="Info rekening 1 pintu" class="dopen-input" />
              <div>
                <span class="text-[10px] text-slate-500 font-bold">Plafon Top-Up Harian Admin Kota (Rp)</span>
                <input id="dailyCap-${z.id}" type="number" value="${z.daily_admin_approval_cap ?? 500000}" class="dopen-input mt-0.5" />
              </div>
              <label class="flex items-center gap-2 font-bold text-slate-700 cursor-pointer pt-0.5">
                <input id="selfieChk-${z.id}" type="checkbox" ${z.selfie_check_enabled ? 'checked' : ''} class="accent-blue-600" />
                <span>Wajib Selfie Harian Driver</span>
              </label>
            </div>

            <div class="p-3 bg-slate-50 rounded-2xl border border-blue-200 space-y-2">
              <div class="font-extrabold text-dopen">3. Distribusi Order &amp; Auto-Dispatch</div>
              <select id="dispMode-${z.id}" class="dopen-input">
                <option value="open_radar" ${z.dispatch_mode !== 'auto_fair' ? 'selected' : ''}>Mode Normal (Rebutan Radar)</option>
                <option value="auto_fair" ${z.dispatch_mode === 'auto_fair' ? 'selected' : ''}>Auto-Dispatch Adil (Antrean)</option>
              </select>
              <div class="grid grid-cols-2 gap-1.5">
                <div><span class="text-[9px] text-slate-500 font-bold">Jam Mulai Adil</span><input id="fairStart-${z.id}" type="number" min="0" max="23" value="${z.fair_dispatch_start_hour ?? 11}" class="dopen-input mt-0.5" /></div>
                <div><span class="text-[9px] text-slate-500 font-bold">Jam Selesai Adil</span><input id="fairEnd-${z.id}" type="number" min="0" max="23" value="${z.fair_dispatch_end_hour ?? 14}" class="dopen-input mt-0.5" /></div>
              </div>
              <label class="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                <input id="fairForce-${z.id}" type="checkbox" ${z.fair_dispatch_active ? 'checked' : ''} class="accent-blue-600" />
                <span>Paksa Aktifkan Sekarang</span>
              </label>
            </div>

            <div class="p-3 bg-amber-50/80 rounded-2xl border border-amber-300 space-y-2">
              <div class="font-extrabold text-amber-900">4. Jam Rawan &amp; Darurat Keamanan</div>
              <label class="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                <input id="curfewEn-${z.id}" type="checkbox" ${z.curfew_enabled ? 'checked' : ''} class="accent-amber-600" />
                <span>Aktifkan Mode Jam Rawan</span>
              </label>
              <div class="grid grid-cols-2 gap-1.5">
                <div><span class="text-[9px] text-slate-500 font-bold">Mulai Jam</span><input id="curfewS-${z.id}" type="number" min="0" max="23" value="${z.curfew_start_hour ?? 22}" class="dopen-input mt-0.5" /></div>
                <div><span class="text-[9px] text-slate-500 font-bold">Selesai Jam</span><input id="curfewE-${z.id}" type="number" min="0" max="23" value="${z.curfew_end_hour ?? 5}" class="dopen-input mt-0.5" /></div>
              </div>
              <input id="curfewMsg-${z.id}" type="text" value="${escAttr(z.curfew_notice)}" placeholder="Pesan santun ke pelanggan &amp; driver..." class="dopen-input" />
            </div>

            <div class="p-3 bg-slate-50 rounded-2xl border border-slate-200 flex flex-col justify-between">
              <div>
                <div class="font-extrabold text-slate-800 mb-2">5. Layanan Aktif di ${z.zone_name}</div>
                <div class="grid grid-cols-2 gap-1.5">
                  ${ALL_SERVICE_FLAGS.map(sf => `
                    <label class="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 cursor-pointer">
                      <input type="checkbox" id="svc-${z.id}-${sf.key}" ${svcFlags[sf.key] ? 'checked' : ''} class="accent-blue-600" />
                      <span>${sf.label}</span>
                    </label>
                  `).join('')}
                </div>
              </div>
              <div class="grid grid-cols-2 gap-1.5 mt-2.5">
                <button type="button" onclick="openAdminBeautyProvidersModal('${z.id}', '${escJsStr(z.zone_name)}')" class="inline-flex items-center justify-center gap-1 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-dopen border border-blue-200 font-black text-[10px]">
                  <span>💈 Mitra Beauty</span>
                  <span data-bg-badge="zone_providers" data-bg-zone="${z.id}" class="hidden px-1.5 py-0.2 rounded-full bg-red-500 text-white font-black text-[9px] animate-pulse">0</span>
                </button>
                <button type="button" onclick="openAdminBeautyCashbookModal('${z.id}', '${escJsStr(z.zone_name)}', 'pending')" class="inline-flex items-center justify-center gap-1 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-black text-[10px]">
                  <span>📒 Buku Kas</span>
                  <span data-bg-badge="zone_bookings" data-bg-zone="${z.id}" class="hidden px-1.5 py-0.2 rounded-full bg-red-500 text-white font-black text-[9px] animate-pulse">0</span>
                </button>
              </div>
            </div>

            <div class="p-3 bg-indigo-50/80 rounded-2xl border border-indigo-300 space-y-2">
              <div class="flex justify-between items-center gap-1">
                <div class="font-extrabold text-indigo-900">6. 🔧 Dopen Pitstop</div>
                <button type="button" onclick="openPitstopPointPicker('${z.id}', '${escJsStr(z.zone_name)}', ${Number(z.center_lat) || -10.1772}, ${Number(z.center_lng) || 123.6070})" class="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[9px] shrink-0">📍 Pilih di Peta</button>
              </div>
              <label class="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                <input id="pitEn-${z.id}" type="checkbox" ${z.pitstop_enabled ? 'checked' : ''} class="accent-indigo-600" />
                <span>Aktifkan Pitstop &amp; Odometer</span>
              </label>
              <input id="pitName-${z.id}" type="text" value="${escAttr(z.pitstop_name || 'Dopen Pitstop ' + z.zone_name)}" placeholder="Nama Posko Bengkel" class="dopen-input" />
              <div class="grid grid-cols-2 gap-1.5">
                <div><span class="text-[9px] text-slate-500">Lat Bengkel</span><input id="pitLat-${z.id}" type="number" step="any" value="${z.pitstop_lat ?? ''}" placeholder="-10.1772" class="dopen-input" /></div>
                <div><span class="text-[9px] text-slate-500">Lng Bengkel</span><input id="pitLng-${z.id}" type="number" step="any" value="${z.pitstop_lng ?? ''}" placeholder="123.6070" class="dopen-input" /></div>
                <div><span class="text-[9px] text-slate-500">Geofence (m)</span><input id="pitGeo-${z.id}" type="number" min="30" value="${z.pitstop_geofence_meters ?? 150}" class="dopen-input" /></div>
                <div><span class="text-[9px] text-slate-500">Oli (KM)</span><input id="pitOilKm-${z.id}" type="number" min="500" value="${z.pitstop_oil_interval_km ?? 2000}" class="dopen-input" /></div>
              </div>
            </div>
          </div>

          <button onclick="updateZoneConfig('${z.id}', '${escJsStr(z.zone_name)}')" class="w-full bg-dopen hover:bg-blue-700 text-white py-3 rounded-2xl font-black border-2 border-amber-400 shadow transition">
            Simpan Semua Pengaturan Operasional • ${z.zone_name}
          </button>
        </div>

        ${renderZoneLandmarksCardHtml(z, landmarks)}
      `;
    };

    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}

      <div class="bg-gradient-to-r from-[#051E4A] to-[#1264D8] text-white rounded-3xl p-4 mb-4 border-2 border-amber-400 shadow-md flex flex-wrap justify-between items-center gap-3 animate-dopen-card">
        <div>
          <div class="flex items-center gap-2">
            <span class="text-[10px] font-black uppercase tracking-widest text-amber-300">Pusat Kendali Sistem Global</span>
            <span class="px-2 py-0.5 rounded-md bg-emerald-400/20 border border-emerald-300/50 text-emerald-200 font-black text-[9px]">${activeCount} Aktif${draftCount > 0 ? ` • ${draftCount} Draft` : ''}</span>
          </div>
          <h3 class="text-lg font-black">Pengaturan Tarif, Wilayah &amp; Multi-Kota</h3>
        </div>
        <div class="flex flex-wrap gap-1.5 bg-white/15 p-1 rounded-2xl border border-white/25">
          <button onclick="adminSettingsSubTab='pricing'; renderAdminSettingsTab();" class="px-3 py-2 rounded-xl text-xs font-black transition ${adminSettingsSubTab === 'pricing' ? 'bg-amber-400 text-slate-900 shadow' : 'text-white hover:bg-white/10'}">Tarif &amp; Kebijakan</button>
          <button onclick="adminSettingsSubTab='zones'; renderAdminSettingsTab();" class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-black transition ${adminSettingsSubTab === 'zones' ? 'bg-amber-400 text-slate-900 shadow' : 'text-white hover:bg-white/10'}">
            <span>Kontrol Wilayah &amp; Peta (${allZones.length})</span>
            <span data-bg-badge="global_total" class="hidden px-1.5 py-0.5 rounded-full bg-red-500 text-white font-black text-[9px] animate-pulse">0</span>
          </button>
          <button onclick="adminSettingsSubTab='ops'; renderAdminSettingsTab();" class="px-3 py-2 rounded-xl text-xs font-black transition ${adminSettingsSubTab === 'ops' ? 'bg-amber-400 text-slate-900 shadow' : 'text-white hover:bg-white/10'}">Wilayah Baru &amp; RBAC</button>
          <button onclick="adminSettingsSubTab='greetings'; renderAdminSettingsTab();" class="px-3 py-2 rounded-xl text-xs font-black transition ${adminSettingsSubTab === 'greetings' ? 'bg-amber-400 text-slate-900 shadow' : 'text-white hover:bg-white/10'}">Sapaan &amp; Ekspansi</button>
        </div>
      </div>

      ${adminSettingsSubTab === 'greetings' ? `<div id="adminRegionalGreetingsContainer"></div>` : adminSettingsSubTab === 'zones' ? `
        ${renderSelectedZoneControl(oz)}
      ` : adminSettingsSubTab === 'pricing' ? `
        ${pz ? `
          <div class="bg-white border-2 border-amber-400 rounded-3xl p-4 lg:p-5 mb-4 shadow-sm space-y-4 text-xs animate-dopen-card">
            <div class="flex flex-wrap justify-between items-center gap-2 pb-3 border-b border-slate-200">
              <div>
                <div class="flex items-center gap-2">
                  <span class="px-2 py-0.5 rounded bg-dopen text-white font-black text-[9px] uppercase">KHUSUS ADMIN PUSAT</span>
                  ${!pz.is_active ? `<span class="px-2 py-0.5 rounded bg-slate-200 text-slate-700 font-black text-[9px] uppercase">MODE DRAFT</span>` : ''}
                  ${typeof dopenHelpBtn === 'function' ? dopenHelpBtn('pricing_cfg') : ''}
                </div>
                <div class="text-base font-black text-slate-900 mt-1">Kebijakan Tarif, Atribut &amp; Pencairan • ${pz.zone_name}</div>
              </div>
              <select onchange="selectedPricingZoneId=this.value; renderAdminSettingsTab();" class="px-3.5 py-2 rounded-xl bg-blue-50 text-dopen font-black text-xs border-2 border-amber-400">
                ${allZones.map(z => `<option value="${z.id}" ${z.id === pz.id ? 'selected' : ''}>Wilayah: ${z.zone_name}${z.is_active ? '' : ' (DRAFT)'}</option>`).join('')}
              </select>
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              <div class="p-4 bg-blue-50/50 border border-blue-200 rounded-2xl space-y-2.5 flex flex-col justify-between">
                <div class="font-black text-sm text-dopen">1. Tarif Dopen Motor &amp; Kurir</div>
                <div class="grid grid-cols-3 gap-2">
                  <div><label class="text-[10px] font-bold text-slate-500">Tarif Dasar (Rp)</label><input id="pzBaseBike" type="number" value="${pz.base_fare_bike ?? 5000}" class="dopen-input mt-0.5" /></div>
                  <div><label class="text-[10px] font-bold text-slate-500">Tarif / KM (Rp)</label><input id="pzKmBike" type="number" value="${pz.per_km_bike ?? 2500}" class="dopen-input mt-0.5" /></div>
                  <div><label class="text-[10px] font-bold text-slate-500">Tarif Min (Rp)</label><input id="pzMinBike" type="number" value="${pz.min_fare_bike ?? 8000}" class="dopen-input mt-0.5" /></div>
                </div>
              </div>

              <div class="p-4 bg-blue-50/50 border border-blue-200 rounded-2xl space-y-2.5 flex flex-col justify-between">
                <div class="font-black text-sm text-dopen">2. Tarif Dopen Car (Mobil)</div>
                <div class="grid grid-cols-3 gap-2">
                  <div><label class="text-[10px] font-bold text-slate-500">Tarif Dasar (Rp)</label><input id="pzBaseCar" type="number" value="${pz.base_fare_car ?? 10000}" class="dopen-input mt-0.5" /></div>
                  <div><label class="text-[10px] font-bold text-slate-500">Tarif / KM (Rp)</label><input id="pzKmCar" type="number" value="${pz.per_km_car ?? 4500}" class="dopen-input mt-0.5" /></div>
                  <div><label class="text-[10px] font-bold text-slate-500">Tarif Min (Rp)</label><input id="pzMinCar" type="number" value="${pz.min_fare_car ?? 15000}" class="dopen-input mt-0.5" /></div>
                </div>
              </div>

              <div class="p-4 bg-emerald-50/60 border border-emerald-300 rounded-2xl space-y-2.5 flex flex-col justify-between">
                <div class="font-black text-sm text-emerald-900">3. Skema Komisi Platform (%)</div>
                <div class="grid grid-cols-2 gap-2">
                  <div><label class="text-[10px] font-bold text-slate-600">Komisi Driver Motor (%)</label><input id="pzCommMotor" type="number" min="0" max="50" value="${pz.commission_pct ?? 15}" class="dopen-input mt-0.5" /></div>
                  <div><label class="text-[10px] font-bold text-slate-600">Komisi Mitra UMKM (%)</label><input id="pzCommMerch" type="number" min="0" max="50" value="${pz.merchant_commission_pct ?? 10}" class="dopen-input mt-0.5" /></div>
                  <div><label class="text-[10px] font-bold text-slate-600">Mobil Standar / Polosan (%)</label><input id="pzCommCarStd" type="number" min="0" max="50" value="${pz.car_commission_standard_pct ?? 18}" class="dopen-input mt-0.5" /></div>
                  <div><label class="text-[10px] font-bold text-emerald-800">Mobil Branding Stiker (%)</label><input id="pzCommCarBrand" type="number" min="0" max="50" value="${pz.car_commission_branding_pct ?? 12}" class="dopen-input mt-0.5" /></div>
                </div>
              </div>

              <div class="p-4 bg-indigo-50/60 border border-indigo-200 rounded-2xl space-y-2.5 flex flex-col justify-between">
                <div class="font-black text-sm text-indigo-900">4. Standar Dopen Car Branding (Stiker Gratis)</div>
                <div class="space-y-2">
                  <div>
                    <label class="text-[10px] font-bold text-slate-600">Spesifikasi Stiker Branding (Ditanggung Perusahaan)</label>
                    <input id="pzBrandItems" type="text" value="${escAttr(pz.car_branding_items || 'Stiker One-Way Vision Kaca Belakang + Logo Pintu Kiri-Kanan (Ditanggung Dopen)')}" class="dopen-input mt-0.5" />
                  </div>
                  <div class="grid grid-cols-2 gap-2">
                    <div>
                      <label class="text-[10px] font-bold text-slate-600">Syarat Min. Trip Aktif</label>
                      <input id="pzBrandMinTrips" type="number" min="0" value="${pz.car_branding_min_trips ?? 15}" class="dopen-input mt-0.5" />
                    </div>
                    <div>
                      <label class="text-[10px] font-bold text-slate-600">Cek Ulang Foto Stiker (Hari)</label>
                      <input id="pzBrandVerifyDays" type="number" min="7" value="${pz.car_branding_verify_days ?? 30}" class="dopen-input mt-0.5" />
                    </div>
                  </div>
                </div>
              </div>

              <div class="p-4 bg-amber-50/70 border border-amber-300 rounded-2xl space-y-2.5 flex flex-col justify-between">
                <div class="font-black text-sm text-amber-900">5. Standar Dopen Kit &amp; Skema Cicilan</div>
                <div class="space-y-2">
                  <div class="grid grid-cols-2 gap-2">
                    <div><label class="text-[10px] font-bold text-slate-600">Harga Kit Motor (Rp)</label><input id="pzKitMotor" type="number" value="${pz.kit_price_motor ?? 200000}" class="dopen-input mt-0.5" /></div>
                    <div><label class="text-[10px] font-bold text-slate-600">Harga Car Kit / Polo (Rp)</label><input id="pzKitCar" type="number" value="${pz.kit_price_car ?? 150000}" class="dopen-input mt-0.5" /></div>
                    <div><label class="text-[10px] font-bold text-slate-600">DP Minimum (%)</label><input id="pzKitDp" type="number" min="0" max="100" value="${pz.kit_dp_pct ?? 50}" class="dopen-input mt-0.5" /></div>
                    <div><label class="text-[10px] font-bold text-slate-600">Potong Cicilan / Trip (Rp)</label><input id="pzKitDeduct" type="number" value="${pz.kit_deduct_per_trip ?? 2000}" class="dopen-input mt-0.5" /></div>
                  </div>
                  <div>
                    <label class="text-[10px] font-bold text-slate-600">Isi Paket Dopen Kit Motor (Resmi Pusat)</label>
                    <input id="pzKitItemsMotor" type="text" value="${escAttr(pz.kit_items_motor || '1x Jaket Resmi Dopen, 1x Helm SNI Dopen, 1x ID Card & Lanyard')}" class="dopen-input mt-0.5" />
                  </div>
                  <div>
                    <label class="text-[10px] font-bold text-slate-600">Isi Paket Dopen Car Kit (Resmi Pusat)</label>
                    <input id="pzKitItemsCar" type="text" value="${escAttr(pz.kit_items_car || '2x Kaos Polo Dopen, 1x ID Card & Lanyard, 1x Stiker Kaca QR Dopen')}" class="dopen-input mt-0.5" />
                  </div>
                </div>
              </div>

              <div class="p-4 bg-emerald-50/40 border border-emerald-200 rounded-2xl space-y-2.5 flex flex-col justify-between">
                <div class="font-black text-sm text-emerald-900">6. Kebijakan Penarikan Saldo &amp; Bank Utama (Rp 0 Admin)</div>
                <div class="space-y-2">
                  <div class="grid grid-cols-2 gap-2">
                    <div>
                      <label class="text-[10px] font-bold text-slate-600">Bank Utama Gratis Admin</label>
                      <select id="pzPrimaryBank" class="dopen-input mt-0.5">
                        ${['BRI', 'Bank NTT', 'Mandiri', 'BNI', 'BTN', 'BCA'].map(b => `<option value="${b}" ${(pz.primary_payout_bank || 'BRI') === b ? 'selected' : ''}>${b} (Zero Admin)</option>`).join('')}
                      </select>
                    </div>
                    <div>
                      <label class="text-[10px] font-bold text-slate-600">Biaya BI-FAST Bank Lain (Rp)</label>
                      <input id="pzOtherBankFee" type="number" min="0" value="${pz.other_bank_admin_fee ?? 2500}" class="dopen-input mt-0.5" />
                    </div>
                    <div>
                      <label class="text-[10px] font-bold text-slate-600">Min. Penarikan Saldo (Rp)</label>
                      <input id="pzMinWithdraw" type="number" min="10000" value="${pz.min_withdraw_amount ?? 50000}" class="dopen-input mt-0.5" />
                    </div>
                    <div>
                      <label class="text-[10px] font-bold text-slate-600">Min. Saldo Driver (Order Tunai)</label>
                      <input id="pzMinCashBal" type="number" min="0" value="${pz.min_driver_cash_balance ?? 10000}" class="dopen-input mt-0.5" />
                    </div>
                  </div>
                  <div>
                    <label class="text-[10px] font-bold text-slate-600">Jadwal Proses Pencairan Dana Mitra</label>
                    <input id="pzPayoutSchedule" type="text" value="${escAttr(pz.payout_schedule_note || 'Diproses 2x sehari pukul 11.00 & 16.00 WITA')}" class="dopen-input mt-0.5" />
                  </div>
                </div>
              </div>
            </div>

            <div class="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
              <div class="font-black text-sm text-slate-800">7. Proteksi, Plafon Kompensasi &amp; Rem Anti-Fraud (${pz.zone_name})</div>
              <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                <div>
                  <label class="text-[10px] font-bold text-slate-500">Kompensasi Batal Motor (%)</label>
                  <input id="pzCancelComp" type="number" min="0" max="80" value="${pz.cancel_compensation_pct ?? 40}" class="dopen-input mt-0.5" />
                </div>
                <div>
                  <label class="flex items-center gap-1.5 text-[10px] font-bold text-slate-700 cursor-pointer">
                    <input id="pzFictEn" type="checkbox" ${pz.fictitious_order_comp_enabled !== false ? 'checked' : ''} class="accent-blue-600" />
                    <span>Maks Order Fiktif Motor (Rp)</span>
                  </label>
                  <input id="pzFictMax" type="number" value="${pz.fictitious_order_max_comp ?? 50000}" class="dopen-input mt-0.5" />
                </div>
                <div>
                  <label class="flex items-center gap-1.5 text-[10px] font-bold text-slate-700 cursor-pointer">
                    <input id="pzTireEn" type="checkbox" ${pz.tire_repair_aid_enabled !== false ? 'checked' : ''} class="accent-blue-600" />
                    <span>Maks Tambal Ban Motor (Rp)</span>
                  </label>
                  <input id="pzTireMax" type="number" value="${pz.tire_repair_max_aid ?? 15000}" class="dopen-input mt-0.5" />
                </div>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-2 border-t border-slate-200">
                <div>
                  <label class="text-[10px] font-bold text-indigo-800">Maks Batal/Fiktif Mobil (Rp)</label>
                  <input id="pzCarCancelMax" type="number" value="${pz.car_cancel_max_comp ?? 15000}" class="dopen-input mt-0.5" />
                </div>
                <div>
                  <label class="text-[10px] font-bold text-indigo-800">Maks Tambal Ban Mobil (Rp)</label>
                  <input id="pzCarTireMax" type="number" value="${pz.car_tire_max_aid ?? 25000}" class="dopen-input mt-0.5" />
                </div>
                <div>
                  <label class="text-[10px] font-bold text-red-700">Maks Kuota Klaim / Mitra / Bln</label>
                  <input id="pzMaxClaimsMo" type="number" min="1" max="10" value="${pz.max_claims_per_month ?? 2}" class="dopen-input mt-0.5" />
                </div>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-2 border-t border-slate-200">
                <div>
                  <label class="text-[10px] font-bold text-amber-900">Ganti Modal Batal UMKM (%)</label>
                  <input id="pzMerchCompPct" type="number" min="0" max="100" value="${pz.merchant_cancel_comp_pct ?? 65}" class="dopen-input mt-0.5" />
                </div>
                <div>
                  <label class="text-[10px] font-bold text-amber-900">Maks Ganti Batal UMKM (Rp)</label>
                  <input id="pzMerchCompMax" type="number" value="${pz.merchant_cancel_max_comp ?? 60000}" class="dopen-input mt-0.5" />
                </div>
                <div>
                  <label class="text-[10px] font-bold text-emerald-800">Batas Wajib Non-Tunai UMKM (Rp)</label>
                  <input id="pzMerchCodMax" type="number" value="${pz.merchant_cod_max_amount ?? 75000}" class="dopen-input mt-0.5" />
                </div>
              </div>
            </div>

            <div class="p-4 bg-blue-50/70 border-2 border-blue-200 rounded-2xl space-y-2.5">
              <div class="flex flex-wrap justify-between items-center gap-2">
                <div class="font-black text-sm text-dopen">8. Beauty &amp; Grooming — Saldo Aktivasi &amp; Potongan Otomatis (${pz.zone_name})</div>
                <button type="button" onclick="openAdminBeautyCashbookModal('ALL', 'Semua Wilayah', 'pending')" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[10px] shadow">
                  <span>📒 Buku Kas &amp; Booking (Semua Kota)</span>
                  <span data-bg-badge="global_bookings" class="hidden px-1.5 py-0.5 rounded-full bg-red-500 text-white font-black text-[9px] animate-pulse">0</span>
                </button>
              </div>
              <div class="grid grid-cols-2 md:grid-cols-4 gap-2">
                <div>
                  <label class="text-[10px] font-bold text-slate-600">Min. Saldo Aktivasi (Rp)</label>
                  <input id="pzBeautyMinBal" type="number" min="0" value="${pz.beauty_min_active_balance ?? 20000}" class="dopen-input mt-0.5 bg-white" />
                </div>
                <div>
                  <label class="text-[10px] font-bold text-slate-600">Potong / Order Barber (Rp)</label>
                  <input id="pzBeautyFeeBarber" type="number" min="0" value="${pz.beauty_fee_barber ?? 2000}" class="dopen-input mt-0.5 bg-white" />
                </div>
                <div>
                  <label class="text-[10px] font-bold text-slate-600">Potong / Order Salon (Rp)</label>
                  <input id="pzBeautyFeeSalon" type="number" min="0" value="${pz.beauty_fee_salon ?? 3000}" class="dopen-input mt-0.5 bg-white" />
                </div>
                <div>
                  <label class="text-[10px] font-bold text-slate-600">Potong / Order MUA (Rp)</label>
                  <input id="pzBeautyFeeMakeup" type="number" min="0" value="${pz.beauty_fee_makeup ?? 10000}" class="dopen-input mt-0.5 bg-white" />
                </div>
              </div>
            </div>

            <button onclick="saveZonePricingConfig('${pz.id}', '${escJsStr(pz.zone_name)}')" class="w-full bg-dopen hover:bg-blue-700 text-white font-black py-3.5 rounded-2xl border-2 border-amber-400 shadow text-xs transition">
              Simpan Semua Kebijakan Pusat • ${pz.zone_name}
            </button>
          </div>
        ` : '<p class="text-xs text-slate-400 text-center py-6">Belum ada wilayah aktif.</p>'}

        <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 mb-4 text-xs shadow-sm animate-dopen-card">
          <div class="flex flex-wrap justify-between items-center gap-2 pb-3 mb-3 border-b border-slate-100">
            <div class="font-black text-sm text-dopen">Zona Tarif Khusus: Jalan Rusak &amp; Medan Berbukit</div>
            <div class="flex items-center gap-1.5">
              <button type="button" onclick="openTerrainPointPicker()" class="px-2.5 py-1 rounded-lg bg-blue-100 hover:bg-blue-200 text-dopen font-black text-[10px]">📍 Pilih Titik di Peta</button>
              ${typeof dopenHelpBtn === 'function' ? dopenHelpBtn('terrain_cfg') : ''}
            </div>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div class="space-y-2">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select id="terrainZoneId" class="dopen-input">
                  ${allZones.map(z => `<option value="${z.id}" ${z.id === pz?.id ? 'selected' : ''}>${z.zone_name}</option>`).join('')}
                </select>
                <input id="terrainAreaName" type="text" placeholder="Nama Lokasi / Tanjakan..." class="dopen-input" />
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select id="terrainType" class="dopen-input">
                  <option value="steep_hill">Medan Berbukit / Tanjakan</option>
                  <option value="damaged_road">Jalan Rusak / Berlubang</option>
                </select>
                <div class="grid grid-cols-2 gap-1.5">
                  <select id="terrainSurType" class="dopen-input">
                    <option value="percent">Tambahan (%)</option>
                    <option value="fixed">Tambahan (Rp)</option>
                  </select>
                  <input id="terrainSurVal" type="number" value="15" placeholder="Nilai" class="dopen-input" />
                </div>
              </div>
              <div class="grid grid-cols-3 gap-1.5">
                <input id="terrainLat" type="number" step="any" placeholder="Latitude" class="dopen-input" />
                <input id="terrainLng" type="number" step="any" placeholder="Longitude" class="dopen-input" />
                <input id="terrainRad" type="number" step="0.1" value="1.0" placeholder="Radius KM" class="dopen-input" />
              </div>
              <button onclick="addTerrainSurcharge()" class="w-full bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400">+ Tambah Zona Medan Khusus</button>
            </div>

            <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2 max-h-52 overflow-y-auto">
              <div class="font-extrabold text-slate-700 text-[11px]">Daftar Zona Medan Aktif (${terrains.length})</div>
              ${terrains.map(t => `
                <div class="p-2.5 bg-white border border-slate-200 rounded-xl flex justify-between items-center gap-2">
                  <div class="min-w-0">
                    <div class="font-extrabold text-slate-800 truncate">${t.area_name} <span class="text-[10px] text-amber-700">(${t.terrain_type === 'damaged_road' ? 'Jalan Rusak' : 'Medan Berbukit'})</span></div>
                    <div class="text-[10px] text-slate-500">${zoneMap[t.zone_id] || 'Wilayah'} • Radius ${t.radius_km} km • +${t.surcharge_type === 'fixed' ? moneyFmt(t.surcharge_value) : t.surcharge_value + '%'}</div>
                  </div>
                  <button onclick="deleteTerrainSurcharge('${t.id}', '${escJsStr(t.area_name)}')" class="px-2.5 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-[10px] shrink-0">Hapus</button>
                </div>
              `).join('') || '<p class="text-[11px] text-slate-400 text-center py-6">Belum ada zona jalan rusak atau berbukit yang ditambahkan.</p>'}
            </div>
          </div>
        </div>
      ` : `
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4 animate-dopen-card">
          <div class="bg-white border-2 border-amber-400 rounded-2xl p-4 text-xs shadow-sm flex flex-col justify-between gap-3">
            <div class="space-y-2.5">
              <div class="flex justify-between items-center gap-2">
                <div class="font-black text-sm text-dopen">Manajemen RBAC (Admin Kota &amp; Kepala Bengkel)</div>
                ${typeof dopenHelpBtn === 'function' ? dopenHelpBtn('rbac') : ''}
              </div>
              <div class="p-2.5 bg-blue-50/70 border border-blue-200 rounded-xl text-[11px] text-slate-600 leading-relaxed">
                Pilih akun terdaftar dan wilayah tugasnya untuk mengangkat staf sebagai <strong>City Admin</strong> (akses laptop) atau <strong>Kepala Bengkel</strong> (akses HP Pitstop).
              </div>
              <div class="space-y-2">
                <div>
                  <label class="text-[10px] font-bold text-slate-500 ml-1">Akun Pengguna Terdaftar</label>
                  <select id="rbacUserSelect" class="dopen-input mt-0.5">
                    ${candidates.map(u => `<option value="${u.id}">${u.full_name} (${u.role})</option>`).join('') || '<option value="">Belum ada akun pengguna lain</option>'}
                  </select>
                </div>
                <div>
                  <label class="text-[10px] font-bold text-slate-500 ml-1">Wilayah Penugasan</label>
                  <select id="rbacZoneSelect" class="dopen-input mt-0.5">
                    ${allZones.map(z => `<option value="${z.id}">Tugaskan di: ${z.zone_name}${z.is_active ? '' : ' (DRAFT)'}</option>`).join('')}
                  </select>
                </div>
              </div>
            </div>
            <div class="grid grid-cols-3 gap-1.5 pt-1">
              <button onclick="assignCityAdminRole('customer')" class="bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold py-2.5 rounded-xl">Cabut Akses</button>
              <button onclick="assignCityAdminRole('city_admin')" class="bg-dopen hover:bg-blue-700 text-white font-extrabold py-2.5 rounded-xl border border-amber-400">City Admin</button>
              <button onclick="assignCityAdminRole('pitstop_head')" class="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-2.5 rounded-xl border border-amber-300">Kepala Bengkel</button>
            </div>
          </div>

          <div class="bg-blue-50/70 border-2 border-amber-300 rounded-2xl p-4 text-xs flex flex-col justify-between gap-2.5">
            <div class="space-y-2.5">
              <div class="flex justify-between items-center gap-2">
                <div class="font-extrabold text-dopen text-sm">Buka Wilayah Kota / Kabupaten / Pulau Baru</div>
                ${typeof dopenHelpBtn === 'function' ? dopenHelpBtn('open_zone') : ''}
              </div>
              ${nttPresets.length > 0 ? `
                <select onchange="applyNttZonePreset(this)" class="dopen-input bg-white font-bold text-dopen">
                  <option value="">✨ Isi Otomatis dari Daftar 21 Kabupaten NTT (opsional)...</option>
                  ${nttPresets.map(p => `<option value="${escAttr(JSON.stringify(p))}">${p.region_name}</option>`).join('')}
                </select>
              ` : ''}
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input id="newZoneName" type="text" placeholder="Nama Wilayah (cth: Waiwerang - Adonara)" class="dopen-input" />
                <input id="newZoneLandmass" type="text" placeholder="Grup Daratan (cth: Pulau Adonara)" class="dopen-input" />
              </div>
              <div class="grid grid-cols-3 gap-2">
                <input id="newZoneLat" type="number" step="any" placeholder="Lat (otomatis)" class="dopen-input" />
                <input id="newZoneLng" type="number" step="any" placeholder="Lng (otomatis)" class="dopen-input" />
                <input id="newZoneRadius" type="number" step="1" value="15" placeholder="Radius KM" class="dopen-input" />
              </div>
              <div class="flex flex-wrap justify-between items-center gap-2 p-2.5 bg-white rounded-xl border border-blue-200">
                <div id="newZonePolyBadge" class="text-[11px] text-slate-500 font-semibold">Mode Radius Lingkaran (Klik peta untuk poligon)</div>
                <button type="button" onclick="openNewZonePolygonEditor()" class="px-3 py-1.5 rounded-xl bg-slate-900 text-amber-300 font-black text-[11px] border border-amber-400 shrink-0">🗺️ Gambar Poligon Full-Screen</button>
              </div>
              <label class="flex items-center gap-2 font-bold text-slate-700 cursor-pointer px-1">
                <input id="newZoneStartActive" type="checkbox" checked class="accent-blue-600" />
                <span>Langsung Aktifkan sekarang <span class="text-slate-500 font-medium">(hapus centang untuk Draft)</span></span>
              </label>
            </div>
            <button onclick="createNewZone()" class="w-full bg-dopen hover:bg-blue-700 text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">Simpan Wilayah Baru</button>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4 animate-dopen-card">
          <div class="bg-amber-50 border-2 border-amber-400 rounded-2xl p-4 flex flex-col justify-between gap-2.5 text-xs">
            <div class="space-y-2">
              <div class="font-extrabold text-slate-900">${DOPEN_ICONS.pin} Pengumuman Pin Global</div>
              <textarea id="pinnedNoticeInput" rows="3" placeholder="Ketik info update aplikasi..." class="dopen-input">${pinnedAnnouncement}</textarea>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <button onclick="clearPinnedNotice()" class="bg-slate-200 text-slate-700 font-bold py-2.5 rounded-xl">Hapus Pin</button>
              <button onclick="savePinnedNotice()" class="bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400">Pasang Pin</button>
            </div>
          </div>

          <div class="bg-blue-50/70 border-2 border-amber-400 rounded-2xl p-4 flex flex-col justify-between gap-2.5 text-xs">
            <div class="space-y-2">
              <div class="font-extrabold text-dopen">${DOPEN_ICONS.camera} Background Halaman Login</div>
              ${bgSetting?.setting_value ? `<img src="${bgSetting.setting_value}" class="w-full h-20 object-cover rounded-xl border border-amber-300" />` : '<div class="p-3 bg-white/70 rounded-xl border border-blue-200 text-[11px] text-slate-500">Saat ini memakai tema bawaan <strong>Blue Lines #1264D8</strong>.</div>'}
              <label class="block border-2 border-dashed border-amber-400 bg-white rounded-xl p-2 text-center cursor-pointer font-bold text-slate-700">
                <span id="loginBgLabel">Pilih Foto Background Kustom</span>
                <input id="loginBgInput" type="file" accept="image/*" onchange="document.getElementById('loginBgLabel').innerText = this.files[0]?.name || 'Foto dipilih'" class="hidden" />
              </label>
            </div>
            <div class="grid grid-cols-2 gap-2">
              ${bgSetting?.setting_value ? `<button onclick="resetLoginBackground()" class="bg-slate-200 text-slate-700 font-bold py-2.5 rounded-xl">Hapus Foto</button>` : '<div></div>'}
              <button id="btnSaveLoginBg" onclick="saveLoginBackground()" class="bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400">Simpan Background</button>
            </div>
          </div>
        </div>
      `}
    `;

    if (adminSettingsSubTab === 'greetings' && typeof renderAdminRegionalGreetingsPanel === 'function') {
      await renderAdminRegionalGreetingsPanel();
    }
    if (typeof refreshAdminBeautyBadges === 'function') {
      refreshAdminBeautyBadges();
    }
  } finally {
    if (typeof setDopenLoading === 'function') setDopenLoading(false);
  }
}

async function saveZonePricingConfig(zoneId, zoneName) {
  if (!isSuperAdmin()) return showDopenToast('Hanya Admin Pusat yang dapat mengubah kebijakan ini.', 'error');

  const payload = {
    base_fare_bike: Math.max(1000, readAdminNonNegNum('pzBaseBike', 5000)),
    per_km_bike: Math.max(500, readAdminNonNegNum('pzKmBike', 2500)),
    min_fare_bike: Math.max(2000, readAdminNonNegNum('pzMinBike', 8000)),
    base_fare_car: Math.max(2000, readAdminNonNegNum('pzBaseCar', 10000)),
    per_km_car: Math.max(1000, readAdminNonNegNum('pzKmCar', 4500)),
    min_fare_car: Math.max(5000, readAdminNonNegNum('pzMinCar', 15000)),
    commission_pct: Math.min(50, readAdminNonNegNum('pzCommMotor', 15)),
    merchant_commission_pct: Math.min(50, readAdminNonNegNum('pzCommMerch', 10)),
    car_commission_standard_pct: Math.min(50, readAdminNonNegNum('pzCommCarStd', 18)),
    car_commission_branding_pct: Math.min(50, readAdminNonNegNum('pzCommCarBrand', 12)),
    kit_price_motor: readAdminNonNegNum('pzKitMotor', 200000),
    kit_price_car: readAdminNonNegNum('pzKitCar', 150000),
    kit_dp_pct: Math.min(100, readAdminNonNegNum('pzKitDp', 50)),
    kit_deduct_per_trip: readAdminNonNegNum('pzKitDeduct', 2000),
    kit_items_motor: (document.getElementById('pzKitItemsMotor')?.value || '').trim() || '1x Jaket Resmi Dopen, 1x Helm SNI Dopen, 1x ID Card & Lanyard',
    kit_items_car: (document.getElementById('pzKitItemsCar')?.value || '').trim() || '2x Kaos Polo Dopen, 1x ID Card & Lanyard, 1x Stiker Kaca QR Dopen',
    car_branding_items: (document.getElementById('pzBrandItems')?.value || '').trim() || 'Stiker One-Way Vision Kaca Belakang + Logo Pintu Kiri-Kanan (Ditanggung Dopen)',
    car_branding_min_trips: readAdminNonNegNum('pzBrandMinTrips', 15),
    car_branding_verify_days: Math.max(7, readAdminNonNegNum('pzBrandVerifyDays', 30)),
    primary_payout_bank: document.getElementById('pzPrimaryBank')?.value || 'BRI',
    other_bank_admin_fee: readAdminNonNegNum('pzOtherBankFee', 2500),
    min_withdraw_amount: Math.max(10000, readAdminNonNegNum('pzMinWithdraw', 50000)),
    min_driver_cash_balance: readAdminNonNegNum('pzMinCashBal', 10000),
    payout_schedule_note: (document.getElementById('pzPayoutSchedule')?.value || '').trim() || 'Diproses 2x sehari pukul 11.00 & 16.00 WITA',
    cancel_compensation_pct: Math.min(80, readAdminNonNegNum('pzCancelComp', 40)),
    fictitious_order_comp_enabled: document.getElementById('pzFictEn')?.checked ?? true,
    fictitious_order_max_comp: readAdminNonNegNum('pzFictMax', 50000),
    tire_repair_aid_enabled: document.getElementById('pzTireEn')?.checked ?? true,
    tire_repair_max_aid: readAdminNonNegNum('pzTireMax', 15000),
    car_cancel_max_comp: readAdminNonNegNum('pzCarCancelMax', 15000),
    car_tire_max_aid: readAdminNonNegNum('pzCarTireMax', 25000),
    max_claims_per_month: Math.max(1, readAdminNonNegNum('pzMaxClaimsMo', 2)),
    merchant_cancel_comp_pct: Math.min(100, readAdminNonNegNum('pzMerchCompPct', 65)),
    merchant_cancel_max_comp: readAdminNonNegNum('pzMerchCompMax', 60000),
    merchant_cod_max_amount: readAdminNonNegNum('pzMerchCodMax', 75000),
    beauty_min_active_balance: readAdminNonNegNum('pzBeautyMinBal', 20000),
    beauty_fee_barber: readAdminNonNegNum('pzBeautyFeeBarber', 2000),
    beauty_fee_salon: readAdminNonNegNum('pzBeautyFeeSalon', 3000),
    beauty_fee_makeup: readAdminNonNegNum('pzBeautyFeeMakeup', 10000)
  };

  const { error } = await window.sb.from('service_zones').update(payload).eq('id', zoneId);
  if (error) return showDopenAlert('Gagal Simpan Kebijakan', error.message);

  await refreshCachedActiveZones();
  await logAdminActivity(
    'UPDATE_CITY_CONFIG',
    `Kebijakan Pusat ${zoneName}`,
    `Motor ${moneyFmt(payload.per_km_bike)}/km (${payload.commission_pct}%), Beauty Min Saldo ${moneyFmt(payload.beauty_min_active_balance)} (Barber ${moneyFmt(payload.beauty_fee_barber)} / Salon ${moneyFmt(payload.beauty_fee_salon)} / MUA ${moneyFmt(payload.beauty_fee_makeup)})`,
    zoneId
  );
  showDopenToast(`Semua kebijakan Pusat wilayah ${zoneName} tersimpan!`);
  renderAdminSettingsTab();
}

async function saveCityOperationsControl(zoneId, cityName) {
  const dispatchMode = document.getElementById(`cityDispatchMode-${zoneId}`).value;
  const fairActive = document.getElementById(`cityFairActive-${zoneId}`).checked;
  const curfewEnabled = document.getElementById(`cityCurfewEnabled-${zoneId}`).checked;
  const curfewStart = Number(document.getElementById(`cityCurfewStart-${zoneId}`).value) || 22;
  const curfewEnd = Number(document.getElementById(`cityCurfewEnd-${zoneId}`).value) || 5;
  const curfewNotice = document.getElementById(`cityCurfewNotice-${zoneId}`).value.trim();
  const cityLocalNotice = document.getElementById(`cityLocalNotice-${zoneId}`)?.value.trim() || null;

  await window.sb.from('service_zones').update({
    dispatch_mode: dispatchMode,
    fair_dispatch_active: fairActive,
    curfew_enabled: curfewEnabled,
    curfew_start_hour: curfewStart,
    curfew_end_hour: curfewEnd,
    curfew_notice: curfewNotice || undefined,
    city_notice: cityLocalNotice
  }).eq('id', zoneId);

  await logAdminActivity('UPDATE_CITY_OPS', cityName, `Mode ${dispatchMode}, Rawan: ${curfewEnabled}, Info Lokal: ${cityLocalNotice || '-'}`, zoneId);
  showDopenToast(`Pengaturan operasional & info lokal ${cityName} tersimpan!`);
  renderAdminSettingsTab();
}

async function assignCityAdminRole(targetRole) {
  const userSel = document.getElementById('rbacUserSelect');
  const zoneSel = document.getElementById('rbacZoneSelect');
  if (!userSel || !userSel.value) return showDopenToast('Pilih pengguna terlebih dahulu!', 'error');

  const userName = userSel.options[userSel.selectedIndex].text;
  const needZone = targetRole === 'city_admin' || targetRole === 'pitstop_head';
  const zoneId = needZone ? zoneSel.value : null;
  const zoneName = zoneSel?.options[zoneSel.selectedIndex]?.text || '-';

  const { data, error } = await window.sb.rpc('admin_assign_user_role', {
    p_target_user_id: userSel.value,
    p_new_role: targetRole,
    p_zone_id: zoneId
  });
  if (error || !data?.ok) {
    return showDopenAlert('Gagal Ubah RBAC', error?.message || data?.error || 'Perubahan jabatan ditolak oleh server.');
  }

  const roleDesc = targetRole === 'city_admin'
    ? `Diangkat menjadi City Admin (${zoneName})`
    : (targetRole === 'pitstop_head' ? `Diangkat menjadi Kepala Bengkel Pitstop (${zoneName})` : 'Akses jabatan dicabut');

  await logAdminActivity('UPDATE_RBAC', userName, roleDesc, zoneId);
  showDopenToast(roleDesc + '!');
  renderAdminSettingsTab();
}

async function updateZoneConfig(zoneId, zoneName) {
  const radKm = Math.max(2, Number(document.getElementById(`radKm-${zoneId}`).value) || 35);
  const landmass = (document.getElementById(`landmass-${zoneId}`)?.value || '').trim() || null;
  const maxDrv = Math.max(1, Number(document.getElementById(`maxDrv-${zoneId}`).value) || 50);
  const emgPhone = (document.getElementById(`emgPhone-${zoneId}`)?.value || '110').trim();
  const hqAcc = (document.getElementById(`hqAcc-${zoneId}`)?.value || 'Rekening Resmi Dopen (1 Pintu Pusat)').trim();
  const dailyCap = Math.max(50000, Number(document.getElementById(`dailyCap-${zoneId}`)?.value) || 500000);
  const selfieChk = document.getElementById(`selfieChk-${zoneId}`)?.checked ?? false;

  const dispMode = document.getElementById(`dispMode-${zoneId}`).value;
  const fairStart = Number(document.getElementById(`fairStart-${zoneId}`).value) || 11;
  const fairEnd = Number(document.getElementById(`fairEnd-${zoneId}`).value) || 14;
  const fairForce = document.getElementById(`fairForce-${zoneId}`).checked;

  const curfewEn = document.getElementById(`curfewEn-${zoneId}`).checked;
  const curfewS = Number(document.getElementById(`curfewS-${zoneId}`).value) || 22;
  const curfewE = Number(document.getElementById(`curfewE-${zoneId}`).value) || 5;
  const curfewMsg = document.getElementById(`curfewMsg-${zoneId}`).value.trim();

  const servicesObj = {};
  ALL_SERVICE_FLAGS.forEach(sf => {
    const chk = document.getElementById(`svc-${zoneId}-${sf.key}`);
    servicesObj[sf.key] = chk ? chk.checked : false;
  });

  await window.sb.from('service_zones').update({
    radius_km: radKm,
    landmass_group: landmass,
    max_online_drivers: maxDrv,
    emergency_phone: emgPhone,
    hq_bank_account: hqAcc,
    daily_admin_approval_cap: dailyCap,
    selfie_check_enabled: selfieChk,
    dispatch_mode: dispMode,
    fair_dispatch_start_hour: fairStart,
    fair_dispatch_end_hour: fairEnd,
    fair_dispatch_active: fairForce,
    curfew_enabled: curfewEn,
    curfew_start_hour: curfewS,
    curfew_end_hour: curfewE,
    curfew_notice: curfewMsg || undefined,
    enabled_services: servicesObj,
    pitstop_enabled: document.getElementById(`pitEn-${zoneId}`)?.checked ?? false,
    pitstop_name: (document.getElementById(`pitName-${zoneId}`)?.value || `Dopen Pitstop ${zoneName}`).trim(),
    pitstop_lat: document.getElementById(`pitLat-${zoneId}`)?.value ? Number(document.getElementById(`pitLat-${zoneId}`).value) : null,
    pitstop_lng: document.getElementById(`pitLng-${zoneId}`)?.value ? Number(document.getElementById(`pitLng-${zoneId}`).value) : null,
    pitstop_geofence_meters: Math.max(30, Number(document.getElementById(`pitGeo-${zoneId}`)?.value) || 150),
    pitstop_oil_interval_km: Math.max(500, Number(document.getElementById(`pitOilKm-${zoneId}`)?.value) || 2000)
  }).eq('id', zoneId);

  await refreshCachedActiveZones();
  await logAdminActivity('UPDATE_CITY_OPS', zoneName, `Grup: ${landmass || '-'}, Plafon harian ${moneyFmt(dailyCap)}, Selfie ${selfieChk}, Radius ${radKm}km`, zoneId);
  showDopenToast(`Pengaturan operasional ${zoneName} berhasil disimpan!`);
  renderAdminSettingsTab();
}

function applyNttZonePreset(selectEl) {
  if (!selectEl || !selectEl.value) return;
  try {
    const p = JSON.parse(selectEl.value);
    document.getElementById('newZoneName').value = p.region_name || '';
    document.getElementById('newZoneLat').value = p.center_lat ?? '';
    document.getElementById('newZoneLng').value = p.center_lng ?? '';
    document.getElementById('newZoneRadius').value = p.radius_km ?? 35;
    showDopenToast(`Koordinat ${p.region_name} terisi! Klik "Gambar Poligon Full-Screen" untuk batas presisi.`);
  } catch (e) {}
}

async function createNewZone() {
  const name = document.getElementById('newZoneName').value.trim();
  const landmass = (document.getElementById('newZoneLandmass')?.value || '').trim() || null;
  const startActive = document.getElementById('newZoneStartActive')?.checked ?? true;
  let lat = Number(document.getElementById('newZoneLat').value);
  let lng = Number(document.getElementById('newZoneLng').value);
  let rad = Math.max(2, Number(document.getElementById('newZoneRadius')?.value) || 25);
  const poly = (typeof hasZonePolygon === 'function' && hasZonePolygon(window.DOPEN_DRAFT_POLYGON))
    ? window.DOPEN_DRAFT_POLYGON
    : null;

  if (poly && (!lat || !lng) && typeof computePolygonMetrics === 'function') {
    const m = computePolygonMetrics(poly);
    lat = m.centerLat;
    lng = m.centerLng;
    rad = m.radiusKm;
  }

  if (!name || !lat || !lng) {
    return showDopenToast('Isi nama wilayah lalu klik "Gambar Poligon Full-Screen" atau pilih dari daftar NTT.', 'error');
  }

  const { data: existingZones } = await window.sb
    .from('service_zones')
    .select('id, zone_name, is_active')
    .ilike('zone_name', name)
    .limit(1);

  if (existingZones && existingZones.length > 0) {
    const ex = existingZones[0];
    const openEdit = await showDopenConfirm(
      'Wilayah Sudah Terdaftar',
      `Wilayah <strong>${ex.zone_name}</strong> sudah ada di daftar (Status: <strong>${ex.is_active ? 'AKTIF' : 'NONAKTIF / DRAFT'}</strong>). Ingin langsung beralih ke tab <strong>Kontrol Wilayah &amp; Peta</strong> untuk mengeditnya?`,
      'Buka Kontrol Wilayah',
      'Tutup'
    );
    if (openEdit) {
      selectedOpsZoneId = ex.id;
      adminSettingsSubTab = 'zones';
      renderAdminSettingsTab();
    }
    return;
  }

  const { data, error } = await window.sb.from('service_zones').insert([{
    zone_name: name, center_lat: lat, center_lng: lng, radius_km: rad,
    polygon_coords: poly, landmass_group: landmass,
    max_online_drivers: 40, is_active: startActive,
    base_fare_bike: 5000, per_km_bike: 2500, min_fare_bike: 8000,
    base_fare_car: 10000, per_km_car: 4500, min_fare_car: 15000,
    commission_pct: 15, car_commission_standard_pct: 18, car_commission_branding_pct: 12, merchant_commission_pct: 10,
    primary_payout_bank: 'BRI', other_bank_admin_fee: 2500, min_withdraw_amount: 50000, min_driver_cash_balance: 10000,
    cancel_compensation_pct: 40, daily_admin_approval_cap: 500000,
    beauty_min_active_balance: 20000, beauty_fee_barber: 2000, beauty_fee_salon: 3000, beauty_fee_makeup: 10000,
    dispatch_mode: 'open_radar', fair_dispatch_active: false,
    enabled_services: { ojek_motor: true, mobil: true, kurir_barang: true, dopen_food: true, titip_belanja: true, isi_galon: false, beauty_grooming: false }
  }]).select().single();

  if (error) return showDopenAlert('Gagal Membuka Wilayah', error.message);

  window.DOPEN_DRAFT_POLYGON = null;
  if (data?.id) selectedOpsZoneId = data.id;
  await refreshCachedActiveZones();
  await logAdminActivity(
    'CREATE_CITY',
    name,
    `${startActive ? 'AKTIF' : 'DRAFT'} • ${poly ? (typeof getZonePolygonSummary === 'function' ? getZonePolygonSummary(poly) : 'Poligon aktif') : `Radius ${rad}km`} • Grup: ${landmass || '-'}`,
    data?.id
  );
  showDopenToast(startActive ? `Wilayah ${name} resmi AKTIF!` : `Wilayah ${name} tersimpan sebagai Draft.`);
  adminSettingsSubTab = 'zones';
  renderAdminSettingsTab();
}

async function addTerrainSurcharge() {
  const zoneId = document.getElementById('terrainZoneId').value;
  const areaName = document.getElementById('terrainAreaName').value.trim();
  const terrainType = document.getElementById('terrainType').value;
  const surType = document.getElementById('terrainSurType').value;
  const surVal = Number(document.getElementById('terrainSurVal').value) || 0;
  const lat = Number(document.getElementById('terrainLat').value);
  const lng = Number(document.getElementById('terrainLng').value);
  const rad = Math.max(0.2, Number(document.getElementById('terrainRad').value) || 1.0);

  if (!areaName || !lat || !lng || surVal <= 0) {
    return showDopenToast('Lengkapi nama lokasi, koordinat Lat/Lng, dan nilai tarif tambahan!', 'error');
  }

  const { error } = await window.sb.from('zone_terrain_surcharges').insert([{
    zone_id: zoneId,
    area_name: areaName,
    terrain_type: terrainType,
    center_lat: lat,
    center_lng: lng,
    radius_km: rad,
    surcharge_type: surType,
    surcharge_value: surVal,
    is_active: true
  }]);

  if (error) return showDopenAlert('Gagal Menambah Zona Medan', error.message);
  await logAdminActivity('ADD_TERRAIN_SURCHARGE', areaName, `${terrainType} (+${surVal}${surType === 'fixed' ? 'Rp' : '%'}) radius ${rad}km`, zoneId);
  showDopenToast(`Zona medan "${areaName}" ditambahkan!`);
  renderAdminSettingsTab();
}

async function deleteTerrainSurcharge(id, areaName) {
  await window.sb.from('zone_terrain_surcharges').delete().eq('id', id);
  await logAdminActivity('DELETE_TERRAIN_SURCHARGE', areaName, 'Zona medan dihapus');
  showDopenToast(`Zona "${areaName}" dihapus.`);
  renderAdminSettingsTab();
}

async function savePinnedNotice() {
  const text = document.getElementById('pinnedNoticeInput').value.trim();
  if (!text) return showDopenToast('Tulis teks pengumuman terlebih dahulu.', 'error');
  await window.sb.from('app_settings').upsert({ setting_key: 'pinned_notice', setting_value: text, updated_at: new Date().toISOString() });
  pinnedAnnouncement = text;
  await logAdminActivity('SET_PINNED_NOTICE', 'Global', text);
  showDopenToast('Pengumuman pin dipasang!');
  renderAdminSettingsTab();
}

async function clearPinnedNotice() {
  await window.sb.from('app_settings').delete().eq('setting_key', 'pinned_notice');
  pinnedAnnouncement = '';
  await logAdminActivity('CLEAR_PINNED_NOTICE', 'Global', 'Pengumuman dihapus');
  showDopenToast('Pengumuman pin dihapus.');
  renderAdminSettingsTab();
}

async function saveLoginBackground() {
  const fileEl = document.getElementById('loginBgInput');
  const btn = document.getElementById('btnSaveLoginBg');
  if (!fileEl || !fileEl.files[0]) return showDopenToast('Pilih foto background terlebih dahulu!', 'error');
  btn.disabled = true; btn.innerText = 'Menyimpan...';
  try {
    const bgDataUrl = await compressProductImage(fileEl.files[0], 900);
    await window.sb.from('app_settings').upsert({ setting_key: 'login_bg_url', setting_value: bgDataUrl, updated_at: new Date().toISOString() });
    await logAdminActivity('UPDATE_LOGIN_BG', 'Global', 'Background halaman login diperbarui');
    showDopenToast('Background halaman login diperbarui!');
    renderAdminSettingsTab();
  } finally { btn.disabled = false; }
}

async function resetLoginBackground() {
  await window.sb.from('app_settings').delete().eq('setting_key', 'login_bg_url');
  await logAdminActivity('RESET_LOGIN_BG', 'Global', 'Background dikembalikan ke standar');
  showDopenToast('Background login dikembalikan ke standar.');
  renderAdminSettingsTab();
}
