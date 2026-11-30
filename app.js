// app.js - Dopen v2.0 Complete (Transparent Digitek Logo, 5 Floating Nav Dock & Dopen Pay QR Scanner)
let isRegisterMode = false;
let gpsInterval = null;
let wakeLock = null;
let selectedMerchant = null;
let selectedShopCategory = 'Semua';
let productSearchQuery = '';
let foodCart = {};
let gallonQty = 1;
let gallonDepotMode = 'nearest';
let selectedPraiseStatus = 'puas';
let selectedBadges = [];
let isZoneAvailable = true;
let showCancelModal = false;
let pinnedAnnouncement = '';
let extraStops = [];
let html5QrScanner = null;

// OTOMATIS MENGHILANGKAN BACKGROUND PUTIH PADA LOGO LOGIN AGAR TRANSPARAN & DIGITEK
function renderTransparentDigitekLogo() {
  const img = document.getElementById('rawLogoSource');
  const canvas = document.getElementById('cleanLogoCanvas');
  if (!img || !canvas) return;

  const drawClean = () => {
    canvas.width = img.naturalWidth || 600;
    canvas.height = img.naturalHeight || 260;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    try {
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        // Ubah piksel putih/abu sangat terang menjadi transparan mulus
        if (r > 235 && g > 235 && b > 235) {
          data[i + 3] = 0;
        } else if (r > 210 && g > 210 && b > 210) {
          data[i + 3] = Math.max(0, 255 - ((r - 210) * 10));
        }
      }
      ctx.putImageData(imgData, 0, 0);
    } catch (e) {}
  };

  if (img.complete && img.naturalWidth > 0) drawClean();
  else img.onload = drawClean;
}

const DOPEN_ICONS = {
  motor3d: `<svg class="w-9 h-9 mx-auto drop-shadow-md" viewBox="0 0 64 64">
    <defs><linearGradient id="gBlue" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#38BDF8"/><stop offset="100%" stop-color="#1264D8"/></linearGradient></defs>
    <circle cx="16" cy="46" r="9" fill="#1E293B" stroke="#94A3B8" stroke-width="2"/><circle cx="16" cy="46" r="4" fill="#CBD5E1"/>
    <circle cx="48" cy="46" r="9" fill="#1E293B" stroke="#94A3B8" stroke-width="2"/><circle cx="48" cy="46" r="4" fill="#CBD5E1"/>
    <path d="M16 46 L26 30 L40 30 L48 46" fill="none" stroke="url(#gBlue)" stroke-width="5" stroke-linecap="round"/>
    <path d="M22 28 C28 22, 38 22, 42 28 L38 35 L20 35 Z" fill="url(#gBlue)"/>
    <circle cx="41" cy="20" r="4" fill="#FBBF24"/>
  </svg>`,
  mobil3d: `<svg class="w-9 h-9 mx-auto drop-shadow-md" viewBox="0 0 64 64">
    <defs><linearGradient id="gCar" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#60A5FA"/><stop offset="100%" stop-color="#1264D8"/></linearGradient></defs>
    <path d="M12 32 L18 20 C20 17, 23 16, 27 16 L37 16 C41 16, 44 17, 46 20 L52 32 Z" fill="#93C5FD"/>
    <rect x="8" y="30" width="48" height="14" rx="6" fill="url(#gCar)"/>
    <circle cx="18" cy="45" r="7" fill="#1E293B" stroke="#CBD5E1" stroke-width="2"/>
    <circle cx="46" cy="45" r="7" fill="#1E293B" stroke="#CBD5E1" stroke-width="2"/>
    <rect x="11" y="34" width="6" height="4" rx="2" fill="#FBBF24"/><rect x="47" y="34" width="6" height="4" rx="2" fill="#FBBF24"/>
  </svg>`,
  kurir3d: `<svg class="w-9 h-9 mx-auto drop-shadow-md" viewBox="0 0 64 64">
    <polygon points="32,10 54,21 32,32 10,21" fill="#FBBF24"/>
    <polygon points="10,21 32,32 32,54 10,43" fill="#D97706"/>
    <polygon points="54,21 32,32 32,54 54,43" fill="#F59E0B"/>
    <polygon points="22,15 44,26 39,29 17,18" fill="#1264D8"/>
  </svg>`,
  umkm3d: `<svg class="w-9 h-9 mx-auto drop-shadow-md" viewBox="0 0 64 64">
    <rect x="12" y="28" width="40" height="24" rx="4" fill="#DBEAFE" stroke="#1264D8" stroke-width="2"/>
    <path d="M8 28 L14 14 L50 14 L56 28 Z" fill="#1264D8"/>
    <path d="M8 28 Q16 34 24 28 Q32 34 40 28 Q48 34 56 28" fill="#FBBF24"/>
    <rect x="26" y="36" width="12" height="16" rx="2" fill="#1264D8"/>
  </svg>`,
  titip3d: `<svg class="w-9 h-9 mx-auto drop-shadow-md" viewBox="0 0 64 64">
    <path d="M16 24 L48 24 L44 50 C43 52, 41 54, 39 54 L25 54 C23 54, 21 52, 20 50 Z" fill="#1264D8"/>
    <path d="M23 24 C23 14, 41 14, 41 24" fill="none" stroke="#FBBF24" stroke-width="4" stroke-linecap="round"/>
    <circle cx="27" cy="36" r="4" fill="#4ADE80"/><circle cx="37" cy="38" r="4" fill="#F87171"/>
  </svg>`,
  galon3d: `<svg class="w-9 h-9 mx-auto drop-shadow-md" viewBox="0 0 64 64">
    <defs><linearGradient id="gWater" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#7DD3FC"/><stop offset="100%" stop-color="#0284C7"/></linearGradient></defs>
    <rect x="25" y="8" width="14" height="6" rx="2" fill="#1264D8"/>
    <path d="M22 14 L42 14 L46 24 L46 50 C46 53, 43 56, 40 56 L24 56 C21 56, 18 53, 18 50 L18 24 Z" fill="url(#gWater)" stroke="#BAE6FD" stroke-width="2"/>
    <rect x="18" y="32" width="28" height="8" fill="#FFFFFF" opacity="0.55"/>
  </svg>`,
  scanQr: `<svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><line x1="7" y1="12" x2="17" y2="12"/></svg>`,
  camera: `<svg class="w-5 h-5 inline mr-1 -mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>`,
  shield: `<svg class="w-4 h-4 inline mr-1 -mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
  share: `<svg class="w-4 h-4 inline mr-1 -mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>`,
  pin: `<svg class="w-4 h-4 inline mr-1 -mt-0.5 text-amber-500" viewBox="0 0 24 24" fill="currentColor"><path d="M16 3H8v2h1v6l-2 2v2h4v6l1 1 1-1v-6h4v-2l-2-2V5h1V3z"/></svg>`,
  thumbUp: `<svg class="w-5 h-5 inline mr-1 -mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2h0a3.13 3.13 0 0 1 3 3.88Z"/></svg>`,
  thumbDown: `<svg class="w-5 h-5 inline mr-1 -mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 14V2"/><path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22h0a3.13 3.13 0 0 1-3-3.88Z"/></svg>`,
  navHome: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>`,
  navHistory: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/></svg>`,
  navWallet: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/></svg>`,
  navProfile: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  qris: `<svg class="w-5 h-5 inline mr-1 -mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3"/><path d="M21 21v.01"/><path d="M12 7v3a2 2 0 0 1-2 2H7"/><path d="M3 12h.01"/><path d="M12 3h.01"/><path d="M12 16v.01"/><path d="M16 12h1"/><path d="M21 12v.01"/><path d="M12 21v-1"/></svg>`,
  bell: `<svg class="w-4 h-4 inline mr-1 -mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`
};

// =========================================================================
// FITUR DOPEN PAY QR SCANNER (DRIVER SCAN QR CUSTOMER -> POTONG SALDO)
// =========================================================================
function startDopenQrScanner() {
  const modal = document.getElementById('qrScannerModal');
  if (!modal) return;
  modal.classList.remove('hidden');

  if (typeof Html5Qrcode === 'undefined') {
    alert('Library kamera scanner belum termuat. Periksa koneksi internet.');
    return;
  }

  html5QrScanner = new Html5Qrcode('qrReaderBox');
  html5QrScanner.start(
    { facingMode: 'environment' },
    { fps: 10, qrbox: { width: 220, height: 220 } },
    async (decodedText) => {
      await stopDopenQrScanner();
      // Format QR Dopen Pay: DOPENPAY|<order_id>|<order_code>|<amount>
      if (decodedText.startsWith('DOPENPAY|')) {
        const parts = decodedText.split('|');
        const orderId = parts[1];
        const orderCode = parts[2];
        const amount = Number(parts[3] || 0);
        // Kirim sinyal permintaan persetujuan potong saldo ke layar Customer
        await window.sb.from('orders').update({ payment_method: 'wallet_qr_request' }).eq('id', orderId);
        alert(`QR Order ${orderCode} (Rp ${amount.toLocaleString('id-ID')}) terbaca! Menunggu Pelanggan menekan Setuju di HP-nya.`);
      } else {
        alert('Kode QR bukan kode pembayaran Dopen Pay yang valid.');
      }
    },
    () => {}
  ).catch(err => {
    alert('Tidak dapat mengakses kamera: ' + err);
    stopDopenQrScanner();
  });
}

async function stopDopenQrScanner() {
  const modal = document.getElementById('qrScannerModal');
  if (modal) modal.classList.add('hidden');
  if (html5QrScanner) {
    try {
      await html5QrScanner.stop();
      html5QrScanner.clear();
    } catch (e) {}
    html5QrScanner = null;
  }
}

async function approveCustomerWalletQrPay(orderId) {
  const st = window.DOPEN_STATE;
  const { data, error } = await window.sb.rpc('pay_order_with_wallet_qr', {
    p_order_id: orderId,
    p_customer_id: st.user.id
  });

  if (error) {
    alert('Gagal memproses pembayaran: ' + error.message);
  } else if (data && !data.success) {
    alert(data.message);
  } else {
    alert('Pembayaran Dopen Pay QR berhasil! Saldo otomatis terpotong.');
    await refreshProfile();
    const { data: updatedOrder } = await window.sb.from('orders').select('*').eq('id', orderId).single();
    if (updatedOrder) st.activeOrder = updatedOrder;
    renderCustomerActiveOrder();
  }
}

// =========================================================================
// PENGATURAN GLOBAL, ZONA GPS & KARTU PROFIL
// =========================================================================
async function loadAppSettings() {
  try {
    const { data } = await window.sb.from('app_settings').select('*');
    if (data) {
      const bgRow = data.find(r => r.setting_key === 'login_bg_url');
      const pinRow = data.find(r => r.setting_key === 'pinned_notice');
      const authEl = document.getElementById('authSection');
      if (bgRow && bgRow.setting_value && authEl) {
        authEl.style.backgroundImage = `url('${bgRow.setting_value}')`;
        authEl.classList.remove('bg-dopen-hero');
      }
      pinnedAnnouncement = pinRow?.setting_value || '';
    }
  } catch (e) {}
}

function getDistanceKmBetween(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function autoDetectActiveZone(lat, lng) {
  const st = window.DOPEN_STATE;
  if (!st.allZones || st.allZones.length === 0) return;

  let nearestZone = null;
  let minDistance = Infinity;

  st.allZones.forEach(z => {
    const dist = getDistanceKmBetween(lat, lng, Number(z.center_lat), Number(z.center_lng));
    if (dist < minDistance) {
      minDistance = dist;
      nearestZone = z;
    }
  });

  if (nearestZone && minDistance <= 45) {
    st.activeZone = nearestZone;
    isZoneAvailable = true;
  } else {
    isZoneAvailable = false;
  }
}

function renderEmbeddedUserStrip() {
  const st = window.DOPEN_STATE;
  const p = st.profile;
  if (!p) return '';
  const roleLabel = p.role === 'merchant' ? 'MITRA UMKM' : p.role.toUpperCase();
  const zoneBadge = isZoneAvailable && st.activeZone ? st.activeZone.zone_name : 'Luar Area';
  const avatarSrc = p.avatar_url || 'icon-dopen.png?v=2';

  return `
    <div class="bg-dopen-hero text-white rounded-2xl p-3.5 mb-3 border-2 border-amber-400 shadow-md">
      <div class="flex justify-between items-center">
        <button onclick="switchTab('profile')" title="Klik untuk ubah foto & identitas" class="flex items-center gap-2.5 text-left group">
          <div class="w-12 h-12 rounded-2xl bg-white p-0.5 border-2 border-amber-400 flex items-center justify-center shrink-0 overflow-hidden relative shadow group-hover:scale-105 transition">
            <img src="${avatarSrc}" alt="Profil" class="w-full h-full object-cover rounded-xl" />
            <span class="absolute bottom-0 right-0 bg-amber-400 text-slate-900 text-[8px] font-black px-1 rounded-tl">✎</span>
          </div>
          <div>
            <div class="font-extrabold text-sm leading-tight group-hover:text-amber-300 transition">${p.full_name}</div>
            <div class="flex items-center gap-1.5 mt-1">
              <span class="px-2 py-0.5 rounded-md bg-amber-400 text-slate-900 font-extrabold text-[10px] tracking-wide">${roleLabel}</span>
              <span class="text-[10px] text-amber-200 font-semibold">• ${zoneBadge}</span>
            </div>
          </div>
        </button>
        <div class="text-right">
          <div class="text-[10px] text-amber-200 font-semibold">Saldo Dopen</div>
          <div class="text-sm font-black text-white">Rp ${Number(p.wallet_balance).toLocaleString('id-ID')}</div>
        </div>
      </div>
    </div>

    ${pinnedAnnouncement ? `
      <div class="bg-amber-50 border-2 border-amber-400 rounded-2xl px-3.5 py-2.5 mb-3.5 flex items-start gap-2 text-xs text-slate-800 shadow-sm">
        <div class="shrink-0 mt-0.5">${DOPEN_ICONS.pin}</div>
        <div class="font-semibold leading-snug">${pinnedAnnouncement}</div>
      </div>
    ` : ''}
  `;
}

function getDriverTierBadge(trips, ratingScore) {
  const t = Number(trips) || 0;
  const pct = Math.min(100, Math.round((Number(ratingScore || 5) / 5) * 100));
  let tierName = 'Mitra Baru';
  if (t >= 50 && pct >= 90) tierName = 'Mitra Jawara';
  else if (t >= 10 && pct >= 80) tierName = 'Mitra Andalan';
  return { tierName, pct };
}

function compressProductImage(file, maxW = 420) {
  return new Promise((resolve) => {
    if (!file) return resolve(null);
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, maxW / img.width);
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.75));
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
  document.getElementById('authTitle').innerText = isRegisterMode ? 'Daftar Akun Baru' : 'Masuk Akun';
  document.getElementById('btnSubmitAuth').innerText = isRegisterMode ? 'Daftar Sekarang' : 'Masuk';
  document.getElementById('toggleText').innerText = isRegisterMode ? 'Sudah punya akun?' : 'Belum punya akun?';
  document.getElementById('toggleBtn').innerText = isRegisterMode ? 'Masuk' : 'Daftar Baru';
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
    btn.innerText = isRegisterMode ? 'Daftar Sekarang' : 'Masuk';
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
  if (profile) st.profile = profile;
}

async function checkSession() {
  renderTransparentDigitekLogo();
  await loadAppSettings();
  const { data: { session } } = await window.sb.auth.getSession();
  if (!session) return;

  const st = window.DOPEN_STATE;
  st.user = session.user;

  document.getElementById('authSection').classList.add('hidden');
  document.getElementById('appSection').classList.remove('hidden');
  document.getElementById('bottomNav').classList.remove('hidden');

  const { data: zones } = await window.sb.from('service_zones').select('*').eq('is_active', true).order('created_at', { ascending: true });
  if (zones && zones.length > 0) {
    st.allZones = zones;
    st.activeZone = zones[0];
  }

  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(pos => {
      st.pickupCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      autoDetectActiveZone(pos.coords.latitude, pos.coords.longitude);
      if (st.currentTab === 'home') renderHomeTab();
    }, () => {
      autoDetectActiveZone(st.pickupCoords.lat, st.pickupCoords.lng);
    });
  }

  await refreshProfile();
  renderNavigation();
  switchTab('home');
  subscribeRealtime();
}

// =========================================================================
// 5 FLOATING DOCK NAVIGATION CANGGIH (TERMASUK TOMBOL TENGAH SCAN / BAYAR QR)
// =========================================================================
function renderNavigation() {
  const role = window.DOPEN_STATE.profile?.role || 'customer';
  const nav = document.getElementById('bottomNav');
  const desktopNav = document.getElementById('desktopNavItems');

  const menus = role === 'driver' ? [
    { id: 'home', icon: DOPEN_ICONS.navHome, label: 'Radar' },
    { id: 'history', icon: DOPEN_ICONS.navHistory, label: 'Riwayat' },
    { id: 'scan_qr', icon: DOPEN_ICONS.scanQr, label: 'Scan QR', isCenter: true },
    { id: 'wallet', icon: DOPEN_ICONS.navWallet, label: 'Dompet' },
    { id: 'profile', icon: DOPEN_ICONS.navProfile, label: 'Identitas' }
  ] : role === 'merchant' ? [
    { id: 'home', icon: DOPEN_ICONS.navHome, label: 'Pesanan' },
    { id: 'history', icon: DOPEN_ICONS.navHistory, label: 'Dagangan' },
    { id: 'wallet', icon: DOPEN_ICONS.navWallet, label: 'Lapak' },
    { id: 'profile', icon: DOPEN_ICONS.navProfile, label: 'Identitas' }
  ] : role === 'admin' ? [
    { id: 'home', icon: DOPEN_ICONS.navHome, label: 'Pantau' },
    { id: 'history', icon: DOPEN_ICONS.navHistory, label: 'Audit' },
    { id: 'wallet', icon: DOPEN_ICONS.navWallet, label: 'Mitra' },
    { id: 'profile', icon: DOPEN_ICONS.navProfile, label: 'Pengaturan' }
  ] : [
    { id: 'home', icon: DOPEN_ICONS.navHome, label: 'Pesan' },
    { id: 'history', icon: DOPEN_ICONS.navHistory, label: 'Aktivitas' },
    { id: 'pay_qr', icon: DOPEN_ICONS.scanQr, label: 'Bayar QR', isCenter: true },
    { id: 'wallet', icon: DOPEN_ICONS.navWallet, label: 'Promo' },
    { id: 'profile', icon: DOPEN_ICONS.navProfile, label: 'Identitas' }
  ];

  nav.innerHTML = menus.map(m => {
    if (m.isCenter) {
      const action = m.id === 'scan_qr' ? 'startDopenQrScanner()' : "switchTab('home')";
      return `
        <button onclick="${action}" class="mx-1 -mt-5 w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-500 text-slate-900 border-2 border-white shadow-[0_6px_20px_rgba(251,191,36,0.65)] flex flex-col items-center justify-center transition active:scale-95 shrink-0">
          ${m.icon}
          <span class="font-black text-[9px] mt-0.5 uppercase tracking-tight">${m.label}</span>
        </button>
      `;
    }
    return `
      <button onclick="switchTab('${m.id}')" id="nav-${m.id}" class="flex-1 py-2 px-1 rounded-2xl flex flex-col items-center justify-center transition-all text-blue-200/80">
        <div class="mb-0.5">${m.icon}</div>
        <span class="font-bold text-[10px] tracking-wide">${m.label}</span>
      </button>
    `;
  }).join('');

  if (desktopNav) {
    desktopNav.innerHTML = menus.filter(m => !m.isCenter).map(m => `
      <button onclick="switchTab('${m.id}')" id="dnav-${m.id}" class="w-full px-4 py-3.5 rounded-2xl flex items-center gap-3.5 text-sm font-bold transition text-blue-100 hover:bg-white/10 border-2 border-transparent">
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
      if (id === tabId) {
        el.classList.add('nav-pill-active');
        el.classList.remove('text-blue-200/80');
      } else {
        el.classList.remove('nav-pill-active');
        el.classList.add('text-blue-200/80');
      }
    }
    const del = document.getElementById(`dnav-${id}`);
    if (del) {
      del.classList.toggle('bg-white', id === tabId);
      del.classList.toggle('text-dopen', id === tabId);
      del.classList.toggle('border-amber-400', id === tabId);
      del.classList.toggle('text-blue-100', id !== tabId);
      del.classList.toggle('border-transparent', id !== tabId);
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
        if (st.activeOrder.status === 'completed' || st.activeOrder.payment_status === 'paid') await refreshProfile();
        if (st.currentTab === 'home') renderCustomerActiveOrder();
      } else if (st.profile.role === 'driver') {
        if (payload.eventType === 'INSERT' && payload.new.status === 'searching' && st.isDriverOnline) playDopenRingtone();
        if (payload.eventType === 'UPDATE' && payload.new.payment_status === 'paid' && payload.new.driver_id === st.user.id) {
          await refreshProfile();
          if (st.currentTab === 'home') renderDriverHome();
        }
        if (payload.eventType === 'UPDATE' && payload.new.status === 'cancelled' && payload.new.driver_id === st.user.id) {
          await refreshProfile();
          if (st.currentTab === 'home') renderDriverHome();
          if (Number(payload.new.cancel_compensation) > 0) {
            alert(`Pesanan ${payload.new.order_code} dibatalkan pelanggan (${payload.new.cancel_reason || '-'}). Kompensasi bensin Rp ${Number(payload.new.cancel_compensation).toLocaleString('id-ID')} otomatis masuk ke saldo dompet Anda!`);
          }
        } else if (st.currentTab === 'home') {
          loadDriverOrders();
        }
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
  extraStops = [];
  renderCustomerForm();
  if ((type === 'ojek_motor' || type === 'mobil' || type === 'kurir_barang') && window.DOPEN_STATE.dropoffCoords) {
    calculateRouteAndFare();
  }
}

async function renderCustomerForm() {
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');

  if (!isZoneAvailable) {
    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}
      <div class="bg-blue-50 border-2 border-amber-400 rounded-2xl p-5 text-center space-y-2">
        <div class="text-base font-black text-dopen">Wilayah Belum Aktif</div>
        <p class="text-sm text-slate-600">Layanan Dopen belum dibuka di lokasi Anda saat ini. Silakan tunggu pengumuman resmi pembukaan kota berikutnya.</p>
      </div>
    `;
    return;
  }

  panel.innerHTML = `
    ${renderEmbeddedUserStrip()}

    <div class="grid grid-cols-3 gap-2.5 mb-4">
      <button onclick="selectService('ojek_motor')" class="h-24 p-2 rounded-2xl flex flex-col items-center justify-center text-center menu-emboss ${st.selectedService === 'ojek_motor' ? 'menu-emboss-active text-dopen' : 'text-slate-700'}">
        ${DOPEN_ICONS.motor3d}
        <div class="text-xs font-extrabold mt-1 leading-tight">Motor</div>
      </button>
      <button onclick="selectService('mobil')" class="h-24 p-2 rounded-2xl flex flex-col items-center justify-center text-center menu-emboss ${st.selectedService === 'mobil' ? 'menu-emboss-active text-dopen' : 'text-slate-700'}">
        ${DOPEN_ICONS.mobil3d}
        <div class="text-xs font-extrabold mt-1 leading-tight">Mobil</div>
      </button>
      <button onclick="selectService('kurir_barang')" class="h-24 p-2 rounded-2xl flex flex-col items-center justify-center text-center menu-emboss ${st.selectedService === 'kurir_barang' ? 'menu-emboss-active text-dopen' : 'text-slate-700'}">
        ${DOPEN_ICONS.kurir3d}
        <div class="text-xs font-extrabold mt-1 leading-tight">Kurir</div>
      </button>
      <button onclick="selectService('dopen_food')" class="h-24 p-2 rounded-2xl flex flex-col items-center justify-center text-center menu-emboss ${st.selectedService === 'dopen_food' ? 'menu-emboss-active text-dopen' : 'text-slate-700'}">
        ${DOPEN_ICONS.umkm3d}
        <div class="text-xs font-extrabold mt-1 leading-tight">UMKM</div>
      </button>
      <button onclick="selectService('titip_belanja')" class="h-24 p-2 rounded-2xl flex flex-col items-center justify-center text-center menu-emboss ${st.selectedService === 'titip_belanja' ? 'menu-emboss-active text-dopen' : 'text-slate-700'}">
        ${DOPEN_ICONS.titip3d}
        <div class="text-xs font-extrabold mt-1 leading-tight">Titip Belanja</div>
      </button>
      <button onclick="selectService('isi_galon')" class="h-24 p-2 rounded-2xl flex flex-col items-center justify-center text-center menu-emboss ${st.selectedService === 'isi_galon' ? 'menu-emboss-active text-dopen' : 'text-slate-700'}">
        ${DOPEN_ICONS.galon3d}
        <div class="text-xs font-extrabold mt-1 leading-tight">Galon PP</div>
      </button>
    </div>

    <div id="serviceDynamicArea"></div>
  `;

  if (st.selectedService === 'dopen_food') await renderDopenUmkmCatalog();
  else if (st.selectedService === 'titip_belanja') renderTitipBelanjaForm();
  else if (st.selectedService === 'isi_galon') renderDopenGalonForm();
  else renderTransportAndCourierArea();
}

function renderTitipBelanjaForm() {
  const area = document.getElementById('serviceDynamicArea');
  area.innerHTML = `
    <div class="bg-blue-50/70 border-2 border-amber-300 rounded-2xl p-3.5 space-y-2.5 text-sm">
      <div class="font-extrabold text-dopen">Titip Belanja Pasar & Kios</div>
      <p class="text-xs text-slate-600">Ketik nama pasar/kios dan daftar belanjaan Anda (maksimal talangan tunai Rp 100.000).</p>
      <input id="titipMarketName" type="text" placeholder="Nama Pasar / Kios (cth: Pasar Oebobo)" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl" />
      <textarea id="titipListInput" rows="3" placeholder="Daftar belanjaan (cth: Kangkung 2 ikat, Tomat 1 tumpuk)" class="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl"></textarea>
      <input id="titipBudgetInput" type="number" placeholder="Perkiraan total belanja Rp (maks. 100.000)" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl" />
      <button onclick="submitTitipBelanjaOrder()" class="w-full bg-dopen text-white font-extrabold py-3.5 rounded-2xl border-2 border-amber-400 shadow">
        Pesan Titip Belanja Sekarang
      </button>
    </div>
  `;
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
    dropoff_address: `Antar ke Lokasi Pembeli`,
    dropoff_lat: st.pickupCoords.lat,
    dropoff_lng: st.pickupCoords.lng,
    item_description: `${listText} (Est: Rp ${budget.toLocaleString('id-ID')})`,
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
    <div class="bg-blue-50/70 border-2 border-amber-300 rounded-2xl p-3.5 mb-3 text-sm space-y-3">
      <div class="font-extrabold text-dopen">Isi Galon Pulang-Pergi</div>

      <div class="bg-white p-3 rounded-xl border border-slate-200 flex justify-between items-center">
        <span class="font-bold text-slate-800">Jumlah Galon</span>
        <div class="flex items-center gap-3">
          <button onclick="updateGallonQty(-1)" class="w-8 h-8 rounded-xl bg-slate-200 font-black text-base">-</button>
          <span class="font-black text-lg text-dopen">${gallonQty}</span>
          <button onclick="updateGallonQty(1)" class="w-8 h-8 rounded-xl bg-dopen text-white font-black text-base border border-amber-400">+</button>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-2">
        <button onclick="gallonDepotMode='nearest'; renderDopenGalonForm();" class="py-2.5 px-2 rounded-xl border-2 font-bold text-xs ${gallonDepotMode === 'nearest' ? 'bg-dopen text-white border-amber-400' : 'bg-white text-slate-600 border-slate-200'}">
          Depot Terdekat
        </button>
        <button onclick="gallonDepotMode='custom'; renderDopenGalonForm();" class="py-2.5 px-2 rounded-xl border-2 font-bold text-xs ${gallonDepotMode === 'custom' ? 'bg-dopen text-white border-amber-400' : 'bg-white text-slate-600 border-slate-200'}">
          Depot Langganan
        </button>
      </div>
      ${gallonDepotMode === 'custom' ? `<input id="customDepotInput" type="text" placeholder="Nama & alamat depot..." class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm" />` : ''}

      <input id="gallonHomeAddr" type="text" value="Rumah Saya (${st.pickupCoords.lat.toFixed(4)}, ${st.pickupCoords.lng.toFixed(4)})" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm" />
    </div>

    <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 mb-3 text-sm space-y-1.5">
      <div class="flex justify-between"><span class="text-slate-500">Ongkir PP (${gallonQty} galon)</span><strong>Rp ${totalDeliveryFee.toLocaleString('id-ID')}</strong></div>
      <div class="flex justify-between"><span class="text-slate-500">Est. Isi Air</span><strong>Rp ${refillEstimate.toLocaleString('id-ID')}</strong></div>
      <div class="flex justify-between text-base font-black text-dopen border-t border-slate-200 pt-2"><span>Total Bayar</span><span>Rp ${grandTotal.toLocaleString('id-ID')}</span></div>

      <select id="paymentMethodSelect" class="w-full mt-2 px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm bg-white font-bold text-slate-700">
        <option value="cash">Tunai</option>
        <option value="wallet_qr">Dopen Pay (Potong Saldo QR)</option>
      </select>
    </div>

    <button onclick="submitGallonOrder(${totalDeliveryFee}, ${refillEstimate})" class="w-full bg-dopen hover:bg-blue-700 text-white font-extrabold py-3.5 rounded-2xl border-2 border-amber-400 shadow-lg text-base">
      Pesan Galon Sekarang
    </button>
  `;
}

async function submitGallonOrder(deliveryFee, refillEstimate) {
  const st = window.DOPEN_STATE;
  const homeAddr = document.getElementById('gallonHomeAddr').value.trim();
  const depotName = gallonDepotMode === 'custom'
    ? (document.getElementById('customDepotInput')?.value.trim() || 'Depot Air Langganan')
    : 'Depot Air Terdekat';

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
    pickup_address: `${homeAddr} (${gallonQty} Galon Kosong)`,
    pickup_lat: st.pickupCoords.lat,
    pickup_lng: st.pickupCoords.lng,
    dropoff_address: `${depotName} → ${homeAddr}`,
    dropoff_lat: st.pickupCoords.lat,
    dropoff_lng: st.pickupCoords.lng,
    item_description: `Isi ${gallonQty} Galon PP di ${depotName}`,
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

  if (error) alert('Gagal pesan: ' + error.message);
  else { st.activeOrder = data; renderCustomerActiveOrder(); }
}

function addExtraStop() {
  if (extraStops.length >= 3) return alert('Maksimal 3 titik singgah dalam satu perjalanan.');
  extraStops.push('');
  renderTransportAndCourierArea();
}

function removeExtraStop(idx) {
  extraStops.splice(idx, 1);
  renderTransportAndCourierArea();
}

function updateExtraStopValue(idx, val) {
  extraStops[idx] = val;
}

function renderTransportAndCourierArea() {
  const st = window.DOPEN_STATE;
  const area = document.getElementById('serviceDynamicArea');
  const stopFeePerPoint = 2500;
  const validStopsCount = extraStops.filter(s => s.trim().length > 0).length;
  const extraStopFee = validStopsCount * stopFeePerPoint;
  const totalWithStops = st.finalFare + extraStopFee;

  area.innerHTML = `
    <div class="space-y-2 mb-3 relative">
      <div class="flex gap-2 items-center">
        <span class="w-7 h-7 rounded-full bg-dopen text-white border border-amber-400 text-xs font-black flex items-center justify-center shrink-0">J</span>
        <input id="pickupText" oninput="searchLocation(this.value, 'pickup')" type="text" placeholder="Lokasi jemput..." class="w-full px-3.5 py-2.5 border-2 border-slate-200 focus:border-amber-500 rounded-xl text-sm focus:outline-none" />
        <button onclick="mapClickMode='pickup'; alert('Klik titik jemput di peta!');" class="text-xs bg-slate-100 text-slate-700 px-3 py-2.5 rounded-xl font-bold shrink-0">Peta</button>
      </div>

      ${extraStops.map((stopVal, idx) => `
        <div class="flex gap-2 items-center pl-2">
          <span class="w-6 h-6 rounded-full bg-amber-400 text-slate-900 text-[11px] font-black flex items-center justify-center shrink-0">${idx + 1}</span>
          <input type="text" value="${stopVal}" oninput="updateExtraStopValue(${idx}, this.value)" onblur="renderTransportAndCourierArea()" placeholder="Singgah ke-${idx + 1} (ATM, Kios, Pasar)..." class="w-full px-3 py-2 border-2 border-amber-300 bg-amber-50/40 rounded-xl text-xs font-semibold focus:outline-none" />
          <button onclick="removeExtraStop(${idx})" class="w-7 h-7 rounded-lg bg-slate-200 text-slate-700 font-bold text-xs shrink-0">✕</button>
        </div>
      `).join('')}

      <div class="flex gap-2 items-center">
        <span class="w-7 h-7 rounded-full bg-white text-dopen border-2 border-amber-500 text-xs font-black flex items-center justify-center shrink-0">T</span>
        <input id="dropoffText" oninput="searchLocation(this.value, 'dropoff')" type="text" placeholder="Ketik tujuan akhir..." class="w-full px-3.5 py-2.5 border-2 border-slate-200 focus:border-amber-500 rounded-xl text-sm focus:outline-none" />
        <button onclick="mapClickMode='dropoff'; alert('Klik titik tujuan akhir di peta!');" class="text-xs bg-blue-50 text-dopen border border-amber-300 px-3 py-2.5 rounded-xl font-bold shrink-0">Peta</button>
      </div>

      ${(st.selectedService === 'ojek_motor' || st.selectedService === 'mobil') && extraStops.length < 3 ? `
        <button type="button" onclick="addExtraStop()" class="text-xs font-extrabold text-dopen bg-blue-50 hover:bg-blue-100 border border-amber-300 px-3 py-1.5 rounded-xl">
          + Tambah Titik Singgah (ATM / Kios / Pasar)
        </button>
      ` : ''}

      <div id="addressSuggestions" class="hidden bg-white border-2 border-amber-400 rounded-xl shadow-lg max-h-44 overflow-y-auto z-30"></div>
    </div>

    ${st.selectedService === 'kurir_barang' ? `
      <div class="bg-slate-50 border border-slate-200 p-3 rounded-2xl mb-3 space-y-2">
        <input id="itemDescInput" type="text" placeholder="Jenis barang..." class="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-sm" />
        <div class="grid grid-cols-2 gap-2">
          <input id="recipientNameInput" type="text" placeholder="Nama Penerima" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm" />
          <input id="recipientPhoneInput" type="tel" placeholder="No. HP Penerima" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm" />
        </div>
      </div>
    ` : ''}

    <div id="fareSummaryBox" class="${st.distanceKm > 0 ? '' : 'hidden'} bg-slate-50 border-2 border-amber-300 rounded-2xl p-3.5 mb-3 text-sm">
      <div class="flex justify-between mb-1"><span class="text-slate-500">Jarak Rute</span><strong id="distDisplay">${st.distanceKm} km</strong></div>
      <div class="flex justify-between mb-1"><span class="text-slate-500">Tarif Dasar</span><span id="grossFareDisplay">Rp ${st.grossFare.toLocaleString('id-ID')}</span></div>
      ${validStopsCount > 0 ? `<div class="flex justify-between text-slate-700 mb-1"><span>Biaya Singgah (${validStopsCount} titik)</span><strong>+ Rp ${extraStopFee.toLocaleString('id-ID')}</strong></div>` : ''}
      <div class="flex justify-between text-amber-700 font-semibold mb-2"><span>Diskon Promo</span><span id="discountDisplay">- Rp ${st.discount.toLocaleString('id-ID')}</span></div>
      <div class="flex justify-between text-base font-black text-dopen border-t border-slate-200 pt-2"><span>Total Bayar</span><span id="finalFareDisplay">Rp ${totalWithStops.toLocaleString('id-ID')}</span></div>

      <div class="flex gap-2 mt-2.5">
        <input id="promoInput" type="text" placeholder="Kode promo..." class="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs uppercase bg-white font-bold" />
        <button onclick="applyPromoCode()" class="bg-slate-800 text-white text-xs px-3.5 py-2 rounded-xl font-bold">Pakai</button>
      </div>
      <p id="promoMsg" class="hidden"></p>

      <select id="paymentMethodSelect" class="w-full mt-2.5 px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm bg-white font-bold text-slate-700">
        <option value="cash">Tunai</option>
        <option value="wallet_qr">Dopen Pay (Potong Saldo QR)</option>
      </select>
    </div>

    <button onclick="submitOrder()" class="w-full bg-dopen hover:bg-blue-700 text-white font-extrabold py-3.5 rounded-2xl border-2 border-amber-400 shadow-lg text-base transition">
      Pesan Dopen Sekarang
    </button>
  `;
  syncAddressInputs();
}

async function renderDopenUmkmCatalog() {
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
      <div class="mb-2.5">
        <input type="text" value="${productSearchQuery}" oninput="productSearchQuery=this.value; renderDopenUmkmCatalog();"
          placeholder="Cari produk UMKM, sayur, buah, kuliner..."
          class="w-full px-3.5 py-2.5 bg-slate-50 border-2 border-slate-200 rounded-xl text-sm focus:outline-none focus:border-amber-500" />
      </div>

      ${productSearchQuery.trim().length >= 2 ? `
        <div class="space-y-2 mb-3 max-h-56 overflow-y-auto">
          ${searchedProducts.map(p => `
            <button onclick="openMerchantShop('${p.merchant.id}')" class="w-full text-left p-2.5 bg-white border-2 border-slate-200 hover:border-amber-400 rounded-xl flex gap-3 items-center text-sm">
              ${p.image_url ? `<img src="${p.image_url}" class="w-14 h-14 rounded-xl object-cover border shrink-0" />` : `<div class="w-14 h-14 rounded-xl bg-slate-100 flex items-center justify-center text-dopen shrink-0">${DOPEN_ICONS.umkm3d}</div>`}
              <div class="flex-1 min-w-0">
                <div class="font-bold text-slate-800 truncate">${p.name}</div>
                <div class="text-dopen font-extrabold">Rp ${Number(p.price).toLocaleString('id-ID')} / ${p.unit || 'porsi'}</div>
                <div class="text-xs text-slate-500">${p.merchant.shop_name}</div>
              </div>
            </button>
          `).join('') || '<p class="text-xs text-slate-400 text-center py-4">Produk tidak ditemukan.</p>'}
        </div>
      ` : `
        <div class="flex gap-1.5 overflow-x-auto pb-2 mb-2">
          ${categories.map(c => `
            <button onclick="selectedShopCategory='${c}'; renderDopenUmkmCatalog();" class="px-3 py-1.5 rounded-full text-xs font-bold shrink-0 border-2 transition ${selectedShopCategory === c ? 'bg-dopen text-white border-amber-400' : 'bg-white text-slate-600 border-slate-200'}">
              ${c}
            </button>
          `).join('')}
        </div>

        <div class="space-y-2 max-h-56 overflow-y-auto">
          ${filteredShops.map(s => `
            <button onclick="openMerchantShop('${s.id}')" class="w-full text-left p-3.5 bg-white border-2 border-slate-200 hover:border-amber-400 rounded-2xl flex justify-between items-center transition">
              <div>
                <div class="font-extrabold text-sm text-slate-800">${s.shop_name}</div>
                <div class="text-xs text-amber-600 font-bold">${s.category}</div>
                <div class="text-xs text-slate-500">${s.address}</div>
              </div>
              <span class="text-xs font-extrabold text-dopen bg-blue-50 px-3 py-1.5 rounded-xl border border-amber-300 shrink-0">Buka</span>
            </button>
          `).join('') || '<p class="text-xs text-slate-400 text-center py-6 bg-slate-50 rounded-xl">Belum ada mitra UMKM di kategori ini.</p>'}
        </div>
      `}
    `;
    return;
  }

  const { data: products } = await window.sb.from('merchant_products').select('*').eq('merchant_id', selectedMerchant.id).eq('is_available', true);
  const foodSubtotal = Object.values(foodCart).reduce((sum, item) => sum + (item.price * item.qty), 0);
  const deliveryFee = st.grossFare || 8000;
  const grandTotal = foodSubtotal + deliveryFee;

  area.innerHTML = `
    <div class="bg-blue-50 border-2 border-amber-300 rounded-2xl p-3 mb-3 flex justify-between items-center">
      <div>
        <div class="font-extrabold text-sm text-dopen">${selectedMerchant.shop_name}</div>
        <div class="text-xs text-slate-600">${selectedMerchant.address}</div>
      </div>
      <button onclick="selectedMerchant=null; renderDopenUmkmCatalog();" class="text-xs bg-white text-slate-700 px-3 py-1.5 rounded-xl border border-slate-200 font-bold">Kembali</button>
    </div>

    <div class="space-y-2.5 mb-3 max-h-52 overflow-y-auto">
      ${(products || []).map(p => {
        const qty = foodCart[p.id]?.qty || 0;
        const unitLabel = p.unit || 'porsi';
        return `
          <div class="p-2.5 bg-white border border-slate-200 rounded-2xl flex gap-3 items-center text-sm">
            ${p.image_url ? `<img src="${p.image_url}" class="w-16 h-16 rounded-xl object-cover border shrink-0" />` : `<div class="w-16 h-16 rounded-xl bg-slate-100 flex items-center justify-center text-dopen shrink-0">${DOPEN_ICONS.umkm3d}</div>`}
            <div class="flex-1 min-w-0">
              <div class="font-bold text-slate-800 truncate">${p.name}</div>
              <div class="text-dopen font-extrabold">Rp ${Number(p.price).toLocaleString('id-ID')} <span class="text-slate-400 font-normal text-xs">/ ${unitLabel}</span></div>
              <div class="flex items-center gap-2 mt-1.5">
                ${qty > 0 ? `<button onclick="updateFoodCart('${p.id}', '${p.name.replace(/'/g, "\\'")}', ${p.price}, '${unitLabel}', -1)" class="w-7 h-7 rounded-lg bg-slate-200 font-bold">-</button><span class="font-bold">${qty}</span>` : ''}
                <button onclick="updateFoodCart('${p.id}', '${p.name.replace(/'/g, "\\'")}', ${p.price}, '${unitLabel}', 1)" class="px-3 h-7 rounded-lg bg-dopen text-white font-bold text-xs border border-amber-400">+ Tambah</button>
              </div>
            </div>
          </div>
        `;
      }).join('') || '<p class="text-xs text-slate-400 text-center py-4">Belum ada produk tersedia.</p>'}
    </div>

    <input id="foodDeliveryAddr" type="text" value="Lokasi Saya (${st.pickupCoords.lat.toFixed(4)}, ${st.pickupCoords.lng.toFixed(4)})" class="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm mb-3" />

    <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 mb-3 text-sm space-y-1">
      <div class="flex justify-between"><span class="text-slate-500">Total Belanja</span><strong>Rp ${foodSubtotal.toLocaleString('id-ID')}</strong></div>
      <div class="flex justify-between"><span class="text-slate-500">Ongkir Dopen</span><strong>Rp ${deliveryFee.toLocaleString('id-ID')}</strong></div>
      <div class="flex justify-between text-base font-black text-dopen border-t border-slate-200 pt-1.5"><span>Total Bayar</span><span>Rp ${grandTotal.toLocaleString('id-ID')}</span></div>
      <select id="paymentMethodSelect" class="w-full mt-2 px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white font-bold">
        <option value="cash">Tunai</option>
        <option value="wallet_qr">Dopen Pay (Potong Saldo QR)</option>
      </select>
    </div>

    <button onclick="submitFoodOrder(${foodSubtotal}, ${deliveryFee})" class="w-full bg-dopen text-white font-extrabold py-3.5 rounded-2xl border-2 border-amber-400 text-base shadow">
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
  renderDopenUmkmCatalog();
}

function updateFoodCart(id, name, price, unit, delta) {
  if (!foodCart[id]) foodCart[id] = { name, price: Number(price), unit, qty: 0 };
  foodCart[id].qty += delta;
  if (foodCart[id].qty <= 0) delete foodCart[id];
  renderDopenUmkmCatalog();
}

async function submitFoodOrder(foodSubtotal, deliveryFee) {
  const st = window.DOPEN_STATE;
  const itemsList = Object.values(foodCart);
  if (itemsList.length === 0) return alert('Pilih minimal 1 produk terlebih dahulu!');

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

// =========================================================================
// ORDER AKTIF CUSTOMER + DOPEN PAY QR (SCANNER DRIVER & PERSETUJUAN CUSTOMER)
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
  const st = window.DOPEN_STATE;
  const o = st.activeOrder;
  if (!o) return renderCustomerForm();

  const compPct = Number(st.activeZone?.cancel_compensation_pct ?? 40);
  const rawComp = Math.round((Number(o.gross_fare || 0) * compPct) / 100);
  const estCompensation = (o.driver_id && (o.status === 'accepted' || o.status === 'arrived_pickup'))
    ? Math.min(15000, rawComp)
    : 0;

  let driverCardHtml = '';
  if (o.driver_id) {
    const { data: drv } = await window.sb.from('profiles').select('full_name, total_trips, avg_rating').eq('id', o.driver_id).single();
    const { data: loc } = await window.sb.from('driver_locations').select('plate_number, vehicle_brand').eq('driver_id', o.driver_id).single();
    if (drv) {
      const tier = getDriverTierBadge(drv.total_trips, drv.avg_rating);
      driverCardHtml = `
        <div class="bg-white border-2 border-amber-300 rounded-xl p-3 mt-2.5 flex justify-between items-center">
          <div>
            <div class="font-extrabold text-sm text-slate-800">${drv.full_name}</div>
            <div class="text-xs text-dopen font-bold">${DOPEN_ICONS.shield} ${tier.tierName} • ${tier.pct}%</div>
          </div>
          <div class="text-right">
            <div class="text-sm font-black text-slate-800">${loc?.plate_number || '-'}</div>
            <div class="text-xs text-slate-500">${loc?.vehicle_brand || 'Mitra Dopen'}</div>
          </div>
        </div>
      `;
    }
  }

  const isGalon = o.service_type === 'isi_galon';
  const labels = {
    searching: 'Mencari Mitra terdekat...',
    accepted: isGalon ? 'Mitra menjemput galon kosong...' : 'Mitra menuju titik jemput...',
    arrived_pickup: isGalon ? 'Galon dijemput, menuju depot...' : 'Mitra sudah tiba di lokasi!',
    on_trip: isGalon ? 'Galon terisi, diantar kembali...' : 'Dalam perjalanan ke tujuan...',
    completed: 'Pengantaran Selesai!',
    disputed: 'Dalam Penanganan Posko Dopen'
  };

  // QR Code khusus untuk di-scan oleh Driver menggunakan Dopen Pay QR
  const dopenPayQrData = `DOPENPAY|${o.id}|${o.order_code}|${o.final_fare}`;
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=190x190&color=1264D8&bgcolor=FFFFFF&data=${encodeURIComponent(dopenPayQrData)}`;
  const shareText = encodeURIComponent(`Pantau perjalanan Dopen (${o.order_code}): https://maps.google.com/?q=${o.dropoff_lat},${o.dropoff_lng}`);

  const praiseTags = selectedPraiseStatus === 'puas'
    ? ['Tepat Waktu', 'Berkendara Aman', 'Ramah & Sopan', 'Barang/Galon Utuh']
    : ['Terlambat Jemput', 'Rute Kurang Tepat', 'Kurang Ramah', 'Barang Kurang Sesuai'];

  const canCustomerCancel = o.status === 'searching' || o.status === 'accepted';

  document.getElementById('rolePanel').innerHTML = `
    ${renderEmbeddedUserStrip()}
    <div class="bg-blue-50 border-2 border-amber-400 rounded-2xl p-4 mb-3">
      <div class="flex justify-between items-center mb-1">
        <span class="text-xs font-black text-dopen">${o.order_code}</span>
        <span class="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-dopen text-white border border-amber-400 uppercase">${o.service_type.replace('_', ' ')}</span>
      </div>
      <p class="text-base font-extrabold text-slate-800 mb-2">${labels[o.status] || o.status}</p>
      <div class="text-xs text-slate-600 space-y-1 border-t border-blue-200 pt-2">
        <div><strong>Asal:</strong> ${o.pickup_address}</div>
        ${o.stops_info ? `<div class="text-amber-800 font-bold"><strong>Titik Singgah:</strong> ${o.stops_info}</div>` : ''}
        <div><strong>Tujuan:</strong> ${o.dropoff_address}</div>
        <div class="flex justify-between items-center pt-1.5">
          <span class="text-sm"><strong>Total:</strong> <strong class="text-dopen">Rp ${Number(o.final_fare).toLocaleString('id-ID')}</strong></span>
          <span class="px-2.5 py-0.5 rounded text-xs font-extrabold ${o.payment_status === 'paid' ? 'bg-dopen text-white' : 'bg-white text-slate-700 border border-slate-300'}">
            ${o.payment_status === 'paid' ? 'LUNAS' : 'BELUM BAYAR'}
          </span>
        </div>
      </div>
      ${driverCardHtml}

      ${o.status !== 'completed' && o.status !== 'cancelled' ? `
        <div class="grid grid-cols-2 gap-2 mt-3 pt-2.5 border-t border-blue-200">
          <a href="https://wa.me/?text=${shareText}" target="_blank" class="text-center bg-white text-dopen border border-amber-400 py-2.5 rounded-xl text-xs font-extrabold">
            ${DOPEN_ICONS.share} Bagikan Rute
          </a>
          <button onclick="triggerCustomerSOS('${o.id}')" class="bg-slate-800 text-white py-2.5 rounded-xl text-xs font-extrabold">
            ${DOPEN_ICONS.shield} ${o.sos_alert ? 'SOS TERKIRIM' : 'Darurat SOS'}
          </button>
        </div>
      ` : ''}
    </div>

    <!-- KARTU PEMBAYARAN DOPEN PAY QR (TAMPILKAN QR UNTUK DI-SCAN DRIVER + TOMBOL SETUJU) -->
    ${o.payment_status !== 'paid' && o.status !== 'cancelled' && (o.payment_method === 'wallet_qr' || o.payment_method === 'wallet_qr_request' || o.driver_id) ? `
      <div class="bg-white border-2 border-amber-400 rounded-2xl p-4 mb-3 text-center shadow">
        <div class="text-xs font-black text-dopen uppercase mb-1">${DOPEN_ICONS.qris} Bayar Pakai Saldo (Dopen Pay QR)</div>
        <p class="text-[11px] text-slate-500 mb-2">Minta Mitra Driver scan QR ini atau tekan Setujui Potong Saldo</p>
        <img src="${qrImageUrl}" class="w-40 h-40 mx-auto border-2 border-blue-100 rounded-2xl p-1.5 mb-2.5" />
        <button onclick="approveCustomerWalletQrPay('${o.id}')" class="w-full bg-dopen text-white font-extrabold py-3 rounded-xl text-xs border border-amber-400 shadow">
          Setujui Potong Saldo (Rp ${Number(o.final_fare).toLocaleString('id-ID')})
        </button>
      </div>
    ` : ''}

    ${o.proof_photo_url ? `
      <div class="bg-white border border-slate-200 rounded-2xl p-3 mb-3 text-center">
        <div class="text-xs font-bold text-dopen mb-1.5">Bukti Serah-Terima</div>
        <img src="${o.proof_photo_url}" class="w-full max-h-48 object-cover rounded-xl border" />
      </div>
    ` : ''}

    ${canCustomerCancel && !showCancelModal ? `
      <button onclick="showCancelModal=true; renderCustomerActiveOrder();" class="w-full bg-slate-200 hover:bg-slate-300 text-slate-800 font-extrabold py-3 rounded-2xl text-sm transition">
        Batalkan Pesanan
      </button>
    ` : ''}

    ${canCustomerCancel && showCancelModal ? `
      <div class="bg-white border-2 border-slate-300 rounded-2xl p-4 space-y-3 text-sm shadow-lg">
        <div class="font-extrabold text-slate-800">Pilih Alasan Pembatalan:</div>
        <select id="cancelReasonSelect" class="w-full px-3.5 py-2.5 border-2 border-slate-200 rounded-xl bg-white font-bold text-xs text-slate-700">
          <option value="Salah titik jemput / tujuan">Salah titik jemput / tujuan</option>
          <option value="Perubahan rencana perjalanan">Perubahan rencana perjalanan</option>
          <option value="Menunggu terlalu lama">Menunggu terlalu lama</option>
          <option value="Driver meminta dibatalkan">Driver meminta dibatalkan</option>
        </select>
        <input id="cancelReasonNote" type="text" placeholder="Keterangan tambahan (opsional)..." class="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs" />

        ${estCompensation > 0 ? `
          <div class="bg-amber-50 border border-amber-300 rounded-xl p-2.5 text-xs text-amber-900">
            Mitra sudah menuju lokasi jemput. Kompensasi bensin mitra sebesar <strong>Rp ${estCompensation.toLocaleString('id-ID')}</strong> (${compPct}% ongkir) otomatis diberikan ke mitra.
          </div>
        ` : ''}

        <div class="grid grid-cols-2 gap-2">
          <button onclick="showCancelModal=false; renderCustomerActiveOrder();" class="bg-slate-100 text-slate-700 font-bold py-2.5 rounded-xl text-xs">
            Tidak Jadi Batal
          </button>
          <button id="btnConfirmCancel" onclick="confirmCustomerCancel(${estCompensation})" class="bg-slate-900 text-white font-extrabold py-2.5 rounded-xl text-xs">
            Ya, Batalkan
          </button>
        </div>
      </div>
    ` : ''}

    ${o.status === 'completed' ? `
      <div class="bg-white border-2 border-amber-300 rounded-2xl p-4 text-sm space-y-3">
        <div class="font-extrabold text-slate-800">Apresiasi Pelayanan Mitra:</div>
        <div class="grid grid-cols-2 gap-2">
          <button onclick="togglePraiseStatus('puas')" class="py-2.5 rounded-xl font-extrabold border-2 transition ${selectedPraiseStatus === 'puas' ? 'bg-dopen text-white border-amber-400' : 'bg-white text-slate-600 border-slate-200'}">
            ${DOPEN_ICONS.thumbUp} Puas
          </button>
          <button onclick="togglePraiseStatus('kendala')" class="py-2.5 rounded-xl font-extrabold border-2 transition ${selectedPraiseStatus === 'kendala' ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-200'}">
            ${DOPEN_ICONS.thumbDown} Kendala
          </button>
        </div>

        <div class="flex flex-wrap gap-1.5">
          ${praiseTags.map(tag => `
            <button onclick="toggleBadgeTag('${tag}')" class="px-3 py-1.5 rounded-full text-xs font-bold border-2 transition ${selectedBadges.includes(tag) ? 'bg-blue-50 text-dopen border-amber-400' : 'bg-slate-50 text-slate-600 border-slate-200'}">
              ${selectedBadges.includes(tag) ? '✓ ' : '+ '}${tag}
            </button>
          `).join('')}
        </div>

        <input id="praiseComment" type="text" placeholder="${selectedPraiseStatus === 'kendala' ? 'Jelaskan kendala...' : 'Catatan (opsional)...'}" class="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm" />

        <button onclick="submitPraiseAndFinish()" class="w-full bg-dopen text-white font-extrabold py-3.5 rounded-2xl border-2 border-amber-400 shadow">
          Selesai
        </button>
      </div>
    ` : ''}

    ${o.status === 'disputed' ? `<button onclick="finishReview()" class="w-full bg-dopen text-white font-extrabold py-3 rounded-xl text-sm">Kembali ke Beranda</button>` : ''}
  `;
}

async function confirmCustomerCancel(compensationAmount) {
  const st = window.DOPEN_STATE;
  const o = st.activeOrder;
  if (!o) return;

  const btn = document.getElementById('btnConfirmCancel');
  if (btn) { btn.disabled = true; btn.innerText = 'Memproses...'; }

  const { data: freshOrder } = await window.sb.from('orders').select('*').eq('id', o.id).single();
  const targetOrder = freshOrder || o;

  const reasonMain = document.getElementById('cancelReasonSelect')?.value || 'Dibatalkan pelanggan';
  const reasonNote = document.getElementById('cancelReasonNote')?.value.trim();
  const fullReason = reasonNote ? `${reasonMain} (${reasonNote})` : reasonMain;

  const compPct = Number(st.activeZone?.cancel_compensation_pct ?? 40);
  const calcComp = Math.min(15000, Math.round((Number(targetOrder.gross_fare || 0) * compPct) / 100));
  const finalComp = (reasonMain !== 'Driver meminta dibatalkan' && targetOrder.driver_id && (targetOrder.status === 'accepted' || targetOrder.status === 'arrived_pickup'))
    ? Math.max(Number(compensationAmount || 0), calcComp)
    : 0;

  await window.sb.from('orders').update({
    status: 'cancelled',
    cancel_reason: fullReason,
    cancel_compensation: finalComp
  }).eq('id', targetOrder.id);

  if (targetOrder.driver_id && finalComp > 0) {
    await window.sb.rpc('grant_cancel_compensation', {
      p_order_id: targetOrder.id,
      p_driver_id: targetOrder.driver_id,
      p_amount: finalComp
    });
  }

  showCancelModal = false;
  st.activeOrder = null;
  alert('Pesanan telah dibatalkan.');
  renderCustomerForm();
}

async function submitPraiseAndFinish() {
  const st = window.DOPEN_STATE;
  const o = st.activeOrder;
  const commentText = document.getElementById('praiseComment')?.value.trim() || '';
  if (selectedPraiseStatus === 'kendala' && selectedBadges.length === 0 && !commentText) {
    return alert('Pilih minimal 1 poin kendala.');
  }
  if (o?.driver_id) {
    const scoreValue = selectedPraiseStatus === 'puas' ? 5 : 2;
    const combinedNote = `[${selectedPraiseStatus.toUpperCase()}] ${selectedBadges.join(', ')}${commentText ? ' — ' + commentText : ''}`;
    await window.sb.from('reviews').insert([{ order_id: o.id, reviewer_id: st.user.id, target_id: o.driver_id, rating: scoreValue, comment: combinedNote }]);
  }
  selectedPraiseStatus = 'puas'; selectedBadges = [];
  await finishReview();
}

async function triggerCustomerSOS(orderId) {
  if (!confirm('Kirim sinyal darurat SOS ke Posko Admin Dopen?')) return;
  const { data } = await window.sb.from('orders').update({ sos_alert: true }).eq('id', orderId).select().single();
  if (data) { window.DOPEN_STATE.activeOrder = data; alert('Sinyal SOS terkirim!'); renderCustomerActiveOrder(); }
}

async function finishReview() {
  const st = window.DOPEN_STATE;
  st.activeOrder = null; st.dropoffCoords = null; st.distanceKm = 0; st.discount = 0; foodCart = {}; selectedMerchant = null; showCancelModal = false; extraStops = [];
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
    promoMsg.innerText = `Hemat Rp ${st.discount.toLocaleString('id-ID')}!`; promoMsg.className = 'text-xs text-dopen font-bold mt-1';
  }
  recalculateFare();
}

async function submitOrder() {
  const st = window.DOPEN_STATE;
  if (!st.dropoffCoords || st.distanceKm <= 0) return alert('Tentukan titik tujuan terlebih dahulu!');

  const validStops = extraStops.map(s => s.trim()).filter(Boolean);
  const extraStopFee = validStops.length * 2500;
  const totalGross = st.grossFare + extraStopFee;
  const totalFinal = st.finalFare + extraStopFee;

  const commPct = st.activeZone ? Number(st.activeZone.commission_pct) : 15;
  const platformFee = Math.round((totalGross * commPct) / 100);
  const driverNetIncome = totalGross - platformFee;

  const { data, error } = await window.sb.from('orders').insert([{
    order_code: 'DPN-' + Date.now().toString().slice(-6),
    customer_id: st.user.id, zone_id: st.activeZone.id, service_type: st.selectedService,
    pickup_address: document.getElementById('pickupText').value.trim() || 'Titik Jemput',
    pickup_lat: st.pickupCoords.lat, pickup_lng: st.pickupCoords.lng,
    dropoff_address: document.getElementById('dropoffText').value.trim() || 'Titik Tujuan',
    dropoff_lat: st.dropoffCoords.lat, dropoff_lng: st.dropoffCoords.lng,
    stops_info: validStops.length > 0 ? validStops.join(' → ') : null,
    stops_count: validStops.length,
    item_description: st.selectedService === 'kurir_barang' ? (document.getElementById('itemDescInput')?.value || '') : null,
    recipient_name: st.selectedService === 'kurir_barang' ? (document.getElementById('recipientNameInput')?.value || '') : null,
    recipient_phone: st.selectedService === 'kurir_barang' ? (document.getElementById('recipientPhoneInput')?.value || '') : null,
    distance_km: st.distanceKm, gross_fare: totalGross, promo_id: st.promoId,
    discount_amount: st.discount, final_fare: totalFinal, platform_fee: platformFee,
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
      <select id="drvVehicleType" class="px-2 py-2 border border-slate-200 rounded-xl text-xs bg-white font-bold">
        <option value="motor" ${loc?.vehicle_type === 'motor' ? 'selected' : ''}>Motor</option>
        <option value="mobil" ${loc?.vehicle_type === 'mobil' ? 'selected' : ''}>Mobil</option>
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
    listEl.innerHTML = `<p class="text-sm text-slate-400 text-center py-6 bg-slate-50 rounded-2xl">Menunggu orderan masuk...</p>`;
    return;
  }

  listEl.innerHTML = orders.map(o => {
    const isGalon = o.service_type === 'isi_galon';
    return `
      <div class="border-2 border-amber-300 bg-blue-50/70 rounded-2xl p-3.5 text-sm">
        <div class="flex justify-between font-extrabold mb-1">
          <span class="text-dopen">${o.order_code} • ${isGalon ? 'GALON PP' : o.service_type.replace('_', ' ').toUpperCase()}</span>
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
  alert('Laporan kendala dikirim ke Posko Admin!'); loadDriverOrders();
}

async function driverCompleteWithProof(orderId) {
  const fileEl = document.getElementById(`podInput-${orderId}`);
  const proofUrl = fileEl && fileEl.files[0] ? await compressProductImage(fileEl.files[0]) : null;
  const updates = { status: 'completed', completed_at: new Date().toISOString(), payment_status: 'paid' };
  if (proofUrl) updates.proof_photo_url = proofUrl;
  await window.sb.from('orders').update(updates).eq('id', orderId);
  await refreshProfile(); loadDriverOrders();
}

async function driverUpdateOrder(orderId, status) {
  const st = window.DOPEN_STATE;
  if (status === 'accepted' && Number(st.profile.wallet_balance) < 5000) {
    return alert('Saldo deposit kerja minimal Rp 5.000.');
  }
  const updates = { status };
  if (status === 'accepted') updates.driver_id = st.user.id;
  await window.sb.from('orders').update(updates).eq('id', orderId);
  await refreshProfile(); loadDriverOrders();
}

// =========================================================================
// TAB 2, 3, 4: AUDIT CSV, DOMPET & PENGATURAN ADMIN
// =========================================================================
async function exportOrdersAuditCSV() {
  const { data: orders } = await window.sb.from('orders').select('*').order('created_at', { ascending: false });
  if (!orders || orders.length === 0) return alert('Belum ada data transaksi.');
  const headers = ['Kode_Order', 'Tanggal', 'Layanan', 'Asal', 'Singgah', 'Tujuan', 'Jarak_KM', 'Total_Bayar', 'Komisi_Dopen', 'Status', 'Alasan_Batal', 'Kompensasi_Driver'];
  const rows = orders.map(o => [
    o.order_code, new Date(o.created_at).toLocaleString('id-ID').replace(/,/g, ''), o.service_type,
    `"${(o.pickup_address || '').replace(/"/g, '')}"`, `"${(o.stops_info || '-').replace(/"/g, '')}"`, `"${(o.dropoff_address || '').replace(/"/g, '')}"`,
    o.distance_km, o.final_fare, o.platform_fee, o.status,
    `"${(o.cancel_reason || '-').replace(/"/g, '')}"`, o.cancel_compensation || 0
  ]);
  const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
  const link = document.createElement('a');
  link.setAttribute('href', encodeURI(csvContent));
  link.setAttribute('download', `Laporan_Audit_Dopen_${new Date().toISOString().slice(0,10)}.csv`);
  document.body.appendChild(link); link.click(); document.body.removeChild(link);
}

async function renderHistoryTab() {
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');

  if (st.profile.role === 'merchant') {
    const { data: shop } = await window.sb.from('merchants').select('*').eq('owner_id', st.user.id).single();
    if (!shop) return renderMerchantOrders();

    const { data: products } = await window.sb.from('merchant_products').select('*').eq('merchant_id', shop.id).order('created_at', { ascending: false });
    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}
      <h3 class="font-extrabold text-base text-dopen mb-3">Unggah Dagangan UMKM</h3>
      <div class="bg-blue-50/70 border-2 border-amber-300 rounded-2xl p-3.5 mb-4 space-y-2.5 text-sm">
        <input id="prodNameInput" type="text" placeholder="Nama Barang..." class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl" />
        <div class="grid grid-cols-2 gap-2">
          <input id="prodPriceInput" type="number" placeholder="Harga (Rp)" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl" />
          <select id="prodUnitInput" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl font-bold">
            <option value="ikat">per Ikat</option>
            <option value="tumpuk">per Tumpuk</option>
            <option value="kg">per Kg</option>
            <option value="bungkus">per Bungkus</option>
            <option value="porsi">per Porsi</option>
            <option value="buah">per Buah</option>
          </select>
        </div>
        <label class="block border-2 border-dashed border-amber-400 bg-white rounded-xl p-3 text-center cursor-pointer">
          ${DOPEN_ICONS.camera} <span id="photoLabel" class="text-xs font-bold text-slate-700">Pilih Foto Produk</span>
          <input id="prodPhotoInput" type="file" accept="image/*" onchange="document.getElementById('photoLabel').innerText = this.files[0]?.name || 'Foto dipilih'" class="hidden" />
        </label>
        <button id="btnAddProd" onclick="addMerchantProduct('${shop.id}')" class="w-full bg-dopen text-white font-extrabold py-3 rounded-xl border border-amber-400">+ Tampilkan</button>
      </div>
      <div class="space-y-2">
        ${(products || []).map(p => `
          <div class="p-3 bg-white border border-slate-200 rounded-2xl flex gap-3 items-center text-sm">
            ${p.image_url ? `<img src="${p.image_url}" class="w-14 h-14 rounded-xl object-cover border shrink-0" />` : `<div class="w-14 h-14 rounded-xl bg-slate-100 flex items-center justify-center text-dopen shrink-0">${DOPEN_ICONS.umkm3d}</div>`}
            <div class="flex-1 min-w-0">
              <div class="font-bold text-slate-800 truncate">${p.name}</div>
              <div class="text-dopen font-extrabold">Rp ${Number(p.price).toLocaleString('id-ID')} / ${p.unit || 'porsi'}</div>
            </div>
            <button onclick="toggleProductStock('${p.id}', ${p.is_available})" class="px-2.5 py-1.5 rounded-xl text-xs font-extrabold ${p.is_available ? 'bg-blue-50 text-dopen border border-amber-400' : 'bg-slate-200 text-slate-600'}">
              ${p.is_available ? 'STOK ADA' : 'HABIS'}
            </button>
            <button onclick="deleteMerchantProduct('${p.id}')" class="text-slate-400 font-bold text-lg px-1">×</button>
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
    ${renderEmbeddedUserStrip()}
    <div class="flex justify-between items-center mb-3">
      <h3 class="font-extrabold text-base text-slate-800">${st.profile.role === 'admin' ? 'Audit & Semua Order' : 'Riwayat Aktivitas'}</h3>
      ${st.profile.role === 'admin' ? `<button onclick="exportOrdersAuditCSV()" class="bg-dopen text-white text-xs font-extrabold px-3 py-2 rounded-xl border border-amber-400">Ekspor CSV</button>` : ''}
    </div>
    <div class="space-y-2.5">
      ${(orders || []).map(o => `
        <div class="p-3.5 bg-white border border-slate-200 rounded-2xl text-sm">
          <div class="flex justify-between font-extrabold mb-1">
            <span class="text-dopen">${o.order_code}</span>
            <span class="uppercase px-2.5 py-0.5 rounded-lg bg-slate-100 text-xs">${o.status}</span>
          </div>
          <p class="text-xs text-slate-600">${o.pickup_address} → ${o.dropoff_address}</p>
          ${o.cancel_reason ? `<p class="text-xs text-amber-800 bg-amber-50 p-1.5 rounded-lg mt-1 font-semibold">Batal: ${o.cancel_reason} ${Number(o.cancel_compensation) > 0 ? `(Kompensasi: Rp ${Number(o.cancel_compensation).toLocaleString('id-ID')})` : ''}</p>` : ''}
          <p class="font-black text-slate-800 mt-1">Rp ${Number(o.final_fare).toLocaleString('id-ID')}</p>
        </div>
      `).join('') || '<p class="text-sm text-slate-400 text-center py-6">Belum ada transaksi.</p>'}
    </div>
  `;
}

async function renderWalletOrPromoTab() {
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');

  if (st.profile.role === 'customer') {
    const { data: promos } = await window.sb.from('promos').select('*').eq('is_active', true);
    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}
      <h3 class="font-extrabold text-base text-slate-800 mb-3">Voucher Promo</h3>
      <div class="space-y-2.5">
        ${(promos || []).map(p => `<div class="p-3.5 bg-blue-50 border-2 border-amber-400 rounded-2xl"><div class="font-black text-dopen text-base">${p.code}</div><p class="text-xs text-slate-600 mt-0.5">${p.description}</p></div>`).join('')}
      </div>
    `;
  } else if (st.profile.role === 'merchant') {
    renderMerchantOrders();
  } else if (st.profile.role === 'driver') {
    const { data: txs } = await window.sb.from('wallet_transactions').select('*').eq('user_id', st.user.id).order('created_at', { ascending: false }).limit(15);
    const { data: myReqs } = await window.sb.from('withdrawals').select('*').eq('driver_id', st.user.id).eq('status', 'pending');

    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}

      <div class="bg-blue-50/80 border-2 border-amber-400 rounded-2xl p-3.5 mb-3 space-y-2.5 text-sm">
        <div class="font-extrabold text-dopen">Isi Deposit Kerja (Top-Up)</div>
        <div class="grid grid-cols-3 gap-1.5">
          <button type="button" onclick="document.getElementById('topupAmount').value=25000" class="py-1.5 bg-white border border-amber-300 rounded-xl font-extrabold text-xs text-dopen">Rp 25rb</button>
          <button type="button" onclick="document.getElementById('topupAmount').value=50000" class="py-1.5 bg-white border border-amber-300 rounded-xl font-extrabold text-xs text-dopen">Rp 50rb</button>
          <button type="button" onclick="document.getElementById('topupAmount').value=100000" class="py-1.5 bg-white border border-amber-300 rounded-xl font-extrabold text-xs text-dopen">Rp 100rb</button>
        </div>
        <input id="topupAmount" type="number" placeholder="Nominal top-up (min. Rp 20.000)" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl" />
        <select id="topupMethod" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl font-bold text-xs">
          <option value="Setor Tunai di Posko Dopen">Setor Tunai di Posko Dopen</option>
          <option value="Transfer Bank / QRIS Dopen">Transfer Bank / QRIS Dopen</option>
        </select>
        <label class="block border-2 border-dashed border-amber-400 bg-white rounded-xl p-2.5 text-center cursor-pointer text-xs font-bold text-slate-700">
          ${DOPEN_ICONS.camera} <span id="topupProofLabel">Foto Bukti Setor / Transfer</span>
          <input id="topupProofInput" type="file" accept="image/*" onchange="document.getElementById('topupProofLabel').innerText = this.files[0]?.name || 'Bukti dipilih'" class="hidden" />
        </label>
        <button onclick="requestDriverTopup()" class="w-full bg-dopen text-white font-extrabold py-3 rounded-xl border border-amber-400 shadow">
          Ajukan Top-Up Deposit
        </button>
      </div>

      ${(myReqs && myReqs.length > 0) ? `
        <div class="bg-amber-50 border border-amber-300 rounded-2xl p-3 mb-3 text-xs space-y-1">
          <div class="font-extrabold text-amber-800">Menunggu Verifikasi Admin (${myReqs.length}):</div>
          ${myReqs.map(r => `<div>• ${r.request_type === 'topup' ? 'Top-Up' : 'Tarik Saldo'} <strong>Rp ${Number(r.amount).toLocaleString('id-ID')}</strong> (${r.bank_info})</div>`).join('')}
        </div>
      ` : ''}

      <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 mb-4 space-y-2.5 text-sm">
        <div class="font-extrabold text-slate-800">Tarik Saldo ke Rekening / E-Wallet</div>
        <input id="wdAmount" type="number" placeholder="Nominal tarik (min. Rp 20.000)" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl" />
        <input id="wdBank" type="text" placeholder="Bank / E-Wallet & No. Rek" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl" />
        <button onclick="requestDriverWithdraw()" class="w-full bg-slate-800 text-white font-extrabold py-3 rounded-xl">Ajukan Penarikan</button>
      </div>

      <div class="space-y-2">
        ${(txs || []).map(t => `<div class="p-3 border rounded-xl flex justify-between text-xs"><span>${t.notes || t.type}</span><strong class="text-dopen">${Number(t.amount) >= 0 ? '+' : ''}Rp ${Number(t.amount).toLocaleString('id-ID')}</strong></div>`).join('')}
      </div>
    `;
  } else {
    const { data: drivers } = await window.sb.from('profiles').select('*').eq('role', 'driver');
    const { data: pendingReqs } = await window.sb.from('withdrawals').select('*, driver:profiles!driver_id(full_name, wallet_balance)').eq('status', 'pending').order('created_at', { ascending: false });

    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}

      <h3 class="font-extrabold text-base text-dopen mb-2">Antrean Verifikasi Saldo (${(pendingReqs || []).length})</h3>
      <div class="space-y-2.5 mb-5">
        ${(pendingReqs || []).map(r => {
          const isTopup = r.request_type === 'topup';
          return `
            <div class="p-3.5 bg-blue-50 border-2 border-amber-400 rounded-2xl text-xs space-y-2">
              <div class="flex justify-between font-extrabold">
                <span class="text-dopen">${isTopup ? 'SETOR DEPOSIT' : 'TARIK SALDO'} • ${r.driver?.full_name}</span>
                <span class="text-sm text-slate-900">Rp ${Number(r.amount).toLocaleString('id-ID')}</span>
              </div>
              <div class="text-slate-600">Keterangan: <strong>${r.bank_info}</strong></div>
              ${r.proof_url ? `<img src="${r.proof_url}" class="w-full max-h-40 object-cover rounded-xl border border-slate-300" />` : ''}
              <div class="grid grid-cols-2 gap-2 pt-1">
                <button onclick="rejectWalletRequest('${r.id}')" class="bg-slate-200 text-slate-700 font-bold py-2.5 rounded-xl">
                  Tolak Pengajuan
                </button>
                <button onclick="approveWalletRequest('${r.id}', '${r.driver_id}', ${r.amount}, ${r.driver?.wallet_balance || 0}, '${r.request_type || 'withdraw'}')" class="bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400">
                  Setujui Sesuai Nominal
                </button>
              </div>
            </div>
          `;
        }).join('') || '<p class="text-xs text-slate-400 text-center py-4 bg-slate-50 rounded-2xl">Tidak ada pengajuan saldo tertunda.</p>'}
      </div>

      <h3 class="font-extrabold text-base text-dopen mb-3">Status Dopen Kit Mitra (${(drivers || []).length})</h3>
      <div class="space-y-2.5 mb-4">
        ${(drivers || []).map(d => {
          const tier = getDriverTierBadge(d.total_trips, d.avg_rating);
          return `
            <div class="p-3.5 border-2 border-slate-200 rounded-2xl text-sm space-y-2">
              <div class="flex justify-between items-start">
                <div>
                  <strong>${d.full_name}</strong> <span class="text-xs text-dopen font-bold">(${tier.tierName})</span>
                  <div class="text-xs text-slate-500">HP: ${d.phone || '-'} • Saldo: <strong>Rp ${Number(d.wallet_balance).toLocaleString('id-ID')}</strong></div>
                </div>
                <span class="px-2.5 py-1 rounded-lg text-[10px] font-extrabold ${d.dopen_kit_issued ? 'bg-blue-50 text-dopen border border-amber-400' : 'bg-slate-200 text-slate-600'}">
                  ${d.dopen_kit_issued ? 'KIT AKTIF' : 'BELUM KIT'}
                </span>
              </div>
              <button onclick="toggleDopenKit('${d.id}', ${d.dopen_kit_issued})" class="w-full bg-slate-100 hover:bg-slate-200 text-slate-800 py-2 rounded-xl font-bold text-xs">
                ${d.dopen_kit_issued ? 'Nonaktifkan Dopen Kit' : 'Aktifkan Dopen Kit'}
              </button>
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
  else { alert('Pengajuan top-up terkirim! Admin akan segera memverifikasi.'); renderWalletOrPromoTab(); }
}

async function requestDriverWithdraw() {
  const st = window.DOPEN_STATE;
  const amount = Number(document.getElementById('wdAmount').value);
  const bankInfo = document.getElementById('wdBank').value.trim();
  if (amount < 20000 || amount > Number(st.profile.wallet_balance) || !bankInfo) return alert('Periksa nominal dan rekening.');
  await window.sb.from('withdrawals').insert([{ driver_id: st.user.id, request_type: 'withdraw', amount, bank_info: bankInfo, status: 'pending' }]);
  alert('Pengajuan tarik saldo terkirim!'); renderWalletOrPromoTab();
}

async function approveWalletRequest(reqId, driverId, amount, currentBal, reqType) {
  const isTopup = reqType === 'topup';
  const newBal = isTopup
    ? Number(currentBal) + Number(amount)
    : Math.max(0, Number(currentBal) - Number(amount));

  await window.sb.from('withdrawals').update({ status: 'approved', processed_at: new Date().toISOString() }).eq('id', reqId);
  await window.sb.from('profiles').update({ wallet_balance: newBal }).eq('id', driverId);
  await window.sb.from('wallet_transactions').insert([{
    user_id: driverId,
    type: isTopup ? 'topup' : 'withdrawal',
    amount: isTopup ? Number(amount) : -Number(amount),
    balance_after: newBal,
    notes: isTopup ? `Top-Up Disetujui (Ref: ${reqId.slice(0, 6)})` : `Pencairan Disetujui (Ref: ${reqId.slice(0, 6)})`
  }]);

  alert(isTopup ? 'Saldo deposit mitra berhasil ditambahkan!' : 'Penarikan saldo disetujui dan saldo dipotong!');
  renderWalletOrPromoTab();
}

async function rejectWalletRequest(reqId) {
  if (!confirm('Tolak pengajuan saldo ini?')) return;
  await window.sb.from('withdrawals').update({ status: 'rejected', processed_at: new Date().toISOString() }).eq('id', reqId);
  alert('Pengajuan saldo ditolak.');
  renderWalletOrPromoTab();
}

// =========================================================================
// TAB 4: IDENTITAS PROFIL LENGKAP & PENGATURAN ADMIN
// =========================================================================
async function renderProfileTab() {
  const st = window.DOPEN_STATE;
  const p = st.profile;
  const avatarSrc = p.avatar_url || 'icon-dopen.png?v=2';
  const tier = p.role === 'driver' ? getDriverTierBadge(p.total_trips, p.avg_rating) : null;

  const identityEditorHtml = `
    <div class="bg-blue-50/70 border-2 border-amber-400 rounded-2xl p-4 mb-4 text-sm space-y-3">
      <div class="font-extrabold text-dopen">Identitas & Foto Profil</div>
      <div class="flex items-center gap-3">
        <img src="${avatarSrc}" class="w-16 h-16 rounded-2xl object-cover border-2 border-amber-400 bg-white shrink-0" />
        <label class="flex-1 border-2 border-dashed border-amber-400 bg-white rounded-xl p-2.5 text-center cursor-pointer text-xs font-bold text-slate-700">
          ${DOPEN_ICONS.camera} <span id="avatarFileLabel">Ganti Foto Profil</span>
          <input id="avatarFileInput" type="file" accept="image/*" onchange="document.getElementById('avatarFileLabel').innerText = this.files[0]?.name || 'Foto dipilih'" class="hidden" />
        </label>
      </div>
      <div class="space-y-2">
        <input id="profNameInput" type="text" value="${p.full_name || ''}" placeholder="Nama Lengkap" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl font-semibold" />
        <input id="profPhoneInput" type="tel" value="${p.phone || ''}" placeholder="Nomor WhatsApp Aktif" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl font-semibold" />
        <input id="emergencyContactInput" type="tel" value="${p.emergency_contact || ''}" placeholder="No. WA Kontak Darurat Keluarga" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl font-semibold" />
      </div>
      <button id="btnSaveIdentity" onclick="saveUserIdentity()" class="w-full bg-dopen text-white font-extrabold py-3 rounded-xl border border-amber-400 shadow">
        Simpan Perubahan Identitas
      </button>
    </div>
  `;

  if (p.role !== 'admin') {
    document.getElementById('rolePanel').innerHTML = `
      ${renderEmbeddedUserStrip()}
      ${tier ? `<div class="mb-3 text-center"><span class="inline-block px-3.5 py-1 rounded-full bg-blue-50 text-dopen border border-amber-400 text-xs font-extrabold">${DOPEN_ICONS.shield} ${tier.tierName} (${tier.pct}%)</span></div>` : ''}
      ${identityEditorHtml}

      <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 mb-4 text-xs text-slate-600 space-y-1.5">
        <div class="font-extrabold text-slate-800 text-sm">Perlindungan & Keamanan:</div>
        <div>• Garansi perlindungan paket hingga Rp 250.000.</div>
        <div>• Mitra terlindungi BPJS Ketenagakerjaan BPU.</div>
        <div>• Pembatalan setelah driver jalan dikenakan kompensasi bensin sesuai kebijakan wilayah.</div>
      </div>

      <button onclick="logoutUser()" class="w-full bg-slate-800 text-white font-extrabold py-3.5 rounded-2xl text-sm">Keluar Akun</button>
    `;
    return;
  }

  const { data: zones } = await window.sb.from('service_zones').select('*').order('created_at', { ascending: true });
  const { data: bgSetting } = await window.sb.from('app_settings').select('setting_value').eq('setting_key', 'login_bg_url').single();

  document.getElementById('rolePanel').innerHTML = `
    ${renderEmbeddedUserStrip()}
    ${identityEditorHtml}

    <div class="bg-amber-50 border-2 border-amber-400 rounded-2xl p-3.5 mb-4 space-y-2.5 text-sm">
      <div class="font-extrabold text-slate-900">${DOPEN_ICONS.pin} Pengumuman Pin (Tampil di Semua Pengguna)</div>
      <textarea id="pinnedNoticeInput" rows="2" placeholder="Ketik info update aplikasi, promo, atau pengumuman penting..." class="w-full px-3.5 py-2 bg-white border border-amber-300 rounded-xl text-xs font-medium">${pinnedAnnouncement}</textarea>
      <div class="grid grid-cols-2 gap-2">
        <button onclick="clearPinnedNotice()" class="bg-slate-200 text-slate-700 font-bold py-2 rounded-xl text-xs">Hapus Pin</button>
        <button onclick="savePinnedNotice()" class="bg-dopen text-white font-extrabold py-2 rounded-xl border border-amber-400 text-xs">Pasang Pin Info</button>
      </div>
    </div>

    <div class="bg-blue-50/70 border-2 border-amber-400 rounded-2xl p-3.5 mb-4 space-y-2.5 text-sm">
      <div class="font-extrabold text-dopen">${DOPEN_ICONS.camera} Background Halaman Login</div>
      ${bgSetting?.setting_value ? `<img src="${bgSetting.setting_value}" class="w-full h-24 object-cover rounded-xl border border-amber-300" />` : ''}
      <label class="block border-2 border-dashed border-amber-400 bg-white rounded-xl p-2.5 text-center cursor-pointer text-xs font-bold text-slate-700">
        <span id="loginBgLabel">Pilih Foto Background dari Galeri</span>
        <input id="loginBgInput" type="file" accept="image/*" onchange="document.getElementById('loginBgLabel').innerText = this.files[0]?.name || 'Foto dipilih'" class="hidden" />
      </label>
      <div class="grid grid-cols-2 gap-2">
        ${bgSetting?.setting_value ? `<button onclick="resetLoginBackground()" class="bg-slate-200 text-slate-700 font-bold py-2 rounded-xl text-xs">Hapus Foto</button>` : '<div></div>'}
        <button id="btnSaveLoginBg" onclick="saveLoginBackground()" class="bg-dopen text-white font-extrabold py-2 rounded-xl border border-amber-400 text-xs">Simpan Background</button>
      </div>
    </div>

    <h3 class="font-extrabold text-base text-dopen mb-3">Wilayah & Kompensasi Batal Driver</h3>
    <div class="space-y-2.5 mb-4">
      ${(zones || []).map(z => `
        <div class="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs space-y-2">
          <div class="flex justify-between items-center">
            <strong class="text-sm text-slate-800">${z.zone_name}</strong>
            <span class="text-dopen font-bold">Komisi ${z.commission_pct}%</span>
          </div>
          <div class="flex items-center justify-between gap-2 pt-1 border-t border-slate-200">
            <span class="text-slate-600 font-semibold">Kompensasi Batal Driver (%):</span>
            <div class="flex items-center gap-1.5">
              <input id="compPct-${z.id}" type="number" min="0" max="80" value="${z.cancel_compensation_pct ?? 40}" class="w-16 px-2 py-1 border border-slate-300 rounded-lg text-center font-extrabold bg-white" />
              <button onclick="updateZoneCancelComp('${z.id}')" class="bg-dopen text-white px-2.5 py-1 rounded-lg font-bold border border-amber-400">Simpan</button>
            </div>
          </div>
        </div>
      `).join('')}
    </div>

    <div class="bg-blue-50/70 border-2 border-amber-300 rounded-2xl p-3.5 mb-4 space-y-2.5 text-sm">
      <div class="font-extrabold text-dopen">Buka Wilayah Baru (Misal: Maumere, Soe)</div>
      <input id="newZoneName" type="text" placeholder="Nama Kota/Kab (cth: Maumere)" class="w-full px-3.5 py-2.5 bg-white border rounded-xl" />
      <div class="grid grid-cols-2 gap-2">
        <input id="newZoneLat" type="number" step="any" placeholder="Latitude (cth: -8.6199)" class="w-full px-3.5 py-2.5 bg-white border rounded-xl" />
        <input id="newZoneLng" type="number" step="any" placeholder="Longitude (cth: 122.2111)" class="w-full px-3.5 py-2.5 bg-white border rounded-xl" />
      </div>
      <button onclick="createNewZone()" class="w-full bg-dopen text-white font-extrabold py-3 rounded-xl border border-amber-400">Aktifkan Wilayah</button>
    </div>
    <button onclick="logoutUser()" class="w-full bg-slate-800 text-white font-extrabold py-3.5 rounded-2xl text-sm">Keluar Akun Admin</button>
  `;
}

async function saveUserIdentity() {
  const st = window.DOPEN_STATE;
  const fullName = document.getElementById('profNameInput').value.trim();
  const phone = document.getElementById('profPhoneInput').value.trim();
  const emergency = document.getElementById('emergencyContactInput').value.trim();
  const fileEl = document.getElementById('avatarFileInput');
  const btn = document.getElementById('btnSaveIdentity');

  if (!fullName) return alert('Nama lengkap tidak boleh kosong!');
  btn.disabled = true; btn.innerText = 'Menyimpan...';

  try {
    const updates = { full_name: fullName, phone, emergency_contact: emergency };
    if (fileEl && fileEl.files[0]) {
      updates.avatar_url = await compressProductImage(fileEl.files[0], 300);
    }
    await window.sb.from('profiles').update(updates).eq('id', st.user.id);
    await refreshProfile();
    alert('Identitas & foto profil berhasil diperbarui!');
    renderProfileTab();
  } finally {
    btn.disabled = false;
  }
}

async function savePinnedNotice() {
  const text = document.getElementById('pinnedNoticeInput').value.trim();
  if (!text) return alert('Tulis teks pengumuman terlebih dahulu.');
  await window.sb.from('app_settings').upsert({ setting_key: 'pinned_notice', setting_value: text, updated_at: new Date().toISOString() });
  pinnedAnnouncement = text;
  alert('Pengumuman pin berhasil dipasang di halaman utama seluruh pengguna!');
  renderProfileTab();
}

async function clearPinnedNotice() {
  await window.sb.from('app_settings').delete().eq('setting_key', 'pinned_notice');
  pinnedAnnouncement = '';
  alert('Pengumuman pin dihapus.');
  renderProfileTab();
}

async function saveLoginBackground() {
  const fileEl = document.getElementById('loginBgInput');
  const btn = document.getElementById('btnSaveLoginBg');
  if (!fileEl || !fileEl.files[0]) return alert('Pilih foto background terlebih dahulu!');
  btn.disabled = true; btn.innerText = 'Menyimpan...';
  try {
    const bgDataUrl = await compressProductImage(fileEl.files[0], 900);
    await window.sb.from('app_settings').upsert({ setting_key: 'login_bg_url', setting_value: bgDataUrl, updated_at: new Date().toISOString() });
    alert('Background halaman login berhasil diperbarui!');
    renderProfileTab();
  } finally {
    btn.disabled = false;
  }
}

async function resetLoginBackground() {
  await window.sb.from('app_settings').delete().eq('setting_key', 'login_bg_url');
  alert('Background login dikembalikan ke biru standar Dopen.');
  renderProfileTab();
}

async function updateZoneCancelComp(zoneId) {
  const val = Math.min(80, Math.max(0, Number(document.getElementById(`compPct-${zoneId}`).value) || 0));
  await window.sb.from('service_zones').update({ cancel_compensation_pct: val }).eq('id', zoneId);
  alert(`Persentase kompensasi batal driver diperbarui menjadi ${val}%!`);
  renderProfileTab();
}

async function createNewZone() {
  const name = document.getElementById('newZoneName').value.trim();
  const lat = Number(document.getElementById('newZoneLat').value);
  const lng = Number(document.getElementById('newZoneLng').value);
  if (!name || !lat || !lng) return alert('Isi nama wilayah, Latitude, dan Longitude.');
  await window.sb.from('service_zones').insert([{ zone_name: name, center_lat: lat, center_lng: lng, is_active: true }]);
  alert(`Wilayah ${name} resmi aktif!`); renderProfileTab();
}

// =========================================================================
// MERCHANT & ADMIN HOME
// =========================================================================
async function renderMerchantOrders() {
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');
  const { data: shop } = await window.sb.from('merchants').select('*').eq('owner_id', st.user.id).single();

  if (!shop) {
    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}
      <h3 class="font-extrabold text-base text-dopen mb-2">Buka Lapak UMKM</h3>
      <div class="space-y-2.5 text-sm">
        <input id="shopNameInput" type="text" placeholder="Nama Lapak / Warung" class="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl" />
        <select id="shopCatInput" class="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl bg-white font-bold">
          <option value="Sayur & Bumbu">Sayur & Bumbu</option>
          <option value="Buah Segar">Buah Segar</option>
          <option value="Ikan & Lauk">Ikan & Lauk</option>
          <option value="Kuliner">Kuliner</option>
          <option value="Kios & Sembako">Kios & Sembako</option>
        </select>
        <input id="shopAddrInput" type="text" placeholder="Lokasi Lapak" class="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl" />
        <button onclick="saveMerchantProfile()" class="w-full bg-dopen text-white font-extrabold py-3 rounded-xl border border-amber-400">Buka Lapak</button>
      </div>
    `;
    return;
  }

  const { data: orders } = await window.sb.from('orders').select('*').eq('merchant_id', shop.id).in('status', ['searching', 'accepted', 'arrived_pickup', 'on_trip']).order('created_at', { ascending: false });

  panel.innerHTML = `
    ${renderEmbeddedUserStrip()}
    <div class="flex justify-between items-center mb-3 pb-2 border-b border-slate-200">
      <div>
        <h3 class="font-extrabold text-base text-slate-800">${shop.shop_name}</h3>
        <p class="text-xs text-amber-600 font-bold">${shop.category}</p>
      </div>
      <button onclick="toggleMerchantOpen('${shop.id}', ${shop.is_open})" class="px-3.5 py-2 rounded-xl text-xs font-extrabold border-2 ${shop.is_open ? 'bg-dopen text-white border-amber-400' : 'bg-slate-200 text-slate-600 border-transparent'}">
        ${shop.is_open ? 'BUKA' : 'TUTUP'}
      </button>
    </div>
    <div class="space-y-2.5">
      ${(orders || []).map(o => `
        <div class="p-3.5 bg-blue-50 border-2 border-amber-300 rounded-2xl text-sm">
          <div class="flex justify-between font-extrabold mb-1"><span class="text-dopen">${o.order_code}</span><span>Rp ${Number(o.food_subtotal).toLocaleString('id-ID')}</span></div>
          <p class="font-bold text-slate-800 mb-1">${o.item_description}</p>
          <p class="text-xs text-slate-500 uppercase font-bold">Status: ${o.status}</p>
        </div>
      `).join('') || '<p class="text-sm text-slate-400 text-center py-6 bg-slate-50 rounded-2xl">Belum ada pesanan masuk.</p>'}
    </div>
  `;
}

async function saveMerchantProfile() {
  const st = window.DOPEN_STATE;
  const name = document.getElementById('shopNameInput').value.trim();
  const cat = document.getElementById('shopCatInput').value;
  const addr = document.getElementById('shopAddrInput').value.trim();
  if (!name || !addr) return alert('Nama lapak dan lokasi wajib diisi!');
  await window.sb.from('merchants').insert([{ owner_id: st.user.id, shop_name: name, category: cat, address: addr, lat: st.pickupCoords.lat, lng: st.pickupCoords.lng, is_open: true }]);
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
  btn.disabled = true; btn.innerText = 'Mengunggah...';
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
    ${renderEmbeddedUserStrip()}
    ${sosOrders.length > 0 ? `
      <div class="bg-slate-900 text-amber-300 border-2 border-amber-400 p-3.5 rounded-2xl mb-3 text-xs">
        <div class="font-black mb-1">${DOPEN_ICONS.shield} PERINGATAN SOS (${sosOrders.length})</div>
        ${sosOrders.map(s => `<div>Order <strong>${s.order_code}</strong> • ${s.incident_note || s.dropoff_address}</div>`).join('')}
      </div>
    ` : ''}
    <div class="grid grid-cols-3 gap-2 text-center mb-3">
      <div class="bg-blue-50 p-3 rounded-2xl border-2 border-amber-300">
        <div class="text-[11px] text-slate-500 font-bold">Omzet</div>
        <div class="font-black text-sm text-dopen mt-0.5">Rp ${omzet.toLocaleString('id-ID')}</div>
      </div>
      <div class="bg-slate-50 p-3 rounded-2xl border border-slate-200">
        <div class="text-[11px] text-slate-500 font-bold">Komisi</div>
        <div class="font-black text-sm text-slate-800 mt-0.5">Rp ${komisi.toLocaleString('id-ID')}</div>
      </div>
      <div class="bg-blue-50 p-3 rounded-2xl border-2 border-amber-300">
        <div class="text-[11px] text-slate-500 font-bold">Online</div>
        <div class="font-black text-sm text-dopen mt-0.5">${(onlineDrivers || []).length}</div>
      </div>
    </div>
  `;
}

checkSession();
