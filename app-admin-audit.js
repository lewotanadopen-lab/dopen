// app-admin-audit.js - Modul Audit Order, Log Perubahan Sistem (Filter + Search + CSV), Profile, Shift Posko & Google Authenticator 2FA
let adminAuditSubTab = 'orders';
let adminLogCategoryFilter = 'all';
let adminLogSearchQuery = '';
let cachedAdminLogs = [];
let pendingMfaFactorId = null;

// =========================================================================
// 1. AUDIT ORDER & LOG PERUBAHAN SISTEM
// =========================================================================
function classifyAdminLogCategory(actionType) {
  const a = String(actionType || '').toUpperCase();
  if (a.includes('TOPUP') || a.includes('WITHDRAW') || a.includes('WALLET') || a.includes('REMITTANCE') || a.includes('OPEX') || a.includes('INCIDENT_CLAIM') || a.includes('FINANCE')) return 'finance';
  if (a.includes('CITY_CONFIG') || a.includes('CITY_OPS') || a.includes('CREATE_CITY') || a.includes('TERRAIN') || a.includes('PINNED_NOTICE') || a.includes('LOGIN_BG')) return 'config';
  if (a.includes('RBAC') || a.includes('KILL_SWITCH') || a.includes('MFA') || a.includes('SHIFT') || a.includes('UNSUSPEND')) return 'rbac';
  if (a.includes('KIT') || a.includes('CHECKLIST') || a.includes('REWARD') || a.includes('SANCTION') || a.includes('WORK_STATEMENT') || a.includes('PARTNER')) return 'partners';
  return 'ops';
}

function getFilteredAdminLogs() {
  const q = adminLogSearchQuery.trim().toLowerCase();
  return (cachedAdminLogs || []).filter(l => {
    const cat = classifyAdminLogCategory(l.action_type);
    if (adminLogCategoryFilter !== 'all' && cat !== adminLogCategoryFilter) return false;
    if (!q) return true;
    return (
      (l.action_type || '').toLowerCase().includes(q) ||
      (l.target_info || '').toLowerCase().includes(q) ||
      (l.details || '').toLowerCase().includes(q) ||
      (l.admin?.full_name || '').toLowerCase().includes(q)
    );
  });
}

function renderFilteredAdminLogsList() {
  const container = document.getElementById('adminLogsListContainer');
  const countBadge = document.getElementById('adminLogsCountBadge');
  if (!container) return;

  const filtered = getFilteredAdminLogs();
  if (countBadge) countBadge.innerText = `${filtered.length} Log`;

  const catStyle = {
    finance: { label: 'KEUANGAN', cls: 'bg-emerald-100 text-emerald-800' },
    config: { label: 'TARIF & KOTA', cls: 'bg-blue-100 text-dopen' },
    rbac: { label: 'RBAC / AKSES', cls: 'bg-red-100 text-red-700' },
    partners: { label: 'MITRA', cls: 'bg-amber-100 text-amber-900' },
    ops: { label: 'OPERASIONAL', cls: 'bg-slate-200 text-slate-700' }
  };

  container.innerHTML = filtered.map(l => {
    const cat = classifyAdminLogCategory(l.action_type);
    const meta = catStyle[cat] || catStyle.ops;
    return `
      <div class="p-3.5 bg-white border border-slate-200 hover:border-amber-400 rounded-2xl text-xs transition shadow-sm">
        <div class="flex flex-wrap justify-between items-center gap-1.5 mb-1">
          <div class="flex items-center gap-1.5">
            <span class="px-2 py-0.5 rounded-md text-[9px] font-black uppercase ${meta.cls}">${meta.label}</span>
            <span class="font-black text-dopen">${l.action_type}</span>
          </div>
          <span class="text-[10px] text-slate-400 font-semibold">${new Date(l.created_at).toLocaleString('id-ID')}</span>
        </div>
        <div class="font-bold text-slate-800">
          ${l.admin?.full_name || 'Admin'}
          <span class="text-[10px] text-slate-400 font-semibold">(${l.admin?.role || 'admin'})</span>
          • <span class="text-amber-700">${l.target_info || '-'}</span>
        </div>
        <p class="text-[11px] text-slate-600 mt-0.5 leading-relaxed">${l.details || '-'}</p>
      </div>
    `;
  }).join('') || '<p class="text-xs text-slate-400 text-center py-8 bg-slate-50 rounded-2xl">Tidak ada log perubahan yang cocok dengan filter atau pencarian.</p>';
}

function exportAdminLogsCSV() {
  const filtered = getFilteredAdminLogs();
  if (!filtered.length) return showDopenToast('Tidak ada data log untuk diekspor.', 'error');

  const headers = ['Waktu', 'Kategori', 'Aksi', 'Nama_Admin', 'Role_Admin', 'Target', 'Detail_Perubahan'];
  const rows = filtered.map(l => [
    `"${new Date(l.created_at).toLocaleString('id-ID').replace(/,/g, '')}"`,
    classifyAdminLogCategory(l.action_type).toUpperCase(),
    l.action_type || '-',
    `"${(l.admin?.full_name || 'Admin').replace(/"/g, '')}"`,
    l.admin?.role || '-',
    `"${(l.target_info || '-').replace(/"/g, '')}"`,
    `"${(l.details || '-').replace(/"/g, '')}"`
  ]);
  const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
  const link = document.createElement('a');
  link.setAttribute('href', encodeURI(csvContent));
  link.setAttribute('download', `Log_Perubahan_Dopen_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link); link.click(); document.body.removeChild(link);
}

async function exportOrdersAuditCSV() {
  const st = window.DOPEN_STATE;
  const isSuper = isSuperAdmin();
  let query = window.sb.from('orders').select('*').order('created_at', { ascending: false });
  if (isCityAdmin() && st.profile?.assigned_zone_id) query = query.eq('zone_id', st.profile.assigned_zone_id);
  const { data: orders } = await query;
  if (!orders || orders.length === 0) return showDopenToast('Belum ada data transaksi.', 'error');

  const headers = isSuper
    ? ['Kode_Order', 'Tanggal', 'Layanan', 'Asal', 'Singgah', 'Tujuan', 'Jarak_KM', 'Total_Bayar', 'Komisi_Dopen', 'Status', 'Alasan_Batal', 'Kompensasi_Driver']
    : ['Kode_Order', 'Tanggal', 'Layanan', 'Asal', 'Singgah', 'Tujuan', 'Jarak_KM', 'Total_Bayar', 'Status', 'Alasan_Batal'];

  const rows = orders.map(o => isSuper ? [
    o.order_code, new Date(o.created_at).toLocaleString('id-ID').replace(/,/g, ''), o.service_type,
    `"${(o.pickup_address || '').replace(/"/g, '')}"`, `"${(o.stops_info || '-').replace(/"/g, '')}"`, `"${(o.dropoff_address || '').replace(/"/g, '')}"`,
    o.distance_km, o.final_fare, o.platform_fee, o.status,
    `"${(o.cancel_reason || '-').replace(/"/g, '')}"`, o.cancel_compensation || 0
  ] : [
    o.order_code, new Date(o.created_at).toLocaleString('id-ID').replace(/,/g, ''), o.service_type,
    `"${(o.pickup_address || '').replace(/"/g, '')}"`, `"${(o.stops_info || '-').replace(/"/g, '')}"`, `"${(o.dropoff_address || '').replace(/"/g, '')}"`,
    o.distance_km, o.final_fare, o.status,
    `"${(o.cancel_reason || '-').replace(/"/g, '')}"`
  ]);
  const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
  const link = document.createElement('a');
  link.setAttribute('href', encodeURI(csvContent));
  link.setAttribute('download', `Laporan_Audit_Dopen_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link); link.click(); document.body.removeChild(link);
  await logAdminActivity('EXPORT_CSV', 'Laporan Audit Order', `Ekspor ${orders.length} baris transaksi`);
}

async function renderHistoryTab() {
  toggleCustomerMapPicker(false);
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');

  if (st.profile.role === 'merchant') {
    return typeof renderMerchantCatalogTab === 'function' ? renderMerchantCatalogTab() : renderMerchantOrders();
  }

  if (isAnyAdmin()) {
    let ordQuery = window.sb.from('orders').select('*').order('created_at', { ascending: false }).limit(50);
    if (isCityAdmin() && st.profile?.assigned_zone_id) ordQuery = ordQuery.eq('zone_id', st.profile.assigned_zone_id);

    let logQuery = window.sb.from('admin_logs').select('*, admin:profiles!admin_id(full_name, role)').order('created_at', { ascending: false }).limit(150);
    if (isCityAdmin()) logQuery = logQuery.eq('admin_id', st.user.id);

    const [{ data: orders }, { data: logs }] = await Promise.all([ordQuery, logQuery]);
    cachedAdminLogs = logs || [];

    const logCategories = [
      { id: 'all', label: 'Semua' },
      { id: 'finance', label: 'Keuangan & OPEX' },
      { id: 'config', label: 'Tarif & Kota' },
      { id: 'rbac', label: 'RBAC & Akses' },
      { id: 'partners', label: 'Mitra & Sanksi' },
      { id: 'ops', label: 'Operasional & SOS' }
    ];

    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}
      <div class="flex flex-wrap justify-between items-center gap-2 mb-3">
        <div class="flex gap-1.5 bg-slate-100 p-1 rounded-xl">
          <button onclick="adminAuditSubTab='orders'; renderHistoryTab();" class="px-3.5 py-1.5 rounded-lg text-xs font-extrabold ${adminAuditSubTab === 'orders' ? 'bg-dopen text-white shadow-sm' : 'text-slate-600'}">Audit Order</button>
          <button onclick="adminAuditSubTab='logs'; renderHistoryTab();" class="px-3.5 py-1.5 rounded-lg text-xs font-extrabold ${adminAuditSubTab === 'logs' ? 'bg-dopen text-white shadow-sm' : 'text-slate-600'}">Log Perubahan</button>
        </div>
        ${adminAuditSubTab === 'orders'
          ? `<button onclick="exportOrdersAuditCSV()" class="bg-dopen text-white text-[11px] font-extrabold px-3.5 py-2 rounded-xl border border-amber-400">Ekspor Order (CSV)</button>`
          : `<button onclick="exportAdminLogsCSV()" class="bg-dopen text-white text-[11px] font-extrabold px-3.5 py-2 rounded-xl border border-amber-400">Ekspor Log (CSV)</button>`}
      </div>

      ${adminAuditSubTab === 'orders' ? `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 animate-dopen-card">
          ${(orders || []).map(o => `
            <div class="p-3.5 bg-white border border-slate-200 rounded-2xl text-xs">
              <div class="flex justify-between font-extrabold mb-1">
                <span class="text-dopen">${o.order_code} • ${o.service_type}</span>
                <span class="uppercase px-2 py-0.5 rounded-lg bg-slate-100 text-[10px]">${o.status}</span>
              </div>
              <p class="text-slate-600 truncate">${o.pickup_address} → ${o.dropoff_address}</p>
              ${o.cancel_reason ? `<p class="text-amber-800 bg-amber-50 p-1.5 rounded-lg mt-1 font-semibold">Batal: ${o.cancel_reason}</p>` : ''}
              <div class="flex justify-between items-center mt-1.5 pt-1.5 border-t border-slate-100">
                <span class="font-black text-slate-900">${moneyFmt(o.final_fare)}</span>
                ${isSuperAdmin() ? `<span class="text-emerald-700 font-bold">Komisi: ${moneyFmt(o.platform_fee)}</span>` : `<span class="text-slate-500 font-bold">Jarak: ${o.distance_km || 0} km</span>`}
              </div>
            </div>
          `).join('') || '<p class="text-xs text-slate-400 text-center py-6">Belum ada transaksi.</p>'}
        </div>
      ` : `
        <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 mb-3 space-y-3 shadow-sm animate-dopen-card">
          <div class="flex justify-between items-center">
            <div>
              <div class="text-xs font-black text-dopen">Log Perubahan & Audit Trail Sistem</div>
              <div class="text-[10px] text-slate-500">Mencatat seluruh perubahan tarif, RBAC, pengeluaran, sanksi, dan aksi admin</div>
            </div>
            <span id="adminLogsCountBadge" class="px-2.5 py-1 rounded-xl bg-blue-50 text-dopen font-black text-[10px]">${cachedAdminLogs.length} Log</span>
          </div>
          <input type="text" value="${adminLogSearchQuery}" oninput="adminLogSearchQuery=this.value; renderFilteredAdminLogsList();" placeholder="Cari nama admin, aksi, kode order, atau keterangan perubahan..." class="dopen-input" />
          <div class="flex flex-wrap gap-1.5">
            ${logCategories.map(c => `
              <button onclick="adminLogCategoryFilter='${c.id}'; renderHistoryTab();" class="px-3 py-1.5 rounded-xl text-[11px] font-extrabold border transition ${adminLogCategoryFilter === c.id ? 'bg-dopen text-white border-amber-400 shadow-sm' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'}">${c.label}</button>
            `).join('')}
          </div>
        </div>
        <div id="adminLogsListContainer" class="space-y-2 animate-dopen-card"></div>
      `}
    `;

    if (adminAuditSubTab === 'logs') renderFilteredAdminLogsList();
    return;
  }

  let query = window.sb.from('orders').select('*').order('created_at', { ascending: false }).limit(25);
  if (st.profile.role === 'customer') query = query.eq('customer_id', st.user.id);
  if (st.profile.role === 'driver') query = query.eq('driver_id', st.user.id);
  const { data: orders } = await query;

  panel.innerHTML = `
    ${renderEmbeddedUserStrip()}
    <h3 class="font-extrabold text-base text-slate-800 mb-3">Riwayat Aktivitas</h3>
    <div class="space-y-2.5">
      ${(orders || []).map(o => `
        <div class="p-3.5 bg-white border border-slate-200 rounded-2xl text-sm">
          <div class="flex justify-between font-extrabold mb-1"><span class="text-dopen">${o.order_code}</span><span class="uppercase px-2.5 py-0.5 rounded-lg bg-slate-100 text-xs">${o.status}</span></div>
          <p class="text-xs text-slate-600">${o.pickup_address} → ${o.dropoff_address}</p>
          <p class="font-black text-slate-800 mt-1">${moneyFmt(o.final_fare)}</p>
        </div>
      `).join('') || '<p class="text-sm text-slate-400 text-center py-6">Belum ada transaksi.</p>'}
    </div>
  `;
}

// =========================================================================
// 2. TAB PROFILE (IDENTITAS, SHIFT POSKO & GOOGLE AUTHENTICATOR 2FA)
// =========================================================================
async function buildMfaSecurityCardHtml() {
  try {
    const { data: factorsData } = await window.sb.auth.mfa.listFactors();
    const verifiedFactor = (factorsData?.totp || []).find(f => f.status === 'verified');

    if (verifiedFactor) {
      return `
        <div class="bg-emerald-50 border-2 border-emerald-400 rounded-3xl p-4 mb-4 text-xs space-y-2 shadow-sm">
          <div class="flex justify-between items-center">
            <div class="font-black text-emerald-900 text-sm">${DOPEN_ICONS.shield} Google Authenticator (2FA) AKTIF</div>
            <span class="px-2 py-0.5 rounded bg-emerald-600 text-white font-black text-[10px]">TERLINDUNGI</span>
          </div>
          <p class="text-emerald-800 leading-relaxed">Akun Anda terlindungi kode acak 6 digit Google Authenticator setiap kali login, ditambah Auto-Logout otomatis setelah 20 menit tanpa aktivitas.</p>
          <button onclick="unenrollMfaFactor('${verifiedFactor.id}')" class="px-3 py-2 rounded-xl bg-white hover:bg-red-50 text-red-700 border border-red-300 font-extrabold text-[11px]">Nonaktifkan Google Authenticator</button>
        </div>
      `;
    }

    return `
      <div class="bg-amber-50/90 border-2 border-amber-400 rounded-3xl p-4 mb-4 text-xs space-y-2.5 shadow-sm">
        <div class="font-black text-amber-900 text-sm">${DOPEN_ICONS.shield} Keamanan Akun: Google Authenticator (2FA)</div>
        <p class="text-slate-700 leading-relaxed">Aktifkan verifikasi 2 langkah menggunakan aplikasi <strong>Google Authenticator</strong> di HP Anda agar akun tidak bisa dibobol meski password bocor.</p>
        <div id="mfaEnrollArea">
          <button onclick="startMfaEnrollment()" class="w-full bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">Aktifkan Google Authenticator (Scan QR)</button>
        </div>
      </div>
    `;
  } catch (e) {
    return '';
  }
}

async function startMfaEnrollment() {
  const area = document.getElementById('mfaEnrollArea');
  if (!area) return;
  area.innerHTML = `<div class="text-center py-3 text-slate-500 font-bold">Menyiapkan QR Code Google Authenticator...</div>`;

  const { data, error } = await window.sb.auth.mfa.enroll({
    factorType: 'totp',
    friendlyName: 'Dopen Admin Authenticator'
  });

  if (error || !data) {
    area.innerHTML = `<button onclick="startMfaEnrollment()" class="w-full bg-dopen text-white font-extrabold py-2.5 rounded-xl">Coba Lagi (${error?.message || 'Gagal'})</button>`;
    return;
  }

  pendingMfaFactorId = data.id;
  area.innerHTML = `
    <div class="bg-white border-2 border-amber-400 rounded-2xl p-3.5 text-center space-y-2.5">
      <div class="font-extrabold text-dopen">1. Scan QR Code ini dengan Google Authenticator di HP Anda:</div>
      <div class="inline-block p-2 bg-white border border-slate-200 rounded-xl">
        <img src="${data.totp.qr_code}" class="w-44 h-44 mx-auto" alt="QR Google Authenticator" />
      </div>
      <div class="text-[10px] text-slate-500">Atau masukkan kode manual: <strong class="text-slate-800 select-all">${data.totp.secret}</strong></div>
      <div class="font-extrabold text-slate-800 pt-1">2. Masukkan 6 digit kode yang muncul di aplikasi:</div>
      <div class="flex gap-2 max-w-xs mx-auto">
        <input id="mfaEnrollCodeInput" type="text" inputmode="numeric" maxlength="6" placeholder="000000" class="dopen-input flex-1 text-center font-black tracking-widest" />
        <button onclick="verifyMfaEnrollment()" class="px-4 py-2 bg-dopen text-white font-extrabold rounded-xl border border-amber-400 text-xs">Aktifkan</button>
      </div>
    </div>
  `;
}

async function verifyMfaEnrollment() {
  const code = document.getElementById('mfaEnrollCodeInput')?.value.trim();
  if (!pendingMfaFactorId || !code || code.length !== 6) {
    return showDopenToast('Masukkan 6 digit angka dari Google Authenticator!', 'error');
  }

  const { error } = await window.sb.auth.mfa.challengeAndVerify({
    factorId: pendingMfaFactorId,
    code
  });

  if (error) {
    return showDopenToast('Kode salah atau kedaluwarsa. Coba lagi.', 'error');
  }

  pendingMfaFactorId = null;
  await logAdminActivity('ENABLE_MFA_2FA', window.DOPEN_STATE.profile?.full_name || 'Admin', 'Google Authenticator 2FA diaktifkan');
  showDopenToast('Google Authenticator berhasil diaktifkan!');
  renderProfileTab();
}

async function unenrollMfaFactor(factorId) {
  const ok = await showDopenConfirm('Nonaktifkan Google Authenticator?', 'Keamanan login 2 langkah akan dimatikan untuk akun ini.', 'Ya, Nonaktifkan', 'Batal');
  if (!ok) return;
  const { error } = await window.sb.auth.mfa.unenroll({ factorId });
  if (error) return showDopenAlert('Gagal', error.message);
  await logAdminActivity('DISABLE_MFA_2FA', window.DOPEN_STATE.profile?.full_name || 'Admin', 'Google Authenticator 2FA dinonaktifkan');
  showDopenToast('Google Authenticator dinonaktifkan.');
  renderProfileTab();
}

async function toggleAdminShift() {
  const st = window.DOPEN_STATE;
  const nextShift = !Boolean(st.profile?.is_on_shift);
  const handoverNote = document.getElementById('shiftHandoverInput')?.value.trim() || st.profile?.shift_handover_note || '';

  await window.sb.from('profiles').update({
    is_on_shift: nextShift,
    shift_started_at: nextShift ? new Date().toISOString() : null,
    shift_handover_note: handoverNote
  }).eq('id', st.user.id);
  await refreshProfile();
  await logAdminActivity(nextShift ? 'SHIFT_START' : 'SHIFT_END', st.profile?.full_name || 'Admin Kota', nextShift ? 'Mulai shift jaga posko' : `Selesai shift • Catatan: ${handoverNote || '-'}`);
  showDopenToast(nextShift ? 'Shift jaga posko AKTIF!' : 'Shift selesai & catatan serah-terima tersimpan.');
  renderProfileTab();
}

async function renderProfileTab() {
  toggleCustomerMapPicker(false);
  const st = window.DOPEN_STATE;
  const p = st.profile;
  const avatarSrc = p.avatar_url || 'icon-dopen.png?v=2';
  const tier = p.role === 'driver' ? getDriverTierBadge(p.total_trips, p.avg_rating) : null;

  const identityEditorHtml = `
    <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 mb-4 text-xs space-y-3 shadow-sm">
      <div class="font-black text-sm text-dopen">Identitas & Foto Profil</div>
      <div class="flex items-center gap-3">
        <img src="${avatarSrc}" class="w-16 h-16 rounded-2xl object-cover border-2 border-amber-400 bg-slate-50 shrink-0" />
        <label class="flex-1 border-2 border-dashed border-amber-400 bg-blue-50/40 hover:bg-blue-50 rounded-2xl p-3 text-center cursor-pointer text-xs font-bold text-slate-700 transition">
          ${DOPEN_ICONS.camera} <span id="avatarFileLabel">Ganti Foto Profil</span>
          <input id="avatarFileInput" type="file" accept="image/*" onchange="document.getElementById('avatarFileLabel').innerText = this.files[0]?.name || 'Foto dipilih'" class="hidden" />
        </label>
      </div>
      <div class="space-y-2.5">
        <div>
          <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Nama Lengkap</label>
          <input id="profNameInput" type="text" value="${p.full_name || ''}" placeholder="Nama Lengkap" class="dopen-input mt-0.5" />
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">No. WhatsApp Aktif</label>
            <input id="profPhoneInput" type="tel" value="${p.phone || ''}" placeholder="08..." class="dopen-input mt-0.5" />
          </div>
          <div>
            <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Kontak Darurat Keluarga</label>
            <input id="emergencyContactInput" type="tel" value="${p.emergency_contact || ''}" placeholder="08..." class="dopen-input mt-0.5" />
          </div>
        </div>
      </div>
      <button id="btnSaveIdentity" onclick="saveUserIdentity()" class="w-full bg-dopen hover:bg-blue-700 text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow text-xs transition">Simpan Perubahan Profil</button>
    </div>
  `;

  if (isCityAdmin()) {
    const startMonthIso = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
    const [{ data: myLogs }, mfaHtml] = await Promise.all([
      window.sb.from('admin_logs').select('action_type').eq('admin_id', st.user.id).gte('created_at', startMonthIso),
      buildMfaSecurityCardHtml()
    ]);

    const logsArr = myLogs || [];
    const topupCount = logsArr.filter(l => l.action_type === 'APPROVE_TOPUP').length;
    const kitCount = logsArr.filter(l => l.action_type === 'TOGGLE_DOPEN_KIT').length;
    const remitCount = logsArr.filter(l => l.action_type === 'SUBMIT_HQ_REMITTANCE').length;
    const claimCount = logsArr.filter(l => l.action_type === 'APPROVE_INCIDENT_CLAIM' || l.action_type === 'REJECT_INCIDENT_CLAIM').length;

    document.getElementById('rolePanel').innerHTML = `
      ${renderEmbeddedUserStrip()}

      <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-4 animate-dopen-card">
        <div class="bg-white border-2 border-amber-400 rounded-3xl p-4 space-y-3 shadow-sm">
          <div class="flex justify-between items-center">
            <div>
              <div class="text-[10px] font-black uppercase text-amber-700">Status Jaga Posko</div>
              <div class="text-sm font-black ${p.is_on_shift ? 'text-emerald-700' : 'text-slate-600'}">${p.is_on_shift ? '● SEDANG BERTUGAS (ON SHIFT)' : '○ TIDAK BERTUGAS (OFF SHIFT)'}</div>
            </div>
            <button onclick="toggleAdminShift()" class="px-4 py-2 rounded-xl font-extrabold text-xs border-2 transition ${p.is_on_shift ? 'bg-slate-800 text-white border-slate-700' : 'bg-dopen text-white border-amber-400'}">
              ${p.is_on_shift ? 'Selesai Shift' : 'Mulai Shift'}
            </button>
          </div>
          <div>
            <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Catatan Serah-Terima Shift Posko</label>
            <input id="shiftHandoverInput" type="text" value="${(p.shift_handover_note || '').replace(/"/g, '&quot;')}" placeholder="cth: Kas tunai posko aman, tinggal verifikasi 1 driver besok pagi..." class="dopen-input mt-0.5" />
          </div>
        </div>

        <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 shadow-sm flex flex-col justify-between">
          <div class="text-xs font-black text-slate-800 mb-2.5">Rapor Kinerja Pribadi (Bulan Ini)</div>
          <div class="grid grid-cols-4 gap-2 text-center">
            <div class="bg-blue-50 rounded-2xl p-2.5"><div class="text-[9px] text-slate-500 font-bold">Total Aksi</div><div class="text-base font-black text-dopen">${logsArr.length}</div></div>
            <div class="bg-emerald-50 rounded-2xl p-2.5"><div class="text-[9px] text-slate-500 font-bold">Top-Up</div><div class="text-base font-black text-emerald-700">${topupCount}</div></div>
            <div class="bg-amber-50 rounded-2xl p-2.5"><div class="text-[9px] text-slate-500 font-bold">Kit / Klaim</div><div class="text-base font-black text-amber-800">${kitCount + claimCount}</div></div>
            <div class="bg-slate-100 rounded-2xl p-2.5"><div class="text-[9px] text-slate-500 font-bold">Setor 1 Pintu</div><div class="text-base font-black text-slate-800">${remitCount}</div></div>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
        <div>${identityEditorHtml}</div>
        <div>${mfaHtml}</div>
      </div>

      <div class="flex justify-end pt-2">
        <button onclick="logoutUser()" class="px-6 py-2.5 rounded-2xl bg-red-50 hover:bg-red-600 text-red-700 hover:text-white border-2 border-red-200 hover:border-red-600 font-extrabold text-xs transition flex items-center gap-2 shadow-sm">
          <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
          <span>Keluar Akun Admin Kota</span>
        </button>
      </div>
    `;
    return;
  }

  if (isSuperAdmin()) {
    const mfaHtml = await buildMfaSecurityCardHtml();
    document.getElementById('rolePanel').innerHTML = `
      ${renderEmbeddedUserStrip()}
      <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start animate-dopen-card">
        <div>${identityEditorHtml}</div>
        <div>${mfaHtml}</div>
      </div>
      <div class="flex justify-end pt-2">
        <button onclick="logoutUser()" class="px-6 py-2.5 rounded-2xl bg-red-50 hover:bg-red-600 text-red-700 hover:text-white border-2 border-red-200 hover:border-red-600 font-extrabold text-xs transition flex items-center gap-2 shadow-sm">
          <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
          <span>Keluar Akun Super Admin</span>
        </button>
      </div>
    `;
    return;
  }

  let workStatementHtml = '';
  if (p.role === 'driver' || p.role === 'merchant') {
    const { data: myWs } = await window.sb
      .from('work_statement_requests')
      .select('*')
      .eq('partner_id', st.user.id)
      .order('created_at', { ascending: false })
      .limit(5);

    workStatementHtml = `
      <div class="bg-white border-2 border-amber-400 rounded-2xl p-4 mb-4 text-xs space-y-2.5 shadow-sm">
        <div class="font-black text-sm text-dopen">Rekening Kerja Dopen (Referensi Bank / Koperasi)</div>
        <p class="text-[11px] text-slate-600 leading-relaxed">Ajukan cetak Rekening Kerja resmi ber-QR Validasi sebagai bukti riwayat pendapatan usaha untuk pengajuan KUR Bank, Kredit Motor, atau Koperasi.</p>
        <div class="grid grid-cols-2 gap-2">
          <select id="wsPeriodMonths" class="dopen-input">
            <option value="1">1 Bulan Terakhir</option>
            <option value="3" selected>3 Bulan Terakhir</option>
            <option value="6">6 Bulan Terakhir</option>
          </select>
          <input id="wsPurposeInput" type="text" placeholder="Keperluan (cth: KUR Bank / Koperasi)" class="dopen-input" />
        </div>
        <button onclick="submitPartnerWorkStatement()" class="w-full bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">Ajukan Rekening Kerja</button>

        ${(myWs && myWs.length > 0) ? `
          <div class="pt-2 border-t border-slate-100 space-y-2">
            ${myWs.map(w => `
              <div class="p-2.5 bg-slate-50 border border-slate-200 rounded-xl flex justify-between items-center gap-2">
                <div>
                  <div class="font-extrabold text-slate-800">${w.period_start} s.d. ${w.period_end}</div>
                  <div class="text-[10px] text-slate-500">${w.purpose} • <strong>${w.status === 'approved' ? w.document_code : (w.status === 'pending_hq' ? 'Menunggu Rilis Pusat' : (w.status === 'rejected' ? 'Ditolak' : 'Menunggu Admin Kota'))}</strong></div>
                </div>
                ${w.status === 'approved'
                  ? `<button onclick="printWorkStatementDocument('${w.id}')" class="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-black text-[10px] shrink-0">Unduh PDF</button>`
                  : `<span class="px-2 py-1 rounded-lg bg-amber-100 text-amber-900 font-bold text-[9px] shrink-0 uppercase">${w.status.replace('_', ' ')}</span>`}
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }

  document.getElementById('rolePanel').innerHTML = `
    ${renderEmbeddedUserStrip()}
    ${tier ? `<div class="mb-3 text-center"><span class="inline-block px-3.5 py-1 rounded-full bg-blue-50 text-dopen border border-amber-400 text-xs font-extrabold">${DOPEN_ICONS.shield} ${tier.tierName} (${tier.pct}%)</span></div>` : ''}
    ${workStatementHtml}
    ${identityEditorHtml}
    <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 mb-4 text-xs text-slate-600 space-y-1.5">
      <div class="font-extrabold text-slate-800 text-sm">Perlindungan & Keamanan:</div>
      <div>• Garansi perlindungan paket hingga Rp 250.000.</div>
      <div>• Mitra terlindungi BPJS Ketenagakerjaan BPU.</div>
      <div>• Pembatalan setelah driver jalan dikenakan kompensasi bensin sesuai kebijakan wilayah.</div>
    </div>
    <button onclick="logoutUser()" class="w-full bg-red-50 hover:bg-red-600 text-red-700 hover:text-white border-2 border-red-200 font-extrabold py-3 rounded-2xl text-xs transition">Keluar Akun</button>
  `;
}

async function saveUserIdentity() {
  const st = window.DOPEN_STATE;
  const fullName = document.getElementById('profNameInput').value.trim();
  const phone = document.getElementById('profPhoneInput').value.trim();
  const emergency = document.getElementById('emergencyContactInput').value.trim();
  const fileEl = document.getElementById('avatarFileInput');
  const btn = document.getElementById('btnSaveIdentity');
  if (!fullName) return showDopenToast('Nama lengkap tidak boleh kosong!', 'error');
  btn.disabled = true; btn.innerText = 'Menyimpan...';
  try {
    const updates = { full_name: fullName, phone, emergency_contact: emergency };
    if (fileEl && fileEl.files[0]) updates.avatar_url = await compressProductImage(fileEl.files[0], 300);
    await window.sb.from('profiles').update(updates).eq('id', st.user.id);
    await refreshProfile();
    showDopenToast('Identitas & foto profil diperbarui!');
    renderProfileTab();
  } finally { btn.disabled = false; }
}
