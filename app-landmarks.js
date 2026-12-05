// app-landmarks.js - Ekosistem Patokan Lokal (Import Massal CSV/Excel, Ekstrak Link Google Maps, Crowdsourcing Driver + Moderasi Admin, & Pencarian Gabungan Patokan + UMKM)
window.DOPEN_ZONE_LANDMARKS = [];
window.DOPEN_ZONE_MERCHANTS = [];
window.DOPEN_LAST_OSM_RESULTS = [];

let adminLandmarkMode = 'single'; // 'single' | 'bulk'
let adminLandmarkSearchQuery = '';

const DOPEN_LM_CATS = [
  { key: 'pelabuhan', icon: '⚓', label: 'Pelabuhan / Dermaga' },
  { key: 'pasar', icon: '🛒', label: 'Pasar / Pertokoan' },
  { key: 'kesehatan', icon: '🏥', label: 'Puskesmas / Pustu / RS' },
  { key: 'sekolah', icon: '🏫', label: 'Sekolah / Kampus' },
  { key: 'ibadah', icon: '⛪', label: 'Gereja / Masjid / Ibadah' },
  { key: 'kantor', icon: '🏢', label: 'Kantor Desa / Dinas / Bank' },
  { key: 'perempatan', icon: '🚦', label: 'Simpang / Terminal' },
  { key: 'umum', icon: '📍', label: 'Fasum / Patokan Umum' }
];

function lmEscHtml(val) {
  return String(val ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}

function lmEscJs(val) {
  return String(val ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function lmCatIcon(catKey) {
  const f = DOPEN_LM_CATS.find(c => c.key === catKey);
  return f ? f.icon : '📍';
}

function normalizeLandmarkCategory(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return 'umum';
  if (/pelabuhan|dermaga|bandara|ferry/.test(s)) return 'pelabuhan';
  if (/pasar|kios|toko|swalayan|niaga/.test(s)) return 'pasar';
  if (/kesehatan|rs|rumah sakit|puskesmas|pustu|klinik|posyandu|apotek/.test(s)) return 'kesehatan';
  if (/sekolah|sd|smp|sma|smk|tk|paud|madrasah|kampus|kuliah/.test(s)) return 'sekolah';
  if (/ibadah|gereja|masjid|mushola|kapela|paroki|pura/.test(s)) return 'ibadah';
  if (/kantor|desa|lurah|camat|bupati|dinas|polsek|polres|koramil|bank|posko|balai/.test(s)) return 'kantor';
  if (/simpang|pertigaan|perempatan|terminal|bundaran|jembatan/.test(s)) return 'perempatan';
  const exact = DOPEN_LM_CATS.find(c => c.key === s);
  return exact ? exact.key : 'umum';
}

// =========================================================================
// 1. EKSTRAK KOORDINAT OTOMATIS DARI LINK GOOGLE MAPS / TEKS ANGKA
// =========================================================================
function parseGmapsInputToCoords(rawInput) {
  const txt = String(rawInput || '').trim();
  if (!txt) return null;

  const patterns = [
    /@(-?\d+\.\d+),\s*(-?\d+\.\d+)/,
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
    /[?&](?:q|ll|query)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/,
    /(-?\d+\.\d+)\s*[,;\s]\s*(-?\d+\.\d+)/
  ];

  for (const rx of patterns) {
    const m = txt.match(rx);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
        return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
      }
    }
  }
  return null;
}

function extractGmapsCoordsToForm() {
  const raw = document.getElementById('lmGmapsPaste')?.value || '';
  if (!raw.trim()) return;
  if (/maps\.app\.goo\.gl|goo\.gl\/maps/i.test(raw)) {
    return showDopenAlert(
      'Link Pendek Google Maps',
      'Link pendek (maps.app.goo.gl) tidak memuat angka koordinat secara langsung. Buka link tersebut di browser, lalu salin <strong>URL lengkapnya</strong> (yang ada angka <code>@-9.xxxx,124.xxxx</code>) atau klik kanan titik di Google Maps untuk menyalin angkanya.'
    );
  }
  const parsed = parseGmapsInputToCoords(raw);
  if (!parsed) {
    return showDopenToast('Koordinat tidak terbaca. Contoh format: -9.5658, 124.9012', 'error');
  }
  const latEl = document.getElementById('lmLat');
  const lngEl = document.getElementById('lmLng');
  if (latEl) latEl.value = parsed.lat;
  if (lngEl) lngEl.value = parsed.lng;
  showDopenToast(`Koordinat terisi otomatis: ${parsed.lat}, ${parsed.lng}`);
}

// =========================================================================
// 2. TEMPLATE & PARSER IMPORT MASSAL CSV / COPY-PASTE EXCEL & GOOGLE SHEETS
// =========================================================================
function downloadLandmarksCsvTemplate(zoneName) {
  const safeCity = String(zoneName || 'wilayah').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const rows = [
    'nama_tempat,kategori,desa_kelurahan,lat,lng,tombol_cepat',
    'Kantor Bupati Malaka,kantor,Wehali,-9.5658,124.9012,ya',
    'RSUPP Betun,kesehatan,Wehali,-9.5712,124.9045,ya',
    'Pasar Baru Betun,pasar,Wehali,-9.5685,124.9028,ya',
    'SD Inpres Betun Kota,sekolah,Wehali,-9.5641,124.8995,tidak',
    'Gereja St. Maria Fatima Betun,ibadah,Wehali,-9.5670,124.9001,tidak'
  ];
  const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `template-fasum-${safeCity}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showDopenToast('Template CSV diunduh! Isi di Excel/Google Sheets lalu unggah atau copy-paste.');
}

function parseCoordNum(raw) {
  const clean = String(raw ?? '').trim().replace(/^["']|["']$/g, '').replace(',', '.');
  const num = Number(clean);
  return Number.isFinite(num) ? num : NaN;
}

function parseBulkLandmarksText(rawText) {
  const lines = String(rawText || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const items = [];
  const errors = [];

  lines.forEach((line, idx) => {
    const delim = line.includes('\t') ? '\t' : (line.includes(';') ? ';' : ',');
    const cols = line.split(delim).map(c => c.trim().replace(/^["']|["']$/g, ''));

    // Lewati baris header
    if (idx === 0 && /nama|tempat|landmark/i.test(cols[0]) && cols.some(c => /lat|lintang/i.test(c))) {
      return;
    }

    let name = '', category = 'umum', village = null, lat = NaN, lng = NaN, featured = false;

    if (cols.length >= 5 && Number.isFinite(parseCoordNum(cols[3])) && Number.isFinite(parseCoordNum(cols[4]))) {
      // Format lengkap: nama, kategori, desa, lat, lng [, tombol_cepat]
      name = cols[0];
      category = normalizeLandmarkCategory(cols[1]);
      village = cols[2] || null;
      lat = parseCoordNum(cols[3]);
      lng = parseCoordNum(cols[4]);
      featured = /^(ya|yes|true|1|pin)$/i.test(cols[5] || '');
    } else if (cols.length >= 4 && Number.isFinite(parseCoordNum(cols[2])) && Number.isFinite(parseCoordNum(cols[3]))) {
      // Format 4 kolom: nama, kategori, lat, lng [, tombol_cepat]
      name = cols[0];
      category = normalizeLandmarkCategory(cols[1]);
      lat = parseCoordNum(cols[2]);
      lng = parseCoordNum(cols[3]);
      featured = /^(ya|yes|true|1|pin)$/i.test(cols[4] || '');
    } else if (cols.length >= 3 && Number.isFinite(parseCoordNum(cols[1])) && Number.isFinite(parseCoordNum(cols[2]))) {
      // Format 3 kolom ringkas: nama, lat, lng
      name = cols[0];
      category = normalizeLandmarkCategory(cols[0]);
      lat = parseCoordNum(cols[1]);
      lng = parseCoordNum(cols[2]);
    } else {
      errors.push(`Baris ${idx + 1}: format kolom/koordinat tidak valid ("${line.slice(0, 40)}")`);
      return;
    }

    if (!name || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      errors.push(`Baris ${idx + 1}: nama kosong atau koordinat di luar batas (${name || '-'})`);
      return;
    }

    items.push({
      name,
      category,
      village_name: village,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      is_featured: featured
    });
  });

  return { items, errors };
}

function handleBulkCsvFileSelect(inputEl) {
  const file = inputEl?.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    const area = document.getElementById('lmBulkTextarea');
    if (area) area.value = e.target.result || '';
    const { items, errors } = parseBulkLandmarksText(e.target.result || '');
    const info = document.getElementById('lmBulkPreviewInfo');
    if (info) {
      info.innerHTML = `<span class="text-emerald-700 font-black">✓ ${items.length} lokasi siap di-import</span>${errors.length ? ` • <span class="text-red-600">${errors.length} baris dilewati</span>` : ''}`;
    }
  };
  reader.readAsText(file);
}

async function executeBulkLandmarksImport(zoneId, zoneName) {
  const raw = document.getElementById('lmBulkTextarea')?.value || '';
  if (!raw.trim()) return showDopenToast('Pilih file CSV atau tempel data dari Excel/Google Sheets terlebih dahulu!', 'error');

  const { items, errors } = parseBulkLandmarksText(raw);
  if (items.length === 0) {
    return showDopenAlert('Tidak Ada Data Valid', errors.slice(0, 4).join('<br/>') || 'Periksa kembali format kolom: nama_tempat, kategori, desa, lat, lng.');
  }

  const btn = document.getElementById('btnRunBulkLm');
  if (btn) { btn.disabled = true; btn.innerText = `Meng-import ${items.length} titik...`; }

  try {
    // Ambil daftar existing agar tidak dobel
    const { data: existing } = await window.sb
      .from('zone_landmarks')
      .select('name')
      .eq('zone_id', zoneId);
    const existingSet = new Set((existing || []).map(r => String(r.name || '').trim().toLowerCase()));

    const uniqueRows = [];
    let skippedDup = 0;
    items.forEach((it) => {
      const key = it.name.toLowerCase();
      if (existingSet.has(key)) {
        skippedDup++;
        return;
      }
      existingSet.add(key);
      uniqueRows.push({
        zone_id: zoneId,
        name: it.name,
        category: it.category,
        village_name: it.village_name,
        lat: it.lat,
        lng: it.lng,
        is_featured: it.is_featured,
        status: 'approved'
      });
    });

    if (uniqueRows.length === 0) {
      return showDopenAlert('Semua Sudah Terdaftar', `${skippedDup} lokasi dalam file sudah ada di wilayah ${zoneName}.`);
    }

    // Insert per batch 50 baris agar stabil
    for (let i = 0; i < uniqueRows.length; i += 50) {
      const chunk = uniqueRows.slice(i, i + 50);
      const { error } = await window.sb.from('zone_landmarks').insert(chunk);
      if (error) return showDopenAlert('Gagal Import Massal', error.message);
    }

    if (typeof logAdminActivity === 'function') {
      await logAdminActivity('BULK_IMPORT_LANDMARKS', zoneName, `Import ${uniqueRows.length} patokan fasum/fasos (duplikat dilewati: ${skippedDup})`, zoneId);
    }
    showDopenToast(`Berhasil import ${uniqueRows.length} patokan lokal${skippedDup > 0 ? ` (${skippedDup} duplikat dilewati)` : ''}!`);
    adminLandmarkMode = 'single';
    if (typeof renderAdminSettingsTab === 'function') renderAdminSettingsTab();
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = `Import Massal ke ${zoneName}`; }
  }
}

// =========================================================================
// 3. AKSI ADMIN: TAMBAH SATUAN, MODERASI USULAN DRIVER & PIN TOMBOL CEPAT
// =========================================================================
async function submitAdminLandmarkEnhanced(zoneId, zoneName) {
  const name = document.getElementById('lmName')?.value.trim();
  const village = document.getElementById('lmVillage')?.value.trim() || null;
  const category = document.getElementById('lmCategory')?.value || 'umum';
  const lat = Number(document.getElementById('lmLat')?.value);
  const lng = Number(document.getElementById('lmLng')?.value);
  const isFeatured = document.getElementById('lmFeaturedChk')?.checked ?? false;

  if (!name || !lat || !lng) {
    return showDopenToast('Isi nama patokan lalu pilih titik di peta atau tempel koordinat Google Maps!', 'error');
  }

  const { error } = await window.sb.from('zone_landmarks').insert([{
    zone_id: zoneId,
    name,
    village_name: village,
    category,
    lat,
    lng,
    is_featured: isFeatured,
    status: 'approved'
  }]);

  if (error) return showDopenAlert('Gagal Simpan Patokan', error.message);
  if (typeof logAdminActivity === 'function') {
    await logAdminActivity('ADD_LANDMARK', `${zoneName} • ${name}`, `${category}${village ? ` (${village})` : ''}`, zoneId);
  }
  showDopenToast(`Patokan "${name}" berhasil disimpan!`);
  if (typeof renderAdminSettingsTab === 'function') renderAdminSettingsTab();
}

async function approvePendingLandmark(id, lmName, zoneId, pinFeatured = false) {
  const { error } = await window.sb
    .from('zone_landmarks')
    .update({ status: 'approved', is_featured: pinFeatured })
    .eq('id', id);

  if (error) return showDopenAlert('Gagal Menyetujui', error.message);
  if (typeof logAdminActivity === 'function') {
    await logAdminActivity('APPROVE_LANDMARK', lmName, `Usulan driver disetujui${pinFeatured ? ' + Pin Cepat' : ''}`, zoneId);
  }
  showDopenToast(`Usulan "${lmName}" resmi masuk ke pencarian pelanggan!`);
  if (typeof renderAdminSettingsTab === 'function') renderAdminSettingsTab();
}

async function rejectPendingLandmark(id, lmName, zoneId) {
  const { error } = await window.sb.from('zone_landmarks').delete().eq('id', id);
  if (error) return showDopenAlert('Gagal Menolak', error.message);
  if (typeof logAdminActivity === 'function') {
    await logAdminActivity('REJECT_LANDMARK', lmName, 'Usulan lokasi driver ditolak', zoneId);
  }
  showDopenToast(`Usulan "${lmName}" ditolak.`);
  if (typeof renderAdminSettingsTab === 'function') renderAdminSettingsTab();
}

async function toggleLandmarkFeatured(id, currentlyFeatured) {
  const { error } = await window.sb
    .from('zone_landmarks')
    .update({ is_featured: !currentlyFeatured })
    .eq('id', id);
  if (error) return showDopenToast(error.message, 'error');
  showDopenToast(!currentlyFeatured ? 'Dipin ke Tombol Cepat Pelanggan (★)' : 'Dilepas dari Tombol Cepat (tetap bisa dicari)');
  if (typeof renderAdminSettingsTab === 'function') renderAdminSettingsTab();
}

function filterAdminLandmarksList(val) {
  adminLandmarkSearchQuery = String(val || '').trim().toLowerCase();
  const rows = document.querySelectorAll('[data-lm-row]');
  rows.forEach((el) => {
    const hay = (el.getAttribute('data-lm-row') || '').toLowerCase();
    el.classList.toggle('hidden', adminLandmarkSearchQuery.length > 0 && !hay.includes(adminLandmarkSearchQuery));
  });
}

// RENDER KARTU PATOKAN LOKAL LENGKAP DI DASHBOARD ADMIN
function renderEnhancedZoneLandmarksCardHtml(zoneObj, landmarksList) {
  const allForZone = (landmarksList || []).filter(l => l.zone_id === zoneObj.id);
  const pendingList = allForZone.filter(l => l.status === 'pending');
  const approvedList = allForZone.filter(l => l.status !== 'pending');
  const featuredCount = approvedList.filter(l => l.is_featured).length;

  // Urutkan yang berbintang (★) di atas
  approvedList.sort((a, b) => Number(Boolean(b.is_featured)) - Number(Boolean(a.is_featured)));

  return `
    <div class="bg-white border-2 border-amber-400 rounded-3xl p-4 text-xs shadow-sm space-y-3.5 animate-dopen-card">
      <div class="flex flex-wrap justify-between items-center gap-2 pb-2.5 border-b border-slate-200">
        <div>
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-black text-[9px] uppercase">PATOKAN LOKAL &amp; FASOS/FASUM DESA</span>
            <span class="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-black text-[9px]">★ ${featuredCount} Tombol Cepat</span>
            ${pendingList.length > 0 ? `<span class="px-2 py-0.5 rounded bg-red-100 text-red-700 font-black text-[9px] animate-pulse">● ${pendingList.length} Usulan Driver Baru</span>` : ''}
          </div>
          <div class="font-black text-sm text-dopen mt-1">Database Patokan &amp; Fasum • ${lmEscHtml(zoneObj.zone_name)} (${approvedList.length} aktif)</div>
        </div>
        <div class="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
          <button type="button" onclick="adminLandmarkMode='single'; renderAdminSettingsTab();" class="px-2.5 py-1.5 rounded-lg font-black text-[10px] transition ${adminLandmarkMode === 'single' ? 'bg-dopen text-white shadow' : 'text-slate-600'}">+ Tambah Satuan</button>
          <button type="button" onclick="adminLandmarkMode='bulk'; renderAdminSettingsTab();" class="px-2.5 py-1.5 rounded-lg font-black text-[10px] transition ${adminLandmarkMode === 'bulk' ? 'bg-dopen text-white shadow' : 'text-slate-600'}">📥 Import Massal CSV / Excel</button>
        </div>
      </div>

      <!-- ANTREAN MODERASI USULAN DRIVER -->
      ${pendingList.length > 0 ? `
        <div class="p-3 bg-amber-50 border-2 border-amber-400 rounded-2xl space-y-2">
          <div class="font-black text-amber-900 text-xs">Antrean Usulan Lokasi dari Driver Lapangan (${pendingList.length})</div>
          <div class="space-y-1.5 max-h-44 overflow-y-auto">
            ${pendingList.map(pm => `
              <div class="p-2.5 bg-white border border-amber-300 rounded-xl flex flex-wrap justify-between items-center gap-2">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center text-base shrink-0">${lmCatIcon(pm.category)}</span>
                  <div class="min-w-0">
                    <div class="font-black text-slate-900 truncate">${lmEscHtml(pm.name)}${pm.village_name ? ` <span class="text-dopen font-bold">• ${lmEscHtml(pm.village_name)}</span>` : ''}</div>
                    <div class="text-[10px] text-slate-500">
                      Usulan: <strong>${lmEscHtml(pm.submitted_by_name || 'Mitra Driver')}</strong> •
                      <a href="https://maps.google.com/?q=${pm.lat},${pm.lng}" target="_blank" class="text-dopen underline font-bold">Cek di Maps (${Number(pm.lat).toFixed(5)}, ${Number(pm.lng).toFixed(5)})</a>
                    </div>
                  </div>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  <button type="button" onclick="approvePendingLandmark('${pm.id}', '${lmEscJs(pm.name)}', '${zoneObj.id}', false)" class="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[10px]">✓ Setujui</button>
                  <button type="button" onclick="approvePendingLandmark('${pm.id}', '${lmEscJs(pm.name)}', '${zoneObj.id}', true)" title="Setujui & tampilkan di tombol cepat pelanggan" class="px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-900 font-black text-[10px]">★ ACC + Pin</button>
                  <button type="button" onclick="rejectPendingLandmark('${pm.id}', '${lmEscJs(pm.name)}', '${zoneObj.id}')" class="px-2 py-1.5 rounded-lg bg-slate-200 hover:bg-red-100 hover:text-red-700 text-slate-700 font-bold text-[10px]">✕</button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <!-- PANEL KIRI: TAMBAH SATUAN ATAU IMPORT MASSAL -->
        ${adminLandmarkMode === 'bulk' ? `
          <div class="p-3.5 bg-blue-50/70 border border-blue-200 rounded-2xl space-y-2.5">
            <div class="flex flex-wrap justify-between items-center gap-2">
              <div class="font-black text-dopen">Import Massal Fasos / Fasum Desa</div>
              <button type="button" onclick="downloadLandmarksCsvTemplate('${lmEscJs(zoneObj.zone_name)}')" class="px-2.5 py-1 rounded-lg bg-white hover:bg-amber-50 text-dopen border border-amber-400 font-black text-[10px]">⬇ Unduh Template CSV</button>
            </div>
            <p class="text-[10px] text-slate-600 leading-relaxed">
              Unggah file <strong>.CSV</strong> atau langsung <strong>copy-paste baris dari Excel / Google Sheets</strong> dengan urutan kolom:<br/>
              <code class="bg-white px-1.5 py-0.5 rounded border border-blue-200 text-dopen font-bold">nama_tempat, kategori, desa, lat, lng, tombol_cepat(ya/tidak)</code>
            </p>
            <label class="block border-2 border-dashed border-amber-400 bg-white hover:bg-amber-50/50 rounded-xl p-2 text-center cursor-pointer font-bold text-dopen text-[11px]">
              📂 Pilih File .CSV dari Komputer
              <input type="file" accept=".csv,.txt" onchange="handleBulkCsvFileSelect(this)" class="hidden" />
            </label>
            <textarea id="lmBulkTextarea" rows="5" placeholder="Atau tempel langsung baris data dari Excel / Google Sheets di sini...&#10;Kantor Bupati Malaka, kantor, Wehali, -9.5658, 124.9012, ya&#10;Pustu Desa Kamanasa, kesehatan, Kamanasa, -9.5801, 124.9120, tidak" class="dopen-input font-mono text-[11px] bg-white"></textarea>
            <div id="lmBulkPreviewInfo" class="text-[10px] text-slate-500 font-semibold">Mendukung pemisah koma (,), titik koma (;), dan tab (Excel). Data duplikat otomatis dilewati.</div>
            <button id="btnRunBulkLm" type="button" onclick="executeBulkLandmarksImport('${zoneObj.id}', '${lmEscJs(zoneObj.zone_name)}')" class="w-full bg-dopen hover:bg-blue-700 text-white font-black py-2.5 rounded-xl border border-amber-400 shadow">
              📥 Import Massal ke ${lmEscHtml(zoneObj.zone_name)}
            </button>
          </div>
        ` : `
          <div class="space-y-2">
            <div class="flex gap-1.5">
              <input id="lmGmapsPaste" type="text" onchange="extractGmapsCoordsToForm()" placeholder="Tempel Link Google Maps / angka -9.5658, 124.9012..." class="dopen-input flex-1 bg-blue-50/40" />
              <button type="button" onclick="extractGmapsCoordsToForm()" class="px-2.5 py-2 rounded-xl bg-blue-100 hover:bg-blue-200 text-dopen font-black text-[10px] shrink-0">Ambil Lat/Lng</button>
              <button type="button" onclick="openLandmarkPointPicker('${lmEscJs(zoneObj.zone_name)}', ${Number(zoneObj.center_lat) || -9.5667}, ${Number(zoneObj.center_lng) || 124.9000})" class="px-2.5 py-2 rounded-xl bg-slate-900 text-amber-300 font-black text-[10px] border border-amber-400 shrink-0">📍 Peta</button>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input id="lmName" type="text" placeholder="Nama Fasum / Tempat (cth: Kantor Bupati)" class="dopen-input" />
              <input id="lmVillage" type="text" placeholder="Desa / Kelurahan (opsional, cth: Wehali)" class="dopen-input" />
            </div>
            <div class="grid grid-cols-3 gap-2">
              <select id="lmCategory" class="dopen-input">
                ${DOPEN_LM_CATS.map(c => `<option value="${c.key}">${c.icon} ${c.label}</option>`).join('')}
              </select>
              <input id="lmLat" type="number" step="any" placeholder="Latitude" class="dopen-input" />
              <input id="lmLng" type="number" step="any" placeholder="Longitude" class="dopen-input" />
            </div>
            <label class="flex items-center gap-2 font-bold text-slate-700 cursor-pointer px-1">
              <input id="lmFeaturedChk" type="checkbox" class="accent-amber-500" />
              <span>★ Pin sebagai Tombol Cepat Bergambar di HP Pelanggan</span>
            </label>
            <button type="button" onclick="submitAdminLandmarkEnhanced('${zoneObj.id}', '${lmEscJs(zoneObj.zone_name)}')" class="w-full bg-dopen hover:bg-blue-700 text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">
              + Simpan Patokan ke ${lmEscHtml(zoneObj.zone_name)}
            </button>
          </div>
        `}

        <!-- PANEL KANAN: DAFTAR PATOKAN AKTIF + CARI + TOGGLE BINTANG -->
        <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3 flex flex-col gap-2">
          <div class="flex items-center justify-between gap-2">
            <div class="font-extrabold text-slate-700 text-[11px] shrink-0">Aktif (${approvedList.length})</div>
            <input type="text" oninput="filterAdminLandmarksList(this.value)" placeholder="Cari nama tempat / desa..." class="w-full max-w-[210px] px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-[11px] font-semibold focus:outline-none focus:border-amber-400" />
          </div>
          <div class="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
            ${approvedList.map(lm => {
              const searchKey = `${lm.name || ''} ${lm.village_name || ''} ${lm.category || ''}`;
              return `
                <div data-lm-row="${lmEscHtml(searchKey)}" class="p-2 bg-white border ${lm.is_featured ? 'border-amber-300 bg-amber-50/30' : 'border-slate-200'} rounded-xl flex justify-between items-center gap-2">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="w-7 h-7 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-sm shrink-0">${lmCatIcon(lm.category)}</span>
                    <div class="min-w-0">
                      <div class="font-extrabold text-slate-800 truncate">${lmEscHtml(lm.name)}</div>
                      <div class="text-[9px] text-slate-500 truncate">${lm.village_name ? `${lmEscHtml(lm.village_name)} • ` : ''}${Number(lm.lat).toFixed(5)}, ${Number(lm.lng).toFixed(5)}</div>
                    </div>
                  </div>
                  <div class="flex items-center gap-1 shrink-0">
                    <button type="button" onclick="toggleLandmarkFeatured('${lm.id}', ${Boolean(lm.is_featured)})" title="${lm.is_featured ? 'Lepas dari Tombol Cepat' : 'Pin ke Tombol Cepat Pelanggan'}" class="w-7 h-7 rounded-lg font-black text-xs border transition ${lm.is_featured ? 'bg-amber-400 text-slate-900 border-amber-500' : 'bg-slate-100 hover:bg-amber-100 text-slate-400 border-slate-200'}">★</button>
                    <button type="button" onclick="deleteZoneLandmark('${lm.id}', '${lmEscJs(lm.name)}', '${zoneObj.id}')" class="px-2 py-1.5 rounded-lg bg-slate-200 hover:bg-red-100 hover:text-red-700 text-slate-700 font-bold text-[10px]">Hapus</button>
                  </div>
                </div>
              `;
            }).join('') || '<p class="text-[11px] text-slate-400 text-center py-8">Belum ada patokan lokal. Gunakan <strong>Tambah Satuan</strong> atau <strong>Import Massal CSV/Excel</strong> untuk mengisi fasos/fasum tiap desa!</p>'}
          </div>
        </div>
      </div>
    </div>
  `;
}

// =========================================================================
// 4. FITUR DRIVER BANTU PETAKAN DAERAH (CROWDSOURCING GPS LAPANGAN)
// =========================================================================
function renderDriverMapContributionCard() {
  const st = window.DOPEN_STATE;
  if (!st?.profile || st.profile.driver_verification_status !== 'verified' || !st.activeZone) return '';
  return `
    <div class="bg-blue-50/80 border-2 border-blue-200 rounded-2xl p-3 mb-3 flex justify-between items-center gap-2 text-xs animate-dopen-card">
      <div class="min-w-0">
        <div class="font-black text-dopen">📍 Bantu Petakan ${lmEscHtml(st.activeZone.zone_name)}</div>
        <div class="text-[10px] text-slate-600 leading-snug">Lagi di depan Kantor, Sekolah, Pustu, atau Pasar yang belum ada di peta? Tandai biar penumpang mudah pesan!</div>
      </div>
      <button type="button" onclick="openDriverSubmitLandmarkModal()" class="px-3 py-2 rounded-xl bg-dopen hover:bg-blue-700 text-white font-black text-[10px] border border-amber-400 shadow shrink-0">
        + Tandai Lokasi
      </button>
    </div>
  `;
}

function openDriverSubmitLandmarkModal() {
  const st = window.DOPEN_STATE;
  const modal = document.getElementById('dopenCustomDialog');
  const box = document.getElementById('dopenCustomDialogBox');
  if (!modal || !box || !st?.activeZone) return;

  const fallbackLat = st.pickupCoords?.lat || Number(st.activeZone.center_lat) || -9.5667;
  const fallbackLng = st.pickupCoords?.lng || Number(st.activeZone.center_lng) || 124.9000;

  box.innerHTML = `
    <div class="text-left space-y-2.5 text-xs">
      <div>
        <span class="px-2 py-0.5 rounded bg-blue-100 text-dopen font-black text-[9px] uppercase">KONTRIBUSI MITRA DRIVER</span>
        <div class="font-black text-sm text-slate-900 mt-1">Tandai Patokan di Posisi Anda Sekarang</div>
        <div id="drvLmGpsStatus" class="text-[10px] text-amber-700 font-bold mt-0.5">Mengunci titik GPS HP Anda...</div>
      </div>
      <input id="drvLmLat" type="hidden" value="${fallbackLat}" />
      <input id="drvLmLng" type="hidden" value="${fallbackLng}" />
      <div>
        <label class="text-[10px] font-bold text-slate-500">Nama Tempat / Fasilitas Umum *</label>
        <input id="drvLmName" type="text" placeholder="cth: Kantor Bupati Malaka, Pustu Desa X..." class="dopen-input mt-0.5" />
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="text-[10px] font-bold text-slate-500">Desa / Kelurahan</label>
          <input id="drvLmVillage" type="text" placeholder="cth: Wehali" class="dopen-input mt-0.5" />
        </div>
        <div>
          <label class="text-[10px] font-bold text-slate-500">Kategori</label>
          <select id="drvLmCategory" class="dopen-input mt-0.5">
            ${DOPEN_LM_CATS.map(c => `<option value="${c.key}">${c.icon} ${c.label.split('/')[0].trim()}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="grid grid-cols-2 gap-2 pt-1">
        <button type="button" onclick="document.getElementById('dopenCustomDialog').classList.add('hidden')" class="bg-slate-100 text-slate-700 font-bold py-2.5 rounded-xl">Batal</button>
        <button id="btnSendDrvLm" type="button" onclick="submitDriverLandmarkContribution()" class="bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">Kirim ke Admin</button>
      </div>
    </div>
  `;
  modal.classList.remove('hidden');

  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const acc = Math.round(pos.coords.accuracy || 0);
        const latEl = document.getElementById('drvLmLat');
        const lngEl = document.getElementById('drvLmLng');
        const stEl = document.getElementById('drvLmGpsStatus');
        if (latEl) latEl.value = lat;
        if (lngEl) lngEl.value = lng;
        if (stEl) {
          stEl.className = 'text-[10px] text-emerald-700 font-bold mt-0.5';
          stEl.innerText = `✓ GPS Terkunci: ${lat}, ${lng}${acc ? ` (akurasi ±${acc}m)` : ''}`;
        }
      },
      () => {
        const stEl = document.getElementById('drvLmGpsStatus');
        if (stEl) stEl.innerText = `Memakai lokasi terakhir: ${fallbackLat.toFixed(5)}, ${fallbackLng.toFixed(5)}`;
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }
}

async function submitDriverLandmarkContribution() {
  const st = window.DOPEN_STATE;
  const name = document.getElementById('drvLmName')?.value.trim();
  const village = document.getElementById('drvLmVillage')?.value.trim() || null;
  const category = document.getElementById('drvLmCategory')?.value || 'umum';
  const lat = Number(document.getElementById('drvLmLat')?.value);
  const lng = Number(document.getElementById('drvLmLng')?.value);
  const btn = document.getElementById('btnSendDrvLm');

  if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return showDopenToast('Isi nama tempat terlebih dahulu!', 'error');
  }

  if (btn) { btn.disabled = true; btn.innerText = 'Mengirim...'; }
  try {
    const { error } = await window.sb.from('zone_landmarks').insert([{
      zone_id: st.activeZone.id,
      name,
      village_name: village,
      category,
      lat,
      lng,
      is_featured: false,
      status: 'pending',
      submitted_by: st.user.id,
      submitted_by_name: st.profile?.full_name || 'Mitra Driver'
    }]);

    if (error) return showDopenAlert('Gagal Mengirim Lokasi', error.message);
    document.getElementById('dopenCustomDialog')?.classList.add('hidden');
    showDopenToast(`Terima kasih! "${name}" dikirim ke Admin untuk disetujui.`);
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = 'Kirim ke Admin'; }
  }
}

// =========================================================================
// 5. PENCARIAN GABUNGAN PELANGGAN (PATOKAN LOKAL + NAMA UMKM + TERSIMPAN + OSM)
// =========================================================================
async function loadUnifiedCustomerLocations(zoneId) {
  if (!zoneId) {
    window.DOPEN_ZONE_LANDMARKS = [];
    window.DOPEN_ZONE_MERCHANTS = [];
    return [];
  }

  // Sertakan juga zona tetangga dalam 1 Grup Daratan (misal Kota Kupang <-> Kab. Kupang)
  const st = window.DOPEN_STATE;
  const curZone = (st?.allZones || []).find(z => z.id === zoneId) || st?.activeZone;
  const groupKey = String(curZone?.landmass_group || '').trim().toLowerCase();
  const relatedZoneIds = groupKey
    ? (st?.allZones || [])
        .filter(z => String(z.landmass_group || '').trim().toLowerCase() === groupKey)
        .map(z => z.id)
    : [zoneId];
  if (!relatedZoneIds.includes(zoneId)) relatedZoneIds.push(zoneId);

  try {
    const [{ data: lms }, { data: shops }] = await Promise.all([
      window.sb
        .from('zone_landmarks')
        .select('*')
        .in('zone_id', relatedZoneIds)
        .eq('status', 'approved')
        .order('is_featured', { ascending: false })
        .order('name', { ascending: true }),
      window.sb
        .from('merchants')
        .select('id, zone_id, shop_name, category, address, lat, lng, verification_status')
        .in('zone_id', relatedZoneIds)
    ]);

    window.DOPEN_ZONE_LANDMARKS = lms || [];
    window.DOPEN_ZONE_MERCHANTS = (shops || []).filter(s =>
      Number.isFinite(Number(s.lat)) &&
      Number.isFinite(Number(s.lng)) &&
      Number(s.lat) !== 0 &&
      Number(s.lng) !== 0 &&
      (!s.verification_status || s.verification_status === 'verified')
    );
  } catch (e) {
    window.DOPEN_ZONE_LANDMARKS = [];
    window.DOPEN_ZONE_MERCHANTS = [];
  }
  return window.DOPEN_ZONE_LANDMARKS;
}

function pickUnifiedLandmark(targetType, idx) {
  const lm = window.DOPEN_ZONE_LANDMARKS[idx];
  if (!lm) return;
  document.getElementById('addressSuggestions')?.classList.add('hidden');
  const label = lm.village_name ? `${lm.name} (${lm.village_name})` : lm.name;
  if (typeof selectSearchedPlace === 'function') {
    selectSearchedPlace(targetType, Number(lm.lat), Number(lm.lng), label);
  }
}

function pickUnifiedMerchant(targetType, idx) {
  const m = window.DOPEN_ZONE_MERCHANTS[idx];
  if (!m) return;
  document.getElementById('addressSuggestions')?.classList.add('hidden');
  if (typeof selectSearchedPlace === 'function') {
    selectSearchedPlace(targetType, Number(m.lat), Number(m.lng), m.shop_name);
  }
}

function pickUnifiedOsm(targetType, idx) {
  const item = window.DOPEN_LAST_OSM_RESULTS[idx];
  if (!item) return;
  document.getElementById('addressSuggestions')?.classList.add('hidden');
  if (typeof selectSearchedPlace === 'function') {
    selectSearchedPlace(targetType, Number(item.lat), Number(item.lon), item.display_name.split(',').slice(0, 2).join(', '));
  }
}

function renderCustomerQuickChipsHtml(zoneName) {
  const curZoneId = window.DOPEN_STATE?.activeZone?.id;
  const localOnly = (window.DOPEN_ZONE_LANDMARKS || [])
    .map((lm, idx) => ({ ...lm, _idx: idx }))
    .filter(lm => !curZoneId || lm.zone_id === curZoneId);

  if (localOnly.length === 0) return '';

  const featured = localOnly.filter(lm => lm.is_featured);
  const chips = (featured.length > 0 ? featured : localOnly).slice(0, 12);

  return `
    <div class="space-y-1 pt-0.5">
      <div class="text-[10px] font-extrabold text-slate-600">Pilih Cepat Tujuan (${lmEscHtml(zoneName)}):</div>
      <div class="flex gap-1.5 overflow-x-auto pb-1">
        ${chips.map(lm => `
          <button type="button" onclick="pickUnifiedLandmark('dropoff', ${lm._idx})" class="px-2.5 py-1.5 rounded-xl bg-white/95 hover:bg-blue-50 text-slate-800 border-2 border-blue-200 hover:border-amber-400 text-[11px] font-extrabold shrink-0 flex items-center gap-1 shadow-sm transition active:scale-95">
            <span>${lmCatIcon(lm.category)}</span>
            <span>${lmEscHtml(lm.name)}</span>
          </button>
        `).join('')}
      </div>
    </div>
  `;
}

function renderUnifiedCustomerSuggestions(targetType, query, osmLoading, osmItems) {
  const box = document.getElementById('addressSuggestions');
  if (!box) return;

  const qLower = String(query || '').toLowerCase();
  window.DOPEN_LAST_OSM_RESULTS = Array.isArray(osmItems) ? osmItems : [];

  // 1) Patokan Resmi Dopen (bisa cari nama tempat ATAU nama desa!)
  const matchedLandmarks = (window.DOPEN_ZONE_LANDMARKS || [])
    .map((lm, idx) => ({ ...lm, _idx: idx }))
    .filter(lm =>
      (lm.name || '').toLowerCase().includes(qLower) ||
      (lm.village_name || '').toLowerCase().includes(qLower)
    )
    .slice(0, 8);

  // 2) Mitra UMKM Terverifikasi Dopen
  const matchedMerchants = (window.DOPEN_ZONE_MERCHANTS || [])
    .map((m, idx) => ({ ...m, _idx: idx }))
    .filter(m =>
      (m.shop_name || '').toLowerCase().includes(qLower) ||
      (m.address || '').toLowerCase().includes(qLower)
    )
    .slice(0, 5);

  // 3) Lokasi Tersimpan Pribadi Pelanggan
  const savedPlaces = typeof getSavedPlaces === 'function' ? getSavedPlaces() : [];
  const savedMatches = savedPlaces
    .map((pl, origIdx) => ({ ...pl, _origIdx: origIdx }))
    .filter(pl => (pl.name || '').toLowerCase().includes(qLower));

  const localHtml = matchedLandmarks.map(lm => `
    <button type="button" onclick="pickUnifiedLandmark('${targetType}', ${lm._idx})" class="w-full text-left px-3 py-2.5 hover:bg-blue-50 border-b border-slate-100 flex items-center gap-2.5 text-xs">
      <span class="w-7 h-7 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-sm shrink-0">${lmCatIcon(lm.category)}</span>
      <div class="min-w-0 flex-1">
        <div class="font-extrabold text-slate-900 truncate">${lmEscHtml(lm.name)}</div>
        <div class="text-[10px] text-dopen font-bold truncate">Patokan Dopen${lm.village_name ? ` • ${lmEscHtml(lm.village_name)}` : ''}</div>
      </div>
    </button>
  `).join('');

  const merchantHtml = matchedMerchants.map(m => `
    <button type="button" onclick="pickUnifiedMerchant('${targetType}', ${m._idx})" class="w-full text-left px-3 py-2.5 hover:bg-emerald-50 border-b border-slate-100 flex items-center gap-2.5 text-xs">
      <span class="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-sm shrink-0">🏪</span>
      <div class="min-w-0 flex-1">
        <div class="font-extrabold text-slate-900 truncate">${lmEscHtml(m.shop_name)}</div>
        <div class="text-[10px] text-emerald-700 font-bold truncate">Mitra UMKM • ${lmEscHtml(m.category || m.address || 'Terverifikasi')}</div>
      </div>
    </button>
  `).join('');

  const savedHtml = savedMatches.map(pl => `
    <button type="button" onclick="document.getElementById('addressSuggestions')?.classList.add('hidden'); applySavedPlace('${targetType}', ${pl._origIdx})" class="w-full text-left px-3 py-2 hover:bg-amber-50 border-b border-slate-100 flex items-center gap-2 text-xs">
      <span class="text-amber-500 font-black">★</span>
      <span class="font-bold text-slate-800 truncate">${lmEscHtml(pl.name)}</span>
      <span class="text-[9px] text-slate-400 ml-auto">Tersimpan</span>
    </button>
  `).join('');

  const osmHtml = window.DOPEN_LAST_OSM_RESULTS.map((item, idx) => {
    const shortName = item.display_name.split(',').slice(0, 3).join(', ');
    return `
      <button type="button" onclick="pickUnifiedOsm('${targetType}', ${idx})" class="w-full text-left px-3 py-2 hover:bg-slate-50 border-b border-slate-100 text-xs">
        <div class="font-bold text-slate-800 truncate">${lmEscHtml(shortName)}</div>
        <div class="text-[9px] text-slate-400 truncate">${lmEscHtml(item.display_name)}</div>
      </button>
    `;
  }).join('');

  const hasAny = Boolean(localHtml || merchantHtml || savedHtml || osmHtml);

  box.innerHTML = `
    ${localHtml}
    ${merchantHtml}
    ${savedHtml}
    ${osmHtml}
    ${osmLoading ? `<div class="px-3 py-2 text-[10px] text-slate-400 font-semibold text-center">Mencari di peta global...</div>` : ''}
    ${!hasAny && !osmLoading ? `<div class="px-3 py-2 text-[11px] text-amber-800 bg-amber-50 font-bold text-center">Nama "${lmEscHtml(query)}" belum terdaftar di peta.</div>` : ''}
    <button type="button" onclick="activateManualMapPin('${targetType}')" class="w-full px-3 py-2.5 bg-blue-50 hover:bg-blue-100 text-dopen font-black text-xs text-center flex items-center justify-center gap-1.5">
      <span>📍</span>
      <span>Tidak ketemu? Ketuk Peta untuk Tandai Lokasi Sendiri</span>
    </button>
  `;
  box.classList.remove('hidden');
}
