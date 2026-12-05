// app-core.js - Inti Dopen (RBAC, Pitstop Head, Polygon Geofence, MFA 2FA, Auto-Logout, Chat, Rekening Kerja & QR Validasi Publik)
let isRegisterMode = false;
let gpsInterval = null;
let wakeLock = null;
let isZoneAvailable = true;
let pinnedAnnouncement = '';
let html5QrScanner = null;
let isCustomerMapOpen = false;
let cachedTerrainZones = [];
let adminIdleTimer = null;
let adminIdleGuardStarted = false;

// =========================================================================
// 0. VERIFIKASI QR PUBLIK & CETAK DOKUMEN REKENING KERJA DOPEN
// =========================================================================
async function checkPublicWorkStatementQr() {
  const params = new URLSearchParams(window.location.search);
  const docCode = params.get('verify_rk');
  if (!docCode) return false;

  const cleanUrl = `${window.location.origin}${window.location.pathname}`;
  document.body.innerHTML = `
    <div class="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <div class="bg-white border-2 border-amber-400 rounded-3xl p-6 max-w-md w-full text-center shadow-xl">
        <div class="text-xs font-black text-dopen uppercase tracking-widest mb-2">Verifikasi Resmi Dopen</div>
        <div class="text-sm font-bold text-slate-500">Memeriksa keaslian dokumen ${docCode.replace(/</g, '&lt;')}...</div>
      </div>
    </div>
  `;

  try {
    const { data: doc, error } = await window.sb
      .from('work_statement_requests')
      .select('*')
      .eq('document_code', docCode)
      .eq('status', 'approved')
      .single();

    if (error || !doc) {
      document.body.innerHTML = `
        <div class="min-h-screen bg-slate-100 flex items-center justify-center p-4">
          <div class="bg-white border-2 border-red-400 rounded-3xl p-6 max-w-md w-full text-center shadow-xl space-y-3">
            <div class="w-14 h-14 rounded-2xl bg-red-100 text-red-700 font-black text-2xl flex items-center justify-center mx-auto">✕</div>
            <div class="text-base font-black text-slate-900">Dokumen Tidak Valid / Tidak Ditemukan</div>
            <p class="text-xs text-slate-600 leading-relaxed">Kode dokumen <strong>${docCode.replace(/</g, '&lt;')}</strong> tidak terdaftar atau belum dirilis secara resmi oleh Admin Pusat Dopen.</p>
            <a href="${cleanUrl}" class="inline-block w-full bg-slate-900 text-white font-extrabold py-3 rounded-2xl text-xs">Buka Aplikasi Dopen</a>
          </div>
        </div>
      `;
      return true;
    }

    const roleText = doc.partner_role === 'merchant' ? 'Mitra UMKM' : 'Mitra Driver';
    const releasedDate = doc.hq_reviewed_at ? new Date(doc.hq_reviewed_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' }) : '-';

    document.body.innerHTML = `
      <div class="min-h-screen bg-gradient-to-br from-[#04183B] via-[#0B3E8C] to-[#1264D8] flex items-center justify-center p-4">
        <div class="bg-white border-2 border-amber-400 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
          <div class="text-center border-b border-slate-200 pb-4">
            <span class="inline-block px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-400 text-[10px] font-black uppercase tracking-wider mb-2">✓ DOKUMEN ASLI & TERVERIFIKASI</span>
            <h1 class="text-lg font-black text-slate-900">Rekening Kerja Resmi Dopen</h1>
            <div class="text-xs font-extrabold text-dopen mt-0.5">${doc.document_code}</div>
          </div>

          <div class="space-y-2 text-xs">
            <div class="flex justify-between"><span class="text-slate-500">Nama Mitra</span><strong class="text-slate-900">${doc.snapshot_partner_name || '-'}</strong></div>
            <div class="flex justify-between"><span class="text-slate-500">Status Kemitraan</span><strong class="text-dopen">${roleText}</strong></div>
            <div class="flex justify-between"><span class="text-slate-500">Wilayah Operasional</span><strong class="text-slate-900">${doc.snapshot_zone_name || '-'}</strong></div>
            <div class="flex justify-between"><span class="text-slate-500">Periode Rekap</span><strong class="text-slate-900">${doc.period_start} s.d. ${doc.period_end}</strong></div>
            <div class="flex justify-between"><span class="text-slate-500">Keperluan</span><strong class="text-slate-900">${doc.purpose || '-'}</strong></div>
            <div class="flex justify-between"><span class="text-slate-500">Tanggal Rilis Pusat</span><strong class="text-slate-900">${releasedDate}</strong></div>
          </div>

          <div class="bg-blue-50 border-2 border-amber-300 rounded-2xl p-3.5 grid grid-cols-2 gap-3 text-center">
            <div>
              <div class="text-[10px] text-slate-500 font-bold">Total Order Selesai</div>
              <div class="text-base font-black text-dopen">${doc.snapshot_total_trips || 0} Trip</div>
            </div>
            <div>
              <div class="text-[10px] text-slate-500 font-bold">Hari Aktif / Rating</div>
              <div class="text-base font-black text-amber-700">${doc.snapshot_active_days || 0} Hr • ★ ${Number(doc.snapshot_avg_rating || 5).toFixed(1)}</div>
            </div>
            <div class="col-span-2 pt-2 border-t border-blue-200">
              <div class="text-[10px] text-slate-500 font-bold">Total Pendapatan Bersih Tercatat</div>
              <div class="text-xl font-black text-emerald-700">Rp ${(Number(doc.snapshot_net_income) || 0).toLocaleString('id-ID')}</div>
              <div class="text-[10px] text-slate-500 mt-0.5">Omzet Bruto: Rp ${(Number(doc.snapshot_gross_income) || 0).toLocaleString('id-ID')}</div>
            </div>
          </div>

          <p class="text-[10px] text-slate-500 leading-relaxed bg-slate-50 p-2.5 rounded-xl border border-slate-200">
            <strong>Disclaimer:</strong> Data di atas adalah catatan histori transaksi aktual yang tersimpan di sistem Dopen pada periode tersebut sebagai referensi kinerja usaha, dan <strong>bukan merupakan jaminan atau penanggungan kredit</strong> dari pihak Dopen.
          </p>

          <a href="${cleanUrl}" class="block w-full text-center bg-dopen text-white font-extrabold py-3 rounded-2xl border border-amber-400 text-xs">Buka Aplikasi Dopen</a>
        </div>
      </div>
    `;
    return true;
  } catch (e) {
    return false;
  }
}

async function printWorkStatementDocument(reqId) {
  const { data: doc, error } = await window.sb
    .from('work_statement_requests')
    .select('*')
    .eq('id', reqId)
    .single();

  if (error || !doc || doc.status !== 'approved') {
    return showDopenToast('Dokumen belum dirilis oleh Admin Pusat.', 'error');
  }

  const verifyUrl = `${window.location.origin}${window.location.pathname}?verify_rk=${encodeURIComponent(doc.document_code)}`;
  const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&color=0B3E8C&bgcolor=FFFFFF&data=${encodeURIComponent(verifyUrl)}`;
  const roleText = doc.partner_role === 'merchant' ? 'Mitra UMKM' : 'Mitra Driver';
  const releasedDate = doc.hq_reviewed_at
    ? new Date(doc.hq_reviewed_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })
    : new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });

  const printWin = window.open('', '_blank', 'width=820,height=960');
  if (!printWin) {
    return showDopenAlert('Pop-up Diblokir', 'Izinkan pop-up di browser Anda untuk mencetak atau menyimpan PDF Rekening Kerja.');
  }

  printWin.document.write(`
    <!DOCTYPE html>
    <html lang="id">
    <head>
    <meta charset="UTF-8" />
    <title>Rekening Kerja Dopen - ${doc.document_code}</title>
    <style>
      body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; padding: 32px; background: #fff; }
      .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #0B3E8C; padding-bottom: 14px; margin-bottom: 22px; }
      .brand { font-size: 24px; font-weight: 900; color: #0B3E8C; letter-spacing: 1px; }
      .subbrand { font-size: 11px; color: #475569; margin-top: 2px; }
      .doc-title { text-align: center; margin: 18px 0; }
      .doc-title h2 { margin: 0; font-size: 18px; text-transform: uppercase; color: #0B3E8C; }
      .doc-title div { font-size: 12px; font-weight: 700; color: #64748b; margin-top: 4px; }
      table { width: 100%; border-collapse: collapse; margin-bottom: 18px; font-size: 13px; }
      td, th { padding: 9px 12px; border: 1px solid #cbd5e1; text-align: left; }
      th { background: #eff6ff; color: #0B3E8C; font-weight: 700; }
      .summary-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 20px; }
      .card { border: 1.5px solid #f59e0b; background: #f8fafc; border-radius: 10px; padding: 12px; text-align: center; }
      .card .lbl { font-size: 11px; color: #64748b; font-weight: 700; }
      .card .val { font-size: 18px; font-weight: 900; color: #0B3E8C; margin-top: 4px; }
      .footer { display: flex; justify-content: space-between; align-items: center; margin-top: 26px; border-top: 1px dashed #cbd5e1; padding-top: 16px; }
      .qr-box { text-align: center; }
      .qr-box img { width: 125px; height: 125px; border: 1px solid #cbd5e1; padding: 4px; border-radius: 8px; }
      .disclaimer { font-size: 10px; color: #475569; background: #f1f5f9; padding: 10px 12px; border-radius: 8px; margin-top: 18px; line-height: 1.5; }
      @media print { .no-print { display: none; } body { padding: 14px; } }
    </style>
    </head>
    <body>
      <div class="no-print" style="margin-bottom:16px; text-align:right;">
        <button onclick="window.print()" style="background:#0B3E8C; color:#fff; border:none; padding:10px 18px; border-radius:8px; font-weight:700; cursor:pointer;">Cetak / Simpan PDF</button>
      </div>
      <div class="header">
        <div>
          <div class="brand">DOPEN INDONESIA</div>
          <div class="subbrand">Platform Transportasi, Pengantaran & Ekosistem UMKM Lokal</div>
        </div>
        <div style="text-align:right; font-size:11px; color:#334155;">
          <strong>Dokumen Resmi Terverifikasi</strong><br/>
          No: ${doc.document_code}<br/>
          Rilis: ${releasedDate}
        </div>
      </div>

      <div class="doc-title">
        <h2>Rekening Kerja & Ringkasan Kinerja Mitra</h2>
        <div>Periode: ${doc.period_start} s.d. ${doc.period_end}</div>
      </div>

      <table>
        <tr><th style="width:32%;">Nama Lengkap Mitra</th><td><strong>${doc.snapshot_partner_name || '-'}</strong></td></tr>
        <tr><th>Kategori Kemitraan</th><td>${roleText}</td></tr>
        <tr><th>Wilayah Operasional</th><td>${doc.snapshot_zone_name || '-'}</td></tr>
        <tr><th>Keperluan Pengajuan</th><td>${doc.purpose || '-'}</td></tr>
      </table>

      <div class="summary-grid">
        <div class="card">
          <div class="lbl">Total Order Selesai</div>
          <div class="val">${doc.snapshot_total_trips || 0} Trip</div>
        </div>
        <div class="card">
          <div class="lbl">Hari Aktif & Rating</div>
          <div class="val">${doc.snapshot_active_days || 0} Hr • ★ ${Number(doc.snapshot_avg_rating || 5).toFixed(1)}</div>
        </div>
        <div class="card">
          <div class="lbl">Pendapatan Bersih</div>
          <div class="val" style="color:#047857;">Rp ${(Number(doc.snapshot_net_income) || 0).toLocaleString('id-ID')}</div>
        </div>
      </div>

      <table>
        <thead>
          <tr><th>Komponen Rekapitulasi</th><th>Nilai Tercatat di Sistem</th></tr>
        </thead>
        <tbody>
          <tr><td>Total Omzet Bruto Periode</td><td>Rp ${(Number(doc.snapshot_gross_income) || 0).toLocaleString('id-ID')}</td></tr>
          <tr><td>Total Pendapatan Bersih Mitra</td><td><strong>Rp ${(Number(doc.snapshot_net_income) || 0).toLocaleString('id-ID')}</strong></td></tr>
          <tr><td>Rata-Rata Pendapatan per Order</td><td>Rp ${doc.snapshot_total_trips > 0 ? Math.round((Number(doc.snapshot_net_income) || 0) / doc.snapshot_total_trips).toLocaleString('id-ID') : '0'}</td></tr>
        </tbody>
      </table>

      <div class="footer">
        <div style="max-width:65%; font-size:12px; line-height:1.6;">
          <strong>Validasi Keaslian Dokumen:</strong><br/>
          Pihak perbankan, koperasi, atau lembaga pembiayaan dapat memindai <strong>QR Code</strong> di samping menggunakan kamera ponsel untuk memverifikasi kecocokan data asli secara langsung pada server Dopen.
        </div>
        <div class="qr-box">
          <img src="${qrImgUrl}" alt="QR Validasi" />
          <div style="font-size:10px; font-weight:700; color:#0B3E8C; margin-top:4px;">Scan QR Validasi</div>
        </div>
      </div>

      <div class="disclaimer">
        <strong>Klausul Hukum (Disclaimer):</strong> Dokumen Rekening Kerja ini diterbitkan secara elektronik berdasarkan riwayat transaksi aktual mitra yang tercatat pada sistem Dopen selama periode tertera. Dokumen ini semata-mata berfungsi sebagai referensi riwayat aktivitas dan pendapatan usaha mitra, serta <strong>bukan merupakan surat jaminan, rekomendasi kredit mengikat, ataupun penanggungan kewajiban finansial</strong> dari pihak manajemen Dopen.
      </div>
    </body>
    </html>
  `);
  printWin.document.close();
}

// =========================================================================
// HELPER RBAC, DESKTOP GUARD, IDLE AUTO-LOGOUT & KOMPENSASI TERJAMIN
// =========================================================================
function isSuperAdmin() {
  const r = window.DOPEN_STATE?.profile?.role;
  return r === 'super_admin' || r === 'admin';
}

function isCityAdmin() {
  return window.DOPEN_STATE?.profile?.role === 'city_admin';
}

function isAnyAdmin() {
  return isSuperAdmin() || isCityAdmin();
}

function isPitstopHead() {
  return window.DOPEN_STATE?.profile?.role === 'pitstop_head';
}

function isDesktopViewport() {
  return window.innerWidth >= 1024;
}

function initAdminIdleLogoutGuard() {
  if (!isAnyAdmin() || adminIdleGuardStarted) return;
  adminIdleGuardStarted = true;
  const IDLE_LIMIT_MS = 20 * 60 * 1000;

  const resetTimer = () => {
    if (adminIdleTimer) clearTimeout(adminIdleTimer);
    adminIdleTimer = setTimeout(async () => {
      await showDopenAlert(
        'Sesi Berakhir Otomatis',
        'Demi keamanan posko, akun Admin otomatis keluar karena tidak ada aktivitas selama 20 menit.',
        'Login Ulang'
      );
      logoutUser();
    }, IDLE_LIMIT_MS);
  };

  ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'].forEach(evt => {
    window.addEventListener(evt, resetTimer, { passive: true });
  });
  resetTimer();
}

async function enforceMfaChallengeIfNeeded() {
  try {
    const { data: aalData, error } = await window.sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || !aalData) return true;
    if (aalData.nextLevel === 'aal2' && aalData.currentLevel !== 'aal2') {
      const { data: factorsData } = await window.sb.auth.mfa.listFactors();
      const totpFactor = (factorsData?.totp || []).find(f => f.status === 'verified');
      if (!totpFactor) return true;

      return await new Promise((resolve) => {
        const modal = document.getElementById('dopenCustomDialog');
        const box = document.getElementById('dopenCustomDialogBox');
        if (!modal || !box) return resolve(true);

        box.innerHTML = `
          <div class="w-12 h-12 rounded-2xl bg-dopen text-amber-300 border-2 border-amber-400 flex items-center justify-center mx-auto mb-3 font-black text-lg">${DOPEN_ICONS.shield}</div>
          <div class="font-extrabold text-base text-slate-900 mb-1">Verifikasi Google Authenticator</div>
          <p class="text-xs text-slate-600 leading-relaxed mb-3">Masukkan 6 digit kode dari aplikasi Google Authenticator di HP Anda untuk masuk ke Dashboard.</p>
          <input id="mfaLoginCodeInput" type="text" inputmode="numeric" maxlength="6" placeholder="000000" class="w-full px-3.5 py-3 border-2 border-slate-300 focus:border-amber-400 rounded-xl text-center text-lg font-black tracking-[0.4em] mb-2 focus:outline-none" />
          <p id="mfaLoginErr" class="text-[11px] text-red-600 font-bold mb-3 hidden"></p>
          <div class="grid grid-cols-2 gap-2">
            <button id="btnMfaCancel" class="bg-slate-100 text-slate-700 font-bold py-2.5 rounded-xl text-xs">Keluar</button>
            <button id="btnMfaVerify" class="bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400 text-xs">Verifikasi</button>
          </div>
        `;
        modal.classList.remove('hidden');
        const inp = document.getElementById('mfaLoginCodeInput');
        const errEl = document.getElementById('mfaLoginErr');
        inp.focus();

        document.getElementById('btnMfaCancel').onclick = () => {
          modal.classList.add('hidden');
          logoutUser();
          resolve(false);
        };

        document.getElementById('btnMfaVerify').onclick = async () => {
          const code = inp.value.trim();
          if (code.length !== 6) {
            errEl.innerText = 'Masukkan tepat 6 digit angka.';
            errEl.classList.remove('hidden');
            return;
          }
          const btn = document.getElementById('btnMfaVerify');
          btn.disabled = true; btn.innerText = 'Memeriksa...';
          errEl.classList.add('hidden');
          const { error: verErr } = await window.sb.auth.mfa.challengeAndVerify({
            factorId: totpFactor.id,
            code
          });
          if (verErr) {
            btn.disabled = false; btn.innerText = 'Verifikasi';
            errEl.innerText = 'Kode salah atau kedaluwarsa. Coba kode terbaru.';
            errEl.classList.remove('hidden');
          } else {
            modal.classList.add('hidden');
            showDopenToast('Verifikasi Google Authenticator berhasil!');
            resolve(true);
          }
        };
      });
    }
    return true;
  } catch (e) {
    return true;
  }
}

function needsDriverSelfieCheck(zone, profile) {
  if (!zone || !zone.selfie_check_enabled) return false;
  if (!profile || profile.role !== 'driver') return false;
  if (!profile.last_selfie_verified_at) return true;
  const verifiedDate = new Date(profile.last_selfie_verified_at).toISOString().slice(0, 10);
  const todayDate = new Date().toISOString().slice(0, 10);
  return verifiedDate !== todayDate;
}

async function creditDriverCompensation(driverId, amount, txType = 'cancel_compensation', orderId = null, notes = 'Kompensasi Driver') {
  const amt = Math.max(0, Number(amount) || 0);
  if (!driverId || amt <= 0) return false;

  const { data: drv } = await window.sb
    .from('profiles')
    .select('wallet_balance')
    .eq('id', driverId)
    .single();

  const currentBal = Number(drv?.wallet_balance || 0);
  const newBal = currentBal + amt;

  const { error: updErr } = await window.sb
    .from('profiles')
    .update({ wallet_balance: newBal })
    .eq('id', driverId);

  if (updErr) return false;

  await window.sb.from('wallet_transactions').insert([{
    user_id: driverId,
    order_id: orderId || null,
    type: txType,
    amount: amt,
    balance_after: newBal,
    notes
  }]);

  if (window.DOPEN_STATE?.user?.id === driverId) {
    await refreshProfile();
  }
  return true;
}

function renderAdminDesktopOnlyBlock() {
  const roleTitle = isSuperAdmin() ? 'Super Admin' : 'Admin Kota';
  return `
    <div class="min-h-[75vh] flex flex-col justify-center items-center p-5 text-center animate-dopen-card">
      <div class="w-full max-w-sm bg-dopen-hero text-white rounded-3xl p-6 border-2 border-amber-400 shadow-2xl space-y-3">
        <div class="w-14 h-14 rounded-2xl bg-white/15 border border-amber-300 flex items-center justify-center mx-auto text-amber-300 font-black text-xl">
          ${DOPEN_ICONS.shield}
        </div>
        <div class="text-xs font-black uppercase tracking-widest text-amber-300">Akses Terbatas Perangkat</div>
        <h3 class="text-lg font-black leading-snug">Dashboard ${roleTitle} Khusus Komputer / Laptop</h3>
        <p class="text-xs text-blue-100 leading-relaxed">
          Demi kenyamanan membaca data analitik, audit transaksi, dan pengelolaan multi-kota, panel <strong>${roleTitle}</strong> hanya dibuka melalui layar komputer atau laptop.
        </p>
        <button onclick="logoutUser()" class="w-full mt-2 bg-white text-slate-900 font-extrabold py-3 rounded-2xl border-2 border-amber-400 text-xs shadow">
          Keluar Akun
        </button>
      </div>
    </div>
  `;
}

async function logAdminActivity(actionType, targetInfo = '', details = '', zoneIdOverride = null) {
  try {
    const st = window.DOPEN_STATE;
    if (!st.user || !isAnyAdmin()) return;
    const zId = zoneIdOverride || st.profile?.assigned_zone_id || st.activeZone?.id || null;
    await window.sb.from('admin_logs').insert([{
      admin_id: st.user.id,
      zone_id: zId,
      action_type: actionType,
      target_info: targetInfo,
      details: details
    }]);
  } catch (e) {}
}

// =========================================================================
// HELPER JAM RAWAN / DARURAT, AUTO-DISPATCH ADIL & ZONA MEDAN KHUSUS
// =========================================================================
function isHourInRange(currentHour, startHour, endHour) {
  const s = Number(startHour);
  const e = Number(endHour);
  if (!Number.isFinite(s) || !Number.isFinite(e)) return false;
  if (s === e) return false;
  if (s < e) return currentHour >= s && currentHour < e;
  return currentHour >= s || currentHour < e;
}

function getZoneCurfewStatus(zone) {
  if (!zone || !zone.curfew_enabled) return { blocked: false, reason: '', message: '' };
  const nowHour = new Date().getHours();
  const hasSchedule = Number(zone.curfew_start_hour) !== Number(zone.curfew_end_hour);
  const inCurfewHour = hasSchedule ? isHourInRange(nowHour, zone.curfew_start_hour, zone.curfew_end_hour) : true;
  const isBlocked = !hasSchedule || inCurfewHour;
  const politeMsg = zone.curfew_notice ||
    `Demi keselamatan bersama, layanan Dopen di wilayah ${zone.zone_name} sedang dihentikan sementara karena situasi keamanan / jam rawan. Terima kasih atas pengertian Anda.`;

  return {
    blocked: isBlocked,
    reason: hasSchedule ? `Jam Rawan (${String(zone.curfew_start_hour).padStart(2, '0')}:00 - ${String(zone.curfew_end_hour).padStart(2, '0')}:00)` : 'Situasi Darurat / Keamanan Wilayah',
    message: politeMsg
  };
}

function isFairDispatchActive(zone) {
  if (!zone || zone.dispatch_mode !== 'auto_fair') return false;
  if (zone.fair_dispatch_active) return true;
  return isHourInRange(new Date().getHours(), zone.fair_dispatch_start_hour, zone.fair_dispatch_end_hour);
}

async function loadTerrainSurcharges(zoneId) {
  try {
    let q = window.sb.from('zone_terrain_surcharges').select('*').eq('is_active', true);
    if (zoneId) q = q.eq('zone_id', zoneId);
    const { data } = await q;
    cachedTerrainZones = data || [];
    return cachedTerrainZones;
  } catch (e) {
    return cachedTerrainZones;
  }
}

function evaluateTerrainSurcharge(baseFare, coordsList = [], zoneId = null) {
  const fare = Number(baseFare) || 0;
  const validCoords = (coordsList || []).filter(c => c && Number.isFinite(Number(c.lat)) && Number.isFinite(Number(c.lng)));
  if (fare <= 0 || validCoords.length === 0 || !cachedTerrainZones.length) {
    return { extraAmount: 0, matchedAreas: [] };
  }

  const zonesToCheck = zoneId
    ? cachedTerrainZones.filter(z => !z.zone_id || z.zone_id === zoneId)
    : cachedTerrainZones;

  let extraAmount = 0;
  const matchedAreas = [];

  zonesToCheck.forEach(tz => {
    const rad = Number(tz.radius_km) || 1.0;
    const hitsPoint = validCoords.some(pt =>
      getDistanceKmBetween(Number(pt.lat), Number(pt.lng), Number(tz.center_lat), Number(tz.center_lng)) <= rad
    );
    if (hitsPoint) {
      const val = Number(tz.surcharge_value) || 0;
      const add = tz.surcharge_type === 'fixed' ? val : Math.round((fare * val) / 100);
      if (add > 0) {
        extraAmount += add;
        const labelMedan = tz.terrain_type === 'damaged_road' ? 'Jalan Rusak' : 'Medan Berbukit';
        matchedAreas.push(`${tz.area_name} (${labelMedan})`);
      }
    }
  });

  extraAmount = Math.round(extraAmount / 500) * 500;
  return { extraAmount, matchedAreas };
}

// =========================================================================
// POP-UP, TOAST & TOP NEON LOADER
// =========================================================================
function showDopenToast(message, type = 'info') {
  const container = document.getElementById('dopenToastContainer');
  if (!container) return;
  const bgStyle = type === 'error'
    ? 'bg-slate-900/95 text-amber-300 border-amber-400'
    : 'bg-[#0B3E8C]/95 text-white border-amber-400';

  const toast = document.createElement('div');
  toast.className = `${bgStyle} backdrop-blur-md border-2 px-4 py-3 rounded-2xl shadow-xl text-xs font-extrabold text-center transition-all duration-300 transform translate-y-0 opacity-100`;
  toast.innerText = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('opacity-0', '-translate-y-2');
    setTimeout(() => toast.remove(), 300);
  }, 2800);
}

function showDopenAlert(title, message, btnText = 'Mengerti') {
  return new Promise((resolve) => {
    const modal = document.getElementById('dopenCustomDialog');
    const box = document.getElementById('dopenCustomDialogBox');
    if (!modal || !box) { resolve(); return; }

    box.innerHTML = `
      <div class="w-12 h-12 rounded-2xl bg-blue-50 text-dopen border-2 border-amber-400 flex items-center justify-center mx-auto mb-3 font-black text-lg">i</div>
      <div class="font-extrabold text-base text-slate-900 mb-1">${title}</div>
      <div class="text-xs text-slate-600 leading-relaxed mb-4">${message}</div>
      <button id="btnDopenDialogOk" class="w-full bg-dopen text-white font-extrabold py-3 rounded-2xl border-2 border-amber-400 shadow text-xs">
        ${btnText}
      </button>
    `;
    modal.classList.remove('hidden');
    document.getElementById('btnDopenDialogOk').onclick = () => {
      modal.classList.add('hidden');
      resolve(true);
    };
  });
}

function showDopenConfirm(title, message, confirmText = 'Ya, Lanjutkan', cancelText = 'Batal') {
  return new Promise((resolve) => {
    const modal = document.getElementById('dopenCustomDialog');
    const box = document.getElementById('dopenCustomDialogBox');
    if (!modal || !box) { resolve(false); return; }

    box.innerHTML = `
      <div class="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 border-2 border-amber-400 flex items-center justify-center mx-auto mb-3 font-black text-lg">?</div>
      <div class="font-extrabold text-base text-slate-900 mb-1">${title}</div>
      <p class="text-xs text-slate-600 leading-relaxed mb-4">${message}</p>
      <div class="grid grid-cols-2 gap-2">
        <button id="btnDopenDialogCancel" class="bg-slate-100 text-slate-700 font-bold py-3 rounded-2xl text-xs">${cancelText}</button>
        <button id="btnDopenDialogConfirm" class="bg-dopen text-white font-extrabold py-3 rounded-2xl border-2 border-amber-400 shadow text-xs">${confirmText}</button>
      </div>
    `;
    modal.classList.remove('hidden');
    document.getElementById('btnDopenDialogCancel').onclick = () => { modal.classList.add('hidden'); resolve(false); };
    document.getElementById('btnDopenDialogConfirm').onclick = () => { modal.classList.add('hidden'); resolve(true); };
  });
}

function showDopenPrompt(title, placeholderText = 'Ketik di sini...') {
  return new Promise((resolve) => {
    const modal = document.getElementById('dopenCustomDialog');
    const box = document.getElementById('dopenCustomDialogBox');
    if (!modal || !box) { resolve(null); return; }

    box.innerHTML = `
      <div class="font-extrabold text-base text-dopen mb-1">${title}</div>
      <p class="text-[11px] text-slate-500 mb-3">Masukkan informasi di bawah ini</p>
      <input id="dopenDialogInput" type="text" placeholder="${placeholderText}" class="dopen-input mb-4" />
      <div class="grid grid-cols-2 gap-2">
        <button id="btnPromptCancel" class="bg-slate-100 text-slate-700 font-bold py-2.5 rounded-xl text-xs">Batal</button>
        <button id="btnPromptSave" class="bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400 text-xs">Simpan</button>
      </div>
    `;
    modal.classList.remove('hidden');
    const inp = document.getElementById('dopenDialogInput');
    inp.focus();
    document.getElementById('btnPromptCancel').onclick = () => { modal.classList.add('hidden'); resolve(null); };
    document.getElementById('btnPromptSave').onclick = () => {
      const val = inp.value.trim();
      modal.classList.add('hidden');
      resolve(val || null);
    };
  });
}

function setDopenLoading(isLoading) {
  const bar = document.getElementById('dopenGlobalLoader');
  if (bar) bar.classList.toggle('hidden', !isLoading);
}

function renderDopenSkeleton() {
  return `
    <div class="py-5 flex flex-col items-center justify-center gap-2 animate-dopen-card">
      <div class="dopen-dual-spinner"></div>
      <span class="text-[11px] font-bold text-slate-400 tracking-wide">Memuat data...</span>
    </div>
  `;
}

function drawTransparentLogoToCanvas(img, canvas) {
  if (!img || !canvas) return;
  canvas.width = img.naturalWidth || 600;
  canvas.height = img.naturalHeight || 260;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  try {
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (r > 235 && g > 235 && b > 235) data[i + 3] = 0;
      else if (r > 210 && g > 210 && b > 210) data[i + 3] = Math.max(0, 255 - ((r - 210) * 10));
    }
    ctx.putImageData(imgData, 0, 0);
  } catch (e) {}
}

function renderTransparentDigitekLogo() {
  const img = document.getElementById('rawLogoSource');
  const loginCanvas = document.getElementById('cleanLogoCanvas');
  const sidebarCanvas = document.getElementById('sidebarLogoCanvas');
  if (!img) return;

  const drawAll = () => {
    if (loginCanvas) drawTransparentLogoToCanvas(img, loginCanvas);
    if (sidebarCanvas) drawTransparentLogoToCanvas(img, sidebarCanvas);
  };

  if (img.complete && img.naturalWidth > 0) drawAll();
  else img.onload = drawAll;
}

function initMobileBackButtonGuard() {
  window.history.pushState({ dopenGuard: true }, '', window.location.href);

  window.addEventListener('popstate', () => {
    const st = window.DOPEN_STATE;
    window.history.pushState({ dopenGuard: true }, '', window.location.href);
    if (!st.user) return;

    const qrScanModal = document.getElementById('qrScannerModal');
    if (qrScanModal && !qrScanModal.classList.contains('hidden')) {
      stopDopenQrScanner();
      return;
    }
    const custQrModal = document.getElementById('customerQrModal');
    if (custQrModal && !custQrModal.classList.contains('hidden')) {
      closeCustomerQrModal();
      return;
    }

    if (isCustomerMapOpen && !isDesktopViewport() && !st.activeOrder) {
      if (typeof resetCustomerDraft === 'function') resetCustomerDraft();
      else toggleCustomerMapPicker(false);
      return;
    }

    if (st.currentTab !== 'home') {
      switchTab('home');
      return;
    }

    showDopenToast('Gunakan tombol Keluar Akun di menu Profile untuk logout');
  });
}

function toggleCustomerMapPicker(show, mode = 'dropoff') {
  isCustomerMapOpen = show;
  if (typeof mapClickMode !== 'undefined') mapClickMode = mode;

  const mapWrapper = document.getElementById('mapWrapper');
  const rolePanel = document.getElementById('rolePanel');
  const isDesktop = isDesktopViewport();
  const adminViewingRadarMap = isAnyAdmin() && window.DOPEN_STATE?.currentTab === 'radar_map';

  if (!mapWrapper || !rolePanel) return;

  if (show || (isDesktop && !isAnyAdmin()) || adminViewingRadarMap) {
    mapWrapper.classList.remove('hidden');
    if (!isDesktop && !isAnyAdmin()) {
      rolePanel.classList.add('map-overlay-sheet');
      rolePanel.classList.remove('bg-white', 'min-h-screen');
    }

    requestAnimationFrame(() => {
      initDopenMap();
      setTimeout(() => {
        if (window.dopenMap) {
          window.dopenMap.invalidateSize(true);
          const st = window.DOPEN_STATE;
          if (st.pickupCoords && !st.dropoffCoords) {
            window.dopenMap.setView([st.pickupCoords.lat, st.pickupCoords.lng], 15);
          }
        }
      }, 140);
    });
  } else {
    mapWrapper.classList.add('hidden');
    rolePanel.classList.remove('map-overlay-sheet');
    rolePanel.classList.add('bg-white', 'min-h-screen');
  }
}

const DOPEN_ICONS = {
  motor3d: `<svg class="w-9 h-9 mx-auto drop-shadow-md" viewBox="0 0 64 64"><defs><linearGradient id="gBlue" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#38BDF8"/><stop offset="100%" stop-color="#1264D8"/></linearGradient></defs><circle cx="16" cy="46" r="9" fill="#1E293B" stroke="#94A3B8" stroke-width="2"/><circle cx="16" cy="46" r="4" fill="#CBD5E1"/><circle cx="48" cy="46" r="9" fill="#1E293B" stroke="#94A3B8" stroke-width="2"/><circle cx="48" cy="46" r="4" fill="#CBD5E1"/><path d="M16 46 L26 30 L40 30 L48 46" fill="none" stroke="url(#gBlue)" stroke-width="5" stroke-linecap="round"/><path d="M22 28 C28 22, 38 22, 42 28 L38 35 L20 35 Z" fill="url(#gBlue)"/><circle cx="41" cy="20" r="4" fill="#FBBF24"/></svg>`,
  mobil3d: `<svg class="w-9 h-9 mx-auto drop-shadow-md" viewBox="0 0 64 64"><defs><linearGradient id="gCar" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#60A5FA"/><stop offset="100%" stop-color="#1264D8"/></linearGradient></defs><path d="M12 32 L18 20 C20 17, 23 16, 27 16 L37 16 C41 16, 44 17, 46 20 L52 32 Z" fill="#93C5FD"/><rect x="8" y="30" width="48" height="14" rx="6" fill="url(#gCar)"/><circle cx="18" cy="45" r="7" fill="#1E293B" stroke="#CBD5E1" stroke-width="2"/><circle cx="46" cy="45" r="7" fill="#1E293B" stroke="#CBD5E1" stroke-width="2"/><rect x="11" y="34" width="6" height="4" rx="2" fill="#FBBF24"/><rect x="47" y="34" width="6" height="4" rx="2" fill="#FBBF24"/></svg>`,
  kurir3d: `<svg class="w-9 h-9 mx-auto drop-shadow-md" viewBox="0 0 64 64"><polygon points="32,10 54,21 32,32 10,21" fill="#FBBF24"/><polygon points="10,21 32,32 32,54 10,43" fill="#D97706"/><polygon points="54,21 32,32 32,54 54,43" fill="#F59E0B"/><polygon points="22,15 44,26 39,29 17,18" fill="#1264D8"/></svg>`,
  umkm3d: `<svg class="w-9 h-9 mx-auto drop-shadow-md" viewBox="0 0 64 64"><rect x="12" y="28" width="40" height="24" rx="4" fill="#DBEAFE" stroke="#1264D8" stroke-width="2"/><path d="M8 28 L14 14 L50 14 L56 28 Z" fill="#1264D8"/><path d="M8 28 Q16 34 24 28 Q32 34 40 28 Q48 34 56 28" fill="#FBBF24"/><rect x="26" y="36" width="12" height="16" rx="2" fill="#1264D8"/></svg>`,
  titip3d: `<svg class="w-9 h-9 mx-auto drop-shadow-md" viewBox="0 0 64 64"><path d="M16 24 L48 24 L44 50 C43 52, 41 54, 39 54 L25 54 C23 54, 21 52, 20 50 Z" fill="#1264D8"/><path d="M23 24 C23 14, 41 14, 41 24" fill="none" stroke="#FBBF24" stroke-width="4" stroke-linecap="round"/><circle cx="27" cy="36" r="4" fill="#4ADE80"/><circle cx="37" cy="38" r="4" fill="#F87171"/></svg>`,
  galon3d: `<svg class="w-9 h-9 mx-auto drop-shadow-md" viewBox="0 0 64 64"><defs><linearGradient id="gWater" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#7DD3FC"/><stop offset="100%" stop-color="#0284C7"/></linearGradient></defs><rect x="25" y="8" width="14" height="6" rx="2" fill="#1264D8"/><path d="M22 14 L42 14 L46 24 L46 50 C46 53, 43 56, 40 56 L24 56 C21 56, 18 53, 18 50 L18 24 Z" fill="url(#gWater)" stroke="#BAE6FD" stroke-width="2"/><rect x="18" y="32" width="28" height="8" fill="#FFFFFF" opacity="0.55"/></svg>`,
  airTangki3d: `<svg class="w-8 h-8 mx-auto opacity-85" viewBox="0 0 64 64"><rect x="8" y="22" width="32" height="18" rx="9" fill="#0284C7"/><path d="M40 26 L52 26 L56 34 L56 40 L40 40 Z" fill="#1264D8"/><circle cx="18" cy="44" r="5" fill="#1E293B"/><circle cx="48" cy="44" r="5" fill="#1E293B"/><rect x="14" y="28" width="20" height="5" rx="2" fill="#BAE6FD"/></svg>`,
  tambalBan3d: `<svg class="w-8 h-8 mx-auto opacity-85" viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="#1E293B" stroke="#64748B" stroke-width="3"/><circle cx="32" cy="32" r="9" fill="#CBD5E1"/><path d="M42 14 L52 24 L46 30 L36 20 Z" fill="#FBBF24"/></svg>`,
  laundry3d: `<svg class="w-8 h-8 mx-auto opacity-85" viewBox="0 0 64 64"><rect x="14" y="10" width="36" height="44" rx="6" fill="#38BDF8"/><circle cx="32" cy="34" r="11" fill="#FFFFFF" stroke="#1264D8" stroke-width="3"/><circle cx="22" cy="17" r="2.5" fill="#FBBF24"/><circle cx="29" cy="17" r="2.5" fill="#FFFFFF"/></svg>`,
  barber3d: `<svg class="w-8 h-8 mx-auto opacity-85" viewBox="0 0 64 64"><circle cx="20" cy="44" r="7" fill="none" stroke="#1264D8" stroke-width="4"/><circle cx="44" cy="44" r="7" fill="none" stroke="#1264D8" stroke-width="4"/><path d="M24 38 L44 14 M40 38 L20 14" stroke="#F59E0B" stroke-width="4" stroke-linecap="round"/></svg>`,
  ticket3d: `<svg class="w-8 h-8 mx-auto opacity-85" viewBox="0 0 64 64"><rect x="10" y="18" width="44" height="28" rx="6" fill="#38BDF8"/><circle cx="10" cy="32" r="5" fill="#F1F5F9"/><circle cx="54" cy="32" r="5" fill="#F1F5F9"/><line x1="26" y1="20" x2="26" y2="44" stroke="#FFFFFF" stroke-width="2" stroke-dasharray="4 3"/></svg>`,
  hotel3d: `<svg class="w-8 h-8 mx-auto opacity-85" viewBox="0 0 64 64"><rect x="16" y="12" width="32" height="40" rx="4" fill="#1264D8"/><rect x="22" y="18" width="6" height="6" fill="#FBBF24"/><rect x="36" y="18" width="6" height="6" fill="#FBBF24"/><rect x="22" y="28" width="6" height="6" fill="#FBBF24"/><rect x="36" y="28" width="6" height="6" fill="#FBBF24"/><rect x="28" y="40" width="8" height="12" fill="#FFFFFF"/></svg>`,
  wisata3d: `<svg class="w-8 h-8 mx-auto opacity-85" viewBox="0 0 64 64"><circle cx="44" cy="18" r="7" fill="#FBBF24"/><path d="M8 46 L26 22 L40 38 L48 30 L56 46 Z" fill="#0EA5E9"/></svg>`,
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
  navPartners: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  navChat: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
  navProfile: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  navSettings: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
  navAnalytics: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`,
  navBook: `<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>`,
  qris: `<svg class="w-5 h-5 inline mr-1 -mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3"/><path d="M21 21v.01"/><path d="M12 7v3a2 2 0 0 1-2 2H7"/><path d="M3 12h.01"/><path d="M12 3h.01"/><path d="M12 16v.01"/><path d="M16 12h1"/><path d="M21 12v.01"/><path d="M12 21v-1"/></svg>`,
  bell: `<svg class="w-4 h-4 inline mr-1 -mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`
};

async function openCustomerPayQrModal() {
  const st = window.DOPEN_STATE;
  const modal = document.getElementById('customerQrModal');
  const content = document.getElementById('customerQrModalContent');
  if (!modal || !content) return;

  await refreshProfile();
  const bal = Number(st.profile?.wallet_balance || 0);
  const { data: activeOrders } = await window.sb.from('orders')
    .select('*').eq('customer_id', st.user.id)
    .in('status', ['searching', 'accepted', 'arrived_pickup', 'on_trip'])
    .eq('payment_status', 'unpaid')
    .order('created_at', { ascending: false }).limit(1);

  const ord = activeOrders && activeOrders.length > 0 ? activeOrders[0] : null;
  modal.classList.remove('hidden');

  if (ord) {
    st.activeOrder = ord;
    const qrData = `DOPENPAY|${ord.id}|${ord.order_code}|${ord.final_fare}`;
    const qrImg = `https://api.qrserver.com/v1/create-qr-code/?size=210x210&color=1264D8&bgcolor=FFFFFF&data=${encodeURIComponent(qrData)}`;
    const isEnough = bal >= Number(ord.final_fare);

    content.innerHTML = `
      <div class="inline-block px-3 py-1 rounded-full bg-blue-50 text-dopen border border-amber-400 text-[11px] font-black uppercase mb-2">Dopen Pay QR • ${ord.order_code}</div>
      <div class="text-2xl font-black text-slate-900 mb-1">Rp ${Number(ord.final_fare).toLocaleString('id-ID')}</div>
      <p class="text-xs text-slate-500 mb-3">Tunjukkan QR ini ke Driver atau klik Setujui di bawah</p>
      <div class="bg-blue-50/70 p-3 rounded-2xl border-2 border-amber-300 inline-block mb-3"><img src="${qrImg}" class="w-44 h-44 mx-auto rounded-xl" /></div>
      <div class="text-xs font-bold mb-3 ${isEnough ? 'text-dopen' : 'text-amber-700'}">Saldo Anda: Rp ${bal.toLocaleString('id-ID')}</div>
      ${isEnough ? `<button onclick="approveCustomerWalletQrPay('${ord.id}'); closeCustomerQrModal();" class="w-full bg-dopen text-white font-extrabold py-3.5 rounded-2xl border-2 border-amber-400 shadow mb-2 text-sm">Setujui Potong Saldo</button>` : `<div class="bg-amber-50 border border-amber-300 text-amber-900 text-[11px] p-2.5 rounded-xl mb-2 font-semibold">Saldo tidak mencukupi.</div>`}
      <button onclick="closeCustomerQrModal()" class="w-full bg-slate-200 text-slate-700 font-bold py-2.5 rounded-2xl text-xs">Tutup</button>
    `;
  } else {
    const userQrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=190x190&color=1264D8&bgcolor=FFFFFF&data=${encodeURIComponent(`DOPENUSER|${st.user.id}`)}`;
    content.innerHTML = `
      <div class="text-base font-black text-dopen mb-1">Dompet Dopen Pay QR</div>
      <div class="bg-dopen-hero text-white rounded-2xl p-3.5 my-3 border-2 border-amber-400">
        <div class="text-[11px] text-amber-200 font-semibold">Saldo Tersedia</div>
        <div class="text-xl font-black">Rp ${bal.toLocaleString('id-ID')}</div>
      </div>
      <img src="${userQrUrl}" class="w-36 h-36 mx-auto border-2 border-slate-200 rounded-2xl p-1.5 mb-3" />
      <p class="text-[11px] text-slate-500 mb-3">Buat pesanan terlebih dahulu untuk membayar tagihan via QR.</p>
      <button onclick="closeCustomerQrModal()" class="w-full bg-slate-800 text-white font-extrabold py-3 rounded-2xl text-xs">Tutup</button>
    `;
  }
}

function closeCustomerQrModal() {
  const modal = document.getElementById('customerQrModal');
  if (modal) modal.classList.add('hidden');
}

function startDopenQrScanner() {
  const modal = document.getElementById('qrScannerModal');
  if (!modal) return;
  modal.classList.remove('hidden');
  if (typeof Html5Qrcode === 'undefined') return showDopenToast('Kamera scanner belum siap.', 'error');

  html5QrScanner = new Html5Qrcode('qrReaderBox');
  html5QrScanner.start(
    { facingMode: 'environment' },
    { fps: 10, qrbox: { width: 220, height: 220 } },
    async (decodedText) => {
      await stopDopenQrScanner();
      if (decodedText.startsWith('DOPENPAY|')) {
        const [, orderId, orderCode, amount] = decodedText.split('|');
        await window.sb.from('orders').update({ payment_method: 'wallet_qr_request' }).eq('id', orderId);
        showDopenAlert('QR Terbaca!', `Order ${orderCode} (Rp ${Number(amount).toLocaleString('id-ID')}) terbaca. Menunggu Pelanggan menekan Setuju.`);
      } else {
        showDopenToast('Kode QR tidak valid.', 'error');
      }
    },
    () => {}
  ).catch(err => { showDopenToast('Kamera tidak tersedia: ' + err, 'error'); stopDopenQrScanner(); });
}

async function stopDopenQrScanner() {
  const modal = document.getElementById('qrScannerModal');
  if (modal) modal.classList.add('hidden');
  if (html5QrScanner) {
    try { await html5QrScanner.stop(); html5QrScanner.clear(); } catch (e) {}
    html5QrScanner = null;
  }
}

async function approveCustomerWalletQrPay(orderId) {
  const st = window.DOPEN_STATE;
  const { data, error } = await window.sb.rpc('pay_order_with_wallet_qr', { p_order_id: orderId, p_customer_id: st.user.id });
  if (error) showDopenAlert('Gagal', error.message);
  else if (data && !data.success) showDopenAlert('Perhatian', data.message);
  else {
    showDopenToast('Pembayaran Saldo QR Berhasil!');
    await refreshProfile();
    const { data: updatedOrder } = await window.sb.from('orders').select('*').eq('id', orderId).single();
    if (updatedOrder) st.activeOrder = updatedOrder;
    if (typeof renderCustomerActiveOrder === 'function') renderCustomerActiveOrder();
  }
}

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
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function autoDetectActiveZone(lat, lng) {
  const st = window.DOPEN_STATE;
  if (!st.allZones || st.allZones.length === 0) return;

  if ((isCityAdmin() || isPitstopHead()) && st.profile?.assigned_zone_id) {
    const assigned = st.allZones.find(z => z.id === st.profile.assigned_zone_id);
    if (assigned) { st.activeZone = assigned; isZoneAvailable = true; return; }
  }

  if (typeof findZoneForCoords === 'function') {
    const matched = findZoneForCoords(lat, lng, st.allZones);
    if (matched) {
      st.activeZone = matched;
      isZoneAvailable = true;
      loadTerrainSurcharges(matched.id);
    } else {
      isZoneAvailable = false;
    }
    return;
  }

  let nearestZone = null, minDistance = Infinity;
  st.allZones.forEach(z => {
    const dist = getDistanceKmBetween(lat, lng, Number(z.center_lat), Number(z.center_lng));
    if (dist < minDistance) { minDistance = dist; nearestZone = z; }
  });
  const allowedRadius = Number(nearestZone?.radius_km) || 35;
  if (nearestZone && minDistance <= allowedRadius) {
    st.activeZone = nearestZone;
    isZoneAvailable = true;
    loadTerrainSurcharges(nearestZone.id);
  } else {
    isZoneAvailable = false;
  }
}

function initDopenFontScale() {
  try {
    const isLarge = localStorage.getItem('dopen_font_lg') === '1';
    document.documentElement.classList.toggle('dopen-font-lg', isLarge);
  } catch (e) {}
}
initDopenFontScale();

function toggleDopenFontScale() {
  const next = !document.documentElement.classList.contains('dopen-font-lg');
  document.documentElement.classList.toggle('dopen-font-lg', next);
  try { localStorage.setItem('dopen_font_lg', next ? '1' : '0'); } catch (e) {}
  showDopenToast(next ? 'Mode Huruf Besar AKTIF (lebih jelas dibaca)' : 'Ukuran huruf kembali Normal');
  if (typeof switchTab === 'function' && window.DOPEN_STATE?.currentTab) {
    switchTab(window.DOPEN_STATE.currentTab);
  }
}

function renderEmbeddedUserStrip() {
  const st = window.DOPEN_STATE;
  const p = st.profile;
  if (!p) return '';
  const roleLabel = isSuperAdmin() ? 'SUPER ADMIN'
    : isCityAdmin() ? 'ADMIN KOTA'
    : isPitstopHead() ? 'KEPALA BENGKEL'
    : (p.role === 'merchant' ? 'MITRA UMKM' : p.role.toUpperCase());

  const assignedZone = (isCityAdmin() || isPitstopHead()) && st.allZones
    ? st.allZones.find(z => z.id === p.assigned_zone_id)
    : null;

  const activeZoneObj = assignedZone || st.activeZone || null;
  const zoneBadge = isSuperAdmin()
    ? 'Pusat (Multi-Kota)'
    : (assignedZone ? assignedZone.zone_name : (isZoneAvailable && st.activeZone ? st.activeZone.zone_name : 'Luar Area'));

  const avatarSrc = p.avatar_url || 'icon-dopen.png?v=2';
  const shiftBadge = isCityAdmin()
    ? `<span class="px-2 py-0.5 rounded-md font-extrabold text-[9px] ${p.is_on_shift ? 'bg-emerald-400 text-slate-900' : 'bg-white/20 text-blue-100'}">${p.is_on_shift ? '● SHIFT AKTIF' : '○ OFF SHIFT'}</span>`
    : '';
  const cityNotice = activeZoneObj?.city_notice || '';

  return `
    <div class="bg-dopen-hero text-white rounded-2xl p-3.5 mb-3 border-2 border-amber-400 shadow-md">
      <div class="flex justify-between items-center">
        <button onclick="switchTab('profile')" title="Klik untuk ubah profil" class="flex items-center gap-2.5 text-left group">
          <div class="w-12 h-12 rounded-2xl bg-white p-0.5 border-2 border-amber-400 flex items-center justify-center shrink-0 overflow-hidden relative shadow">
            <img src="${avatarSrc}" alt="Profil" class="w-full h-full object-cover rounded-xl" />
            <span class="absolute bottom-0 right-0 bg-amber-400 text-slate-900 text-[8px] font-black px-1 rounded-tl">✎</span>
          </div>
          <div>
            <div class="font-extrabold text-sm leading-tight">${p.full_name}</div>
            <div class="flex flex-wrap items-center gap-1.5 mt-1">
              <span class="px-2 py-0.5 rounded-md bg-amber-400 text-slate-900 font-extrabold text-[10px]">${roleLabel}</span>
              <span class="text-[10px] text-amber-200 font-semibold">• ${zoneBadge}</span>
              ${shiftBadge}
            </div>
          </div>
        </button>
        <div class="flex items-center gap-2">
  <button
    type="button"
    onclick="toggleDopenFontScale()"
    title="Ubah ukuran huruf (Normal / Besar)"
    class="px-2 py-1.5 rounded-xl border text-[11px] font-black transition active:scale-95 shrink-0 ${document.documentElement.classList.contains('dopen-font-lg') ? 'bg-amber-400 text-slate-900 border-white shadow' : 'bg-white/15 hover:bg-white/25 text-amber-200 border-amber-300/60'}"
  >
    ${document.documentElement.classList.contains('dopen-font-lg') ? 'A-' : 'A+'}
  </button>
  <div class="text-right">
    <div class="text-[10px] text-amber-200 font-semibold">${isAnyAdmin() ? 'Akses Panel' : (isPitstopHead() ? 'Unit Layanan' : 'Saldo Dopen')}</div>
    <div class="text-sm font-black text-white">${isAnyAdmin() ? (isSuperAdmin() ? 'FULL RBAC' : 'CABANG') : (isPitstopHead() ? 'PITSTOP POSKO' : 'Rp ' + Number(p.wallet_balance).toLocaleString('id-ID'))}</div>
  </div>
</div>
      </div>
    </div>
    ${pinnedAnnouncement ? `<div class="bg-amber-50 border-2 border-amber-400 rounded-2xl px-3.5 py-2.5 mb-2.5 flex items-start gap-2 text-xs text-slate-800 shadow-sm"><div class="shrink-0 mt-0.5">${DOPEN_ICONS.pin}</div><div class="font-semibold leading-snug">${pinnedAnnouncement}</div></div>` : ''}
    ${cityNotice && !isSuperAdmin() ? `<div class="bg-blue-50 border border-blue-300 rounded-2xl px-3.5 py-2 mb-3 flex items-start gap-2 text-xs text-dopen shadow-sm"><div class="shrink-0 mt-0.5">${DOPEN_ICONS.bell}</div><div class="font-bold leading-snug"><span class="uppercase text-[10px] text-amber-700 mr-1">[Info ${activeZoneObj?.zone_name || 'Kota'}]</span> ${cityNotice}</div></div>` : ''}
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
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.75));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function playDopenRingtone() {
  try {
    if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [587.33, 783.99, 987.77, 1174.66].forEach((freq, idx) => {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = 'sine'; osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.14);
      gain.gain.setValueAtTime(0.25, ctx.currentTime + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.14 + 0.35);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.14); osc.stop(ctx.currentTime + idx * 0.14 + 0.36);
    });
  } catch (e) {}
}

function toggleDesktopSidebar() {
  const sidebar = document.getElementById('desktopSidebar');
  const showBtn = document.getElementById('btnShowDesktopSidebar');
  if (!sidebar) return;

  const isCurrentlyVisible = sidebar.classList.contains('lg:flex');
  if (isCurrentlyVisible) {
    sidebar.classList.remove('lg:flex');
    sidebar.classList.add('lg:hidden');
    if (showBtn) {
      showBtn.classList.remove('hidden');
      showBtn.classList.add('flex');
    }
  } else {
    sidebar.classList.remove('lg:hidden');
    sidebar.classList.add('lg:flex');
    if (showBtn) {
      showBtn.classList.add('hidden');
      showBtn.classList.remove('flex');
    }
  }
  if (window.dopenMap) setTimeout(() => window.dopenMap.invalidateSize(), 200);
}

function toggleAuthMode() {
  isRegisterMode = !isRegisterMode;
  document.getElementById('registerFields').classList.toggle('hidden', !isRegisterMode);
  document.getElementById('authTitle').innerText = isRegisterMode ? 'Daftar Akun Baru' : 'Lewotana Molo Kame Dore';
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
  if (!email || !password) { msgEl.innerText = 'Email dan password wajib diisi.'; msgEl.classList.remove('hidden'); return; }

  btn.disabled = true; btn.innerText = 'Memproses...';
  try {
    if (isRegisterMode) {
      const fullName = document.getElementById('regName').value.trim();
      const phone = document.getElementById('regPhone').value.trim();
      const role = document.getElementById('regRole').value;
      if (!fullName) { msgEl.innerText = 'Nama lengkap wajib diisi.'; msgEl.classList.remove('hidden'); return; }
      const { data, error } = await window.sb.auth.signUp({ email, password, options: { data: { full_name: fullName, role } } });
      if (error) { msgEl.innerText = 'Gagal daftar: ' + error.message; msgEl.classList.remove('hidden'); }
      else {
        if (data.user && phone) await window.sb.from('profiles').update({ phone }).eq('id', data.user.id);
        await checkSession();
      }
    } else {
      const { error } = await window.sb.auth.signInWithPassword({ email, password });
      if (error) { msgEl.innerText = 'Login gagal: ' + error.message; msgEl.classList.remove('hidden'); }
      else await checkSession();
    }
  } finally { btn.disabled = false; btn.innerText = isRegisterMode ? 'Daftar Sekarang' : 'Masuk'; }
}

async function logoutUser() {
  if (gpsInterval) clearInterval(gpsInterval);
  if (adminIdleTimer) clearTimeout(adminIdleTimer);
  await window.sb.auth.signOut();
  location.reload();
}

async function refreshProfile() {
  const st = window.DOPEN_STATE;
  if (!st.user) return;
  const { data: profile } = await window.sb.from('profiles').select('*').eq('id', st.user.id).single();
  if (profile) st.profile = profile;
}

function renderNavigation() {
  const rolePanel = document.getElementById('rolePanel');
  if (rolePanel) {
    if (isAnyAdmin() && isDesktopViewport()) {
      rolePanel.classList.remove('lg:w-[460px]', 'lg:shrink-0');
      rolePanel.classList.add('lg:flex-1', 'lg:w-auto');
    } else {
      rolePanel.classList.remove('lg:flex-1', 'lg:w-auto');
      rolePanel.classList.add('lg:w-[460px]', 'lg:shrink-0');
    }
  }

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
  ] : role === 'pitstop_head' ? [
    { id: 'home', icon: DOPEN_ICONS.scanQr, label: 'Servis & Scan' },
    { id: 'pitstop_stock', icon: DOPEN_ICONS.navBook, label: 'Stok Bengkel' },
    { id: 'pitstop_id', icon: DOPEN_ICONS.navProfile, label: 'ID Card & Log' }
  ] : isSuperAdmin() ? [
    { id: 'home', icon: DOPEN_ICONS.navHome, label: 'Analitik' },
    { id: 'analytics', icon: DOPEN_ICONS.navAnalytics, label: 'Analisa' },
    { id: 'finance_book', icon: DOPEN_ICONS.navBook, label: 'Buku Kas' },
    { id: 'wallet', icon: DOPEN_ICONS.navWallet, label: 'Approval & Kas' },
    { id: 'partners', icon: DOPEN_ICONS.navPartners, label: 'Data Mitra' },
    { id: 'history', icon: DOPEN_ICONS.navHistory, label: 'Audit & Log' },
    { id: 'admin_chat', icon: DOPEN_ICONS.navChat, label: 'Chat Cabang' },
    { id: 'radar_map', icon: DOPEN_ICONS.navHome, label: 'Peta Radar' },
    { id: 'settings', icon: DOPEN_ICONS.navSettings, label: 'Pengaturan' },
    { id: 'profile', icon: DOPEN_ICONS.navProfile, label: 'Profile' }
  ] : isCityAdmin() ? [
    { id: 'home', icon: DOPEN_ICONS.navHome, label: 'Dashboard Kota' },
    { id: 'analytics', icon: DOPEN_ICONS.navAnalytics, label: 'Analisa' },
    { id: 'finance_book', icon: DOPEN_ICONS.navBook, label: 'OPEX Posko' },
    { id: 'wallet', icon: DOPEN_ICONS.navWallet, label: 'Kas & Klaim' },
    { id: 'partners', icon: DOPEN_ICONS.navPartners, label: 'Data Mitra' },
    { id: 'history', icon: DOPEN_ICONS.navHistory, label: 'Order & Log' },
    { id: 'admin_chat', icon: DOPEN_ICONS.navChat, label: 'Chat Pusat' },
    { id: 'radar_map', icon: DOPEN_ICONS.navHome, label: 'Peta Radar' },
    { id: 'settings', icon: DOPEN_ICONS.navSettings, label: 'Pengaturan' },
    { id: 'profile', icon: DOPEN_ICONS.navProfile, label: 'Profile' }
  ] : [
    { id: 'home', icon: DOPEN_ICONS.navHome, label: 'Pesan' },
    { id: 'history', icon: DOPEN_ICONS.navHistory, label: 'Aktivitas' },
    { id: 'pay_qr', icon: DOPEN_ICONS.scanQr, label: 'Bayar QR', isCenter: true },
    { id: 'wallet', icon: DOPEN_ICONS.navWallet, label: 'Promo' },
    { id: 'profile', icon: DOPEN_ICONS.navProfile, label: 'Identitas' }
  ];

  if (isAnyAdmin()) {
    nav.classList.add('hidden');
  } else {
    nav.innerHTML = menus.map(m => {
      if (m.isCenter) {
        const action = m.id === 'scan_qr' ? 'startDopenQrScanner()' : 'openCustomerPayQrModal()';
        return `<button onclick="${action}" class="mx-1 -mt-5 w-16 h-16 rounded-2xl bg-gradient-to-br from-[#1264D8] to-[#3B82F6] text-white border-2 border-amber-400 shadow-[0_6px_20px_rgba(18,100,216,0.35)] flex flex-col items-center justify-center transition active:scale-95 shrink-0">${m.icon}<span class="font-black text-[9px] mt-0.5 uppercase tracking-tight">${m.label}</span></button>`;
      }
      return `<button onclick="switchTab('${m.id}')" id="nav-${m.id}" class="flex-1 py-2 px-1 rounded-2xl flex flex-col items-center justify-center transition-all text-slate-700"><div class="mb-0.5">${m.icon}</div><span class="font-extrabold text-[10px] tracking-wide">${m.label}</span></button>`;
    }).join('');
  }

  if (desktopNav) {
    desktopNav.innerHTML = menus.filter(m => !m.isCenter).map(m => `<button onclick="switchTab('${m.id}')" id="dnav-${m.id}" class="w-full px-3.5 py-2.5 rounded-2xl flex items-center gap-3 text-xs font-bold transition text-blue-100 hover:bg-white/10 border-2 border-transparent">${m.icon}<span>${m.label}</span></button>`).join('');
  }
}

function switchTab(tabId) {
  const st = window.DOPEN_STATE;
  st.currentTab = tabId;

  if (isAnyAdmin() && !isDesktopViewport()) {
    toggleCustomerMapPicker(false);
    document.getElementById('rolePanel').innerHTML = renderAdminDesktopOnlyBlock();
    return;
  }

  if (tabId !== 'radar_map' && typeof toggleAdminRadarPanel === 'function') {
    toggleAdminRadarPanel(false, true);
  }

  ['home', 'analytics', 'finance_book', 'history', 'wallet', 'partners', 'admin_chat', 'radar_map', 'settings', 'profile', 'pitstop_stock', 'pitstop_id'].forEach(id => {
    const el = document.getElementById(`nav-${id}`);
    if (el) {
      el.classList.toggle('nav-pill-active', id === tabId);
      el.classList.toggle('text-slate-700', id !== tabId);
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

  if (tabId === 'home') {
    renderHomeTab();
  } else if (tabId === 'analytics' && isAnyAdmin()) {
    toggleCustomerMapPicker(false);
    if (typeof renderAdminAnalyticsTab === 'function') renderAdminAnalyticsTab();
  } else if (tabId === 'finance_book' && isAnyAdmin()) {
    toggleCustomerMapPicker(false);
    if (typeof renderAdminFinanceBookTab === 'function') renderAdminFinanceBookTab();
  } else if (tabId === 'radar_map' && isAnyAdmin()) {
    if (typeof renderAdminRadarMapTab === 'function') renderAdminRadarMapTab();
  } else if (tabId === 'partners' && isAnyAdmin()) {
    toggleCustomerMapPicker(false);
    if (typeof renderAdminPartnersTab === 'function') renderAdminPartnersTab();
  } else if (tabId === 'admin_chat' && isAnyAdmin()) {
    toggleCustomerMapPicker(false);
    if (typeof renderAdminChatTab === 'function') renderAdminChatTab();
  } else if (tabId === 'pitstop_stock' && isPitstopHead()) {
    toggleCustomerMapPicker(false);
    if (typeof renderPitstopHeadStockTab === 'function') renderPitstopHeadStockTab();
  } else if (tabId === 'pitstop_id' && isPitstopHead()) {
    toggleCustomerMapPicker(false);
    if (typeof renderPitstopHeadIdCardTab === 'function') renderPitstopHeadIdCardTab();
  } else if (tabId === 'settings' && isAnyAdmin()) {
    toggleCustomerMapPicker(false);
    if (typeof renderAdminSettingsTab === 'function') {
      renderAdminSettingsTab();
    } else {
      document.getElementById('rolePanel').innerHTML = `
        ${renderEmbeddedUserStrip()}
        <div class="bg-red-50 border-2 border-red-400 rounded-3xl p-6 text-center text-xs text-red-800 space-y-2">
          <div class="font-black text-sm">Modul Pengaturan (app-admin-settings.js) Belum Terbaca</div>
          <p>Pastikan file <strong>app-admin-settings.js</strong> ada di GitHub dengan ejaan persis (pakai huruf "s") dan tekan F12 (Console) jika masih muncul pesan ini.</p>
        </div>
      `;
    }
  } else {
    toggleCustomerMapPicker(false);
    if (tabId === 'history') renderHistoryTab();
    if (tabId === 'wallet') renderWalletOrPromoTab();
    if (tabId === 'profile') renderProfileTab();
  }
}

async function renderHomeTab() {
  const st = window.DOPEN_STATE;
  if (isAnyAdmin() && !isDesktopViewport()) {
    toggleCustomerMapPicker(false);
    document.getElementById('rolePanel').innerHTML = renderAdminDesktopOnlyBlock();
    return;
  }

  if (st.profile.role === 'customer') {
    const { data: ongoing } = await window.sb.from('orders').select('*').eq('customer_id', st.user.id).in('status', ['searching', 'accepted', 'arrived_pickup', 'on_trip']).order('created_at', { ascending: false }).limit(1);
    if (ongoing && ongoing.length > 0) {
      st.activeOrder = ongoing[0];
      toggleCustomerMapPicker(true, 'dropoff');
      renderCustomerActiveOrder();
    } else {
      toggleCustomerMapPicker(Boolean(typeof isServiceExpanded !== 'undefined' && isServiceExpanded), 'dropoff');
      renderCustomerForm();
    }
  } else {
    toggleCustomerMapPicker(false);
    if (st.profile.role === 'driver') renderDriverHome();
    else if (st.profile.role === 'merchant') renderMerchantOrders();
    else if (isPitstopHead() && typeof renderPitstopHeadHome === 'function') renderPitstopHeadHome();
    else if (isAnyAdmin()) renderAdminHome();
  }
}

function subscribeRealtime() {
  const st = window.DOPEN_STATE;
  window.sb.channel('live-drivers').on('postgres_changes', { event: '*', schema: 'public', table: 'driver_locations' }, payload => {
    if (payload.new) renderDriverPin(payload.new);
  }).subscribe();

  window.sb.channel('live-admin-chat').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'admin_messages' }, payload => {
    if (!isAnyAdmin()) return;
    if (payload.new && payload.new.sender_id !== st.user?.id) {
      playDopenRingtone();
      showDopenToast('Pesan baru di Chat Internal Admin!');
    }
    if (st.currentTab === 'admin_chat' && typeof renderAdminChatTab === 'function') {
      renderAdminChatTab();
    }
  }).subscribe();

  window.sb.channel('live-orders').on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, async payload => {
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
        if (Number(payload.new.cancel_compensation) > 0) showDopenAlert('Pesanan Dibatalkan', `Pesanan ${payload.new.order_code} dibatalkan. Kompensasi Rp ${Number(payload.new.cancel_compensation).toLocaleString('id-ID')} masuk ke saldo Anda!`);
      } else if (st.currentTab === 'home') loadDriverOrders();
    } else if (st.profile.role === 'merchant') {
      if (payload.eventType === 'INSERT' && payload.new.service_type === 'dopen_food') playDopenRingtone();
      if (st.currentTab === 'home') renderMerchantOrders();
    } else if (isAnyAdmin() && st.currentTab === 'home') renderAdminHome();
  }).subscribe();
}

async function checkSession() {
  const isPublicQrView = await checkPublicWorkStatementQr();
  if (isPublicQrView) return;

  initMobileBackButtonGuard();
  renderTransparentDigitekLogo();
  await loadAppSettings();
  const { data: { session } } = await window.sb.auth.getSession();
  if (!session) return;

  const mfaOk = await enforceMfaChallengeIfNeeded();
  if (!mfaOk) return;

  const st = window.DOPEN_STATE;
  st.user = session.user;

  await refreshProfile();
  if (!st.profile) {
    await window.sb.auth.signOut();
    return;
  }

  document.getElementById('authSection').classList.add('hidden');
  document.getElementById('appSection').classList.remove('hidden');

  const { data: zones } = await window.sb.from('service_zones').select('*').eq('is_active', true).order('created_at', { ascending: true });
  if (zones && zones.length > 0) {
    st.allZones = zones;
    st.activeZone = zones[0];
    if (st.profile?.assigned_zone_id) {
      const myAssigned = zones.find(z => z.id === st.profile.assigned_zone_id);
      if (myAssigned) st.activeZone = myAssigned;
    }
    await loadTerrainSurcharges(st.activeZone.id);
  }

  if (isAnyAdmin()) {
    initAdminIdleLogoutGuard();
  } else {
    document.getElementById('bottomNav').classList.remove('hidden');
  }

  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(pos => {
      st.pickupCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      autoDetectActiveZone(pos.coords.latitude, pos.coords.longitude);
      if (st.currentTab === 'home') renderHomeTab();
    }, () => autoDetectActiveZone(st.pickupCoords.lat, st.pickupCoords.lng));
  }

  renderNavigation();
  renderTransparentDigitekLogo();
  switchTab('home');
  subscribeRealtime();
}
