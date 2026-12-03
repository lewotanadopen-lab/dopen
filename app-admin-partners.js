// app-admin-partners.js - Modul Khusus Data Mitra, Detail Mitra (Berkas, Sanksi, Reward) & Rekening Kerja Dopen
let partnerSearchQuery = '';
let partnerFilterMode = 'all'; // 'all' | 'driver' | 'merchant' | 'no_kit' | 'suspended'

function closePartnerDetailModal() {
  const modal = document.getElementById('partnerDetailModal');
  if (modal) modal.classList.add('hidden');
}

async function openPartnerDetailModal(partnerId) {
  const modal = document.getElementById('partnerDetailModal');
  const content = document.getElementById('partnerDetailModalContent');
  if (!modal || !content) return;

  modal.classList.remove('hidden');
  content.innerHTML = `<div class="py-10 text-center text-xs font-bold text-slate-400">Memuat data lengkap mitra...</div>`;

  const [{ data: p }, { data: sanctions }, { data: orders }, { data: shop }] = await Promise.all([
    window.sb.from('profiles').select('*').eq('id', partnerId).single(),
    window.sb.from('partner_sanctions').select('*').eq('partner_id', partnerId).order('created_at', { ascending: false }),
    window.sb.from('orders').select('gross_fare, driver_net_income, food_subtotal, status').or(`driver_id.eq.${partnerId}`).eq('status', 'completed'),
    window.sb.from('merchants').select('*').eq('owner_id', partnerId).maybeSingle()
  ]);

  if (!p) {
    content.innerHTML = `<div class="p-4 text-center text-xs text-slate-500">Data mitra tidak ditemukan.</div>`;
    return;
  }

  const checklist = (p.doc_checklist && typeof p.doc_checklist === 'object')
    ? p.doc_checklist
    : { ktp: false, sim: false, stnk: false, foto_armada: false };
  const totalNet = (orders || []).reduce((s, o) => s + (Number(o.driver_net_income) || 0), 0);
  const sancList = sanctions || [];
  const activeSancCount = sancList.filter(s => s.status === 'active').length;
  const avatarSrc = p.avatar_url || 'icon-dopen.png?v=2';
  const roleLabel = p.role === 'merchant' ? 'Mitra UMKM' : 'Mitra Driver';

  content.innerHTML = `
    <div class="flex justify-between items-start gap-3 pb-3 mb-4 border-b border-slate-200">
      <div class="flex items-center gap-3">
        <img src="${avatarSrc}" class="w-14 h-14 rounded-2xl object-cover border-2 border-amber-400 bg-slate-100 shrink-0" />
        <div>
          <div class="flex flex-wrap items-center gap-1.5">
            <h3 class="text-base font-black text-slate-900">${p.full_name}</h3>
            <span class="px-2 py-0.5 rounded-md bg-blue-100 text-dopen text-[10px] font-black">${roleLabel}</span>
            ${p.is_suspended ? `<span class="px-2 py-0.5 rounded-md bg-red-100 text-red-700 text-[10px] font-black">DIBLOKIR</span>` : ''}
          </div>
          <div class="text-xs text-slate-500 mt-0.5">WA: <strong>${p.phone || '-'}</strong> • Rating: <strong class="text-amber-700">★ ${Number(p.avg_rating || 5).toFixed(1)}</strong></div>
          ${shop ? `<div class="text-[11px] font-bold text-dopen mt-0.5">Toko: ${shop.shop_name} (${shop.category})</div>` : ''}
        </div>
      </div>
      <button onclick="closePartnerDetailModal()" class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-black text-sm">✕</button>
    </div>

    <div class="grid grid-cols-3 gap-2.5 mb-4 text-center">
      <div class="bg-blue-50 border border-blue-200 rounded-2xl p-2.5">
        <div class="text-[10px] text-slate-500 font-bold">Total Order</div>
        <div class="text-base font-black text-dopen">${Math.max(Number(p.total_trips) || 0, (orders || []).length)}</div>
      </div>
      <div class="bg-emerald-50 border border-emerald-200 rounded-2xl p-2.5">
        <div class="text-[10px] text-slate-500 font-bold">Pendapatan Tercatat</div>
        <div class="text-sm font-black text-emerald-700 mt-0.5">${moneyFmt(totalNet)}</div>
      </div>
      <div class="bg-amber-50 border border-amber-300 rounded-2xl p-2.5">
        <div class="text-[10px] text-amber-800 font-bold">Sanksi Aktif</div>
        <div class="text-base font-black text-amber-900">${activeSancCount}</div>
      </div>
    </div>

    <!-- CHECKLIST BERKAS FISIK POSKO -->
    <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 mb-4 text-xs space-y-2.5">
      <div class="flex justify-between items-center">
        <span class="font-black text-slate-800">Checklist Verifikasi Berkas Fisik di Posko</span>
        <button onclick="savePartnerDocChecklist('${p.id}')" class="px-3 py-1 rounded-lg bg-dopen text-white font-extrabold text-[10px] border border-amber-400">Simpan Berkas</button>
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <label class="flex items-center gap-1.5 bg-white p-2 rounded-xl border border-slate-200 font-bold cursor-pointer">
          <input id="chkDocKtp" type="checkbox" ${checklist.ktp ? 'checked' : ''} class="accent-blue-600" /><span>KTP Asli</span>
        </label>
        <label class="flex items-center gap-1.5 bg-white p-2 rounded-xl border border-slate-200 font-bold cursor-pointer">
          <input id="chkDocSim" type="checkbox" ${checklist.sim ? 'checked' : ''} class="accent-blue-600" /><span>SIM Aktif</span>
        </label>
        <label class="flex items-center gap-1.5 bg-white p-2 rounded-xl border border-slate-200 font-bold cursor-pointer">
          <input id="chkDocStnk" type="checkbox" ${checklist.stnk ? 'checked' : ''} class="accent-blue-600" /><span>STNK</span>
        </label>
        <label class="flex items-center gap-1.5 bg-white p-2 rounded-xl border border-slate-200 font-bold cursor-pointer">
          <input id="chkDocArmada" type="checkbox" ${checklist.foto_armada ? 'checked' : ''} class="accent-blue-600" /><span>Foto Armada</span>
        </label>
      </div>
    </div>

    <!-- USULAN REWARD KE SUPER ADMIN -->
    <div class="bg-blue-50/70 border-2 border-amber-300 rounded-2xl p-3.5 mb-4 text-xs space-y-2">
      <div class="font-black text-dopen">Usulkan Reward / Apresiasi Mitra ke Pusat</div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <input id="rewardTitleInput" type="text" placeholder="cth: Bonus Mitra Terbaik Bulan Ini" class="dopen-input sm:col-span-2" />
        <input id="rewardAmountInput" type="number" placeholder="Nominal Rp (opsional)" class="dopen-input" />
      </div>
      <button onclick="submitPartnerRewardProposal('${p.id}', '${(p.full_name || '').replace(/'/g, '')}')" class="w-full bg-dopen text-white font-extrabold py-2 rounded-xl border border-amber-400">Kirim Usulan Reward ke Super Admin</button>
    </div>

    <!-- CATATAN SANKSI & PERINGATAN -->
    <div class="bg-white border-2 border-slate-200 rounded-2xl p-3.5 text-xs space-y-2.5">
      <div class="font-black text-slate-800">Riwayat & Catatan Sanksi Mitra (${sancList.length})</div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <select id="sanctionTypeSelect" class="dopen-input">
          <option value="peringatan">Surat Peringatan</option>
          <option value="skorsing">Skorsing Sementara</option>
          <option value="blokir">Blokir Akun</option>
        </select>
        <input id="sanctionReasonInput" type="text" placeholder="Alasan sanksi / pelanggaran..." class="dopen-input sm:col-span-2" />
      </div>
      <button onclick="issuePartnerSanction('${p.id}', '${(p.full_name || '').replace(/'/g, '')}')" class="w-full bg-slate-800 hover:bg-slate-900 text-amber-300 font-extrabold py-2 rounded-xl">Catat Sanksi / Peringatan</button>

      <div class="space-y-1.5 pt-2 border-t border-slate-100">
        ${sancList.map(s => `
          <div class="p-2.5 rounded-xl border ${s.status === 'active' ? 'bg-amber-50 border-amber-300' : 'bg-slate-50 border-slate-200'} flex justify-between items-center gap-2">
            <div>
              <span class="px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${s.status === 'active' ? 'bg-red-600 text-white' : 'bg-slate-200 text-slate-600'}">${s.sanction_type}</span>
              <span class="font-bold text-slate-800 ml-1">${s.reason}</span>
              <div class="text-[10px] text-slate-500 mt-0.5">${new Date(s.created_at).toLocaleDateString('id-ID')} • Status: ${s.status === 'active' ? 'Aktif' : 'Selesai'}</div>
            </div>
            ${s.status === 'active' ? `<button onclick="resolvePartnerSanction('${s.id}', '${p.id}')" class="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-extrabold text-[10px] shrink-0">Selesai</button>` : ''}
          </div>
        `).join('') || '<p class="text-[11px] text-slate-400 text-center py-2">Bersih — belum ada catatan sanksi.</p>'}
      </div>
    </div>
  `;
}

async function savePartnerDocChecklist(partnerId) {
  const checklist = {
    ktp: Boolean(document.getElementById('chkDocKtp')?.checked),
    sim: Boolean(document.getElementById('chkDocSim')?.checked),
    stnk: Boolean(document.getElementById('chkDocStnk')?.checked),
    foto_armada: Boolean(document.getElementById('chkDocArmada')?.checked)
  };
  await window.sb.from('profiles').update({ doc_checklist: checklist }).eq('id', partnerId);
  await logAdminActivity('UPDATE_DOC_CHECKLIST', `Partner ${partnerId.slice(0, 6)}`, JSON.stringify(checklist));
  showDopenToast('Checklist berkas fisik mitra tersimpan!');
}

async function submitPartnerRewardProposal(partnerId, partnerName) {
  const st = window.DOPEN_STATE;
  const titleText = document.getElementById('rewardTitleInput')?.value.trim();
  const amount = Number(document.getElementById('rewardAmountInput')?.value) || 0;
  if (!titleText) return showDopenToast('Isi judul / jenis reward terlebih dahulu!', 'error');

  await window.sb.from('approval_requests').insert([{
    requester_id: st.user.id,
    zone_id: st.profile?.assigned_zone_id || st.activeZone?.id || null,
    request_type: 'partner_reward',
    title: `Usul Reward: ${partnerName} (${titleText})`,
    payload: { partner_id: partnerId, partner_name: partnerName, reward_title: titleText, amount },
    status: 'pending'
  }]);

  await logAdminActivity('PROPOSE_REWARD', partnerName, `${titleText} (${moneyFmt(amount)})`);
  showDopenToast('Usulan reward berhasil dikirim ke Super Admin!');
  closePartnerDetailModal();
}

async function issuePartnerSanction(partnerId, partnerName) {
  const st = window.DOPEN_STATE;
  const sType = document.getElementById('sanctionTypeSelect')?.value || 'peringatan';
  const reason = document.getElementById('sanctionReasonInput')?.value.trim();
  if (!reason) return showDopenToast('Isi alasan sanksi atau peringatan!', 'error');

  await window.sb.from('partner_sanctions').insert([{
    partner_id: partnerId,
    zone_id: st.profile?.assigned_zone_id || st.activeZone?.id || null,
    issued_by: st.user.id,
    sanction_type: sType,
    reason,
    status: 'active'
  }]);

  if (sType === 'blokir' || sType === 'skorsing') {
    await window.sb.from('profiles').update({
      is_suspended: true,
      suspension_reason: `[${sType.toUpperCase()}] ${reason}`
    }).eq('id', partnerId);
  }

  await logAdminActivity('ISSUE_SANCTION', partnerName, `${sType.toUpperCase()}: ${reason}`);
  showDopenToast('Catatan sanksi berhasil disimpan.');
  openPartnerDetailModal(partnerId);
}

async function resolvePartnerSanction(sanctionId, partnerId) {
  await window.sb.from('partner_sanctions').update({ status: 'resolved' }).eq('id', sanctionId);
  await logAdminActivity('RESOLVE_SANCTION', `Sanction ${sanctionId.slice(0, 6)}`, 'Sanksi ditandai selesai');
  showDopenToast('Status sanksi ditandai selesai.');
  openPartnerDetailModal(partnerId);
}

async function renderAdminPartnersTab() {
  toggleCustomerMapPicker(false);
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');
  const isSuper = isSuperAdmin();
  const myZoneId = st.profile?.assigned_zone_id;

  if (typeof setDopenLoading === 'function') setDopenLoading(true);
  try {
    const [
      { data: zones },
      { data: partners },
      { data: shops },
      { data: completedOrders },
      { data: workStatements }
    ] = await Promise.all([
      window.sb.from('service_zones').select('id, zone_name'),
      window.sb.from('profiles').select('*').in('role', ['driver', 'merchant']).order('total_trips', { ascending: false }),
      window.sb.from('merchants').select('*').order('created_at', { ascending: false }),
      window.sb.from('orders').select('driver_id, merchant_id, gross_fare, driver_net_income, food_subtotal, zone_id').eq('status', 'completed'),
      window.sb.from('work_statement_requests').select('*, partner:profiles!partner_id(full_name, phone, avg_rating), zone:service_zones!zone_id(zone_name)').order('created_at', { ascending: false }).limit(50)
    ]);

    const zoneMap = Object.fromEntries((zones || []).map(z => [z.id, z.zone_name]));
    const shopByOwner = Object.fromEntries((shops || []).map(s => [s.owner_id, s]));

    let filteredPartners = (!isSuper && myZoneId)
      ? (partners || []).filter(p => !p.assigned_zone_id || p.assigned_zone_id === myZoneId)
      : (partners || []);

    if (partnerFilterMode === 'driver') filteredPartners = filteredPartners.filter(p => p.role === 'driver');
    else if (partnerFilterMode === 'merchant') filteredPartners = filteredPartners.filter(p => p.role === 'merchant');
    else if (partnerFilterMode === 'no_kit') filteredPartners = filteredPartners.filter(p => p.role === 'driver' && !p.dopen_kit_issued);
    else if (partnerFilterMode === 'suspended') filteredPartners = filteredPartners.filter(p => Boolean(p.is_suspended));

    if (partnerSearchQuery.trim()) {
      const q = partnerSearchQuery.toLowerCase();
      filteredPartners = filteredPartners.filter(p =>
        (p.full_name || '').toLowerCase().includes(q) ||
        (p.phone || '').toLowerCase().includes(q) ||
        (shopByOwner[p.id]?.shop_name || '').toLowerCase().includes(q)
      );
    }

    const filteredWs = (!isSuper && myZoneId)
      ? (workStatements || []).filter(w => !w.zone_id || w.zone_id === myZoneId)
      : (workStatements || []);

    const drvIncomeMap = {};
    (completedOrders || []).forEach(o => {
      if (o.driver_id) {
        if (!drvIncomeMap[o.driver_id]) drvIncomeMap[o.driver_id] = { trips: 0, net: 0 };
        drvIncomeMap[o.driver_id].trips += 1;
        drvIncomeMap[o.driver_id].net += Number(o.driver_net_income) || 0;
      }
    });

    const pendingCityWs = filteredWs.filter(w => w.status === 'pending_city');
    const pendingHqWs = filteredWs.filter(w => w.status === 'pending_hq');
    const approvedWs = filteredWs.filter(w => w.status === 'approved');

    const filterBtns = [
      { id: 'all', label: 'Semua Mitra' },
      { id: 'driver', label: 'Driver' },
      { id: 'merchant', label: 'UMKM' },
      { id: 'no_kit', label: 'Belum Kit' },
      { id: 'suspended', label: 'Diblokir' }
    ];

    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}

      <div class="bg-gradient-to-r from-[#051E4A] to-[#1264D8] text-white rounded-3xl p-4 mb-4 border-2 border-amber-400 shadow-md flex flex-wrap justify-between items-center gap-3 animate-dopen-card">
        <div>
          <div class="text-[10px] font-black uppercase tracking-widest text-amber-300">Database & Rekening Kerja Mitra</div>
          <h3 class="text-lg font-black">${isSuper ? 'Data Seluruh Mitra & Rilis Rekening Kerja' : `Data Mitra ${zoneMap[myZoneId] || 'Cabang'}`}</h3>
          <div class="text-[11px] text-blue-200 mt-0.5">Total Terdaftar: <strong>${(partners || []).length}</strong> • Rekening Kerja Rilis: <strong>${approvedWs.length}</strong></div>
        </div>
        <button onclick="exportPartnersPerformanceCSV()" class="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-900 font-black text-xs shadow shrink-0">
          Unduh Rekap Kinerja (CSV)
        </button>
      </div>

      <!-- ANTREAN REKENING KERJA DOPEN -->
      <div class="bg-white border-2 border-amber-400 rounded-3xl p-4 mb-5 space-y-3 shadow-sm animate-dopen-card">
        <div class="flex justify-between items-center">
          <div>
            <div class="font-black text-sm text-dopen">Pengajuan Rekening Kerja Dopen (Bank / Koperasi)</div>
            <div class="text-[11px] text-slate-500">Alur: Mitra Ajukan → Verifikasi Admin Kota → Rilis & QR Validasi Admin Pusat</div>
          </div>
          <span class="px-2.5 py-1 rounded-xl bg-amber-100 text-amber-900 font-black text-[10px]">
            ${isSuper ? `${pendingHqWs.length} Siap Rilis Pusat` : `${pendingCityWs.length} Menunggu Kota`}
          </span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          ${filteredWs.map(w => {
            const statusBadge = w.status === 'approved'
              ? '<span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-black text-[9px]">✓ RILIS & QR AKTIF</span>'
              : w.status === 'pending_hq'
                ? '<span class="px-2 py-0.5 rounded bg-blue-100 text-dopen font-black text-[9px]">MENUNGGU PUSAT</span>'
                : w.status === 'rejected'
                  ? '<span class="px-2 py-0.5 rounded bg-slate-200 text-slate-600 font-black text-[9px]">DITOLAK</span>'
                  : '<span class="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-black text-[9px]">MENUNGGU KOTA</span>';

            let actionBtns = '';
            if (!isSuper && w.status === 'pending_city') {
              actionBtns = `
                <div class="grid grid-cols-2 gap-2 pt-1.5">
                  <button onclick="cityReviewWorkStatement('${w.id}', 'rejected')" class="bg-slate-200 text-slate-800 font-bold py-2 rounded-xl text-[11px]">Tolak</button>
                  <button onclick="cityReviewWorkStatement('${w.id}', 'pending_hq')" class="bg-dopen text-white font-extrabold py-2 rounded-xl border border-amber-400 text-[11px]">Teruskan ke Pusat →</button>
                </div>
              `;
            } else if (isSuper && (w.status === 'pending_hq' || w.status === 'pending_city')) {
              actionBtns = `
                <div class="grid grid-cols-2 gap-2 pt-1.5">
                  <button onclick="hqReleaseWorkStatement('${w.id}', 'rejected')" class="bg-slate-200 text-slate-800 font-bold py-2 rounded-xl text-[11px]">Tolak</button>
                  <button onclick="hqReleaseWorkStatement('${w.id}', 'approved')" class="bg-dopen text-white font-extrabold py-2 rounded-xl border border-amber-400 text-[11px]">Rilis & Terbitkan QR</button>
                </div>
              `;
            } else if (w.status === 'approved') {
              actionBtns = `
                <button onclick="printWorkStatementDocument('${w.id}')" class="w-full mt-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-2 rounded-xl text-[11px] shadow">
                  Cetak / Unduh PDF (${w.document_code})
                </button>
              `;
            }

            return `
              <div class="p-3.5 bg-slate-50 border-2 ${w.status === 'approved' ? 'border-emerald-300' : 'border-slate-200'} rounded-2xl text-xs space-y-1.5">
                <div class="flex justify-between items-start gap-2">
                  <div>
                    <div class="font-extrabold text-sm text-slate-900">${w.partner?.full_name || w.snapshot_partner_name || 'Mitra'}</div>
                    <div class="text-[10px] text-slate-500">${w.partner_role === 'merchant' ? 'Mitra UMKM' : 'Mitra Driver'} • ${w.zone?.zone_name || w.snapshot_zone_name || '-'}</div>
                  </div>
                  ${statusBadge}
                </div>
                <div class="text-[11px] text-slate-700"><strong>Periode:</strong> ${w.period_start} s.d. ${w.period_end}</div>
                <div class="text-[11px] text-slate-700"><strong>Keperluan:</strong> ${w.purpose}</div>
                ${w.status === 'approved' ? `<div class="text-[11px] font-bold text-emerald-700">Tercatat: ${w.snapshot_total_trips} trip • Bersih ${moneyFmt(w.snapshot_net_income)}</div>` : ''}
                ${actionBtns}
              </div>
            `;
          }).join('') || '<p class="text-xs text-slate-400 text-center py-4 col-span-full">Belum ada pengajuan Rekening Kerja dari mitra.</p>'}
        </div>
      </div>

      <!-- PENCARIAN & FILTER CEPAT MITRA -->
      <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 mb-4 space-y-3 shadow-sm">
        <div class="flex flex-wrap justify-between items-center gap-2">
          <div class="font-black text-sm text-slate-800">Direktori Mitra (${filteredPartners.length}) <span class="text-[11px] font-normal text-slate-400">• Klik kartu untuk detail, berkas, sanksi & reward</span></div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 items-center">
          <input type="text" value="${partnerSearchQuery}" oninput="partnerSearchQuery=this.value; renderAdminPartnersTab();" placeholder="Cari nama mitra, nomor HP, atau nama toko UMKM..." class="dopen-input" />
          <div class="flex flex-wrap gap-1.5">
            ${filterBtns.map(fb => `
              <button onclick="partnerFilterMode='${fb.id}'; renderAdminPartnersTab();" class="px-3 py-1.5 rounded-xl text-[11px] font-extrabold border transition ${partnerFilterMode === fb.id ? 'bg-dopen text-white border-amber-400 shadow-sm' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'}">${fb.label}</button>
            `).join('')}
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
          ${filteredPartners.map(d => {
            const isDriver = d.role === 'driver';
            const tier = isDriver ? getDriverTierBadge(d.total_trips, d.avg_rating) : null;
            const stat = drvIncomeMap[d.id] || { trips: 0, net: 0 };
            const shop = shopByOwner[d.id];
            return `
              <div onclick="openPartnerDetailModal('${d.id}')" class="p-3.5 bg-slate-50 hover:bg-blue-50/50 border-2 ${d.is_suspended ? 'border-red-300' : 'border-slate-200 hover:border-amber-400'} rounded-2xl text-xs space-y-2 transition cursor-pointer">
                <div class="flex justify-between items-start gap-2">
                  <div>
                    <div class="flex items-center gap-1.5">
                      <strong class="text-sm text-slate-900">${d.full_name}</strong>
                      <span class="px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${isDriver ? 'bg-blue-100 text-dopen' : 'bg-amber-100 text-amber-900'}">${isDriver ? 'Driver' : 'UMKM'}</span>
                      ${d.is_suspended ? `<span class="px-1.5 py-0.5 rounded text-[9px] font-black bg-red-600 text-white">BLOKIR</span>` : ''}
                    </div>
                    <div class="text-slate-500 mt-0.5">HP: ${d.phone || '-'} • ★ ${Number(d.avg_rating || 5).toFixed(1)} ${tier ? `(${tier.tierName})` : ''}</div>
                    ${shop ? `<div class="text-[10px] font-bold text-amber-700 mt-0.5">Toko: ${shop.shop_name} (${shop.category})</div>` : ''}
                    ${isDriver ? `<div class="text-[10px] text-emerald-700 font-bold mt-0.5">Trip: ${Math.max(Number(d.total_trips) || 0, stat.trips)} • Pendapatan: ${moneyFmt(stat.net)}</div>` : ''}
                  </div>
                  ${isDriver ? `<span class="px-2 py-1 rounded-lg text-[10px] font-extrabold shrink-0 ${d.dopen_kit_issued ? 'bg-blue-50 text-dopen border border-amber-400' : 'bg-slate-200 text-slate-600'}">${d.dopen_kit_issued ? 'KIT AKTIF' : 'BELUM KIT'}</span>` : ''}
                </div>
                <div class="flex justify-between items-center pt-1.5 border-t border-slate-200/80">
                  <span class="text-[10px] font-extrabold text-dopen">Lihat Detail, Berkas, Sanksi & Reward →</span>
                  ${isDriver ? `<button onclick="event.stopPropagation(); toggleDopenKit('${d.id}', ${d.dopen_kit_issued}, '${(d.full_name || '').replace(/'/g, '')}')" class="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-200 border border-slate-300 text-slate-800 font-bold text-[10px]">${d.dopen_kit_issued ? 'Nonaktifkan Kit' : 'Aktifkan Kit'}</button>` : ''}
                </div>
              </div>
            `;
          }).join('') || '<p class="text-xs text-slate-400 text-center py-6 col-span-full">Tidak ada mitra yang cocok dengan pencarian/filter.</p>'}
        </div>
      </div>
    `;
  } finally {
    if (typeof setDopenLoading === 'function') setDopenLoading(false);
  }
}

async function cityReviewWorkStatement(reqId, nextStatus) {
  const st = window.DOPEN_STATE;
  let rejNote = null;
  if (nextStatus === 'rejected') {
    rejNote = await showDopenPrompt('Alasan Penolakan Rekening Kerja', 'cth: Data identitas belum lengkap / masih ada sengketa...');
    if (rejNote === null) return;
  }

  await window.sb.from('work_statement_requests').update({
    status: nextStatus,
    city_reviewed_by: st.user.id,
    city_reviewed_at: new Date().toISOString(),
    rejection_note: rejNote
  }).eq('id', reqId);

  await logAdminActivity(
    nextStatus === 'pending_hq' ? 'FORWARD_WORK_STATEMENT' : 'REJECT_WORK_STATEMENT',
    `Req ${reqId.slice(0, 6)}`,
    nextStatus === 'pending_hq' ? 'Diteruskan ke Admin Pusat untuk rilis & QR Validasi' : `Ditolak: ${rejNote}`
  );
  showDopenToast(nextStatus === 'pending_hq' ? 'Pengajuan diteruskan ke Admin Pusat!' : 'Pengajuan ditolak.');
  renderAdminPartnersTab();
}

async function hqReleaseWorkStatement(reqId, decision) {
  const st = window.DOPEN_STATE;
  const { data: req } = await window.sb.from('work_statement_requests').select('*').eq('id', reqId).single();
  if (!req) return;

  if (decision === 'rejected') {
    const rejNote = await showDopenPrompt('Alasan Penolakan Pusat', 'cth: Periode transaksi belum mencukupi...');
    if (rejNote === null) return;
    await window.sb.from('work_statement_requests').update({
      status: 'rejected',
      hq_reviewed_by: st.user.id,
      hq_reviewed_at: new Date().toISOString(),
      rejection_note: rejNote
    }).eq('id', reqId);
    await logAdminActivity('HQ_REJECT_WORK_STATEMENT', `Req ${reqId.slice(0, 6)}`, `Ditolak: ${rejNote}`, req.zone_id);
    showDopenToast('Pengajuan Rekening Kerja ditolak.');
    return renderAdminPartnersTab();
  }

  const [{ data: partner }, { data: zone }] = await Promise.all([
    window.sb.from('profiles').select('full_name, avg_rating, role').eq('id', req.partner_id).single(),
    req.zone_id ? window.sb.from('service_zones').select('zone_name').eq('id', req.zone_id).single() : Promise.resolve({ data: null })
  ]);

  let ordQuery = window.sb
    .from('orders')
    .select('created_at, gross_fare, driver_net_income, food_subtotal')
    .eq('status', 'completed')
    .gte('created_at', `${req.period_start}T00:00:00`)
    .lte('created_at', `${req.period_end}T23:59:59`);

  if (req.partner_role === 'merchant') {
    const { data: shop } = await window.sb.from('merchants').select('id').eq('owner_id', req.partner_id).single();
    if (shop) ordQuery = ordQuery.eq('merchant_id', shop.id);
    else ordQuery = ordQuery.eq('driver_id', req.partner_id);
  } else {
    ordQuery = ordQuery.eq('driver_id', req.partner_id);
  }

  const { data: periodOrders } = await ordQuery;
  const rows = periodOrders || [];
  const totalTrips = rows.length;
  const grossIncome = rows.reduce((s, o) => s + (Number(req.partner_role === 'merchant' ? o.food_subtotal : o.gross_fare) || 0), 0);
  const netIncome = rows.reduce((s, o) => s + (Number(req.partner_role === 'merchant' ? o.food_subtotal : o.driver_net_income) || 0), 0);
  const activeDaysSet = new Set(rows.map(o => (o.created_at || '').slice(0, 10)).filter(Boolean));

  const ym = new Date().toISOString().slice(0, 7).replace('-', '');
  const rand4 = Math.floor(1000 + Math.random() * 9000);
  const docCode = `DPN-RK-${ym}-${rand4}`;

  await window.sb.from('work_statement_requests').update({
    status: 'approved',
    document_code: docCode,
    hq_reviewed_by: st.user.id,
    hq_reviewed_at: new Date().toISOString(),
    snapshot_partner_name: partner?.full_name || 'Mitra Dopen',
    snapshot_zone_name: zone?.zone_name || 'Wilayah Dopen',
    snapshot_total_trips: totalTrips,
    snapshot_gross_income: grossIncome,
    snapshot_net_income: netIncome,
    snapshot_avg_rating: Number(partner?.avg_rating || 5.0),
    snapshot_active_days: activeDaysSet.size
  }).eq('id', reqId);

  await logAdminActivity('HQ_RELEASE_WORK_STATEMENT', docCode, `Rilis Rekening Kerja ${partner?.full_name || ''} (${totalTrips} trip, ${moneyFmt(netIncome)})`, req.zone_id);
  showDopenToast(`Rekening Kerja ${docCode} resmi dirilis dengan QR Validasi!`);
  renderAdminPartnersTab();
}

async function exportPartnersPerformanceCSV() {
  const st = window.DOPEN_STATE;
  const isSuper = isSuperAdmin();
  const myZoneId = st.profile?.assigned_zone_id;

  const [{ data: drivers }, { data: completedOrders }] = await Promise.all([
    window.sb.from('profiles').select('id, full_name, phone, total_trips, avg_rating, wallet_balance, dopen_kit_issued, assigned_zone_id').eq('role', 'driver'),
    window.sb.from('orders').select('driver_id, gross_fare, driver_net_income').eq('status', 'completed')
  ]);

  const list = (!isSuper && myZoneId)
    ? (drivers || []).filter(d => !d.assigned_zone_id || d.assigned_zone_id === myZoneId)
    : (drivers || []);

  if (list.length === 0) return showDopenToast('Belum ada data mitra driver.', 'error');

  const statsMap = {};
  (completedOrders || []).forEach(o => {
    if (!o.driver_id) return;
    if (!statsMap[o.driver_id]) statsMap[o.driver_id] = { trips: 0, gross: 0, net: 0 };
    statsMap[o.driver_id].trips += 1;
    statsMap[o.driver_id].gross += Number(o.gross_fare) || 0;
    statsMap[o.driver_id].net += Number(o.driver_net_income) || 0;
  });

  const headers = ['Nama_Mitra', 'No_HP', 'Status_Kit', 'Rating', 'Total_Trip', 'Omzet_Bruto', 'Pendapatan_Bersih', 'Saldo_Deposit'];
  const rows = list.map(d => {
    const s = statsMap[d.id] || { trips: 0, gross: 0, net: 0 };
    return [
      `"${(d.full_name || '').replace(/"/g, '')}"`,
      `"${d.phone || '-'}"`,
      d.dopen_kit_issued ? 'AKTIF' : 'BELUM',
      Number(d.avg_rating || 5).toFixed(1),
      Math.max(Number(d.total_trips) || 0, s.trips),
      s.gross,
      s.net,
      Number(d.wallet_balance) || 0
    ];
  });

  const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
  const link = document.createElement('a');
  link.setAttribute('href', encodeURI(csvContent));
  link.setAttribute('download', `Rekap_Kinerja_Mitra_Dopen_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link); link.click(); document.body.removeChild(link);
  await logAdminActivity('EXPORT_PARTNERS_CSV', 'Data Kinerja Mitra', `Ekspor ${list.length} mitra driver`);
}

async function submitPartnerWorkStatement() {
  const st = window.DOPEN_STATE;
  const months = Number(document.getElementById('wsPeriodMonths')?.value) || 3;
  const purpose = document.getElementById('wsPurposeInput')?.value.trim();
  if (!purpose) return showDopenToast('Isi keperluan pengajuan (misal: Pengajuan KUR Bank / Koperasi)!', 'error');

  const end = new Date();
  const start = new Date();
  start.setMonth(start.getMonth() - months);

  const periodStart = start.toISOString().slice(0, 10);
  const periodEnd = end.toISOString().slice(0, 10);

  const { error } = await window.sb.from('work_statement_requests').insert([{
    partner_id: st.user.id,
    partner_role: st.profile?.role === 'merchant' ? 'merchant' : 'driver',
    zone_id: st.profile?.assigned_zone_id || st.activeZone?.id || null,
    period_start: periodStart,
    period_end: periodEnd,
    purpose,
    status: 'pending_city'
  }]);

  if (error) return showDopenAlert('Gagal Mengajukan', error.message);
  showDopenToast('Pengajuan Rekening Kerja dikirim ke Admin Kota!');
  renderProfileTab();
}
