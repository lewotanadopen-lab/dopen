// app-driver.js - Modul Mitra Driver (GPS Live, Kuota Slot Online, Jam Rawan, Auto-Dispatch Adil, SOS, Klaim, Selfie & Rating)
let driverActiveTab = 'available';
let driverTripSubTab = 'active';
let driverOrderTypeFilter = 'all';
let selectedOrderIdForProof = null;
let lastDriverOrdersSignature = '';

function calculateFairDispatchScore(driverLoc, order, completedTodayCount = 0) {
  const distKm = getDistanceKmBetween(
    Number(driverLoc.lat),
    Number(driverLoc.lng),
    Number(order.pickup_lat),
    Number(order.pickup_lng)
  );

  let waitMinutes = 0;
  if (driverLoc.queue_entered_at) {
    const elapsedMs = Date.now() - new Date(driverLoc.queue_entered_at).getTime();
    waitMinutes = Math.max(0, Math.min(180, elapsedMs / 60000));
  }

  const lowTripBonus = Math.max(0, 10 - Number(completedTodayCount || 0)) * 2.5;
  return (distKm * 4) - (waitMinutes * 0.35) - lowTripBonus;
}

async function renderDriverHome() {
  toggleCustomerMapPicker(false);
  const st = window.DOPEN_STATE;
  const p = st.profile;
  const hasKit = Boolean(p.dopen_kit_issued);
  const minDeposit = 5000;
  const hasMinDeposit = Number(p.wallet_balance) >= minDeposit;
  const tier = getDriverTierBadge(p.total_trips, p.avg_rating);
  const avgRatingVal = Number(p.avg_rating || 5).toFixed(1);

  const needsSelfie = (typeof needsDriverSelfieCheck === 'function')
    ? needsDriverSelfieCheck(st.activeZone, p)
    : false;

  const [{ data: recentReviews }] = await Promise.all([
    window.sb.from('reviews').select('rating, comment, created_at').eq('target_id', st.user.id).order('created_at', { ascending: false }).limit(3)
  ]);

  const curfew = (typeof getZoneCurfewStatus === 'function')
    ? getZoneCurfewStatus(st.activeZone)
    : { blocked: false, reason: '', message: '' };

  if (curfew.blocked && st.isDriverOnline) {
    st.isDriverOnline = false;
    if (gpsInterval) clearInterval(gpsInterval);
    await window.sb.from('driver_locations').update({ is_online: false, queue_entered_at: null }).eq('driver_id', st.user.id);
  }

  document.getElementById('rolePanel').innerHTML = `
    ${renderEmbeddedUserStrip()}

    ${p.is_suspended ? `
      <div class="bg-slate-900 text-amber-300 border-2 border-amber-400 rounded-2xl p-3.5 mb-3 text-xs shadow-sm animate-dopen-card">
        <div class="font-black mb-1">${DOPEN_ICONS.shield} AKUN DIBLOKIR SEMENTARA</div>
        <p class="leading-relaxed text-amber-100">${p.suspension_reason || 'Silakan hubungi Admin Posko Dopen untuk klarifikasi akun Anda.'}</p>
      </div>
    ` : ''}

    ${needsSelfie && !p.is_suspended ? `
      <div class="bg-amber-50 border-2 border-amber-400 rounded-2xl p-3.5 mb-3 text-xs space-y-2 shadow-sm animate-dopen-card">
        <div class="font-black text-amber-900">${DOPEN_ICONS.camera} VERIFIKASI SELFIE HARIAN WAJIB (ANTI-JOKI)</div>
        <p class="text-slate-700 leading-relaxed">Wilayah <strong>${st.activeZone?.zone_name || 'Anda'}</strong> mewajibkan swafoto verifikasi sebelum <strong>Go Online</strong>. Jika tidak dilakukan, tombol Go Online terkunci.</p>
        <button onclick="captureDriverSelfieVerification()" class="w-full bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">Ambil Foto Selfie Verifikasi Sekarang</button>
      </div>
    ` : ''}

    ${curfew.blocked ? `
      <div class="bg-amber-50 border-2 border-amber-400 rounded-2xl p-3.5 mb-3 text-xs text-slate-800 shadow-sm animate-dopen-card">
        <div class="font-black text-amber-900 mb-1">${DOPEN_ICONS.shield} ${curfew.reason || 'Layanan Sementara Nonaktif'}</div>
        <p class="leading-relaxed text-slate-700">${curfew.message}</p>
      </div>
    ` : ''}

    <div class="bg-slate-50 border-2 border-slate-200 rounded-2xl p-3.5 mb-3.5 space-y-2.5">
      <div class="flex justify-between items-center">
        <div>
          <span class="text-xs font-extrabold text-slate-500 uppercase">Status Radar</span>
          <div class="text-base font-black ${st.isDriverOnline ? 'text-dopen' : 'text-slate-600'}">${st.isDriverOnline ? 'ONLINE (SIAP)' : 'OFFLINE'}</div>
          <div class="text-[10px] font-bold text-dopen mt-0.5">${DOPEN_ICONS.shield} ${tier.tierName} • ★ ${avgRatingVal}/5.0 (${p.total_trips || 0} trip)</div>
        </div>
        <button id="btnToggleOnline" onclick="toggleDriverOnline()" class="px-5 py-3 rounded-2xl font-extrabold text-sm text-white shadow border-2 border-amber-400 ${st.isDriverOnline ? 'bg-slate-800' : (needsSelfie ? 'bg-slate-400 cursor-not-allowed' : 'bg-dopen')}">
          ${st.isDriverOnline ? 'Matikan' : (needsSelfie ? 'Verifikasi Dulu' : 'Go Online')}
        </button>
      </div>
      <div class="text-xs pt-2 border-t border-slate-200 flex flex-wrap gap-2 justify-between items-center">
        <span>Kit: <strong class="${hasKit ? 'text-dopen' : 'text-slate-500'}">${hasKit ? 'Aktif' : 'Belum Aktif'}</strong></span>
        <span>Deposit: <strong class="${hasMinDeposit ? 'text-dopen' : 'text-amber-700'}">Rp ${Number(p.wallet_balance).toLocaleString('id-ID')}</strong></span>
        ${!hasMinDeposit ? `<button onclick="switchTab('wallet')" class="text-xs bg-dopen text-white px-2.5 py-1 rounded-lg font-bold border border-amber-400">+ Top-Up</button>` : ''}
      </div>
    </div>

    <!-- KARTU RATING & CARA MEMPERBAIKI RATING DRIVER -->
    <div class="bg-white border border-slate-200 rounded-2xl p-3 mb-3.5 text-xs space-y-1.5 shadow-sm">
      <div class="flex justify-between items-center">
        <span class="font-black text-slate-800">Rating & Perbaikan Performa</span>
        <span class="px-2 py-0.5 rounded bg-blue-50 text-dopen font-black text-[10px]">★ ${avgRatingVal}</span>
      </div>
      <p class="text-[11px] text-slate-600 leading-relaxed">
        Kendala <strong>Titik Jemput Meleset</strong> mendapat bobot ringan agar tidak merusak rating secara tidak adil. Selesaikan perjalanan tepat waktu, konfirmasi titik jemput, & jaga keselamatan untuk menaikkan rating secara bertahap.
      </p>
      ${(recentReviews && recentReviews.length > 0) ? `
        <div class="pt-1 border-t border-slate-100 space-y-1">
          ${recentReviews.map(rv => `<div class="text-[10px] text-slate-600">• <strong>★ ${rv.rating}</strong>: ${rv.comment || 'Ulasan pelanggan'}</div>`).join('')}
        </div>
      ` : ''}
    </div>

    <div class="grid grid-cols-2 gap-2 mb-3">
      <button onclick="driverActiveTab='available'; renderDriverHome();" class="py-2.5 rounded-xl text-xs font-extrabold border-2 ${driverActiveTab === 'available' ? 'bg-dopen text-white border-amber-400' : 'bg-white text-slate-600 border-slate-200'}">Order Masuk</button>
      <button onclick="driverActiveTab='my_jobs'; renderDriverHome();" class="py-2.5 rounded-xl text-xs font-extrabold border-2 ${driverActiveTab === 'my_jobs' ? 'bg-dopen text-white border-amber-400' : 'bg-white text-slate-600 border-slate-200'}">Tugas Saya</button>
    </div>
    <div id="driverOrdersArea"></div>
  `;

  lastDriverOrdersSignature = '';
  loadDriverOrders();
}

async function captureDriverSelfieVerification() {
  const st = window.DOPEN_STATE;
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.capture = 'user';
  input.onchange = async () => {
    if (!input.files[0]) return showDopenToast('Foto selfie tidak dipilih.', 'error');
    showDopenToast('Memproses verifikasi selfie...');
    const selfieBase64 = await compressProductImage(input.files[0], 420);
    await window.sb.from('profiles').update({
      last_selfie_verified_at: new Date().toISOString(),
      last_selfie_photo_url: selfieBase64
    }).eq('id', st.user.id);
    await refreshProfile();
    showDopenToast('Verifikasi selfie harian berhasil! Silakan Go Online.');
    renderDriverHome();
  };
  input.click();
}

async function toggleDriverOnline() {
  const st = window.DOPEN_STATE;
  const p = st.profile;

  if (!st.isDriverOnline) {
    if (p.is_suspended) {
      return showDopenAlert('Akun Diblokir Sementara', p.suspension_reason || 'Akun Anda sedang ditangguhkan sementara. Hubungi Admin untuk klarifikasi.', 'Mengerti');
    }

    if (typeof needsDriverSelfieCheck === 'function' && needsDriverSelfieCheck(st.activeZone, p)) {
      return showDopenAlert(
        'Verifikasi Selfie Diperlukan',
        'Silakan lakukan swafoto verifikasi harian terlebih dahulu sebelum mengaktifkan status Go Online.',
        'Ambil Selfie'
      ).then(() => captureDriverSelfieVerification());
    }

    const curfew = (typeof getZoneCurfewStatus === 'function')
      ? getZoneCurfewStatus(st.activeZone)
      : { blocked: false, reason: '', message: '' };

    if (curfew.blocked) {
      return showDopenAlert(curfew.reason || 'Wilayah Sementara Nonaktif', curfew.message, 'Mengerti');
    }

    if (!p.dopen_kit_issued) return showDopenAlert('Dopen Kit Belum Aktif', 'Dopen Kit Anda belum aktif. Silakan hubungi Admin Posko Dopen.', 'Mengerti');
    if (Number(p.wallet_balance) < 5000) return showDopenAlert('Saldo Deposit Kurang', 'Minimal saldo deposit Rp 5.000 untuk mulai menerima order. Silakan Top-Up di menu Dompet.', 'Mengerti');

    const zoneId = st.activeZone?.id || null;
    const maxSlots = Number(st.activeZone?.max_online_drivers) || 50;
    if (zoneId) {
      const { data: activeDrvInZone } = await window.sb
        .from('driver_locations')
        .select('driver_id')
        .eq('is_online', true)
        .eq('zone_id', zoneId);

      const otherOnlineCount = (activeDrvInZone || []).filter(d => d.driver_id !== st.user.id).length;
      if (otherOnlineCount >= maxSlots) {
        return showDopenAlert(
          'Slot Driver Online Penuh',
          `Kuota driver online di ${st.activeZone.zone_name} saat ini sedang penuh (${otherOnlineCount}/${maxSlots} mitra) demi menjaga pemerataan pendapatan driver. Silakan coba beberapa saat lagi.`,
          'Mengerti'
        );
      }
    }

    st.isDriverOnline = true;
    await pushDriverLocation(true);
    gpsInterval = setInterval(() => pushDriverLocation(true), 4000);
    showDopenToast('Anda sekarang ONLINE! Antrean & GPS aktif.');
  } else {
    st.isDriverOnline = false;
    if (gpsInterval) clearInterval(gpsInterval);
    await window.sb.from('driver_locations').update({ is_online: false, queue_entered_at: null }).eq('driver_id', st.user.id);
    showDopenToast('Anda sekarang OFFLINE.');
  }
  renderDriverHome();
}

async function pushDriverLocation(onlineStatus) {
  const st = window.DOPEN_STATE;
  if (!st.user) return;
  const updateLoc = async (lat, lng) => {
    st.pickupCoords = { lat, lng };
    autoDetectActiveZone(lat, lng);
    const zoneId = st.activeZone?.id || null;

    const { data: existingLoc } = await window.sb
      .from('driver_locations')
      .select('driver_id, is_online, queue_entered_at')
      .eq('driver_id', st.user.id)
      .single();

    const queueEnteredAt = onlineStatus
      ? (existingLoc?.is_online && existingLoc?.queue_entered_at ? existingLoc.queue_entered_at : new Date().toISOString())
      : null;

    await window.sb.from('driver_locations').upsert({
      driver_id: st.user.id,
      zone_id: zoneId,
      lat,
      lng,
      is_online: onlineStatus,
      queue_entered_at: queueEnteredAt,
      updated_at: new Date().toISOString()
    });
  };
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(pos => updateLoc(pos.coords.latitude, pos.coords.longitude), () => updateLoc(st.pickupCoords.lat, st.pickupCoords.lng));
  } else updateLoc(st.pickupCoords.lat, st.pickupCoords.lng);
}

function setDriverOrderFilter(filterVal) {
  driverOrderTypeFilter = filterVal;
  lastDriverOrdersSignature = '';
  loadDriverOrders();
}

function setDriverTripSubTab(subVal) {
  driverTripSubTab = subVal;
  lastDriverOrdersSignature = '';
  loadDriverOrders();
}

async function loadDriverOrders() {
  const st = window.DOPEN_STATE;
  const area = document.getElementById('driverOrdersArea');
  if (!area) return;

  if (driverActiveTab === 'available') {
    if (!st.isDriverOnline) {
      lastDriverOrdersSignature = 'offline';
      area.innerHTML = `<div class="bg-blue-50 border border-amber-300 rounded-2xl p-4 text-center text-xs text-dopen font-bold">Aktifkan tombol Go Online untuk menerima orderan.</div>`;
      return;
    }

    const fairModeNow = (typeof isFairDispatchActive === 'function')
      ? isFairDispatchActive(st.activeZone)
      : false;

    const todayStartIso = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()).toISOString();

    const [{ data: orders }, { data: allOnlineLocs }, { data: todayDoneOrders }] = await Promise.all([
      window.sb.from('orders').select('*').eq('status', 'searching').order('created_at', { ascending: false }),
      window.sb.from('driver_locations').select('*').eq('is_online', true),
      window.sb.from('orders').select('driver_id').eq('status', 'completed').gte('created_at', todayStartIso)
    ]);

    let list = orders || [];
    if (st.activeZone?.id) {
      list = list.filter(o => !o.zone_id || o.zone_id === st.activeZone.id);
    }

    if (driverOrderTypeFilter !== 'all') {
      if (driverOrderTypeFilter === 'goods_group') {
        list = list.filter(o => ['kurir_barang', 'dopen_food', 'titip_belanja', 'isi_galon'].includes(o.service_type));
      } else {
        list = list.filter(o => o.service_type === driverOrderTypeFilter);
      }
    }

    const myLoc = (allOnlineLocs || []).find(d => d.driver_id === st.user.id) || {
      driver_id: st.user.id,
      lat: st.pickupCoords.lat,
      lng: st.pickupCoords.lng,
      queue_entered_at: null
    };

    const completedTodayMap = {};
    (todayDoneOrders || []).forEach(row => {
      if (row.driver_id) completedTodayMap[row.driver_id] = (completedTodayMap[row.driver_id] || 0) + 1;
    });

    if (fairModeNow && list.length > 0) {
      const scoredOrders = list.map(ord => {
        const candidates = (allOnlineLocs || []).filter(d => !ord.zone_id || !d.zone_id || d.zone_id === ord.zone_id);
        const pool = candidates.length > 0 ? candidates : [myLoc];
        const ranked = pool
          .map(drv => ({
            driver_id: drv.driver_id,
            score: calculateFairDispatchScore(drv, ord, completedTodayMap[drv.driver_id] || 0)
          }))
          .sort((a, b) => a.score - b.score);

        const topCandidateId = ranked[0]?.driver_id;
        return {
          order: ord,
          isAssignedToMe: topCandidateId === st.user.id,
          myScore: calculateFairDispatchScore(myLoc, ord, completedTodayMap[st.user.id] || 0)
        };
      });

      const myPriorityOrders = scoredOrders.filter(item => item.isAssignedToMe);
      list = (myPriorityOrders.length > 0 ? myPriorityOrders : scoredOrders.sort((a, b) => a.myScore - b.myScore))
        .map(item => item.order);
    }

    const sig = `avail:${fairModeNow}:${driverOrderTypeFilter}:` + list.map(o => `${o.id}:${o.status}`).join(',');
    if (sig === lastDriverOrdersSignature) return;
    lastDriverOrdersSignature = sig;

    const filterBarHtml = `
      <div class="flex justify-between items-center mb-1.5">
        <span class="text-[10px] font-black uppercase ${fairModeNow ? 'text-amber-700' : 'text-dopen'}">
          ${fairModeNow ? '⚖ Auto-Dispatch Adil Aktif (Terarah)' : '📡 Radar Normal (Rebutan)'}
        </span>
        <span class="text-[10px] font-bold text-slate-500">Trip Hari Ini: ${completedTodayMap[st.user.id] || 0}</span>
      </div>
      <div class="flex gap-1.5 overflow-x-auto pb-2 mb-2">
        <button onclick="setDriverOrderFilter('all')" class="px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0 border ${driverOrderTypeFilter === 'all' ? 'bg-dopen text-white border-amber-400' : 'bg-white text-slate-600 border-slate-200'}">Semua</button>
        <button onclick="setDriverOrderFilter('ojek_motor')" class="px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0 border ${driverOrderTypeFilter === 'ojek_motor' ? 'bg-dopen text-white border-amber-400' : 'bg-white text-slate-600 border-slate-200'}">Motor</button>
        <button onclick="setDriverOrderFilter('mobil')" class="px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0 border ${driverOrderTypeFilter === 'mobil' ? 'bg-dopen text-white border-amber-400' : 'bg-white text-slate-600 border-slate-200'}">Mobil</button>
        <button onclick="setDriverOrderFilter('goods_group')" class="px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0 border ${driverOrderTypeFilter === 'goods_group' ? 'bg-dopen text-white border-amber-400' : 'bg-white text-slate-600 border-slate-200'}">Barang/UMKM/Galon</button>
      </div>
    `;

    if (list.length === 0) {
      area.innerHTML = filterBarHtml + `<p class="text-xs text-slate-400 text-center py-6">${fairModeNow ? 'Menunggu giliran antrean & orderan terdekat di wilayah Anda...' : 'Belum ada orderan masuk di wilayah Anda.'}</p>`;
      return;
    }

    area.innerHTML = filterBarHtml + list.map(o => {
      const isGalon = o.service_type === 'isi_galon', isFood = o.service_type === 'dopen_food', isTitip = o.service_type === 'titip_belanja';
      const badgeLabel = (o.vehicle_subtype || o.service_type).replace('_', ' ');
      const incomeLabel = isFood ? `Ongkir Bersih: Rp ${Number(o.driver_net_income).toLocaleString('id-ID')} (Belanja Rp ${Number(o.food_subtotal).toLocaleString('id-ID')})` : isTitip ? `Ongkir Bersih: Rp ${Number(o.driver_net_income).toLocaleString('id-ID')} (Talangan Rp ${Number(o.shopping_budget).toLocaleString('id-ID')})` : isGalon ? `Ongkir PP Bersih: Rp ${Number(o.driver_net_income).toLocaleString('id-ID')} (${o.gallon_count || 1} Galon)` : `Pendapatan Bersih: Rp ${Number(o.driver_net_income).toLocaleString('id-ID')}`;
      return `
        <div class="p-3.5 bg-white border-2 ${fairModeNow ? 'border-amber-400' : 'border-blue-200'} rounded-2xl mb-2.5 text-xs space-y-1.5 shadow-sm animate-dopen-card">
          <div class="flex justify-between font-extrabold"><span class="text-dopen uppercase">${badgeLabel}</span><span class="text-slate-800">${Number(o.distance_km)} km</span></div>
          <div class="text-slate-700"><strong>Jemput:</strong> ${o.pickup_address}</div>
          ${o.stops_info ? `<div class="text-amber-800 font-bold"><strong>Singgah:</strong> ${o.stops_info}</div>` : ''}
          <div class="text-slate-700"><strong>Tujuan:</strong> ${o.dropoff_address}</div>
          ${o.recipient_name ? `<div class="text-dopen font-bold"><strong>Penumpang/Penerima:</strong> ${o.recipient_name} (${o.recipient_phone || '-'})</div>` : ''}
          ${o.item_description ? `<div class="bg-blue-50 text-dopen p-2 rounded-xl font-bold">${o.item_description}</div>` : ''}
          <div class="text-sm font-black text-dopen pt-1">${incomeLabel}</div>
          <div class="grid ${fairModeNow ? 'grid-cols-3' : 'grid-cols-1'} gap-2 mt-1">
            ${fairModeNow ? `<button onclick="skipDispatchedOrder('${o.id}')" class="col-span-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold py-2.5 rounded-xl border border-slate-300 text-xs">Lewati</button>` : ''}
            <button onclick="acceptOrder('${o.id}')" class="${fairModeNow ? 'col-span-2' : 'w-full'} bg-dopen hover:bg-blue-700 text-white font-extrabold py-2.5 rounded-xl border-2 border-amber-400 shadow text-xs">Terima Order</button>
          </div>
        </div>
      `;
    }).join('');
  } else {
    const { data: myOrders } = await window.sb.from('orders').select('*').eq('driver_id', st.user.id).order('created_at', { ascending: false }).limit(25);
    const activeJobs = (myOrders || []).filter(o => ['accepted', 'arrived_pickup', 'on_trip'].includes(o.status));
    const finishedJobs = (myOrders || []).filter(o => ['completed', 'cancelled', 'disputed'].includes(o.status));
    const shownJobs = driverTripSubTab === 'active' ? activeJobs : finishedJobs;

    const sig = `jobs:${driverTripSubTab}:` + shownJobs.map(o => `${o.id}:${o.status}:${o.payment_status}:${o.incident_status || ''}:${o.sos_alert ? 1 : 0}`).join(',');
    if (sig === lastDriverOrdersSignature) return;
    lastDriverOrdersSignature = sig;

    const subTabHtml = `
      <div class="flex gap-2 mb-3">
        <button onclick="setDriverTripSubTab('active')" class="flex-1 py-2 rounded-xl text-xs font-extrabold border ${driverTripSubTab === 'active' ? 'bg-dopen text-white border-amber-400' : 'bg-slate-100 text-slate-600 border-slate-200'}">Berjalan (${activeJobs.length})</button>
        <button onclick="setDriverTripSubTab('finished')" class="flex-1 py-2 rounded-xl text-xs font-extrabold border ${driverTripSubTab === 'finished' ? 'bg-dopen text-white border-amber-400' : 'bg-slate-100 text-slate-600 border-slate-200'}">Selesai (${finishedJobs.length})</button>
      </div>
    `;

    if (shownJobs.length === 0) {
      area.innerHTML = subTabHtml + `<p class="text-xs text-slate-400 text-center py-6">Tidak ada tugas pada kategori ini.</p>`;
      return;
    }

    area.innerHTML = subTabHtml + shownJobs.map(o => {
      const isGalon = o.service_type === 'isi_galon';
      let nextBtn = '';
      if (o.status === 'accepted') nextBtn = `<button onclick="updateOrderStatus('${o.id}', 'arrived_pickup')" class="w-full bg-dopen text-white font-extrabold py-2.5 rounded-xl mt-2 text-xs border border-amber-400">${isGalon ? 'Galon Dijemput / Tiba di Depot' : 'Tiba di Titik Jemput'}</button>`;
      else if (o.status === 'arrived_pickup') nextBtn = `<button onclick="updateOrderStatus('${o.id}', 'on_trip')" class="w-full bg-dopen text-white font-extrabold py-2.5 rounded-xl mt-2 text-xs border border-amber-400">${isGalon ? 'Galon Terisi, Mulai Antar Pulang' : 'Mulai Perjalanan'}</button>`;
      else if (o.status === 'on_trip') nextBtn = `<div class="space-y-1.5 mt-2"><button onclick="openProofUpload('${o.id}')" class="w-full bg-white text-dopen border-2 border-amber-400 font-extrabold py-2 rounded-xl text-xs">${DOPEN_ICONS.camera} ${o.proof_photo_url ? 'Ganti Foto Bukti' : 'Foto Bukti Serah-Terima'}</button><button onclick="updateOrderStatus('${o.id}', 'completed')" class="w-full bg-dopen text-white font-extrabold py-2.5 rounded-xl text-xs border border-amber-400">Selesaikan Order</button></div>`;

      const qrPayBtn = (o.payment_status !== 'paid' && ['accepted', 'arrived_pickup', 'on_trip'].includes(o.status)) ? `<button onclick="startDopenQrScanner()" class="w-full mt-1.5 bg-amber-100 text-amber-900 border border-amber-400 font-extrabold py-2 rounded-xl text-xs">${DOPEN_ICONS.qris} Scan QR Bayar Saldo Pelanggan</button>` : '';
      const sosDriverBtn = ['accepted', 'arrived_pickup', 'on_trip'].includes(o.status)
        ? `<button onclick="triggerDriverSOS('${o.id}', '${o.order_code}')" class="w-full mt-1.5 bg-slate-900 text-amber-300 border border-amber-400 font-extrabold py-2 rounded-xl text-xs">${DOPEN_ICONS.shield} ${o.sos_alert ? 'SOS DRIVER AKTIF (BUKA KONTAK DARURAT)' : 'SOS DARURAT DRIVER (BEGAL / MABUK)'}</button>`
        : '';

      const incidentClaimBtn = ['accepted', 'arrived_pickup', 'on_trip'].includes(o.status) && o.incident_status !== 'pending_review'
        ? `<div class="grid grid-cols-2 gap-1.5 mt-1.5">
             <button onclick="openDriverIncidentClaim('${o.id}', 'fictitious_order')" class="bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-400 font-extrabold py-2 rounded-xl text-[10px]">Klaim Order Fiktif</button>
             <button onclick="openDriverIncidentClaim('${o.id}', 'tire_puncture')" class="bg-blue-50 hover:bg-blue-100 text-dopen border border-blue-300 font-extrabold py-2 rounded-xl text-[10px]">Klaim Ban Bocor / Rusak</button>
           </div>`
        : '';

      const cancelJobBtn = ['accepted', 'arrived_pickup'].includes(o.status) ? `<button onclick="driverCancelActiveOrder('${o.id}')" class="w-full mt-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold py-2 rounded-xl text-xs">Batalkan Tugas Ini</button>` : '';
      const disputeBtn = (o.status === 'on_trip' || o.status === 'arrived_pickup') ? `<button onclick="reportOrderDispute('${o.id}')" class="w-full mt-1.5 bg-slate-800 text-amber-300 font-bold py-2 rounded-xl text-xs">${DOPEN_ICONS.shield} Lapor Kendala ke Posko</button>` : '';
      const totalTagihan = Number(o.final_fare) || (Number(o.gross_fare) + Number(o.food_subtotal || 0) + Number(o.shopping_budget || 0));

      return `
        <div class="p-3.5 bg-white border-2 border-amber-300 rounded-2xl mb-2.5 text-xs space-y-1.5 shadow-sm">
          <div class="flex justify-between font-extrabold"><span class="text-dopen">${o.order_code}</span><span class="uppercase px-2 py-0.5 rounded bg-blue-50 text-dopen text-[10px]">${o.status}</span></div>
          <div><strong>Jemput:</strong> ${o.pickup_address}</div>
          ${o.stops_info ? `<div class="text-amber-800 font-bold"><strong>Singgah:</strong> ${o.stops_info}</div>` : ''}
          <div><strong>Tujuan:</strong> ${o.dropoff_address}</div>
          ${o.recipient_name ? `<div class="text-dopen font-bold"><strong>Penumpang/Penerima:</strong> ${o.recipient_name} (${o.recipient_phone || '-'})</div>` : ''}
          ${o.item_description ? `<div class="bg-slate-50 p-2 rounded-xl font-semibold">${o.item_description}</div>` : ''}
          ${o.incident_status && o.incident_status !== 'none' ? `<div class="bg-amber-50 border border-amber-300 text-amber-900 p-2 rounded-xl font-bold">Status Klaim Insiden: ${o.incident_status.toUpperCase()} (${o.incident_type || '-'})</div>` : ''}
          <div class="flex justify-between items-center pt-1"><span class="font-black text-dopen text-sm">Bersih: Rp ${Number(o.driver_net_income).toLocaleString('id-ID')}</span><span class="text-[11px] font-bold text-slate-600">Tagihan: Rp ${totalTagihan.toLocaleString('id-ID')} (${o.payment_status === 'paid' ? 'LUNAS' : 'TUNAI/QR'})</span></div>
          ${o.cancel_reason ? `<div class="text-amber-800 bg-amber-50 p-1.5 rounded-lg font-semibold">Catatan Batal: ${o.cancel_reason}</div>` : ''}
          ${o.proof_photo_url ? `<img src="${o.proof_photo_url}" class="w-full max-h-36 object-cover rounded-xl border mt-1" />` : ''}
          ${nextBtn}${qrPayBtn}${sosDriverBtn}${incidentClaimBtn}${cancelJobBtn}${disputeBtn}
        </div>
      `;
    }).join('');
  }
}

async function triggerDriverSOS(orderId, orderCode) {
  const st = window.DOPEN_STATE;
  const lat = st.pickupCoords?.lat || 0;
  const lng = st.pickupCoords?.lng || 0;
  const emergencyPhone = st.activeZone?.emergency_phone || '110';
  const mapsUrl = `https://maps.google.com/?q=${lat},${lng}`;
  const waMsg = encodeURIComponent(`DARURAT SOS DRIVER DOPEN! Order: ${orderCode}, Driver: ${st.profile?.full_name || 'Mitra'}, Lokasi: ${mapsUrl}`);

  const note = await showDopenPrompt('SOS Darurat Driver (Begal / Penumpang Mabuk)', 'Situasi singkat (cth: penumpang mabuk / ancaman di jalan)...');
  if (note !== null) {
    await window.sb.from('orders').update({
      sos_alert: true,
      incident_type: 'sos_emergency',
      incident_note: `[SOS DRIVER] ${note || 'Situasi darurat di lapangan'}`,
      incident_lat: lat,
      incident_lng: lng
    }).eq('id', orderId);
    showDopenToast('Sinyal SOS terkirim ke Posko Admin!');
    lastDriverOrdersSignature = '';
    loadDriverOrders();
  }

  const modal = document.getElementById('dopenCustomDialog');
  const box = document.getElementById('dopenCustomDialogBox');
  if (modal && box) {
    box.innerHTML = `
      <div class="w-12 h-12 rounded-2xl bg-slate-900 text-amber-300 border-2 border-amber-400 flex items-center justify-center mx-auto mb-3 font-black text-lg">${DOPEN_ICONS.shield}</div>
      <div class="font-extrabold text-base text-slate-900 mb-1">Aksi Cepat Darurat • ${orderCode}</div>
      <p class="text-xs text-slate-600 leading-relaxed mb-3">Lokasi GPS Anda sudah dikirim ke Posko Admin Dopen. Gunakan pintasan darurat di bawah bila perlu:</p>
      <div class="space-y-2 mb-3 text-xs">
        <a href="tel:${emergencyPhone}" class="block w-full bg-slate-900 text-amber-300 font-black py-3 rounded-2xl border-2 border-amber-400 shadow">Hubungi Layanan Darurat (${emergencyPhone})</a>
        <a href="https://wa.me/?text=${waMsg}" target="_blank" class="block w-full bg-dopen text-white font-extrabold py-3 rounded-2xl border border-amber-400 shadow">Bagikan Lokasi Live ke Kontak / Rekan (WA)</a>
      </div>
      <button id="btnCloseSosModal" class="w-full bg-slate-200 text-slate-700 font-bold py-2.5 rounded-2xl text-xs">Tutup</button>
    `;
    modal.classList.remove('hidden');
    document.getElementById('btnCloseSosModal').onclick = () => modal.classList.add('hidden');
  }
}

async function openDriverIncidentClaim(orderId, claimType) {
  const st = window.DOPEN_STATE;
  const zone = st.activeZone || {};

  if (claimType === 'fictitious_order' && zone.fictitious_order_comp_enabled === false) {
    return showDopenAlert('Fitur Belum Aktif', 'Kompensasi order fiktif sedang dinonaktifkan oleh Super Admin untuk wilayah ini.');
  }
  if (claimType === 'tire_puncture' && zone.tire_repair_aid_enabled === false) {
    return showDopenAlert('Fitur Belum Aktif', 'Bantuan biaya ban bocor / kerusakan motor sedang dinonaktifkan oleh Super Admin untuk wilayah ini.');
  }

  const title = claimType === 'fictitious_order'
    ? 'Klaim Order Fiktif / Pemesan Menghilang'
    : 'Klaim Ban Bocor / Kerusakan Motor Saat Antar';
  const placeholder = claimType === 'fictitious_order'
    ? 'cth: Sudah tiba di titik antar 10 porsi, WA/telp tidak aktif...'
    : 'cth: Ban belakang bocor di jalur pengantaran, butuh bantuan tambal/service...';

  const note = await showDopenPrompt(title, placeholder);
  if (!note) return;

  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.capture = 'environment';
  input.onchange = async () => {
    if (!input.files[0]) {
      return showDopenToast('Wajib mengambil foto bukti langsung dari kamera!', 'error');
    }
    showDopenToast('Mengunggah foto bukti & koordinat GPS...');
    const photoBase64 = await compressProductImage(input.files[0], 520);
    const lat = st.pickupCoords?.lat || 0;
    const lng = st.pickupCoords?.lng || 0;

    await window.sb.from('orders').update({
      incident_type: claimType,
      incident_note: `[${new Date().toLocaleTimeString('id-ID')}] ${note} (GPS: ${lat.toFixed(5)}, ${lng.toFixed(5)})`,
      incident_photo_url: photoBase64,
      incident_lat: lat,
      incident_lng: lng,
      incident_status: 'pending_review',
      status: 'disputed'
    }).eq('id', orderId);

    await showDopenAlert(
      'Klaim Terkirim untuk Validasi Admin',
      'Foto bukti, waktu, dan koordinat GPS Anda telah dikirim ke Admin Kota/Super Admin untuk divalidasi.'
    );
    lastDriverOrdersSignature = '';
    loadDriverOrders();
  };
  input.click();
}

function skipDispatchedOrder(orderId) {
  lastDriverOrdersSignature = '';
  showDopenToast('Orderan dilewati. Antrean diperbarui.');
  loadDriverOrders();
}

async function driverCancelActiveOrder(orderId) {
  const reason = await showDopenPrompt('Alasan Pembatalan Tugas', 'cth: Ban bocor, macet parah, alamat tidak terjangkau...');
  if (reason === null) return;
  await window.sb.from('orders').update({ status: 'cancelled', cancel_reason: `Dibatalkan Driver: ${reason || 'Kendala operasional'}` }).eq('id', orderId);
  showDopenToast('Tugas dibatalkan.');
  lastDriverOrdersSignature = '';
  loadDriverOrders();
}

async function acceptOrder(orderId) {
  const st = window.DOPEN_STATE;
  const { data: updated, error } = await window.sb.from('orders').update({ driver_id: st.user.id, status: 'accepted' }).eq('id', orderId).eq('status', 'searching').select().single();
  if (error || !updated) return showDopenToast('Orderan sudah diambil mitra lain atau dibatalkan.', 'error');
  await window.sb.from('driver_locations').update({ queue_entered_at: new Date().toISOString() }).eq('driver_id', st.user.id);
  showDopenToast('Orderan diterima! Menuju lokasi jemput.');
  driverActiveTab = 'my_jobs'; driverTripSubTab = 'active';
  renderDriverHome();
}

async function updateOrderStatus(orderId, newStatus) {
  const st = window.DOPEN_STATE;
  const { data: ord } = await window.sb.from('orders').select('*').eq('id', orderId).single();
  if (!ord) return;
  if (newStatus === 'completed' && (ord.service_type === 'kurir_barang' || ord.service_type === 'isi_galon') && !ord.proof_photo_url) {
    return showDopenToast('Wajib unggah foto bukti serah-terima sebelum menyelesaikan order!', 'error');
  }
  await window.sb.from('orders').update({ status: newStatus }).eq('id', orderId);
  if (newStatus === 'completed') {
    const netAdd = Number(ord.driver_net_income) || 0;
    const feeDeduct = Number(ord.platform_fee) || 0;
    const currentWallet = Number(st.profile.wallet_balance) || 0;
    const newWallet = ord.payment_method === 'wallet_qr' ? Math.max(0, currentWallet + netAdd) : Math.max(0, currentWallet - feeDeduct);
    await window.sb.from('profiles').update({ total_trips: (Number(st.profile.total_trips) || 0) + 1, wallet_balance: newWallet }).eq('id', st.user.id);
    await window.sb.from('wallet_transactions').insert([{ user_id: st.user.id, order_id: ord.id, type: ord.payment_method === 'wallet_qr' ? 'order_credit' : 'commission_fee', amount: ord.payment_method === 'wallet_qr' ? netAdd : -feeDeduct, balance_after: newWallet, notes: ord.payment_method === 'wallet_qr' ? `Pendapatan Bersih Order ${ord.order_code} (Saldo QR)` : `Potongan Komisi Admin Order ${ord.order_code}` }]);
    await refreshProfile();
  }
  lastDriverOrdersSignature = '';
  loadDriverOrders();
}

function openProofUpload(orderId) {
  selectedOrderIdForProof = orderId;
  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'image/*'; input.capture = 'environment';
  input.onchange = async () => {
    if (!input.files[0]) return;
    showDopenToast('Mengunggah foto bukti...');
    const compressedBase64 = await compressProductImage(input.files[0], 480);
    await window.sb.from('orders').update({ proof_photo_url: compressedBase64 }).eq('id', selectedOrderIdForProof);
    showDopenToast('Foto bukti serah-terima tersimpan!');
    lastDriverOrdersSignature = '';
    loadDriverOrders();
  };
  input.click();
}

async function reportOrderDispute(orderId) {
  const note = await showDopenPrompt('Laporan Kendala ke Posko', 'Jelaskan kendala di lapangan...');
  if (!note) return;
  await window.sb.from('orders').update({ status: 'disputed', sos_alert: true, incident_note: note }).eq('id', orderId);
  showDopenAlert('Laporan Terkirim', 'Laporan kendala dikirim ke Posko Admin Dopen.');
  lastDriverOrdersSignature = '';
  loadDriverOrders();
}

async function requestDriverTopup() {
  const st = window.DOPEN_STATE;
  const amount = Number(document.getElementById('topupAmount').value);
  const method = document.getElementById('topupMethod').value;
  const fileEl = document.getElementById('topupProofInput');
  if (!amount || amount < 20000) return showDopenToast('Minimal top-up deposit Rp 20.000.', 'error');
  let proofDataUrl = null;
  if (fileEl && fileEl.files[0]) proofDataUrl = await compressProductImage(fileEl.files[0], 480);
  await window.sb.from('withdrawals').insert([{ driver_id: st.user.id, amount, bank_info: `[TOP-UP] ${method}`, request_type: 'topup', proof_url: proofDataUrl, status: 'pending' }]);
  showDopenToast('Pengajuan Top-Up deposit dikirim ke Admin!');
  renderWalletOrPromoTab();
}

async function requestDriverWithdraw() {
  const st = window.DOPEN_STATE;
  const amount = Number(document.getElementById('wdAmount').value);
  const bank = document.getElementById('wdBank').value.trim();
  if (!amount || amount < 20000) return showDopenToast('Minimal penarikan Rp 20.000.', 'error');
  if (amount > Number(st.profile.wallet_balance)) return showDopenToast('Saldo tidak mencukupi.', 'error');
  if (!bank) return showDopenToast('Isi info bank / e-wallet.', 'error');
  await window.sb.from('withdrawals').insert([{ driver_id: st.user.id, amount, bank_info: bank, request_type: 'withdraw', status: 'pending' }]);
  showDopenToast('Pengajuan penarikan saldo dikirim ke Admin!');
  renderWalletOrPromoTab();
}
