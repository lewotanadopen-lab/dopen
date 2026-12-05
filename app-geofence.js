// app-geofence.js - Multi-Polygon Geofencing (Kantong Zona), Grup Daratan, Satelit Hybrid, Midpoint '+' & Hapus 1 Titik
window.DOPEN_DRAFT_POLYGON = null;

let dopenGeoMapInstance = null;
let dopenGeoPockets = []; // Format: [{ name: 'Waiwerang', coords: [[lat,lng], ...] }]
let dopenGeoActiveIdx = 0;
let dopenGeoPointCoord = null; // Khusus mode 'point' (Pitstop / Medan Khusus)
let dopenGeoMarkers = [];
let dopenGeoMidMarkers = [];
let dopenGeoPocketLayers = [];
let dopenGeoRefLayers = [];
let dopenGeoTileLayer = null;
let dopenGeoMapMode = 'hybrid'; // 'hybrid' | 'satellite' | 'street'
let dopenGeoModalConfig = null;
let dopenGeoResizeHandler = null;

// =========================================================================
// 1. NORMALISASI DATA POLIGON (KOMPATIBEL TUNGGAL LAMA & MULTI-KANTONG BARU)
// =========================================================================
function normalizeZonePolygons(raw) {
  if (!Array.isArray(raw) || raw.length === 0) return [];

  // Format lama: [[lat, lng], [lat, lng], ...]
  if (Array.isArray(raw[0]) && typeof raw[0][0] === 'number') {
    if (raw.length < 3) return [];
    return [{ name: 'Kantong 1', coords: raw.map((p) => [Number(p[0]), Number(p[1])]) }];
  }

  // Format baru multi-kantong: [{ name: 'Waiwerang', coords: [[lat,lng], ...] }, ...]
  const valid = [];
  raw.forEach((item, idx) => {
    if (item && Array.isArray(item.coords) && item.coords.length >= 3) {
      valid.push({
        name: String(item.name || `Kantong ${idx + 1}`).trim(),
        coords: item.coords.map((p) => [Number(p[0]), Number(p[1])])
      });
    }
  });
  return valid;
}

function hasZonePolygon(raw) {
  return normalizeZonePolygons(raw).length > 0;
}

function computeSinglePolygonAreaKm2(coords) {
  if (!Array.isArray(coords) || coords.length < 3) return 0;
  const R = 6371;
  const toRad = Math.PI / 180;
  const meanLat = coords.reduce((s, p) => s + Number(p[0]), 0) / coords.length;
  const cosLat = Math.cos(meanLat * toRad);
  let area = 0;
  for (let i = 0, j = coords.length - 1; i < coords.length; j = i++) {
    const x1 = Number(coords[j][1]) * toRad * R * cosLat;
    const y1 = Number(coords[j][0]) * toRad * R;
    const x2 = Number(coords[i][1]) * toRad * R * cosLat;
    const y2 = Number(coords[i][0]) * toRad * R;
    area += (x1 * y2 - x2 * y1);
  }
  return Math.abs(area / 2);
}

function getZonePolygonSummary(raw) {
  const pockets = normalizeZonePolygons(raw);
  if (pockets.length === 0) return '';
  const totalArea = pockets.reduce((s, p) => s + computeSinglePolygonAreaKm2(p.coords), 0);
  const areaTxt = totalArea >= 0.1 ? ` • ~${totalArea.toFixed(1)} km²` : '';
  if (pockets.length === 1) {
    return `✓ 1 KANTONG (${pockets[0].name} • ${pockets[0].coords.length} TITIK${areaTxt})`;
  }
  const names = pockets.map((p) => p.name).slice(0, 3).join(', ');
  return `✓ ${pockets.length} KANTONG (${names}${pockets.length > 3 ? '...' : ''}${areaTxt})`;
}

// =========================================================================
// 2. ALGORITMA RAY-CASTING & DETEKSI WILAYAH / KANTONG ZONA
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

function isPointInAnyZonePolygon(lat, lng, rawPolygon) {
  const pockets = normalizeZonePolygons(rawPolygon);
  for (const p of pockets) {
    if (isPointInPolygon(lat, lng, p.coords)) {
      return { inside: true, pocketName: p.name };
    }
  }
  return { inside: false, pocketName: null };
}

function computePolygonMetrics(rawOrPoints) {
  const pockets = normalizeZonePolygons(rawOrPoints);
  const allPts = [];
  let totalAreaKm2 = 0;
  pockets.forEach((p) => {
    totalAreaKm2 += computeSinglePolygonAreaKm2(p.coords);
    p.coords.forEach((pt) => allPts.push(pt));
  });
  if (allPts.length === 0) return null;

  let sumLat = 0, sumLng = 0;
  allPts.forEach((pt) => {
    sumLat += Number(pt[0]);
    sumLng += Number(pt[1]);
  });
  const centerLat = Number((sumLat / allPts.length).toFixed(6));
  const centerLng = Number((sumLng / allPts.length).toFixed(6));

  let maxKm = 2;
  allPts.forEach((pt) => {
    if (typeof getDistanceKmBetween === 'function') {
      const d = getDistanceKmBetween(centerLat, centerLng, Number(pt[0]), Number(pt[1]));
      if (d > maxKm) maxKm = d;
    }
  });
  return {
    centerLat,
    centerLng,
    radiusKm: Math.max(2, Math.ceil(maxKm)),
    areaKm2: Number(totalAreaKm2.toFixed(2))
  };
}

function findZoneAndPocketForCoords(lat, lng, zonesList) {
  const zones = Array.isArray(zonesList) ? zonesList : (window.DOPEN_STATE?.allZones || []);
  if (!zones.length) return { zone: null, pocketName: null };

  // 1) Prioritas utama: wilayah yang memakai poligon / multi-kantong
  for (const z of zones) {
    if (hasZonePolygon(z.polygon_coords)) {
      const hit = isPointInAnyZonePolygon(lat, lng, z.polygon_coords);
      if (hit.inside) {
        return { zone: z, pocketName: hit.pocketName };
      }
    }
  }

  // 2) Fallback radius HANYA untuk wilayah lama yang belum punya poligon
  let nearestZone = null;
  let minDistance = Infinity;
  zones.forEach((z) => {
    if (hasZonePolygon(z.polygon_coords)) return;
    if (typeof getDistanceKmBetween !== 'function') return;
    const dist = getDistanceKmBetween(lat, lng, Number(z.center_lat), Number(z.center_lng));
    if (dist < minDistance) {
      minDistance = dist;
      nearestZone = z;
    }
  });

  const allowedRadius = Number(nearestZone?.radius_km) || 35;
  if (nearestZone && minDistance <= allowedRadius) {
    return { zone: nearestZone, pocketName: null };
  }
  return { zone: null, pocketName: null };
}

function findZoneForCoords(lat, lng, zonesList) {
  return findZoneAndPocketForCoords(lat, lng, zonesList).zone;
}

// Validasi Titik Tujuan: Boleh antar-kantong dalam 1 kota, boleh lintas kota jika 1 Grup Daratan, TOLAK laut/gunung/luar area
function validateDropoffCoordsForZone(dropoffLat, dropoffLng, pickupZone, zonesList) {
  if (!pickupZone) return { allowed: true };
  const zones = Array.isArray(zonesList) ? zonesList : (window.DOPEN_STATE?.allZones || []);
  const hasPoly = hasZonePolygon(pickupZone.polygon_coords);

  if (hasPoly) {
    const sameZoneHit = isPointInAnyZonePolygon(dropoffLat, dropoffLng, pickupZone.polygon_coords);
    if (sameZoneHit.inside) {
      return { allowed: true, targetZone: pickupZone, pocketName: sameZoneHit.pocketName };
    }
  }

  const targetHit = findZoneAndPocketForCoords(dropoffLat, dropoffLng, zones);
  if (targetHit.zone) {
    if (targetHit.zone.id === pickupZone.id) {
      return { allowed: true, targetZone: targetHit.zone, pocketName: targetHit.pocketName };
    }
    const g1 = String(pickupZone.landmass_group || '').trim().toLowerCase();
    const g2 = String(targetHit.zone.landmass_group || '').trim().toLowerCase();
    if (g1 && g2 && g1 === g2) {
      return {
        allowed: true,
        targetZone: targetHit.zone,
        pocketName: targetHit.pocketName,
        crossZone: true
      };
    }
    return {
      allowed: false,
      reason: `Tujuan berada di wilayah ${targetHit.zone.zone_name} yang terpisah selat / beda grup daratan dengan ${pickupZone.zone_name}.`
    };
  }

  if (hasPoly) {
    return {
      allowed: false,
      reason: `Titik tujuan berada di luar kantong area layanan ${pickupZone.zone_name} (area laut, hutan/gunung, atau wilayah belum aktif). Geser pin tujuan ke area pemukiman yang terlayani.`
    };
  }
  return { allowed: true };
}

// =========================================================================
// 3. MODAL EDITOR PETA MULTI-KANTONG FULL-SCREEN (SATELIT HYBRID + MIDPOINT '+')
// =========================================================================
function ensureDopenGeoModalDom() {
  let el = document.getElementById('dopenGeoModal');
  if (el) return el;

  el = document.createElement('div');
  el.id = 'dopenGeoModal';
  el.className = 'hidden fixed inset-0 z-[95] w-screen h-screen bg-slate-950 flex flex-col overflow-hidden';
  el.innerHTML = `
    <!-- TOOLBAR ATAS -->
    <div class="bg-gradient-to-r from-[#04183B] via-[#0B3E8C] to-[#1264D8] text-white px-3 sm:px-4 py-2 border-b border-amber-400/70 flex flex-wrap items-center justify-between gap-2 shrink-0 shadow-lg z-20">
      <div class="flex items-center gap-2 min-w-0">
        <span id="geoModalBadge" class="hidden sm:inline-block px-2 py-0.5 rounded-md bg-amber-400 text-slate-900 text-[9px] font-black uppercase tracking-wider shrink-0">MULTI-KANTONG</span>
        <h3 id="geoModalTitle" class="text-xs sm:text-sm font-black truncate">Gambar Batas Wilayah</h3>
      </div>

      <div class="flex flex-wrap items-center gap-1.5 flex-1 justify-end">
        <div class="flex items-center gap-1 flex-1 max-w-xs min-w-[155px]">
          <input id="geoSearchInput" type="text" onkeydown="if(event.key==='Enter') searchPlaceInGeoModal()" placeholder="Cari Waiwerang, Tanah Boleng, Betun..." class="w-full px-3 py-1.5 rounded-xl bg-slate-950/60 border border-white/25 text-white placeholder-blue-200/70 text-xs font-semibold focus:outline-none focus:border-amber-400" />
          <button type="button" onclick="searchPlaceInGeoModal()" class="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-900 font-black text-xs shrink-0">Cari</button>
        </div>

        <button type="button" id="btnToggleGeoTile" onclick="toggleGeoMapLayer()" class="px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white font-extrabold text-xs shrink-0">🛰️ Satelit Hybrid</button>
        <button type="button" id="btnGeoFitAll" onclick="fitAllGeoPockets()" class="px-2.5 py-1.5 rounded-xl bg-sky-500/25 hover:bg-sky-500/45 border border-sky-300/50 text-sky-100 font-extrabold text-xs shrink-0">🔍 Fokus Semua</button>
        <button type="button" id="btnGeoUndo" onclick="undoGeoPolygonPoint()" class="px-2.5 py-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/35 border border-amber-300/60 text-amber-200 font-extrabold text-xs shrink-0">↶ Undo</button>
        <button type="button" id="btnGeoClear" onclick="clearGeoPolygonPoints()" class="px-2.5 py-1.5 rounded-xl bg-red-500/25 hover:bg-red-500/45 border border-red-300/50 text-red-100 font-extrabold text-xs shrink-0">Kosongkan</button>
        <button type="button" onclick="closeDopenGeoModal()" class="px-2.5 py-1.5 rounded-xl bg-slate-900/70 hover:bg-red-600 border border-white/25 text-white font-black text-xs shrink-0">✕</button>
      </div>
    </div>

    <!-- BAR KANTONG ZONA (KHUSUS MODE MULTI-POLIGON) -->
    <div id="geoPocketBar" class="bg-slate-900 text-white px-3 sm:px-4 py-2 border-b-2 border-amber-400 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 z-20">
      <div id="geoPocketTabs" class="flex flex-wrap items-center gap-1.5"></div>
      <div class="flex flex-wrap items-center gap-1.5">
        <input id="geoPocketNameInput" type="text" oninput="renameActiveGeoPocket(this.value)" placeholder="Nama kantong (cth: Waiwerang)" class="w-44 sm:w-52 px-2.5 py-1 rounded-lg bg-slate-800 border border-amber-400/70 text-amber-200 font-bold text-[11px] focus:outline-none" />
        <button type="button" onclick="addGeoPocket()" class="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] shrink-0">+ Tambah Kantong</button>
        <button type="button" onclick="deleteActiveGeoPocket()" class="px-2.5 py-1 rounded-lg bg-red-500/30 hover:bg-red-600 text-red-100 border border-red-400/50 font-bold text-[11px] shrink-0">Hapus Kantong</button>
      </div>
    </div>

    <!-- AREA PETA FULL-SCREEN -->
    <div class="relative flex-1 w-full min-h-0 bg-slate-900">
      <div id="dopenGeoMapCanvas" class="absolute inset-0 w-full h-full"></div>
      <div id="geoMapHintPill" class="absolute top-3 left-1/2 -translate-x-1/2 z-[450] pointer-events-none px-3.5 py-1.5 rounded-full bg-slate-950/85 backdrop-blur-md border border-amber-400/70 text-[11px] font-bold text-amber-200 shadow-lg text-center max-w-[94vw] truncate">
        Klik peta: tambah titik • Tarik tombol (+) di tengah garis: sisip titik • Klik kanan / 2x klik titik kuning: hapus 1 titik
      </div>
    </div>

    <!-- TOOLBAR BAWAH -->
    <div class="bg-slate-950 text-white px-3 sm:px-5 py-2.5 border-t-2 border-amber-400 flex flex-wrap justify-between items-center gap-2 text-xs shrink-0 z-20">
      <div id="geoModalStatus" class="text-blue-100 font-bold">Klik pada peta untuk meletakkan titik sudut batas wilayah.</div>
      <div class="flex items-center gap-2">
        <button type="button" onclick="closeDopenGeoModal()" class="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 font-bold">Batal</button>
        <button type="button" id="btnSaveGeoModal" onclick="confirmDopenGeoModal()" class="px-5 py-2 rounded-xl bg-gradient-to-r from-[#1264D8] to-[#2563EB] hover:brightness-110 text-white font-black border-2 border-amber-400 shadow-lg">✓ Simpan Semua Kantong Zona</button>
      </div>
    </div>
  `;
  document.body.appendChild(el);
  return el;
}

function applyGeoTileLayer() {
  if (!dopenGeoMapInstance) return;
  if (dopenGeoTileLayer) dopenGeoMapInstance.removeLayer(dopenGeoTileLayer);

  if (dopenGeoMapMode === 'hybrid') {
    const sat = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 18, attribution: 'Esri Satellite' }
    );
    const roads = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 18, opacity: 0.78 }
    );
    const labels = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 18, opacity: 0.95 }
    );
    dopenGeoTileLayer = L.layerGroup([sat, roads, labels]).addTo(dopenGeoMapInstance);
  } else if (dopenGeoMapMode === 'satellite') {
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
  if (btn) {
    btn.innerText = dopenGeoMapMode === 'hybrid'
      ? '🛰️ Satelit Hybrid'
      : (dopenGeoMapMode === 'satellite' ? '🌍 Satelit Bersih' : '🗺️ Peta Jalan');
  }
}

function toggleGeoMapLayer() {
  dopenGeoMapMode = dopenGeoMapMode === 'hybrid'
    ? 'street'
    : (dopenGeoMapMode === 'street' ? 'satellite' : 'hybrid');
  applyGeoTileLayer();
}

function fitAllGeoPockets() {
  if (!dopenGeoMapInstance) return;
  const allPts = [];
  dopenGeoPockets.forEach((p) => p.coords.forEach((pt) => allPts.push(pt)));
  if (allPts.length >= 2) {
    dopenGeoMapInstance.fitBounds(L.latLngBounds(allPts), { padding: [55, 55] });
  } else if (allPts.length === 1) {
    dopenGeoMapInstance.setView(allPts[0], 14);
  } else {
    showDopenToast('Belum ada titik poligon untuk difokuskan.');
  }
}

function renderGeoPocketBar() {
  const bar = document.getElementById('geoPocketBar');
  const tabsEl = document.getElementById('geoPocketTabs');
  const nameInp = document.getElementById('geoPocketNameInput');
  if (!bar || !tabsEl) return;

  const isPointMode = dopenGeoModalConfig?.mode === 'point';
  bar.classList.toggle('hidden', isPointMode);
  if (isPointMode) return;

  if (dopenGeoPockets.length === 0) {
    dopenGeoPockets = [{ name: 'Kantong 1', coords: [] }];
    dopenGeoActiveIdx = 0;
  }
  if (dopenGeoActiveIdx >= dopenGeoPockets.length) {
    dopenGeoActiveIdx = dopenGeoPockets.length - 1;
  }

  tabsEl.innerHTML = dopenGeoPockets.map((p, idx) => {
    const active = idx === dopenGeoActiveIdx;
    const ptsCount = p.coords.length;
    const readyMark = ptsCount >= 3 ? '✓' : '…';
    return `
      <button type="button" onclick="selectGeoPocket(${idx})" class="px-2.5 py-1 rounded-lg font-black text-[11px] transition flex items-center gap-1 ${active ? 'bg-amber-400 text-slate-950 shadow ring-2 ring-white/60' : 'bg-white/10 hover:bg-white/20 text-blue-100 border border-white/15'}">
        <span>${readyMark} ${String(p.name || `Kantong ${idx + 1}`).replace(/</g, '&lt;')}</span>
        <span class="px-1.5 py-0.2 rounded bg-black/20 text-[9px]">${ptsCount}</span>
      </button>
    `;
  }).join('');

  if (nameInp) {
    nameInp.value = dopenGeoPockets[dopenGeoActiveIdx]?.name || '';
  }
}

function selectGeoPocket(idx) {
  if (idx < 0 || idx >= dopenGeoPockets.length) return;
  dopenGeoActiveIdx = idx;
  redrawGeoMapShapes();
  const pts = dopenGeoPockets[idx]?.coords || [];
  if (dopenGeoMapInstance) {
    if (pts.length >= 2) {
      dopenGeoMapInstance.fitBounds(L.latLngBounds(pts), { padding: [65, 65], maxZoom: 15 });
    } else if (pts.length === 1) {
      dopenGeoMapInstance.setView(pts[0], 14);
    }
  }
}

function renameActiveGeoPocket(newName) {
  if (!dopenGeoPockets[dopenGeoActiveIdx]) return;
  dopenGeoPockets[dopenGeoActiveIdx].name = newName;
  const tabsEl = document.getElementById('geoPocketTabs');
  if (tabsEl) {
    const activeBtn = tabsEl.children[dopenGeoActiveIdx];
    if (activeBtn && activeBtn.firstElementChild) {
      const ptsCount = dopenGeoPockets[dopenGeoActiveIdx].coords.length;
      activeBtn.firstElementChild.textContent = `${ptsCount >= 3 ? '✓' : '…'} ${newName || `Kantong ${dopenGeoActiveIdx + 1}`}`;
    }
  }
  updateGeoStatusText();
}

function addGeoPocket() {
  const nextNum = dopenGeoPockets.length + 1;
  dopenGeoPockets.push({ name: `Kantong ${nextNum}`, coords: [] });
  dopenGeoActiveIdx = dopenGeoPockets.length - 1;
  redrawGeoMapShapes();
  const nameInp = document.getElementById('geoPocketNameInput');
  if (nameInp) {
    nameInp.focus();
    nameInp.select();
  }
  showDopenToast(`Kantong ${nextNum} dibuat! Geser peta ke desa target lalu klik titik batasnya.`);
}

function deleteActiveGeoPocket() {
  if (dopenGeoPockets.length <= 1) {
    dopenGeoPockets = [{ name: 'Kantong 1', coords: [] }];
    dopenGeoActiveIdx = 0;
  } else {
    dopenGeoPockets.splice(dopenGeoActiveIdx, 1);
    dopenGeoActiveIdx = Math.max(0, dopenGeoActiveIdx - 1);
  }
  redrawGeoMapShapes();
}

function renderNeighborReferencePolygons() {
  if (!dopenGeoMapInstance) return;
  dopenGeoRefLayers.forEach((l) => dopenGeoMapInstance.removeLayer(l));
  dopenGeoRefLayers = [];

  const allZones = window.DOPEN_STATE?.allZones || [];
  const editingId = dopenGeoModalConfig?.zoneId || null;

  allZones.forEach((z) => {
    if (z.id === editingId) return;
    const pockets = normalizeZonePolygons(z.polygon_coords);
    pockets.forEach((pk) => {
      const refPoly = L.polygon(pk.coords, {
        color: '#38BDF8',
        weight: 2,
        dashArray: '6, 6',
        fillColor: '#38BDF8',
        fillOpacity: 0.10,
        interactive: false
      }).addTo(dopenGeoMapInstance);
      refPoly.bindTooltip(`Wilayah Lain: ${z.zone_name} (${pk.name})`, { sticky: true });
      dopenGeoRefLayers.push(refPoly);
    });
  });
}

function updateGeoStatusText() {
  const statusEl = document.getElementById('geoModalStatus');
  if (!statusEl) return;
  const isPointMode = dopenGeoModalConfig?.mode === 'point';

  if (isPointMode) {
    statusEl.innerHTML = dopenGeoPointCoord
      ? `Titik dipilih: <strong class="text-amber-300">${dopenGeoPointCoord[0].toFixed(6)}, ${dopenGeoPointCoord[1].toFixed(6)}</strong>`
      : 'Klik 1 titik pada peta untuk memilih koordinat.';
    return;
  }

  const activePocket = dopenGeoPockets[dopenGeoActiveIdx] || { name: 'Kantong 1', coords: [] };
  const readyCount = dopenGeoPockets.filter((p) => p.coords.length >= 3).length;

  if (activePocket.coords.length < 3) {
    statusEl.innerHTML = `Aktif: <strong class="text-amber-300">${activePocket.name || 'Kantong'}</strong> (${activePocket.coords.length} titik — butuh min. 3) • Total siap: <strong class="text-emerald-400">${readyCount} kantong</strong>`;
  } else {
    const activeArea = computeSinglePolygonAreaKm2(activePocket.coords);
    const m = computePolygonMetrics(dopenGeoPockets);
    statusEl.innerHTML = `<span class="text-emerald-400">✓ ${readyCount} Kantong Siap</span> • Aktif: <strong class="text-amber-300">${activePocket.name || 'Kantong'}</strong> (${activePocket.coords.length} titik, ~${activeArea.toFixed(1)} km²)${m ? ` • Total Luas ~${m.areaKm2.toFixed(1)} km²` : ''}`;
  }
}

function redrawGeoMapShapes() {
  if (!dopenGeoMapInstance) return;
  dopenGeoMarkers.forEach((m) => dopenGeoMapInstance.removeLayer(m));
  dopenGeoMarkers = [];
  dopenGeoMidMarkers.forEach((m) => dopenGeoMapInstance.removeLayer(m));
  dopenGeoMidMarkers = [];
  dopenGeoPocketLayers.forEach((l) => dopenGeoMapInstance.removeLayer(l));
  dopenGeoPocketLayers = [];

  renderGeoPocketBar();
  const isPointMode = dopenGeoModalConfig?.mode === 'point';

  if (isPointMode) {
    if (dopenGeoPointCoord) {
      const handleIcon = L.divIcon({
        className: '',
        html: `<div style="width:18px;height:18px;border-radius:9999px;background:#F59E0B;border:2.5px solid #FFFFFF;box-shadow:0 2px 8px rgba(0,0,0,0.65);cursor:grab;"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9]
      });
      const marker = L.marker([dopenGeoPointCoord[0], dopenGeoPointCoord[1]], {
        icon: handleIcon,
        draggable: true
      }).addTo(dopenGeoMapInstance);
      marker.on('drag', (ev) => {
        const ll = ev.target.getLatLng();
        dopenGeoPointCoord = [Number(ll.lat.toFixed(6)), Number(ll.lng.toFixed(6))];
      });
      marker.on('dragend', () => updateGeoStatusText());
      dopenGeoMarkers.push(marker);
    }
    updateGeoStatusText();
    return;
  }

  // 1) Gambar kantong NON-AKTIF dulu (warna hijau zamrud, bisa diklik untuk pindah edit)
  dopenGeoPockets.forEach((pk, pIdx) => {
    if (pIdx === dopenGeoActiveIdx || pk.coords.length < 2) return;
    const poly = L.polygon(pk.coords, {
      color: '#10B981',
      weight: 2.5,
      fillColor: '#10B981',
      fillOpacity: 0.22
    }).addTo(dopenGeoMapInstance);
    poly.bindTooltip(`Klik untuk edit: ${pk.name || `Kantong ${pIdx + 1}`}`, { sticky: true });
    poly.on('click', (e) => {
      L.DomEvent.stopPropagation(e);
      dopenGeoActiveIdx = pIdx;
      redrawGeoMapShapes();
    });
    dopenGeoPocketLayers.push(poly);
  });

  // 2) Gambar kantong AKTIF (biru Dopen + tepi emas + midpoint '+' + titik draggable & hapus 1 titik)
  const activePocket = dopenGeoPockets[dopenGeoActiveIdx];
  if (activePocket) {
    let activeLayer = null;
    if (activePocket.coords.length >= 2) {
      activeLayer = L.polygon(activePocket.coords, {
        color: '#FBBF24',
        weight: 3,
        fillColor: '#1264D8',
        fillOpacity: 0.30
      }).addTo(dopenGeoMapInstance);
      dopenGeoPocketLayers.push(activeLayer);
    }

    // 2A) Titik bantu Midpoint (+) di tengah setiap segmen garis untuk menyisipkan titik baru
    const len = activePocket.coords.length;
    if (len >= 2) {
      const segCount = len === 2 ? 1 : len;
      for (let i = 0; i < segCount; i++) {
        const pA = activePocket.coords[i];
        const pB = activePocket.coords[(i + 1) % len];
        const midLat = Number(((Number(pA[0]) + Number(pB[0])) / 2).toFixed(6));
        const midLng = Number(((Number(pA[1]) + Number(pB[1])) / 2).toFixed(6));
        const insertIdx = i + 1;

        const midIcon = L.divIcon({
          className: '',
          html: `<div style="width:16px;height:16px;border-radius:9999px;background:rgba(15,23,42,0.82);border:1.8px solid #7DD3FC;color:#FDE68A;font-size:11px;font-weight:900;display:flex;align-items:center;justify-content:center;line-height:1;box-shadow:0 2px 6px rgba(0,0,0,0.55);cursor:pointer;">+</div>`,
          iconSize: [16, 16],
          iconAnchor: [8, 8]
        });

        const midMarker = L.marker([midLat, midLng], {
          icon: midIcon,
          draggable: true,
          zIndexOffset: -50
        }).addTo(dopenGeoMapInstance);

        midMarker.bindTooltip('Klik / seret (+) untuk sisipkan titik baru', { direction: 'top', offset: [0, -8] });

        let wasDragged = false;
        midMarker.on('dragstart', () => {
          wasDragged = true;
          activePocket.coords.splice(insertIdx, 0, [midLat, midLng]);
        });
        midMarker.on('drag', (ev) => {
          const ll = ev.target.getLatLng();
          activePocket.coords[insertIdx] = [Number(ll.lat.toFixed(6)), Number(ll.lng.toFixed(6))];
          if (activeLayer) activeLayer.setLatLngs(activePocket.coords);
        });
        midMarker.on('dragend', () => {
          redrawGeoMapShapes();
        });
        midMarker.on('click', (ev) => {
          L.DomEvent.stopPropagation(ev);
          if (wasDragged) return;
          activePocket.coords.splice(insertIdx, 0, [midLat, midLng]);
          redrawGeoMapShapes();
        });

        dopenGeoMidMarkers.push(midMarker);
      }
    }

    // 2B) Titik sudut utama (geser untuk atur, klik kanan / 2x klik untuk hapus 1 titik)
    activePocket.coords.forEach((pt, idx) => {
      const bgColor = idx === 0 ? '#10B981' : '#FBBF24';
      const handleIcon = L.divIcon({
        className: '',
        html: `<div style="width:15px;height:15px;border-radius:9999px;background:${bgColor};border:2.5px solid #FFFFFF;box-shadow:0 2px 8px rgba(0,0,0,0.65);cursor:grab;"></div>`,
        iconSize: [15, 15],
        iconAnchor: [7.5, 7.5]
      });

      const marker = L.marker([pt[0], pt[1]], {
        icon: handleIcon,
        draggable: true,
        zIndexOffset: 50
      }).addTo(dopenGeoMapInstance);

      marker.bindTooltip(`${activePocket.name || 'Kantong'} • Titik #${idx + 1} (geser | klik 2x/kanan = hapus)`, { direction: 'top', offset: [0, -8] });

      marker.on('click', (ev) => L.DomEvent.stopPropagation(ev));
      marker.on('drag', (ev) => {
        const ll = ev.target.getLatLng();
        activePocket.coords[idx] = [Number(ll.lat.toFixed(6)), Number(ll.lng.toFixed(6))];
        if (activeLayer) activeLayer.setLatLngs(activePocket.coords);
      });
      marker.on('dragend', () => {
        redrawGeoMapShapes();
      });

      const deleteSingleVertex = (ev) => {
        L.DomEvent.stopPropagation(ev);
        if (ev.originalEvent) ev.originalEvent.preventDefault();
        activePocket.coords.splice(idx, 1);
        redrawGeoMapShapes();
        showDopenToast(`Titik #${idx + 1} dihapus.`);
      };
      marker.on('dblclick', deleteSingleVertex);
      marker.on('contextmenu', deleteSingleVertex);

      dopenGeoMarkers.push(marker);
    });
  }

  updateGeoStatusText();
}

function undoGeoPolygonPoint() {
  const activePocket = dopenGeoPockets[dopenGeoActiveIdx];
  if (!activePocket) return;
  activePocket.coords.pop();
  redrawGeoMapShapes();
}

function clearGeoPolygonPoints() {
  if (dopenGeoModalConfig?.mode === 'point') {
    dopenGeoPointCoord = null;
  } else if (dopenGeoPockets[dopenGeoActiveIdx]) {
    dopenGeoPockets[dopenGeoActiveIdx].coords = [];
  }
  redrawGeoMapShapes();
}

async function searchPlaceInGeoModal() {
  const q = document.getElementById('geoSearchInput')?.value.trim();
  if (!q || !dopenGeoMapInstance) return;
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q + ', Indonesia')}`);
    const list = await res.json();
    if (!list || !list.length) {
      return showDopenToast(`Lokasi "${q}" tidak ditemukan. Geser peta manual ke desa target.`, 'error');
    }
    dopenGeoMapInstance.setView([Number(list[0].lat), Number(list[0].lon)], 13);
    showDopenToast(`Peta diarahkan ke ${list[0].display_name.split(',')[0]}`);
  } catch (e) {
    showDopenToast('Gagal mencari lokasi. Geser peta secara manual.', 'error');
  }
}

function closeDopenGeoModal() {
  const el = document.getElementById('dopenGeoModal');
  if (el) el.classList.add('hidden');
  document.body.style.overflow = '';
  if (dopenGeoResizeHandler) {
    window.removeEventListener('resize', dopenGeoResizeHandler);
    dopenGeoResizeHandler = null;
  }
  if (dopenGeoMapInstance) {
    dopenGeoMapInstance.remove();
    dopenGeoMapInstance = null;
  }
  dopenGeoTileLayer = null;
  dopenGeoMarkers = [];
  dopenGeoMidMarkers = [];
  dopenGeoPocketLayers = [];
  dopenGeoRefLayers = [];
}

function openDopenPolygonModal(config) {
  if (typeof L === 'undefined') {
    return showDopenAlert('Peta Belum Siap', 'Library peta Leaflet belum termuat.');
  }
  const modal = ensureDopenGeoModalDom();
  dopenGeoModalConfig = config || {};
  const isPointMode = config.mode === 'point';

  document.getElementById('geoModalBadge').innerText = isPointMode ? 'PICKER GPS' : 'MULTI-KANTONG ZONA';
  document.getElementById('geoModalTitle').innerText = config.title || (isPointMode ? 'Pilih Titik di Peta' : 'Gambar Poligon Kantong Zona');
  document.getElementById('btnGeoUndo').classList.toggle('hidden', isPointMode);
  document.getElementById('btnGeoFitAll').classList.toggle('hidden', isPointMode);
  document.getElementById('btnSaveGeoModal').innerText = isPointMode ? '✓ Gunakan Titik Ini' : '✓ Simpan Semua Kantong Zona';
  document.getElementById('geoSearchInput').value = config.defaultSearch || '';

  const hintEl = document.getElementById('geoMapHintPill');
  if (hintEl) {
    hintEl.innerText = isPointMode
      ? 'Klik 1 titik di peta (atau geser pin emas) untuk menentukan koordinat persis'
      : 'Klik peta: tambah titik • Seret (+) di tengah garis: sisip titik • Klik 2x / kanan titik kuning: hapus 1 titik';
  }

  if (isPointMode) {
    dopenGeoPointCoord = (Number(config.centerLat) && Number(config.centerLng))
      ? [Number(config.centerLat), Number(config.centerLng)]
      : null;
    dopenGeoPockets = [];
  } else {
    const normalized = normalizeZonePolygons(config.initialPolygon);
    dopenGeoPockets = normalized.length > 0
      ? normalized.map((p) => ({ name: p.name, coords: p.coords.map((pt) => [pt[0], pt[1]]) }))
      : [{ name: config.defaultPocketName || 'Kantong 1', coords: [] }];
    dopenGeoActiveIdx = 0;
  }

  modal.classList.remove('hidden');
  document.body.style.overflow = 'hidden';

  if (dopenGeoMapInstance) {
    dopenGeoMapInstance.remove();
    dopenGeoMapInstance = null;
  }

  const firstPt = dopenGeoPockets[0]?.coords?.[0];
  const startLat = Number(config.centerLat) || firstPt?.[0] || -8.3872;
  const startLng = Number(config.centerLng) || firstPt?.[1] || 123.1686;
  const startZoom = Number(config.zoom) || (isPointMode ? 15 : 12);

  dopenGeoMapInstance = L.map('dopenGeoMapCanvas', {
    zoomControl: true,
    doubleClickZoom: false
  }).setView([startLat, startLng], startZoom);

  applyGeoTileLayer();
  renderNeighborReferencePolygons();

  dopenGeoMapInstance.on('click', (e) => {
    const pt = [Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6))];
    if (isPointMode) {
      dopenGeoPointCoord = pt;
    } else {
      if (!dopenGeoPockets[dopenGeoActiveIdx]) {
        dopenGeoPockets.push({ name: 'Kantong 1', coords: [] });
        dopenGeoActiveIdx = 0;
      }
      dopenGeoPockets[dopenGeoActiveIdx].coords.push(pt);
    }
    redrawGeoMapShapes();
  });

  redrawGeoMapShapes();

  dopenGeoResizeHandler = () => {
    if (dopenGeoMapInstance) dopenGeoMapInstance.invalidateSize(true);
  };
  window.addEventListener('resize', dopenGeoResizeHandler);

  setTimeout(() => {
    if (!dopenGeoMapInstance) return;
    dopenGeoMapInstance.invalidateSize(true);
    if (!isPointMode) {
      const allPts = [];
      dopenGeoPockets.forEach((p) => p.coords.forEach((pt) => allPts.push(pt)));
      if (allPts.length >= 2) {
        dopenGeoMapInstance.fitBounds(L.latLngBounds(allPts), { padding: [55, 55] });
      }
    }
  }, 160);
  setTimeout(() => {
    if (dopenGeoMapInstance) dopenGeoMapInstance.invalidateSize(true);
  }, 420);
}

async function confirmDopenGeoModal() {
  const cfg = dopenGeoModalConfig || {};

  if (cfg.mode === 'point') {
    if (!dopenGeoPointCoord) return showDopenToast('Klik 1 titik di peta terlebih dahulu!', 'error');
    const [lat, lng] = dopenGeoPointCoord;
    const latEl = document.getElementById(cfg.latInputId);
    const lngEl = document.getElementById(cfg.lngInputId);
    if (latEl) latEl.value = lat;
    if (lngEl) lngEl.value = lng;
    closeDopenGeoModal();
    showDopenToast(`Koordinat dipilih: ${lat}, ${lng}`);
    return;
  }

  const unfinished = dopenGeoPockets.find((p) => p.coords.length > 0 && p.coords.length < 3);
  if (unfinished) {
    return showDopenToast(`"${unfinished.name || 'Kantong'}" baru memiliki ${unfinished.coords.length} titik (minimal 3 titik atau hapus kantong tersebut).`, 'error');
  }

  const validPockets = dopenGeoPockets
    .filter((p) => p.coords.length >= 3)
    .map((p, idx) => ({
      name: String(p.name || `Kantong ${idx + 1}`).trim(),
      coords: p.coords
    }));

  const polyToSave = validPockets.length > 0 ? validPockets : null;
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
        ? `<span class="text-emerald-700 font-black">${getZonePolygonSummary(polyToSave)}</span>`
        : `<span class="text-slate-500">Mode Radius Lingkaran (Belum pakai poligon)</span>`;
    }
    closeDopenGeoModal();
    showDopenToast(polyToSave ? `${validPockets.length} kantong zona siap disimpan bersama wilayah baru!` : 'Poligon dikosongkan (mode radius).');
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

    if (Array.isArray(window.DOPEN_STATE?.allZones)) {
      const target = window.DOPEN_STATE.allZones.find((z) => z.id === cfg.zoneId);
      if (target) Object.assign(target, updatePayload);
    }

    if (typeof logAdminActivity === 'function') {
      await logAdminActivity(
        'UPDATE_ZONE_POLYGON',
        cfg.zoneName || 'Wilayah',
        polyToSave ? `Multi-kantong diperbarui (${validPockets.map((p) => p.name).join(', ')})` : 'Poligon dihapus (kembali ke mode radius)',
        cfg.zoneId
      );
    }
    closeDopenGeoModal();
    showDopenToast(polyToSave ? `${validPockets.length} kantong zona ${cfg.zoneName} resmi diperbarui!` : `Poligon ${cfg.zoneName} dihapus.`);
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
    defaultPocketName: z.zone_name,
    title: `Edit Peta Kantong Zona • ${z.zone_name}`,
    defaultSearch: z.zone_name,
    centerLat: Number(z.center_lat) || -10.1772,
    centerLng: Number(z.center_lng) || 123.6070,
    initialPolygon: z.polygon_coords
  });
}

function openNewZonePolygonEditor() {
  const name = document.getElementById('newZoneName')?.value.trim() || 'Waiwerang';
  const lat = Number(document.getElementById('newZoneLat')?.value) || -8.3872;
  const lng = Number(document.getElementById('newZoneLng')?.value) || 123.1686;
  openDopenPolygonModal({
    mode: 'new_zone',
    title: `Gambar Kantong Zona (${name})`,
    defaultSearch: name,
    defaultPocketName: name,
    centerLat: lat,
    centerLng: lng,
    initialPolygon: window.DOPEN_DRAFT_POLYGON
  });
}
