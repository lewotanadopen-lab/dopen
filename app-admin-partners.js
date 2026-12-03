// app-admin-partners.js - Manajemen Data Mitra (Verifikasi Berkas Driver & UMKM, Rekening Kerja QR, Direktori & Detail Mitra)
let partnerSearchQuery = '';
let partnerRoleFilter = 'all'; // 'all' | 'driver' | 'merchant'
let cachedPartnersList = [];
let cachedMerchantsMap = {};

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
      window.sb.from('service_zones').select('id, zone_name')
    ]);

    const zoneMap = Object.fromEntries((zones || []).map(z => [z.id, z.zone_name]));
    cachedMerchantsMap = Object.fromEntries((merchants || []).map(m => [m.owner_id, m]));
    cachedPartnersList = profiles || [];

    // Antrean Verifikasi Berkas Baru
    const pendingDrivers = cachedPartnersList.filter(p => p.role === 'driver' && p.driver_verification_status === 'pending');
    const pendingMerchants = (merchants || []).filter(m => m.verification_status === 'pending' && (isSuper || !myZoneId || m.zone_id === myZoneId));
    const totalPendingVerif = pendingDrivers.length + pendingMerchants.length;

    // Antrean Rekening Kerja
    const wsList = wsRequests || [];

    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}

      <div class="bg-gradient-to-r from-[#051E4A] to-[#1264D8] text-white rounded-3xl p-4 mb-4 border-2 border-amber-400 shadow-md flex flex-wrap justify-between items-center gap-2 animate-dopen-card">
        <div>
          <div class="text-[10px] font-black uppercase tracking-widest text-amber-300">Pusat Kemitraan Dopen</div>
          <h3 class="text-lg font-black">Verifikasi Berkas, Rekening Kerja & Data Mitra</h3>
          <div class="text-[11px] text-blue-200 mt-0.5">Total Mitra Terdaftar: <strong>${cachedPartnersList.length}</strong> • Menunggu Verifikasi Berkas: <strong class="text-amber-300">${totalPendingVerif}</strong></div>
        </div>
      </div>

      <!-- 1. ANTREAN VERIFIKASI BERKAS DRIVER & UMKM -->
      <div class="bg-white border-2 ${totalPendingVerif > 0 ? 'border-amber-400' : 'border-slate-200'} rounded-3xl p-4 mb-4 shadow-sm animate-dopen-card">
        <div class="flex justify-between items-center mb-3">
          <div>
            <div class="text-xs font-black text-dopen">Antrean Verifikasi Berkas Mitra Baru (${totalPendingVerif})</div>
            <div class="text-[10px] text-slate-500">Periksa foto KTP, SIM, STNK, Kendaraan, atau Foto Lapak sebelum mengaktifkan akun</div>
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
                    <span class="px-2 py-0.5 rounded bg-dopen text-white font-black text-[9px] uppercase">MITRA DRIVER</span>
                    <div class="font-black text-sm text-slate-900 mt-1">${d.full_name}</div>
                    <div class="text-[10px] text-slate-600 font-bold">${d.phone || '-'} • ${d.plate_number || '-'} (${d.vehicle_brand || '-'})</div>
                  </div>
                  <button onclick="openPartnerDetailModal('${d.id}')" class="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-dopen font-extrabold text-[10px]">Perbesar</button>
                </div>
                <div class="grid grid-cols-4 gap-1.5">
                  ${d.ktp_url ? `<img src="${d.ktp_url}" onclick="showDopenAlert('Foto KTP - ${d.full_name.replace(/'/g, '')}', '<img src=\\'${d.ktp_url}\\' class=\\'w-full rounded-xl\\' />')" class="w-full h-14 object-cover rounded-lg border border-amber-300 cursor-pointer" title="KTP" />` : ''}
                  ${d.sim_url ? `<img src="${d.sim_url}" onclick="showDopenAlert('Foto SIM - ${d.full_name.replace(/'/g, '')}', '<img src=\\'${d.sim_url}\\' class=\\'w-full rounded-xl\\' />')" class="w-full h-14 object-cover rounded-lg border border-amber-300 cursor-pointer" title="SIM" />` : ''}
                  ${d.stnk_url ? `<img src="${d.stnk_url}" onclick="showDopenAlert('Foto STNK - ${d.full_name.replace(/'/g, '')}', '<img src=\\'${d.stnk_url}\\' class=\\'w-full rounded-xl\\' />')" class="w-full h-14 object-cover rounded-lg border border-amber-300 cursor-pointer" title="STNK" />` : ''}
                  ${d.vehicle_photo_url ? `<img src="${d.vehicle_photo_url}" onclick="showDopenAlert('Foto Kendaraan - ${d.full_name.replace(/'/g, '')}', '<img src=\\'${d.vehicle_photo_url}\\' class=\\'w-full rounded-xl\\' />')" class="w-full h-14 object-cover rounded-lg border border-amber-300 cursor-pointer" title="Kendaraan" />` : ''}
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
                  ${m.ktp_url ? `<img src="${m.ktp_url}" onclick="showDopenAlert('Foto KTP - ${m.shop_name.replace(/'/g, '')}', '<img src=\\'${m.ktp_url}\\' class=\\'w-full rounded-xl\\' />')" class="w-full h-20 object-cover rounded-lg border border-amber-300 cursor-pointer" title="KTP Pemilik" />` : ''}
                  ${m.shop_photo_url ? `<img src="${m.shop_photo_url}" onclick="showDopenAlert('Foto Lapak - ${m.shop_name.replace(/'/g, '')}', '<img src=\\'${m.shop_photo_url}\\' class=\\'w-full rounded-xl\\' />')" class="w-full h-20 object-cover rounded-lg border border-amber-300 cursor-pointer" title="Foto Lapak" />` : ''}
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

      <!-- 3. DIREKTORI SELURUH MITRA -->
      <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 shadow-sm animate-dopen-card">
        <div class="flex flex-wrap justify-between items-center gap-2 mb-3">
          <div class="text-xs font-black text-slate-800">Direktori Mitra Driver & UMKM</div>
          <div class="flex gap-1.5">
            <button onclick="partnerRoleFilter='all'; renderFilteredPartnersDirectory();" class="px-2.5 py-1 rounded-lg text-[10px] font-extrabold ${partnerRoleFilter === 'all' ? 'bg-dopen text-white' : 'bg-slate-100 text-slate-600'}">Semua</button>
            <button onclick="partnerRoleFilter='driver'; renderFilteredPartnersDirectory();" class="px-2.5 py-1 rounded-lg text-[10px] font-extrabold ${partnerRoleFilter === 'driver' ? 'bg-dopen text-white' : 'bg-slate-100 text-slate-600'}">Driver</button>
            <button onclick="partnerRoleFilter='merchant'; renderFilteredPartnersDirectory();" class="px-2.5 py-1 rounded-lg text-[10px] font-extrabold ${partnerRoleFilter === 'merchant' ? 'bg-dopen text-white' : 'bg-slate-100 text-slate-600'}">UMKM</button>
          </div>
        </div>

        <input type="text" value="${partnerSearchQuery}" oninput="partnerSearchQuery=this.value; renderFilteredPartnersDirectory();" placeholder="Cari nama mitra, nomor HP, atau plat nomor..." class="dopen-input mb-3" />
        <div id="partnersDirectoryList" class="grid grid-cols-1 md:grid-cols-2 gap-2.5"></div>
      </div>
    `;

    renderFilteredPartnersDirectory();
  } finally {
    if (typeof setDopenLoading === 'function') setDopenLoading(false);
  }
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

    return `
      <div onclick="openPartnerDetailModal('${p.id}')" class="p-3 bg-slate-50 hover:bg-blue-50/50 border border-slate-200 hover:border-amber-400 rounded-2xl flex justify-between items-center gap-2 cursor-pointer transition text-xs">
        <div class="min-w-0">
          <div class="font-extrabold text-slate-900 truncate">${isDrv ? p.full_name : (shop?.shop_name || p.full_name)}</div>
          <div class="text-[10px] text-slate-500 truncate">${isDrv ? `Driver • ${p.plate_number || 'Belum isi plat'}` : `UMKM • ${p.full_name}`} • ${p.phone || '-'}</div>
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
// 3. MODAL DETAIL MITRA (BERKAS, DOPEN KIT & STATUS)
// =========================================================================
async function openPartnerDetailModal(partnerId) {
  const modal = document.getElementById('partnerDetailModal');
  const box = document.getElementById('partnerDetailModalContent');
  if (!modal || !box) return;

  const { data: p } = await window.sb.from('profiles').select('*').eq('id', partnerId).single();
  if (!p) return;
  const shop = p.role === 'merchant' ? cachedMerchantsMap[p.id] : null;

  modal.classList.remove('hidden');
  box.innerHTML = `
    <div class="flex justify-between items-start gap-2 border-b border-slate-200 pb-3 mb-3">
      <div>
        <span class="px-2 py-0.5 rounded bg-dopen text-white font-black text-[9px] uppercase">${p.role}</span>
        <h3 class="text-base font-black text-slate-900 mt-1">${p.full_name}</h3>
        <div class="text-xs text-slate-500">${p.phone || '-'} • Saldo: <strong class="text-dopen">Rp ${(Number(p.wallet_balance) || 0).toLocaleString('id-ID')}</strong></div>
      </div>
      <button onclick="document.getElementById('partnerDetailModal').classList.add('hidden')" class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 font-black text-slate-700">✕</button>
    </div>

    ${p.role === 'driver' ? `
      <div class="grid grid-cols-2 gap-2 text-xs mb-3 bg-slate-50 p-3 rounded-2xl border border-slate-200">
        <div><span class="text-[10px] text-slate-400 font-bold">Armada</span><div class="font-extrabold">${p.vehicle_brand || '-'} (${p.plate_number || '-'})</div></div>
        <div><span class="text-[10px] text-slate-400 font-bold">Performa</span><div class="font-extrabold">${p.total_trips || 0} Trip • ★ ${Number(p.avg_rating || 5).toFixed(1)}</div></div>
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
        ${p.ktp_url ? `<div><div class="text-[9px] font-bold text-slate-500 mb-0.5">KTP</div><img src="${p.ktp_url}" class="w-full h-24 object-cover rounded-xl border" /></div>` : ''}
        ${p.sim_url ? `<div><div class="text-[9px] font-bold text-slate-500 mb-0.5">SIM</div><img src="${p.sim_url}" class="w-full h-24 object-cover rounded-xl border" /></div>` : ''}
        ${p.stnk_url ? `<div><div class="text-[9px] font-bold text-slate-500 mb-0.5">STNK</div><img src="${p.stnk_url}" class="w-full h-24 object-cover rounded-xl border" /></div>` : ''}
        ${p.vehicle_photo_url ? `<div><div class="text-[9px] font-bold text-slate-500 mb-0.5">Kendaraan</div><img src="${p.vehicle_photo_url}" class="w-full h-24 object-cover rounded-xl border" /></div>` : ''}
      </div>
      <div class="flex flex-wrap gap-2">
        <button onclick="verifyDriverAccount('${p.id}', 'verified', '${(p.full_name || '').replace(/'/g, '')}'); document.getElementById('partnerDetailModal').classList.add('hidden');" class="flex-1 bg-emerald-600 text-white font-extrabold py-2.5 rounded-xl text-xs">✓ Setujui / Aktifkan</button>
        <button onclick="verifyDriverAccount('${p.id}', 'rejected', '${(p.full_name || '').replace(/'/g, '')}'); document.getElementById('partnerDetailModal').classList.add('hidden');" class="flex-1 bg-red-50 text-red-700 border border-red-300 font-extrabold py-2.5 rounded-xl text-xs">✕ Tolak / Bekukan</button>
      </div>
    ` : shop ? `
      <div class="text-xs bg-slate-50 p-3 rounded-2xl border border-slate-200 mb-3">
        <div class="font-extrabold text-slate-900">${shop.shop_name} (${shop.category || 'UMKM'})</div>
        <div class="text-slate-600 mt-0.5">${shop.address || '-'} • Jam Buka: ${shop.open_hours || '-'}</div>
      </div>
      <div class="grid grid-cols-2 gap-2 mb-4">
        ${shop.ktp_url ? `<div><div class="text-[9px] font-bold text-slate-500 mb-0.5">KTP Pemilik</div><img src="${shop.ktp_url}" class="w-full h-28 object-cover rounded-xl border" /></div>` : ''}
        ${shop.shop_photo_url ? `<div><div class="text-[9px] font-bold text-slate-500 mb-0.5">Foto Depan Lapak</div><img src="${shop.shop_photo_url}" class="w-full h-28 object-cover rounded-xl border" /></div>` : ''}
      </div>
      <div class="flex flex-wrap gap-2">
        <button onclick="verifyMerchantAccount('${shop.id}', 'verified', '${(shop.shop_name || '').replace(/'/g, '')}'); document.getElementById('partnerDetailModal').classList.add('hidden');" class="flex-1 bg-emerald-600 text-white font-extrabold py-2.5 rounded-xl text-xs">✓ Setujui Lapak</button>
        <button onclick="verifyMerchantAccount('${shop.id}', 'rejected', '${(shop.shop_name || '').replace(/'/g, '')}'); document.getElementById('partnerDetailModal').classList.add('hidden');" class="flex-1 bg-red-50 text-red-700 border border-red-300 font-extrabold py-2.5 rounded-xl text-xs">✕ Tolak / Bekukan</button>
      </div>
    ` : '<p class="text-xs text-slate-400">Data lapak belum dilengkapi.</p>'}
  `;
}

// =========================================================================
// 4. ALUR REKENING KERJA DOPEN (AJUKAN -> TERUSKAN -> RILIS QR)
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

  // Hitung rekap transaksi aktual pada periode tersebut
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
