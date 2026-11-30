// app-driver.js - Modul Khusus Mitra Driver Dopen (Motor, Mobil Kecil/Sedang/Besar, Pick Up & Dump Truck)
async function renderDriverHome() {
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');

  if (!st.profile.dopen_kit_issued) {
    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}
      <div class="bg-blue-50 border-2 border-amber-400 rounded-2xl p-4 text-sm space-y-3">
        <div class="font-extrabold text-base text-dopen">${DOPEN_ICONS.shield} Menunggu Aktivasi Dopen Kit</div>
        <p class="text-slate-700">Ambil <strong>Jaket, Helm & Jas Hujan Dopen</strong> di Posko untuk mengaktifkan akun.</p>
        <button onclick="refreshProfile().then(() => renderDriverHome())" class="w-full bg-dopen text-white font-extrabold py-3 rounded-xl border border-amber-400">
          Cek Status Aktivasi
        </button>
      </div>
    `;
    return;
  }

  const { data: loc } = await window.sb.from('driver_locations').select('*').eq('driver_id', st.user.id).single();
  st.isDriverOnline = loc ? loc.is_online : false;
  const tier = getDriverTierBadge(st.profile.total_trips, st.profile.avg_rating);
  const currentSubtype = loc?.vehicle_subtype || (loc?.vehicle_type === 'mobil' ? 'mobil_kecil' : 'motor_standar');

  panel.innerHTML = `
    ${renderEmbeddedUserStrip()}
    <div class="flex justify-between items-center mb-3 pb-3 border-b border-slate-200">
      <div>
        <h3 class="font-extrabold text-base text-slate-800">${tier.tierName}</h3>
        <p class="text-xs text-dopen font-bold">${DOPEN_ICONS.thumbUp} ${tier.pct}% Kepuasan • ${st.profile.total_trips} Trip</p>
      </div>
      <div class="flex items-center gap-1.5">
        <button onclick="startDopenQrScanner()" class="px-3 py-2 rounded-xl bg-amber-400 text-slate-900 text-xs font-extrabold shadow">Scan QR</button>
        <button onclick="toggleDriverOnline()" class="px-4 py-2 rounded-xl font-extrabold text-xs border-2 shadow ${st.isDriverOnline ? 'bg-dopen text-white border-amber-400' : 'bg-slate-200 text-slate-600 border-transparent'}">
          ${st.isDriverOnline ? 'ONLINE' : 'OFFLINE'}
        </button>
      </div>
    </div>
    <div class="grid grid-cols-3 gap-2 mb-3 bg-slate-50 p-2.5 rounded-2xl border border-slate-200">
      <select id="drvVehicleSubtype" class="px-2 py-2 border border-slate-200 rounded-xl text-xs bg-white font-bold">
        <option value="motor_standar" ${currentSubtype === 'motor_standar' ? 'selected' : ''}>Motor</option>
        <option value="mobil_kecil" ${currentSubtype === 'mobil_kecil' ? 'selected' : ''}>Mobil Kecil</option>
        <option value="mobil_sedang" ${currentSubtype === 'mobil_sedang' ? 'selected' : ''}>Mobil Sedang</option>
        <option value="mobil_besar" ${currentSubtype === 'mobil_besar' ? 'selected' : ''}>Mobil Besar</option>
        <option value="pick_up" ${currentSubtype === 'pick_up' ? 'selected' : ''}>Pick Up</option>
        <option value="dump_truck" ${currentSubtype === 'dump_truck' ? 'selected' : ''}>Dump Truck</option>
      </select>
      <input id="drvBrand" type="text" value="${loc?.vehicle_brand || ''}" placeholder="Merk" class="px-2.5 py-2 border border-slate-200 rounded-xl text-xs bg-white" />
      <input id="drvPlate" type="text" value="${loc?.plate_number || 'DH 1234 AA'}" placeholder="Plat" class="px-2.5 py-2 border border-slate-200 rounded-xl text-xs bg-white uppercase font-bold" />
    </div>
    <div id="driverOrdersList" class="space-y-2.5"></div>
  `;
  if (st.isDriverOnline) startDriverGPS();
  loadDriverOrders();
}

async function toggleDriverOnline() {
  const st = window.DOPEN_STATE;
  st.isDriverOnline = !st.isDriverOnline;
  if (st.isDriverOnline) playDopenRingtone();
  const subtype = document.getElementById('drvVehicleSubtype').value;
  const baseType = subtype === 'motor_standar' ? 'motor' : 'mobil';

  await window.sb.from('driver_locations').upsert({
    driver_id: st.user.id,
    vehicle_type: baseType,
    vehicle_subtype: subtype,
    vehicle_brand: document.getElementById('drvBrand').value.trim() || 'Kendaraan Dopen',
    plate_number: document.getElementById('drvPlate').value.trim().toUpperCase() || 'DH 0000 XX',
    lat: st.pickupCoords.lat, lng: st.pickupCoords.lng,
    is_online: st.isDriverOnline, updated_at: new Date().toISOString()
  });
  if (st.isDriverOnline) startDriverGPS();
  else if (gpsInterval) clearInterval(gpsInterval);
  renderDriverHome();
}

async function startDriverGPS() {
  try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) {}
  if (gpsInterval) clearInterval(gpsInterval);
  gpsInterval = setInterval(() => {
    if (!navigator.geolocation || !window.DOPEN_STATE.isDriverOnline) return;
    navigator.geolocation.getCurrentPosition(async pos => {
      window.DOPEN_STATE.pickupCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      await window.sb.from('driver_locations').update({
        lat: pos.coords.latitude, lng: pos.coords.longitude, updated_at: new Date().toISOString()
      }).eq('driver_id', window.DOPEN_STATE.user.id);
    });
  }, 4000);
}

async function loadDriverOrders() {
  const st = window.DOPEN_STATE;
  const listEl = document.getElementById('driverOrdersList');
  if (!listEl) return;

  const { data: orders } = await window.sb.from('orders').select('*')
    .or(`driver_id.eq.${st.user.id},status.eq.searching`)
    .in('status', ['searching', 'accepted', 'arrived_pickup', 'on_trip'])
    .order('created_at', { ascending: false });

  if (!orders || orders.length === 0) {
    listEl.innerHTML = `<p class="text-sm text-slate-400 text-center py-6 bg-slate-50 rounded-2xl">Menunggu orderan masuk...</p>`;
    return;
  }

  listEl.innerHTML = orders.map(o => {
    const isGalon = o.service_type === 'isi_galon';
    const serviceLabel = isGalon ? 'GALON PP' : (o.vehicle_subtype && o.service_type === 'mobil' ? o.vehicle_subtype : o.service_type).replace('_', ' ').toUpperCase();
    return `
      <div class="border-2 border-amber-300 bg-blue-50/70 rounded-2xl p-3.5 text-sm">
        <div class="flex justify-between font-extrabold mb-1">
          <span class="text-dopen">${o.order_code} • ${serviceLabel}</span>
          <span class="${o.payment_status === 'paid' ? 'text-emerald-700' : 'text-slate-900'}">Rp ${Number(o.final_fare).toLocaleString('id-ID')} (${o.payment_status === 'paid' ? 'LUNAS QR' : 'TUNAI'})</span>
        </div>
        <p class="text-xs text-slate-600"><strong>Asal:</strong> ${o.pickup_address}</p>
        ${o.stops_info ? `<p class="text-xs text-amber-800 font-bold"><strong>Singgah (${o.stops_count} titik):</strong> ${o.stops_info}</p>` : ''}
        <p class="text-xs text-slate-600 mb-2"><strong>Rute:</strong> ${o.dropoff_address}</p>
        ${o.status === 'searching' ? `<button onclick="driverUpdateOrder('${o.id}', 'accepted')" class="w-full bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400">Ambil Orderan</button>` : ''}
        ${o.status === 'accepted' ? `<button onclick="driverUpdateOrder('${o.id}', 'arrived_pickup')" class="w-full bg-slate-800 text-white font-extrabold py-2.5 rounded-xl">${isGalon ? 'Galon Diambil' : 'Tiba di Lokasi'}</button>` : ''}
        ${o.status === 'arrived_pickup' ? `<button onclick="driverUpdateOrder('${o.id}', 'on_trip')" class="w-full bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400">${isGalon ? 'Galon Terisi, Antar' : 'Mulai Antar'}</button>` : ''}
        ${o.status === 'on_trip' ? `
          <div class="space-y-2 mt-2 pt-2 border-t border-blue-200">
            ${o.payment_status !== 'paid' ? `<button onclick="startDopenQrScanner()" class="w-full bg-amber-400 text-slate-900 font-extrabold py-2 rounded-xl text-xs">Scan QR Bayar Saldo Pelanggan</button>` : ''}
            <label class="block bg-white border-2 border-dashed border-amber-400 rounded-xl p-2.5 text-center cursor-pointer text-dopen font-bold text-xs">
              ${DOPEN_ICONS.camera} <span id="podLabel-${o.id}">Foto Bukti Serah-Terima</span>
              <input id="podInput-${o.id}" type="file" accept="image/*" capture="environment" onchange="document.getElementById('podLabel-${o.id}').innerText = 'Foto Siap'" class="hidden" />
            </label>
            <div class="grid grid-cols-2 gap-2">
              <button onclick="driverReportIncident('${o.id}')" class="bg-slate-200 text-slate-700 font-bold py-2.5 rounded-xl text-xs">Kendala</button>
              <button onclick="driverCompleteWithProof('${o.id}')" class="bg-slate-900 text-white font-extrabold py-2.5 rounded-xl text-xs">Selesai Antar</button>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }).join('');
}

async function driverReportIncident(orderId) {
  const note = prompt('Jelaskan kendala lapangan:');
  if (!note) return;
  await window.sb.from('orders').update({ status: 'disputed', incident_note: note, sos_alert: true }).eq('id', orderId);
  alert('Laporan kendala dikirim ke Posko Admin!');
  loadDriverOrders();
}

async function driverCompleteWithProof(orderId) {
  const fileEl = document.getElementById(`podInput-${orderId}`);
  const proofUrl = fileEl && fileEl.files[0] ? await compressProductImage(fileEl.files[0]) : null;
  const updates = { status: 'completed', completed_at: new Date().toISOString(), payment_status: 'paid' };
  if (proofUrl) updates.proof_photo_url = proofUrl;
  await window.sb.from('orders').update(updates).eq('id', orderId);
  await refreshProfile();
  loadDriverOrders();
}

async function driverUpdateOrder(orderId, status) {
  const st = window.DOPEN_STATE;
  if (status === 'accepted' && Number(st.profile.wallet_balance) < 5000) {
    return alert('Saldo deposit kerja minimal Rp 5.000.');
  }
  const updates = { status };
  if (status === 'accepted') updates.driver_id = st.user.id;
  await window.sb.from('orders').update(updates).eq('id', orderId);
  await refreshProfile();
  loadDriverOrders();
}

async function requestDriverTopup() {
  const st = window.DOPEN_STATE;
  const amount = Number(document.getElementById('topupAmount').value);
  const method = document.getElementById('topupMethod').value;
  const fileEl = document.getElementById('topupProofInput');

  if (amount < 20000) return alert('Minimal top-up deposit Rp 20.000.');
  const proofUrl = fileEl && fileEl.files[0] ? await compressProductImage(fileEl.files[0]) : null;

  const { error } = await window.sb.from('withdrawals').insert([{
    driver_id: st.user.id,
    request_type: 'topup',
    amount,
    bank_info: method,
    proof_url: proofUrl,
    status: 'pending'
  }]);

  if (error) alert('Gagal mengajukan top-up: ' + error.message);
  else {
    alert('Pengajuan top-up terkirim! Admin akan segera memverifikasi.');
    renderWalletOrPromoTab();
  }
}

async function requestDriverWithdraw() {
  const st = window.DOPEN_STATE;
  const amount = Number(document.getElementById('wdAmount').value);
  const bankInfo = document.getElementById('wdBank').value.trim();
  if (amount < 20000 || amount > Number(st.profile.wallet_balance) || !bankInfo) return alert('Periksa nominal dan rekening.');
  await window.sb.from('withdrawals').insert([{ driver_id: st.user.id, request_type: 'withdraw', amount, bank_info: bankInfo, status: 'pending' }]);
  alert('Pengajuan tarik saldo terkirim!');
  renderWalletOrPromoTab();
}
