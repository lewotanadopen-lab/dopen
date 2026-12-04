// app-geofence.js - Polygon Geofencing (Ray-Casting), Grup Daratan (Anti-Seberang Laut) & Editor Peta Satelit Interaktif
window.DOPEN_DRAFT_POLYGON = null;

let dopenGeoMapInstance = null;
let dopenGeoPoints = [];
let dopenGeoMarkers = [];
let dopenGeoPolygonLayer = null;
let dopenGeoTileLayer = null;
let dopenGeoIsSatellite = true;
let dopenGeoModalConfig = null;

// =========================================================================
// 1. ALGORITMA RAY-CASTING: CEK APAKAH KOORDINAT DI DALAM POLIGON
// =========================================================================
function isPointInPolygon(lat, lng, polygon) {
  if (!Array.isArray(polygon) || polygon.length < 3) return false;
  const x = Number(lat);
  const y = Number(lng);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;

  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = Number(polygon[i][0]);
    const yi = Number(polygon[i][1]);
    const xj = Number(polygon[j][0]);
    const yj = Number(polygon[j][1]);

    const intersect = ((yi > y) !== (yj > y)) &&
      (x < ((xj - xi) * (y - yi)) / ((yj - yi) || 1e-12) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function computePolygonMetrics(points) {
  if (!Array.isArray(points) || points.length === 0) return null;
  let sumLat = 0, sumLng = 0;
  points.forEach((pt) => {
    sumLat += Number(pt[0]);
    sumLng += Number(pt[1]);
  });
  const centerLat = Number((sumLat / points.length).toFixed(6));
  const centerLng = Number((sumLng / points.length).toFixed(6));

  let maxKm = 2;
  points.forEach((pt) => {
    if (typeof getDistanceKmBetween === 'function') {
      const d = getDistanceKmBetween(centerLat, centerLng, Number(pt[0]), Number(pt[1]));
      if (d > maxKm) maxKm = d;
    }
  });
  return { centerLat, centerLng, radiusKm: Math.max(2, Math.ceil(maxKm)) };
}

// Deteksi Wilayah Akurat: Prioritas Poligon Ketat, Fallback Radius hanya bagi wilayah tanpa Poligon
function findZoneForCoords(lat, lng, zonesList) {
  const zones = Array.isArray(zonesList) ? zonesList : (window.DOPEN_STATE?.allZones || []);
  if (!zones.length) return null;

  // 1) Cek semua wilayah yang sudah memakai Poligon (100% patuh garis pantai/batas)
  for (const z of zones) {
    if (Array.isArray(z.polygon_coords) && z.polygon_coords.length >= 3) {
      if (isPointInPolygon(lat, lng, z.polygon_coords)) {
        return z;
      }
    }
  }

  // 2) Fallback ke radius HANYA untuk wilayah yang belum digambar poligonnya
  let nearestZone = null;
  let minDistance = Infinity;
  zones.forEach((z) => {
    if (Array.isArray(z.polygon_coords) && z.polygon_coords.length >= 3) return;
    if (typeof getDistanceKmBetween !== 'function') return;
    const dist = getDistanceKmBetween(lat, lng, Number(z.center_lat), Number(z.center_lng));
    if (dist < minDistance) {
      minDistance = dist;
      nearestZone = z;
    }
  });

  const allowedRadius = Number(nearestZone?.radius_km) || 35;
  if (nearestZone && minDistance <= allowedRadius) {
    return nearestZone;
  }
  return null;
}

// Validasi Titik Tujuan: Izinkan lintas kota jika masih 1 Grup Daratan, Tolak jika seberang laut
function validateDropoffCoordsForZone(dropoffLat, dropoffLng, pickupZone, zonesList) {
  if (!pickupZone) return { allowed: true };
  const zones = Array.isArray(zonesList) ? zonesList : (window.DOPEN_STATE?.allZones || []);
  const hasPoly = Array.isArray(pickupZone.polygon_coords) && pickupZone.polygon_coords.length >= 3;

  // 1) Masih di dalam poligon wilayah jemput -> Pasti boleh
  if (hasPoly && isPointInPolygon(dropoffLat, dropoffLng, pickupZone.polygon_coords)) {
    return { allowed: true, targetZone: pickupZone };
  }

  // 2) Masuk ke wilayah aktif lain -> Boleh jika 1 Grup Daratan yang sama
  const targetZone = findZoneForCoords(dropoffLat, dropoffLng, zones);
  if (targetZone) {
    if (targetZone.id === pickupZone.id) return { allowed: true, targetZone };
    const g1 = String(pickupZone.landmass_group || '').trim().toLowerCase();
    const g2 = String(targetZone.landmass_group || '').trim().toLowerCase();
    if (g1 && g2 && g1 === g2) {
      return { allowed: true, targetZone, crossZone: true };
    }
    return {
      allowed: false,
      reason: `Tujuan berada di wilayah ${targetZone.zone_name} yang berbeda pulau / grup daratan dengan ${pickupZone.zone_name}.`
    };
  }

  // 3) Di luar semua poligon aktif -> Jika wilayah jemput pakai poligon ketat, tolak
  if (hasPoly) {
    return {
      allowed: false,
      reason: `Titik tujuan berada di luar batas area layanan ${pickupZone.zone_name}. Pilih lokasi di dalam wilayah yang terlayani.`
    };
  }
  return { allowed: true };
}

// =========================================================================
// 2. MODAL EDITOR PETA POLIGON & PICKER KOORDINAT (LEAFLET + SATELIT)
// =========================================================================
function ensureDopenGeoModalDom() {
  let el = document.getElementById('dopenGeoModal');
  if (el) return el;

  el = document.createElement('div');
  el.id = 'dopenGeoModal';
  el.className = 'hidden fixed inset-0 z-[95] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4';
  el.innerHTML = `
    <div class="bg-white border-2 border-amber-400 rounded-3xl w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden shadow-2xl animate-dopen-card">
      <div class="bg-gradient-to-r from-[#051E4A] to-[#1264D8] text-white px-4 py-3 flex flex-wrap justify-between items-center gap-2">
        <div>
          <div id="geoModalBadge" class="text-[9px] font-black uppercase tracking-widest text-amber-300">EDITOR PETA GEOFENCING</div>
          <h3 id="geoModalTitle" class="text-sm sm:text-base font-black">Gambar Batas Wilayah</h3>
        </div>
        <button type="button" onclick="closeDopenGeoModal()" class="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-red-500 text-white font-black text-xs">✕ Tutup</button>
      </div>

      <div class="p-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-2 text-xs">
        <div class="flex flex-1 min-w-[200px] gap-1.5">
          <input id="geoSearchInput" type="text" onkeydown="if(event.key==='Enter') searchPlaceInGeoModal()" placeholder="Cari kota / pulau / jalan (cth: Waiwerang, Larantuka, Oesao)..." class="dopen-input flex-1" />
          <button type="button" onclick="searchPlaceInGeoModal()" class="px-3 py-2 rounded-xl bg-dopen text-white font-black shrink-0 border border-amber-400">Cari</button>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" id="btnToggleGeoTile" onclick="toggleGeoMapLayer()" class="px-3 py-2 rounded-xl bg-slate-900 text-amber-300 font-extrabold">🛰️ Mode Satelit</button>
          <button type="button" id="btnGeoUndo" onclick="undoGeoPolygonPoint()" class="px-3 py-2 rounded-xl bg-amber-100 text-amber-900 font-extrabold">↶ Undo</button>
          <button type="button" id="btnGeoClear" onclick="clearGeoPolygonPoints()" class="px-3 py-2 rounded-xl bg-red-100 text-red-700 font-extrabold">Hapus Titik</button>
        </div>
      </div>

      <div class="relative flex-1 min-h-[340px] sm:min-h-[430px] bg-slate-200">
        <div id="dopenGeoMapCanvas" class="w-full h-[360px] sm:h-[450px]"></div>
      </div>

      <div class="p-3.5 bg-white border-t border-slate-200 flex flex-wrap justify-between items-center gap-2 text-xs">
        <div id="geoModalStatus" class="text-slate-600 font-bold">Klik pada peta untuk meletakkan titik sudut batas wilayah.</div>
        <div class="flex items-center gap-2">
          <button type="button" onclick="closeDopenGeoModal()" class="px-4 py-2.5 rounded-xl bg-slate-200 text-slate-700 font-bold">Batal</button>
          <button type="button" id="btnSaveGeoModal" onclick="confirmDopenGeoModal()" class="px-5 py-2.5 rounded-xl bg-dopen hover:bg-blue-700 text-white font-black border-2 border-amber-400 shadow">✓ Simpan Batas Peta</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(el);
  return el;
}

function applyGeoTileLayer() {
  if (!dopenGeoMapInstance) return;
  if (dopenGeoTileLayer) {
    dopenGeoMapInstance.removeLayer(dopenGeoTileLayer);
  }
  if (dopenGeoIsSatellite) {
    dopenGeoTileLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 18, attribution: 'Esri Satellite' }
    ).addTo(dopenGeoMapInstance);
  } else {
    dopenGeoTileLayer = L.tileLayer(
      'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      { maxZoom: 19, attribution: 'OpenStreetMap' }
    ).addTo(dopenGeoMapInstance);
  }
  const btn = document.getElementById('btnToggleGeoTile');
  if (btn) btn.innerText = dopenGeoIsSatellite ? '🗺️ Peta Jalan' : '🛰️ Peta Satelit';
}

function toggleGeoMapLayer() {
  dopenGeoIsSatellite = !dopenGeoIsSatellite;
  applyGeoTileLayer();
}

function redrawGeoMapShapes() {
  if (!dopenGeoMapInstance) return;
  dopenGeoMarkers.forEach((m) => dopenGeoMapInstance.removeLayer(m));
  dopenGeoMarkers = [];
  if (dopenGeoPolygonLayer) {
    dopenGeoMapInstance.removeLayer(dopenGeoPolygonLayer);
    dopenGeoPolygonLayer = null;
  }

  const isPointMode = dopenGeoModalConfig?.mode === 'point';

  dopenGeoPoints.forEach((pt, idx) => {
    const marker = L.circleMarker([pt[0], pt[1]], {
      radius: isPointMode ? 9 : 6,
      color: '#FFFFFF',
      weight: 2,
      fillColor: idx === 0 ? '#10B981' : '#F59E0B',
      fillOpacity: 1
    }).addTo(dopenGeoMapInstance);
    marker.bindTooltip(isPointMode ? 'Titik Dipilih' : `Titik #${idx + 1}`, { direction: 'top' });
    dopenGeoMarkers.push(marker);
  });

  if (!isPointMode && dopenGeoPoints.length >= 2) {
    dopenGeoPolygonLayer = L.polygon(dopenGeoPoints, {
      color: '#F59E0B',
      weight: 3,
      fillColor: '#1264D8',
      fillOpacity: 0.28
    }).addTo(dopenGeoMapInstance);
  }

  const statusEl = document.getElementById('geoModalStatus');
  if (statusEl) {
    if (isPointMode) {
      statusEl.innerHTML = dopenGeoPoints.length
        ? `Titik dipilih: <strong class="text-dopen">${dopenGeoPoints[0][0].toFixed(6)}, ${dopenGeoPoints[0][1].toFixed(6)}</strong>`
        : 'Klik 1 titik pada peta untuk memilih lokasi.';
    } else if (dopenGeoPoints.length < 3) {
      statusEl.innerHTML = `Titik sudut: <strong class="text-amber-700">${dopenGeoPoints.length}</strong> (klik minimal <strong>3 titik</strong> mengelilingi area layanan).`;
    } else {
      const m = computePolygonMetrics(dopenGeoPoints);
      statusEl.innerHTML = `<span class="text-emerald-700">✓ Poligon siap (${dopenGeoPoints.length} titik)</span> • Pusat: ${m.centerLat}, ${m.centerLng} • Est. Jangkauan ~${m.radiusKm} km`;
    }
  }
}

function undoGeoPolygonPoint() {
  dopenGeoPoints.pop();
  redrawGeoMapShapes();
}

function clearGeoPolygonPoints() {
  dopenGeoPoints = [];
  redrawGeoMapShapes();
}

async function searchPlaceInGeoModal() {
  const q = document.getElementById('geoSearchInput')?.value.trim();
  if (!q || !dopenGeoMapInstance) return;
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q + ', Indonesia')}`);
    const list = await res.json();
    if (!list || !list.length) {
      return showDopenToast(`Lokasi "${q}" tidak ditemukan. Coba ketik nama kabupaten/kecamatan terdekat.`, 'error');
    }
    const lat = Number(list[0].lat);
    const lng = Number(list[0].lon);
    dopenGeoMapInstance.setView([lat, lng], 13);
    showDopenToast(`Peta diarahkan ke ${list[0].display_name.split(',')[0]}`);
  } catch (e) {
    showDopenToast('Gagal mencari lokasi. Geser peta secara manual.', 'error');
  }
}

function closeDopenGeoModal() {
  const el = document.getElementById('dopenGeoModal');
  if (el) el.classList.add('hidden');
  if (dopenGeoMapInstance) {
    dopenGeoMapInstance.remove();
    dopenGeoMapInstance = null;
  }
  dopenGeoTileLayer = null;
  dopenGeoMarkers = [];
  dopenGeoPolygonLayer = null;
}

function openDopenPolygonModal(config) {
  if (typeof L === 'undefined') {
    return showDopenAlert('Peta Belum Siap', 'Library peta Leaflet belum termuat.');
  }
  const modal = ensureDopenGeoModalDom();
  dopenGeoModalConfig = config || {};
  const isPointMode = config.mode === 'point';

  document.getElementById('geoModalBadge').innerText = isPointMode ? 'PEMILIH TITIK KOORDINAT GPS' : 'EDITOR POLIGON BATAS WILAYAH (GEOFENCING)';
  document.getElementById('geoModalTitle').innerText = config.title || (isPointMode ? 'Pilih Titik di Peta' : 'Gambar Poligon Batas Wilayah');
  document.getElementById('btnGeoUndo').classList.toggle('hidden', isPointMode);
  document.getElementById('btnSaveGeoModal').innerText = isPointMode ? '✓ Gunakan Titik Ini' : '✓ Simpan Poligon Wilayah';
  document.getElementById('geoSearchInput').value = config.defaultSearch || '';

  dopenGeoPoints = Array.isArray(config.initialPolygon)
    ? config.initialPolygon.map((p) => [Number(p[0]), Number(p[1])])
    : (isPointMode && Number(config.centerLat) && Number(config.centerLng)
      ? [[Number(config.centerLat), Number(config.centerLng)]]
      : []);

  modal.classList.remove('hidden');

  if (dopenGeoMapInstance) {
    dopenGeoMapInstance.remove();
    dopenGeoMapInstance = null;
  }

  const startLat = Number(config.centerLat) || (dopenGeoPoints[0]?.[0]) || -8.3872; // Default area Waiwerang / NTT
  const startLng = Number(config.centerLng) || (dopenGeoPoints[0]?.[1]) || 123.1686;
  const startZoom = Number(config.zoom) || (isPointMode ? 15 : 12);

  dopenGeoMapInstance = L.map('dopenGeoMapCanvas', { zoomControl: true }).setView([startLat, startLng], startZoom);
  applyGeoTileLayer();

  dopenGeoMapInstance.on('click', (e) => {
    const pt = [Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6))];
    if (isPointMode) {
      dopenGeoPoints = [pt];
    } else {
      dopenGeoPoints.push(pt);
    }
    redrawGeoMapShapes();
  });

  redrawGeoMapShapes();

  setTimeout(() => {
    if (!dopenGeoMapInstance) return;
    dopenGeoMapInstance.invalidateSize(true);
    if (!isPointMode && dopenGeoPolygonLayer) {
      dopenGeoMapInstance.fitBounds(dopenGeoPolygonLayer.getBounds(), { padding: [28, 28] });
    }
  }, 180);
}

async function confirmDopenGeoModal() {
  const cfg = dopenGeoModalConfig || {};

  if (cfg.mode === 'point') {
    if (!dopenGeoPoints.length) return showDopenToast('Klik 1 titik di peta terlebih dahulu!', 'error');
    const [lat, lng] = dopenGeoPoints[0];
    const latEl = document.getElementById(cfg.latInputId);
    const lngEl = document.getElementById(cfg.lngInputId);
    if (latEl) latEl.value = lat;
    if (lngEl) lngEl.value = lng;
    closeDopenGeoModal();
    showDopenToast(`Koordinat dipilih: ${lat}, ${lng}`);
    return;
  }

  // Mode Poligon
  if (dopenGeoPoints.length > 0 && dopenGeoPoints.length < 3) {
    return showDopenToast('Poligon minimal membutuhkan 3 titik sudut! (Atau hapus semua titik untuk kembali ke mode radius)', 'error');
  }

  const polyToSave = dopenGeoPoints.length >= 3 ? dopenGeoPoints : null;
  const metrics = polyToSave ? computePolygonMetrics(polyToSave) : null;

  if (cfg.mode === 'new_zone') {
    window.DOPEN_DRAFT_POLYGON = polyToSave;
    if (metrics) {
      const latEl = document.getElementById('newZoneLat');
      const lngEl = document.getElementById('newZoneLng');
      const radEl = document.getElementById('newZoneRadius');
      if (latEl) latEl.value = metrics.centerLat;
      if (lngEl) lngEl.value = metrics.centerLng;
      if (radEl) radEl.value = metrics.radiusKm;
    }
    const badge = document.getElementById('newZonePolyBadge');
    if (badge) {
      badge.innerHTML = polyToSave
        ? `<span class="text-emerald-700 font-black">✓ Poligon Siap (${polyToSave.length} titik sudut)</span>`
        : `<span class="text-slate-500">Mode Radius Lingkaran (Belum pakai poligon)</span>`;
    }
    closeDopenGeoModal();
    showDopenToast(polyToSave ? `Poligon ${polyToSave.length} titik siap disimpan bersama wilayah baru!` : 'Poligon dikosongkan (kembali ke mode radius).');
    return;
  }

  if (cfg.mode === 'edit_zone' && cfg.zoneId) {
    const updatePayload = { polygon_coords: polyToSave };
    if (metrics) {
      updatePayload.center_lat = metrics.centerLat;
      updatePayload.center_lng = metrics.centerLng;
      updatePayload.radius_km = metrics.radiusKm;
    }
    const { error } = await window.sb.from('service_zones').update(updatePayload).eq('id', cfg.zoneId);
    if (error) return showDopenAlert('Gagal Simpan Poligon', error.message);

    if (typeof logAdminActivity === 'function') {
      await logAdminActivity(
        'UPDATE_ZONE_POLYGON',
        cfg.zoneName || 'Wilayah',
        polyToSave ? `Poligon geofencing diperbarui (${polyToSave.length} titik)` : 'Poligon dihapus (kembali ke mode radius)',
        cfg.zoneId
      );
    }
    closeDopenGeoModal();
    showDopenToast(polyToSave ? `Poligon batas ${cfg.zoneName} (${polyToSave.length} titik) resmi aktif!` : `Poligon ${cfg.zoneName} dihapus.`);
    if (typeof renderAdminSettingsTab === 'function') renderAdminSettingsTab();
  }
}

async function openExistingZonePolygonEditor(zoneId) {
  const { data: z } = await window.sb.from('service_zones').select('*').eq('id', zoneId).single();
  if (!z) return showDopenToast('Data wilayah tidak ditemukan.', 'error');
  openDopenPolygonModal({
    mode: 'edit_zone',
    zoneId: z.id,
    zoneName: z.zone_name,
    title: `Gambar Batas Poligon • ${z.zone_name}`,
    defaultSearch: z.zone_name,
    centerLat: Number(z.center_lat) || -10.1772,
    centerLng: Number(z.center_lng) || 123.6070,
    initialPolygon: Array.isArray(z.polygon_coords) ? z.polygon_coords : []
  });
}

function openNewZonePolygonEditor() {
  const name = document.getElementById('newZoneName')?.value.trim() || 'Waiwerang';
  const lat = Number(document.getElementById('newZoneLat')?.value) || -8.3872;
  const lng = Number(document.getElementById('newZoneLng')?.value) || 123.1686;
  openDopenPolygonModal({
    mode: 'new_zone',
    title: `Gambar Poligon Wilayah Baru (${name})`,
    defaultSearch: name,
    centerLat: lat,
    centerLng: lng,
    initialPolygon: Array.isArray(window.DOPEN_DRAFT_POLYGON) ? window.DOPEN_DRAFT_POLYGON : []
  });
}
