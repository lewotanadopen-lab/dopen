// map.js - Logika Peta Leaflet, Multi-Stop Rute & Perhitungan Tarif Anti-Rp 0
let dopenMap = null;
let pickupMarker = null;
let dropoffMarker = null;
let stopMarkers = [];
let routePolyline = null;
let driverMarkers = {};
let mapClickMode = 'dropoff';
let activeStopMapIndex = 0;
let searchTimeout = null;

function createPinIcon(label, bgColor, isSearchingRadar = false) {
  const pulseRingHtml = isSearchingRadar ? `<div class="dopen-radar-ring"></div>` : '';
  return L.divIcon({
    className: 'custom-pin',
    html: `<div style="position:relative;background:${bgColor};color:white;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;border:2.5px solid #FBBF24;box-shadow:0 3px 8px rgba(0,0,0,0.35);">${pulseRingHtml}${label}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15]
  });
}

function setPickupRadarPulse(active) {
  if (!pickupMarker) return;
  pickupMarker.setIcon(createPinIcon('J', '#1264D8', active));
}

function initDopenMap() {
  const mapEl = document.getElementById('map');
  if (!mapEl || mapEl.offsetParent === null) return;

  if (dopenMap) {
    dopenMap.invalidateSize(true);
    return;
  }

  const st = window.DOPEN_STATE;
  dopenMap = L.map('map').setView([st.pickupCoords.lat, st.pickupCoords.lng], 15);
  window.dopenMap = dopenMap;

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap'
  }).addTo(dopenMap);

  pickupMarker = L.marker([st.pickupCoords.lat, st.pickupCoords.lng], {
    draggable: true,
    icon: createPinIcon('J', '#1264D8')
  }).addTo(dopenMap);

  pickupMarker.on('dragend', async (e) => {
    const pos = e.target.getLatLng();
    st.pickupCoords = { lat: pos.lat, lng: pos.lng };
    await reverseGeocode(pos.lat, pos.lng, 'pickupText');
    if (st.dropoffCoords) calculateRouteAndFare();
  });

  dopenMap.on('click', async (e) => {
    if (st.profile?.role !== 'customer') return;
    if (mapClickMode === 'pickup') {
      st.pickupCoords = { lat: e.latlng.lat, lng: e.latlng.lng };
      pickupMarker.setLatLng([e.latlng.lat, e.latlng.lng]);
      await reverseGeocode(e.latlng.lat, e.latlng.lng, 'pickupText');
      mapClickMode = 'dropoff';
      if (st.dropoffCoords) calculateRouteAndFare();
    } else if (mapClickMode === 'stop') {
      const placeName = await reverseGeocode(e.latlng.lat, e.latlng.lng, null);
      mapClickMode = 'dropoff';
      if (typeof setStopCoordsFromMap === 'function') {
        await setStopCoordsFromMap(activeStopMapIndex, placeName, e.latlng.lat, e.latlng.lng);
      }
    } else {
      setDropoffPin(e.latlng.lat, e.latlng.lng);
      await reverseGeocode(e.latlng.lat, e.latlng.lng, 'dropoffText');
      calculateRouteAndFare();
    }
  });

  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(async (pos) => {
      st.pickupCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      dopenMap.setView([pos.coords.latitude, pos.coords.longitude], 15);
      pickupMarker.setLatLng([pos.coords.latitude, pos.coords.longitude]);
      await reverseGeocode(pos.coords.latitude, pos.coords.longitude, 'pickupText');
    }, () => {
      const pEl = document.getElementById('pickupText');
      if (pEl) pEl.value = 'Lokasi Jemput (Kota Kupang)';
    });
  }

  loadOnlineDriversOnMap();
  setTimeout(() => { if (dopenMap) dopenMap.invalidateSize(true); }, 250);
}

function setDropoffPin(lat, lng) {
  const st = window.DOPEN_STATE;
  st.dropoffCoords = { lat, lng };
  if (!dopenMap) return;

  if (dropoffMarker) {
    dropoffMarker.setLatLng([lat, lng]);
  } else {
    dropoffMarker = L.marker([lat, lng], {
      draggable: true,
      icon: createPinIcon('T', '#0F172A')
    }).addTo(dopenMap);

    dropoffMarker.on('dragend', async (e) => {
      const pos = e.target.getLatLng();
      st.dropoffCoords = { lat: pos.lat, lng: pos.lng };
      await reverseGeocode(pos.lat, pos.lng, 'dropoffText');
      calculateRouteAndFare();
    });
  }
}

function renderStopPinsOnMap() {
  if (!dopenMap) return;
  stopMarkers.forEach(m => dopenMap.removeLayer(m));
  stopMarkers = [];
  if (typeof extraStops === 'undefined') return;

  extraStops.forEach((s, idx) => {
    if (s && s.lat && s.lng) {
      const marker = L.marker([s.lat, s.lng], {
        icon: createPinIcon(String(idx + 1), '#F59E0B')
      }).addTo(dopenMap);
      stopMarkers.push(marker);
    }
  });
}

async function reverseGeocode(lat, lng, inputId) {
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
    const data = await res.json();
    const shortName = data.display_name ? data.display_name.split(',').slice(0, 3).join(', ') : `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    if (inputId) {
      const el = document.getElementById(inputId);
      if (el) el.value = shortName;
    }
    return shortName;
  } catch (e) {
    const fallback = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    if (inputId) {
      const el = document.getElementById(inputId);
      if (el) el.value = fallback;
    }
    return fallback;
  }
}

function searchLocation(query, targetType) {
  clearTimeout(searchTimeout);
  const box = document.getElementById('addressSuggestions');
  if (!query || query.trim().length < 3) {
    if (box) box.classList.add('hidden');
    return;
  }

  searchTimeout = setTimeout(async () => {
    try {
      const st = window.DOPEN_STATE;
      const cityHint = st.activeZone ? st.activeZone.zone_name : 'Kupang';
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=id&q=${encodeURIComponent(query + ' ' + cityHint)}`;
      const res = await fetch(url);
      const items = await res.json();

      if (!box) return;
      if (!items || items.length === 0) {
        box.innerHTML = `<div class="p-2.5 text-xs text-slate-400">Lokasi tidak ditemukan. Klik tombol Peta di samping.</div>`;
        box.classList.remove('hidden');
        return;
      }

      box.innerHTML = items.map(item => {
        const label = item.display_name.split(',').slice(0, 3).join(', ');
        return `<button type="button" onclick="selectSearchedPlace('${targetType}', ${item.lat}, ${item.lon}, '${label.replace(/'/g, "\\'")}')" class="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 border-b border-slate-100 block text-slate-700">${label}</button>`;
      }).join('');
      box.classList.remove('hidden');
    } catch (e) {}
  }, 450);
}

function selectSearchedPlace(targetType, lat, lng, label) {
  const st = window.DOPEN_STATE;
  const box = document.getElementById('addressSuggestions');
  if (box) box.classList.add('hidden');

  if (targetType === 'pickup') {
    st.pickupCoords = { lat: Number(lat), lng: Number(lng) };
    if (pickupMarker) pickupMarker.setLatLng([lat, lng]);
    const pEl = document.getElementById('pickupText');
    if (pEl) pEl.value = label;
    if (dopenMap) dopenMap.setView([lat, lng], 15);
  } else {
    setDropoffPin(Number(lat), Number(lng));
    const dEl = document.getElementById('dropoffText');
    if (dEl) dEl.value = label;
  }
  if (st.dropoffCoords) calculateRouteAndFare();
}

async function calculateRouteAndFare() {
  const st = window.DOPEN_STATE;
  if (!st.pickupCoords || !st.dropoffCoords) return;

  renderStopPinsOnMap();

  const stopPoints = (typeof extraStops !== 'undefined' ? extraStops : []).filter(s => s && s.lat && s.lng);
  const waypoints = [st.pickupCoords, ...stopPoints, st.dropoffCoords];
  const coordString = waypoints.map(pt => `${pt.lng},${pt.lat}`).join(';');

  try {
    const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${coordString}?overview=full&geometries=geojson`;
    const res = await fetch(osrmUrl);
    const data = await res.json();

    if (data.routes && data.routes.length > 0) {
      const route = data.routes[0];
      st.distanceKm = Math.max(0.5, Number((route.distance / 1000).toFixed(2)));

      st.detourKm = 0;
      if (stopPoints.length > 0) {
        const directRes = await fetch(`https://router.project-osrm.org/route/v1/driving/${st.pickupCoords.lng},${st.pickupCoords.lat};${st.dropoffCoords.lng},${st.dropoffCoords.lat}?overview=false`);
        const directData = await directRes.json();
        if (directData.routes && directData.routes.length > 0) {
          const directKm = directData.routes[0].distance / 1000;
          st.detourKm = Math.max(0, st.distanceKm - directKm);
        }
      }

      if (dopenMap) {
        if (routePolyline) dopenMap.removeLayer(routePolyline);
        const latLngs = route.geometry.coordinates.map(c => [c[1], c[0]]);
        routePolyline = L.polyline(latLngs, { color: '#1264D8', weight: 5 }).addTo(dopenMap);
        dopenMap.fitBounds(routePolyline.getBounds(), { padding: [35, 35] });
      }
    } else {
      throw new Error('Fallback jarak lurus');
    }
  } catch (e) {
    const R = 6371;
    const dLat = (st.dropoffCoords.lat - st.pickupCoords.lat) * Math.PI / 180;
    const dLon = (st.dropoffCoords.lng - st.pickupCoords.lng) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(st.pickupCoords.lat * Math.PI / 180) * Math.cos(st.dropoffCoords.lat * Math.PI / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    st.distanceKm = Math.max(0.5, Number((R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))) * 1.3).toFixed(2)));
  }

  recalculateFare();
  if (typeof renderTransportAndCourierArea === 'function' && st.selectedService !== 'dopen_food' && st.selectedService !== 'isi_galon' && st.selectedService !== 'titip_belanja') {
    renderTransportAndCourierArea();
  }
}

function recalculateFare() {
  const st = window.DOPEN_STATE;
  const z = st.activeZone || {};
  const dist = Math.max(0.5, Number(st.distanceKm) || 1);

  // Fallback tarif standar Kupang agar tidak pernah menghasilkan Rp 0
  let base = Number(z.base_fare_bike) || 5000;
  let perKm = Number(z.per_km_bike) || 2500;
  let minFare = Number(z.min_fare_bike) || 8000;

  if (st.selectedService === 'mobil') {
    base = Number(z.base_fare_car) || 10000;
    perKm = Number(z.per_km_car) || 4500;
    minFare = Number(z.min_fare_car) || 15000;
  } else if (st.selectedService === 'kurir_barang') {
    base = Number(z.base_fare_courier) || 6000;
    perKm = Number(z.per_km_courier) || 3000;
    minFare = Number(z.min_fare_courier) || 10000;
  }

  const rawFare = base + (dist * perKm);
  st.grossFare = Math.max(minFare, Math.round(rawFare / 500) * 500);
  st.finalFare = Math.max(0, st.grossFare - (Number(st.discount) || 0));
}

function syncAddressInputs() {
  const st = window.DOPEN_STATE;
  if (st.pickupCoords && document.getElementById('pickupText') && !document.getElementById('pickupText').value) {
    reverseGeocode(st.pickupCoords.lat, st.pickupCoords.lng, 'pickupText');
  }
  if (st.dropoffCoords && document.getElementById('dropoffText') && !document.getElementById('dropoffText').value) {
    reverseGeocode(st.dropoffCoords.lat, st.dropoffCoords.lng, 'dropoffText');
  }
}

function resetMapRoute() {
  if (!dopenMap) return;
  if (dropoffMarker) { dopenMap.removeLayer(dropoffMarker); dropoffMarker = null; }
  if (routePolyline) { dopenMap.removeLayer(routePolyline); routePolyline = null; }
  stopMarkers.forEach(m => dopenMap.removeLayer(m));
  stopMarkers = [];
}

async function loadOnlineDriversOnMap() {
  const { data } = await window.sb.from('driver_locations').select('*').eq('is_online', true);
  if (data) data.forEach(d => renderDriverPin(d));
}

function renderDriverPin(driverLoc) {
  if (!dopenMap) return;
  if (!driverLoc.is_online) {
    if (driverMarkers[driverLoc.driver_id]) {
      dopenMap.removeLayer(driverMarkers[driverLoc.driver_id]);
      delete driverMarkers[driverLoc.driver_id];
    }
    return;
  }

  // Gunakan simbol J (Jemput/Mitra) agar selaras dengan tab input Jemput
  const label = driverLoc.vehicle_type === 'mobil' ? 'M' : 'J';
  const icon = createPinIcon(label, '#1E40AF');

  if (driverMarkers[driverLoc.driver_id]) {
    driverMarkers[driverLoc.driver_id].setLatLng([driverLoc.lat, driverLoc.lng]);
  } else {
    driverMarkers[driverLoc.driver_id] = L.marker([driverLoc.lat, driverLoc.lng], { icon })
      .addTo(dopenMap)
      .bindPopup(`Mitra Jemput Dopen (${driverLoc.plate_number || 'Aktif'})`);
  }
}
