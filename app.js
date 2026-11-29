// app.js - Dopen v1.3 (Sistem Jempol Kepuasan, Lencana Keunggulan & Tier Mitra - Tanpa Bintang)
let isRegisterMode = false;
let gpsInterval = null;
let wakeLock = null;
let selectedMerchant = null;
let selectedShopCategory = 'Semua';
let productSearchQuery = '';
let foodCart = {};
let marketSubTab = 'etalase';
let gallonQty = 1;
let gallonDepotMode = 'nearest';
let selectedPraiseStatus = 'puas';
let selectedBadges = [];

const DOPEN_ICONS = {
  motor: `<svg class="w-5 h-5 mx-auto" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/></svg>`,
  mobil: `<svg class="w-5 h-5 mx-auto" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/></svg>`,
  barang: `<svg class="w-5 h-5 mx-auto" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>`,
  pasar: `<svg class="w-5 h-5 mx-auto" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/><path d="M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7"/></svg>`,
  galon: `<svg class="w-5 h-5 mx-auto" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 2h6"/><path d="M10 2v3l-3 3v12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V8l-3-3V2"/><path d="M7 13h10"/></svg>`,
  camera: `<svg class="w-4 h-4 inline mr-1 -mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>`,
  shield: `<svg class="w-4 h-4 inline mr-1 -mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
  share: `<svg class="w-4 h-4 inline mr-1 -mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>`,
  thumbUp: `<svg class="w-4 h-4 inline mr-1 -mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2h0a3.13 3.13 0 0 1 3 3.88Z"/></svg>`,
  thumbDown: `<svg class="w-4 h-4 inline mr-1 -mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 14V2"/><path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22h0a3.13 3.13 0 0 1-3-3.88Z"/></svg>`,
  navHome: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>`,
  navHistory: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/></svg>`,
  navWallet: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/></svg>`,
  navProfile: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  qris: `<svg class="w-5 h-5 inline mr-1 -mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3"/><path d="M21 21v.01"/><path d="M12 7v3a2 2 0 0 1-2 2H7"/><path d="M3 12h.01"/><path d="M12 3h.01"/><path d="M12 16v.01"/><path d="M16 12h1"/><path d="M21 12v.01"/><path d="M12 21v-1"/></svg>`,
  bell: `<svg class="w-4 h-4 inline mr-1 -mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`
};

function getDriverTierBadge(trips, ratingScore) {
  const t = Number(trips) || 0;
  const pct = Math.min(100, Math.round((Number(ratingScore || 5) / 5) * 100));
  let tierName = 'Mitra Baru';
  if (t >= 50 && pct >= 90) tierName = 'Mitra Jawara Kupang';
  else if (t >= 10 && pct >= 80) tierName = 'Mitra Andalan';
  return { tierName, pct };
}

function compressProductImage(file) {
  return new Promise((resolve) => {
    if (!file) return resolve(null);
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxWidth = 420;
        const scale = Math.min(1, maxWidth / img.width);
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function playDopenRingtone() {
  try {
    if (navigator.vibrate) navigator.vibrate([300, 150, 300, 150, 400]);
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [587.33, 783.99, 987.77, 1174.66];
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
    const roleLabel = profile.role === 'merchant' ? 'MITRA PASAR / UMKM' : profile.role;
    document.getElementById('userRoleBadge').innerText = roleLabel;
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

function renderNavigation() {
  const role = window.DOPEN_STATE.profile?.role || 'customer';
  const nav = document.getElementById('bottomNav');
  const desktopNav = document.getElementById('desktopNavItems');

  const menus = role === 'driver' ? [
    { id: 'home', icon: DOPEN_ICONS.navHome, label: 'Radar' },
    { id: 'history', icon: DOPEN_ICONS.navHistory, label: 'Riwayat' },
    { id: 'wallet', icon: DOPEN_ICONS.navWallet, label: 'Dompet' },
    { id: 'profile', icon: DOPEN_ICONS.navProfile, label: 'Akun & SOP' }
  ] : role === 'merchant' ? [
    { id: 'home', icon: DOPEN_ICONS.pasar, label: 'Pesanan' },
    { id: 'history', icon: DOPEN_ICONS.navHistory, label: 'Dagangan' },
    { id: 'wallet', icon: DOPEN_ICONS.navWallet, label: 'Lapak Saya' },
    { id: 'profile', icon: DOPEN_ICONS.navProfile, label: 'Akun & SOP' }
  ] : role === 'admin' ? [
    { id: 'home', icon: DOPEN_ICONS.navHome, label: 'Pantau Live' },
    { id: 'history', icon: DOPEN_ICONS.navHistory, label: 'Audit & Order' },
    { id: 'wallet', icon: DOPEN_ICONS.navWallet, label: 'Dopen Kit & Mitra' },
    { id: 'profile', icon: DOPEN_ICONS.navProfile, label: 'Wilayah & Promo' }
  ] : [
    { id: 'home', icon: DOPEN_ICONS.navHome, label: 'Pesan' },
    { id: 'history', icon: DOPEN_ICONS.navHistory, label: 'Aktivitas' },
    { id: 'wallet', icon: DOPEN_ICONS.navWallet, label: 'Promo' },
    { id: 'profile', icon: DOPEN_ICONS.navProfile, label: 'Akun & Aman' }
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
        if (payload.eventType === 'INSERT' && payload.new.status === 'searching' && st.isDriverOnline) playDopenRingtone();
        if (st.currentTab === 'home') loadDriverOrders();
      } else if (st.profile.role === 'merchant') {
        if (payload.eventType === 'INSERT' && payload.new.service_type === 'dopen_food') playDopenRingtone();
        if (st.currentTab === 'home') renderMerchantOrders();
      } else if (st.profile.role === 'admin' && st.currentTab === 'home') {
        renderAdminHome();
      }
    }).subscribe();
}

// =========================================================================
// TAB 1: HOME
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
  } else if (st.profile.role === 'merchant') {
    renderMerchantOrders();
  } else if (st.profile.role === 'admin') {
    renderAdminHome();
  }
}

function selectService(type) {
  window.DOPEN_STATE.selectedService = type;
  selectedMerchant = null;
  productSearchQuery = '';
  foodCart = {};
  renderCustomerForm();
  if ((type === 'ojek_motor' || type === 'mobil' || type === 'kurir_barang') && window.DOPEN_STATE.dropoffCoords) {
    calculateRouteAndFare();
  }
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

async function renderCustomerForm() {
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');
  const zoneOptions = (st.allZones || []).map(z =>
    `<option value="${z.id}" ${st.activeZone?.id === z.id ? 'selected' : ''}>${z.zone_name}</option>`
  ).join('');

  panel.innerHTML = `
    <div class="flex justify-between items-center mb-3">
      <h3 class="font-bold text-sm text-slate-800">Layanan Dopen</h3>
      <select onchange="changeCustomerZone(this.value)" class="text-[11px] bg-blue-50 text-dopen px-2.5 py-1 rounded-full font-bold border border-blue-100 focus:outline-none">
        ${zoneOptions || '<option>Kota Kupang</option>'}
      </select>
    </div>

    <div class="grid grid-cols-5 gap-1 mb-3">
      <button onclick="selectService('ojek_motor')" class="p-1.5 rounded-xl text-center border-2 transition ${st.selectedService === 'ojek_motor' ? 'border-dopen bg-blue-50 text-dopen' : 'border-slate-200 bg-white text-slate-500'}">
        ${DOPEN_ICONS.motor}
        <div class="text-[9px] font-bold mt-1">Motor</div>
      </button>
      <button onclick="selectService('mobil')" class="p-1.5 rounded-xl text-center border-2 transition ${st.selectedService === 'mobil' ? 'border-dopen bg-blue-50 text-dopen' : 'border-slate-200 bg-white text-slate-500'}">
        ${DOPEN_ICONS.mobil}
        <div class="text-[9px] font-bold mt-1">Mobil</div>
      </button>
      <button onclick="selectService('kurir_barang')" class="p-1.5 rounded-xl text-center border-2 transition ${st.selectedService === 'kurir_barang' ? 'border-dopen bg-blue-50 text-dopen' : 'border-slate-200 bg-white text-slate-500'}">
        ${DOPEN_ICONS.barang}
        <div class="text-[9px] font-bold mt-1">Kurir</div>
      </button>
      <button onclick="selectService('dopen_food')" class="p-1.5 rounded-xl text-center border-2 transition ${st.selectedService === 'dopen_food' ? 'border-dopen bg-blue-50 text-dopen' : 'border-slate-200 bg-white text-slate-500'}">
        ${DOPEN_ICONS.pasar}
        <div class="text-[9px] font-bold mt-1">Pasar</div>
      </button>
      <button onclick="selectService('isi_galon')" class="p-1.5 rounded-xl text-center border-2 transition ${st.selectedService === 'isi_galon' ? 'border-dopen bg-blue-50 text-dopen' : 'border-slate-200 bg-white text-slate-500'}">
        ${DOPEN_ICONS.galon}
        <div class="text-[9px] font-bold mt-1">Galon PP</div>
      </button>
    </div>

    <div id="serviceDynamicArea"></div>
  `;

  if (st.selectedService === 'dopen_food') await renderDopenPasarCatalog();
  else if (st.selectedService === 'isi_galon') renderDopenGalonForm();
  else renderTransportAndCourierArea();
}

function updateGallonQty(delta) {
  gallonQty = Math.min(3, Math.max(1, gallonQty + delta));
  renderDopenGalonForm();
}

function renderDopenGalonForm() {
  const st = window.DOPEN_STATE;
  const area = document.getElementById('serviceDynamicArea');
  const basePpDelivery = Math.max(10000, Number(st.activeZone?.min_fare_bike || 8000) + 2000);
  const extraCarryFee = (gallonQty - 1) * 2500;
  const totalDeliveryFee = basePpDelivery + extraCarryFee;
  const refillEstimate = gallonQty * 6000;
  const grandTotal = totalDeliveryFee + refillEstimate;

  area.innerHTML = `
    <div class="bg-blue-50/70 border border-blue-200 rounded-2xl p-3 mb-3 text-xs space-y-3">
      <div>
        <div class="font-bold text-dopen">Isi Ulang Air Galon (Pulang-Pergi)</div>
        <div class="text-[11px] text-slate-600">Ambil galon kosong → Isi di depot → Antar kembali</div>
      </div>

      <div class="bg-white p-2.5 rounded-xl border border-slate-200 flex justify-between items-center">
        <div>
          <div class="font-bold text-slate-800">Jumlah Galon Kosong</div>
          <div class="text-[10px] text-slate-500">Maks. 3 galon per pengantaran</div>
        </div>
        <div class="flex items-center gap-3">
          <button onclick="updateGallonQty(-1)" class="w-7 h-7 rounded-lg bg-slate-200 font-extrabold text-slate-700">-</button>
          <span class="font-extrabold text-sm text-dopen">${gallonQty}</span>
          <button onclick="updateGallonQty(1)" class="w-7 h-7 rounded-lg bg-dopen text-white font-extrabold">+</button>
        </div>
      </div>

      <div class="space-y-1.5">
        <label class="block font-bold text-slate-700">Pilihan Depot Air Isi Ulang:</label>
        <div class="grid grid-cols-2 gap-1.5">
          <button onclick="gallonDepotMode='nearest'; renderDopenGalonForm();" class="py-2 px-2 rounded-xl border font-bold text-[11px] ${gallonDepotMode === 'nearest' ? 'bg-dopen text-white border-dopen' : 'bg-white text-slate-600 border-slate-200'}">
            Depot Terdekat
          </button>
          <button onclick="gallonDepotMode='custom'; renderDopenGalonForm();" class="py-2 px-2 rounded-xl border font-bold text-[11px] ${gallonDepotMode === 'custom' ? 'bg-dopen text-white border-dopen' : 'bg-white text-slate-600 border-slate-200'}">
            Depot Langganan
          </button>
        </div>
        ${gallonDepotMode === 'custom' ? `<input id="customDepotInput" type="text" placeholder="Ketik nama & alamat depot langganan..." class="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl mt-1" />` : ''}
      </div>

      <div>
        <label class="block font-bold text-slate-700 mb-1">Alamat Rumah Jemput & Antar Kembali:</label>
        <input id="gallonHomeAddr" type="text" value="Rumah Saya (${st.pickupCoords.lat.toFixed(4)}, ${st.pickupCoords.lng.toFixed(4)})" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl" />
      </div>
    </div>

    <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3 mb-3 text-xs space-y-1">
      <div class="flex justify-between"><span class="text-slate-500">Ongkir Pulang-Pergi (${gallonQty} galon):</span><strong>Rp ${totalDeliveryFee.toLocaleString('id-ID')}</strong></div>
      <div class="flex justify-between"><span class="text-slate-500">Est. Isi Ulang Air (${gallonQty} x Rp 6.000):</span><strong>Rp ${refillEstimate.toLocaleString('id-ID')}</strong></div>
      <div class="flex justify-between text-sm font-extrabold text-dopen border-t border-slate-200 pt-1.5"><span>Total Bayar:</span><span>Rp ${grandTotal.toLocaleString('id-ID')}</span></div>

      <select id="paymentMethodSelect" class="w-full mt-2 px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white font-semibold text-slate-700">
        <option value="cash">Tunai (Serahkan saat driver ambil galon kosong)</option>
        <option value="qris">QRIS Dopen</option>
      </select>
    </div>

    <button onclick="submitGallonOrder(${totalDeliveryFee}, ${refillEstimate})" class="w-full bg-dopen hover:bg-blue-700 text-white font-bold py-3 rounded-xl shadow-md text-sm">
      Pesan Dopen Galon Sekarang
    </button>
  `;
}

async function submitGallonOrder(deliveryFee, refillEstimate) {
  const st = window.DOPEN_STATE;
  const homeAddr = document.getElementById('gallonHomeAddr').value.trim();
  const depotName = gallonDepotMode === 'custom'
    ? (document.getElementById('customDepotInput')?.value.trim() || 'Depot Air Langganan')
    : 'Depot Air Isi Ulang Higienis Terdekat';

  const commPct = st.activeZone ? Number(st.activeZone.commission_pct) : 15;
  const platformFee = Math.round((deliveryFee * commPct) / 100);
  const driverNetIncome = deliveryFee - platformFee;
  const grandTotal = deliveryFee + refillEstimate;

  const { data, error } = await window.sb.from('orders').insert([{
    order_code: 'DPN-G' + Date.now().toString().slice(-5),
    customer_id: st.user.id,
    zone_id: st.activeZone.id,
    service_type: 'isi_galon',
    gallon_count: gallonQty,
    pickup_address: `${homeAddr} (Jemput ${gallonQty} Galon Kosong)`,
    pickup_lat: st.pickupCoords.lat,
    pickup_lng: st.pickupCoords.lng,
    dropoff_address: `${depotName} → Kembali ke ${homeAddr}`,
    dropoff_lat: st.pickupCoords.lat,
    dropoff_lng: st.pickupCoords.lng,
    item_description: `Isi Ulang ${gallonQty} Galon PP di ${depotName} (Est. Isi Air: Rp ${refillEstimate.toLocaleString('id-ID')})`,
    distance_km: 2.0,
    shopping_budget: refillEstimate,
    gross_fare: deliveryFee,
    final_fare: grandTotal,
    platform_fee: platformFee,
    driver_net_income: driverNetIncome,
    payment_method: document.getElementById('paymentMethodSelect').value,
    payment_status: 'unpaid',
    status: 'searching'
  }]).select().single();

  if (error) alert('Gagal pesan galon: ' + error.message);
  else { st.activeOrder = data; renderCustomerActiveOrder(); }
}

function renderTransportAndCourierArea() {
  const st = window.DOPEN_STATE;
  const area = document.getElementById('serviceDynamicArea');
  area.innerHTML = `
    <div class="space-y-2 mb-3 relative">
      <div class="flex gap-2 items-center">
        <span class="w-6 h-6 rounded-full bg-dopen text-white text-[11px] font-extrabold flex items-center justify-center shrink-0">J</span>
        <input id="pickupText" oninput="searchLocation(this.value, 'pickup')" type="text" placeholder="Ketik lokasi jemput..." class="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-dopen" />
        <button onclick="mapClickMode='pickup'; alert('Klik titik jemput baru di peta!');" class="text-[11px] bg-slate-100 text-slate-700 px-2.5 py-2 rounded-xl font-semibold shrink-0">Peta</button>
      </div>
      <div class="flex gap-2 items-center">
        <span class="w-6 h-6 rounded-full bg-white text-dopen border-2 border-dopen text-[11px] font-extrabold flex items-center justify-center shrink-0">T</span>
        <input id="dropoffText" oninput="searchLocation(this.value, 'dropoff')" type="text" placeholder="Ketik tujuan (cth: Lippo Plaza, El Tari)..." class="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-dopen" />
        <button onclick="mapClickMode='dropoff'; alert('Klik titik tujuan di peta!');" class="text-[11px] bg-blue-50 text-dopen px-2.5 py-2 rounded-xl font-semibold shrink-0">Peta</button>
      </div>
      <div id="addressSuggestions" class="hidden bg-white border border-slate-200 rounded-xl shadow-lg max-h-44 overflow-y-auto z-30"></div>
    </div>

    ${st.selectedService === 'kurir_barang' ? `
      <div class="bg-slate-50 border border-slate-200 p-2.5 rounded-xl mb-3 space-y-2">
        <p class="text-[11px] font-bold text-dopen">Detail Paket Barang (Garansi Perlindungan hingga Rp 250rb)</p>
        <input id="itemDescInput" type="text" placeholder="Jenis barang (cth: Dokumen, Makanan)" class="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs" />
        <div class="grid grid-cols-2 gap-2">
          <input id="recipientNameInput" type="text" placeholder="Nama Penerima" class="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs" />
          <input id="recipientPhoneInput" type="tel" placeholder="No. HP Penerima" class="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs" />
        </div>
      </div>
    ` : ''}

    <div id="fareSummaryBox" class="${st.distanceKm > 0 ? '' : 'hidden'} bg-slate-50 border border-slate-200 rounded-2xl p-3 mb-3 text-xs">
      <div class="flex justify-between mb-1"><span class="text-slate-500">Jarak Rute:</span><strong id="distDisplay">${st.distanceKm} km</strong></div>
      <div class="flex justify-between mb-1"><span class="text-slate-500">Tarif Normal:</span><span id="grossFareDisplay">Rp ${st.grossFare.toLocaleString('id-ID')}</span></div>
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

async function renderDopenPasarCatalog() {
  const st = window.DOPEN_STATE;
  const area = document.getElementById('serviceDynamicArea');

  if (!selectedMerchant) {
    const categories = ['Semua', 'Sayur & Bumbu', 'Buah Segar', 'Ikan & Lauk', 'Kuliner', 'Kios & Sembako'];
    const { data: shops } = await window.sb.from('merchants').select('*').eq('is_open', true);
    const { data: allProducts } = await window.sb.from('merchant_products').select('*, merchant:merchants!merchant_id(id, shop_name, is_open)').eq('is_available', true);

    const filteredShops = (shops || []).filter(s => selectedShopCategory === 'Semua' || s.category === selectedShopCategory);
    const searchedProducts = productSearchQuery.trim().length >= 2
      ? (allProducts || []).filter(p => p.merchant?.is_open && p.name.toLowerCase().includes(productSearchQuery.toLowerCase()))
      : [];

    area.innerHTML = `
      <div class="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl mb-3 text-xs">
        <button onclick="marketSubTab='etalase'; renderDopenPasarCatalog();" class="py-1.5 rounded-lg font-bold transition ${marketSubTab === 'etalase' ? 'bg-dopen text-white shadow-sm' : 'text-slate-600'}">
          Lapak & UMKM
        </button>
        <button onclick="marketSubTab='titip'; renderDopenPasarCatalog();" class="py-1.5 rounded-lg font-bold transition ${marketSubTab === 'titip' ? 'bg-dopen text-white shadow-sm' : 'text-slate-600'}">
          Titip Belanja Pasar
        </button>
      </div>

      ${marketSubTab === 'titip' ? `
        <div class="bg-blue-50/70 border border-blue-200 rounded-2xl p-3 space-y-2.5 text-xs">
          <div class="font-bold text-dopen">Titip Belanja ke Mama Pedagang Pasar</div>
          <p class="text-[11px] text-slate-600">Maksimal talangan tunai driver Rp 100.000 per order demi keamanan bersama.</p>
          <input id="titipMarketName" type="text" placeholder="Nama Pasar / Lokasi Beli (cth: Pasar Oebobo)" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl" />
          <textarea id="titipListInput" rows="3" placeholder="Daftar belanjaan (cth: Kangkung 2 ikat, Tomat 1 tumpuk)" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl"></textarea>
          <input id="titipBudgetInput" type="number" placeholder="Perkiraan total belanja Rp (maks. 100.000)" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl" />
          <button onclick="submitTitipBelanjaOrder()" class="w-full bg-dopen text-white font-bold py-2.5 rounded-xl shadow">
            Panggil Mitra Belanja & Antar
          </button>
        </div>
      ` : `
        <div class="mb-2.5">
          <input type="text" value="${productSearchQuery}" oninput="productSearchQuery=this.value; renderDopenPasarCatalog();"
            placeholder="Cari sayur, buah, ikan, atau makanan..."
            class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-dopen" />
        </div>

        ${productSearchQuery.trim().length >= 2 ? `
          <div class="space-y-2 mb-3 max-h-56 overflow-y-auto">
            <div class="text-[11px] font-bold text-dopen">Hasil Pencarian "${productSearchQuery}":</div>
            ${searchedProducts.map(p => `
              <button onclick="openMerchantShop('${p.merchant.id}')" class="w-full text-left p-2.5 bg-white border border-slate-200 hover:border-dopen rounded-xl flex gap-2.5 items-center text-xs">
                ${p.image_url ? `<img src="${p.image_url}" class="w-12 h-12 rounded-lg object-cover border shrink-0" />` : `<div class="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center text-dopen shrink-0">${DOPEN_ICONS.pasar}</div>`}
                <div class="flex-1 min-w-0">
                  <div class="font-bold text-slate-800 truncate">${p.name}</div>
                  <div class="text-dopen font-bold">Rp ${Number(p.price).toLocaleString('id-ID')} / ${p.unit || 'porsi'}</div>
                  <div class="text-[10px] text-slate-500">Lapak: ${p.merchant.shop_name}</div>
                </div>
              </button>
            `).join('') || '<p class="text-xs text-slate-400 text-center py-4">Produk tidak ditemukan.</p>'}
          </div>
        ` : `
          <div class="flex gap-1.5 overflow-x-auto pb-2 mb-2">
            ${categories.map(c => `
              <button onclick="selectedShopCategory='${c}'; renderDopenPasarCatalog();" class="px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 border transition ${selectedShopCategory === c ? 'bg-dopen text-white border-dopen' : 'bg-white text-slate-600 border-slate-200'}">
                ${c}
              </button>
            `).join('')}
          </div>

          <div class="space-y-2 max-h-56 overflow-y-auto">
            ${filteredShops.map(s => `
              <button onclick="openMerchantShop('${s.id}')" class="w-full text-left p-3 bg-white border border-slate-200 hover:border-dopen rounded-xl flex justify-between items-center transition">
                <div>
                  <div class="font-bold text-xs text-slate-800">${s.shop_name}</div>
                  <div class="text-[10px] text-dopen font-semibold">${s.category}</div>
                  <div class="text-[11px] text-slate-500">${s.address}</div>
                </div>
                <span class="text-[11px] font-bold text-dopen bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-100 shrink-0">Lihat Lapak</span>
              </button>
            `).join('') || '<p class="text-xs text-slate-400 text-center py-6 bg-slate-50 rounded-xl">Belum ada lapak di kategori ini.</p>'}
          </div>
        `}
      `}
    `;
    return;
  }

  const { data: products } = await window.sb.from('merchant_products').select('*').eq('merchant_id', selectedMerchant.id).eq('is_available', true);
  const foodSubtotal = Object.values(foodCart).reduce((sum, item) => sum + (item.price * item.qty), 0);
  const deliveryFee = st.grossFare || 8000;
  const grandTotal = foodSubtotal + deliveryFee;

  area.innerHTML = `
    <div class="bg-blue-50 border border-blue-200 rounded-xl p-2.5 mb-3 flex justify-between items-center">
      <div>
        <div class="font-bold text-xs text-dopen">${selectedMerchant.shop_name}</div>
        <div class="text-[10px] text-slate-600">${selectedMerchant.category} • ${selectedMerchant.address}</div>
      </div>
      <button onclick="selectedMerchant=null; renderDopenPasarCatalog();" class="text-[11px] bg-white text-slate-700 px-2.5 py-1 rounded-lg border border-slate-200 font-semibold">Kembali</button>
    </div>

    <div class="space-y-2.5 mb-3 max-h-52 overflow-y-auto">
      ${(products || []).map(p => {
        const qty = foodCart[p.id]?.qty || 0;
        const unitLabel = p.unit || 'porsi';
        return `
          <div class="p-2.5 bg-white border border-slate-200 rounded-xl flex gap-3 items-center text-xs">
            ${p.image_url ? `<img src="${p.image_url}" class="w-16 h-16 rounded-lg object-cover border shrink-0" />` : `<div class="w-16 h-16 rounded-lg bg-slate-100 flex items-center justify-center text-dopen shrink-0">${DOPEN_ICONS.pasar}</div>`}
            <div class="flex-1 min-w-0">
              <div class="font-bold text-slate-800 truncate">${p.name}</div>
              <div class="text-dopen font-bold mt-0.5">Rp ${Number(p.price).toLocaleString('id-ID')} <span class="text-slate-400 font-normal">/ ${unitLabel}</span></div>
              <div class="flex items-center gap-2 mt-1.5">
                ${qty > 0 ? `<button onclick="updateFoodCart('${p.id}', '${p.name.replace(/'/g, "\\'")}', ${p.price}, '${unitLabel}', -1)" class="w-6 h-6 rounded-lg bg-slate-200 font-bold">-</button><span class="font-bold">${qty}</span>` : ''}
                <button onclick="updateFoodCart('${p.id}', '${p.name.replace(/'/g, "\\'")}', ${p.price}, '${unitLabel}', 1)" class="px-2.5 h-6 rounded-lg bg-dopen text-white font-bold text-[11px]">+ Tambah</button>
              </div>
            </div>
          </div>
        `;
      }).join('') || '<p class="text-xs text-slate-400 text-center py-4">Pedagang belum mengunggah foto dagangan hari ini.</p>'}
    </div>

    <div class="mb-3">
      <label class="block text-[11px] font-bold text-slate-600 mb-1">Alamat Antar ke Rumah Anda:</label>
      <input id="foodDeliveryAddr" type="text" value="Lokasi Saya (${st.pickupCoords.lat.toFixed(4)}, ${st.pickupCoords.lng.toFixed(4)})" class="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs" />
    </div>

    <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3 mb-3 text-xs space-y-1">
      <div class="flex justify-between"><span class="text-slate-500">Total Belanja:</span><strong>Rp ${foodSubtotal.toLocaleString('id-ID')}</strong></div>
      <div class="flex justify-between"><span class="text-slate-500">Ongkir Dopen (${st.distanceKm || 1} km):</span><strong>Rp ${deliveryFee.toLocaleString('id-ID')}</strong></div>
      <div class="flex justify-between text-sm font-extrabold text-dopen border-t border-slate-200 pt-1.5"><span>Total Bayar:</span><span>Rp ${grandTotal.toLocaleString('id-ID')}</span></div>
      <select id="paymentMethodSelect" class="w-full mt-2 px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white font-semibold">
        <option value="cash">Tunai (Bayar ke Driver saat barang tiba)</option>
        <option value="qris">QRIS Dopen</option>
      </select>
    </div>

    <button onclick="submitFoodOrder(${foodSubtotal}, ${deliveryFee})" class="w-full bg-dopen text-white font-bold py-3 rounded-xl text-xs shadow">
      Pesan & Antar Sekarang
    </button>
  `;
}

async function openMerchantShop(merchantId) {
  const st = window.DOPEN_STATE;
  const { data: shop } = await window.sb.from('merchants').select('*').eq('id', merchantId).single();
  if (!shop) return;
  selectedMerchant = shop;

  const customerLoc = { ...st.pickupCoords };
  st.pickupCoords = { lat: Number(shop.lat), lng: Number(shop.lng) };
  setDropoffPin(customerLoc.lat, customerLoc.lng);
  await calculateRouteAndFare();
  st.pickupCoords = customerLoc;
  renderDopenPasarCatalog();
}

function updateFoodCart(id, name, price, unit, delta) {
  if (!foodCart[id]) foodCart[id] = { name, price: Number(price), unit, qty: 0 };
  foodCart[id].qty += delta;
  if (foodCart[id].qty <= 0) delete foodCart[id];
  renderDopenPasarCatalog();
}

async function submitFoodOrder(foodSubtotal, deliveryFee) {
  const st = window.DOPEN_STATE;
  const itemsList = Object.values(foodCart);
  if (itemsList.length === 0) return alert('Pilih minimal 1 dagangan/menu terlebih dahulu!');
  if (foodSubtotal > 100000 && document.getElementById('paymentMethodSelect').value === 'cash') {
    return alert('Untuk belanja di atas Rp 100.000, silakan pilih metode pembayaran QRIS demi perlindungan mitra pengantar.');
  }

  const summaryText = itemsList.map(i => `${i.qty} ${i.unit} ${i.name}`).join(', ');
  const commPct = st.activeZone ? Number(st.activeZone.commission_pct) : 15;
  const platformFee = Math.round((deliveryFee * commPct) / 100);
  const driverNetIncome = deliveryFee - platformFee;
  const grandTotal = foodSubtotal + deliveryFee;

  const { data, error } = await window.sb.from('orders').insert([{
    order_code: 'DPN-P' + Date.now().toString().slice(-5),
    customer_id: st.user.id,
    merchant_id: selectedMerchant.id,
    zone_id: st.activeZone.id,
    service_type: 'dopen_food',
    pickup_address: `${selectedMerchant.shop_name} (${selectedMerchant.address})`,
    pickup_lat: selectedMerchant.lat,
    pickup_lng: selectedMerchant.lng,
    dropoff_address: document.getElementById('foodDeliveryAddr').value.trim(),
    dropoff_lat: st.pickupCoords.lat,
    dropoff_lng: st.pickupCoords.lng,
    item_description: summaryText,
    distance_km: st.distanceKm || 1,
    food_subtotal: foodSubtotal,
    gross_fare: deliveryFee,
    final_fare: grandTotal,
    platform_fee: platformFee,
    driver_net_income: driverNetIncome,
    payment_method: document.getElementById('paymentMethodSelect').value,
    payment_status: 'unpaid',
    status: 'searching'
  }]).select().single();

  if (error) alert('Gagal membuat pesanan: ' + error.message);
  else { st.activeOrder = data; renderCustomerActiveOrder(); }
}

async function submitTitipBelanjaOrder() {
  const st = window.DOPEN_STATE;
  const marketName = document.getElementById('titipMarketName').value.trim();
  const listText = document.getElementById('titipListInput').value.trim();
  const budget = Number(document.getElementById('titipBudgetInput').value) || 0;

  if (!marketName || !listText) return alert('Nama pasar dan daftar belanjaan wajib diisi!');
  if (budget > 100000) return alert('Maksimal titip belanja tunai adalah Rp 100.000.');

  const deliveryFee = Number(st.activeZone?.min_fare_bike || 8000);
  const commPct = st.activeZone ? Number(st.activeZone.commission_pct) : 15;
  const platformFee = Math.round((deliveryFee * commPct) / 100);
  const driverNetIncome = deliveryFee - platformFee;

  const { data, error } = await window.sb.from('orders').insert([{
    order_code: 'DPN-B' + Date.now().toString().slice(-5),
    customer_id: st.user.id,
    zone_id: st.activeZone.id,
    service_type: 'titip_belanja',
    pickup_address: `Belanja di ${marketName}`,
    pickup_lat: st.pickupCoords.lat,
    pickup_lng: st.pickupCoords.lng,
    dropoff_address: `Antar ke Lokasi Pembeli (${st.pickupCoords.lat.toFixed(4)}, ${st.pickupCoords.lng.toFixed(4)})`,
    dropoff_lat: st.pickupCoords.lat,
    dropoff_lng: st.pickupCoords.lng,
    item_description: `${listText} (Est. Belanja: Rp ${budget.toLocaleString('id-ID')})`,
    distance_km: 1.5,
    shopping_budget: budget,
    gross_fare: deliveryFee,
    final_fare: deliveryFee + budget,
    platform_fee: platformFee,
    driver_net_income: driverNetIncome,
    payment_method: 'cash',
    payment_status: 'unpaid',
    status: 'searching'
  }]).select().single();

  if (error) alert('Gagal buat titip belanja: ' + error.message);
  else { st.activeOrder = data; renderCustomerActiveOrder(); }
}

// =========================================================================
// ORDER AKTIF CUSTOMER + SISTEM JEMPOL KEPUASAN & LENCANA (PENGGANTI BINTANG)
// =========================================================================
function togglePraiseStatus(status) {
  selectedPraiseStatus = status;
  selectedBadges = [];
  renderCustomerActiveOrder();
}

function toggleBadgeTag(tag) {
  if (selectedBadges.includes(tag)) selectedBadges = selectedBadges.filter(t => t !== tag);
  else selectedBadges.push(tag);
  renderCustomerActiveOrder();
}

async function renderCustomerActiveOrder() {
  const o = window.DOPEN_STATE.activeOrder;
  if (!o) return renderCustomerForm();

  let driverCardHtml = '';
  if (o.driver_id) {
    const { data: drv } = await window.sb.from('profiles').select('full_name, total_trips, avg_rating').eq('id', o.driver_id).single();
    const { data: loc } = await window.sb.from('driver_locations').select('plate_number, vehicle_brand').eq('driver_id', o.driver_id).single();
    if (drv) {
      const tier = getDriverTierBadge(drv.total_trips, drv.avg_rating);
      driverCardHtml = `
        <div class="bg-white border border-slate-200 rounded-xl p-2.5 mt-2 flex justify-between items-center">
          <div>
            <div class="font-bold text-slate-800">${drv.full_name}</div>
            <div class="text-[10px] text-dopen font-bold">${DOPEN_ICONS.shield} ${tier.tierName} • ${tier.pct}% Kepuasan</div>
          </div>
          <div class="text-right">
            <div class="text-xs font-extrabold text-slate-800">${loc?.plate_number || '-'}</div>
            <div class="text-[10px] text-slate-500">${loc?.vehicle_brand || 'Mitra Dopen'}</div>
          </div>
        </div>
      `;
    }
  }

  const isGalon = o.service_type === 'isi_galon';
  const labels = {
    searching: 'Mencari Mitra Pengantar terdekat...',
    accepted: isGalon ? 'Mitra menuju rumahmu menjemput galon kosong!' : 'Mitra Pengantar menuju lokasi jemput/lapak!',
    arrived_pickup: isGalon ? 'Galon kosong dijemput, menuju depot air!' : 'Mitra Pengantar sudah tiba di lokasi!',
    on_trip: isGalon ? 'Galon sedang diisi & diantar kembali ke rumahmu...' : 'Dalam perjalanan mengantar pesananmu...',
    completed: 'Pengantaran Selesai!',
    disputed: 'Dalam Penanganan Posko Darurat Dopen'
  };

  const qrisImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&color=1264D8&bgcolor=FFFFFF&data=${encodeURIComponent(`DOPEN-QRIS|${o.order_code}|RP${o.final_fare}`)}`;
  const shareText = encodeURIComponent(`Pantau perjalanan Dopen saya (${o.order_code}): ${o.pickup_address} -> ${o.dropoff_address}. Lokasi: https://maps.google.com/?q=${o.dropoff_lat},${o.dropoff_lng}`);

  const praiseTags = selectedPraiseStatus === 'puas'
    ? ['Tepat Waktu', 'Berkendara Aman', 'Ramah & Sopan', 'Barang/Galon Utuh']
    : ['Terlambat Jemput', 'Rute Kurang Tepat', 'Kurang Ramah', 'Barang Kurang Sesuai'];

  document.getElementById('rolePanel').innerHTML = `
    <div class="bg-blue-50 border border-blue-200 rounded-2xl p-4 mb-3">
      <div class="flex justify-between items-center mb-1">
        <span class="text-xs font-bold text-dopen">${o.order_code}</span>
        <span class="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-dopen text-white uppercase">${o.service_type.replace('_', ' ')}</span>
      </div>
      <p class="text-sm font-bold text-slate-800 mb-2">${labels[o.status] || o.status}</p>
      <div class="text-xs text-slate-600 space-y-1 border-t border-blue-200 pt-2">
        <div><strong>Asal:</strong> ${o.pickup_address}</div>
        <div><strong>Tujuan:</strong> ${o.dropoff_address}</div>
        ${o.item_description ? `<div><strong>Detail:</strong> ${o.item_description}</div>` : ''}
        <div class="flex justify-between items-center pt-1">
          <span><strong>Total:</strong> <strong class="text-dopen">Rp ${Number(o.final_fare).toLocaleString('id-ID')}</strong></span>
          <span class="px-2 py-0.5 rounded text-[10px] font-bold ${o.payment_status === 'paid' ? 'bg-dopen text-white' : 'bg-white text-slate-600 border border-slate-200'}">
            ${o.payment_status === 'paid' ? 'LUNAS' : 'BELUM BAYAR'}
          </span>
        </div>
      </div>
      ${driverCardHtml}

      ${o.status !== 'completed' && o.status !== 'cancelled' ? `
        <div class="grid grid-cols-2 gap-2 mt-3 pt-2.5 border-t border-blue-200">
          <a href="https://wa.me/?text=${shareText}" target="_blank" class="text-center bg-white text-dopen border border-blue-200 py-2 rounded-xl text-[11px] font-bold">
            ${DOPEN_ICONS.share} Bagikan Rute
          </a>
          <button onclick="triggerCustomerSOS('${o.id}')" class="bg-slate-800 text-white py-2 rounded-xl text-[11px] font-bold">
            ${DOPEN_ICONS.shield} ${o.sos_alert ? 'SOS TERKIRIM' : 'Darurat SOS'}
          </button>
        </div>
      ` : ''}
    </div>

    ${o.proof_photo_url ? `
      <div class="bg-white border border-slate-200 rounded-2xl p-3 mb-3 text-center">
        <div class="text-[11px] font-bold text-dopen mb-1.5">Bukti Foto Serah-Terima Pengantar</div>
        <img src="${o.proof_photo_url}" alt="Bukti Pengantaran" class="w-full max-h-48 object-cover rounded-xl border border-slate-200" />
      </div>
    ` : ''}

    ${o.payment_method === 'qris' && o.payment_status !== 'paid' && o.status !== 'cancelled' ? `
      <div class="bg-white border-2 border-dopen rounded-2xl p-4 mb-3 text-center">
        <div class="text-xs font-extrabold text-dopen uppercase mb-2">${DOPEN_ICONS.qris} Scan QRIS Dopen</div>
        <img src="${qrisImageUrl}" alt="QRIS" class="w-36 h-36 mx-auto border rounded-xl p-1.5 mb-2" />
        <button onclick="confirmQrisPayment('${o.id}')" class="w-full bg-dopen text-white font-bold py-2 rounded-xl text-xs">Konfirmasi Sudah Bayar QRIS</button>
      </div>
    ` : ''}

    ${o.status === 'searching' ? `<button onclick="cancelOrder()" class="w-full bg-slate-200 text-slate-700 font-bold py-2.5 rounded-xl text-xs">Batalkan Pesanan</button>` : ''}

    ${o.status === 'completed' ? `
      <div class="bg-white border border-slate-200 rounded-2xl p-3.5 text-xs space-y-2.5">
        <div class="font-bold text-slate-800">Bagaimana pelayanan Mitra Dopen kali ini?</div>
        <div class="grid grid-cols-2 gap-2">
          <button onclick="togglePraiseStatus('puas')" class="py-2 rounded-xl font-bold border-2 transition ${selectedPraiseStatus === 'puas' ? 'bg-dopen text-white border-dopen' : 'bg-white text-slate-600 border-slate-200'}">
            ${DOPEN_ICONS.thumbUp} Puas Sekali
          </button>
          <button onclick="togglePraiseStatus('kendala')" class="py-2 rounded-xl font-bold border-2 transition ${selectedPraiseStatus === 'kendala' ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-200'}">
            ${DOPEN_ICONS.thumbDown} Perlu Perbaikan
          </button>
        </div>

        <div class="flex flex-wrap gap-1.5">
          ${praiseTags.map(tag => `
            <button onclick="toggleBadgeTag('${tag}')" class="px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${selectedBadges.includes(tag) ? 'bg-blue-50 text-dopen border-dopen' : 'bg-slate-50 text-slate-600 border-slate-200'}">
              ${selectedBadges.includes(tag) ? '✓ ' : '+ '}${tag}
            </button>
          `).join('')}
        </div>

        <input id="praiseComment" type="text" placeholder="${selectedPraiseStatus === 'kendala' ? 'Wajib jelaskan kendala secara singkat...' : 'Tulis ucapan terima kasih (opsional)...'}" class="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs" />

        <button onclick="submitPraiseAndFinish()" class="w-full bg-dopen text-white font-bold py-2.5 rounded-xl shadow">
          Kirim Apresiasi & Selesai
        </button>
      </div>
    ` : ''}

    ${o.status === 'disputed' ? `<button onclick="finishReview()" class="w-full bg-dopen text-white font-bold py-2.5 rounded-xl text-xs">Kembali ke Beranda</button>` : ''}
  `;
}

async function submitPraiseAndFinish() {
  const st = window.DOPEN_STATE;
  const o = st.activeOrder;
  const commentText = document.getElementById('praiseComment')?.value.trim() || '';

  if (selectedPraiseStatus === 'kendala' && selectedBadges.length === 0 && !commentText) {
    return alert('Pilih minimal 1 poin perbaikan atau tulis alasan singkat agar tim posko dapat menindaklanjuti dengan adil.');
  }

  if (o?.driver_id) {
    const scoreValue = selectedPraiseStatus === 'puas' ? 5 : 2;
    const combinedNote = `[${selectedPraiseStatus.toUpperCase()}] ${selectedBadges.join(', ')}${commentText ? ' — ' + commentText : ''}`;

    await window.sb.from('reviews').insert([{
      order_id: o.id, reviewer_id: st.user.id, target_id: o.driver_id,
      rating: scoreValue, comment: combinedNote
    }]);
  }

  selectedPraiseStatus = 'puas';
  selectedBadges = [];
  await finishReview();
}

async function triggerCustomerSOS(orderId) {
  if (!confirm('Kirim sinyal darurat SOS perjalanan ini ke Admin Dopen?')) return;
  const { data } = await window.sb.from('orders').update({ sos_alert: true }).eq('id', orderId).select().single();
  if (data) {
    window.DOPEN_STATE.activeOrder = data;
    alert('Sinyal SOS telah dikirim ke pusat pantau Admin Dopen!');
    renderCustomerActiveOrder();
  }
}

async function confirmQrisPayment(orderId) {
  const { data } = await window.sb.from('orders').update({ payment_status: 'paid' }).eq('id', orderId).select().single();
  if (data) { window.DOPEN_STATE.activeOrder = data; renderCustomerActiveOrder(); }
}

async function cancelOrder() {
  const st = window.DOPEN_STATE;
  await window.sb.from('orders').update({ status: 'cancelled' }).eq('id', st.activeOrder.id);
  st.activeOrder = null; renderCustomerForm();
}

async function finishReview() {
  const st = window.DOPEN_STATE;
  st.activeOrder = null; st.dropoffCoords = null; st.distanceKm = 0; st.discount = 0; foodCart = {}; selectedMerchant = null;
  resetMapRoute(); renderCustomerForm();
}

async function applyPromoCode() {
  const st = window.DOPEN_STATE;
  const code = document.getElementById('promoInput').value.trim().toUpperCase();
  const promoMsg = document.getElementById('promoMsg');
  if (!code) return;
  const { data: promo, error } = await window.sb.from('promos').select('*').eq('code', code).eq('is_active', true).single();
  if (error || !promo) {
    promoMsg.innerText = 'Kode promo tidak valid.'; promoMsg.className = 'text-xs text-slate-500 mt-1';
    st.discount = 0; st.promoId = null;
  } else {
    st.discount = promo.discount_type === 'fixed' ? Number(promo.discount_value) : Math.min(Number(promo.max_discount), (st.grossFare * Number(promo.discount_value)) / 100);
    st.promoId = promo.id;
    promoMsg.innerText = `Hemat Rp ${st.discount.toLocaleString('id-ID')}!`; promoMsg.className = 'text-xs text-dopen font-semibold mt-1';
  }
  recalculateFare();
}

async function submitOrder() {
  const st = window.DOPEN_STATE;
  if (!st.dropoffCoords || st.distanceKm <= 0) return alert('Ketik atau klik titik tujuan di peta terlebih dahulu!');
  const commPct = st.activeZone ? Number(st.activeZone.commission_pct) : 15;
  const platformFee = Math.round((st.grossFare * commPct) / 100);
  const driverNetIncome = st.grossFare - platformFee;

  const { data, error } = await window.sb.from('orders').insert([{
    order_code: 'DPN-' + Date.now().toString().slice(-6),
    customer_id: st.user.id, zone_id: st.activeZone.id, service_type: st.selectedService,
    pickup_address: document.getElementById('pickupText').value.trim() || 'Titik Jemput',
    pickup_lat: st.pickupCoords.lat, pickup_lng: st.pickupCoords.lng,
    dropoff_address: document.getElementById('dropoffText').value.trim() || 'Titik Tujuan',
    dropoff_lat: st.dropoffCoords.lat, dropoff_lng: st.dropoffCoords.lng,
    item_description: st.selectedService === 'kurir_barang' ? (document.getElementById('itemDescInput')?.value || '') : null,
    recipient_name: st.selectedService === 'kurir_barang' ? (document.getElementById('recipientNameInput')?.value || '') : null,
    recipient_phone: st.selectedService === 'kurir_barang' ? (document.getElementById('recipientPhoneInput')?.value || '') : null,
    distance_km: st.distanceKm, gross_fare: st.grossFare, promo_id: st.promoId,
    discount_amount: st.discount, final_fare: st.finalFare, platform_fee: platformFee,
    driver_net_income: driverNetIncome, payment_method: document.getElementById('paymentMethodSelect').value,
    payment_status: 'unpaid', status: 'searching'
  }]).select().single();

  if (error) alert('Gagal pesan: ' + error.message);
  else { st.activeOrder = data; renderCustomerActiveOrder(); }
}

// =========================================================================
// DRIVER HOME
// =========================================================================
async function renderDriverHome() {
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');

  if (!st.profile.dopen_kit_issued) {
    panel.innerHTML = `
      <div class="bg-blue-50 border-2 border-dopen rounded-2xl p-4 text-xs space-y-2.5">
        <div class="font-extrabold text-sm text-dopen">${DOPEN_ICONS.shield} Akun Mitra Menunggu Aktivasi Dopen Kit</div>
        <p class="text-slate-700 leading-relaxed">
          Untuk menjamin standar layanan dan keselamatan, akun Mitra Pengantar hanya diaktifkan setelah Anda mengambil <strong>Dopen Kit (Jaket, Helm & Jas Hujan)</strong> serta verifikasi KTP/SIM/STNK di Posko Dopen Kupang.
        </p>
        <div class="bg-white p-3 rounded-xl border border-blue-200 space-y-1 text-slate-600">
          <div>• <strong>Perlindungan Keselamatan:</strong> Terdaftar dalam perlindungan kecelakaan kerja BPJS Ketenagakerjaan BPU.</div>
          <div>• <strong>Saldo Deposit Kerja:</strong> Min. Rp 25.000 sebagai modal potongan komisi 15% (bukan biaya hangus).</div>
        </div>
        <button onclick="refreshProfile().then(() => renderDriverHome())" class="w-full bg-dopen text-white font-bold py-2.5 rounded-xl">
          Cek Status Aktivasi Saya
        </button>
      </div>
    `;
    return;
  }

  const { data: loc } = await window.sb.from('driver_locations').select('*').eq('driver_id', st.user.id).single();
  st.isDriverOnline = loc ? loc.is_online : false;
  const tier = getDriverTierBadge(st.profile.total_trips, st.profile.avg_rating);

  panel.innerHTML = `
    <div class="flex justify-between items-center mb-3 pb-3 border-b border-slate-200">
      <div>
        <h3 class="font-bold text-sm text-slate-800">${tier.tierName}</h3>
        <p class="text-xs text-dopen font-semibold">${DOPEN_ICONS.thumbUp} ${tier.pct}% Kepuasan • ${st.profile.total_trips} Pengantaran</p>
      </div>
      <div class="flex items-center gap-1.5">
        <button onclick="playDopenRingtone()" class="px-2.5 py-2 rounded-full bg-slate-100 text-dopen text-xs font-bold border border-slate-200">${DOPEN_ICONS.bell} Tes</button>
        <button onclick="toggleDriverOnline()" class="px-3.5 py-2 rounded-full font-bold text-xs shadow ${st.isDriverOnline ? 'bg-dopen text-white' : 'bg-slate-200 text-slate-600'}">
          ${st.isDriverOnline ? 'ONLINE' : 'OFFLINE'}
        </button>
      </div>
    </div>
    <div class="grid grid-cols-3 gap-2 mb-3 bg-slate-50 p-2 rounded-xl border border-slate-200">
      <select id="drvVehicleType" class="px-2 py-1.5 border border-slate-200 rounded-lg text-xs bg-white">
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

  const { data: orders } = await window.sb.from('orders').select('*')
    .or(`driver_id.eq.${st.user.id},status.eq.searching`)
    .in('status', ['searching', 'accepted', 'arrived_pickup', 'on_trip'])
    .order('created_at', { ascending: false });

  if (!orders || orders.length === 0) {
    listEl.innerHTML = `<p class="text-xs text-slate-400 text-center py-4 bg-slate-50 rounded-xl">Belum ada orderan masuk.</p>`;
    return;
  }

  listEl.innerHTML = orders.map(o => {
    const isGalon = o.service_type === 'isi_galon';
    return `
      <div class="border border-blue-200 bg-blue-50/70 rounded-xl p-3 text-xs">
        <div class="flex justify-between font-bold mb-1">
          <span class="text-dopen">${o.order_code} • ${isGalon ? 'GALON PP' : o.service_type.replace('_', ' ').toUpperCase()}</span>
          <span>Rp ${Number(o.final_fare).toLocaleString('id-ID')}</span>
        </div>
        <p class="text-slate-600"><strong>Asal:</strong> ${o.pickup_address}</p>
        <p class="text-slate-600 mb-1"><strong>Rute:</strong> ${o.dropoff_address}</p>
        ${o.item_description ? `<p class="text-dopen font-semibold mb-2">Detail: ${o.item_description}</p>` : ''}

        ${o.status === 'searching' ? `<button onclick="driverUpdateOrder('${o.id}', 'accepted')" class="w-full bg-dopen text-white font-bold py-2 rounded-lg">Ambil Orderan</button>` : ''}
        ${o.status === 'accepted' ? `<button onclick="driverUpdateOrder('${o.id}', 'arrived_pickup')" class="w-full bg-slate-800 text-white font-bold py-2 rounded-lg">${isGalon ? 'Sudah Ambil Galon Kosong' : 'Tiba di Lokasi Jemput/Pasar'}</button>` : ''}
        ${o.status === 'arrived_pickup' ? `<button onclick="driverUpdateOrder('${o.id}', 'on_trip')" class="w-full bg-dopen text-white font-bold py-2 rounded-lg">${isGalon ? 'Galon Terisi, Antar Kembali' : 'Mulai Antar'}</button>` : ''}
        ${o.status === 'on_trip' ? `
          <div class="space-y-2 mt-2 pt-2 border-t border-blue-200">
            <label class="block bg-white border border-dashed border-dopen rounded-lg p-2 text-center cursor-pointer text-dopen font-semibold">
              ${DOPEN_ICONS.camera} <span id="podLabel-${o.id}">${isGalon ? 'Foto Bukti Galon Penuh' : 'Foto Bukti Serah-Terima'}</span>
              <input id="podInput-${o.id}" type="file" accept="image/*" capture="environment" onchange="document.getElementById('podLabel-${o.id}').innerText = 'Foto Bukti Siap'" class="hidden" />
            </label>
            <div class="grid grid-cols-2 gap-1.5">
              <button onclick="driverReportIncident('${o.id}')" class="bg-slate-200 text-slate-700 font-bold py-2 rounded-lg text-[11px]">Pembeli Tidak Ada</button>
              <button onclick="driverCompleteWithProof('${o.id}')" class="bg-slate-900 text-white font-bold py-2 rounded-lg text-[11px]">Selesai Antar</button>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }).join('');
}

async function driverReportIncident(orderId) {
  const note = prompt('Jelaskan kendala (misal: Sudah menunggu 15 menit di lokasi tujuan & menelepon, pembeli tidak ditemukan):');
  if (!note) return;
  await window.sb.from('orders').update({ status: 'disputed', incident_note: note, sos_alert: true }).eq('id', orderId);
  alert('Laporan kendala dikirim ke Admin Dopen! Sesuai aturan perlindungan mitra, barang belanjaan menjadi hak kompensasi Anda setelah diverifikasi posko.');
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
    return alert('Saldo deposit kerja minimal Rp 5.000 untuk menerima orderan.');
  }
  const updates = { status };
  if (status === 'accepted') updates.driver_id = st.user.id;
  await window.sb.from('orders').update(updates).eq('id', orderId);
  await refreshProfile(); loadDriverOrders();
}

// =========================================================================
// TAB 2, 3, 4: AUDIT CSV, DOPEN KIT, MERCHANT & PROFIL
// =========================================================================
async function exportOrdersAuditCSV() {
  const { data: orders } = await window.sb.from('orders').select('*').order('created_at', { ascending: false });
  if (!orders || orders.length === 0) return alert('Belum ada data transaksi untuk diekspor.');

  const headers = ['Kode_Order', 'Tanggal', 'Layanan', 'Asal', 'Tujuan', 'Jarak_KM', 'Total_Bayar', 'Komisi_Dopen', 'Status', 'Status_Bayar', 'Catatan_Kendala'];
  const rows = orders.map(o => [
    o.order_code,
    new Date(o.created_at).toLocaleString('id-ID').replace(/,/g, ''),
    o.service_type,
    `"${(o.pickup_address || '').replace(/"/g, '')}"`,
    `"${(o.dropoff_address || '').replace(/"/g, '')}"`,
    o.distance_km,
    o.final_fare,
    o.platform_fee,
    o.status,
    o.payment_status,
    `"${(o.incident_note || '-').replace(/"/g, '')}"`
  ]);

  const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
  const link = document.createElement('a');
  link.setAttribute('href', encodeURI(csvContent));
  link.setAttribute('download', `Laporan_Audit_Dopen_${new Date().toISOString().slice(0,10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

async function renderHistoryTab() {
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');

  if (st.profile.role === 'merchant') {
    const { data: shop } = await window.sb.from('merchants').select('*').eq('owner_id', st.user.id).single();
    if (!shop) return renderMerchantOrders();

    const { data: products } = await window.sb.from('merchant_products').select('*').eq('merchant_id', shop.id).order('created_at', { ascending: false });
    panel.innerHTML = `
      <h3 class="font-bold text-base text-dopen mb-3">Unggah Foto & Stok Dagangan</h3>
      <div class="bg-blue-50/70 border border-blue-200 rounded-2xl p-3 mb-4 space-y-2 text-xs">
        <input id="prodNameInput" type="text" placeholder="Nama Barang (cth: Kangkung Segar, Mangga)" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg" />
        <div class="grid grid-cols-2 gap-2">
          <input id="prodPriceInput" type="number" placeholder="Harga (Rp)" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg" />
          <select id="prodUnitInput" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg">
            <option value="ikat">per Ikat</option>
            <option value="tumpuk">per Tumpuk</option>
            <option value="kg">per Kg</option>
            <option value="bungkus">per Bungkus</option>
            <option value="porsi">per Porsi</option>
            <option value="buah">per Buah / Ekor</option>
          </select>
        </div>
        <label class="block border-2 border-dashed border-blue-200 bg-white rounded-xl p-2.5 text-center cursor-pointer hover:border-dopen">
          ${DOPEN_ICONS.camera} <span id="photoLabel" class="text-[11px] font-semibold text-slate-600">Ambil / Pilih Foto Produk dari HP</span>
          <input id="prodPhotoInput" type="file" accept="image/*" onchange="document.getElementById('photoLabel').innerText = this.files[0]?.name || 'Foto dipilih'" class="hidden" />
        </label>
        <button id="btnAddProd" onclick="addMerchantProduct('${shop.id}')" class="w-full bg-dopen text-white font-bold py-2.5 rounded-xl">+ Tampilkan di Etalase Dopen</button>
      </div>
      <div class="space-y-2">
        ${(products || []).map(p => `
          <div class="p-2.5 bg-white border border-slate-200 rounded-xl flex gap-2.5 items-center text-xs">
            ${p.image_url ? `<img src="${p.image_url}" class="w-12 h-12 rounded-lg object-cover border shrink-0" />` : `<div class="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center text-dopen shrink-0">${DOPEN_ICONS.pasar}</div>`}
            <div class="flex-1 min-w-0">
              <div class="font-bold text-slate-800 truncate">${p.name}</div>
              <div class="text-dopen font-semibold">Rp ${Number(p.price).toLocaleString('id-ID')} / ${p.unit || 'porsi'}</div>
            </div>
            <button onclick="toggleProductStock('${p.id}', ${p.is_available})" class="px-2 py-1 rounded-lg text-[10px] font-bold ${p.is_available ? 'bg-blue-50 text-dopen border border-blue-200' : 'bg-slate-200 text-slate-600'}">
              ${p.is_available ? 'ADA STOK' : 'HABIS'}
            </button>
            <button onclick="deleteMerchantProduct('${p.id}')" class="text-slate-400 font-bold px-1">×</button>
          </div>
        `).join('')}
      </div>
    `;
    return;
  }

  let query = window.sb.from('orders').select('*').order('created_at', { ascending: false }).limit(25);
  if (st.profile.role === 'customer') query = query.eq('customer_id', st.user.id);
  if (st.profile.role === 'driver') query = query.eq('driver_id', st.user.id);
  const { data: orders } = await query;

  panel.innerHTML = `
    <div class="flex justify-between items-center mb-3">
      <h3 class="font-bold text-base text-slate-800">${st.profile.role === 'admin' ? 'Jejak Audit & Semua Order' : 'Riwayat Transaksi'}</h3>
      ${st.profile.role === 'admin' ? `<button onclick="exportOrdersAuditCSV()" class="bg-dopen text-white text-[11px] font-bold px-3 py-1.5 rounded-lg">Unduh CSV / Excel</button>` : ''}
    </div>
    <div class="space-y-2">
      ${(orders || []).map(o => `
        <div class="p-3 bg-white border border-slate-200 rounded-xl text-xs">
          <div class="flex justify-between font-bold mb-1">
            <span class="text-dopen">${o.order_code}</span>
            <span class="uppercase px-2 py-0.5 rounded bg-slate-100 text-[10px]">${o.status}</span>
          </div>
          <p class="text-slate-600">${o.pickup_address} → ${o.dropoff_address}</p>
          ${o.incident_note ? `<p class="text-slate-800 font-semibold mt-1 bg-slate-100 p-1.5 rounded">Catatan Kendala: ${o.incident_note}</p>` : ''}
          <p class="font-bold text-slate-800 mt-1">Rp ${Number(o.final_fare).toLocaleString('id-ID')}</p>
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
        ${(promos || []).map(p => `<div class="p-3 bg-blue-50 border border-blue-200 rounded-xl"><div class="font-extrabold text-dopen text-sm">${p.code}</div><p class="text-xs text-slate-600 mt-0.5">${p.description}</p></div>`).join('')}
      </div>
    `;
  } else if (st.profile.role === 'merchant') {
    renderMerchantOrders();
  } else if (st.profile.role === 'driver') {
    const { data: txs } = await window.sb.from('wallet_transactions').select('*').eq('user_id', st.user.id).order('created_at', { ascending: false }).limit(15);
    panel.innerHTML = `
      <div class="bg-dopen text-white p-4 rounded-2xl mb-4">
        <div class="text-xs text-blue-100">Saldo Deposit Kerja Mitra</div>
        <div class="text-2xl font-extrabold mt-1">Rp ${Number(st.profile.wallet_balance).toLocaleString('id-ID')}</div>
      </div>
      <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3 mb-4 space-y-2 text-xs">
        <div class="font-bold text-slate-800">Tarik Saldo ke Rekening / E-Wallet</div>
        <input id="wdAmount" type="number" placeholder="Nominal penarikan (min. Rp 20.000)" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg" />
        <input id="wdBank" type="text" placeholder="Bank/E-Wallet & No. Rek" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg" />
        <button onclick="requestDriverWithdraw()" class="w-full bg-slate-800 text-white font-bold py-2.5 rounded-xl">Ajukan Penarikan Saldo</button>
      </div>
      <div class="space-y-2">
        ${(txs || []).map(t => `<div class="p-2.5 border rounded-xl flex justify-between text-xs"><span>${t.notes || t.type}</span><strong class="text-dopen">${Number(t.amount) >= 0 ? '+' : ''}Rp ${Number(t.amount).toLocaleString('id-ID')}</strong></div>`).join('')}
      </div>
    `;
  } else {
    const { data: drivers } = await window.sb.from('profiles').select('*').eq('role', 'driver');
    panel.innerHTML = `
      <h3 class="font-bold text-sm text-dopen mb-2">Aktivasi Dopen Kit & Deposit Kerja Mitra</h3>
      <div class="space-y-2 mb-4">
        ${(drivers || []).map(d => {
          const tier = getDriverTierBadge(d.total_trips, d.avg_rating);
          return `
            <div class="p-3 border border-slate-200 rounded-xl text-xs space-y-2">
              <div class="flex justify-between items-start">
                <div>
                  <strong>${d.full_name}</strong> <span class="text-[10px] text-dopen font-bold">(${tier.tierName} • ${tier.pct}%)</span>
                  <div class="text-slate-500">HP: ${d.phone || '-'} • Saldo: <strong>Rp ${Number(d.wallet_balance).toLocaleString('id-ID')}</strong></div>
                </div>
                <span class="px-2 py-0.5 rounded text-[10px] font-bold ${d.dopen_kit_issued ? 'bg-blue-50 text-dopen border border-blue-200' : 'bg-slate-200 text-slate-600'}">
                  ${d.dopen_kit_issued ? 'DOPEN KIT AKTIF' : 'BELUM AMBIL KIT'}
                </span>
              </div>
              <div class="flex gap-2">
                <button onclick="toggleDopenKit('${d.id}', ${d.dopen_kit_issued})" class="flex-1 bg-slate-100 text-slate-700 py-1.5 rounded-lg font-semibold">
                  ${d.dopen_kit_issued ? 'Nonaktifkan Kit' : 'Aktifkan Dopen Kit'}
                </button>
                <button onclick="topupDriver('${d.id}', ${d.wallet_balance})" class="flex-1 bg-dopen text-white py-1.5 rounded-lg font-bold">
                  + Deposit Rp 50rb
                </button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }
}

async function toggleDopenKit(id, current) {
  await window.sb.from('profiles').update({ dopen_kit_issued: !current, is_verified: !current }).eq('id', id);
  renderWalletOrPromoTab();
}

async function requestDriverWithdraw() {
  const st = window.DOPEN_STATE;
  const amount = Number(document.getElementById('wdAmount').value);
  const bankInfo = document.getElementById('wdBank').value.trim();
  if (amount < 20000 || amount > Number(st.profile.wallet_balance) || !bankInfo) return alert('Periksa nominal dan rekening tujuan.');
  await window.sb.from('withdrawals').insert([{ driver_id: st.user.id, amount, bank_info: bankInfo, status: 'pending' }]);
  alert('Pengajuan penarikan saldo terkirim!'); renderWalletOrPromoTab();
}

async function topupDriver(id, bal) {
  const newBal = Number(bal) + 50000;
  await window.sb.from('profiles').update({ wallet_balance: newBal }).eq('id', id);
  await window.sb.from('wallet_transactions').insert([{ user_id: id, type: 'topup', amount: 50000, balance_after: newBal, notes: 'Setoran Deposit Kerja' }]);
  alert('Deposit kerja mitra berhasil ditambah Rp 50.000!'); renderWalletOrPromoTab();
}

async function renderProfileTab() {
  const st = window.DOPEN_STATE;
  const p = st.profile;

  if (p.role !== 'admin') {
    const tier = p.role === 'driver' ? getDriverTierBadge(p.total_trips, p.avg_rating) : null;
    document.getElementById('rolePanel').innerHTML = `
      <div class="text-center py-2 mb-3">
        <div class="w-14 h-14 bg-dopen text-white text-xl font-extrabold rounded-full flex items-center justify-center mx-auto mb-2">${p.full_name.charAt(0).toUpperCase()}</div>
        <h3 class="font-bold text-base text-slate-800">${p.full_name}</h3>
        <p class="text-xs text-slate-500 uppercase font-semibold">${p.role} • ${p.phone || '-'}</p>
        ${tier ? `<div class="mt-1 inline-block px-3 py-0.5 rounded-full bg-blue-50 text-dopen border border-blue-200 text-[11px] font-bold">${DOPEN_ICONS.shield} ${tier.tierName} (${tier.pct}% Kepuasan)</div>` : ''}
      </div>

      <div class="bg-blue-50/70 border border-blue-200 rounded-2xl p-3 mb-3 text-xs space-y-2">
        <div class="font-bold text-dopen">${DOPEN_ICONS.shield} Nomor Kontak Darurat (Keluarga)</div>
        <div class="flex gap-2">
          <input id="emergencyContactInput" type="tel" value="${p.emergency_contact || ''}" placeholder="No. WA Keluarga / Wali" class="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg" />
          <button onclick="saveEmergencyContact()" class="bg-dopen text-white px-3 py-1.5 rounded-lg font-bold shrink-0">Simpan</button>
        </div>
      </div>

      <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3 mb-4 text-[11px] text-slate-600 space-y-1.5">
        <div class="font-bold text-slate-800 text-xs">Standar Perlindungan & Jalur Sanggahan Dopen:</div>
        <div>• <strong>Perlindungan Pelanggan:</strong> Garansi penggantian kerusakan paket hingga Rp 250.000 & foto bukti serah-terima.</div>
        <div>• <strong>Perlindungan Mitra Rider:</strong> Jaminan kecelakaan kerja BPJS Ketenagakerjaan BPU, batas talangan tunai Rp 100rb, & proteksi order fiktif.</div>
        <div>• <strong>Jalur Komplain & Sanggahan:</strong> Mitra dapat menyanggah penilaian tidak adil atau kendala lapangan dengan mengirim <strong>Kode Order</strong> ke WhatsApp Posko Admin Dopen.</div>
      </div>

      <button onclick="logoutUser()" class="w-full bg-slate-100 text-slate-700 font-bold py-3 rounded-xl border border-slate-200 text-xs">Keluar dari Akun Dopen</button>
    `;
    return;
  }

  const { data: zones } = await window.sb.from('service_zones').select('*').order('created_at', { ascending: true });
  document.getElementById('rolePanel').innerHTML = `
    <h3 class="font-bold text-base text-dopen mb-3">Perluasan Wilayah & Tarif Dopen</h3>
    <div class="space-y-2 mb-4">
      ${(zones || []).map(z => `<div class="p-3 bg-slate-50 border rounded-xl text-xs"><strong>${z.zone_name}</strong> (Komisi ${z.commission_pct}%)</div>`).join('')}
    </div>
    <div class="bg-blue-50/70 border border-blue-200 rounded-2xl p-3 mb-4 space-y-2 text-xs">
      <div class="font-bold text-dopen">Buka Wilayah Layanan Baru</div>
      <input id="newZoneName" type="text" placeholder="Nama Kota/Kab" class="w-full px-3 py-2 bg-white border rounded-lg" />
      <div class="grid grid-cols-2 gap-2">
        <input id="newZoneLat" type="number" step="any" placeholder="Latitude" class="w-full px-3 py-2 bg-white border rounded-lg" />
        <input id="newZoneLng" type="number" step="any" placeholder="Longitude" class="w-full px-3 py-2 bg-white border rounded-lg" />
      </div>
      <button onclick="createNewZone()" class="w-full bg-dopen text-white font-bold py-2.5 rounded-xl">Simpan Wilayah Baru</button>
    </div>
    <button onclick="logoutUser()" class="w-full bg-slate-200 text-slate-700 font-bold py-2.5 rounded-xl text-xs">Keluar dari Akun Admin</button>
  `;
}

async function saveEmergencyContact() {
  const val = document.getElementById('emergencyContactInput').value.trim();
  await window.sb.from('profiles').update({ emergency_contact: val }).eq('id', window.DOPEN_STATE.user.id);
  await refreshProfile();
  alert('Kontak darurat keluarga berhasil disimpan!');
}

async function createNewZone() {
  const name = document.getElementById('newZoneName').value.trim();
  const lat = Number(document.getElementById('newZoneLat').value);
  const lng = Number(document.getElementById('newZoneLng').value);
  if (!name || !lat || !lng) return alert('Nama wilayah, Latitude, dan Longitude wajib diisi!');
  await window.sb.from('service_zones').insert([{ zone_name: name, center_lat: lat, center_lng: lng, is_active: true }]);
  alert(`Wilayah ${name} resmi dibuka!`); renderProfileTab();
}

async function renderMerchantOrders() {
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');
  const { data: shop } = await window.sb.from('merchants').select('*').eq('owner_id', st.user.id).single();

  if (!shop) {
    panel.innerHTML = `
      <h3 class="font-bold text-sm text-dopen mb-2">Buka Lapak Pasar / UMKM Anda</h3>
      <p class="text-xs text-slate-500 mb-3">0% potongan harga dagangan! Isi data lapak agar warga sekitar dapat memesan langsung.</p>
      <div class="space-y-2 text-xs">
        <input id="shopNameInput" type="text" placeholder="Nama Lapak / Warung" class="w-full px-3 py-2 border border-slate-200 rounded-xl" />
        <select id="shopCatInput" class="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
          <option value="Sayur & Bumbu">Sayur & Bumbu Dapur</option>
          <option value="Buah Segar">Buah Segar</option>
          <option value="Ikan & Lauk">Ikan & Lauk Segar</option>
          <option value="Kuliner">Kuliner & Makanan Siap Saji</option>
          <option value="Kios & Sembako">Kios & Sembako</option>
        </select>
        <input id="shopAddrInput" type="text" placeholder="Lokasi Lapak" class="w-full px-3 py-2 border border-slate-200 rounded-xl" />
        <button onclick="saveMerchantProfile()" class="w-full bg-dopen text-white font-bold py-2.5 rounded-xl">Simpan & Buka Lapak</button>
      </div>
    `;
    return;
  }

  const { data: orders } = await window.sb.from('orders').select('*').eq('merchant_id', shop.id).in('status', ['searching', 'accepted', 'arrived_pickup', 'on_trip']).order('created_at', { ascending: false });

  panel.innerHTML = `
    <div class="flex justify-between items-center mb-3 pb-2 border-b border-slate-200">
      <div>
        <h3 class="font-bold text-sm text-slate-800">${shop.shop_name}</h3>
        <p class="text-[11px] text-dopen font-semibold">${shop.category} • ${shop.address}</p>
      </div>
      <button onclick="toggleMerchantOpen('${shop.id}', ${shop.is_open})" class="px-3 py-1.5 rounded-full text-xs font-bold ${shop.is_open ? 'bg-dopen text-white' : 'bg-slate-200 text-slate-600'}">
        ${shop.is_open ? 'LAPAK BUKA' : 'TUTUP'}
      </button>
    </div>
    <div class="space-y-2">
      ${(orders || []).map(o => `
        <div class="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs">
          <div class="flex justify-between font-bold mb-1"><span class="text-dopen">${o.order_code}</span><span>Belanja: Rp ${Number(o.food_subtotal).toLocaleString('id-ID')}</span></div>
          <p class="font-semibold text-slate-800 mb-1">Pesanan: ${o.item_description}</p>
          <p class="text-[11px] text-slate-500">Status Pengantar: <strong class="uppercase">${o.status}</strong></p>
        </div>
      `).join('') || '<p class="text-xs text-slate-400 text-center py-6 bg-slate-50 rounded-xl">Belum ada pesanan masuk.</p>'}
    </div>
  `;
}

async function saveMerchantProfile() {
  const st = window.DOPEN_STATE;
  const name = document.getElementById('shopNameInput').value.trim();
  const cat = document.getElementById('shopCatInput').value;
  const addr = document.getElementById('shopAddrInput').value.trim();
  if (!name || !addr) return alert('Nama lapak dan lokasi wajib diisi!');
  await window.sb.from('merchants').insert([{
    owner_id: st.user.id, shop_name: name, category: cat, address: addr,
    lat: st.pickupCoords.lat, lng: st.pickupCoords.lng, is_open: true
  }]);
  renderMerchantOrders();
}

async function toggleMerchantOpen(shopId, current) {
  await window.sb.from('merchants').update({ is_open: !current }).eq('id', shopId);
  renderMerchantOrders();
}

async function addMerchantProduct(merchantId) {
  const name = document.getElementById('prodNameInput').value.trim();
  const price = Number(document.getElementById('prodPriceInput').value);
  const unit = document.getElementById('prodUnitInput').value;
  const fileInput = document.getElementById('prodPhotoInput');
  const btn = document.getElementById('btnAddProd');
  if (!name || !price) return alert('Nama dagangan dan harga wajib diisi!');
  btn.disabled = true; btn.innerText = 'Mengunggah foto...';
  try {
    const compressedImg = fileInput.files[0] ? await compressProductImage(fileInput.files[0]) : null;
    await window.sb.from('merchant_products').insert([{ merchant_id: merchantId, name, price, unit, image_url: compressedImg, is_available: true }]);
    renderHistoryTab();
  } finally { btn.disabled = false; }
}

async function toggleProductStock(prodId, current) {
  await window.sb.from('merchant_products').update({ is_available: !current }).eq('id', prodId);
  renderHistoryTab();
}

async function deleteMerchantProduct(prodId) {
  await window.sb.from('merchant_products').delete().eq('id', prodId);
  renderHistoryTab();
}

async function renderAdminHome() {
  const { data: orders } = await window.sb.from('orders').select('*');
  const { data: onlineDrivers } = await window.sb.from('driver_locations').select('*').eq('is_online', true);
  const sosOrders = (orders || []).filter(o => o.sos_alert && o.status !== 'completed' && o.status !== 'cancelled');
  const completed = (orders || []).filter(o => o.status === 'completed');
  const omzet = completed.reduce((s, o) => s + Number(o.gross_fare), 0);
  const komisi = completed.reduce((s, o) => s + Number(o.platform_fee), 0);

  document.getElementById('rolePanel').innerHTML = `
    ${sosOrders.length > 0 ? `
      <div class="bg-slate-900 text-white p-3 rounded-2xl mb-3 text-xs">
        <div class="font-extrabold mb-1">${DOPEN_ICONS.shield} PERINGATAN SOS / KENDALA (${sosOrders.length})</div>
        ${sosOrders.map(s => `<div>Order <strong>${s.order_code}</strong> • ${s.incident_note || s.dropoff_address}</div>`).join('')}
      </div>
    ` : ''}
    <h3 class="font-bold text-sm text-dopen mb-3">Ringkasan Operasional Dopen</h3>
    <div class="grid grid-cols-3 gap-2 text-center mb-3">
      <div class="bg-blue-50 p-2.5 rounded-xl border border-blue-100">
        <div class="text-[10px] text-slate-500">Omzet Ongkir</div>
        <div class="font-extrabold text-xs text-dopen mt-0.5">Rp ${omzet.toLocaleString('id-ID')}</div>
      </div>
      <div class="bg-slate-100 p-2.5 rounded-xl border border-slate-200">
        <div class="text-[10px] text-slate-500">Komisi Dopen</div>
        <div class="font-extrabold text-xs text-slate-800 mt-0.5">Rp ${komisi.toLocaleString('id-ID')}</div>
      </div>
      <div class="bg-white p-2.5 rounded-xl border border-slate-200">
        <div class="text-[10px] text-slate-500">Mitra Online</div>
        <div class="font-extrabold text-xs text-dopen mt-0.5">${(onlineDrivers || []).length} Aktif</div>
      </div>
    </div>
  `;
}

checkSession();
