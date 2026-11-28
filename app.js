// app.js - Dopen Full Operational (Suara Dering Order, Validasi Komisi & Withdraw)
let isRegisterMode = false;
let gpsInterval = null;
let wakeLock = null;
let knownOrderIds = new Set();

const DOPEN_ICONS = {
  motor: `<svg class="w-6 h-6 mx-auto" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/></svg>`,
  mobil: `<svg class="w-6 h-6 mx-auto" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/></svg>`,
  barang: `<svg class="w-6 h-6 mx-auto" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>`,
  navHome: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>`,
  navHistory: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/></svg>`,
  navWallet: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/></svg>`,
  navProfile: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  qris: `<svg class="w-5 h-5 inline mr-1 -mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3"/><path d="M21 21v.01"/><path d="M12 7v3a2 2 0 0 1-2 2H7"/><path d="M3 12h.01"/><path d="M12 3h.01"/><path d="M12 16v.01"/><path d="M16 12h1"/><path d="M21 12v.01"/><path d="M12 21v-1"/></svg>`,
  bell: `<svg class="w-4 h-4 inline mr-1 -mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`,
  star: `<svg class="w-3.5 h-3.5 inline -mt-0.5" viewBox="0 0 24 24" fill="#1264D8" stroke="#1264D8" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`
};

// =========================================================================
// MESIN DERING NOTIFIKASI ORDER MASUK (WEB AUDIO API + GETAR HP)
// =========================================================================
function playDopenRingtone() {
  try {
    if (navigator.vibrate) navigator.vibrate([300, 150, 300, 150, 400]);
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [587.33, 783.99, 987.77, 1174.66]; // Nada D5 - G5 - B5 - D6 (Cerah & Jelas)
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.14);
      gain.gain.setValueAtTime(0.25, ctx.currentTime + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.14 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.14);
      osc.stop(ctx.currentTime + idx * 0.14 + 0.36);
    });
  } catch (e) {}
}

function toggleDesktopSidebar() {
  const sidebar = document.getElementById('desktopSidebar');
  if (sidebar) {
    sidebar.classList.toggle('lg:flex');
    sidebar.classList.toggle('lg:hidden');
    if (window.dopenMap) setTimeout(() => window.dopenMap.invalidateSize(), 200);
  }
}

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
    const walletEl = document.getElementById('userWalletDisplay');
    walletEl.className = 'text-dopen font-bold';
    walletEl.innerText = 'Rp ' + Number(profile.wallet_balance).toLocaleString('id-ID');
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
  document.getElementById('btnToggleDesktopNav').classList.remove('hidden');

  const { data: zones } = await window.sb.from('service_zones').select('*').eq('is_active', true).order('created_at', { ascending: true });
  if (zones && zones.length > 0) {
    st.allZones = zones;
    st.activeZone = zones[0];
  }

  await refreshProfile();
  renderNavigation();
  switchTab('home');
  subscribeRealtime();
}

// =========================================================================
// NAVIGASI RESPONSIF
// =========================================================================
function renderNavigation() {
  const role = window.DOPEN_STATE.profile?.role || 'customer';
  const nav = document.getElementById('bottomNav');
  const desktopNav = document.getElementById('desktopNavItems');

  const menus = role === 'driver' ? [
    { id: 'home', icon: DOPEN_ICONS.navHome, label: 'Radar' },
    { id: 'history', icon: DOPEN_ICONS.navHistory, label: 'Riwayat' },
    { id: 'wallet', icon: DOPEN_ICONS.navWallet, label: 'Dompet' },
    { id: 'profile', icon: DOPEN_ICONS.navProfile, label: 'Akun' }
  ] : role === 'admin' ? [
    { id: 'home', icon: DOPEN_ICONS.navHome, label: 'Pantau Live' },
    { id: 'history', icon: DOPEN_ICONS.navHistory, label: 'Semua Order' },
    { id: 'wallet', icon: DOPEN_ICONS.navWallet, label: 'Mitra & Pencairan' },
    { id: 'profile', icon: DOPEN_ICONS.navProfile, label: 'Wilayah & Promo' }
  ] : [
    { id: 'home', icon: DOPEN_ICONS.navHome, label: 'Pesan' },
    { id: 'history', icon: DOPEN_ICONS.navHistory, label: 'Aktivitas' },
    { id: 'wallet', icon: DOPEN_ICONS.navWallet, label: 'Promo' },
    { id: 'profile', icon: DOPEN_ICONS.navProfile, label: 'Akun' }
  ];

  nav.innerHTML = menus.map(m => `
    <button onclick="switchTab('${m.id}')" id="nav-${m.id}" class="flex-1 py-2.5 flex flex-col items-center justify-center text-xs transition text-slate-400">
      <div class="mb-0.5">${m.icon}</div>
      <span class="font-semibold text-[11px]">${m.label}</span>
    </button>
  `).join('');

  if (desktopNav) {
    desktopNav.innerHTML = menus.map(m => `
      <button onclick="switchTab('${m.id}')" id="dnav-${m.id}" class="w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-xs font-semibold transition text-slate-600 hover:bg-slate-50">
        ${m.icon}
        <span>${m.label}</span>
      </button>
    `).join('');
  }
}

function switchTab(tabId) {
  const st = window.DOPEN_STATE;
  st.currentTab = tabId;
  const isDesktop = window.innerWidth >= 1024;

  ['home', 'history', 'wallet', 'profile'].forEach(id => {
    const el = document.getElementById(`nav-${id}`);
    if (el) {
      el.classList.toggle('text-dopen', id === tabId);
      el.classList.toggle('text-slate-400', id !== tabId);
    }
    const del = document.getElementById(`dnav-${id}`);
    if (del) {
      del.classList.toggle('bg-blue-50', id === tabId);
      del.classList.toggle('text-dopen', id === tabId);
      del.classList.toggle('text-slate-600', id !== tabId);
    }
  });

  const mapWrapper = document.getElementById('mapWrapper');
  if (tabId === 'home' || isDesktop) {
    mapWrapper.classList.remove('hidden');
    initDopenMap();
  } else {
    mapWrapper.classList.add('hidden');
  }

  if (tabId === 'home') renderHomeTab();
  if (tabId === 'history') renderHistoryTab();
  if (tabId === 'wallet') renderWalletOrPromoTab();
  if (tabId === 'profile') renderProfileTab();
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
      } else if (st.profile.role === 'driver') {
        // Bunyikan dering jika ada orderan baru masuk dan driver sedang ONLINE
        if (payload.eventType === 'INSERT' && payload.new.status === 'searching' && st.isDriverOnline) {
          playDopenRingtone();
        }
        if (st.currentTab === 'home') loadDriverOrders();
      } else if (st.profile.role === 'admin' && st.currentTab === 'home') {
        renderAdminHome();
      }
    }).subscribe();
}

function formatWaLink(phone, text) {
  if (!phone) return null;
  let clean = phone.replace(/\D/g, '');
  if (clean.startsWith('0')) clean = '62' + clean.slice(1);
  return `https://wa.me/${clean}?text=${encodeURIComponent(text)}`;
}

// =========================================================================
// TAB 1: HOME (CUSTOMER, DRIVER, ADMIN)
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

function changeCustomerZone(zoneId) {
  const st = window.DOPEN_STATE;
  const found = (st.allZones || []).find(z => z.id === zoneId);
  if (found) {
    st.activeZone = found;
    document.getElementById('headerZoneBadge').innerText = found.zone_name;
    st.pickupCoords = { lat: Number(found.center_lat), lng: Number(found.center_lng) };
    if (dopenMap) {
      dopenMap.setView([st.pickupCoords.lat, st.pickupCoords.lng], 14);
      pickupMarker.setLatLng([st.pickupCoords.lat, st.pickupCoords.lng]);
    }
    if (st.dropoffCoords) calculateRouteAndFare();
  }
}

function renderCustomerForm() {
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');
  const zoneOptions = (st.allZones || []).map(z =>
    `<option value="${z.id}" ${st.activeZone?.id === z.id ? 'selected' : ''}>${z.zone_name}</option>`
  ).join('');

  panel.innerHTML = `
    <div class="flex justify-between items-center mb-3">
      <h3 class="font-bold text-sm text-slate-800">Mau Dopen (Antar) ke mana?</h3>
      <select onchange="changeCustomerZone(this.value)" class="text-[11px] bg-blue-50 text-dopen px-2.5 py-1 rounded-full font-bold border border-blue-100 focus:outline-none">
        ${zoneOptions || '<option>Kota Kupang</option>'}
      </select>
    </div>

    <div class="grid grid-cols-3 gap-2 mb-3">
      <button onclick="selectService('ojek_motor')" class="p-2.5 rounded-xl text-center border-2 transition ${st.selectedService === 'ojek_motor' ? 'border-dopen bg-blue-50 text-dopen' : 'border-slate-200 bg-white text-slate-500'}">
        ${DOPEN_ICONS.motor}
        <div class="text-[11px] font-bold mt-1">Dopen Motor</div>
      </button>
      <button onclick="selectService('mobil')" class="p-2.5 rounded-xl text-center border-2 transition ${st.selectedService === 'mobil' ? 'border-dopen bg-blue-50 text-dopen' : 'border-slate-200 bg-white text-slate-500'}">
        ${DOPEN_ICONS.mobil}
        <div class="text-[11px] font-bold mt-1">Dopen Mobil</div>
      </button>
      <button onclick="selectService('kurir_barang')" class="p-2.5 rounded-xl text-center border-2 transition ${st.selectedService === 'kurir_barang' ? 'border-dopen bg-blue-50 text-dopen' : 'border-slate-200 bg-white text-slate-500'}">
        ${DOPEN_ICONS.barang}
        <div class="text-[11px] font-bold mt-1">Kirim Barang</div>
      </button>
    </div>

    <div class="space-y-2 mb-3 relative">
      <div class="flex gap-2 items-center">
        <span class="w-6 h-6 rounded-full bg-dopen text-white text-[11px] font-extrabold flex items-center justify-center shrink-0">J</span>
        <input id="pickupText" oninput="searchLocation(this.value, 'pickup')" type="text" placeholder="Ketik lokasi jemput..." class="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-dopen" />
        <button onclick="mapClickMode='pickup'; alert('Klik titik jemput baru di peta!');" class="text-[11px] bg-slate-100 text-slate-700 px-2.5 py-2 rounded-xl font-semibold shrink-0 hover:bg-slate-200">Peta</button>
      </div>
      <div class="flex gap-2 items-center">
        <span class="w-6 h-6 rounded-full bg-white text-dopen border-2 border-dopen text-[11px] font-extrabold flex items-center justify-center shrink-0">T</span>
        <input id="dropoffText" oninput="searchLocation(this.value, 'dropoff')" type="text" placeholder="Ketik tujuan (cth: Lippo Plaza, El Tari)..." class="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-dopen" />
        <button onclick="mapClickMode='dropoff'; alert('Klik titik tujuan di peta!');" class="text-[11px] bg-blue-50 text-dopen px-2.5 py-2 rounded-xl font-semibold shrink-0 hover:bg-blue-100">Peta</button>
      </div>
      <div id="addressSuggestions" class="hidden bg-white border border-slate-200 rounded-xl shadow-lg max-h-44 overflow-y-auto z-30"></div>
    </div>

    ${st.selectedService === 'kurir_barang' ? `
      <div class="bg-slate-50 border border-slate-200 p-2.5 rounded-xl mb-3 space-y-2">
        <p class="text-[11px] font-bold text-dopen">Detail Paket Barang</p>
        <input id="itemDescInput" type="text" placeholder="Jenis barang (cth: Dokumen, Makanan)" class="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs" />
        <div class="grid grid-cols-2 gap-2">
          <input id="recipientNameInput" type="text" placeholder="Nama Penerima" class="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs" />
          <input id="recipientPhoneInput" type="tel" placeholder="No. HP Penerima" class="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs" />
        </div>
      </div>
    ` : ''}

    <div id="fareSummaryBox" class="${st.distanceKm > 0 ? '' : 'hidden'} bg-slate-50 border border-slate-200 rounded-2xl p-3 mb-3 text-xs">
      <div class="flex justify-between mb-1"><span class="text-slate-500">Jarak Rute:</span><strong id="distDisplay" class="text-slate-800">${st.distanceKm} km</strong></div>
      <div class="flex justify-between mb-1"><span class="text-slate-500">Tarif Normal:</span><span id="grossFareDisplay" class="text-slate-700">Rp ${st.grossFare.toLocaleString('id-ID')}</span></div>
      <div class="flex justify-between text-dopen mb-2"><span>Diskon Promo:</span><span id="discountDisplay">- Rp ${st.discount.toLocaleString('id-ID')}</span></div>
      <div class="flex justify-between text-sm font-extrabold text-dopen border-t border-slate-200 pt-2"><span>Total Bayar:</span><span id="finalFareDisplay">Rp ${st.finalFare.toLocaleString('id-ID')}</span></div>

      <div class="flex gap-2 mt-2.5">
        <input id="promoInput" type="text" placeholder="Kode promo (DOPENKUPANG)" class="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs uppercase bg-white" />
        <button onclick="applyPromoCode()" class="bg-slate-800 text-white text-xs px-3 py-1.5 rounded-lg font-semibold">Pakai</button>
      </div>
      <p id="promoMsg" class="hidden"></p>

      <select id="paymentMethodSelect" class="w-full mt-2.5 px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white font-semibold text-slate-700">
        <option value="cash">Tunai (Bayar langsung ke Pengantar)</option>
        <option value="qris">QRIS / Pembayaran Digital</option>
      </select>
    </div>

    <button onclick="submitOrder()" class="w-full bg-dopen hover:bg-blue-700 text-white font-bold py-3 rounded-xl shadow-md text-sm transition">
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
    promoMsg.className = 'text-xs text-slate-500 mt-1';
    st.discount = 0; st.promoId = null;
  } else {
    st.discount = promo.discount_type === 'fixed' ? Number(promo.discount_value) : Math.min(Number(promo.max_discount), (st.grossFare * Number(promo.discount_value)) / 100);
    st.promoId = promo.id;
    promoMsg.innerText = `Hemat Rp ${st.discount.toLocaleString('id-ID')}!`;
    promoMsg.className = 'text-xs text-dopen font-semibold mt-1';
  }
  recalculateFare();
}

async function submitOrder() {
  const st = window.DOPEN_STATE;
  if (!st.dropoffCoords || st.distanceKm <= 0) return alert('Ketik atau klik titik tujuan di peta terlebih dahulu!');

  const commPct = st.activeZone ? Number(st.activeZone.commission_pct) : 15;
  const platformFee = Math.round((st.grossFare * commPct) / 100);
  const driverNetIncome = st.grossFare - platformFee;
  const payMethod = document.getElementById('paymentMethodSelect').value;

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
    payment_method: payMethod,
    payment_status: 'unpaid',
    status: 'searching'
  }]).select().single();

  if (error) alert('Gagal pesan: ' + error.message);
  else { st.activeOrder = data; renderCustomerActiveOrder(); }
}

async function renderCustomerActiveOrder() {
  const o = window.DOPEN_STATE.activeOrder;
  if (!o) return renderCustomerForm();

  let driverInfoHtml = '';
  if (o.driver_id) {
    const { data: drv } = await window.sb.from('profiles').select('full_name, phone, avg_rating').eq('id', o.driver_id).single();
    const { data: loc } = await window.sb.from('driver_locations').select('plate_number, vehicle_brand').eq('driver_id', o.driver_id).single();
    if (drv) {
      const waLink = formatWaLink(drv.phone, `Halo Kak ${drv.full_name}, saya penumpang Dopen (${o.order_code}).`);
      driverInfoHtml = `
        <div class="bg-white border border-slate-200 rounded-xl p-2.5 mt-2 flex justify-between items-center">
          <div>
            <div class="font-bold text-slate-800">${drv.full_name} (${DOPEN_ICONS.star} ${drv.avg_rating})</div>
            <div class="text-[11px] text-slate-500">${loc?.vehicle_brand || 'Mitra Dopen'} • <strong>${loc?.plate_number || '-'}</strong></div>
          </div>
          ${waLink ? `<a href="${waLink}" target="_blank" class="bg-dopen text-white px-3 py-1.5 rounded-lg text-[11px] font-bold">Chat WA</a>` : ''}
        </div>
      `;
    }
  }

  const labels = {
    searching: 'Mencari Mitra Pengantar terdekat...',
    accepted: 'Mitra Pengantar menuju lokasi jemput!',
    arrived_pickup: 'Mitra Pengantar sudah tiba di titik jemput!',
    on_trip: 'Dalam perjalanan menuju tujuan...',
    completed: 'Pengantaran Selesai!'
  };

  const qrisPayload = encodeURIComponent(`DOPEN-QRIS|${o.order_code}|RP${o.final_fare}`);
  const qrisImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&color=1264D8&bgcolor=FFFFFF&data=${qrisPayload}`;

  document.getElementById('rolePanel').innerHTML = `
    <div class="bg-blue-50 border border-blue-200 rounded-2xl p-4 mb-3">
      <div class="flex justify-between items-center mb-1">
        <span class="text-xs font-bold text-dopen">${o.order_code}</span>
        <span class="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-dopen text-white uppercase">${o.service_type.replace('_', ' ')}</span>
      </div>
      <p class="text-sm font-bold text-slate-800 mb-2">${labels[o.status] || o.status}</p>
      <div class="text-xs text-slate-600 space-y-1 border-t border-blue-200 pt-2">
        <div><strong>Jemput:</strong> ${o.pickup_address}</div>
        <div><strong>Tujuan:</strong> ${o.dropoff_address}</div>
        <div class="flex justify-between items-center pt-1">
          <span><strong>Total:</strong> <strong class="text-dopen">Rp ${Number(o.final_fare).toLocaleString('id-ID')}</strong> (${o.payment_method.toUpperCase()})</span>
          <span class="px-2 py-0.5 rounded text-[10px] font-bold ${o.payment_status === 'paid' ? 'bg-dopen text-white' : 'bg-white text-slate-600 border border-slate-200'}">
            ${o.payment_status === 'paid' ? 'LUNAS' : 'BELUM BAYAR'}
          </span>
        </div>
      </div>
      ${driverInfoHtml}
    </div>

    ${o.payment_method === 'qris' && o.payment_status !== 'paid' && o.status !== 'cancelled' ? `
      <div class="bg-white border-2 border-dopen rounded-2xl p-4 mb-3 text-center shadow-sm">
        <div class="text-xs font-extrabold text-dopen uppercase tracking-wider mb-1">${DOPEN_ICONS.qris} Scan QRIS Dopen</div>
        <p class="text-[11px] text-slate-500 mb-3">Pindai kode QR di bawah via M-Banking / E-Wallet</p>
        <img src="${qrisImageUrl}" alt="QRIS Dopen" class="w-40 h-40 mx-auto border border-slate-200 rounded-xl p-2 bg-white mb-2" />
        <div class="text-base font-extrabold text-slate-800 mb-3">Rp ${Number(o.final_fare).toLocaleString('id-ID')}</div>
        <button onclick="confirmQrisPayment('${o.id}')" class="w-full bg-dopen text-white font-bold py-2.5 rounded-xl text-xs shadow">
          Konfirmasi Sudah Bayar QRIS
        </button>
      </div>
    ` : ''}

    ${o.status === 'searching' ? `<button onclick="cancelOrder()" class="w-full bg-slate-200 text-slate-700 font-bold py-2.5 rounded-xl text-xs">Batalkan Pesanan</button>` : ''}

    ${o.status === 'completed' ? `
      <div class="bg-white border border-slate-200 rounded-2xl p-4 mb-3 text-xs">
        <div class="text-center border-b border-dashed border-slate-300 pb-2 mb-2">
          <div class="font-extrabold text-dopen text-sm">E-STRUK RESMI DOPEN</div>
          <div class="text-[10px] text-slate-400">${o.order_code} • ${new Date().toLocaleDateString('id-ID')}</div>
        </div>
        <div class="space-y-1 text-slate-600 mb-2">
          <div class="flex justify-between"><span>Jarak Tempuh</span><strong>${o.distance_km} km</strong></div>
          <div class="flex justify-between"><span>Tarif Dasar + Jarak</span><span>Rp ${Number(o.gross_fare).toLocaleString('id-ID')}</span></div>
          <div class="flex justify-between text-dopen"><span>Potongan Promo</span><span>- Rp ${Number(o.discount_amount).toLocaleString('id-ID')}</span></div>
          <div class="flex justify-between font-extrabold text-slate-800 border-t pt-1"><span>Total Dibayar (${o.payment_method.toUpperCase()})</span><span>Rp ${Number(o.final_fare).toLocaleString('id-ID')}</span></div>
        </div>
      </div>

      <div class="border border-slate-200 rounded-2xl p-3">
        <p class="text-xs font-bold text-slate-700 mb-2">Beri Rating Pengantar:</p>
        <div class="flex gap-2 mb-2">
          <select id="ratingScore" class="border border-slate-200 rounded-lg px-2 py-1 text-xs bg-white">
            <option value="5">5 Bintang - Sangat Baik</option>
            <option value="4">4 Bintang - Baik</option>
            <option value="3">3 Bintang - Cukup</option>
          </select>
          <input id="ratingComment" type="text" placeholder="Komentar singkat..." class="w-full border border-slate-200 rounded-lg px-2 py-1 text-xs" />
        </div>
        <button onclick="finishReview()" class="w-full bg-dopen text-white font-bold py-2.5 rounded-xl text-xs">Kirim Ulasan & Selesai</button>
      </div>
    ` : ''}
  `;
}

async function confirmQrisPayment(orderId) {
  const { data } = await window.sb.from('orders').update({ payment_status: 'paid' }).eq('id', orderId).select().single();
  if (data) {
    window.DOPEN_STATE.activeOrder = data;
    renderCustomerActiveOrder();
  }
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
    <div class="flex justify-between items-center mb-3 pb-3 border-b border-slate-200">
      <div>
        <h3 class="font-bold text-sm text-slate-800">Mitra Pengantar Dopen</h3>
        <p class="text-xs text-slate-500">${DOPEN_ICONS.star} ${st.profile.avg_rating} • ${st.profile.total_trips} Pengantaran</p>
      </div>
      <div class="flex items-center gap-1.5">
        <button onclick="playDopenRingtone()" title="Tes Suara Dering Order" class="px-2.5 py-2 rounded-full bg-slate-100 text-dopen text-xs font-bold border border-slate-200">
          ${DOPEN_ICONS.bell} Tes
        </button>
        <button onclick="toggleDriverOnline()" class="px-3.5 py-2 rounded-full font-bold text-xs shadow transition ${st.isDriverOnline ? 'bg-dopen text-white' : 'bg-slate-200 text-slate-600'}">
          ${st.isDriverOnline ? 'ONLINE' : 'OFFLINE'}
        </button>
      </div>
    </div>

    <div class="grid grid-cols-3 gap-2 mb-3 bg-slate-50 p-2 rounded-xl border border-slate-200">
      <select id="drvVehicleType" class="px-2 py-1.5 border border-slate-200 rounded-lg text-xs bg-white font-medium text-slate-700">
        <option value="motor" ${loc?.vehicle_type === 'motor' ? 'selected' : ''}>Motor</option>
        <option value="mobil" ${loc?.vehicle_type === 'mobil' ? 'selected' : ''}>Mobil</option>
      </select>
      <input id="drvBrand" type="text" value="${loc?.vehicle_brand || ''}" placeholder="Merk" class="px-2 py-1.5 border border-slate-200 rounded-lg text-xs bg-white" />
      <input id="drvPlate" type="text" value="${loc?.plate_number || 'DH 1234 AA'}" placeholder="Plat" class="px-2 py-1.5 border border-slate-200 rounded-lg text-xs bg-white uppercase" />
    </div>

    <div id="driverOrdersList" class="space-y-2"></div>
  `;

  if (st.isDriverOnline) startDriverGPS();
  loadDriverOrders();
}

async function toggleDriverOnline() {
  const st = window.DOPEN_STATE;
  st.isDriverOnline = !st.isDriverOnline;
  if (st.isDriverOnline) playDopenRingtone();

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

  const { data: orders } = await window.sb.from('orders').select('*, customer:profiles!customer_id(full_name, phone)')
    .or(`driver_id.eq.${st.user.id},status.eq.searching`)
    .in('status', ['searching', 'accepted', 'arrived_pickup', 'on_trip'])
    .order('created_at', { ascending: false });

  if (!orders || orders.length === 0) {
    listEl.innerHTML = `<p class="text-xs text-slate-400 text-center py-4 bg-slate-50 rounded-xl">Belum ada orderan masuk.</p>`;
    return;
  }

  listEl.innerHTML = orders.map(o => {
    const waCust = formatWaLink(o.customer?.phone, `Halo Kak ${o.customer?.full_name || ''}, saya Mitra Dopen untuk order ${o.order_code}.`);
    return `
      <div class="border border-blue-200 bg-blue-50/70 rounded-xl p-3 text-xs">
        <div class="flex justify-between font-bold mb-1">
          <span class="text-dopen">${o.order_code} • ${o.service_type.replace('_', ' ').toUpperCase()}</span>
          <span class="text-slate-800">Rp ${Number(o.final_fare).toLocaleString('id-ID')} (${o.payment_method.toUpperCase()})</span>
        </div>
        <p class="text-slate-600"><strong>Jemput:</strong> ${o.pickup_address}</p>
        <p class="text-slate-600 mb-2"><strong>Tujuan:</strong> ${o.dropoff_address} (${o.distance_km} km)</p>
        <div class="flex justify-between items-center mb-2">
          <span class="px-2 py-0.5 rounded text-[10px] font-bold ${o.payment_status === 'paid' ? 'bg-dopen text-white' : 'bg-white text-slate-600 border border-slate-200'}">
            ${o.payment_status === 'paid' ? 'LUNAS (QRIS)' : 'TAGIH TUNAI'}
          </span>
          ${waCust ? `<a href="${waCust}" target="_blank" class="text-dopen font-bold underline">Chat Penumpang (WA)</a>` : ''}
        </div>
        ${o.status === 'searching' ? `<button onclick="driverUpdateOrder('${o.id}', 'accepted')" class="w-full bg-dopen text-white font-bold py-2 rounded-lg">Ambil Orderan</button>` : ''}
        ${o.status === 'accepted' ? `<button onclick="driverUpdateOrder('${o.id}', 'arrived_pickup')" class="w-full bg-slate-800 text-white font-bold py-2 rounded-lg">Tiba di Titik Jemput</button>` : ''}
        ${o.status === 'arrived_pickup' ? `<button onclick="driverUpdateOrder('${o.id}', 'on_trip')" class="w-full bg-dopen text-white font-bold py-2 rounded-lg">Mulai Antar</button>` : ''}
        ${o.status === 'on_trip' ? `<button onclick="driverUpdateOrder('${o.id}', 'completed')" class="w-full bg-slate-900 text-white font-bold py-2 rounded-lg">Selesai Antar</button>` : ''}
      </div>
    `;
  }).join('');
}

async function driverUpdateOrder(orderId, status) {
  const st = window.DOPEN_STATE;
  if (status === 'accepted' && Number(st.profile.wallet_balance) < 5000) {
    alert('Saldo dompet mitra minimal Rp 5.000 untuk menerima orderan (cadangan potongan komisi). Silakan isi saldo melalui Admin Dopen.');
    return;
  }

  const updates = { status };
  if (status === 'accepted') updates.driver_id = st.user.id;
  if (status === 'completed') {
    updates.completed_at = new Date().toISOString();
    updates.payment_status = 'paid';
  }
  await window.sb.from('orders').update(updates).eq('id', orderId);
  await refreshProfile();
  loadDriverOrders();
}

// =========================================================================
// ADMIN HOME & TAB LAINNYA (TERMASUK WITHDRAW / PENCAIRAN SALDO)
// =========================================================================
async function renderAdminHome() {
  const { data: orders } = await window.sb.from('orders').select('*');
  const { data: onlineDrivers } = await window.sb.from('driver_locations').select('*').eq('is_online', true);
  const completed = (orders || []).filter(o => o.status === 'completed');
  const omzet = completed.reduce((s, o) => s + Number(o.gross_fare), 0);
  const komisi = completed.reduce((s, o) => s + Number(o.platform_fee), 0);

  document.getElementById('rolePanel').innerHTML = `
    <h3 class="font-bold text-sm text-dopen mb-3">Ringkasan Operasional Dopen</h3>
    <div class="grid grid-cols-3 gap-2 text-center mb-3">
      <div class="bg-blue-50 p-2.5 rounded-xl border border-blue-100">
        <div class="text-[10px] text-slate-500">Omzet Selesai</div>
        <div class="font-extrabold text-xs text-dopen mt-0.5">Rp ${omzet.toLocaleString('id-ID')}</div>
      </div>
      <div class="bg-slate-100 p-2.5 rounded-xl border border-slate-200">
        <div class="text-[10px] text-slate-500">Komisi (15%)</div>
        <div class="font-extrabold text-xs text-slate-800 mt-0.5">Rp ${komisi.toLocaleString('id-ID')}</div>
      </div>
      <div class="bg-white p-2.5 rounded-xl border border-slate-200">
        <div class="text-[10px] text-slate-500">Mitra Online</div>
        <div class="font-extrabold text-xs text-dopen mt-0.5">${(onlineDrivers || []).length} Aktif</div>
      </div>
    </div>
    <p class="text-[11px] text-slate-500">Gunakan menu navigasi untuk memantau order, menyetujui pencairan saldo mitra, atau membuka wilayah kota/kabupaten baru.</p>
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
        <div class="p-3 bg-white border border-slate-200 rounded-xl text-xs shadow-sm">
          <div class="flex justify-between font-bold mb-1">
            <span class="text-dopen">${o.order_code}</span>
            <span class="uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px]">${o.status}</span>
          </div>
          <p class="text-slate-600">${o.pickup_address} → ${o.dropoff_address}</p>
          <p class="font-bold text-slate-800 mt-1">Rp ${Number(o.final_fare).toLocaleString('id-ID')} (${o.distance_km} km • ${o.payment_method.toUpperCase()})</p>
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

      <!-- Form Ajukan Tarik Saldo (Withdraw) -->
      <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3 mb-4 space-y-2 text-xs">
        <div class="font-bold text-slate-800">Tarik Saldo ke Rekening / E-Wallet</div>
        <input id="wdAmount" type="number" placeholder="Nominal penarikan (min. Rp 20.000)" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg" />
        <input id="wdBank" type="text" placeholder="Bank/E-Wallet & No. Rek (cth: Bank NTT 123456 a.n Budi)" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg" />
        <button onclick="requestDriverWithdraw()" class="w-full bg-slate-800 text-white font-bold py-2.5 rounded-xl">Ajukan Penarikan Saldo</button>
      </div>

      <h4 class="font-bold text-xs text-slate-600 uppercase mb-2">Mutasi Saldo Terakhir</h4>
      <div class="space-y-2">
        ${(txs || []).map(t => `
          <div class="p-2.5 border border-slate-200 rounded-xl flex justify-between items-center text-xs">
            <div>
              <div class="font-semibold text-slate-700">${t.notes || t.type}</div>
              <div class="text-[10px] text-slate-400">${new Date(t.created_at).toLocaleString('id-ID')}</div>
            </div>
            <span class="font-bold ${Number(t.amount) >= 0 ? 'text-dopen' : 'text-slate-600'}">
              ${Number(t.amount) >= 0 ? '+' : ''}Rp ${Number(t.amount).toLocaleString('id-ID')}
            </span>
          </div>
        `).join('') || '<p class="text-xs text-slate-400 text-center py-4">Belum ada mutasi saldo.</p>'}
      </div>
    `;
  } else {
    const { data: drivers } = await window.sb.from('profiles').select('*').eq('role', 'driver');
    const { data: pendingWd } = await window.sb.from('withdrawals').select('*, driver:profiles!driver_id(full_name, wallet_balance)').eq('status', 'pending');

    panel.innerHTML = `
      ${(pendingWd && pendingWd.length > 0) ? `
        <h3 class="font-bold text-sm text-dopen mb-2">Pengajuan Tarik Saldo Mitra</h3>
        <div class="space-y-2 mb-4">
          ${pendingWd.map(w => `
            <div class="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs">
              <div class="font-bold text-slate-800">${w.driver?.full_name} • Rp ${Number(w.amount).toLocaleString('id-ID')}</div>
              <div class="text-slate-600 mt-0.5 mb-2">Tujuan: ${w.bank_info}</div>
              <button onclick="approveWithdraw('${w.id}', '${w.driver_id}', ${w.amount}, ${w.driver?.wallet_balance})" class="w-full bg-dopen text-white font-bold py-1.5 rounded-lg">
                Setujui & Potong Saldo
              </button>
            </div>
          `).join('')}
        </div>
      ` : ''}

      <h3 class="font-bold text-base text-slate-800 mb-3">Mitra Driver: Verifikasi & Top-Up</h3>
      <div class="space-y-2">
        ${(drivers || []).map(d => `
          <div class="p-3 border border-slate-200 rounded-xl text-xs space-y-2">
            <div class="flex justify-between items-start">
              <div>
                <div class="font-bold text-slate-800">${d.full_name}</div>
                <div class="text-slate-500">HP: ${d.phone || '-'} • Saldo: <strong>Rp ${Number(d.wallet_balance).toLocaleString('id-ID')}</strong></div>
              </div>
              <span class="px-2 py-0.5 rounded text-[10px] font-bold ${d.is_verified ? 'bg-blue-50 text-dopen border border-blue-200' : 'bg-slate-100 text-slate-500'}">
                ${d.is_verified ? 'TERVERIFIKASI' : 'BELUM VERIFIKASI'}
              </span>
            </div>
            <div class="flex gap-2">
              <button onclick="toggleVerifyDriver('${d.id}', ${d.is_verified})" class="flex-1 bg-slate-100 text-slate-700 py-1.5 rounded-lg font-semibold">
                ${d.is_verified ? 'Cabut Verifikasi' : 'Verifikasi Mitra'}
              </button>
              <button onclick="topupDriver('${d.id}', ${d.wallet_balance})" class="flex-1 bg-dopen text-white py-1.5 rounded-lg font-bold">
                + Saldo Rp 50rb
              </button>
            </div>
          </div>
        `).join('') || '<p class="text-xs text-slate-400">Belum ada mitra driver terdaftar.</p>'}
      </div>
    `;
  }
}

async function requestDriverWithdraw() {
  const st = window.DOPEN_STATE;
  const amount = Number(document.getElementById('wdAmount').value);
  const bankInfo = document.getElementById('wdBank').value.trim();
  if (amount < 20000) return alert('Minimal penarikan Rp 20.000.');
  if (amount > Number(st.profile.wallet_balance)) return alert('Saldo dompet tidak mencukupi.');
  if (!bankInfo) return alert('Isi tujuan rekening bank / e-wallet Anda.');

  const { error } = await window.sb.from('withdrawals').insert([{
    driver_id: st.user.id, amount, bank_info: bankInfo, status: 'pending'
  }]);
  if (error) alert('Gagal mengajukan: ' + error.message);
  else { alert('Pengajuan tarik saldo terkirim ke Admin Dopen!'); renderWalletOrPromoTab(); }
}

async function approveWithdraw(wdId, driverId, amount, currentBal) {
  const newBal = Math.max(0, Number(currentBal) - Number(amount));
  await window.sb.from('withdrawals').update({ status: 'approved', processed_at: new Date().toISOString() }).eq('id', wdId);
  await window.sb.from('profiles').update({ wallet_balance: newBal }).eq('id', driverId);
  await window.sb.from('wallet_transactions').insert([{
    user_id: driverId, type: 'withdrawal', amount: -Number(amount), balance_after: newBal, notes: 'Pencairan saldo disetujui Admin'
  }]);
  alert('Penarikan saldo mitra disetujui dan saldo otomatis dipotong!');
  renderWalletOrPromoTab();
}

async function toggleVerifyDriver(id, currentStatus) {
  await window.sb.from('profiles').update({ is_verified: !currentStatus }).eq('id', id);
  renderWalletOrPromoTab();
}

async function topupDriver(id, bal) {
  const newBal = Number(bal) + 50000;
  await window.sb.from('profiles').update({ wallet_balance: newBal }).eq('id', id);
  await window.sb.from('wallet_transactions').insert([{ user_id: id, type: 'topup', amount: 50000, balance_after: newBal, notes: 'Top-up Admin' }]);
  alert('Saldo mitra berhasil ditambah Rp 50.000!');
  renderWalletOrPromoTab();
}

async function renderProfileTab() {
  const st = window.DOPEN_STATE;
  const p = st.profile;

  if (p.role !== 'admin') {
    document.getElementById('rolePanel').innerHTML = `
      <div class="text-center py-4">
        <div class="w-16 h-16 bg-dopen text-white text-2xl font-extrabold rounded-full flex items-center justify-center mx-auto mb-3">
          ${p.full_name.charAt(0).toUpperCase()}
        </div>
        <h3 class="font-bold text-lg text-slate-800">${p.full_name}</h3>
        <p class="text-xs text-slate-500 uppercase font-semibold mt-0.5">${p.role} • ${p.phone || 'No. HP belum diisi'}</p>
        <button onclick="logoutUser()" class="mt-6 w-full bg-slate-100 text-slate-700 font-bold py-3 rounded-xl border border-slate-200 text-xs hover:bg-slate-200">
          Keluar dari Akun Dopen
        </button>
      </div>
    `;
    return;
  }

  const { data: zones } = await window.sb.from('service_zones').select('*').order('created_at', { ascending: true });
  document.getElementById('rolePanel').innerHTML = `
    <h3 class="font-bold text-base text-dopen mb-3">Perluasan Wilayah & Tarif Dopen</h3>

    <div class="space-y-2 mb-4">
      ${(zones || []).map(z => `
        <div class="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs">
          <div class="font-bold text-slate-800">${z.zone_name} <span class="text-[10px] text-dopen ml-1">(Komisi ${z.commission_pct}%)</span></div>
          <div class="text-slate-500 mt-0.5">Motor: Rp ${Number(z.base_fare_bike).toLocaleString('id-ID')} + Rp ${Number(z.rate_per_km_bike).toLocaleString('id-ID')}/km • Mobil: Rp ${Number(z.base_fare_car).toLocaleString('id-ID')} + Rp ${Number(z.rate_per_km_car).toLocaleString('id-ID')}/km</div>
        </div>
      `).join('')}
    </div>

    <div class="bg-blue-50/70 border border-blue-200 rounded-2xl p-3 mb-4 space-y-2 text-xs">
      <div class="font-bold text-dopen">Buka Wilayah Layanan Baru</div>
      <input id="newZoneName" type="text" placeholder="Nama Kota/Kab (cth: Kabupaten Kupang, Soe, Larantuka)" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg" />
      <div class="grid grid-cols-2 gap-2">
        <input id="newZoneLat" type="number" step="any" placeholder="Latitude (cth: -10.15)" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg" />
        <input id="newZoneLng" type="number" step="any" placeholder="Longitude (cth: 123.85)" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg" />
      </div>
      <div class="grid grid-cols-2 gap-2">
        <input id="newRateBike" type="number" value="2500" placeholder="Tarif Motor/km" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg" />
        <input id="newRateCar" type="number" value="4500" placeholder="Tarif Mobil/km" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg" />
      </div>
      <button onclick="createNewZone()" class="w-full bg-dopen text-white font-bold py-2.5 rounded-xl">Simpan Wilayah Baru</button>
    </div>

    <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3 mb-4 space-y-2 text-xs">
      <div class="font-bold text-slate-800">Buat Kode Voucher Promo Baru</div>
      <div class="grid grid-cols-2 gap-2">
        <input id="newPromoCode" type="text" placeholder="Kode (cth: DOPENBARU)" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg uppercase" />
        <input id="newPromoVal" type="number" placeholder="Potongan Rp (cth: 5000)" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg" />
      </div>
      <button onclick="createNewPromo()" class="w-full bg-slate-800 text-white font-bold py-2.5 rounded-xl">Terbitkan Voucher Promo</button>
    </div>

    <button onclick="logoutUser()" class="w-full bg-slate-200 text-slate-700 font-bold py-2.5 rounded-xl text-xs">Keluar dari Akun Admin</button>
  `;
}

async function createNewZone() {
  const name = document.getElementById('newZoneName').value.trim();
  const lat = Number(document.getElementById('newZoneLat').value);
  const lng = Number(document.getElementById('newZoneLng').value);
  const rateBike = Number(document.getElementById('newRateBike').value) || 2500;
  const rateCar = Number(document.getElementById('newRateCar').value) || 4500;

  if (!name || !lat || !lng) return alert('Nama wilayah, Latitude, dan Longitude wajib diisi!');
  const { error } = await window.sb.from('service_zones').insert([{
    zone_name: name, center_lat: lat, center_lng: lng,
    rate_per_km_bike: rateBike, rate_per_km_car: rateCar, is_active: true
  }]);
  if (error) alert('Gagal menambah wilayah: ' + error.message);
  else { alert(`Wilayah ${name} resmi dibuka!`); renderProfileTab(); }
}

async function createNewPromo() {
  const code = document.getElementById('newPromoCode').value.trim().toUpperCase();
  const val = Number(document.getElementById('newPromoVal').value);
  if (!code || !val) return alert('Kode promo dan nominal potongan wajib diisi!');

  const exp = new Date();
  exp.setDate(exp.getDate() + 30);

  const { error } = await window.sb.from('promos').insert([{
    code, description: `Promo Dopen potongan Rp ${val.toLocaleString('id-ID')}`,
    discount_type: 'fixed', discount_value: val, max_discount: val, quota: 200,
    is_active: true, expired_at: exp.toISOString()
  }]);
  if (error) alert('Gagal buat promo: ' + error.message);
  else { alert(`Voucher ${code} aktif!`); document.getElementById('newPromoCode').value = ''; }
}

checkSession();
