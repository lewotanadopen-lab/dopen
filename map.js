// map.js - Peta Live Monokrom (Biru Dopen #1264D8, Putih & Abu-abu)
let dopenMap, pickupMarker, dropoffMarker, routeLine;
let driverMarkers = {};
let mapClickMode = 'dropoff';
let searchTimeout = null;

function initDopenMap() {
  if (dopenMap) {
    setTimeout(() => dopenMap.invalidateSize(), 200);
    return;
  }

  const st = window.DOPEN_STATE;
  dopenMap = L.map('map', { zoomControl: false }).setView([st.pickupCoords.lat, st.pickupCoords.lng], 14);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap'
  }).addTo(dopenMap);

  // Pin Jemput: Bulat Biru Dopen dengan huruf J Putih
  const pickupIcon = L.divIcon({
    html: `<div style="background:#1264D8;color:#FFFFFF;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;border:3px solid #FFFFFF;box-shadow:0 3px 8px rgba(18,100,216,0.4);">J</div>`,
    className: '', iconSize: [30, 30], iconAnchor: [15, 15]
  });

  pickupMarker = L.marker([st.pickupCoords.lat, st.pickupCoords.lng], { icon: pickupIcon, draggable: true })
    .addTo(dopenMap).bindPopup('Titik Jemput');

  pickupMarker.on('dragend', () => {
    const pos = pickupMarker.getLatLng();
    st.pickupCoords = { lat: pos.lat, lng: pos.lng };
    reverseGeocode(pos.lat, pos.lng, 'pickup');
    if (st.dropoffCoords) calculateRouteAndFare();
  });

  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(pos => {
      st.pickupCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      dopenMap.setView([st.pickupCoords.lat, st.pickupCoords.lng], 15);
      pickupMarker.setLatLng([st.pickupCoords.lat, st.pickupCoords.lng]);
      reverseGeocode(st.pickupCoords.lat, st.pickupCoords.lng, 'pickup');
    });
  }

  dopenMap.on('click', (e) => {
    if (!st.profile || st.profile.role !== 'customer' || st.activeOrder) return;
    if (mapClickMode === 'pickup') {
      st.pickupCoords = { lat: e.latlng.lat, lng: e.latlng.lng };
      pickupMarker.setLatLng([st.pickupCoords.lat, st.pickupCoords.lng]);
      reverseGeocode(e.latlng.lat, e.latlng.lng, 'pickup');
      mapClickMode = 'dropoff';
    } else {
      setDropoffPin(e.latlng.lat, e.latlng.lng);
      reverseGeocode(e.latlng.lat, e.latlng.lng, 'dropoff');
    }
    if (st.dropoffCoords) calculateRouteAndFare();
  });

  loadOnlineDrivers();
}

function setDropoffPin(lat, lng) {
  const st = window.DOPEN_STATE;
  st.dropoffCoords = { lat, lng };
  // Pin Tujuan: Bulat Putih dengan Bingkai & Huruf T Biru Dopen
  const dropIcon = L.divIcon({
    html: `<div style="background:#FFFFFF;color:#1264D8;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;border:3px solid #1264D8;box-shadow:0 3px 8px rgba(15,23,42,0.25);">T</div>`,
    className: '', iconSize: [30, 30], iconAnchor: [15, 15]
  });

  if (!dropoffMarker) {
    dropoffMarker = L.marker([lat, lng], { icon: dropIcon, draggable: true }).addTo(dopenMap).bindPopup('Titik Tujuan');
    dropoffMarker.on('dragend', () => {
      const pos = dropoffMarker.getLatLng();
      st.dropoffCoords = { lat: pos.lat, lng: pos.lng };
      reverseGeocode(pos.lat, pos.lng, 'dropoff');
      calculateRouteAndFare();
    });
  } else {
    dropoffMarker.setLatLng([lat, lng]);
  }
}

async function reverseGeocode(lat, lng, target) {
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
    const data = await res.json();
    const shortName = data.display_name ? data.display_name.split(',').slice(0, 3).join(', ') : `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    const el = document.getElementById(target === 'pickup' ? 'pickupText' : 'dropoffText');
    if (el) el.value = shortName;
  } catch (e) {}
}

function searchLocation(query, target) {
  clearTimeout(searchTimeout);
  const resultBox = document.getElementById('addressSuggestions');
  if (!resultBox) return;

  if (!query || query.trim().length < 3) {
    resultBox.classList.add('hidden');
    return;
  }

  searchTimeout = setTimeout(async () => {
    try {
      const q = encodeURIComponent(query.trim() + ' Kupang');
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${q}&limit=5&countrycodes=id`);
      const places = await res.json();

      if (!places || places.length === 0) {
        resultBox.innerHTML = `<div class="p-2.5 text-xs text-slate-400">Lokasi tidak ditemukan, coba nama jalan lain atau klik di peta.</div>`;
        resultBox.classList.remove('hidden');
        return;
      }

      resultBox.innerHTML = places.map(p => {
        const cleanName = p.display_name.split(',').slice(0, 3).join(', ');
        return `
          <button type="button" onclick="selectSearchedPlace(${p.lat}, ${p.lon}, '${cleanName.replace(/'/g, "\\'")}', '${target}')"
            class="w-full text-left px-3 py-2.5 text-xs hover:bg-blue-50 border-b border-slate-100 last:border-none flex items-center gap-2.5">
            <span class="w-2 h-2 rounded-full bg-dopen shrink-0"></span>
            <span class="text-slate-700 font-medium">${cleanName}</span>
          </button>
        `;
      }).join('');
      resultBox.classList.remove('hidden');
    } catch (e) {
      console.error(e);
    }
  }, 500);
}

function selectSearchedPlace(lat, lng, label, target) {
  const st = window.DOPEN_STATE;
  const resultBox = document.getElementById('addressSuggestions');
  if (resultBox) resultBox.classList.add('hidden');

  if (target === 'pickup') {
    st.pickupCoords = { lat: Number(lat), lng: Number(lng) };
    pickupMarker.setLatLng([st.pickupCoords.lat, st.pickupCoords.lng]);
    document.getElementById('pickupText').value = label;
    dopenMap.setView([st.pickupCoords.lat, st.pickupCoords.lng], 15);
  } else {
    setDropoffPin(Number(lat), Number(lng));
    document.getElementById('dropoffText').value = label;
  }

  if (st.dropoffCoords) calculateRouteAndFare();
}

function syncAddressInputs() {
  const st = window.DOPEN_STATE;
  const pEl = document.getElementById('pickupText');
  const dEl = document.getElementById('dropoffText');
  if (pEl && !pEl.value) pEl.value = `Lokasi Saya (${st.pickupCoords.lat.toFixed(4)}, ${st.pickupCoords.lng.toFixed(4)})`;
  if (dEl && st.dropoffCoords && !dEl.value) dEl.value = `Tujuan (${st.dropoffCoords.lat.toFixed(4)}, ${st.dropoffCoords.lng.toFixed(4)})`;
}

async function calculateRouteAndFare() {
  const st = window.DOPEN_STATE;
  if (!st.pickupCoords || !st.dropoffCoords || !st.activeZone) return;

  const url = `https://router.project-osrm.org/route/v1/driving/${st.pickupCoords.lng},${st.pickupCoords.lat};${st.dropoffCoords.lng},${st.dropoffCoords.lat}?overview=full&geometries=geojson`;
  try {
    const res = await fetch(url);
    const data = await res.json();
    if (data.routes && data.routes.length > 0) {
      const route = data.routes[0];
      st.distanceKm = Math.max(0.5, Number((route.distance / 1000).toFixed(2)));

      if (routeLine) dopenMap.removeLayer(routeLine);
      const coords = route.geometry.coordinates.map(c => [c[1], c[0]]);
      routeLine = L.polyline(coords, { color: '#1264D8', weight: 5, opacity: 0.9 }).addTo(dopenMap);
      dopenMap.fitBounds(routeLine.getBounds(), { padding: [35, 35] });

      recalculateFare();
    }
  } catch (err) {
    console.error('Error rute OSRM:', err);
  }
}

function recalculateFare() {
  const st = window.DOPEN_STATE;
  if (!st.activeZone || st.distanceKm <= 0) return;

  const isCar = st.selectedService === 'mobil';
  const baseFare = Number(isCar ? st.activeZone.base_fare_car : st.activeZone.base_fare_bike);
  const ratePerKm = Number(isCar ? st.activeZone.rate_per_km_car : st.activeZone.rate_per_km_bike);
  const minFare = Number(isCar ? st.activeZone.min_fare_car : st.activeZone.min_fare_bike);

  const rawFare = baseFare + (st.distanceKm * ratePerKm);
  st.grossFare = Math.ceil(Math.max(minFare, rawFare) / 500) * 500;
  st.finalFare = Math.max(0, st.grossFare - st.discount);

  const box = document.getElementById('fareSummaryBox');
  if (box) {
    box.classList.remove('hidden');
    document.getElementById('distDisplay').innerText = `${st.distanceKm} km`;
    document.getElementById('grossFareDisplay').innerText = `Rp ${st.grossFare.toLocaleString('id-ID')}`;
    document.getElementById('discountDisplay').innerText = `- Rp ${st.discount.toLocaleString('id-ID')}`;
    document.getElementById('finalFareDisplay').innerText = `Rp ${st.finalFare.toLocaleString('id-ID')}`;
  }
}

async function loadOnlineDrivers() {
  const { data: drivers } = await window.sb.from('driver_locations').select('*').eq('is_online', true);
  if (drivers) drivers.forEach(d => renderDriverPin(d));
}

function renderDriverPin(d) {
  if (!dopenMap) return;
  if (!d.is_online) {
    if (driverMarkers[d.driver_id]) {
      dopenMap.removeLayer(driverMarkers[d.driver_id]);
      delete driverMarkers[d.driver_id];
    }
    return;
  }

  // Ikon SVG Monokrom Biru Dopen di atas lingkaran Putih
  const svgVehicle = d.vehicle_type === 'mobil'
    ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1264D8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/></svg>`
    : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1264D8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/></svg>`;

  const icon = L.divIcon({
    html: `<div style="background:#FFFFFF;border:2.5px solid #1264D8;border-radius:50%;width:34px;height:34px;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 8px rgba(18,100,216,0.3);">${svgVehicle}</div>`,
    className: '', iconSize: [34, 34], iconAnchor: [17, 17]
  });

  if (driverMarkers[d.driver_id]) {
    driverMarkers[d.driver_id].setLatLng([d.lat, d.lng]);
  } else {
    driverMarkers[d.driver_id] = L.marker([d.lat, d.lng], { icon })
      .addTo(dopenMap).bindPopup(`Mitra Dopen • ${d.plate_number}`);
  }
}

function resetMapRoute() {
  if (dropoffMarker) { dopenMap.removeLayer(dropoffMarker); dropoffMarker = null; }
  if (routeLine) { dopenMap.removeLayer(routeLine); routeLine = null; }
}
