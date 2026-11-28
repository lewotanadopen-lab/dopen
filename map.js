// map.js - Pengelolaan Peta Live, Rute OSRM & Tracking Driver
let dopenMap, pickupMarker, dropoffMarker, routeLine;
let driverMarkers = {};
let mapClickMode = 'dropoff';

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

  const pickupIcon = L.divIcon({
    html: `<div style="background:#1264D8;color:white;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:bold;border:3px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.4);">J</div>`,
    className: '', iconSize: [30, 30], iconAnchor: [15, 15]
  });

  pickupMarker = L.marker([st.pickupCoords.lat, st.pickupCoords.lng], { icon: pickupIcon, draggable: true })
    .addTo(dopenMap).bindPopup('Titik Jemput');

  pickupMarker.on('dragend', () => {
    const pos = pickupMarker.getLatLng();
    st.pickupCoords = { lat: pos.lat, lng: pos.lng };
    syncAddressInputs();
    if (st.dropoffCoords) calculateRouteAndFare();
  });

  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(pos => {
      st.pickupCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      dopenMap.setView([st.pickupCoords.lat, st.pickupCoords.lng], 15);
      pickupMarker.setLatLng([st.pickupCoords.lat, st.pickupCoords.lng]);
      syncAddressInputs();
    });
  }

  dopenMap.on('click', (e) => {
    if (!st.profile || st.profile.role !== 'customer' || st.activeOrder) return;
    if (mapClickMode === 'pickup') {
      st.pickupCoords = { lat: e.latlng.lat, lng: e.latlng.lng };
      pickupMarker.setLatLng([st.pickupCoords.lat, st.pickupCoords.lng]);
      mapClickMode = 'dropoff';
    } else {
      setDropoffPin(e.latlng.lat, e.latlng.lng);
    }
    syncAddressInputs();
    if (st.dropoffCoords) calculateRouteAndFare();
  });

  loadOnlineDrivers();
}

function setDropoffPin(lat, lng) {
  const st = window.DOPEN_STATE;
  st.dropoffCoords = { lat, lng };
  const dropIcon = L.divIcon({
    html: `<div style="background:#e11d48;color:white;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:bold;border:3px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.4);">T</div>`,
    className: '', iconSize: [30, 30], iconAnchor: [15, 15]
  });

  if (!dropoffMarker) {
    dropoffMarker = L.marker([lat, lng], { icon: dropIcon, draggable: true }).addTo(dopenMap).bindPopup('Titik Tujuan');
    dropoffMarker.on('dragend', () => {
      const pos = dropoffMarker.getLatLng();
      st.dropoffCoords = { lat: pos.lat, lng: pos.lng };
      syncAddressInputs();
      calculateRouteAndFare();
    });
  } else {
    dropoffMarker.setLatLng([lat, lng]);
  }
}

function syncAddressInputs() {
  const st = window.DOPEN_STATE;
  const pEl = document.getElementById('pickupText');
  const dEl = document.getElementById('dropoffText');
  if (pEl && !pEl.value) pEl.value = `Jemput (${st.pickupCoords.lat.toFixed(4)}, ${st.pickupCoords.lng.toFixed(4)})`;
  if (dEl && st.dropoffCoords) dEl.value = `Tujuan (${st.dropoffCoords.lat.toFixed(4)}, ${st.dropoffCoords.lng.toFixed(4)})`;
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
      routeLine = L.polyline(coords, { color: '#1264D8', weight: 5, opacity: 0.85 }).addTo(dopenMap);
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

  const emoji = d.vehicle_type === 'mobil' ? '🚗' : '🏍️';
  const icon = L.divIcon({
    html: `<div style="background:white;border:2px solid #1264D8;border-radius:50%;width:32px;height:32px;display:flex;align-items:center;justify-content:center;font-size:16px;box-shadow:0 2px 6px rgba(0,0,0,0.3);">${emoji}</div>`,
    className: '', iconSize: [32, 32], iconAnchor: [16, 16]
  });

  if (driverMarkers[d.driver_id]) {
    driverMarkers[d.driver_id].setLatLng([d.lat, d.lng]);
  } else {
    driverMarkers[d.driver_id] = L.marker([d.lat, d.lng], { icon })
      .addTo(dopenMap).bindPopup(`Mitra Dopen (${d.plate_number})`);
  }
}

function resetMapRoute() {
  if (dropoffMarker) { dopenMap.removeLayer(dropoffMarker); dropoffMarker = null; }
  if (routeLine) { dopenMap.removeLayer(routeLine); routeLine = null; }
}
