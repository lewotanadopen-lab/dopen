// app-admin-partners.js - Manajemen Data Mitra (Verifikasi Berkas, Validasi NIK 16 Digit, Rekening Bank, Alarm SIM/STNK, Dopen Kit DP 50%, Branding Mobil & Rekening Kerja QR)
let partnerSearchQuery = '';
let partnerRoleFilter = 'all'; // 'all' | 'driver' | 'merchant'
let cachedPartnersList = [];
let cachedMerchantsMap = {};
let cachedPartnerZones = [];
let activePartnerModalTab = 'docs'; // 'docs' | 'bank' | 'kit'
let activePartnerModalId = null;

function escPartnerAttr(val) {
  return String(val ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function previewPartnerImage(title, imgUrl) {
  if (!imgUrl) return;
  showDopenAlert(title, `<img src="${imgUrl}" class="w-full max-h-[65vh] object-contain rounded-xl border border-slate-200 mx-auto" />`, 'Tutup');
}

// =========================================================================
// HELPER VALIDASI NIK 16 DIGIT, MASKING UU PDP & ALARM TANGGAL
// =========================================================================
function validateIndonesianNik(rawNik) {
  const nik = String(rawNik || '').replace(/\s+/g, '');
  if (!/^\d{16}$/.test(nik)) {
    return { valid: false, error: 'NIK wajib tepat 16 digit angka tanpa spasi atau huruf.' };
  }
  const prov = parseInt(nik.slice(0, 2), 10);
  if (prov < 11 || prov > 99) {
    return { valid: false, error: 'Kode provinsi (2 digit awal NIK) tidak valid.' };
  }
  let dd = parseInt(nik.slice(6, 8), 10);
  const mm = parseInt(nik.slice(8, 10), 10);
  let gender = 'Laki-laki';
  if (dd > 40) {
    dd -= 40;
    gender = 'Perempuan';
  }
  if (dd < 1 || dd > 31 || mm < 1 || mm > 12) {
    return { valid: false, error: 'Struktur tanggal lahir di dalam NIK (digit 7–12) tidak valid.' };
  }
  return {
    valid: true,
    nik,
    gender,
    dobHint: `${String(dd).padStart(2, '0')}/${String(mm).padStart(2, '0')}/${nik.slice(10, 12)}`
  };
}

function maskNikPrivacy(nik) {
  const clean = String(nik || '').trim();
  if (clean.length !== 16) return clean || 'Belum diisi';
  return `${clean.slice(0, 6)}******${clean.slice(12)}`;
}

function daysUntilDateStr(dateStr) {
  if (!dateStr) return null;
  const target = new Date(`${dateStr}T00:00:00`);
  if (isNaN(target.getTime())) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.ceil((target.getTime() - today.getTime()) / 86400000);
}

function getPartnerZonePolicy(partner) {
  const st = window.DOPEN_STATE;
  const zId = partner?.assigned_zone_id || st.profile?.assigned_zone_id || st.activeZone?.id;
  return cachedPartnerZones.find(z => z.id === zId) || cachedPartnerZones[0] || st.activeZone || {};
}

// =========================================================================
// 1. RENDER TAB DATA MITRA (ADMIN KOTA & SUPER ADMIN)
// =========================================================================
async function renderAdminPartnersTab() {
  toggleCustomerMapPicker(false);
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');
  const isSuper = isSuperAdmin();
  const myZoneId = st.profile?.assigned_zone_id;

  if (typeof setDopenLoading === 'function') setDopenLoading(true);
  try {
    let wsQuery = window.sb.from('work_statement_requests').select('*').order('created_at', { ascending: false }).limit(30);
    if (!isSuper && myZoneId) wsQuery = wsQuery.eq('zone_id', myZoneId);

    const [
      { data: profiles },
      { data: merchants },
      { data: wsRequests },
      { data: zones }
    ] = await Promise.all([
      window.sb.from('profiles').select('*').in('role', ['driver', 'merchant']).order('created_at', { ascending: false }),
      window.sb.from('merchants').select('*').order('created_at', { ascending: false }),
      wsQuery,
      window.sb.from('service_zones').select('*').order('created_at', { ascending: true })
    ]);

    cachedPartnerZones = zones || [];
    const zoneMap = Object.fromEntries(cachedPartnerZones.map(z => [z.id, z.zone_name]));
    cachedMerchantsMap = Object.fromEntries((merchants || []).map(m => [m.owner_id, m]));
    cachedPartnersList = profiles || [];

    // Antrean Verifikasi Berkas Baru & Verifikasi Ulang Rekening
    const pendingDrivers = cachedPartnersList.filter(p => p.role === 'driver' && p.driver_verification_status === 'pending');
    const pendingMerchants = (merchants || []).filter(m => m.verification_status === 'pending' && (isSuper || !myZoneId || m.zone_id === myZoneId));
    const pendingBanks = cachedPartnersList.filter(p => p.bank_verification_status === 'pending' && (isSuper || !myZoneId || !p.assigned_zone_id || p.assigned_zone_id === myZoneId));
    const totalPendingVerif = pendingDrivers.length + pendingMerchants.length;

    // Alarm Kepatuhan: SIM / STNK <= 30 hari & Cek Foto Branding Mobil Jatuh Tempo
    const complianceAlarms = [];
    cachedPartnersList.filter(p => p.role === 'driver').forEach(d => {
      if (!isSuper && myZoneId && d.assigned_zone_id && d.assigned_zone_id !== myZoneId) return;
      const simDays = daysUntilDateStr(d.sim_expiry_date);
      const stnkDays = daysUntilDateStr(d.stnk_expiry_date);
      const brandDays = d.is_car_branded ? daysUntilDateStr(d.car_branding_next_check_at) : null;
      const kitDueDays = (Number(d.kit_total_price) > 0 && Number(d.kit_paid_amount) < Number(d.kit_total_price)) ? daysUntilDateStr(d.kit_due_date) : null;

      if (simDays !== null && simDays <= 30) {
        complianceAlarms.push({
          partnerId: d.id,
          name: d.full_name,
          tab: 'docs',
          severity: simDays < 0 ? 'red' : 'amber',
          label: simDays < 0 ? `SIM MATI (${Math.abs(simDays)} hari lalu)` : `SIM habis ${simDays} hari lagi (${d.sim_expiry_date})`
        });
      }
      if (stnkDays !== null && stnkDays <= 30) {
        complianceAlarms.push({
          partnerId: d.id,
          name: d.full_name,
          tab: 'docs',
          severity: stnkDays < 0 ? 'red' : 'amber',
          label: stnkDays < 0 ? `STNK MATI (${Math.abs(stnkDays)} hari lalu)` : `STNK habis ${stnkDays} hari lagi (${d.stnk_expiry_date})`
        });
      }
      if (brandDays !== null && brandDays <= 3) {
        complianceAlarms.push({
          partnerId: d.id,
          name: d.full_name,
          tab: 'kit',
          severity: brandDays < 0 ? 'red' : 'amber',
          label: brandDays < 0 ? `Cek Foto Stiker Mobil TELAT ${Math.abs(brandDays)} hari` : `Jadwal Cek Foto Stiker Mobil (${d.car_branding_next_check_at})`
        });
      }
      if (kitDueDays !== null && kitDueDays <= 3) {
        const sisa = Math.max(0, Number(d.kit_total_price) - Number(d.kit_paid_amount));
        complianceAlarms.push({
          partnerId: d.id,
          name: d.full_name,
          tab: 'kit',
          severity: kitDueDays < 0 ? 'red' : 'amber',
          label: `Cicilan Kit jatuh tempo (Sisa ${moneyFmt(sisa)})`
        });
      }
    });

    const wsList = wsRequests || [];

    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}

      <div class="bg-gradient-to-r from-[#051E4A] to-[#1264D8] text-white rounded-3xl p-4 mb-4 border-2 border-amber-400 shadow-md flex flex-wrap justify-between items-center gap-2 animate-dopen-card">
        <div>
          <div class="text-[10px] font-black uppercase tracking-widest text-amber-300">Pusat Kemitraan & Kepatuhan Dopen</div>
          <h3 class="text-lg font-black">Verifikasi Berkas, NIK, Rekening, Dopen Kit & Branding</h3>
          <div class="text-[11px] text-blue-200 mt-0.5">
            Total Mitra: <strong>${cachedPartnersList.length}</strong> • Berkas Baru: <strong class="text-amber-300">${totalPendingVerif}</strong> • Alarm Kepatuhan: <strong class="${complianceAlarms.length > 0 ? 'text-red-300' : 'text-emerald-300'}">${complianceAlarms.length}</strong>
          </div>
        </div>
      </div>

      ${complianceAlarms.length > 0 ? `
        <div class="bg-red-50 border-2 border-red-400 rounded-3xl p-4 mb-4 shadow-sm animate-dopen-card">
          <div class="flex justify-between items-center mb-2.5">
            <div class="text-xs font-black text-red-800">${DOPEN_ICONS.shield} Alarm Masa Berlaku SIM/STNK, Stiker Branding & Jatuh Tempo Kit (${complianceAlarms.length})</div>
            <span class="px-2 py-0.5 rounded-lg bg-red-600 text-white font-black text-[9px] uppercase">PERHATIAN</span>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
            ${complianceAlarms.slice(0, 10).map(a => `
              <button onclick="openPartnerDetailModal('${a.partnerId}', '${a.tab}')" class="p-2.5 rounded-xl text-left border flex justify-between items-center gap-2 text-xs transition ${a.severity === 'red' ? 'bg-white border-red-300 hover:bg-red-100/50' : 'bg-amber-50/90 border-amber-300 hover:bg-amber-100/70'}">
                <div class="min-w-0">
                  <div class="font-black text-slate-900 truncate">${a.name}</div>
                  <div class="text-[10px] font-bold ${a.severity === 'red' ? 'text-red-700' : 'text-amber-800'}">${a.label}</div>
                </div>
                <span class="px-2 py-1 rounded-lg bg-dopen text-white font-black text-[9px] shrink-0">Periksa →</span>
              </button>
            `).join('')}
          </div>
        </div>
      ` : ''}

      ${pendingBanks.length > 0 ? `
        <div class="bg-amber-50 border-2 border-amber-400 rounded-3xl p-4 mb-4 shadow-sm animate-dopen-card">
          <div class="text-xs font-black text-amber-900 mb-2">Verifikasi Rekening Bank Mitra Menunggu (${pendingBanks.length})</div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
            ${pendingBanks.map(b => `
              <button onclick="openPartnerDetailModal('${b.id}', 'bank')" class="p-2.5 bg-white border border-amber-300 rounded-xl flex justify-between items-center text-left text-xs hover:bg-amber-100/40">
                <div>
                  <div class="font-black text-slate-900">${b.full_name}</div>
                  <div class="text-[10px] text-slate-600">${b.bank_name || '-'} • ${b.bank_account_number || '-'} a.n. ${b.bank_account_holder || '-'}</div>
                </div>
                <span class="px-2.5 py-1 rounded-lg bg-dopen text-white font-black text-[10px] shrink-0">Cek Rekening</span>
              </button>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <!-- 1. ANTREAN VERIFIKASI BERKAS DRIVER & UMKM -->
      <div class="bg-white border-2 ${totalPendingVerif > 0 ? 'border-amber-400' : 'border-slate-200'} rounded-3xl p-4 mb-4 shadow-sm animate-dopen-card">
        <div class="flex justify-between items-center mb-3">
          <div>
            <div class="text-xs font-black text-dopen">Antrean Verifikasi Berkas Mitra Baru (${totalPendingVerif})</div>
            <div class="text-[10px] text-slate-500">Periksa foto KTP, NIK, SIM, STNK, Kendaraan, atau Foto Lapak sebelum mengaktifkan akun</div>
          </div>
          <span class="px-2.5 py-1 rounded-xl text-[10px] font-black ${totalPendingVerif > 0 ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-800'}">
            ${totalPendingVerif > 0 ? 'PERLU TINDAKAN' : 'SEMUA BERSIH'}
          </span>
        </div>

        ${totalPendingVerif > 0 ? `
          <div class="grid grid-cols-1 xl:grid-cols-2 gap-3">
            ${pendingDrivers.map(d => `
              <div class="p-3.5 bg-blue-50/50 border-2 border-blue-200 rounded-2xl text-xs space-y-2.5">
                <div class="flex justify-between items-start gap-2">
                  <div>
                    <span class="px-2 py-0.5 rounded bg-dopen text-white font-black text-[9px] uppercase">MITRA DRIVER • ${d.vehicle_type === 'mobil' ? 'MOBIL' : 'MOTOR'}</span>
                    <div class="font-black text-sm text-slate-900 mt-1">${d.full_name}</div>
                    <div class="text-[10px] text-slate-600 font-bold">${d.phone || '-'} • ${d.plate_number || '-'} (${d.vehicle_brand || '-'})</div>
                    <div class="text-[10px] text-slate-500">NIK: <strong>${maskNikPrivacy(d.nik_number)}</strong></div>
                  </div>
                  <button onclick="openPartnerDetailModal('${d.id}', 'docs')" class="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-dopen font-extrabold text-[10px]">Detail & NIK</button>
                </div>
                <div class="grid grid-cols-4 gap-1.5">
                  ${d.ktp_url ? `<img src="${d.ktp_url}" onclick="previewPartnerImage('Foto KTP - ${escPartnerAttr(d.full_name)}', '${d.ktp_url}')" class="w-full h-14 object-cover rounded-lg border border-amber-300 cursor-pointer" title="KTP" />` : ''}
                  ${d.sim_url ? `<img src="${d.sim_url}" onclick="previewPartnerImage('Foto SIM - ${escPartnerAttr(d.full_name)}', '${d.sim_url}')" class="w-full h-14 object-cover rounded-lg border border-amber-300 cursor-pointer" title="SIM" />` : ''}
                  ${d.stnk_url ? `<img src="${d.stnk_url}" onclick="previewPartnerImage('Foto STNK - ${escPartnerAttr(d.full_name)}', '${d.stnk_url}')" class="w-full h-14 object-cover rounded-lg border border-amber-300 cursor-pointer" title="STNK" />` : ''}
                  ${d.vehicle_photo_url ? `<img src="${d.vehicle_photo_url}" onclick="previewPartnerImage('Foto Kendaraan - ${escPartnerAttr(d.full_name)}', '${d.vehicle_photo_url}')" class="w-full h-14 object-cover rounded-lg border border-amber-300 cursor-pointer" title="Kendaraan" />` : ''}
                </div>
                <div class="grid grid-cols-2 gap-2 pt-1">
                  <button onclick="verifyDriverAccount('${d.id}', 'rejected', '${(d.full_name || '').replace(/'/g, '')}')" class="bg-red-50 hover:bg-red-100 text-red-700 border border-red-300 font-extrabold py-2 rounded-xl text-[11px]">✕ Tolak Berkas</button>
                  <button onclick="verifyDriverAccount('${d.id}', 'verified', '${(d.full_name || '').replace(/'/g, '')}')" class="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-2 rounded-xl text-[11px] shadow">✓ Setujui & Aktifkan</button>
                </div>
              </div>
            `).join('')}

            ${pendingMerchants.map(m => `
              <div class="p-3.5 bg-amber-50/50 border-2 border-amber-300 rounded-2xl text-xs space-y-2.5">
                <div class="flex justify-between items-start gap-2">
                  <div>
                    <span class="px-2 py-0.5 rounded bg-amber-500 text-slate-900 font-black text-[9px] uppercase">MITRA UMKM</span>
                    <div class="font-black text-sm text-slate-900 mt-1">${m.shop_name}</div>
                    <div class="text-[10px] text-slate-600 font-bold">${m.category || 'UMKM'} • ${m.address || '-'}</div>
                  </div>
                  <span class="text-[10px] font-bold text-slate-500">${zoneMap[m.zone_id] || 'Wilayah'}</span>
                </div>
                <div class="grid grid-cols-2 gap-2">
                  ${m.ktp_url ? `<img src="${m.ktp_url}" onclick="previewPartnerImage('Foto KTP - ${escPartnerAttr(m.shop_name)}', '${m.ktp_url}')" class="w-full h-20 object-cover rounded-lg border border-amber-300 cursor-pointer" title="KTP Pemilik" />` : ''}
                  ${m.shop_photo_url ? `<img src="${m.shop_photo_url}" onclick="previewPartnerImage('Foto Lapak - ${escPartnerAttr(m.shop_name)}', '${m.shop_photo_url}')" class="w-full h-20 object-cover rounded-lg border border-amber-300 cursor-pointer" title="Foto Lapak" />` : ''}
                </div>
                <div class="grid grid-cols-2 gap-2 pt-1">
                  <button onclick="verifyMerchantAccount('${m.id}', 'rejected', '${(m.shop_name || '').replace(/'/g, '')}')" class="bg-red-50 hover:bg-red-100 text-red-700 border border-red-300 font-extrabold py-2 rounded-xl text-[11px]">✕ Tolak Berkas</button>
                  <button onclick="verifyMerchantAccount('${m.id}', 'verified', '${(m.shop_name || '').replace(/'/g, '')}')" class="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-2 rounded-xl text-[11px] shadow">✓ Setujui & Aktifkan</button>
                </div>
              </div>
            `).join('')}
          </div>
        ` : `<p class="text-xs text-slate-400 text-center py-3">Tidak ada pengajuan berkas mitra baru yang menunggu verifikasi.</p>`}
      </div>

      <!-- 2. PENGAJUAN REKENING KERJA DOPEN (BANK / KOPERASI) -->
      <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 mb-4 shadow-sm animate-dopen-card">
        <div class="flex justify-between items-center mb-3">
          <div>
            <div class="text-xs font-black text-dopen">Pengajuan Rekening Kerja Dopen (Bank / Koperasi)</div>
            <div class="text-[10px] text-slate-500">Alur: Mitra Ajukan → Admin Kota Teruskan → Super Admin Rilis & Terbitkan QR</div>
          </div>
          <span class="px-2.5 py-1 rounded-xl bg-blue-50 text-dopen font-black text-[10px]">${wsList.length} Pengajuan</span>
        </div>

        <div class="space-y-2">
          ${wsList.map(w => {
            const partner = cachedPartnersList.find(p => p.id === w.partner_id);
            const pName = w.snapshot_partner_name || partner?.full_name || 'Mitra Dopen';
            const zName = w.snapshot_zone_name || zoneMap[w.zone_id] || '-';
            return `
              <div class="p-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs flex flex-wrap justify-between items-center gap-2">
                <div>
                  <div class="font-extrabold text-slate-900">${pName} <span class="text-[10px] text-dopen uppercase">(${w.partner_role || 'driver'})</span></div>
                  <div class="text-[10px] text-slate-500">${zName} • Periode: <strong>${w.period_start} s.d. ${w.period_end}</strong> • Keperluan: ${w.purpose || '-'}</div>
                </div>
                <div class="flex items-center gap-1.5">
                  ${w.status === 'pending_city' && !isSuper ? `
                    <button onclick="updateWorkStatementStatus('${w.id}', 'rejected')" class="px-2.5 py-1.5 rounded-lg bg-red-50 text-red-700 font-extrabold text-[10px]">Tolak</button>
                    <button onclick="updateWorkStatementStatus('${w.id}', 'pending_hq')" class="px-3 py-1.5 rounded-lg bg-dopen text-white font-extrabold text-[10px]">Teruskan ke Pusat →</button>
                  ` : (w.status === 'pending_hq' || w.status === 'pending_city') && isSuper ? `
                    <button onclick="updateWorkStatementStatus('${w.id}', 'rejected')" class="px-2.5 py-1.5 rounded-lg bg-red-50 text-red-700 font-extrabold text-[10px]">Tolak</button>
                    <button onclick="releaseWorkStatementWithQr('${w.id}')" class="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-extrabold text-[10px] shadow">Rilis & Terbitkan QR</button>
                  ` : w.status === 'approved' ? `
                    <button onclick="printWorkStatementDocument('${w.id}')" class="px-3 py-1.5 rounded-lg bg-dopen text-white font-extrabold text-[10px]">Cetak / Unduh PDF</button>
                  ` : `
                    <span class="px-2 py-1 rounded-lg bg-slate-200 text-slate-600 font-black text-[9px] uppercase">${w.status.replace('_', ' ')}</span>
                  `}
                </div>
              </div>
            `;
          }).join('') || '<p class="text-xs text-slate-400 text-center py-3">Belum ada pengajuan Rekening Kerja.</p>'}
        </div>
      </div>

      <!-- 3. DIREKTORI SELURUH MITRA (DENGAN MASKING NIK & BADGE KIT/BRANDING/BANK) -->
      <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 shadow-sm animate-dopen-card">
        <div class="flex flex-wrap justify-between items-center gap-2 mb-3">
          <div>
            <div class="text-xs font-black text-slate-800">Direktori Mitra Driver & UMKM</div>
            <div class="text-[10px] text-slate-500">Klik kartu mitra untuk kelola Validasi NIK, Rekening Bank, Masa Berlaku SIM/STNK, Dopen Kit & Branding Mobil</div>
          </div>
          <div class="flex gap-1.5">
            <button id="pfBtn-all" onclick="setPartnerRoleFilter('all')" class="px-2.5 py-1 rounded-lg text-[10px] font-extrabold ${partnerRoleFilter === 'all' ? 'bg-dopen text-white' : 'bg-slate-100 text-slate-600'}">Semua</button>
            <button id="pfBtn-driver" onclick="setPartnerRoleFilter('driver')" class="px-2.5 py-1 rounded-lg text-[10px] font-extrabold ${partnerRoleFilter === 'driver' ? 'bg-dopen text-white' : 'bg-slate-100 text-slate-600'}">Driver</button>
            <button id="pfBtn-merchant" onclick="setPartnerRoleFilter('merchant')" class="px-2.5 py-1 rounded-lg text-[10px] font-extrabold ${partnerRoleFilter === 'merchant' ? 'bg-dopen text-white' : 'bg-slate-100 text-slate-600'}">UMKM</button>
          </div>
        </div>

        <input type="text" value="${escPartnerAttr(partnerSearchQuery)}" oninput="partnerSearchQuery=this.value; renderFilteredPartnersDirectory();" placeholder="Cari nama mitra, nomor HP, atau plat nomor..." class="dopen-input mb-3" />
        <div id="partnersDirectoryList" class="grid grid-cols-1 md:grid-cols-2 gap-2.5"></div>
      </div>
    `;

    renderFilteredPartnersDirectory();
  } finally {
    if (typeof setDopenLoading === 'function') setDopenLoading(false);
  }
}

function setPartnerRoleFilter(roleKey) {
  partnerRoleFilter = roleKey;
  ['all', 'driver', 'merchant'].forEach(k => {
    const btn = document.getElementById(`pfBtn-${k}`);
    if (!btn) return;
    btn.classList.toggle('bg-dopen', k === roleKey);
    btn.classList.toggle('text-white', k === roleKey);
    btn.classList.toggle('bg-slate-100', k !== roleKey);
    btn.classList.toggle('text-slate-600', k !== roleKey);
  });
  renderFilteredPartnersDirectory();
}

function renderFilteredPartnersDirectory() {
  const container = document.getElementById('partnersDirectoryList');
  if (!container) return;
  const q = partnerSearchQuery.trim().toLowerCase();

  const filtered = cachedPartnersList.filter(p => {
    if (partnerRoleFilter !== 'all' && p.role !== partnerRoleFilter) return false;
    if (!q) return true;
    const shop = cachedMerchantsMap[p.id];
    return (
      (p.full_name || '').toLowerCase().includes(q) ||
      (p.phone || '').toLowerCase().includes(q) ||
      (p.plate_number || '').toLowerCase().includes(q) ||
      (shop?.shop_name || '').toLowerCase().includes(q)
    );
  });

  container.innerHTML = filtered.map(p => {
    const isDrv = p.role === 'driver';
    const shop = cachedMerchantsMap[p.id];
    const verifStatus = isDrv ? (p.driver_verification_status || 'unverified') : (shop?.verification_status || 'unverified');
    const badgeCls = verifStatus === 'verified' ? 'bg-emerald-100 text-emerald-800' : (verifStatus === 'pending' ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-500');

    const kitTotal = Number(p.kit_total_price) || 0;
    const kitPaid = Number(p.kit_paid_amount) || 0;
    const kitTag = isDrv && p.dopen_kit_issued
      ? (kitTotal > 0 && kitPaid < kitTotal
        ? `<span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-black text-[9px]">CICIL KIT</span>`
        : `<span class="px-1.5 py-0.5 rounded bg-blue-100 text-dopen font-black text-[9px]">KIT LUNAS</span>`)
      : '';
    const brandTag = isDrv && p.is_car_branded
      ? `<span class="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 font-black text-[9px]">BRANDING</span>`
      : '';
    const bankTag = p.bank_verification_status === 'verified'
      ? `<span class="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[9px]">${p.bank_name || 'Bank'} ✓</span>`
      : '';

    const simDays = isDrv ? daysUntilDateStr(p.sim_expiry_date) : null;
    const stnkDays = isDrv ? daysUntilDateStr(p.stnk_expiry_date) : null;
    const hasDocWarning = (simDays !== null && simDays <= 30) || (stnkDays !== null && stnkDays <= 30);

    return `
      <div onclick="openPartnerDetailModal('${p.id}', 'docs')" class="p-3 bg-slate-50 hover:bg-blue-50/50 border ${hasDocWarning ? 'border-red-300' : 'border-slate-200'} hover:border-amber-400 rounded-2xl flex justify-between items-start gap-2 cursor-pointer transition text-xs">
        <div class="min-w-0 space-y-1">
          <div class="font-extrabold text-slate-900 truncate">${isDrv ? p.full_name : (shop?.shop_name || p.full_name)}</div>
          <div class="text-[10px] text-slate-500 truncate">${isDrv ? `${p.vehicle_type === 'mobil' ? 'Dopen Car' : 'Driver Motor'} • ${p.plate_number || 'Belum isi plat'}` : `UMKM • ${p.full_name}`} • ${p.phone || '-'}</div>
          <div class="flex flex-wrap items-center gap-1 pt-0.5">
            <span class="text-[9px] text-slate-400 font-semibold">NIK: ${maskNikPrivacy(p.nik_number)}</span>
            ${kitTag} ${brandTag} ${bankTag}
            ${hasDocWarning ? `<span class="px-1.5 py-0.5 rounded bg-red-100 text-red-700 font-black text-[9px]">SIM/STNK !</span>` : ''}
          </div>
        </div>
        <span class="px-2 py-0.5 rounded-lg text-[9px] font-black uppercase shrink-0 ${badgeCls}">${verifStatus}</span>
      </div>
    `;
  }).join('') || '<p class="col-span-2 text-xs text-slate-400 text-center py-6">Tidak ada mitra yang cocok.</p>';
}

// =========================================================================
// 2. AKSI VERIFIKASI BERKAS DRIVER & UMKM
// =========================================================================
async function verifyDriverAccount(driverId, status, driverName) {
  const { error } = await window.sb.from('profiles').update({ driver_verification_status: status }).eq('id', driverId);
  if (error) return showDopenAlert('Gagal', error.message);
  await logAdminActivity('VERIFY_PARTNER', driverName, `Status verifikasi Driver diubah menjadi: ${status.toUpperCase()}`);
  showDopenToast(status === 'verified' ? `Driver ${driverName} resmi AKTIF!` : `Berkas Driver ${driverName} ditolak.`);
  renderAdminPartnersTab();
}

async function verifyMerchantAccount(merchantId, status, shopName) {
  const { error } = await window.sb.from('merchants').update({ verification_status: status }).eq('id', merchantId);
  if (error) return showDopenAlert('Gagal', error.message);
  await logAdminActivity('VERIFY_PARTNER', shopName, `Status verifikasi UMKM diubah menjadi: ${status.toUpperCase()}`);
  showDopenToast(status === 'verified' ? `Lapak ${shopName} resmi AKTIF!` : `Berkas UMKM ${shopName} ditolak.`);
  renderAdminPartnersTab();
}

// =========================================================================
// 3. MODAL DETAIL MITRA (3 SUB-TAB: BERKAS & NIK | REKENING BANK | KIT & BRANDING)
// =========================================================================
async function openPartnerDetailModal(partnerId, initialTab = null) {
  const modal = document.getElementById('partnerDetailModal');
  const box = document.getElementById('partnerDetailModalContent');
  if (!modal || !box) return;

  activePartnerModalId = partnerId;
  if (initialTab) activePartnerModalTab = initialTab;

  if (!cachedPartnerZones.length) {
    const { data: zList } = await window.sb.from('service_zones').select('*').order('created_at', { ascending: true });
    cachedPartnerZones = zList || [];
  }

  const { data: p } = await window.sb.from('profiles').select('*').eq('id', partnerId).single();
  if (!p) return;

  let shop = p.role === 'merchant' ? cachedMerchantsMap[p.id] : null;
  if (p.role === 'merchant' && !shop) {
    const { data: mRow } = await window.sb.from('merchants').select('*').eq('owner_id', p.id).single();
    if (mRow) { shop = mRow; cachedMerchantsMap[p.id] = mRow; }
  }

  const zone = getPartnerZonePolicy(p);
  const isDriver = p.role === 'driver';
  const isCar = p.vehicle_type === 'mobil';
  const primaryBank = zone.primary_payout_bank || 'BRI';
  const otherBankFee = Number(zone.other_bank_admin_fee ?? 2500);
  const isPrimaryBankMatch = (p.bank_name || '').toLowerCase() === primaryBank.toLowerCase();

  const kitPrice = isCar ? Number(zone.kit_price_car ?? 150000) : Number(zone.kit_price_motor ?? 200000);
  const kitDpPct = Number(zone.kit_dp_pct ?? 50);
  const kitDpNominal = Math.round((kitPrice * kitDpPct) / 100);
  const kitDeduct = Number(zone.kit_deduct_per_trip ?? 2000);
  const kitItemsStd = isCar
    ? (zone.kit_items_car || '2x Kaos Polo Dopen, 1x ID Card & Lanyard, 1x Stiker Kaca QR Dopen')
    : (zone.kit_items_motor || '1x Jaket Resmi Dopen, 1x Helm SNI Dopen, 1x ID Card & Lanyard');

  const kitTotal = Number(p.kit_total_price) || 0;
  const kitPaid = Number(p.kit_paid_amount) || 0;
  const kitRemain = Math.max(0, kitTotal - kitPaid);
  const kitPct = kitTotal > 0 ? Math.min(100, Math.round((kitPaid / kitTotal) * 100)) : (p.dopen_kit_issued ? 100 : 0);

  const brandMinTrips = Number(zone.car_branding_min_trips ?? 15);
  const brandVerifyDays = Number(zone.car_branding_verify_days ?? 30);
  const brandItemsStd = zone.car_branding_items || 'Stiker One-Way Vision Kaca Belakang + Logo Pintu Kiri-Kanan (Ditanggung Dopen)';
  const commStd = Number(zone.car_commission_standard_pct ?? 18);
  const commBrand = Number(zone.car_commission_branding_pct ?? 12);

  const simDays = daysUntilDateStr(p.sim_expiry_date);
  const stnkDays = daysUntilDateStr(p.stnk_expiry_date);

  if (!isDriver && activePartnerModalTab === 'kit') activePartnerModalTab = 'docs';

  modal.classList.remove('hidden');
  box.innerHTML = `
    <div class="flex justify-between items-start gap-2 border-b border-slate-200 pb-3 mb-3">
      <div>
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="px-2 py-0.5 rounded bg-dopen text-white font-black text-[9px] uppercase">${isDriver ? (isCar ? 'DRIVER MOBIL' : 'DRIVER MOTOR') : 'MITRA UMKM'}</span>
          ${p.nik_verified ? `<span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-black text-[9px]">NIK VALID ✓</span>` : `<span class="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-black text-[9px]">NIK BELUM VERIF</span>`}
          ${p.bank_verification_status === 'verified' ? `<span class="px-2 py-0.5 rounded bg-blue-100 text-dopen font-black text-[9px]">REKENING ✓</span>` : ''}
        </div>
        <h3 class="text-base font-black text-slate-900 mt-1">${p.full_name}</h3>
        <div class="text-xs text-slate-500">${p.phone || '-'} • Saldo: <strong class="text-dopen">${moneyFmt(p.wallet_balance)}</strong> • ${p.total_trips || 0} Trip</div>
      </div>
      <button onclick="document.getElementById('partnerDetailModal').classList.add('hidden')" class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 font-black text-slate-700 shrink-0">✕</button>
    </div>

    <!-- SUB-TAB MODAL -->
    <div class="flex gap-1.5 bg-slate-100 p-1 rounded-2xl mb-4 text-[11px] font-extrabold">
      <button onclick="openPartnerDetailModal('${p.id}', 'docs')" class="flex-1 py-2 rounded-xl transition ${activePartnerModalTab === 'docs' ? 'bg-dopen text-white shadow' : 'text-slate-600'}">Berkas & NIK</button>
      <button onclick="openPartnerDetailModal('${p.id}', 'bank')" class="flex-1 py-2 rounded-xl transition ${activePartnerModalTab === 'bank' ? 'bg-dopen text-white shadow' : 'text-slate-600'}">Rekening Bank</button>
      ${isDriver ? `<button onclick="openPartnerDetailModal('${p.id}', 'kit')" class="flex-1 py-2 rounded-xl transition ${activePartnerModalTab === 'kit' ? 'bg-dopen text-white shadow' : 'text-slate-600'}">Kit & Branding</button>` : ''}
    </div>

    ${activePartnerModalTab === 'docs' ? `
      <div class="space-y-3 text-xs">
        <!-- VALIDASI NIK 16 DIGIT & DATA KEPATUHAN -->
        <div class="bg-blue-50/60 border-2 border-blue-200 rounded-2xl p-3.5 space-y-2.5">
          <div class="font-black text-dopen">Validasi NIK KTP (Anti-Duplikat & Anti-Blacklist)</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label class="text-[10px] font-bold text-slate-500">Nomor NIK (16 Digit Penuh)</label>
              <input id="pmNikInput" type="text" inputmode="numeric" maxlength="16" value="${escPartnerAttr(p.nik_number || '')}" placeholder="16 digit angka KTP..." class="dopen-input mt-0.5 font-mono font-bold tracking-wider" />
            </div>
            ${isDriver ? `
              <div>
                <label class="text-[10px] font-bold text-slate-500">Jenis Armada</label>
                <select id="pmVehTypeInput" class="dopen-input mt-0.5">
                  <option value="motor" ${!isCar ? 'selected' : ''}>Dopen Motor (Roda 2)</option>
                  <option value="mobil" ${isCar ? 'selected' : ''}>Dopen Car (Roda 4)</option>
                </select>
              </div>
            ` : `
              <div class="flex items-end">
                <div class="text-[10px] text-slate-500 bg-white p-2 rounded-xl border border-slate-200 w-full">1 NIK hanya dapat digunakan oleh 1 akun mitra aktif di seluruh sistem Dopen.</div>
              </div>
            `}
          </div>

          ${isDriver ? `
            <div class="grid grid-cols-2 gap-2 pt-1">
              <div>
                <label class="text-[10px] font-bold ${simDays !== null && simDays <= 30 ? 'text-red-700' : 'text-slate-500'}">Masa Berlaku SIM ${simDays !== null && simDays <= 30 ? (simDays < 0 ? '(MATI!)' : `(${simDays} hr lagi)`) : ''}</label>
                <input id="pmSimExpInput" type="date" value="${escPartnerAttr(p.sim_expiry_date || '')}" class="dopen-input mt-0.5" />
              </div>
              <div>
                <label class="text-[10px] font-bold ${stnkDays !== null && stnkDays <= 30 ? 'text-red-700' : 'text-slate-500'}">Masa Berlaku STNK ${stnkDays !== null && stnkDays <= 30 ? (stnkDays < 0 ? '(MATI!)' : `(${stnkDays} hr lagi)`) : ''}</label>
                <input id="pmStnkExpInput" type="date" value="${escPartnerAttr(p.stnk_expiry_date || '')}" class="dopen-input mt-0.5" />
              </div>
            </div>
          ` : ''}

          <button onclick="savePartnerComplianceData('${p.id}', '${escPartnerAttr(p.full_name)}')" class="w-full bg-dopen hover:bg-blue-700 text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">
            Validasi & Simpan NIK${isDriver ? ' / SIM / STNK' : ''}
          </button>
        </div>

        ${isDriver ? `
          <div class="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-200">
            <div><span class="text-[10px] text-slate-400 font-bold">Armada</span><div class="font-extrabold">${p.vehicle_brand || '-'} (${p.plate_number || '-'})</div></div>
            <div><span class="text-[10px] text-slate-400 font-bold">Performa</span><div class="font-extrabold">${p.total_trips || 0} Trip • ★ ${Number(p.avg_rating || 5).toFixed(1)}</div></div>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
            ${p.ktp_url ? `<div><div class="text-[9px] font-bold text-slate-500 mb-0.5">KTP</div><img src="${p.ktp_url}" onclick="previewPartnerImage('Foto KTP', '${p.ktp_url}')" class="w-full h-24 object-cover rounded-xl border cursor-pointer" /></div>` : ''}
            ${p.sim_url ? `<div><div class="text-[9px] font-bold text-slate-500 mb-0.5">SIM</div><img src="${p.sim_url}" onclick="previewPartnerImage('Foto SIM', '${p.sim_url}')" class="w-full h-24 object-cover rounded-xl border cursor-pointer" /></div>` : ''}
            ${p.stnk_url ? `<div><div class="text-[9px] font-bold text-slate-500 mb-0.5">STNK</div><img src="${p.stnk_url}" onclick="previewPartnerImage('Foto STNK', '${p.stnk_url}')" class="w-full h-24 object-cover rounded-xl border cursor-pointer" /></div>` : ''}
            ${p.vehicle_photo_url ? `<div><div class="text-[9px] font-bold text-slate-500 mb-0.5">Kendaraan</div><img src="${p.vehicle_photo_url}" onclick="previewPartnerImage('Foto Kendaraan', '${p.vehicle_photo_url}')" class="w-full h-24 object-cover rounded-xl border cursor-pointer" /></div>` : ''}
          </div>
          <div class="flex flex-wrap gap-2 pt-1">
            <button onclick="verifyDriverAccount('${p.id}', 'verified', '${(p.full_name || '').replace(/'/g, '')}'); document.getElementById('partnerDetailModal').classList.add('hidden');" class="flex-1 bg-emerald-600 text-white font-extrabold py-2.5 rounded-xl text-xs">✓ Setujui / Aktifkan</button>
            <button onclick="verifyDriverAccount('${p.id}', 'rejected', '${(p.full_name || '').replace(/'/g, '')}'); document.getElementById('partnerDetailModal').classList.add('hidden');" class="flex-1 bg-red-50 text-red-700 border border-red-300 font-extrabold py-2.5 rounded-xl text-xs">✕ Tolak / Bekukan</button>
          </div>
        ` : shop ? `
          <div class="bg-slate-50 p-3 rounded-2xl border border-slate-200">
            <div class="font-extrabold text-slate-900">${shop.shop_name} (${shop.category || 'UMKM'})</div>
            <div class="text-slate-600 mt-0.5">${shop.address || '-'} • Jam Buka: ${shop.open_hours || '-'}</div>
          </div>
          <div class="grid grid-cols-2 gap-2">
            ${shop.ktp_url ? `<div><div class="text-[9px] font-bold text-slate-500 mb-0.5">KTP Pemilik</div><img src="${shop.ktp_url}" onclick="previewPartnerImage('Foto KTP Pemilik', '${shop.ktp_url}')" class="w-full h-28 object-cover rounded-xl border cursor-pointer" /></div>` : ''}
            ${shop.shop_photo_url ? `<div><div class="text-[9px] font-bold text-slate-500 mb-0.5">Foto Depan Lapak</div><img src="${shop.shop_photo_url}" onclick="previewPartnerImage('Foto Lapak', '${shop.shop_photo_url}')" class="w-full h-28 object-cover rounded-xl border cursor-pointer" /></div>` : ''}
          </div>
          <div class="flex flex-wrap gap-2 pt-1">
            <button onclick="verifyMerchantAccount('${shop.id}', 'verified', '${(shop.shop_name || '').replace(/'/g, '')}'); document.getElementById('partnerDetailModal').classList.add('hidden');" class="flex-1 bg-emerald-600 text-white font-extrabold py-2.5 rounded-xl text-xs">✓ Setujui Lapak</button>
            <button onclick="verifyMerchantAccount('${shop.id}', 'rejected', '${(shop.shop_name || '').replace(/'/g, '')}'); document.getElementById('partnerDetailModal').classList.add('hidden');" class="flex-1 bg-red-50 text-red-700 border border-red-300 font-extrabold py-2.5 rounded-xl text-xs">✕ Tolak / Bekukan</button>
          </div>
        ` : '<p class="text-slate-400">Data lapak belum dilengkapi.</p>'}
      </div>
    ` : activePartnerModalTab === 'bank' ? `
      <div class="space-y-3 text-xs">
        <div class="p-3 rounded-2xl border-2 ${isPrimaryBankMatch ? 'bg-emerald-50 border-emerald-300 text-emerald-900' : 'bg-blue-50/70 border-blue-200 text-slate-700'}">
          <div class="font-black text-[11px]">Kebijakan Pencairan Wilayah (${zone.zone_name || 'Pusat'})</div>
          <div class="mt-0.5">
            Bank Utama Gratis Admin (Rp 0): <strong class="text-dopen">${primaryBank}</strong> • Bank lain otomatis potong biaya BI-FAST <strong>${moneyFmt(otherBankFee)}</strong>. Nama pemilik rekening <strong>wajib sama dengan KTP (${p.full_name})</strong>.
          </div>
        </div>

        <div class="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label class="text-[10px] font-bold text-slate-500">Nama Bank</label>
              <select id="pmBankName" class="dopen-input mt-0.5">
                ${['BRI', 'Bank NTT', 'Mandiri', 'BNI', 'BTN', 'BCA', 'BSI', 'SeaBank', 'Bank Jago', 'Lainnya'].map(b => `<option value="${b}" ${(p.bank_name || '') === b ? 'selected' : ''}>${b}${b === primaryBank ? ' (GRATIS ADMIN Rp 0)' : ''}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="text-[10px] font-bold text-slate-500">Nomor Rekening</label>
              <input id="pmBankAccNum" type="text" inputmode="numeric" value="${escPartnerAttr(p.bank_account_number || '')}" placeholder="Nomor rekening..." class="dopen-input mt-0.5 font-mono font-bold" />
            </div>
          </div>
          <div>
            <label class="text-[10px] font-bold text-slate-500">Nama Pemilik Rekening (Sesuai Buku / m-Banking)</label>
            <input id="pmBankHolder" type="text" value="${escPartnerAttr(p.bank_account_holder || p.full_name || '')}" placeholder="Nama sesuai KTP & rekening..." class="dopen-input mt-0.5" />
          </div>

          ${p.bank_book_photo_url ? `
            <div>
              <div class="text-[10px] font-bold text-slate-500 mb-1">Bukti Buku Tabungan / Screenshot m-Banking Tersimpan:</div>
              <img src="${p.bank_book_photo_url}" onclick="previewPartnerImage('Bukti Rekening - ${escPartnerAttr(p.full_name)}', '${p.bank_book_photo_url}')" class="w-full max-h-40 object-cover rounded-xl border-2 border-amber-300 cursor-pointer" />
            </div>
          ` : ''}

          <label class="block border-2 border-dashed border-amber-400 bg-blue-50/40 rounded-xl p-2.5 text-center cursor-pointer font-bold text-slate-700">
            ${DOPEN_ICONS.camera} <span id="pmBankPhotoLabel">${p.bank_book_photo_url ? 'Ganti Foto Buku Tabungan / m-Banking' : 'Upload Foto Buku Tabungan / Screenshot m-Banking'}</span>
            <input id="pmBankPhotoInput" type="file" accept="image/*" onchange="document.getElementById('pmBankPhotoLabel').innerText = this.files[0]?.name || 'Foto dipilih'" class="hidden" />
          </label>

          <div class="grid grid-cols-2 gap-2 pt-1">
            <button onclick="savePartnerBankAccount('${p.id}', '${escPartnerAttr(p.full_name)}', 'rejected')" class="bg-red-50 hover:bg-red-100 text-red-700 border border-red-300 font-extrabold py-2.5 rounded-xl">✕ Tolak Rekening</button>
            <button id="btnSavePartnerBank" onclick="savePartnerBankAccount('${p.id}', '${escPartnerAttr(p.full_name)}', 'verified')" class="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-2.5 rounded-xl shadow">✓ Simpan & Verifikasi</button>
          </div>
        </div>
      </div>
    ` : `
      <!-- SUB-TAB 3: MANAJEMEN DOPEN KIT (DP 50% + CICILAN) & DOPEN CAR BRANDING -->
      <div class="space-y-4 text-xs">
        <!-- A. DOPEN KIT -->
        <div class="bg-amber-50/70 border-2 border-amber-400 rounded-2xl p-3.5 space-y-3">
          <div class="flex justify-between items-start gap-2">
            <div>
              <div class="font-black text-sm text-amber-900">${isCar ? 'Dopen Car Kit (Wajib Kaos Polo)' : 'Dopen Kit Driver Motor'}</div>
              <div class="text-[10px] text-slate-600 mt-0.5">Isi Standar Pusat: <strong>${kitItemsStd}</strong></div>
            </div>
            <span class="px-2 py-0.5 rounded-lg font-black text-[9px] uppercase ${p.dopen_kit_issued ? (kitRemain > 0 ? 'bg-amber-200 text-amber-900' : 'bg-emerald-100 text-emerald-800') : 'bg-slate-200 text-slate-600'}">
              ${p.dopen_kit_issued ? (kitRemain > 0 ? 'CICILAN AKTIF' : 'KIT LUNAS') : 'BELUM AMBIL'}
            </span>
          </div>

          ${p.dopen_kit_issued ? `
            <div class="bg-white rounded-xl p-3 border border-amber-300 space-y-2">
              <div class="flex justify-between font-bold text-[11px]">
                <span>Progres Pembayaran Kit (${kitPct}%)</span>
                <span class="text-dopen font-black">${moneyFmt(kitPaid)} / ${moneyFmt(kitTotal || kitPrice)}</span>
              </div>
              <div class="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div class="h-full bg-gradient-to-r from-[#1264D8] to-emerald-500 rounded-full" style="width:${kitPct}%"></div>
              </div>
              <div class="flex flex-wrap justify-between text-[10px] text-slate-500">
                <span>Sisa Cicilan: <strong class="${kitRemain > 0 ? 'text-red-600' : 'text-emerald-700'}">${moneyFmt(kitRemain)}</strong></span>
                ${p.kit_due_date && kitRemain > 0 ? `<span>Jatuh Tempo: <strong>${p.kit_due_date}</strong></span>` : '<span>Status: <strong>Lunas</strong></span>'}
              </div>
              ${kitRemain > 0 ? `
                <div class="flex gap-2 pt-1.5 border-t border-slate-100">
                  <input id="pmKitPayInput" type="number" value="${kitRemain}" placeholder="Nominal bayar di posko (Rp)" class="dopen-input flex-1" />
                  <button onclick="recordPartnerKitPayment('${p.id}', '${escPartnerAttr(p.full_name)}')" class="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl shrink-0">Catat Bayar / Lunas</button>
                </div>
              ` : ''}
            </div>
          ` : `
            <div class="bg-white rounded-xl p-3 border border-amber-300 space-y-2">
              <div class="text-[11px] text-slate-700">
                Harga Resmi Pusat: <strong class="text-dopen">${moneyFmt(kitPrice)}</strong> • Opsi DP ${kitDpPct}% = <strong>${moneyFmt(kitDpNominal)}</strong> (sisa dipotong otomatis <strong>${moneyFmt(kitDeduct)}/trip</strong> dalam 30 hari).
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button onclick="issuePartnerDopenKit('${p.id}', '${escPartnerAttr(p.full_name)}', 'dp', ${kitPrice}, ${kitDpNominal}, '${escPartnerAttr(kitItemsStd)}')" class="bg-dopen hover:bg-blue-700 text-white font-extrabold py-2.5 rounded-xl border border-amber-400">
                  Serahkan Kit (DP ${kitDpPct}% = ${moneyFmt(kitDpNominal)})
                </button>
                <button onclick="issuePartnerDopenKit('${p.id}', '${escPartnerAttr(p.full_name)}', 'full', ${kitPrice}, ${kitPrice}, '${escPartnerAttr(kitItemsStd)}')" class="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-2.5 rounded-xl">
                  Serahkan Kit (Lunas ${moneyFmt(kitPrice)})
                </button>
              </div>
            </div>
          `}
        </div>

        <!-- B. DOPEN CAR BRANDING (KHUSUS DRIVER MOBIL) -->
        ${isCar ? `
          <div class="bg-indigo-50/70 border-2 border-indigo-300 rounded-2xl p-3.5 space-y-3">
            <div class="flex justify-between items-start gap-2">
              <div>
                <div class="font-black text-sm text-indigo-900">Program Mitra Branding Dopen Car (Stiker Gratis)</div>
                <div class="text-[10px] text-slate-600 mt-0.5">Stiker Pusat: <strong>${brandItemsStd}</strong></div>
              </div>
              <span class="px-2 py-0.5 rounded-lg font-black text-[9px] uppercase ${p.is_car_branded ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'}">
                ${p.is_car_branded ? `BRANDING (${commBrand}%)` : `STANDAR (${commStd}%)`}
              </span>
            </div>

            <div class="bg-white rounded-xl p-3 border border-indigo-200 space-y-2 text-[11px]">
              <div class="flex justify-between">
                <span>Syarat Kelayakan Minimal Trip:</span>
                <strong class="${(Number(p.total_trips) || 0) >= brandMinTrips ? 'text-emerald-700' : 'text-amber-700'}">
                  ${p.total_trips || 0} / ${brandMinTrips} Trip ${(Number(p.total_trips) || 0) >= brandMinTrips ? '✓ Memenuhi' : '(Belum Cukup)'}
                </strong>
              </div>
              ${p.is_car_branded && p.car_branding_next_check_at ? `
                <div class="flex justify-between text-[10px] text-slate-500">
                  <span>Jadwal Cek Ulang Foto Stiker:</span>
                  <strong class="text-indigo-800">${p.car_branding_next_check_at} (Setiap ${brandVerifyDays} hari)</strong>
                </div>
              ` : ''}
              ${p.car_branding_photo_url ? `
                <img src="${p.car_branding_photo_url}" onclick="previewPartnerImage('Foto Stiker Mobil - ${escPartnerAttr(p.full_name)}', '${p.car_branding_photo_url}')" class="w-full max-h-36 object-cover rounded-xl border border-indigo-300 cursor-pointer" />
              ` : ''}

              <label class="block border-2 border-dashed border-indigo-400 bg-indigo-50/40 rounded-xl p-2 text-center cursor-pointer font-bold text-indigo-900">
                ${DOPEN_ICONS.camera} <span id="pmBrandPhotoLabel">${p.car_branding_photo_url ? 'Upload Foto Verifikasi Stiker Terbaru' : 'Upload Foto Mobil Sudah Terpasang Stiker'}</span>
                <input id="pmBrandPhotoInput" type="file" accept="image/*" onchange="document.getElementById('pmBrandPhotoLabel').innerText = this.files[0]?.name || 'Foto dipilih'" class="hidden" />
              </label>

              <div class="grid grid-cols-2 gap-2 pt-1">
                ${p.is_car_branded ? `
                  <button onclick="updateCarBrandingStatus('${p.id}', '${escPartnerAttr(p.full_name)}', false, ${brandVerifyDays})" class="bg-red-50 hover:bg-red-100 text-red-700 border border-red-300 font-extrabold py-2 rounded-xl">Cabut Status Branding</button>
                  <button id="btnSaveCarBrand" onclick="updateCarBrandingStatus('${p.id}', '${escPartnerAttr(p.full_name)}', true, ${brandVerifyDays})" class="bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold py-2 rounded-xl">Perpanjang Cek Foto ✓</button>
                ` : `
                  <div class="flex items-center text-[10px] text-slate-500">Potongan komisi turun dari ${commStd}% ke <strong>${commBrand}%</strong></div>
                  <button id="btnSaveCarBrand" onclick="updateCarBrandingStatus('${p.id}', '${escPartnerAttr(p.full_name)}', true, ${brandVerifyDays})" class="bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold py-2 rounded-xl shadow">Aktifkan Mitra Branding</button>
                `}
              </div>
            </div>
          </div>
        ` : `
          <div class="p-3 bg-slate-50 border border-slate-200 rounded-2xl text-[11px] text-slate-500">
            Program Stiker Branding khusus untuk <strong>Dopen Car (Driver Mobil)</strong>. Ubah jenis armada ke <strong>Dopen Car</strong> di tab <em>Berkas & NIK</em> jika mitra ini menggunakan mobil.
          </div>
        `}
      </div>
    `}
  `;
}

// =========================================================================
// 4. AKSI SIMPAN NIK, REKENING BANK, DOPEN KIT & BRANDING MOBIL
// =========================================================================
async function savePartnerComplianceData(partnerId, partnerName) {
  const rawNik = document.getElementById('pmNikInput')?.value.trim() || '';
  const vehType = document.getElementById('pmVehTypeInput')?.value || null;
  const simExp = document.getElementById('pmSimExpInput')?.value || null;
  const stnkExp = document.getElementById('pmStnkExpInput')?.value || null;

  const updates = {};
  if (rawNik) {
    const check = validateIndonesianNik(rawNik);
    if (!check.valid) return showDopenAlert('NIK Tidak Valid', check.error);
    updates.nik_number = check.nik;
    updates.nik_verified = true;
  }
  if (vehType) updates.vehicle_type = vehType;
  if (document.getElementById('pmSimExpInput')) updates.sim_expiry_date = simExp || null;
  if (document.getElementById('pmStnkExpInput')) updates.stnk_expiry_date = stnkExp || null;

  const { error } = await window.sb.from('profiles').update(updates).eq('id', partnerId);
  if (error) {
    if (error.message && (error.message.includes('idx_profiles_unique_nik') || error.code === '23505')) {
      return showDopenAlert('NIK Terdeteksi Duplikat!', 'NIK 16 digit ini sudah terdaftar pada akun mitra lain (kunci anti-duplikat & anti-blacklist Dopen).');
    }
    return showDopenAlert('Gagal Simpan', error.message);
  }

  await logAdminActivity('UPDATE_PARTNER_COMPLIANCE', partnerName, `NIK: ${rawNik ? maskNikPrivacy(rawNik) : '-'} • SIM: ${simExp || '-'} • STNK: ${stnkExp || '-'}`);
  showDopenToast(`Data NIK & kepatuhan ${partnerName} berhasil diverifikasi!`);
  renderAdminPartnersTab();
  openPartnerDetailModal(partnerId, 'docs');
}

async function savePartnerBankAccount(partnerId, partnerName, targetStatus) {
  const bankName = document.getElementById('pmBankName')?.value || '';
  const accNum = (document.getElementById('pmBankAccNum')?.value || '').replace(/\s+/g, '');
  const accHolder = (document.getElementById('pmBankHolder')?.value || '').trim();
  const fileEl = document.getElementById('pmBankPhotoInput');
  const btn = document.getElementById('btnSavePartnerBank');

  if (targetStatus === 'verified' && (!bankName || accNum.length < 6 || !accHolder)) {
    return showDopenToast('Lengkapi Nama Bank, Nomor Rekening, dan Nama Pemilik Rekening!', 'error');
  }

  if (btn) { btn.disabled = true; btn.innerText = 'Menyimpan...'; }
  try {
    const updates = {
      bank_name: bankName,
      bank_account_number: accNum,
      bank_account_holder: accHolder,
      bank_verification_status: targetStatus
    };
    if (fileEl && fileEl.files[0]) {
      updates.bank_book_photo_url = await compressProductImage(fileEl.files[0], 600);
    }

    const { error } = await window.sb.from('profiles').update(updates).eq('id', partnerId);
    if (error) return showDopenAlert('Gagal Simpan Rekening', error.message);

    await logAdminActivity('VERIFY_PARTNER_BANK', partnerName, `${bankName} (${accNum}) a.n. ${accHolder} → ${targetStatus.toUpperCase()}`);
    showDopenToast(targetStatus === 'verified' ? `Rekening ${bankName} milik ${partnerName} TERVERIFIKASI!` : 'Rekening mitra ditolak.');
    renderAdminPartnersTab();
    openPartnerDetailModal(partnerId, 'bank');
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = '✓ Simpan & Verifikasi'; }
  }
}

async function issuePartnerDopenKit(partnerId, partnerName, mode, totalPrice, paidNow, itemsDesc) {
  const labelMode = mode === 'dp' ? `DP ${moneyFmt(paidNow)} + Cicilan 30 Hari` : `Lunas ${moneyFmt(totalPrice)}`;
  const ok = await showDopenConfirm(
    'Serahkan Dopen Kit ke Mitra?',
    `Konfirmasi serah-terima (${itemsDesc}) kepada ${partnerName} dengan skema ${labelMode}?`,
    'Ya, Serahkan Kit',
    'Batal'
  );
  if (!ok) return;

  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + 30);

  const { error } = await window.sb.from('profiles').update({
    dopen_kit_issued: true,
    kit_total_price: totalPrice,
    kit_dp_paid: paidNow,
    kit_paid_amount: paidNow,
    kit_due_date: mode === 'dp' ? dueDate.toISOString().slice(0, 10) : null,
    kit_items_handed_over: itemsDesc
  }).eq('id', partnerId);

  if (error) return showDopenAlert('Gagal Catat Dopen Kit', error.message);
  await logAdminActivity('TOGGLE_DOPEN_KIT', partnerName, `Kit diserahkan (${labelMode}) • Isi: ${itemsDesc}`);
  showDopenToast(`Dopen Kit diserahkan ke ${partnerName}!`);
  renderAdminPartnersTab();
  openPartnerDetailModal(partnerId, 'kit');
}

async function recordPartnerKitPayment(partnerId, partnerName) {
  const payAmt = Math.max(0, Number(document.getElementById('pmKitPayInput')?.value) || 0);
  if (payAmt <= 0) return showDopenToast('Masukkan nominal pembayaran cicilan yang valid!', 'error');

  const { data: p } = await window.sb.from('profiles').select('kit_total_price, kit_paid_amount').eq('id', partnerId).single();
  if (!p) return;

  const total = Number(p.kit_total_price) || 0;
  const nextPaid = Math.min(total, (Number(p.kit_paid_amount) || 0) + payAmt);
  const isLunas = nextPaid >= total;

  const { error } = await window.sb.from('profiles').update({
    kit_paid_amount: nextPaid,
    kit_due_date: isLunas ? null : undefined
  }).eq('id', partnerId);

  if (error) return showDopenAlert('Gagal Catat Cicilan', error.message);
  await logAdminActivity('KIT_INSTALLMENT_PAID', partnerName, `Bayar cicilan kit di posko ${moneyFmt(payAmt)} (Total terbayar: ${moneyFmt(nextPaid)} / ${moneyFmt(total)})`);
  showDopenToast(isLunas ? `Cicilan Dopen Kit ${partnerName} LUNAS!` : `Cicilan ${moneyFmt(payAmt)} tercatat!`);
  renderAdminPartnersTab();
  openPartnerDetailModal(partnerId, 'kit');
}

async function updateCarBrandingStatus(partnerId, partnerName, enableBranding, verifyDays = 30) {
  const fileEl = document.getElementById('pmBrandPhotoInput');
  const btn = document.getElementById('btnSaveCarBrand');

  if (!enableBranding) {
    const ok = await showDopenConfirm('Cabut Status Mitra Branding?', `Komisi ${partnerName} akan dikembalikan ke tarif mobil standar (polosan). Lanjutkan?`, 'Ya, Cabut', 'Batal');
    if (!ok) return;
  }

  if (btn) { btn.disabled = true; btn.innerText = 'Memproses...'; }
  try {
    const nextCheck = new Date();
    nextCheck.setDate(nextCheck.getDate() + (Number(verifyDays) || 30));

    const updates = {
      is_car_branded: enableBranding,
      car_branding_verified_at: enableBranding ? new Date().toISOString() : null,
      car_branding_next_check_at: enableBranding ? nextCheck.toISOString().slice(0, 10) : null
    };

    if (enableBranding && fileEl && fileEl.files[0]) {
      updates.car_branding_photo_url = await compressProductImage(fileEl.files[0], 650);
    }

    const { error } = await window.sb.from('profiles').update(updates).eq('id', partnerId);
    if (error) return showDopenAlert('Gagal Update Branding', error.message);

    await logAdminActivity('UPDATE_CAR_BRANDING', partnerName, enableBranding ? `Mitra Branding AKTIF (cek ulang ${updates.car_branding_next_check_at})` : 'Status Mitra Branding dicabut (kembali ke tarif standar)');
    showDopenToast(enableBranding ? `Status Mitra Branding ${partnerName} AKTIF!` : `Status Branding ${partnerName} dicabut.`);
    renderAdminPartnersTab();
    openPartnerDetailModal(partnerId, 'kit');
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = 'Aktifkan Mitra Branding'; }
  }
}

// =========================================================================
// 5. ALUR REKENING KERJA DOPEN (AJUKAN -> TERUSKAN -> RILIS QR)
// =========================================================================
async function submitPartnerWorkStatement() {
  const st = window.DOPEN_STATE;
  const months = Number(document.getElementById('wsPeriodMonths')?.value) || 3;
  const purpose = (document.getElementById('wsPurposeInput')?.value || '').trim() || 'Referensi Bank / Koperasi';

  const endDate = new Date();
  const startDate = new Date();
  startDate.setMonth(startDate.getMonth() - months);

  const { error } = await window.sb.from('work_statement_requests').insert([{
    partner_id: st.user.id,
    partner_role: st.profile?.role || 'driver',
    zone_id: st.activeZone?.id || st.allZones?.[0]?.id || null,
    period_start: startDate.toISOString().slice(0, 10),
    period_end: endDate.toISOString().slice(0, 10),
    purpose,
    status: 'pending_city',
    snapshot_partner_name: st.profile?.full_name || 'Mitra Dopen',
    snapshot_zone_name: st.activeZone?.zone_name || 'Kota Kupang'
  }]);

  if (error) return showDopenAlert('Gagal Mengajukan', error.message);
  showDopenToast('Pengajuan Rekening Kerja terkirim ke Admin Kota!');
  renderProfileTab();
}

async function updateWorkStatementStatus(reqId, nextStatus) {
  const { error } = await window.sb.from('work_statement_requests').update({ status: nextStatus }).eq('id', reqId);
  if (error) return showDopenAlert('Gagal', error.message);
  await logAdminActivity('UPDATE_WORK_STATEMENT', reqId, `Status Rekening Kerja diubah ke ${nextStatus}`);
  showDopenToast(nextStatus === 'pending_hq' ? 'Pengajuan diteruskan ke Super Admin Pusat!' : 'Pengajuan ditolak.');
  renderAdminPartnersTab();
}

async function releaseWorkStatementWithQr(reqId) {
  const { data: req } = await window.sb.from('work_statement_requests').select('*').eq('id', reqId).single();
  if (!req) return;

  let q = window.sb.from('orders')
    .select('created_at, gross_fare, platform_fee, food_subtotal, final_fare')
    .eq('status', 'completed')
    .gte('created_at', `${req.period_start}T00:00:00`)
    .lte('created_at', `${req.period_end}T23:59:59`);

  if (req.partner_role === 'driver') q = q.eq('driver_id', req.partner_id);
  const { data: ords } = await q;
  const list = ords || [];

  const totalTrips = list.length;
  const activeDays = new Set(list.map(o => (o.created_at || '').slice(0, 10))).size;
  const grossIncome = list.reduce((s, o) => s + (Number(o.gross_fare) || Number(o.final_fare) || 0), 0);
  const netIncome = list.reduce((s, o) => s + Math.max(0, (Number(o.gross_fare) || Number(o.final_fare) || 0) - (Number(o.platform_fee) || 0)), 0);

  const ym = new Date().toISOString().slice(0, 7).replace('-', '');
  const rnd = Math.floor(1000 + Math.random() * 9000);
  const docCode = `DPN-RK-${ym}-${rnd}`;

  const { error } = await window.sb.from('work_statement_requests').update({
    status: 'approved',
    document_code: docCode,
    snapshot_total_trips: totalTrips,
    snapshot_active_days: activeDays,
    snapshot_gross_income: grossIncome,
    snapshot_net_income: netIncome,
    hq_reviewed_at: new Date().toISOString()
  }).eq('id', reqId);

  if (error) return showDopenAlert('Gagal Rilis', error.message);
  await logAdminActivity('RELEASE_WORK_STATEMENT', docCode, `Rekening Kerja resmi dirilis untuk ${req.snapshot_partner_name}`);
  showDopenToast(`Rekening Kerja ${docCode} resmi dirilis & siap cetak!`);
  renderAdminPartnersTab();
}
