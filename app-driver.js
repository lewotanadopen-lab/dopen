// app-driver.js - Dashboard Mitra Driver (Gerbang Verifikasi KTP/SIM/STNK/Kendaraan, Selfie Harian, Radar Orderan, SOS & Klaim Insiden)

function fmtRpDriver(val) {
  return 'Rp ' + (Number(val) || 0).toLocaleString('id-ID');
}

// =========================================================================
// 1. GERBANG UPLOAD BERKAS VERIFIKASI DRIVER (KTP, SIM, STNK, KENDARAAN)
// =========================================================================
function renderDriverVerificationGate(p) {
  const status = p.driver_verification_status || 'unverified';

  if (status === 'pending') {
    return `
      <div class="bg-amber-50 border-2 border-amber-400 rounded-3xl p-5 text-center space-y-3 shadow-sm animate-dopen-card">
        <div class="w-14 h-14 rounded-2xl bg-amber-400 text-slate-900 font-black text-2xl flex items-center justify-center mx-auto shadow">⏳</div>
        <div class="font-black text-base text-slate-900">Berkas Driver Sedang Diverifikasi</div>
        <p class="text-xs text-slate-600 leading-relaxed">
          Terima kasih, <strong>${p.full_name}</strong>! Berkas KTP, SIM, STNK, dan Foto Kendaraan (<strong>${p.plate_number || '-'}</strong>) sedang diperiksa oleh Admin Kota. Begitu disetujui, tombol <strong>Go Online</strong> akan langsung aktif.
        </p>
        <div class="grid grid-cols-2 gap-2 pt-1">
          ${p.ktp_url ? `<img src="${p.ktp_url}" class="w-full h-20 object-cover rounded-xl border border-amber-300" alt="KTP" />` : ''}
          ${p.sim_url ? `<img src="${p.sim_url}" class="w-full h-20 object-cover rounded-xl border border-amber-300" alt="SIM" />` : ''}
          ${p.stnk_url ? `<img src="${p.stnk_url}" class="w-full h-20 object-cover rounded-xl border border-amber-300" alt="STNK" />` : ''}
          ${p.vehicle_photo_url ? `<img src="${p.vehicle_photo_url}" class="w-full h-20 object-cover rounded-xl border border-amber-300" alt="Kendaraan" />` : ''}
        </div>
        <button onclick="refreshProfile().then(() => renderDriverHome())" class="w-full bg-dopen text-white font-extrabold py-3 rounded-2xl border border-amber-400 text-xs shadow">
          Cek Status Verifikasi Terbaru
        </button>
      </div>
    `;
  }

  return `
    <div class="bg-white border-2 border-amber-400 rounded-3xl p-4 space-y-3.5 shadow-md animate-dopen-card">
      <div class="bg-gradient-to-r from-[#051E4A] to-[#1264D8] text-white rounded-2xl p-4 border border-amber-400">
        <span class="px-2 py-0.5 rounded-full bg-amber-400 text-slate-900 text-[9px] font-black uppercase">LANGKAH WAJIB MITRA DRIVER</span>
        <h3 class="text-base font-black mt-1">Lengkapi Berkas & Data Kendaraan</h3>
        <p class="text-[11px] text-blue-100 mt-0.5">Upload KTP, SIM, STNK, dan Foto Kendaraan agar akun Anda bisa diverifikasi dan mulai menerima orderan.</p>
      </div>

      ${status === 'rejected' ? `
        <div class="bg-red-50 border border-red-300 text-red-700 rounded-xl p-3 text-xs font-bold">
          Pengajuan sebelumnya ditolak. Pastikan seluruh foto berkas dan plat nomor terlihat jelas, lalu kirim ulang.
        </div>
      ` : ''}

      <div class="space-y-2.5 text-xs">
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Jenis Armada</label>
            <select id="drvVehType" class="dopen-input mt-0.5">
              <option value="motor" ${p.vehicle_type !== 'mobil' ? 'selected' : ''}>Sepeda Motor</option>
              <option value="mobil" ${p.vehicle_type === 'mobil' ? 'selected' : ''}>Mobil</option>
            </select>
          </div>
          <div>
            <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Plat Nomor</label>
            <input id="drvPlateInput" type="text" value="${(p.plate_number || '').replace(/"/g, '&quot;')}" placeholder="cth: DH 1234 AB" class="dopen-input mt-0.5 uppercase" />
          </div>
        </div>

        <div>
          <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Merk & Tipe Kendaraan</label>
          <input id="drvBrandInput" type="text" value="${(p.vehicle_brand || '').replace(/"/g, '&quot;')}" placeholder="cth: Honda Beat Hitam 2022 / Toyota Avanza" class="dopen-input mt-0.5" />
        </div>

        <div class="grid grid-cols-2 gap-2 pt-1">
          <label class="block border-2 border-dashed border-amber-400 bg-blue-50/50 hover:bg-blue-50 rounded-2xl p-2.5 text-center cursor-pointer transition">
            <div class="font-black text-dopen text-[11px]">${DOPEN_ICONS.camera} Foto KTP</div>
            <div id="drvKtpLbl" class="text-[9px] text-slate-500 font-semibold mt-0.5">${p.ktp_url ? 'Sudah ada (klik ganti)' : 'Wajib jelas'}</div>
            <input id="drvKtpFile" type="file" accept="image/*" onchange="document.getElementById('drvKtpLbl').innerText = this.files[0]?.name || 'KTP dipilih'" class="hidden" />
          </label>

          <label class="block border-2 border-dashed border-amber-400 bg-blue-50/50 hover:bg-blue-50 rounded-2xl p-2.5 text-center cursor-pointer transition">
            <div class="font-black text-dopen text-[11px]">${DOPEN_ICONS.camera} Foto SIM C/A</div>
            <div id="drvSimLbl" class="text-[9px] text-slate-500 font-semibold mt-0.5">${p.sim_url ? 'Sudah ada (klik ganti)' : 'Masih berlaku'}</div>
            <input id="drvSimFile" type="file" accept="image/*" onchange="document.getElementById('drvSimLbl').innerText = this.files[0]?.name || 'SIM dipilih'" class="hidden" />
          </label>

          <label class="block border-2 border-dashed border-amber-400 bg-blue-50/50 hover:bg-blue-50 rounded-2xl p-2.5 text-center cursor-pointer transition">
            <div class="font-black text-dopen text-[11px]">${DOPEN_ICONS.camera} Foto STNK</div>
            <div id="drvStnkLbl" class="text-[9px] text-slate-500 font-semibold mt-0.5">${p.stnk_url ? 'Sudah ada (klik ganti)' : 'Pajak aktif'}</div>
            <input id="drvStnkFile" type="file" accept="image/*" onchange="document.getElementById('drvStnkLbl').innerText = this.files[0]?.name || 'STNK dipilih'" class="hidden" />
          </label>

          <label class="block border-2 border-dashed border-amber-400 bg-blue-50/50 hover:bg-blue-50 rounded-2xl p-2.5 text-center cursor-pointer transition">
            <div class="font-black text-dopen text-[11px]">${DOPEN_ICONS.camera} Foto Kendaraan</div>
            <div id="drvVehLbl" class="text-[9px] text-slate-500 font-semibold mt-0.5">${p.vehicle_photo_url ? 'Sudah ada (klik ganti)' : 'Tampak plat nomor'}</div>
            <input id="drvVehFile" type="file" accept="image/*" onchange="document.getElementById('drvVehLbl').innerText = this.files[0]?.name || 'Kendaraan dipilih'" class="hidden" />
          </label>
        </div>

        <button id="btnSubmitDrvVerif" onclick="submitDriverVerification()" class="w-full bg-dopen hover:bg-blue-700 text-white font-extrabold py-3.5 rounded-2xl border-2 border-amber-400 shadow text-xs transition">
          Kirim Berkas Verifikasi ke Admin
        </button>
      </div>
    </div>
  `;
}

async function submitDriverVerification() {
  const st = window.DOPEN_STATE;
  const p = st.profile;
  const vehicleType = document.getElementById('drvVehType')?.value || 'motor';
  const plateNumber = (document.getElementById('drvPlateInput')?.value || '').trim().toUpperCase();
  const vehicleBrand = (document.getElementById('drvBrandInput')?.value || '').trim();
  const ktpFile = document.getElementById('drvKtpFile')?.files?.[0];
  const simFile = document.getElementById('drvSimFile')?.files?.[0];
  const stnkFile = document.getElementById('drvStnkFile')?.files?.[0];
  const vehFile = document.getElementById('drvVehFile')?.files?.[0];
  const btn = document.getElementById('btnSubmitDrvVerif');

  if (!plateNumber || !vehicleBrand) return showDopenToast('Plat nomor dan merk kendaraan wajib diisi!', 'error');
  if (!ktpFile && !p.ktp_url) return showDopenToast('Upload Foto KTP terlebih dahulu!', 'error');
  if (!simFile && !p.sim_url) return showDopenToast('Upload Foto SIM terlebih dahulu!', 'error');
  if (!stnkFile && !p.stnk_url) return showDopenToast('Upload Foto STNK terlebih dahulu!', 'error');
  if (!vehFile && !p.vehicle_photo_url) return showDopenToast('Upload Foto Kendaraan terlebih dahulu!', 'error');

  btn.disabled = true; btn.innerText = 'Mengunggah berkas...';
  try {
    const ktpUrl = ktpFile ? await compressProductImage(ktpFile, 640) : p.ktp_url;
    const simUrl = simFile ? await compressProductImage(simFile, 640) : p.sim_url;
    const stnkUrl = stnkFile ? await compressProductImage(stnkFile, 640) : p.stnk_url;
    const vehUrl = vehFile ? await compressProductImage(vehFile, 640) : p.vehicle_photo_url;

    const { error } = await window.sb.from('profiles').update({
      vehicle_type: vehicleType,
      plate_number: plateNumber,
      vehicle_brand: vehicleBrand,
      ktp_url: ktpUrl,
      sim_url: simUrl,
      stnk_url: stnkUrl,
      vehicle_photo_url: vehUrl,
      driver_verification_status: 'pending'
    }).eq('id', st.user.id);

    if (error) return showDopenAlert('Gagal Mengirim Berkas', error.message);
    await refreshProfile();
    showDopenToast('Berkas berhasil dikirim! Menunggu persetujuan Admin.');
    renderDriverHome();
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = 'Kirim Berkas Verifikasi ke Admin'; }
  }
}

// =========================================================================
// 2. VERIFIKASI SELFIE HARIAN DRIVER (ANTI-JOKI / AKUN SHARING)
// =========================================================================
async function submitDriverDailySelfie() {
  const st = window.DOPEN_STATE;
  const file = document.getElementById('drvSelfieInput')?.files?.[0];
  if (!file) return showDopenToast('Ambil foto selfie Anda terlebih dahulu!', 'error');

  const btn = document.getElementById('btnSaveDrvSelfie');
  if (btn) { btn.disabled = true; btn.innerText = 'Memverifikasi...'; }
  try {
    const selfieUrl = await compressProductImage(file, 480);
    const { error } = await window.sb.from('profiles').update({
      last_selfie_verified_at: new Date().toISOString(),
      last_selfie_url: selfieUrl
    }).eq('id', st.user.id);

    if (error) return showDopenAlert('Gagal Verifikasi Selfie', error.message);
    await refreshProfile();
    showDopenToast('Selfie harian terverifikasi! Anda siap Go Online.');
    renderDriverHome();
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = 'Kirim Selfie Harian'; }
  }
}

// =========================================================================
// 3. DASHBOARD RADAR DRIVER & GO ONLINE / OFFLINE
// =========================================================================
async function toggleDriverOnline() {
  const st = window.DOPEN_STATE;
  const p = st.profile;
  const zone = st.activeZone;

  if (p.driver_verification_status !== 'verified') {
    return showDopenToast('Akun Anda belum diverifikasi Admin.', 'error');
  }
  if (needsDriverSelfieCheck(zone, p)) {
    return showDopenToast('Selesaikan verifikasi selfie harian terlebih dahulu!', 'error');
  }
  const curfew = getZoneCurfewStatus(zone);
  if (curfew.blocked && !st.isDriverOnline) {
    return showDopenAlert('Layanan Sedang Nonaktif', curfew.message);
  }

  st.isDriverOnline = !st.isDriverOnline;

  const pushLoc = async (lat, lng) => {
    await window.sb.from('driver_locations').upsert({
      driver_id: st.user.id,
      zone_id: zone?.id || null,
      lat,
      lng,
      is_online: st.isDriverOnline,
      plate_number: p.plate_number || 'Armada Dopen',
      vehicle_brand: p.vehicle_brand || 'Motor',
      updated_at: new Date().toISOString()
    }, { onConflict: 'driver_id' });
  };

  if (st.isDriverOnline) {
    const lat = st.pickupCoords?.lat || Number(zone?.center_lat) || -10.1772;
    const lng = st.pickupCoords?.lng || Number(zone?.center_lng) || 123.6070;
    await pushLoc(lat, lng);

    if (gpsInterval) clearInterval(gpsInterval);
    gpsInterval = setInterval(() => {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(pos => {
          st.pickupCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          pushLoc(pos.coords.latitude, pos.coords.longitude);
        });
      }
    }, 15000);
    showDopenToast('Radar Driver AKTIF! Menunggu orderan masuk.');
  } else {
    if (gpsInterval) clearInterval(gpsInterval);
    await window.sb.from('driver_locations').update({ is_online: false }).eq('driver_id', st.user.id);
    showDopenToast('Anda sekarang OFFLINE.');
  }

  renderDriverHome();
}

async function renderDriverHome() {
  toggleCustomerMapPicker(false);
  const st = window.DOPEN_STATE;
  const p = st.profile;
  const zone = st.activeZone;
  const panel = document.getElementById('rolePanel');
  if (!panel) return;

  // Gerbang 1: Verifikasi Berkas KTP/SIM/STNK/Kendaraan
  if (p.driver_verification_status !== 'verified') {
    panel.innerHTML = `${renderEmbeddedUserStrip()}${renderDriverVerificationGate(p)}`;
    return;
  }

  const selfieRequired = needsDriverSelfieCheck(zone, p);
  const curfew = getZoneCurfewStatus(zone);

  panel.innerHTML = `
    ${renderEmbeddedUserStrip()}

    ${curfew.blocked ? `
      <div class="bg-slate-900 text-amber-300 border-2 border-amber-400 rounded-2xl p-3.5 mb-3 text-xs space-y-1">
        <div class="font-black">${DOPEN_ICONS.shield} ${curfew.reason}</div>
        <p class="text-blue-100 leading-relaxed">${curfew.message}</p>
      </div>
    ` : ''}

    ${selfieRequired ? `
      <div class="bg-amber-50 border-2 border-amber-400 rounded-3xl p-4 mb-3 text-xs space-y-2.5 shadow-sm animate-dopen-card">
        <div class="font-black text-amber-900 text-sm">${DOPEN_ICONS.camera} Wajib Selfie Harian Sebelum Online</div>
        <p class="text-slate-700 leading-relaxed">Wilayah <strong>${zone?.zone_name || 'Anda'}</strong> mewajibkan verifikasi wajah harian demi keamanan penumpang & mencegah joki akun.</p>
        <label class="block border-2 border-dashed border-amber-400 bg-white rounded-2xl p-3 text-center cursor-pointer font-bold text-dopen">
          <span id="drvSelfieLbl">Ambil Foto Selfie Sekarang</span>
          <input id="drvSelfieInput" type="file" accept="image/*" capture="user" onchange="document.getElementById('drvSelfieLbl').innerText = this.files[0]?.name || 'Selfie siap dikirim'" class="hidden" />
        </label>
        <button id="btnSaveDrvSelfie" onclick="submitDriverDailySelfie()" class="w-full bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">Kirim Selfie Harian</button>
      </div>
    ` : ''}

    <!-- KARTU KENDALI RADAR DRIVER -->
    <div class="bg-gradient-to-br from-[#04183B] via-[#0B3E8C] to-[#1264D8] text-white rounded-3xl p-4 mb-4 border-2 border-amber-400 shadow-lg animate-dopen-card">
      <div class="flex justify-between items-center gap-2">
        <div>
          <span class="px-2 py-0.5 rounded-full bg-emerald-400 text-slate-900 text-[9px] font-black uppercase">✓ DRIVER TERVERIFIKASI</span>
          <div class="text-sm font-black mt-1">${p.plate_number || 'Armada Dopen'} • ${p.vehicle_brand || 'Motor'}</div>
          <div class="text-[10px] text-blue-200 mt-0.5">Total Trip: <strong>${p.total_trips || 0}</strong> • Rating: <strong class="text-amber-300">★ ${Number(p.avg_rating || 5).toFixed(1)}</strong></div>
        </div>
        <button onclick="toggleDriverOnline()" class="px-4 py-2.5 rounded-2xl font-black text-xs border-2 shadow transition active:scale-95 shrink-0 ${st.isDriverOnline ? 'bg-emerald-400 text-slate-900 border-white' : 'bg-slate-900 text-amber-300 border-amber-400'}">
          ${st.isDriverOnline ? '● ONLINE' : '○ GO ONLINE'}
        </button>
      </div>
    </div>

    <div id="driverOrdersArea" class="space-y-3">
      ${renderDopenSkeleton()}
    </div>
  `;

  loadDriverOrders();
}

async function loadDriverOrders() {
  const st = window.DOPEN_STATE;
  const area = document.getElementById('driverOrdersArea');
  if (!area || !st.user) return;

  // Cek apakah driver sedang punya order aktif
  const { data: myActive } = await window.sb
    .from('orders')
    .select('*')
    .eq('driver_id', st.user.id)
    .in('status', ['accepted', 'arrived_pickup', 'on_trip'])
    .order('created_at', { ascending: false })
    .limit(1);

  if (myActive && myActive.length > 0) {
    const o = myActive[0];
    area.innerHTML = `
      <div class="bg-white border-2 border-amber-400 rounded-3xl p-4 space-y-3 text-xs shadow-md animate-dopen-card">
        <div class="flex justify-between items-center">
          <span class="px-2.5 py-1 rounded-xl bg-blue-50 text-dopen font-black uppercase">${o.order_code} • ${o.service_type}</span>
          <span class="px-2.5 py-1 rounded-xl bg-amber-100 text-amber-900 font-black uppercase">${o.status.replace('_', ' ')}</span>
        </div>

        <div class="space-y-1.5 bg-slate-50 p-3 rounded-2xl border border-slate-200">
          <div><span class="text-[10px] font-bold text-slate-400 uppercase">Jemput:</span><div class="font-extrabold text-slate-800">${o.pickup_address}</div></div>
          <div class="pt-1 border-t border-slate-200"><span class="text-[10px] font-bold text-slate-400 uppercase">Tujuan:</span><div class="font-extrabold text-dopen">${o.dropoff_address}</div></div>
          ${o.stops_info ? `<div class="pt-1 border-t border-slate-200 text-amber-800 font-bold">Catatan: ${o.stops_info}</div>` : ''}
        </div>

        <div class="flex justify-between items-center bg-blue-50/70 p-3 rounded-2xl border border-blue-200">
          <div>
            <div class="text-[10px] text-slate-500 font-bold">Total Ongkos (${o.distance_km || 0} km)</div>
            <div class="text-base font-black text-dopen">${fmtRpDriver(o.final_fare)}</div>
          </div>
          <span class="px-2.5 py-1 rounded-lg font-black text-[10px] ${o.payment_status === 'paid' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}">
            ${o.payment_status === 'paid' ? '✓ LUNAS' : 'TUNAI / QR'}
          </span>
        </div>

        <div class="grid grid-cols-1 gap-2">
          ${o.status === 'accepted' ? `
            <button onclick="updateDriverOrderStep('${o.id}', 'arrived_pickup', 'Status: Tiba di titik jemput!')" class="w-full bg-dopen text-white font-extrabold py-3 rounded-2xl border border-amber-400 shadow">Sudah Tiba di Titik Jemput</button>
          ` : o.status === 'arrived_pickup' ? `
            <button onclick="updateDriverOrderStep('${o.id}', 'on_trip', 'Perjalanan dimulai! Hati-hati di jalan.')" class="w-full bg-dopen text-white font-extrabold py-3 rounded-2xl border border-amber-400 shadow">Mulai Pengantaran (On Trip)</button>
          ` : `
            <button onclick="completeDriverOrder('${o.id}')" class="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-3 rounded-2xl shadow">✓ Selesaikan Orderan</button>
          `}
        </div>

        <div class="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100">
          <button onclick="triggerDriverSos('${o.id}', '${o.order_code}')" class="bg-red-600 text-white font-black py-2 rounded-xl text-[11px]">🚨 SOS Darurat</button>
          <button onclick="reportDriverIncident('${o.id}', '${o.order_code}')" class="bg-slate-800 text-amber-300 font-bold py-2 rounded-xl text-[11px]">Lapor Fiktif / Ban Bocor</button>
        </div>
      </div>
    `;
    return;
  }

  if (!st.isDriverOnline) {
    area.innerHTML = `
      <div class="bg-slate-50 border border-slate-200 rounded-3xl p-8 text-center space-y-1.5 animate-dopen-card">
        <div class="font-extrabold text-slate-700 text-sm">Anda sedang OFFLINE</div>
        <p class="text-[11px] text-slate-400">Tekan tombol <strong>GO ONLINE</strong> di atas untuk mulai menerima orderan di sekitar Anda.</p>
      </div>
    `;
    return;
  }

  // Ambil daftar orderan yang sedang mencari driver
  let q = window.sb.from('orders').select('*').eq('status', 'searching').order('created_at', { ascending: false }).limit(15);
  if (st.activeZone?.id) q = q.eq('zone_id', st.activeZone.id);
  const { data: openOrders } = await q;

  area.innerHTML = `
    <div class="flex justify-between items-center mb-1">
      <span class="font-black text-xs text-slate-800">Radar Orderan Tersedia (${(openOrders || []).length})</span>
      <button onclick="loadDriverOrders()" class="text-[11px] font-extrabold text-dopen underline">Refresh</button>
    </div>
    ${(openOrders || []).map(o => `
      <div class="p-4 bg-white border-2 border-slate-200 hover:border-amber-400 rounded-2xl text-xs space-y-2 shadow-sm animate-dopen-card">
        <div class="flex justify-between items-center">
          <span class="font-black text-dopen">${o.order_code} • ${o.service_type}</span>
          <span class="font-black text-emerald-700 text-sm">${fmtRpDriver(o.final_fare)}</span>
        </div>
        <div class="text-slate-600 space-y-0.5">
          <div><strong>Jemput:</strong> ${o.pickup_address}</div>
          <div><strong>Tujuan:</strong> ${o.dropoff_address}</div>
        </div>
        <button onclick="acceptDriverOrder('${o.id}')" class="w-full bg-dopen hover:bg-blue-700 text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">
          Ambil Orderan Ini
        </button>
      </div>
    `).join('') || `
      <div class="bg-blue-50/50 border border-blue-200 rounded-3xl p-8 text-center space-y-1.5">
        <div class="font-extrabold text-dopen text-sm">Mencari Orderan di Sekitar...</div>
        <p class="text-[11px] text-slate-500">Tetap standby di area ramai. Nada dering otomatis berbunyi saat ada pesanan masuk.</p>
      </div>
    `}
  `;
}

async function acceptDriverOrder(orderId) {
  const st = window.DOPEN_STATE;
  const { error } = await window.sb.from('orders').update({
    driver_id: st.user.id,
    status: 'accepted'
  }).eq('id', orderId).eq('status', 'searching');

  if (error) return showDopenToast('Orderan sudah diambil driver lain.', 'error');
  showDopenToast('Orderan berhasil diambil! Segera menuju titik jemput.');
  loadDriverOrders();
}

async function updateDriverOrderStep(orderId, nextStatus, msg) {
  await window.sb.from('orders').update({ status: nextStatus }).eq('id', orderId);
  showDopenToast(msg);
  loadDriverOrders();
}

async function completeDriverOrder(orderId) {
  const st = window.DOPEN_STATE;
  await window.sb.from('orders').update({ status: 'completed', payment_status: 'paid' }).eq('id', orderId);
  await window.sb.from('profiles').update({ total_trips: (Number(st.profile?.total_trips) || 0) + 1 }).eq('id', st.user.id);
  await refreshProfile();
  showDopenToast('Orderan selesai! Terima kasih atas pelayanan terbaiknya.');
  renderDriverHome();
}

async function triggerDriverSos(orderId, orderCode) {
  const ok = await showDopenConfirm('Kirim Sinyal SOS Darurat?', 'Lokasi GPS Anda akan langsung dikirim ke Posko Admin Kota & Pusat!', 'Ya, Kirim SOS!', 'Batal');
  if (!ok) return;
  const st = window.DOPEN_STATE;
  await window.sb.from('orders').update({
    sos_alert: true,
    sos_resolved: false,
    incident_type: 'sos_driver',
    incident_lat: st.pickupCoords?.lat || null,
    incident_lng: st.pickupCoords?.lng || null,
    incident_note: `SOS Darurat dikirim oleh Driver ${st.profile?.full_name || ''}`
  }).eq('id', orderId);
  showDopenAlert('Sinyal SOS Terkirim!', `Posko Admin telah menerima sinyal darurat Anda untuk order ${orderCode}.`);
}

async function reportDriverIncident(orderId, orderCode) {
  const note = await showDopenPrompt(`Lapor Insiden (${orderCode})`, 'cth: Order fiktif / Ban bocor di jalan...');
  if (!note) return;
  await window.sb.from('orders').update({
    incident_type: 'driver_claim',
    incident_status: 'pending_review',
    incident_note: note
  }).eq('id', orderId);
  showDopenToast('Laporan insiden dikirim ke Admin Kota untuk validasi bantuan.');
}
