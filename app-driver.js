// app-driver.js - Dashboard Mitra Driver (Filter Armada Motor/Mobil, Navigasi Google Maps 1-Klik, Auto-Refresh Radar 12d + Audio & Getar, Detektor Sinyal Putus, Verifikasi NIK/Berkas, Bank, Kit, Branding, Crowdsourcing Lokasi & Cicilan Otomatis)
let showDriverBankForm = false;
let driverRadarMaxKm = 7; // Default 7 km agar driver fokus ke kantong zona sekitar (5 / 7 / 15 / 0=Semua)
let driverRadarAutoRefreshInterval = null;
let driverHasActiveOrder = false;
let driverSeenOrderIds = new Set();
let driverRadarInitialized = false;
let driverLastRenderSignature = '';
let driverAudioCtx = null;

function fmtRpDriver(val) {
  return 'Rp ' + (Number(val) || 0).toLocaleString('id-ID');
}

function escDrvAttr(val) {
  return String(val ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function formatDrvWaPhone(rawPhone) {
  let clean = String(rawPhone || '').replace(/[^\d]/g, '');
  if (!clean) return '';
  if (clean.startsWith('0')) clean = '62' + clean.slice(1);
  return clean;
}

function setDriverRadarRadius(km) {
  driverRadarMaxKm = Number(km) || 0;
  driverLastRenderSignature = '';
  loadDriverOrders(false);
}

// =========================================================================
// 0. DETEKTOR SINYAL PUTUS GLOBAL, AUDIO NADA DERING & FILTER ARMADA
// =========================================================================
function initDopenNetworkBanner() {
  if (window._dopenNetBannerInit) return;
  window._dopenNetBannerInit = true;

  const updateNetBanner = () => {
    let banner = document.getElementById('dopenOfflineBanner');
    if (!navigator.onLine) {
      if (!banner) {
        banner = document.createElement('div');
        banner.id = 'dopenOfflineBanner';
        banner.className = 'fixed top-0 left-0 right-0 z-[120] bg-red-600 text-white text-center text-xs font-extrabold py-2 px-3 shadow-lg border-b-2 border-amber-300';
        banner.innerHTML = '⚠️ Koneksi internet terputus — Menunggu sinyal kembali agar pesanan tetap sinkron...';
        document.body.appendChild(banner);
      }
      banner.classList.remove('hidden');
    } else if (banner) {
      banner.classList.add('hidden');
      if (typeof showDopenToast === 'function') {
        showDopenToast('✓ Koneksi internet tersambung kembali!');
      }
    }
  };

  window.addEventListener('offline', updateNetBanner);
  window.addEventListener('online', updateNetBanner);
  if (!navigator.onLine) updateNetBanner();
}
initDopenNetworkBanner();

function unlockAndPlayDriverTone(mode = 'online') {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!driverAudioCtx) driverAudioCtx = new AudioCtx();
    if (driverAudioCtx.state === 'suspended') driverAudioCtx.resume();

    const now = driverAudioCtx.currentTime;
    const playBeep = (freq, startOffset, duration, peakGain = 0.22) => {
      const osc = driverAudioCtx.createOscillator();
      const gain = driverAudioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(driverAudioCtx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (mode === 'new_order') {
      playBeep(880, 0.00, 0.16, 0.28);
      playBeep(1175, 0.18, 0.16, 0.28);
      playBeep(1320, 0.36, 0.26, 0.30);
      if (navigator.vibrate) navigator.vibrate([260, 120, 260]);
    } else {
      playBeep(520, 0.00, 0.10, 0.16);
      playBeep(780, 0.12, 0.14, 0.18);
    }
  } catch (e) {}
}

function testDriverRingtone() {
  unlockAndPlayDriverTone('new_order');
  showDopenToast('🔊 Nada dering orderan aktif! Pastikan volume HP tidak disenyapkan.');
}

function isOrderCompatibleWithDriver(order, profile) {
  if (!order || !profile) return true;
  const isCarDriver = profile.vehicle_type === 'mobil';
  const svc = String(order.service_type || '').toLowerCase();
  const sub = String(order.vehicle_subtype || '').toLowerCase();

  const isHeavyCargo = svc === 'kurir_barang' && (sub === 'pick_up' || sub === 'dump_truck');
  const isCarOrder = svc === 'mobil' || isHeavyCargo;

  return isCarDriver ? isCarOrder : !isCarOrder;
}

function formatOrderFleetLabel(order) {
  const svc = String(order?.service_type || '').toLowerCase();
  const sub = String(order?.vehicle_subtype || '').toLowerCase();
  if (svc === 'mobil') {
    if (sub === 'mobil_sedang') return 'Mobil Sedang';
    if (sub === 'mobil_besar') return 'Mobil Besar';
    return 'Mobil Kecil';
  }
  if (svc === 'kurir_barang') {
    if (sub === 'pick_up') return 'Pick Up';
    if (sub === 'dump_truck') return 'Dump Truck';
    return 'Motor Kurir';
  }
  if (svc === 'dopen_food') return 'UMKM / Food';
  if (svc === 'titip_belanja') return 'Titip Belanja';
  if (svc === 'isi_galon') return 'Galon PP';
  if (svc === 'ojek_motor') return 'Dopen Motor';
  return (sub || svc || 'Order').replace(/_/g, ' ');
}

function buildDriverGmapsNavUrl(lat, lng, fallbackAddr) {
  const hasCoords = Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && Number(lat) !== 0 && Number(lng) !== 0;
  const dest = hasCoords
    ? `${Number(lat)},${Number(lng)}`
    : encodeURIComponent(String(fallbackAddr || '').trim());
  if (!dest) return '';
  return `https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=driving`;
}

function stopDriverRadarAutoRefresh() {
  if (driverRadarAutoRefreshInterval) {
    clearInterval(driverRadarAutoRefreshInterval);
    driverRadarAutoRefreshInterval = null;
  }
}

function startDriverRadarAutoRefresh() {
  stopDriverRadarAutoRefresh();
  driverRadarAutoRefreshInterval = setInterval(() => {
    const st = window.DOPEN_STATE;
    if (!st?.isDriverOnline) return stopDriverRadarAutoRefresh();
    if (driverHasActiveOrder) return;
    if (st.currentTab === 'home' && document.getElementById('driverOrdersArea')) {
      loadDriverOrders(true);
    }
  }, 12000);
}

function validateDriverNikLocal(rawNik) {
  const nik = String(rawNik || '').replace(/\s+/g, '');
  if (!/^\d{16}$/.test(nik)) {
    return { valid: false, error: 'NIK KTP wajib tepat 16 digit angka.' };
  }
  const prov = parseInt(nik.slice(0, 2), 10);
  let dd = parseInt(nik.slice(6, 8), 10);
  const mm = parseInt(nik.slice(8, 10), 10);
  if (dd > 40) dd -= 40;
  if (prov < 11 || prov > 99 || dd < 1 || dd > 31 || mm < 1 || mm > 12) {
    return { valid: false, error: 'Format NIK 16 digit tidak valid. Periksa kembali angka pada KTP Anda.' };
  }
  return { valid: true, nik };
}

function getDriverDaysUntil(dateStr) {
  if (!dateStr) return null;
  const target = new Date(`${dateStr}T00:00:00`);
  if (isNaN(target.getTime())) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.ceil((target.getTime() - today.getTime()) / 86400000);
}

// =========================================================================
// 1. GERBANG UPLOAD BERKAS VERIFIKASI DRIVER (NIK, KTP, SIM, STNK, KENDARAAN)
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
        <h3 class="text-base font-black mt-1">Lengkapi NIK, Berkas &amp; Data Kendaraan</h3>
        <p class="text-[11px] text-blue-100 mt-0.5">Isi NIK 16 digit, masa berlaku SIM/STNK, serta foto berkas agar akun Anda bisa diverifikasi dan mulai menerima orderan.</p>
      </div>

      ${status === 'rejected' ? `
        <div class="bg-red-50 border border-red-300 text-red-700 rounded-xl p-3 text-xs font-bold">
          Pengajuan sebelumnya ditolak. Pastikan NIK, seluruh foto berkas, dan plat nomor terlihat jelas, lalu kirim ulang.
        </div>
      ` : ''}

      <div class="space-y-2.5 text-xs">
        <div>
          <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Nomor NIK KTP (16 Digit)</label>
          <input id="drvNikInput" type="text" inputmode="numeric" maxlength="16" value="${escDrvAttr(p.nik_number || '')}" placeholder="16 digit angka sesuai KTP..." class="dopen-input mt-0.5 font-mono font-bold tracking-wider" />
        </div>

        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Jenis Armada</label>
            <select id="drvVehType" class="dopen-input mt-0.5">
              <option value="motor" ${p.vehicle_type !== 'mobil' ? 'selected' : ''}>Sepeda Motor</option>
              <option value="mobil" ${p.vehicle_type === 'mobil' ? 'selected' : ''}>Mobil (Dopen Car)</option>
            </select>
          </div>
          <div>
            <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Plat Nomor</label>
            <input id="drvPlateInput" type="text" value="${escDrvAttr(p.plate_number || '')}" placeholder="cth: DH 1234 AB" class="dopen-input mt-0.5 uppercase" />
          </div>
        </div>

        <div>
          <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Merk &amp; Tipe Kendaraan</label>
          <input id="drvBrandInput" type="text" value="${escDrvAttr(p.vehicle_brand || '')}" placeholder="cth: Honda Beat Hitam 2022 / Toyota Avanza" class="dopen-input mt-0.5" />
        </div>

        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Berlaku SIM s.d.</label>
            <input id="drvSimExpInput" type="date" value="${escDrvAttr(p.sim_expiry_date || '')}" class="dopen-input mt-0.5" />
          </div>
          <div>
            <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Berlaku STNK s.d.</label>
            <input id="drvStnkExpInput" type="date" value="${escDrvAttr(p.stnk_expiry_date || '')}" class="dopen-input mt-0.5" />
          </div>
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
  const rawNik = document.getElementById('drvNikInput')?.value.trim() || '';
  const vehicleType = document.getElementById('drvVehType')?.value || 'motor';
  const plateNumber = (document.getElementById('drvPlateInput')?.value || '').trim().toUpperCase();
  const vehicleBrand = (document.getElementById('drvBrandInput')?.value || '').trim();
  const simExpiry = document.getElementById('drvSimExpInput')?.value || null;
  const stnkExpiry = document.getElementById('drvStnkExpInput')?.value || null;
  const ktpFile = document.getElementById('drvKtpFile')?.files?.[0];
  const simFile = document.getElementById('drvSimFile')?.files?.[0];
  const stnkFile = document.getElementById('drvStnkFile')?.files?.[0];
  const vehFile = document.getElementById('drvVehFile')?.files?.[0];
  const btn = document.getElementById('btnSubmitDrvVerif');

  const nikCheck = validateDriverNikLocal(rawNik);
  if (!nikCheck.valid) return showDopenAlert('NIK KTP Tidak Valid', nikCheck.error);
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
      nik_number: nikCheck.nik,
      vehicle_type: vehicleType,
      plate_number: plateNumber,
      vehicle_brand: vehicleBrand,
      sim_expiry_date: simExpiry,
      stnk_expiry_date: stnkExpiry,
      ktp_url: ktpUrl,
      sim_url: simUrl,
      stnk_url: stnkUrl,
      vehicle_photo_url: vehUrl,
      driver_verification_status: 'pending'
    }).eq('id', st.user.id);

    if (error) {
      if (error.code === '23505' || (error.message || '').includes('idx_profiles_unique_nik')) {
        return showDopenAlert('NIK Sudah Terdaftar', 'Nomor NIK ini sudah terdaftar pada akun lain di sistem Dopen. Hubungi Posko Admin jika ini akun Anda.');
      }
      return showDopenAlert('Gagal Mengirim Berkas', error.message);
    }
    await refreshProfile();
    showDopenToast('Berkas & NIK berhasil dikirim! Menunggu persetujuan Admin.');
    renderDriverHome();
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = 'Kirim Berkas Verifikasi ke Admin'; }
  }
}

// =========================================================================
// 2. REKENING PENCAIRAN DANA DRIVER (KUNCI RE-VERIFIKASI JIKA DIUBAH)
// =========================================================================
function renderDriverBankCardHtml(p, zone) {
  const primaryBank = zone?.primary_payout_bank || 'BRI';
  const otherFee = Number(zone?.other_bank_admin_fee ?? 2500);
  const minWd = Number(zone?.min_withdraw_amount ?? 50000);
  const schedule = zone?.payout_schedule_note || 'Diproses 2x sehari pukul 11.00 & 16.00 WITA';
  const bStatus = p.bank_verification_status || 'unverified';
  const isPrimary = (p.bank_name || '').toLowerCase() === primaryBank.toLowerCase();

  const statusBadge = bStatus === 'verified'
    ? `<span class="px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 font-black text-[9px]">✓ TERVERIFIKASI</span>`
    : bStatus === 'pending'
    ? `<span class="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-900 font-black text-[9px]">⏳ MENUNGGU ADMIN</span>`
    : bStatus === 'rejected'
    ? `<span class="px-2 py-0.5 rounded-lg bg-red-100 text-red-700 font-black text-[9px]">✕ DITOLAK</span>`
    : `<span class="px-2 py-0.5 rounded-lg bg-slate-200 text-slate-600 font-black text-[9px]">BELUM DIISI</span>`;

  return `
    <div class="bg-white border-2 ${bStatus === 'verified' ? 'border-slate-200' : 'border-amber-400'} rounded-3xl p-3.5 mb-3 text-xs shadow-sm animate-dopen-card">
      <div class="flex justify-between items-center gap-2">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <span class="font-black text-dopen">Rekening Pencairan Saldo</span>
            ${statusBadge}
          </div>
          <div class="text-[10px] text-slate-500 mt-0.5 truncate">
            ${p.bank_account_number
              ? `<strong>${p.bank_name}</strong> • ${p.bank_account_number} a.n. ${p.bank_account_holder || p.full_name} ${isPrimary ? '(Gratis Admin Rp 0)' : `(BI-FAST ${fmtRpDriver(otherFee)})`}`
              : `Bank Utama Gratis Admin: <strong class="text-dopen">${primaryBank}</strong> • Bank lain BI-FAST ${fmtRpDriver(otherFee)}`}
          </div>
        </div>
        <button onclick="showDriverBankForm=!showDriverBankForm; renderDriverHome();" class="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-dopen border border-blue-200 font-black text-[10px] shrink-0">
          ${showDriverBankForm ? 'Tutup' : (p.bank_account_number ? 'Ubah' : 'Isi Rekening')}
        </button>
      </div>

      ${showDriverBankForm ? `
        <div class="mt-3 pt-3 border-t border-slate-100 space-y-2.5">
          <div class="p-2.5 bg-blue-50/70 rounded-xl border border-blue-200 text-[10px] text-slate-700 leading-relaxed">
            Tarik saldo ke <strong>${primaryBank} = GRATIS (Rp 0)</strong>. Bank lain dipotong biaya BI-FAST <strong>${fmtRpDriver(otherFee)}</strong>. Min. tarik <strong>${fmtRpDriver(minWd)}</strong> (${schedule}). <strong>Nama rekening wajib sama dengan KTP.</strong>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="text-[10px] font-bold text-slate-500">Nama Bank</label>
              <select id="drvBankName" class="dopen-input mt-0.5">
                ${['BRI', 'Bank NTT', 'Mandiri', 'BNI', 'BTN', 'BCA', 'BSI', 'SeaBank', 'Bank Jago', 'Lainnya'].map(b => `<option value="${b}" ${(p.bank_name || primaryBank) === b ? 'selected' : ''}>${b}${b === primaryBank ? ' (GRATIS Rp 0)' : ''}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="text-[10px] font-bold text-slate-500">Nomor Rekening</label>
              <input id="drvBankAcc" type="text" inputmode="numeric" value="${escDrvAttr(p.bank_account_number || '')}" placeholder="No. Rekening..." class="dopen-input mt-0.5 font-mono font-bold" />
            </div>
          </div>
          <div>
            <label class="text-[10px] font-bold text-slate-500">Nama Pemilik Rekening (Sesuai KTP)</label>
            <input id="drvBankHolder" type="text" value="${escDrvAttr(p.bank_account_holder || p.full_name || '')}" class="dopen-input mt-0.5" />
          </div>
          <label class="block border-2 border-dashed border-amber-400 bg-blue-50/40 rounded-xl p-2.5 text-center cursor-pointer font-bold text-slate-700">
            ${DOPEN_ICONS.camera} <span id="drvBankPhotoLbl">${p.bank_book_photo_url ? 'Foto Buku/m-Banking tersimpan (klik ganti)' : 'Upload Foto Buku Tabungan / Screenshot m-Banking *'}</span>
            <input id="drvBankPhotoFile" type="file" accept="image/*" onchange="document.getElementById('drvBankPhotoLbl').innerText = this.files[0]?.name || 'Foto dipilih'" class="hidden" />
          </label>
          <button id="btnSaveDrvBank" onclick="saveDriverBankProfile()" class="w-full bg-dopen hover:bg-blue-700 text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">
            Simpan Rekening (Verifikasi Admin)
          </button>
        </div>
      ` : ''}
    </div>
  `;
}

async function saveDriverBankProfile() {
  const st = window.DOPEN_STATE;
  const p = st.profile;
  const bankName = document.getElementById('drvBankName')?.value || '';
  const accNum = (document.getElementById('drvBankAcc')?.value || '').replace(/\s+/g, '');
  const holder = (document.getElementById('drvBankHolder')?.value || '').trim();
  const file = document.getElementById('drvBankPhotoFile')?.files?.[0];
  const btn = document.getElementById('btnSaveDrvBank');

  if (!bankName || accNum.length < 6 || !holder) {
    return showDopenToast('Lengkapi Nama Bank, Nomor Rekening, dan Nama Pemilik!', 'error');
  }
  if (!file && !p.bank_book_photo_url) {
    return showDopenToast('Wajib upload foto buku tabungan atau screenshot halaman rekening m-Banking!', 'error');
  }

  if (btn) { btn.disabled = true; btn.innerText = 'Menyimpan...'; }
  try {
    const photoUrl = file ? await compressProductImage(file, 600) : p.bank_book_photo_url;
    const { error } = await window.sb.from('profiles').update({
      bank_name: bankName,
      bank_account_number: accNum,
      bank_account_holder: holder,
      bank_book_photo_url: photoUrl,
      bank_verification_status: 'pending'
    }).eq('id', st.user.id);

    if (error) return showDopenAlert('Gagal Simpan Rekening', error.message);
    await refreshProfile();
    showDriverBankForm = false;
    showDopenToast('Data rekening tersimpan & dikirim ke Admin untuk verifikasi keamanan!');
    renderDriverHome();
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = 'Simpan Rekening (Verifikasi Admin)'; }
  }
}

// =========================================================================
// 3. VERIFIKASI SELFIE HARIAN DRIVER (ANTI-JOKI / AKUN SHARING)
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
// 4. DASHBOARD RADAR DRIVER & GO ONLINE / OFFLINE (AUTO-ROAMING + AUDIO + AUTO-REFRESH)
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
      zone_id: st.activeZone?.id || zone?.id || null,
      lat,
      lng,
      is_online: st.isDriverOnline,
      plate_number: p.plate_number || 'Armada Dopen',
      vehicle_brand: p.vehicle_brand || (p.vehicle_type === 'mobil' ? 'Mobil' : 'Motor'),
      updated_at: new Date().toISOString()
    }, { onConflict: 'driver_id' });
  };

  if (st.isDriverOnline) {
    unlockAndPlayDriverTone('online');
    driverRadarInitialized = false;
    driverLastRenderSignature = '';

    const lat = st.pickupCoords?.lat || Number(zone?.center_lat) || -10.1772;
    const lng = st.pickupCoords?.lng || Number(zone?.center_lng) || 123.6070;
    await pushLoc(lat, lng);

    if (gpsInterval) clearInterval(gpsInterval);
    gpsInterval = setInterval(() => {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(pos => {
          const prevZoneId = st.activeZone?.id;
          st.pickupCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          if (typeof autoDetectActiveZone === 'function') {
            autoDetectActiveZone(pos.coords.latitude, pos.coords.longitude);
          }
          pushLoc(pos.coords.latitude, pos.coords.longitude);
          if (st.activeZone?.id && st.activeZone.id !== prevZoneId) {
            showDopenToast(`Memasuki area ${st.activeZone.zone_name} — Radar order diperbarui!`);
            if (st.currentTab === 'home') loadDriverOrders(false);
          }
        });
      }
    }, 15000);

    startDriverRadarAutoRefresh();
    showDopenToast('Radar Driver AKTIF! Nada dering & pantauan otomatis 12 detik menyala.');
  } else {
    if (gpsInterval) clearInterval(gpsInterval);
    stopDriverRadarAutoRefresh();
    driverSeenOrderIds.clear();
    driverRadarInitialized = false;
    driverLastRenderSignature = '';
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

  if (p.driver_verification_status !== 'verified') {
    panel.innerHTML = `${renderEmbeddedUserStrip()}${renderDriverVerificationGate(p)}`;
    return;
  }

  const selfieRequired = needsDriverSelfieCheck(zone, p);
  const curfew = getZoneCurfewStatus(zone);
  const isCar = p.vehicle_type === 'mobil';
  const minCashBal = Number(zone?.min_driver_cash_balance ?? 10000);
  const currentBal = Number(p.wallet_balance || 0);
  const isLowBalance = currentBal < minCashBal;

  const commRate = isCar
    ? (p.is_car_branded ? Number(zone?.car_commission_branding_pct ?? 12) : Number(zone?.car_commission_standard_pct ?? 18))
    : Number(zone?.commission_pct ?? 15);
  const brandMinTrips = Number(zone?.car_branding_min_trips ?? 15);
  const brandRate = Number(zone?.car_commission_branding_pct ?? 12);

  const kitTotal = Number(p.kit_total_price) || 0;
  const kitPaid = Number(p.kit_paid_amount) || 0;
  const kitRemain = Math.max(0, kitTotal - kitPaid);
  const kitPct = kitTotal > 0 ? Math.min(100, Math.round((kitPaid / kitTotal) * 100)) : 0;
  const kitDeduct = Number(zone?.kit_deduct_per_trip ?? 2000);

  const simDays = getDriverDaysUntil(p.sim_expiry_date);
  const stnkDays = getDriverDaysUntil(p.stnk_expiry_date);
  const docAlerts = [];
  if (simDays !== null && simDays <= 30) docAlerts.push(simDays < 0 ? 'SIM Anda sudah MATI' : `SIM habis dalam ${simDays} hari`);
  if (stnkDays !== null && stnkDays <= 30) docAlerts.push(stnkDays < 0 ? 'STNK Anda sudah MATI' : `STNK habis dalam ${stnkDays} hari`);

  let currentPocketLabel = '';
  if (st.pickupCoords && typeof findZoneAndPocketForCoords === 'function') {
    const hit = findZoneAndPocketForCoords(st.pickupCoords.lat, st.pickupCoords.lng, st.allZones);
    if (hit?.pocketName) currentPocketLabel = hit.pocketName;
  }

  panel.innerHTML = `
    ${renderEmbeddedUserStrip()}

    ${curfew.blocked ? `
      <div class="bg-slate-900 text-amber-300 border-2 border-amber-400 rounded-2xl p-3.5 mb-3 text-xs space-y-1">
        <div class="font-black">${DOPEN_ICONS.shield} ${curfew.reason}</div>
        <p class="text-blue-100 leading-relaxed">${curfew.message}</p>
      </div>
    ` : ''}

    ${isLowBalance ? `
      <div class="bg-red-50 border-2 border-red-400 rounded-2xl p-3 mb-3 flex justify-between items-center gap-2 text-xs animate-dopen-card">
        <div>
          <div class="font-black text-red-800">Saldo di Bawah Batas Order Tunai (${fmtRpDriver(minCashBal)})</div>
          <div class="text-[10px] text-red-700">Isi saldo dompet Anda agar dapat mengambil pesanan pembayaran Tunai.</div>
        </div>
        <button onclick="switchTab('wallet')" class="px-3 py-1.5 rounded-xl bg-red-600 text-white font-black text-[10px] shrink-0">Top-Up</button>
      </div>
    ` : ''}

    ${docAlerts.length > 0 ? `
      <div class="bg-amber-50 border-2 border-amber-400 rounded-2xl p-3 mb-3 text-xs text-amber-900 font-bold animate-dopen-card">
        ${DOPEN_ICONS.shield} Pengingat Kepatuhan: ${docAlerts.join(' • ')}. Segera perpanjang &amp; lapor ke Posko Admin.
      </div>
    ` : ''}

    ${selfieRequired ? `
      <div class="bg-amber-50 border-2 border-amber-400 rounded-3xl p-4 mb-3 text-xs space-y-2.5 shadow-sm animate-dopen-card">
        <div class="font-black text-amber-900 text-sm">${DOPEN_ICONS.camera} Wajib Selfie Harian Sebelum Online</div>
        <p class="text-slate-700 leading-relaxed">Wilayah <strong>${zone?.zone_name || 'Anda'}</strong> mewajibkan verifikasi wajah harian demi keamanan penumpang &amp; mencegah joki akun.</p>
        <label class="block border-2 border-dashed border-amber-400 bg-white rounded-2xl p-3 text-center cursor-pointer font-bold text-dopen">
          <span id="drvSelfieLbl">Ambil Foto Selfie Sekarang</span>
          <input id="drvSelfieInput" type="file" accept="image/*" capture="user" onchange="document.getElementById('drvSelfieLbl').innerText = this.files[0]?.name || 'Selfie siap dikirim'" class="hidden" />
        </label>
        <button id="btnSaveDrvSelfie" onclick="submitDriverDailySelfie()" class="w-full bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">Kirim Selfie Harian</button>
      </div>
    ` : ''}

    <div class="bg-gradient-to-br from-[#04183B] via-[#0B3E8C] to-[#1264D8] text-white rounded-3xl p-4 mb-3 border-2 border-amber-400 shadow-lg animate-dopen-card">
      <div class="flex justify-between items-center gap-2">
        <div>
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="px-2 py-0.5 rounded-full bg-emerald-400 text-slate-900 text-[9px] font-black uppercase">✓ ${isCar ? 'DOPEN CAR' : 'DOPEN MOTOR'}</span>
            ${isCar && p.is_car_branded ? `<span class="px-2 py-0.5 rounded-full bg-amber-400 text-slate-900 text-[9px] font-black uppercase">★ MITRA BRANDING (${commRate}%)</span>` : `<span class="px-2 py-0.5 rounded-full bg-white/15 text-blue-100 text-[9px] font-bold">Komisi ${commRate}%</span>`}
            ${currentPocketLabel ? `<span class="px-2 py-0.5 rounded-full bg-sky-400/25 border border-sky-300/60 text-sky-100 text-[9px] font-black">📍 ${escDrvAttr(currentPocketLabel)}</span>` : ''}
          </div>
          <div class="text-sm font-black mt-1">${p.plate_number || 'Armada Dopen'} • ${p.vehicle_brand || (isCar ? 'Mobil' : 'Motor')}</div>
          <div class="text-[10px] text-blue-200 mt-0.5">Total Trip: <strong>${p.total_trips || 0}</strong> • Rating: <strong class="text-amber-300">★ ${Number(p.avg_rating || 5).toFixed(1)}</strong></div>
        </div>
        <button onclick="toggleDriverOnline()" class="px-4 py-2.5 rounded-2xl font-black text-xs border-2 shadow transition active:scale-95 shrink-0 ${st.isDriverOnline ? 'bg-emerald-400 text-slate-900 border-white' : 'bg-slate-900 text-amber-300 border-amber-400'}">
          ${st.isDriverOnline ? '● ONLINE' : '○ GO ONLINE'}
        </button>
      </div>
      ${isCar && !p.is_car_branded ? `
        <div class="mt-3 pt-2.5 border-t border-white/15 text-[10px] text-blue-100 flex justify-between items-center gap-2">
          <span>Pasang Stiker Branding Gratis → Komisi turun jadi <strong class="text-amber-300">${brandRate}%</strong>!</span>
          <span class="px-2 py-0.5 rounded-lg bg-white/15 font-black shrink-0">${Math.min(p.total_trips || 0, brandMinTrips)}/${brandMinTrips} Trip</span>
        </div>
      ` : ''}
    </div>

    ${p.dopen_kit_issued && kitRemain > 0 ? `
      <div class="bg-amber-50/90 border-2 border-amber-400 rounded-2xl p-3.5 mb-3 text-xs space-y-1.5 shadow-sm animate-dopen-card">
        <div class="flex justify-between items-center font-black text-amber-900">
          <span>Progres Cicilan Dopen Kit (${kitPct}%)</span>
          <span>Sisa: ${fmtRpDriver(kitRemain)}</span>
        </div>
        <div class="w-full h-2 bg-white rounded-full overflow-hidden border border-amber-300">
          <div class="h-full bg-gradient-to-r from-[#1264D8] to-emerald-500 rounded-full" style="width:${kitPct}%"></div>
        </div>
        <div class="flex justify-between text-[10px] text-slate-600 font-semibold">
          <span>Otomatis potong ${fmtRpDriver(kitDeduct)} / trip selesai</span>
          ${p.kit_due_date ? `<span>Jatuh tempo: <strong>${p.kit_due_date}</strong></span>` : ''}
        </div>
      </div>
    ` : ''}

    <div id="driverPitstopOdometerSlot"></div>
    ${typeof renderDriverMapContributionCard === 'function' ? renderDriverMapContributionCard() : ''}
    ${renderDriverBankCardHtml(p, zone)}

    <div id="driverOrdersArea" class="space-y-3">
      ${renderDopenSkeleton()}
    </div>
  `;

  driverLastRenderSignature = '';
  if (st.isDriverOnline) startDriverRadarAutoRefresh();
  loadDriverOrders(false);
  if (typeof loadDriverOdometerWidget === 'function') loadDriverOdometerWidget();
}

async function loadDriverOrders(isSilentRefresh = false) {
  const st = window.DOPEN_STATE;
  const area = document.getElementById('driverOrdersArea');
  if (!area || !st.user) return;

  const { data: myActive } = await window.sb
    .from('orders')
    .select('*')
    .eq('driver_id', st.user.id)
    .in('status', ['accepted', 'preparing', 'ready_for_pickup', 'arrived_pickup', 'on_trip'])
    .order('created_at', { ascending: false })
    .limit(1);

  if (myActive && myActive.length > 0) {
    driverHasActiveOrder = true;
    driverLastRenderSignature = '';
    const o = myActive[0];
    let custInfo = null;
    if (o.customer_id) {
      const { data: cRow } = await window.sb.from('profiles').select('full_name, phone').eq('id', o.customer_id).single();
      custInfo = cRow;
    }

    const custWa = formatDrvWaPhone(custInfo?.phone);
    const recWa = formatDrvWaPhone(o.recipient_phone);
    const waIntro = encodeURIComponent(`Halo Kak, saya mitra Driver Dopen (${st.profile?.full_name || ''}, ${st.profile?.plate_number || ''}) untuk order ${o.order_code}.`);
    const needDeliveryProof = ['kurir_barang', 'dopen_food', 'titip_belanja', 'isi_galon'].includes(o.service_type);

    const isHeadingDropoff = o.status === 'on_trip';
    const primaryNavUrl = isHeadingDropoff
      ? buildDriverGmapsNavUrl(o.dropoff_lat, o.dropoff_lng, o.dropoff_address)
      : buildDriverGmapsNavUrl(o.pickup_lat, o.pickup_lng, o.pickup_address);
    const primaryNavLabel = isHeadingDropoff
      ? '🗺️ Arah ke Titik Tujuan (Google Maps)'
      : '🗺️ Arah ke Titik Jemput (Google Maps)';

    area.innerHTML = `
      <div class="bg-white border-2 border-amber-400 rounded-3xl p-4 space-y-3 text-xs shadow-md animate-dopen-card">
        <div class="flex justify-between items-center gap-1.5">
          <span class="px-2.5 py-1 rounded-xl bg-blue-50 text-dopen font-black uppercase">${o.order_code} • ${formatOrderFleetLabel(o)}</span>
          <span class="px-2.5 py-1 rounded-xl bg-amber-100 text-amber-900 font-black uppercase">${o.status.replace('_', ' ')}</span>
        </div>

        <div class="space-y-1.5 bg-slate-50 p-3 rounded-2xl border border-slate-200">
          ${custInfo ? `<div class="text-[11px] font-black text-slate-900">Pelanggan: ${custInfo.full_name}</div>` : ''}
          <div><span class="text-[10px] font-bold text-slate-400 uppercase">Jemput:</span><div class="font-extrabold text-slate-800">${o.pickup_address}</div></div>
          <div class="pt-1 border-t border-slate-200"><span class="text-[10px] font-bold text-slate-400 uppercase">Tujuan:</span><div class="font-extrabold text-dopen">${o.dropoff_address}</div></div>
          ${o.stops_info ? `<div class="pt-1 border-t border-slate-200 text-amber-800 font-bold">Catatan/Item: ${o.stops_info}</div>` : (o.item_description ? `<div class="pt-1 border-t border-slate-200 text-amber-800 font-bold">Item: ${o.item_description}</div>` : '')}
          ${o.recipient_name ? `<div class="pt-1 border-t border-slate-200 text-dopen font-bold">Penerima/Tamu: ${o.recipient_name} (${o.recipient_phone || '-'})</div>` : ''}
        </div>

        ${primaryNavUrl ? `
          <a href="${primaryNavUrl}" target="_blank" rel="noopener" class="block w-full text-center py-2.5 rounded-2xl bg-gradient-to-r from-[#0B3E8C] to-[#1264D8] hover:brightness-110 text-white font-black text-xs border-2 border-amber-400 shadow transition">
            ${primaryNavLabel}
          </a>
        ` : ''}

        ${(custWa || recWa) ? `
          <div class="grid grid-cols-2 gap-2">
            ${custWa ? `<a href="https://wa.me/${custWa}?text=${waIntro}" target="_blank" class="text-center py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px]">💬 WA Pelanggan</a>` : ''}
            ${custInfo?.phone ? `<a href="tel:${custInfo.phone}" class="text-center py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-dopen border border-blue-200 font-extrabold text-[11px]">📞 Telepon</a>` : ''}
            ${recWa && recWa !== custWa ? `<a href="https://wa.me/${recWa}?text=${waIntro}" target="_blank" class="col-span-2 text-center py-2 rounded-xl bg-amber-100 text-amber-900 border border-amber-300 font-extrabold text-[11px]">💬 WA Penerima / Tamu (${o.recipient_name || ''})</a>` : ''}
          </div>
        ` : ''}

        <div class="flex justify-between items-center bg-blue-50/70 p-3 rounded-2xl border border-blue-200">
          <div>
            <div class="text-[10px] text-slate-500 font-bold">Total Ongkos (${o.distance_km || 0} km)</div>
            <div class="text-base font-black text-dopen">${fmtRpDriver(o.final_fare)}</div>
          </div>
          <span class="px-2.5 py-1 rounded-lg font-black text-[10px] ${o.payment_status === 'paid' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}">
            ${o.payment_status === 'paid' ? '✓ LUNAS' : 'TUNAI / QR'}
          </span>
        </div>

        ${o.status === 'on_trip' && needDeliveryProof ? `
          <div class="p-3 bg-amber-50/80 border-2 border-amber-400 rounded-2xl space-y-1.5">
            <div class="font-black text-amber-900 text-[11px]">${DOPEN_ICONS.camera} Wajib Foto Bukti Serah-Terima</div>
            <p class="text-[10px] text-slate-600">Foto paket / makanan saat diserahkan ke penerima agar garansi aman dan otomatis tampil di HP Pelanggan.</p>
            <label class="block border-2 border-dashed border-amber-500 bg-white rounded-xl p-2.5 text-center cursor-pointer font-bold text-dopen">
              <span id="drvProofLbl">Ambil Foto Bukti Serah-Terima *</span>
              <input id="drvProofPhotoInput" type="file" accept="image/*" capture="environment" onchange="document.getElementById('drvProofLbl').innerText = this.files[0]?.name || 'Foto bukti siap diunggah ✓'" class="hidden" />
            </label>
          </div>
        ` : ''}

        <div class="grid grid-cols-1 gap-2">
          ${(o.status === 'accepted' || o.status === 'preparing' || o.status === 'ready_for_pickup') ? `
            <button onclick="updateDriverOrderStep('${o.id}', 'arrived_pickup', 'Status: Tiba di titik jemput!')" class="w-full bg-dopen text-white font-extrabold py-3 rounded-2xl border border-amber-400 shadow">Sudah Tiba di Titik Jemput</button>
          ` : o.status === 'arrived_pickup' ? `
            <button onclick="updateDriverOrderStep('${o.id}', 'on_trip', 'Perjalanan dimulai! Hati-hati di jalan.')" class="w-full bg-dopen text-white font-extrabold py-3 rounded-2xl border border-amber-400 shadow">Mulai Pengantaran (On Trip)</button>
          ` : `
            <button id="btnCompleteOrder" onclick="completeDriverOrder('${o.id}')" class="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-3 rounded-2xl shadow">✓ Selesaikan Orderan</button>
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

  driverHasActiveOrder = false;

  if (!st.isDriverOnline) {
    area.innerHTML = `
      <div class="bg-slate-50 border border-slate-200 rounded-3xl p-8 text-center space-y-1.5 animate-dopen-card">
        <div class="font-extrabold text-slate-700 text-sm">Anda sedang OFFLINE</div>
        <p class="text-[11px] text-slate-400">Tekan tombol <strong>GO ONLINE</strong> di atas untuk mulai menerima orderan di sekitar Anda.</p>
      </div>
    `;
    return;
  }

  let q = window.sb
    .from('orders')
    .select('*')
    .in('status', ['searching', 'ready_for_pickup'])
    .is('driver_id', null)
    .order('created_at', { ascending: false })
    .limit(35);
  if (st.activeZone?.id) q = q.eq('zone_id', st.activeZone.id);
  const { data: rawOpenOrders } = await q;

  // Saring ketat sesuai jenis armada driver (Motor vs Mobil/Pick Up)
  const fleetMatchedOrders = (rawOpenOrders || []).filter((o) => isOrderCompatibleWithDriver(o, st.profile));

  // Hitung jarak driver ke titik jemput & urutkan dari terdekat
  const hasDrvGps = Boolean(st.pickupCoords && Number.isFinite(Number(st.pickupCoords.lat)) && Number.isFinite(Number(st.pickupCoords.lng)));
  const enrichedOrders = fleetMatchedOrders.map((o) => {
    let distKm = null;
    if (hasDrvGps && Number.isFinite(Number(o.pickup_lat)) && Number.isFinite(Number(o.pickup_lng)) && typeof getDistanceKmBetween === 'function') {
      distKm = getDistanceKmBetween(Number(st.pickupCoords.lat), Number(st.pickupCoords.lng), Number(o.pickup_lat), Number(o.pickup_lng));
    }
    return { ...o, _distToPickup: distKm };
  });

  enrichedOrders.sort((a, b) => {
    const da = a._distToPickup === null ? 9999 : a._distToPickup;
    const db = b._distToPickup === null ? 9999 : b._distToPickup;
    return da - db;
  });

  const visibleOrders = enrichedOrders.filter((o) => {
    if (!driverRadarMaxKm || driverRadarMaxKm <= 0) return true;
    if (o._distToPickup === null) return true;
    return o._distToPickup <= driverRadarMaxKm;
  });
  const hiddenFarCount = enrichedOrders.length - visibleOrders.length;

  // Bunyikan nada dering & getar jika ada order BARU yang masuk ke radar
  let hasBrandNewOrder = false;
  visibleOrders.forEach((o) => {
    if (!driverSeenOrderIds.has(o.id)) {
      if (driverRadarInitialized) hasBrandNewOrder = true;
      driverSeenOrderIds.add(o.id);
    }
  });
  driverRadarInitialized = true;

  if (hasBrandNewOrder) {
    unlockAndPlayDriverTone('new_order');
    showDopenToast('🔔 Orderan baru masuk di sekitar Anda!');
  }

  // Cegah re-render berkedip saat auto-refresh jika daftar order belum berubah
  const renderSig = `${driverRadarMaxKm}|${hiddenFarCount}|` + visibleOrders.map(o => `${o.id}:${o._distToPickup !== null ? o._distToPickup.toFixed(1) : 'x'}`).join(',');
  if (isSilentRefresh && renderSig === driverLastRenderSignature) {
    return;
  }
  driverLastRenderSignature = renderSig;

  const radiusChips = [
    { km: 5, label: '≤ 5 km' },
    { km: 7, label: '≤ 7 km' },
    { km: 15, label: '≤ 15 km' },
    { km: 0, label: 'Semua' }
  ];

  const fleetTag = st.profile?.vehicle_type === 'mobil' ? 'Armada Mobil' : 'Armada Motor';

  area.innerHTML = `
    <div class="space-y-2 mb-1">
      <div class="flex justify-between items-center gap-2">
        <div class="flex items-center gap-1.5 min-w-0">
          <span class="font-black text-xs text-slate-800 truncate">Radar ${fleetTag} (${visibleOrders.length}${hiddenFarCount > 0 ? ` • +${hiddenFarCount} jauh` : ''})</span>
          <span class="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-black text-[9px] shrink-0">● Auto</span>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <button type="button" onclick="testDriverRingtone()" class="text-[10px] font-extrabold text-amber-700 bg-amber-50 border border-amber-300 px-2 py-0.5 rounded-lg">🔊 Tes Suara</button>
          <button type="button" onclick="driverLastRenderSignature=''; loadDriverOrders(false);" class="text-[11px] font-extrabold text-dopen underline">Refresh</button>
        </div>
      </div>
      <div class="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <span class="text-[10px] font-bold text-slate-500 shrink-0">Jarak Jemput:</span>
        ${radiusChips.map((rc) => `
          <button type="button" onclick="setDriverRadarRadius(${rc.km})" class="px-2.5 py-1 rounded-xl text-[10px] font-black border transition shrink-0 ${driverRadarMaxKm === rc.km ? 'bg-dopen text-white border-amber-400 shadow-sm' : 'bg-white text-slate-600 border-slate-200'}">
            ${rc.label}
          </button>
        `).join('')}
      </div>
    </div>

    ${visibleOrders.map(o => {
      const distBadge = o._distToPickup !== null
        ? `<span class="px-2 py-0.5 rounded-md text-[9px] font-black ${o._distToPickup <= 3 ? 'bg-emerald-100 text-emerald-800' : (o._distToPickup <= 7 ? 'bg-blue-100 text-dopen' : 'bg-amber-100 text-amber-900')}">📍 ${o._distToPickup.toFixed(1)} km</span>`
        : '';
      return `
        <div class="p-4 bg-white border-2 border-slate-200 hover:border-amber-400 rounded-2xl text-xs space-y-2 shadow-sm animate-dopen-card">
          <div class="flex justify-between items-center gap-1.5">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="font-black text-dopen">${o.order_code} • ${formatOrderFleetLabel(o)}</span>
              ${distBadge}
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <span class="px-2 py-0.5 rounded-md text-[9px] font-black ${o.payment_status === 'paid' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}">${o.payment_status === 'paid' ? 'NON-TUNAI' : 'TUNAI'}</span>
              <span class="font-black text-emerald-700 text-sm">${fmtRpDriver(o.final_fare)}</span>
            </div>
          </div>
          <div class="text-slate-600 space-y-0.5">
            <div><strong>Jemput:</strong> ${o.pickup_address}</div>
            <div><strong>Tujuan:</strong> ${o.dropoff_address}</div>
            ${o.item_description ? `<div class="text-amber-800 font-semibold"><strong>Catatan:</strong> ${o.item_description}</div>` : ''}
          </div>
          <button onclick="acceptDriverOrder('${o.id}')" class="w-full bg-dopen hover:bg-blue-700 text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">
            Ambil Orderan Ini
          </button>
        </div>
      `;
    }).join('') || `
      <div class="bg-blue-50/50 border border-blue-200 rounded-3xl p-6 text-center space-y-2">
        <div class="font-extrabold text-dopen text-sm">
          ${hiddenFarCount > 0 ? `Belum ada order ${fleetTag} dalam radius ${driverRadarMaxKm} km` : `Mencari Orderan ${fleetTag} di Sekitar...`}
        </div>
        <p class="text-[11px] text-slate-500">
          ${hiddenFarCount > 0
            ? `Ada <strong>${hiddenFarCount} orderan</strong> di kantong zona lain yang lebih jauh dari lokasi Anda.`
            : 'Radar menyegarkan otomatis tiap 12 detik & bunyi dering menyala begitu pesanan masuk.'}
        </p>
        ${hiddenFarCount > 0 ? `<button type="button" onclick="setDriverRadarRadius(0)" class="px-4 py-2 rounded-xl bg-dopen text-white font-extrabold text-[11px] border border-amber-400">Lihat Semua Order (${hiddenFarCount})</button>` : ''}
      </div>
    `}
  `;
}

async function acceptDriverOrder(orderId) {
  const st = window.DOPEN_STATE;
  const zone = st.activeZone;
  const minCashBal = Number(zone?.min_driver_cash_balance ?? 10000);
  const currentBal = Number(st.profile?.wallet_balance || 0);

  const { data: targetOrd } = await window.sb
    .from('orders')
    .select('id, payment_status, service_type, vehicle_subtype')
    .eq('id', orderId)
    .single();

  if (targetOrd && !isOrderCompatibleWithDriver(targetOrd, st.profile)) {
    return showDopenAlert(
      'Jenis Armada Tidak Sesuai',
      `Orderan ini diperuntukkan bagi <strong>${formatOrderFleetLabel(targetOrd)}</strong>, tidak sesuai dengan jenis kendaraan akun Anda.`
    );
  }

  if (targetOrd && targetOrd.payment_status !== 'paid' && currentBal < minCashBal) {
    return showDopenAlert(
      'Saldo Belum Mencukupi',
      `Order pembayaran Tunai memerlukan saldo minimal ${fmtRpDriver(minCashBal)} untuk potongan komisi otomatis. Silakan Top-Up saldo terlebih dahulu di menu Dompet.`
    );
  }

  const { error } = await window.sb.from('orders').update({
    driver_id: st.user.id,
    status: 'accepted'
  }).eq('id', orderId).is('driver_id', null);

  if (error) return showDopenToast('Orderan sudah diambil driver lain.', 'error');
  showDopenToast('Orderan berhasil diambil! Ketuk tombol Google Maps untuk navigasi ke titik jemput.');
  loadDriverOrders(false);
}

async function updateDriverOrderStep(orderId, nextStatus, msg) {
  await window.sb.from('orders').update({ status: nextStatus }).eq('id', orderId);
  showDopenToast(msg);
  loadDriverOrders(false);
}

async function completeDriverOrder(orderId) {
  const st = window.DOPEN_STATE;
  const btn = document.getElementById('btnCompleteOrder');
  await refreshProfile();
  const p = st.profile;
  const zone = st.activeZone || {};

  const { data: ord } = await window.sb.from('orders').select('*').eq('id', orderId).single();
  if (!ord) return;

  const needDeliveryProof = ['kurir_barang', 'dopen_food', 'titip_belanja', 'isi_galon'].includes(ord.service_type);
  const proofFile = document.getElementById('drvProofPhotoInput')?.files?.[0];
  if (needDeliveryProof && !proofFile && !ord.proof_photo_url) {
    return showDopenAlert('Wajib Foto Bukti Serah-Terima', 'Ambil foto bukti penyerahan paket / pesanan terlebih dahulu sebelum menyelesaikan orderan ini.');
  }

  if (btn) { btn.disabled = true; btn.innerText = 'Menyelesaikan...'; }
  try {
    let proofPhotoUrl = ord.proof_photo_url || null;
    if (proofFile) {
      proofPhotoUrl = await compressProductImage(proofFile, 640);
    }

    const fare = Number(ord.gross_fare) || Number(ord.final_fare) || 0;
    const isCarOrder = p.vehicle_type === 'mobil' || ord.service_type === 'mobil';
    const commPct = isCarOrder
      ? (p.is_car_branded ? Number(zone.car_commission_branding_pct ?? 12) : Number(zone.car_commission_standard_pct ?? 18))
      : Number(zone.commission_pct ?? 15);
    const platformFee = Math.round((fare * commPct) / 100);
    const wasUnpaidCash = ord.payment_status !== 'paid';

    const kitTotal = Number(p.kit_total_price) || 0;
    const kitPaid = Number(p.kit_paid_amount) || 0;
    const kitRemain = p.dopen_kit_issued ? Math.max(0, kitTotal - kitPaid) : 0;
    const kitDeduct = kitRemain > 0 ? Math.min(kitRemain, Number(zone.kit_deduct_per_trip ?? 2000)) : 0;

    await window.sb.from('orders').update({
      status: 'completed',
      payment_status: 'paid',
      platform_fee: platformFee,
      proof_photo_url: proofPhotoUrl
    }).eq('id', orderId);

    const curBal = Number(p.wallet_balance || 0);
    const cashCommDeduct = wasUnpaidCash ? platformFee : 0;
    const nextBal = curBal - cashCommDeduct - kitDeduct;
    const nextKitPaid = kitPaid + kitDeduct;

    const profUpdates = {
      total_trips: (Number(p.total_trips) || 0) + 1,
      wallet_balance: nextBal
    };
    if (kitDeduct > 0) {
      profUpdates.kit_paid_amount = nextKitPaid;
      if (nextKitPaid >= kitTotal) profUpdates.kit_due_date = null;
    }
    await window.sb.from('profiles').update(profUpdates).eq('id', st.user.id);

    try {
      const txLogs = [];
      if (cashCommDeduct > 0) {
        txLogs.push({
          user_id: st.user.id,
          order_id: orderId,
          type: 'commission',
          amount: -cashCommDeduct,
          balance_after: curBal - cashCommDeduct,
          notes: `Komisi ${commPct}% order tunai ${ord.order_code}`
        });
      }
      if (kitDeduct > 0) {
        txLogs.push({
          user_id: st.user.id,
          order_id: orderId,
          type: 'kit_installment',
          amount: -kitDeduct,
          balance_after: nextBal,
          notes: `Cicilan otomatis Dopen Kit (${ord.order_code})`
        });
      }
      if (txLogs.length > 0) {
        await window.sb.from('wallet_transactions').insert(txLogs);
      }
    } catch (e) {}

    let pitDeducted = 0;
    try {
      const { data: pitRes } = await window.sb.rpc('deduct_driver_pitstop_on_trip', { p_order_id: orderId });
      pitDeducted = Number(pitRes?.deducted || 0);
    } catch (e) {}

    await refreshProfile();
    driverHasActiveOrder = false;
    driverLastRenderSignature = '';
    const extras = [];
    if (kitDeduct > 0) extras.push(`Kit ${fmtRpDriver(kitDeduct)}`);
    if (pitDeducted > 0) extras.push(`Pitstop ${fmtRpDriver(pitDeducted)}`);
    const detailMsg = extras.length > 0
      ? `Order selesai! Komisi ${commPct}% (${fmtRpDriver(platformFee)}) + Cicilan ${extras.join(' & ')} diproses.`
      : `Order selesai! Komisi ${commPct}% (${fmtRpDriver(platformFee)}) tercatat.`;
    showDopenToast(detailMsg);
    renderDriverHome();
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = '✓ Selesaikan Orderan'; }
  }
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

function reportDriverIncident(orderId, orderCode) {
  const modal = document.getElementById('dopenCustomDialog');
  const box = document.getElementById('dopenCustomDialogBox');
  if (!modal || !box) return;

  box.innerHTML = `
    <div class="text-left space-y-2.5 text-xs">
      <div class="font-black text-sm text-dopen">Lapor Insiden &amp; Klaim Bantuan (${orderCode})</div>
      <div>
        <label class="text-[10px] font-bold text-slate-500">Jenis Kejadian</label>
        <select id="drvIncType" class="dopen-input mt-0.5">
          <option value="fictitious_order">Order Fiktif / Pemesan Tidak Bisa Dihubungi</option>
          <option value="tire_repair">Ban Bocor / Kendala Darurat Saat Antar</option>
        </select>
      </div>
      <input id="drvIncNote" type="text" placeholder="Jelaskan kronologi kejadian..." class="dopen-input" />
      <label class="block border-2 border-dashed border-amber-400 bg-blue-50/40 rounded-xl p-2.5 text-center cursor-pointer font-bold text-slate-700">
        ${DOPEN_ICONS.camera} <span id="drvIncPhotoLbl">Foto Bukti (Nota / Ban Bocor / Chat)</span>
        <input id="drvIncPhotoFile" type="file" accept="image/*" onchange="document.getElementById('drvIncPhotoLbl').innerText = this.files[0]?.name || 'Foto dipilih'" class="hidden" />
      </label>
      <div class="grid grid-cols-2 gap-2 pt-1">
        <button onclick="document.getElementById('dopenCustomDialog').classList.add('hidden')" class="bg-slate-100 text-slate-700 font-bold py-2.5 rounded-xl">Batal</button>
        <button id="btnSendDrvInc" onclick="submitDriverIncidentClaim('${orderId}')" class="bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">Kirim Laporan</button>
      </div>
    </div>
  `;
  modal.classList.remove('hidden');
}

async function submitDriverIncidentClaim(orderId) {
  const st = window.DOPEN_STATE;
  const incType = document.getElementById('drvIncType')?.value || 'fictitious_order';
  const note = document.getElementById('drvIncNote')?.value.trim();
  const file = document.getElementById('drvIncPhotoFile')?.files?.[0];
  const btn = document.getElementById('btnSendDrvInc');

  if (!note) return showDopenToast('Tulis kronologi kejadian terlebih dahulu!', 'error');

  if (btn) { btn.disabled = true; btn.innerText = 'Mengirim...'; }
  try {
    let photoUrl = null;
    if (file) photoUrl = await compressProductImage(file, 600);

    const { error } = await window.sb.from('orders').update({
      incident_type: incType,
      incident_status: 'pending_review',
      incident_note: note,
      incident_photo_url: photoUrl,
      incident_lat: st.pickupCoords?.lat || null,
      incident_lng: st.pickupCoords?.lng || null
    }).eq('id', orderId);

    if (error) return showDopenAlert('Gagal Kirim Laporan', error.message);
    document.getElementById('dopenCustomDialog')?.classList.add('hidden');
    showDopenToast('Laporan insiden & bukti dikirim ke Admin Kota untuk validasi bantuan.');
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = 'Kirim Laporan'; }
  }
}
