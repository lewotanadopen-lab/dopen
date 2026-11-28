// app.js - Logika Utama, Navigasi Bawah & Peran (Customer, Driver, Admin)
let isRegisterMode = false;
let gpsInterval = null;
let wakeLock = null;

function toggleAuthMode() {
  isRegisterMode = !isRegisterMode;
  document.getElementById('registerFields').classList.toggle('hidden', !isRegisterMode);
  document.getElementById('authTitle').innerText = isRegisterMode ? 'Daftar Akun Dopen' : 'Selamat Datang di Dopen';
  document.getElementById('btnSubmitAuth').innerText = isRegisterMode ? 'Daftar Sekarang' : 'Masuk Sekarang';
  document.getElementById('toggleText').innerText = isRegisterMode ? 'Sudah punya akun?' : 'Belum punya akun?';
  document.getElementById('toggleBtn').innerText = isRegisterMode ? 'Masuk di sini' : 'Daftar di sini';
  document.getElementById('authMessage').classList.add('hidden');
}

async function handleAuth() {
  const email = document.getElementById('emailInput').value.trim();
  const password = document.getElementById('passwordInput').value.trim();
  const msgEl = document.getElementById('authMessage');
  const btn = document.getElementById('btnSubmitAuth');
  msgEl.classList.add('hidden');

  if (!email || !password) {
    msgEl.innerText = 'Email dan password wajib diisi.';
    msgEl.classList.remove('hidden');
    return;
  }

  btn.disabled = true;
  btn.innerText = 'Memproses...';

  try {
    if (isRegisterMode) {
      const fullName = document.getElementById('regName').value.trim();
      const phone = document.getElementById('regPhone').value.trim();
      const role = document.getElementById('regRole').value;
      if (!fullName) {
        msgEl.innerText = 'Nama lengkap wajib diisi.';
        msgEl.classList.remove('hidden');
        return;
      }
      const { data, error } = await window.sb.auth.signUp({
        email, password, options: { data: { full_name: fullName, role } }
      });
      if (error) {
        msgEl.innerText = 'Gagal daftar: ' + error.message;
        msgEl.classList.remove('hidden');
      } else {
        if (data.user && phone) await window.sb.from('profiles').update({ phone }).eq('id', data.user.id);
        await checkSession();
      }
    } else {
      const { error } = await window.sb.auth.signInWithPassword({ email, password });
      if (error) {
        msgEl.innerText = 'Login gagal: ' + error.message;
        msgEl.classList.remove('hidden');
      } else {
        await checkSession();
      }
    }
  } finally {
    btn.disabled = false;
    btn.innerText = isRegisterMode ? 'Daftar Sekarang' : 'Masuk Sekarang';
  }
}

async function logoutUser() {
  if (gpsInterval) clearInterval(gpsInterval);
  await window.sb.auth.signOut();
  location.reload();
}

async function refreshProfile() {
  const st = window.DOPEN_STATE;
  if (!st.user) return;
  const { data: profile } = await window.sb.from('profiles').select('*').eq('id', st.user.id).single();
  if (profile) {
    st.profile = profile;
    document.getElementById('userNameDisplay').innerText = profile.full_name;
    document.getElementById('userRoleBadge').innerText = profile.role;
    document.getElementById('userWalletDisplay').innerText = 'Rp ' + Number(profile.wallet_balance).toLocaleString('id-ID');
  }
}

async function checkSession() {
  const { data: { session } } = await window.sb.auth.getSession();
  if (!session) return;

  const st = window.DOPEN_STATE;
  st.user = session.user;

  document.getElementById('authSection').classList.add('hidden');
  document.getElementById('appSection').classList.remove('hidden');
  document.getElementById('bottomNav').classList.remove('hidden');

  const { data: zones } = await window.sb.from('service_zones').select('*').eq('is_active', true).limit(1);
  if (zones && zones.length > 0) st.activeZone = zones[0];

  await refreshProfile();
  renderBottomNav();
  switchTab('home');
  subscribeRealtime();
}

// =========================================================================
// NAVIGASI MENU BAWAH (BOTTOM NAVIGATION BAR ALA APLIKASI MOBILE)
// =========================================================================
function renderBottomNav() {
  const role = window.DOPEN_STATE.profile?.role || 'customer';
  const nav = document.getElementById('bottomNav');

  const menus = role === 'driver' ? [
    { id: 'home', icon: '🗺️', label: 'Radar' },
    { id: 'history', icon: '📋', label: 'Riwayat' },
    { id: 'wallet', icon: '💰', label: 'Dompet' },
    { id: 'profile', icon: '👤', label: 'Akun' }
  ] : role === 'admin' ? [
    { id: 'home', icon: '📊', label: 'Pantau' },
    { id: 'history', icon: '🧾', label: 'Order' },
    { id: 'wallet', icon: '💳', label: 'Mitra' },
    { id: 'profile', icon: '⚙️', label: 'Admin' }
  ] : [
    { id: 'home', icon: '🛵', label: 'Pesan' },
    { id: 'history', icon: '📜', label: 'Aktivitas' },
    { id: 'wallet', icon: '🎁', label: 'Promo' },
    { id: 'profile', icon: '👤', label: 'Akun' }
  ];

  nav.innerHTML = menus.map(m => `
    <button onclick="switchTab('${m.id}')" id="nav-${m.id}" class="flex-1 py-2 flex flex-col items-center justify-center text-xs transition text-slate-400">
      <span class="text-lg leading-none mb-1">${m.icon}</span>
      <span class="font-semibold text-[11px]">${m.label}</span>
    </button>
  `).join('');
}

function switchTab(tabId) {
  const st = window.DOPEN_STATE;
  st.currentTab = tabId;

  // Highlight tombol aktif di menu bawah
  ['home', 'history', 'wallet', 'profile'].forEach(id => {
    const el = document.getElementById(`nav-${id}`);
    if (el) {
      el.classList.toggle('text-dopen', id === tabId);
      el.classList.toggle('text-slate-400', id !== tabId);
    }
  });

  const mapWrapper = document.getElementById('mapWrapper');
  if (tabId === 'home') {
    mapWrapper.classList.remove('hidden');
    initDopenMap();
    renderHomeTab();
  } else {
    mapWrapper.classList.add('hidden');
    if (tabId === 'history') renderHistoryTab();
    if (tabId === 'wallet') renderWalletOrPromoTab();
    if (tabId === 'profile') renderProfileTab();
  }
}

function subscribeRealtime() {
  const st = window.DOPEN_STATE;
  window.sb.channel('live-drivers')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'driver_locations' }, payload => {
      if (payload.new) renderDriverPin(payload.new);
    }).subscribe();

  window.sb.channel('live-orders')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, async payload => {
      if (!st.profile) return;
      if (st.profile.role === 'customer' && st.activeOrder && payload.new.id === st.activeOrder.id) {
        st.activeOrder = payload.new;
        if (st.activeOrder.status === 'completed') await refreshProfile();
        if (st.currentTab === 'home') renderCustomerActiveOrder();
      } else if (st.profile.role === 'driver' && st.currentTab === 'home') {
        loadDriverOrders();
      }
    }).subscribe();
}

// =========================================================================
// TAB 1: HOME (BERBEDA UNTUK CUSTOMER, DRIVER & ADMIN)
// =========================================================================
async function renderHomeTab() {
  const st = window.DOPEN_STATE;
  if (st.profile.role === 'customer') {
    const { data: ongoing } = await window.sb.from('orders')
      .select('*').eq('customer_id', st.user.id)
      .in('status', ['searching', 'accepted', 'arrived_pickup', 'on_trip'])
      .order('created_at', { ascending: false }).limit(1);

    if (ongoing && ongoing.length > 0) {
      st.activeOrder = ongoing[0];
      renderCustomerActiveOrder();
    } else {
      renderCustomerForm();
    }
  } else if (st.profile.role === 'driver') {
    renderDriverHome();
  } else if (st.profile.role === 'admin') {
    renderAdminHome();
  }
}

function selectService(type) {
  window.DOPEN_STATE.selectedService = type;
  renderCustomerForm();
  if (window.DOPEN_STATE.dropoffCoords) calculateRouteAndFare();
}

function renderCustomerForm() {
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');
  panel.innerHTML = `
    <div class="flex justify-between items-center mb-3">
      <h3 class="font-bold text-sm text-slate-800">Mau Dopen (Antar) ke mana?</h3>
      <span class="text-[11px] bg-blue-50 text-dopen px-2.5 py-0.5 rounded-full font-semibold">📍 ${st.activeZone?.zone_name || 'Kupang'}</span>
    </div>

    <div class="grid grid-cols-3 gap-2 mb-3">
      <button onclick="selectService('ojek_motor')" class="p-2 rounded-xl text-center border-2 ${st.selectedService === 'ojek_motor' ? 'border-dopen bg-blue-50' : 'border-slate-200'}">
        <div class="text-lg">🏍️</div>
        <div class="text-[11px] font-bold ${st.selectedService === 'ojek_motor' ? 'text-dopen' : 'text-slate-700'}">Dopen Motor</div>
      </button>
      <button onclick="selectService('mobil')" class="p-2 rounded-xl text-center border-2 ${st.selectedService === 'mobil' ? 'border-dopen bg-blue-50' : 'border-slate-200'}">
        <div class="text-lg">🚗</div>
        <div class="text-[11px] font-bold ${st.selectedService === 'mobil' ? 'text-dopen' : 'text-slate-700'}">Dopen Mobil</div>
      </button>
      <button onclick="selectService('kurir_barang')" class="p-2 rounded-xl text-center border-2 ${st.selectedService === 'kurir_barang' ? 'border-dopen bg-blue-50' : 'border-slate-200'}">
        <div class="text-lg">📦</div>
        <div class="text-[11px] font-bold ${st.selectedService === 'kurir_barang' ? 'text-dopen' : 'text-slate-700'}">Kirim Barang</div>
      </button>
    </div>

    <div class="space-y-2 mb-3 relative">
      <div class="flex gap-2 items-center">
        <span class="w-6 h-6 rounded-full bg-dopen text-white text-xs font-bold flex items-center justify-center shrink-0">J</span>
        <input id="pickupText" oninput="searchLocation(this.value, 'pickup')" type="text" placeholder="Ketik lokasi jemput..." class="w-full px-3 py-2 border rounded-xl text-xs focus:outline-none focus:border-dopen" />
        <button onclick="mapClickMode='pickup'; alert('Klik titik jemput baru di peta!');" class="text-[11px] bg-slate-100 px-2.5 py-2 rounded-xl font-semibold shrink-0">Peta</button>
      </div>
      <div class="flex gap-2 items-center">
        <span class="w-6 h-6 rounded-full bg-rose-600 text-white text-xs font-bold flex items-center justify-center shrink-0">T</span>
        <input id="dropoffText" oninput="searchLocation(this.value, 'dropoff')" type="text" placeholder="Ketik tujuan (cth: Lippo Plaza, El Tari)..." class="w-full px-3 py-2 border rounded-xl text-xs focus:outline-none focus:border-dopen" />
        <button onclick="mapClickMode='dropoff'; alert('Klik titik tujuan di peta!');" class="text-[11px] bg-rose-50 text-rose-600 px-2.5 py-2 rounded-xl font-semibold shrink-0">Peta</button>
      </div>
      <div id="addressSuggestions" class="hidden bg-white border border-slate-200 rounded-xl shadow-lg max-h-44 overflow-y-auto z-30"></div>
    </div>

    ${st.selectedService === 'kurir_barang' ? `
      <div class="bg-amber-50 border border-amber-200 p-2.5 rounded-xl mb-3 space-y-2">
        <input id="itemDescInput" type="text" placeholder="Jenis barang (cth: Dokumen, Makanan)" class="w-full px-3 py-1.5 bg-white border rounded-lg text-xs" />
        <div class="grid grid-cols-2 gap-2">
          <input id="recipientNameInput" type="text" placeholder="Nama Penerima" class="w-full px-3 py-1.5 bg-white border rounded-lg text-xs" />
          <input id="recipientPhoneInput" type="tel" placeholder="No. HP Penerima" class="w-full px-3 py-1.5 bg-white border rounded-lg text-xs" />
        </div>
      </div>
    ` : ''}

    <div id="fareSummaryBox" class="${st.distanceKm > 0 ? '' : 'hidden'} bg-slate-50 border rounded-2xl p-3 mb-3 text-xs">
      <div class="flex justify-between mb-1"><span class="text-slate-500">Jarak Rute:</span><strong id="distDisplay">${st.distanceKm} km</strong></div>
      <div class="flex justify-between mb-1"><span class="text-slate-500">Tarif Normal:</span><span id="grossFareDisplay">Rp ${st.grossFare.toLocaleString('id-ID')}</span></div>
      <div class="flex justify-between text-emerald-600 mb-2"><span>Diskon Promo:</span><span id="discountDisplay">- Rp ${st.discount.toLocaleString('id-ID')}</span></div>
      <div class="flex justify-between text-sm font-extrabold text-dopen border-t pt-2"><span>Total Bayar:</span><span id="finalFareDisplay">Rp ${st.finalFare.toLocaleString('id-ID')}</span></div>

      <div class="flex gap-2 mt-2.5">
        <input id="promoInput" type="text" placeholder="Kode promo (DOPENKUPANG)" class="w-full px-3 py-1.5 border rounded-lg text-xs uppercase bg-white" />
        <button onclick="applyPromoCode()" class="bg-slate-800 text-white text-xs px-3 py-1.5 rounded-lg font-semibold">Pakai</button>
      </div>
      <p id="promoMsg" class="hidden"></p>

      <select id="paymentMethodSelect" class="w-full mt-2.5 px-3 py-2 border rounded-xl text-xs bg-white font-semibold">
        <option value="cash">💵 Tunai (Bayar ke Pengantar)</option>
        <option value="qris">📱 QRIS / Saldo Digital</option>
      </select>
    </div>

    <button onclick="submitOrder()" class="w-full bg-dopen hover:bg-blue-700 text-white font-bold py-3 rounded-xl shadow-md text-sm">
      Pesan Dopen Sekarang
    </button>
  `;
  syncAddressInputs();
}

async function applyPromoCode() {
  const st = window.DOPEN_STATE;
  const code = document.getElementById('promoInput').value.trim().toUpperCase();
  const promoMsg = document.getElementById('promoMsg');
  if (!code) return;

  const { data: promo, error } = await window.sb.from('promos').select('*').eq('code', code).eq('is_active', true).single();
  if (error || !promo) {
    promoMsg.innerText = 'Kode promo tidak valid.';
    promoMsg.className = 'text-xs text-red-600 mt-1';
    st.discount = 0; st.promoId = null;
  } else {
    st.discount = promo.discount_type === 'fixed' ? Number(promo.discount_value) : Math.min(Number(promo.max_discount), (st.grossFare * Number(promo.discount_value)) / 100);
    st.promoId = promo.id;
    promoMsg.innerText = `Hemat Rp ${st.discount.toLocaleString('id-ID')}!`;
    promoMsg.className = 'text-xs text-emerald-600 font-semibold mt-1';
  }
  recalculateFare();
}

async function submitOrder() {
  const st = window.DOPEN_STATE;
  if (!st.dropoffCoords || st.distanceKm <= 0) return alert('Klik titik tujuan di peta terlebih dahulu!');

  const commPct = st.activeZone ? Number(st.activeZone.commission_pct) : 15;
  const platformFee = Math.round((st.grossFare * commPct) / 100);
  const driverNetIncome = st.grossFare - platformFee;

  const { data, error } = await window.sb.from('orders').insert([{
    order_code: 'DPN-' + Date.now().toString().slice(-6),
    customer_id: st.user.id,
    zone_id: st.activeZone.id,
    service_type: st.selectedService,
    pickup_address: document.getElementById('pickupText').value.trim() || 'Titik Jemput',
    pickup_lat: st.pickupCoords.lat,
    pickup_lng: st.pickupCoords.lng,
    dropoff_address: document.getElementById('dropoffText').value.trim() || 'Titik Tujuan',
    dropoff_lat: st.dropoffCoords.lat,
    dropoff_lng: st.dropoffCoords.lng,
    item_description: st.selectedService === 'kurir_barang' ? (document.getElementById('itemDescInput')?.value || '') : null,
    recipient_name: st.selectedService === 'kurir_barang' ? (document.getElementById('recipientNameInput')?.value || '') : null,
    recipient_phone: st.selectedService === 'kurir_barang' ? (document.getElementById('recipientPhoneInput')?.value || '') : null,
    distance_km: st.distanceKm,
    gross_fare: st.grossFare,
    promo_id: st.promoId,
    discount_amount: st.discount,
    final_fare: st.finalFare,
    platform_fee: platformFee,
    driver_net_income: driverNetIncome,
    payment_method: document.getElementById('paymentMethodSelect').value,
    status: 'searching'
  }]).select().single();

  if (error) alert('Gagal pesan: ' + error.message);
  else { st.activeOrder = data; renderCustomerActiveOrder(); }
}

function renderCustomerActiveOrder() {
  const o = window.DOPEN_STATE.activeOrder;
  if (!o) return renderCustomerForm();
  const labels = {
    searching: '🔍 Mencari Mitra Pengantar terdekat...',
    accepted: '🏍️ Mitra Pengantar menuju lokasi jemput!',
    arrived_pickup: '📍 Mitra Pengantar sudah di titik jemput!',
    on_trip: '🚀 Dalam perjalanan menuju tujuan...',
    completed: '✅ Pengantaran Selesai!'
  };

  document.getElementById('rolePanel').innerHTML = `
    <div class="bg-blue-50 border border-blue-200 rounded-2xl p-4 mb-3">
      <div class="flex justify-between items-center mb-1">
        <span class="text-xs font-bold text-dopen">${o.order_code}</span>
        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-dopen text-white uppercase">${o.service_type.replace('_', ' ')}</span>
      </div>
      <p class="text-sm font-bold text-slate-800 mb-2">${labels[o.status] || o.status}</p>
      <div class="text-xs text-slate-600 space-y-1 border-t border-blue-200 pt-2">
        <div><strong>Jemput:</strong> ${o.pickup_address}</div>
        <div><strong>Tujuan:</strong> ${o.dropoff_address}</div>
        <div><strong>Total:</strong> <strong class="text-dopen">Rp ${Number(o.final_fare).toLocaleString('id-ID')}</strong> (${o.payment_method.toUpperCase()})</div>
      </div>
    </div>
    ${o.status === 'searching' ? `<button onclick="cancelOrder()" class="w-full bg-rose-100 text-rose-700 font-bold py-2.5 rounded-xl text-xs">Batalkan Pesanan</button>` : ''}
    ${o.status === 'completed' ? `
      <div class="border rounded-2xl p-3">
        <p class="text-xs font-bold mb-2">Beri Rating Pengantar:</p>
        <div class="flex gap-2 mb-2">
          <select id="ratingScore" class="border rounded-lg px-2 py-1 text-xs">
            <option value="5">⭐⭐⭐⭐⭐ (5)</option>
            <option value="4">⭐⭐⭐⭐ (4)</option>
            <option value="3">⭐⭐⭐ (3)</option>
          </select>
          <input id="ratingComment" type="text" placeholder="Komentar singkat..." class="w-full border rounded-lg px-2 py-1 text-xs" />
        </div>
        <button onclick="finishReview()" class="w-full bg-dopen text-white font-bold py-2 rounded-xl text-xs">Kirim Ulasan & Selesai</button>
      </div>
    ` : ''}
  `;
}

async function cancelOrder() {
  const st = window.DOPEN_STATE;
  await window.sb.from('orders').update({ status: 'cancelled' }).eq('id', st.activeOrder.id);
  st.activeOrder = null;
  renderCustomerForm();
}

async function finishReview() {
  const st = window.DOPEN_STATE;
  if (st.activeOrder?.driver_id) {
    await window.sb.from('reviews').insert([{
      order_id: st.activeOrder.id, reviewer_id: st.user.id, target_id: st.activeOrder.driver_id,
      rating: Number(document.getElementById('ratingScore').value),
      comment: document.getElementById('ratingComment').value.trim()
    }]);
  }
  st.activeOrder = null; st.dropoffCoords = null; st.distanceKm = 0; st.discount = 0;
  resetMapRoute();
  renderCustomerForm();
}

// =========================================================================
// DRIVER HOME
// =========================================================================
async function renderDriverHome() {
  const st = window.DOPEN_STATE;
  const { data: loc } = await window.sb.from('driver_locations').select('*').eq('driver_id', st.user.id).single();
  st.isDriverOnline = loc ? loc.is_online : false;

  document.getElementById('rolePanel').innerHTML = `
    <div class="flex justify-between items-center mb-3 pb-3 border-b">
      <div>
        <h3 class="font-bold text-sm text-slate-800">Mitra Pengantar Dopen</h3>
        <p class="text-xs text-slate-500">⭐ ${st.profile.avg_rating} • ${st.profile.total_trips} Pengantaran</p>
      </div>
      <button onclick="toggleDriverOnline()" class="px-3.5 py-2 rounded-full font-bold text-xs shadow ${st.isDriverOnline ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'}">
        ${st.isDriverOnline ? '🟢 ONLINE' : '⚪ OFFLINE'}
      </button>
    </div>

    <div class="grid grid-cols-3 gap-2 mb-3 bg-slate-50 p-2 rounded-xl border">
      <select id="drvVehicleType" class="px-2 py-1.5 border rounded-lg text-xs bg-white">
        <option value="motor" ${loc?.vehicle_type === 'motor' ? 'selected' : ''}>🏍️ Motor</option>
        <option value="mobil" ${loc?.vehicle_type === 'mobil' ? 'selected' : ''}>🚗 Mobil</option>
      </select>
      <input id="drvBrand" type="text" value="${loc?.vehicle_brand || ''}" placeholder="Merk" class="px-2 py-1.5 border rounded-lg text-xs bg-white" />
      <input id="drvPlate" type="text" value="${loc?.plate_number || 'DH 1234 AA'}" placeholder="Plat" class="px-2 py-1.5 border rounded-lg text-xs bg-white uppercase" />
    </div>

    <div id="driverOrdersList" class="space-y-2"></div>
  `;

  if (st.isDriverOnline) startDriverGPS();
  loadDriverOrders();
}

async function toggleDriverOnline() {
  const st = window.DOPEN_STATE;
  st.isDriverOnline = !st.isDriverOnline;
  await window.sb.from('driver_locations').upsert({
    driver_id: st.user.id,
    vehicle_type: document.getElementById('drvVehicleType').value,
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
    listEl.innerHTML = `<p class="text-xs text-slate-400 text-center py-4 bg-slate-50 rounded-xl">Belum ada orderan masuk.</p>`;
    return;
  }

  listEl.innerHTML = orders.map(o => `
    <div class="border border-blue-200 bg-blue-50/70 rounded-xl p-3 text-xs">
      <div class="flex justify-between font-bold mb-1">
        <span class="text-dopen">${o.order_code} • ${o.service_type.replace('_', ' ').toUpperCase()}</span>
        <span class="text-emerald-700">Rp ${Number(o.final_fare).toLocaleString('id-ID')}</span>
      </div>
      <p><strong>Jemput:</strong> ${o.pickup_address}</p>
      <p class="mb-2"><strong>Tujuan:</strong> ${o.dropoff_address} (${o.distance_km} km)</p>
      ${o.status === 'searching' ? `<button onclick="driverUpdateOrder('${o.id}', 'accepted')" class="w-full bg-dopen text-white font-bold py-2 rounded-lg">Ambil Orderan</button>` : ''}
      ${o.status === 'accepted' ? `<button onclick="driverUpdateOrder('${o.id}', 'arrived_pickup')" class="w-full bg-amber-500 text-white font-bold py-2 rounded-lg">Tiba di Titik Jemput</button>` : ''}
      ${o.status === 'arrived_pickup' ? `<button onclick="driverUpdateOrder('${o.id}', 'on_trip')" class="w-full bg-indigo-600 text-white font-bold py-2 rounded-lg">Mulai Antar</button>` : ''}
      ${o.status === 'on_trip' ? `<button onclick="driverUpdateOrder('${o.id}', 'completed')" class="w-full bg-emerald-600 text-white font-bold py-2 rounded-lg">✅ Selesai Antar</button>` : ''}
    </div>
  `).join('');
}

async function driverUpdateOrder(orderId, status) {
  const updates = { status };
  if (status === 'accepted') updates.driver_id = window.DOPEN_STATE.user.id;
  if (status === 'completed') updates.completed_at = new Date().toISOString();
  await window.sb.from('orders').update(updates).eq('id', orderId);
  await refreshProfile();
  loadDriverOrders();
}

// =========================================================================
// ADMIN HOME & TAB LAINNYA (RIWAYAT, DOMPET/PROMO, AKUN)
// =========================================================================
async function renderAdminHome() {
  const { data: orders } = await window.sb.from('orders').select('*');
  const completed = (orders || []).filter(o => o.status === 'completed');
  const omzet = completed.reduce((s, o) => s + Number(o.gross_fare), 0);
  const komisi = completed.reduce((s, o) => s + Number(o.platform_fee), 0);

  document.getElementById('rolePanel').innerHTML = `
    <h3 class="font-bold text-sm text-dopen mb-3">Ringkasan Operasional Dopen</h3>
    <div class="grid grid-cols-2 gap-2 text-center">
      <div class="bg-blue-50 p-3 rounded-xl border border-blue-100">
        <div class="text-[11px] text-slate-500">Total Transaksi Selesai</div>
        <div class="font-extrabold text-base text-dopen">Rp ${omzet.toLocaleString('id-ID')}</div>
      </div>
      <div class="bg-emerald-50 p-3 rounded-xl border border-emerald-100">
        <div class="text-[11px] text-slate-500">Pendapatan Komisi</div>
        <div class="font-extrabold text-base text-emerald-700">Rp ${komisi.toLocaleString('id-ID')}</div>
      </div>
    </div>
  `;
}

async function renderHistoryTab() {
  const st = window.DOPEN_STATE;
  let query = window.sb.from('orders').select('*').order('created_at', { ascending: false }).limit(20);
  if (st.profile.role === 'customer') query = query.eq('customer_id', st.user.id);
  if (st.profile.role === 'driver') query = query.eq('driver_id', st.user.id);

  const { data: orders } = await query;
  document.getElementById('rolePanel').innerHTML = `
    <h3 class="font-bold text-base text-slate-800 mb-3">Riwayat Perjalanan & Pengiriman</h3>
    <div class="space-y-2">
      ${(orders || []).map(o => `
        <div class="p-3 bg-white border rounded-xl text-xs shadow-sm">
          <div class="flex justify-between font-bold mb-1">
            <span class="text-dopen">${o.order_code}</span>
            <span class="uppercase px-2 py-0.5 rounded bg-slate-100 text-[10px]">${o.status}</span>
          </div>
          <p class="text-slate-600">${o.pickup_address} → ${o.dropoff_address}</p>
          <p class="font-bold text-slate-800 mt-1">Rp ${Number(o.final_fare).toLocaleString('id-ID')} (${o.distance_km} km)</p>
        </div>
      `).join('') || '<p class="text-xs text-slate-400 text-center py-6">Belum ada riwayat transaksi.</p>'}
    </div>
  `;
}

async function renderWalletOrPromoTab() {
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');

  if (st.profile.role === 'customer') {
    const { data: promos } = await window.sb.from('promos').select('*').eq('is_active', true);
    panel.innerHTML = `
      <h3 class="font-bold text-base text-slate-800 mb-3">Voucher Promo Dopen</h3>
      <div class="space-y-2">
        ${(promos || []).map(p => `
          <div class="p-3 bg-blue-50 border border-blue-200 rounded-xl">
            <div class="font-extrabold text-dopen text-sm">${p.code}</div>
            <p class="text-xs text-slate-600 mt-0.5">${p.description}</p>
          </div>
        `).join('') || '<p class="text-xs text-slate-400">Belum ada promo aktif.</p>'}
      </div>
    `;
  } else if (st.profile.role === 'driver') {
    const { data: txs } = await window.sb.from('wallet_transactions').select('*').eq('user_id', st.user.id).order('created_at', { ascending: false }).limit(15);
    panel.innerHTML = `
      <div class="bg-dopen text-white p-4 rounded-2xl mb-4">
        <div class="text-xs text-blue-100">Saldo Dompet Mitra</div>
        <div class="text-2xl font-extrabold mt-1">Rp ${Number(st.profile.wallet_balance).toLocaleString('id-ID')}</div>
      </div>
      <h4 class="font-bold text-xs text-slate-600 uppercase mb-2">Mutasi Saldo Terakhir</h4>
      <div class="space-y-2">
        ${(txs || []).map(t => `
          <div class="p-2.5 border rounded-xl flex justify-between items-center text-xs">
            <div>
              <div class="font-semibold">${t.notes || t.type}</div>
              <div class="text-[10px] text-slate-400">${new Date(t.created_at).toLocaleString('id-ID')}</div>
            </div>
            <span class="font-bold ${Number(t.amount) >= 0 ? 'text-emerald-600' : 'text-rose-600'}">
              ${Number(t.amount) >= 0 ? '+' : ''}Rp ${Number(t.amount).toLocaleString('id-ID')}
            </span>
          </div>
        `).join('') || '<p class="text-xs text-slate-400 text-center py-4">Belum ada mutasi saldo.</p>'}
      </div>
    `;
  } else {
    const { data: drivers } = await window.sb.from('profiles').select('*').eq('role', 'driver');
    panel.innerHTML = `
      <h3 class="font-bold text-base text-slate-800 mb-3">Kelola Saldo Mitra Driver</h3>
      <div class="space-y-2">
        ${(drivers || []).map(d => `
          <div class="p-3 border rounded-xl flex justify-between items-center text-xs">
            <div>
              <div class="font-bold">${d.full_name}</div>
              <div class="text-slate-500">Saldo: Rp ${Number(d.wallet_balance).toLocaleString('id-ID')}</div>
            </div>
            <button onclick="topupDriver('${d.id}', ${d.wallet_balance})" class="bg-dopen text-white px-3 py-1.5 rounded-lg font-bold">+ Rp 50rb</button>
          </div>
        `).join('')}
      </div>
    `;
  }
}

async function topupDriver(id, bal) {
  const newBal = Number(bal) + 50000;
  await window.sb.from('profiles').update({ wallet_balance: newBal }).eq('id', id);
  await window.sb.from('wallet_transactions').insert([{ user_id: id, type: 'topup', amount: 50000, balance_after: newBal, notes: 'Top-up Admin' }]);
  alert('Saldo mitra berhasil ditambah Rp 50.000!');
  renderWalletOrPromoTab();
}

function renderProfileTab() {
  const p = window.DOPEN_STATE.profile;
  document.getElementById('rolePanel').innerHTML = `
    <div class="text-center py-4">
      <div class="w-16 h-16 bg-dopen text-white text-2xl font-extrabold rounded-full flex items-center justify-center mx-auto mb-3">
        ${p.full_name.charAt(0).toUpperCase()}
      </div>
      <h3 class="font-bold text-lg text-slate-800">${p.full_name}</h3>
      <p class="text-xs text-slate-500 uppercase font-semibold mt-0.5">${p.role} • ${p.phone || 'No. HP belum diisi'}</p>
      <button onclick="logoutUser()" class="mt-6 w-full bg-rose-50 text-rose-600 font-bold py-3 rounded-xl border border-rose-200 text-xs">
        Keluar dari Akun Dopen
      </button>
    </div>
  `;
}

checkSession();
