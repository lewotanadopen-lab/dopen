// app-admin.js - Dashboard Elegan Super Admin & City Admin + Data Mitra Interaktif, Detail SOS, Profile Modern, Shift Handover, City Notice & 2FA
let adminOrderPeriod = 'monthly';
let adminAuditSubTab = 'orders';
let selectedChatZoneId = null;
let pendingMfaFactorId = null;
let partnerSearchQuery = '';
let partnerFilterMode = 'all'; // 'all' | 'driver' | 'merchant' | 'no_kit' | 'suspended'

const ALL_SERVICE_FLAGS = [
  { key: 'ojek_motor', label: 'Motor' },
  { key: 'mobil', label: 'Mobil' },
  { key: 'kurir_barang', label: 'Angkut Barang' },
  { key: 'dopen_food', label: 'UMKM' },
  { key: 'titip_belanja', label: 'Titip Belanja' },
  { key: 'isi_galon', label: 'Galon PP' },
  { key: 'air_tangki', label: 'Air Tangki' },
  { key: 'tambal_ban', label: 'Tambal Ban' },
  { key: 'laundry', label: 'Laundry' },
  { key: 'gunting_rambut', label: 'Gunting Rambut' }
];

const SERVICE_LABEL_MAP = {
  ojek_motor: 'Motor',
  mobil: 'Mobil',
  kurir_barang: 'Angkut Barang',
  dopen_food: 'UMKM',
  titip_belanja: 'Titip Belanja',
  isi_galon: 'Galon PP',
  air_tangki: 'Air Tangki',
  tambal_ban: 'Tambal Ban',
  laundry: 'Laundry',
  gunting_rambut: 'Gunting Rambut'
};

function moneyFmt(val) {
  return 'Rp ' + (Number(val) || 0).toLocaleString('id-ID');
}

function parseZoneServices(raw) {
  const defaults = {
    ojek_motor: true,
    mobil: true,
    kurir_barang: true,
    dopen_food: true,
    titip_belanja: true,
    isi_galon: true,
    air_tangki: false,
    tambal_ban: false,
    laundry: false,
    gunting_rambut: false
  };
  if (!raw || typeof raw !== 'object') return defaults;
  return { ...defaults, ...raw };
}

// =========================================================================
// MENU DATA MITRA INTERAKTIF + MODAL DETAIL MITRA (BERKAS, SANKSI, REWARD)
// =========================================================================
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

// =========================================================================
// MENU KHUSUS: CHAT INTERNAL PUSAT <-> ADMIN KOTA
// =========================================================================
async function renderAdminChatTab() {
  toggleCustomerMapPicker(false);
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');
  const isSuper = isSuperAdmin();

  const { data: zones } = await window.sb.from('service_zones').select('id, zone_name').eq('is_active', true).order('created_at', { ascending: true });
  const allZones = zones || [];

  if (isSuper) {
    if (!selectedChatZoneId && allZones.length > 0) selectedChatZoneId = allZones[0].id;
  } else {
    selectedChatZoneId = st.profile?.assigned_zone_id || allZones[0]?.id || null;
  }

  const activeZoneName = allZones.find(z => z.id === selectedChatZoneId)?.zone_name || 'Wilayah Cabang';

  let msgs = [];
  if (selectedChatZoneId) {
    const { data: msgRows } = await window.sb
      .from('admin_messages')
      .select('*, sender:profiles!sender_id(full_name, role)')
      .eq('zone_id', selectedChatZoneId)
      .order('created_at', { ascending: true })
      .limit(80);
    msgs = msgRows || [];
  }

  panel.innerHTML = `
    ${renderEmbeddedUserStrip()}
    <div class="bg-white border-2 border-amber-400 rounded-3xl overflow-hidden shadow-md animate-dopen-card">
      <div class="bg-gradient-to-r from-[#051E4A] to-[#1264D8] text-white p-4 flex flex-wrap justify-between items-center gap-2 border-b-2 border-amber-400">
        <div>
          <div class="text-[10px] font-black uppercase tracking-widest text-amber-300">Koordinasi Internal Terenkripsi</div>
          <h3 class="text-base font-black">${isSuper ? `Chat Cabang • ${activeZoneName}` : `Chat Resmi dengan Super Admin Pusat`}</h3>
        </div>
        ${isSuper ? `
          <select onchange="selectedChatZoneId=this.value; renderAdminChatTab();" class="px-3 py-1.5 rounded-xl bg-white text-slate-900 font-extrabold text-xs border-2 border-amber-400">
            ${allZones.map(z => `<option value="${z.id}" ${z.id === selectedChatZoneId ? 'selected' : ''}>${z.zone_name}</option>`).join('')}
          </select>
        ` : `<span class="px-2.5 py-1 rounded-xl bg-white/15 border border-amber-300 text-[10px] font-black text-amber-200">${activeZoneName}</span>`}
      </div>

      <div id="adminChatScrollBox" class="p-4 bg-slate-50 h-[420px] overflow-y-auto space-y-2.5">
        ${msgs.map(m => {
          const isMine = m.sender_id === st.user.id;
          const timeStr = new Date(m.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
          const dateStr = new Date(m.created_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
          return `
            <div class="flex ${isMine ? 'justify-end' : 'justify-start'}">
              <div class="max-w-[78%] rounded-2xl px-3.5 py-2.5 text-xs shadow-sm ${isMine ? 'bg-dopen text-white rounded-br-sm border border-amber-400' : 'bg-white text-slate-800 rounded-bl-sm border border-slate-200'}">
                <div class="text-[10px] font-black mb-0.5 ${isMine ? 'text-amber-300' : 'text-dopen'}">
                  ${m.sender?.full_name || (m.sender_role === 'super_admin' ? 'Super Admin' : 'Admin Kota')}
                </div>
                <div class="leading-relaxed whitespace-pre-wrap">${(m.message_text || '').replace(/</g, '&lt;')}</div>
                <div class="text-[9px] mt-1 text-right ${isMine ? 'text-blue-200' : 'text-slate-400'}">${dateStr} • ${timeStr}</div>
              </div>
            </div>
          `;
        }).join('') || `
          <div class="h-full flex flex-col items-center justify-center text-center text-slate-400 text-xs space-y-1">
            <div class="font-extrabold text-slate-500">Belum ada percakapan di ruang ${activeZoneName}</div>
            <div>Kirim laporan darurat, koordinasi setoran 1 pintu, atau eskalasi kasus di sini.</div>
          </div>
        `}
      </div>

      <div class="p-3 bg-white border-t border-slate-200 flex gap-2">
        <input id="adminChatInput" type="text" onkeydown="if(event.key==='Enter') sendAdminChatMessage();" placeholder="Ketik pesan koordinasi..." class="dopen-input flex-1" />
        <button onclick="sendAdminChatMessage()" class="px-5 py-2.5 bg-dopen hover:bg-blue-700 text-white font-extrabold rounded-xl border-2 border-amber-400 text-xs shadow shrink-0">Kirim</button>
      </div>
    </div>
  `;

  const scrollBox = document.getElementById('adminChatScrollBox');
  if (scrollBox) scrollBox.scrollTop = scrollBox.scrollHeight;
}

async function sendAdminChatMessage() {
  const st = window.DOPEN_STATE;
  const inp = document.getElementById('adminChatInput');
  const text = inp?.value.trim();
  if (!text || !selectedChatZoneId) return;

  inp.value = '';
  const { error } = await window.sb.from('admin_messages').insert([{
    zone_id: selectedChatZoneId,
    sender_id: st.user.id,
    sender_role: isSuperAdmin() ? 'super_admin' : 'city_admin',
    message_text: text
  }]);

  if (error) showDopenToast('Gagal mengirim pesan: ' + error.message, 'error');
  else renderAdminChatTab();
}

// =========================================================================
// MENU KHUSUS: PETA RADAR ADMIN
// =========================================================================
async function renderAdminRadarMapTab() {
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');
  const isSuper = isSuperAdmin();
  const myZoneId = st.profile?.assigned_zone_id;

  let drvQuery = window.sb.from('driver_locations').select('*').eq('is_online', true);
  let ordQuery = window.sb.from('orders').select('*').in('status', ['searching', 'accepted', 'arrived_pickup', 'on_trip', 'disputed']);
  if (!isSuper && myZoneId) {
    drvQuery = drvQuery.eq('zone_id', myZoneId);
    ordQuery = ordQuery.eq('zone_id', myZoneId);
  }

  const [{ data: onlineDrv }, { data: activeOrds }] = await Promise.all([drvQuery, ordQuery]);
  const sosList = (activeOrds || []).filter(o => o.sos_alert);

  panel.innerHTML = `
    ${renderEmbeddedUserStrip()}
    <div class="bg-white border-2 border-amber-400 rounded-2xl p-3.5 mb-3 space-y-2.5 text-xs shadow-sm animate-dopen-card">
      <div class="flex justify-between items-center">
        <span class="font-black text-sm text-dopen">Peta Radar Operasional</span>
        <button onclick="switchTab('home')" class="px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-[11px]">← Kembali ke Data</button>
      </div>
      <div class="grid grid-cols-3 gap-2 text-center pt-1">
        <div class="bg-blue-50 border border-blue-200 rounded-xl p-2">
          <div class="text-[10px] text-slate-500 font-bold">Driver Online</div>
          <div class="text-base font-black text-dopen">${(onlineDrv || []).length}</div>
        </div>
        <div class="bg-slate-50 border border-slate-200 rounded-xl p-2">
          <div class="text-[10px] text-slate-500 font-bold">Order Pantauan</div>
          <div class="text-base font-black text-slate-800">${(activeOrds || []).length}</div>
        </div>
        <div class="bg-amber-50 border border-amber-300 rounded-xl p-2">
          <div class="text-[10px] text-amber-800 font-bold">Sinyal SOS</div>
          <div class="text-base font-black text-amber-900">${sosList.length}</div>
        </div>
      </div>
    </div>

    ${sosList.length > 0 ? `
      <div class="bg-slate-900 text-amber-300 border-2 border-amber-400 rounded-2xl p-3 mb-3 text-xs space-y-1.5">
        <div class="font-black">TITIK SOS AKTIF</div>
        ${sosList.map(s => `
          <div class="py-1 border-t border-slate-700 flex justify-between items-center gap-2">
            <div><strong>${s.order_code}</strong> • ${s.incident_note || s.dropoff_address}</div>
            ${(s.incident_lat || s.pickup_lat) ? `<a href="https://maps.google.com/?q=${s.incident_lat || s.pickup_lat},${s.incident_lng || s.pickup_lng}" target="_blank" class="px-2 py-1 rounded bg-amber-400 text-slate-900 font-black text-[10px] shrink-0">Lokasi GPS</a>` : ''}
          </div>
        `).join('')}
      </div>
    ` : ''}

    <div class="space-y-2 text-xs">
      <div class="font-extrabold text-slate-700">Daftar Driver Aktif di Peta</div>
      ${(onlineDrv || []).map(d => `
        <div class="p-2.5 bg-white border border-slate-200 rounded-xl flex justify-between items-center">
          <div>
            <div class="font-extrabold text-slate-800">${d.plate_number || 'Armada Dopen'}</div>
            <div class="text-[10px] text-slate-500">${d.vehicle_brand || '-'} • (${Number(d.lat).toFixed(4)}, ${Number(d.lng).toFixed(4)})</div>
          </div>
          <span class="px-2 py-0.5 rounded bg-blue-50 text-dopen font-black text-[10px] border border-amber-300">ONLINE</span>
        </div>
      `).join('') || '<p class="text-xs text-slate-400 text-center py-4 bg-slate-50 rounded-xl">Belum ada driver online.</p>'}
    </div>
  `;

  toggleCustomerMapPicker(true, 'dropoff');
  if (st.activeZone?.center_lat && st.activeZone?.center_lng && window.dopenMap) {
    setTimeout(() => {
      window.dopenMap.setView([Number(st.activeZone.center_lat), Number(st.activeZone.center_lng)], 13);
      loadOnlineDriversOnMap();
    }, 200);
  }
}

// =========================================================================
// 1. DASHBOARD ELEGAN: SUPER ADMIN & CITY ADMIN (GRAFIK + DETAIL SOS)
// =========================================================================
async function resolveOrderSosAlert(orderId, orderCode) {
  const st = window.DOPEN_STATE;
  await window.sb.from('orders').update({
    sos_resolved: true,
    sos_resolved_by: st.user.id,
    sos_resolved_at: new Date().toISOString()
  }).eq('id', orderId);
  await logAdminActivity('RESOLVE_SOS', orderCode, 'Laporan SOS / Pelanggaran ditandai selesai ditangani');
  showDopenToast(`Laporan SOS ${orderCode} ditandai selesai ditangani.`);
  renderAdminHome();
}

async function renderAdminHome() {
  toggleCustomerMapPicker(false);
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');
  if (typeof setDopenLoading === 'function') setDopenLoading(true);

  try {
    const isSuper = isSuperAdmin();
    const myZoneId = st.profile?.assigned_zone_id;

    const [
      { data: zones },
      { data: orders },
      { data: profiles },
      { data: onlineDrivers },
      { data: logs },
      { data: pendingApprovals },
      { data: remittances },
      { data: approvedTopups }
    ] = await Promise.all([
      window.sb.from('service_zones').select('*').order('created_at', { ascending: true }),
      window.sb.from('orders').select('*').order('created_at', { ascending: false }),
      window.sb.from('profiles').select('id, full_name, role, total_trips, avg_rating, assigned_zone_id, dopen_kit_issued, wallet_balance, is_on_shift'),
      window.sb.from('driver_locations').select('*').eq('is_online', true),
      window.sb.from('admin_logs').select('*').order('created_at', { ascending: false }).limit(200),
      window.sb.from('approval_requests').select('id').eq('status', 'pending'),
      window.sb.from('hq_cash_remittances').select('*'),
      window.sb.from('withdrawals').select('amount, bank_info, request_type, status, driver_id').eq('request_type', 'topup').eq('status', 'approved')
    ]);

    const allZones = zones || [];
    const zoneMap = Object.fromEntries(allZones.map(z => [z.id, z.zone_name]));
    const allOrders = orders || [];
    const allProfiles = profiles || [];
    const allOnline = onlineDrivers || [];
    const allLogs = logs || [];
    const allRemit = remittances || [];

    if (!isSuper) {
      const myZone = allZones.find(z => z.id === myZoneId) || null;
      const cityName = myZone ? myZone.zone_name : 'Kota Belum Ditugaskan';
      const cityOrders = myZoneId ? allOrders.filter(o => o.zone_id === myZoneId) : [];
      const cityOnline = myZoneId ? allOnline.filter(d => d.zone_id === myZoneId) : [];
      const waitingOrders = cityOrders.filter(o => o.status === 'searching');
      const todayStr = new Date().toISOString().slice(0, 10);
      const todayOrders = cityOrders.filter(o => (o.created_at || '').startsWith(todayStr));
      const completedCity = cityOrders.filter(o => o.status === 'completed');
      const cancelledCity = cityOrders.filter(o => o.status === 'cancelled');
      const successRate = cityOrders.length ? Math.round((completedCity.length / cityOrders.length) * 100) : 100;
      const cancelRate = cityOrders.length ? Math.round((cancelledCity.length / cityOrders.length) * 100) : 0;
      const cityOmzet = completedCity.reduce((s, o) => s + (Number(o.gross_fare) || 0), 0);
      const cityCommission = completedCity.reduce((s, o) => s + (Number(o.platform_fee) || 0), 0);
      const sosAndViolationsCity = cityOrders.filter(o => (o.sos_alert || o.status === 'disputed' || o.incident_type) && !o.sos_resolved);
      const pendingClaimsCity = cityOrders.filter(o => o.incident_status === 'pending_review');
      const maxSlots = Number(myZone?.max_online_drivers) || 50;
      const fairNow = myZone ? isFairDispatchActive(myZone) : false;

      const last7Days = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const key = d.toISOString().slice(0, 10);
        const dayLabel = d.toLocaleDateString('id-ID', { weekday: 'short' });
        const cnt = cityOrders.filter(o => (o.created_at || '').startsWith(key)).length;
        last7Days.push({ key, dayLabel, count: cnt });
      }
      const max7DayCount = Math.max(1, ...last7Days.map(x => x.count));

      const svcCountMap = {};
      cityOrders.forEach(o => {
        const k = o.service_type || 'ojek_motor';
        svcCountMap[k] = (svcCountMap[k] || 0) + 1;
      });
      const svcBreakdown = Object.entries(svcCountMap)
        .map(([key, count]) => ({
          key,
          label: SERVICE_LABEL_MAP[key] || key,
          count,
          pct: cityOrders.length ? Math.round((count / cityOrders.length) * 100) : 0
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);

      const poskoTopupsTotal = (approvedTopups || [])
        .filter(t => (t.bank_info || '').toLowerCase().includes('posko'))
        .reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const cityRemitList = allRemit.filter(r => r.zone_id === myZoneId);
      const remittedTotal = cityRemitList
        .filter(r => r.status === 'received_hq' || r.status === 'pending_hq')
        .reduce((s, r) => s + (Number(r.amount) || 0), 0);
      const cashOnHandPosko = Math.max(0, poskoTopupsTotal - remittedTotal);

      const cityDriverOrderCounts = {};
      completedCity.forEach(o => {
        if (o.driver_id) cityDriverOrderCounts[o.driver_id] = (cityDriverOrderCounts[o.driver_id] || 0) + 1;
      });
      const onlineIdSet = new Set(cityOnline.map(d => d.driver_id));
      const topCityDrivers = allProfiles
        .filter(p => p.role === 'driver')
        .map(d => ({
          ...d,
          cityTrips: cityDriverOrderCounts[d.id] || Number(d.total_trips) || 0,
          isOnlineNow: onlineIdSet.has(d.id)
        }))
        .sort((a, b) => b.cityTrips - a.cityTrips)
        .slice(0, 5);

      panel.innerHTML = `
        ${renderEmbeddedUserStrip()}

        <div class="bg-gradient-to-br from-[#04183B] via-[#0B3E8C] to-[#1264D8] text-white rounded-3xl p-5 mb-4 border-2 border-amber-400 shadow-xl animate-dopen-card">
          <div class="flex flex-wrap justify-between items-start gap-3 mb-4">
            <div>
              <div class="flex items-center gap-2">
                <span class="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-900 text-[9px] font-black uppercase">EXECUTIVE CABANG</span>
                <span class="px-2.5 py-0.5 rounded-full ${fairNow ? 'bg-amber-300/20 text-amber-200 border border-amber-300/50' : 'bg-white/15 text-blue-100'} text-[9px] font-black">${fairNow ? '⚖ AUTO-DISPATCH ADIL' : '📡 RADAR NORMAL'}</span>
              </div>
              <h3 class="text-2xl font-black mt-1.5 tracking-tight">${cityName}</h3>
              <p class="text-[11px] text-blue-200 mt-0.5">Plafon Persetujuan Harian: <strong class="text-amber-200">${moneyFmt(myZone?.daily_admin_approval_cap ?? 500000)}</strong></p>
            </div>
            <div class="flex flex-col items-end gap-2">
              <div class="text-right">
                <div class="text-[10px] text-amber-200 font-semibold">Armada Online</div>
                <div class="text-2xl font-black text-amber-300 leading-none">${cityOnline.length} <span class="text-xs text-blue-200 font-bold">/ ${maxSlots}</span></div>
              </div>
              <div class="flex gap-1.5">
                <button onclick="switchTab('partners')" class="px-3 py-1.5 rounded-xl bg-amber-400 text-slate-900 font-black text-[10px] shadow">Data Mitra</button>
                <button onclick="switchTab('admin_chat')" class="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/30 font-extrabold text-[10px]">Chat Pusat</button>
              </div>
            </div>
          </div>

          <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 pt-3.5 border-t border-white/15">
            <div class="bg-white/10 backdrop-blur-sm rounded-2xl p-3">
              <div class="text-[10px] text-blue-200 font-semibold">Order Hari Ini</div>
              <div class="text-xl font-black mt-0.5">${todayOrders.length}</div>
              <div class="text-[10px] text-amber-200">Menunggu: ${waitingOrders.length}</div>
            </div>
            <div class="bg-white/10 backdrop-blur-sm rounded-2xl p-3">
              <div class="text-[10px] text-blue-200 font-semibold">Omzet Bruto Kota</div>
              <div class="text-lg font-black mt-0.5 truncate">${moneyFmt(cityOmzet)}</div>
              <div class="text-[10px] text-emerald-300">${completedCity.length} order selesai</div>
            </div>
            <div class="bg-white/10 backdrop-blur-sm rounded-2xl p-3">
              <div class="text-[10px] text-blue-200 font-semibold">Kontribusi Komisi</div>
              <div class="text-lg font-black text-amber-300 mt-0.5 truncate">${moneyFmt(cityCommission)}</div>
              <div class="text-[10px] text-blue-200">Tarif ${myZone?.commission_pct ?? 15}%</div>
            </div>
            <div class="bg-white/10 backdrop-blur-sm rounded-2xl p-3">
              <div class="text-[10px] text-blue-200 font-semibold">Rasio Penyelesaian</div>
              <div class="text-xl font-black text-emerald-300 mt-0.5">${successRate}%</div>
              <div class="text-[10px] ${cancelRate > 20 ? 'text-amber-300' : 'text-blue-200'}">Batal: ${cancelRate}%</div>
            </div>
          </div>
        </div>

        <!-- PANEL DETAIL LAPORAN SOS & PELANGGARAN KOTA -->
        <div class="bg-white border-2 ${sosAndViolationsCity.length > 0 ? 'border-red-400' : 'border-emerald-300'} rounded-3xl p-4 mb-4 shadow-sm animate-dopen-card">
          <div class="flex justify-between items-center mb-2.5">
            <div class="font-black text-xs ${sosAndViolationsCity.length > 0 ? 'text-red-700' : 'text-emerald-800'}">
              ${DOPEN_ICONS.shield} Laporan SOS & Pelanggaran Wilayah ${cityName} (${sosAndViolationsCity.length})
            </div>
            <span class="px-2 py-0.5 rounded-lg text-[10px] font-black ${sosAndViolationsCity.length > 0 ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-800'}">
              ${sosAndViolationsCity.length > 0 ? 'PERLU TINDAKAN' : 'AMAN'}
            </span>
          </div>
          ${sosAndViolationsCity.length > 0 ? `
            <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              ${sosAndViolationsCity.map(s => `
                <div class="p-3 bg-slate-900 text-white border-2 border-amber-400 rounded-2xl text-xs space-y-2">
                  <div class="flex justify-between items-start gap-2">
                    <div>
                      <span class="px-2 py-0.5 rounded bg-red-600 text-white font-black text-[9px] uppercase">${(s.incident_type || 'SOS DARURAT').replace('_', ' ')}</span>
                      <div class="font-black text-amber-300 mt-1">${s.order_code} • ${new Date(s.created_at).toLocaleString('id-ID')}</div>
                    </div>
                    ${(s.incident_lat || s.pickup_lat) ? `<a href="https://maps.google.com/?q=${s.incident_lat || s.pickup_lat},${s.incident_lng || s.pickup_lng}" target="_blank" class="px-2.5 py-1 rounded-lg bg-amber-400 text-slate-900 font-black text-[10px] shrink-0">Buka GPS</a>` : ''}
                  </div>
                  <div class="text-blue-100 leading-relaxed">${s.incident_note || `Laporan darurat pada rute ${s.pickup_address} → ${s.dropoff_address}`}</div>
                  ${s.incident_photo_url ? `<img src="${s.incident_photo_url}" class="w-full max-h-32 object-cover rounded-xl border border-amber-400/50" />` : ''}
                  <button onclick="resolveOrderSosAlert('${s.id}', '${s.order_code}')" class="w-full bg-emerald-500 hover:bg-emerald-600 text-slate-900 font-black py-2 rounded-xl text-[11px]">✓ Tandai Sudah Ditangani</button>
                </div>
              `).join('')}
            </div>
          ` : `<p class="text-xs text-emerald-700 font-semibold">Tidak ada laporan SOS darurat atau pelanggaran aktif di wilayah ${cityName}.</p>`}
        </div>

        ${pendingClaimsCity.length > 0 ? `
          <button onclick="switchTab('wallet')" class="w-full bg-amber-50 hover:bg-amber-100 border-2 border-amber-400 rounded-2xl p-3 mb-4 flex justify-between items-center text-left transition shadow-sm animate-dopen-card">
            <div>
              <div class="text-xs font-black text-amber-900">Klaim Insiden Menunggu Validasi (${pendingClaimsCity.length})</div>
              <div class="text-[10px] text-amber-800 font-semibold">Ada klaim order fiktif atau ban bocor/kerusakan motor di kota ini</div>
            </div>
            <span class="px-2.5 py-1 rounded-xl bg-dopen text-white text-[10px] font-black shrink-0">Validasi →</span>
          </button>
        ` : ''}

        <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-4 animate-dopen-card">
          <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 shadow-sm">
            <div class="flex justify-between items-center mb-3">
              <div>
                <div class="text-xs font-black text-slate-800">Grafik Tren Order 7 Hari Terakhir</div>
                <div class="text-[10px] text-slate-500">Total aktivitas transaksi harian ${cityName}</div>
              </div>
              <span class="px-2 py-0.5 rounded-lg bg-blue-50 text-dopen font-black text-[10px]">7 HARI</span>
            </div>
            <div class="flex items-end justify-between gap-2 h-36 pt-4 px-1 border-b border-slate-100">
              ${last7Days.map(d => {
                const heightPct = Math.max(10, Math.round((d.count / max7DayCount) * 100));
                return `
                  <div class="flex-1 flex flex-col items-center justify-end h-full gap-1">
                    <span class="text-[10px] font-black text-dopen">${d.count}</span>
                    <div class="w-full max-w-[34px] rounded-t-xl bg-gradient-to-t from-[#1264D8] to-[#38BDF8] border border-amber-300/70 transition-all" style="height:${heightPct}%"></div>
                    <span class="text-[10px] font-bold text-slate-500 pb-1">${d.dayLabel}</span>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 shadow-sm flex flex-col justify-between">
            <div class="flex justify-between items-center mb-3">
              <div>
                <div class="text-xs font-black text-slate-800">Infografis Proporsi Layanan Kota</div>
                <div class="text-[10px] text-slate-500">Distribusi minat layanan pelanggan di ${cityName}</div>
              </div>
              <span class="px-2 py-0.5 rounded-lg bg-amber-50 text-amber-800 font-black text-[10px]">${cityOrders.length} TOTAL</span>
            </div>
            <div class="space-y-2.5">
              ${svcBreakdown.map(sv => `
                <div>
                  <div class="flex justify-between text-[11px] font-bold mb-1">
                    <span class="text-slate-700">${sv.label}</span>
                    <span class="text-dopen font-black">${sv.count} order (${sv.pct}%)</span>
                  </div>
                  <div class="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div class="h-full bg-gradient-to-r from-[#1264D8] to-[#F59E0B] rounded-full" style="width:${Math.max(8, sv.pct)}%"></div>
                  </div>
                </div>
              `).join('') || '<p class="text-xs text-slate-400 text-center py-6">Belum ada transaksi tercatat untuk grafik layanan.</p>'}
            </div>
          </div>
        </div>

        <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-4 animate-dopen-card">
          <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 shadow-sm">
            <div class="flex justify-between items-center mb-3">
              <span class="text-xs font-black text-slate-800">Tabel Top 5 Mitra Driver Kota</span>
              <button onclick="switchTab('partners')" class="text-[10px] font-extrabold text-dopen underline">Buka Data Mitra →</button>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-left text-[11px]">
                <thead>
                  <tr class="text-slate-400 border-b border-slate-100">
                    <th class="pb-2 font-extrabold">Mitra</th>
                    <th class="pb-2 font-extrabold text-center">Trip</th>
                    <th class="pb-2 font-extrabold text-center">Rating</th>
                    <th class="pb-2 font-extrabold text-right">Status</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  ${topCityDrivers.map(d => `
                    <tr onclick="openPartnerDetailModal('${d.id}')" class="hover:bg-blue-50/50 cursor-pointer">
                      <td class="py-2 font-extrabold text-slate-800">${d.full_name}</td>
                      <td class="py-2 text-center font-black text-dopen">${d.cityTrips}</td>
                      <td class="py-2 text-center font-bold text-amber-700">★ ${Number(d.avg_rating || 5).toFixed(1)}</td>
                      <td class="py-2 text-right">
                        <span class="px-2 py-0.5 rounded-md text-[9px] font-black ${d.isOnlineNow ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}">${d.isOnlineNow ? 'ONLINE' : 'OFFLINE'}</span>
                      </td>
                    </tr>
                  `).join('') || '<tr><td colspan="4" class="py-4 text-center text-slate-400">Belum ada data driver.</td></tr>'}
                </tbody>
              </table>
            </div>
          </div>

          <div class="bg-blue-50/70 border-2 border-amber-400 rounded-3xl p-4 shadow-sm flex flex-col justify-between space-y-3">
            <div>
              <div class="text-xs font-black text-dopen">Rekap Kas Posko 1 Pintu (${cityName})</div>
              <div class="text-[10px] text-slate-600 mt-0.5">Ringkasan dana top-up tunai posko vs setoran ke rekening perusahaan</div>
            </div>
            <div class="grid grid-cols-3 gap-2 text-center">
              <div class="bg-white rounded-2xl p-2.5 border border-blue-200">
                <div class="text-[9px] text-slate-500 font-bold">Top-Up Posko</div>
                <div class="text-xs font-black text-slate-900 mt-0.5">${moneyFmt(poskoTopupsTotal)}</div>
              </div>
              <div class="bg-white rounded-2xl p-2.5 border border-emerald-200">
                <div class="text-[9px] text-slate-500 font-bold">Disetor Pusat</div>
                <div class="text-xs font-black text-emerald-700 mt-0.5">${moneyFmt(remittedTotal)}</div>
              </div>
              <div class="bg-amber-100/80 rounded-2xl p-2.5 border border-amber-400">
                <div class="text-[9px] text-amber-900 font-bold">Kas di Posko</div>
                <div class="text-xs font-black text-amber-900 mt-0.5">${moneyFmt(cashOnHandPosko)}</div>
              </div>
            </div>
            <button onclick="switchTab('wallet')" class="w-full bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400 text-xs shadow">
              Buka Menu Kas & Klaim →
            </button>
          </div>
        </div>

        ${myZone ? `
          <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 space-y-3 text-xs shadow-sm animate-dopen-card">
            <div class="font-black text-sm text-slate-800">Panel Kendali Operasional & Info Lokal ${cityName}</div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <div class="p-3 bg-blue-50/60 rounded-2xl border border-blue-200 space-y-1.5">
                <div class="font-extrabold text-dopen">Mode Distribusi Order</div>
                <select id="cityDispatchMode-${myZone.id}" class="dopen-input">
                  <option value="open_radar" ${myZone.dispatch_mode !== 'auto_fair' ? 'selected' : ''}>Mode Normal (Rebutan Radar)</option>
                  <option value="auto_fair" ${myZone.dispatch_mode === 'auto_fair' ? 'selected' : ''}>Auto-Dispatch Adil (Antrean & Jarak)</option>
                </select>
                <label class="flex items-center gap-2 font-bold text-slate-700 pt-1 cursor-pointer">
                  <input id="cityFairActive-${myZone.id}" type="checkbox" ${myZone.fair_dispatch_active ? 'checked' : ''} class="accent-blue-600" />
                  <span>Paksa Aktifkan Auto-Dispatch Adil Sekarang</span>
                </label>
              </div>

              <div class="p-3 bg-amber-50/70 rounded-2xl border border-amber-300 space-y-1.5">
                <div class="font-extrabold text-amber-900">Status Jam Rawan / Darurat Keamanan</div>
                <label class="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                  <input id="cityCurfewEnabled-${myZone.id}" type="checkbox" ${myZone.curfew_enabled ? 'checked' : ''} class="accent-amber-600" />
                  <span>Nonaktifkan Layanan (Darurat / Jam Rawan)</span>
                </label>
                <div class="grid grid-cols-2 gap-1.5">
                  <div><span class="text-[10px] text-slate-500">Mulai Jam (0-23)</span><input id="cityCurfewStart-${myZone.id}" type="number" min="0" max="23" value="${myZone.curfew_start_hour ?? 22}" class="dopen-input" /></div>
                  <div><span class="text-[10px] text-slate-500">Selesai Jam (0-23)</span><input id="cityCurfewEnd-${myZone.id}" type="number" min="0" max="23" value="${myZone.curfew_end_hour ?? 5}" class="dopen-input" /></div>
                </div>
              </div>
            </div>

            <div class="space-y-2">
              <input id="cityCurfewNotice-${myZone.id}" type="text" value="${(myZone.curfew_notice || '').replace(/"/g, '&quot;')}" placeholder="Pesan santun ke pelanggan & driver saat layanan nonaktif..." class="dopen-input" />
              <input id="cityLocalNotice-${myZone.id}" type="text" value="${(myZone.city_notice || '').replace(/"/g, '&quot;')}" placeholder="Pengumuman Lokal Kota (tampil di HP driver & pelanggan kota ini, kosongkan untuk hapus)..." class="dopen-input" />
            </div>
            <button onclick="saveCityOperationsControl('${myZone.id}', '${cityName}')" class="w-full bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">Simpan Pengaturan Operasional ${cityName}</button>
          </div>
        ` : ''}
      `;
      return;
    }

    // ---------------- TAMPILAN DATA EKSEKUTIF SUPER ADMIN ----------------
    const activeCitiesCount = allZones.filter(z => z.is_active).length;
    const totalDrivers = allProfiles.filter(p => p.role === 'driver').length;
    const totalCustomers = allProfiles.filter(p => p.role === 'customer').length;
    const cityAdmins = allProfiles.filter(p => p.role === 'city_admin');

    const now = new Date();
    const startDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startWeek = startDay - (6 * 86400000);
    const startMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    const ordersDaily = allOrders.filter(o => new Date(o.created_at).getTime() >= startDay);
    const ordersWeekly = allOrders.filter(o => new Date(o.created_at).getTime() >= startWeek);
    const ordersMonthly = allOrders.filter(o => new Date(o.created_at).getTime() >= startMonth);

    const periodOrders = adminOrderPeriod === 'daily' ? ordersDaily : (adminOrderPeriod === 'weekly' ? ordersWeekly : ordersMonthly);
    const completedAll = allOrders.filter(o => o.status === 'completed');
    const cancelledAll = allOrders.filter(o => o.status === 'cancelled');
    const cancelRatePct = allOrders.length ? ((cancelledAll.length / allOrders.length) * 100).toFixed(1) : '0.0';
    const totalPlatformRevenue = completedAll.reduce((s, o) => s + (Number(o.platform_fee) || 0), 0);
    const totalGrossOmzet = completedAll.reduce((s, o) => s + (Number(o.gross_fare) || 0), 0);
    const totalReceivedHq = allRemit.filter(r => r.status === 'received_hq').reduce((s, r) => s + (Number(r.amount) || 0), 0);

    const cityStats = allZones.map(z => {
      const zOrders = allOrders.filter(o => o.zone_id === z.id);
      const zComp = zOrders.filter(o => o.status === 'completed');
      const zOnline = allOnline.filter(d => d.zone_id === z.id).length;
      const rev = zComp.reduce((s, o) => s + (Number(o.platform_fee) || 0), 0);
      return {
        id: z.id,
        name: z.zone_name,
        txCount: zOrders.length,
        revenue: rev,
        onlineCount: zOnline,
        maxSlots: Number(z.max_online_drivers) || 50,
        fairActive: isFairDispatchActive(z),
        curfewActive: getZoneCurfewStatus(z).blocked
      };
    }).sort((a, b) => b.revenue - a.revenue || b.txCount - a.txCount);

    const maxCityRev = Math.max(1, ...cityStats.map(c => c.revenue));
    const topCity = cityStats[0] || { name: '-', txCount: 0, revenue: 0 };

    const driverCounts = {};
    completedAll.forEach(o => { if (o.driver_id) driverCounts[o.driver_id] = (driverCounts[o.driver_id] || 0) + 1; });
    let topDriver = null, topDriverTrips = 0;
    allProfiles.filter(p => p.role === 'driver').forEach(d => {
      const cnt = Math.max(Number(d.total_trips) || 0, driverCounts[d.id] || 0);
      if (cnt >= topDriverTrips) { topDriverTrips = cnt; topDriver = d; }
    });

    const adminPerf = cityAdmins.map(ca => {
      const myLogs = allLogs.filter(l => l.admin_id === ca.id);
      const lastAct = myLogs[0]?.created_at ? new Date(myLogs[0].created_at).toLocaleDateString('id-ID') : 'Belum ada aksi';
      return {
        id: ca.id,
        name: ca.full_name,
        city: zoneMap[ca.assigned_zone_id] || 'Belum Diplot',
        actions: myLogs.length,
        lastAct,
        isOnShift: Boolean(ca.is_on_shift)
      };
    }).sort((a, b) => b.actions - a.actions);

    const sosOrders = allOrders.filter(o => o.sos_alert && !o.sos_resolved && o.status !== 'completed' && o.status !== 'cancelled');
    const pendingClaimsCount = allOrders.filter(o => o.incident_status === 'pending_review').length;
    const pendingRemitCount = allRemit.filter(r => r.status === 'pending_hq').length;
    const pendingAppCount = (pendingApprovals || []).length + pendingClaimsCount + pendingRemitCount;

    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}

      ${sosOrders.length > 0 ? `
        <div class="bg-slate-900 text-amber-300 border-2 border-amber-400 p-3.5 rounded-2xl mb-4 text-xs animate-dopen-card shadow-lg">
          <div class="font-black mb-1">${DOPEN_ICONS.shield} PERINGATAN SOS GLOBAL (${sosOrders.length})</div>
          ${sosOrders.map(s => `
            <div class="py-1 border-t border-slate-700 flex justify-between items-center gap-2">
              <div><strong>${s.order_code}</strong> (${zoneMap[s.zone_id] || '-'}) • ${s.incident_note || s.dropoff_address}</div>
              <div class="flex gap-1.5 shrink-0">
                ${(s.incident_lat || s.pickup_lat) ? `<a href="https://maps.google.com/?q=${s.incident_lat || s.pickup_lat},${s.incident_lng || s.pickup_lng}" target="_blank" class="px-2 py-1 rounded bg-amber-400 text-slate-900 font-black text-[10px]">GPS</a>` : ''}
                <button onclick="resolveOrderSosAlert('${s.id}', '${s.order_code}')" class="px-2 py-1 rounded bg-emerald-500 text-slate-900 font-black text-[10px]">Selesai</button>
              </div>
            </div>
          `).join('')}
        </div>
      ` : ''}

      ${pendingAppCount > 0 ? `
        <button onclick="switchTab('wallet')" class="w-full bg-amber-50 hover:bg-amber-100 border-2 border-amber-400 rounded-2xl p-3.5 mb-4 flex justify-between items-center text-left transition shadow-sm animate-dopen-card">
          <div>
            <div class="text-xs font-black text-amber-900">Menunggu Persetujuan, Setoran Kas 1 Pintu & Validasi (${pendingAppCount})</div>
            <div class="text-[11px] text-amber-800 font-semibold">Ada usulan cabang, setoran kas cabang ke rekening pusat, atau klaim insiden</div>
          </div>
          <span class="px-3 py-1.5 rounded-xl bg-dopen text-white text-[11px] font-black shrink-0">Tinjau →</span>
        </button>
      ` : ''}

      <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-4 animate-dopen-card">
        <div class="bg-gradient-to-br from-[#051E4A] via-[#0B3E8C] to-[#1264D8] text-white rounded-3xl p-5 border-2 border-amber-400 shadow-xl flex flex-col justify-between">
          <div class="flex justify-between items-start">
            <div>
              <div class="text-[10px] font-extrabold text-amber-300 uppercase tracking-widest">Total Pendapatan Platform</div>
              <div class="text-3xl font-black mt-1 tracking-tight">${moneyFmt(totalPlatformRevenue)}</div>
              <div class="text-[11px] text-blue-200 mt-1">Omzet Bruto: <strong class="text-white">${moneyFmt(totalGrossOmzet)}</strong> • Kas 1 Pintu Diterima: <strong class="text-amber-200">${moneyFmt(totalReceivedHq)}</strong></div>
            </div>
            <span class="px-3 py-1 rounded-xl bg-white/15 border border-amber-300/60 text-[11px] font-black text-amber-200">${allOnline.length} Online</span>
          </div>

          <div class="grid grid-cols-3 gap-2.5 mt-4 pt-3.5 border-t border-white/15 text-center">
            <div class="bg-white/10 rounded-xl p-2.5"><div class="text-[10px] text-blue-100">Kota Aktif</div><div class="text-lg font-black text-amber-300">${activeCitiesCount}</div></div>
            <div class="bg-white/10 rounded-xl p-2.5"><div class="text-[10px] text-blue-100">Total Driver</div><div class="text-lg font-black">${totalDrivers}</div></div>
            <div class="bg-white/10 rounded-xl p-2.5"><div class="text-[10px] text-blue-100">Pelanggan</div><div class="text-lg font-black">${totalCustomers}</div></div>
          </div>
        </div>

        <div class="bg-white border-2 border-slate-200 rounded-3xl p-5 shadow-sm flex flex-col justify-between">
          <div class="flex justify-between items-center mb-3">
            <span class="text-sm font-black text-slate-800">Volume Order & Pembatalan</span>
            <div class="flex gap-1 bg-slate-100 p-1 rounded-xl">
              <button onclick="adminOrderPeriod='daily'; renderAdminHome();" class="px-2.5 py-1 rounded-lg text-[10px] font-extrabold ${adminOrderPeriod === 'daily' ? 'bg-dopen text-white' : 'text-slate-600'}">Harian</button>
              <button onclick="adminOrderPeriod='weekly'; renderAdminHome();" class="px-2.5 py-1 rounded-lg text-[10px] font-extrabold ${adminOrderPeriod === 'weekly' ? 'bg-dopen text-white' : 'text-slate-600'}">Mingguan</button>
              <button onclick="adminOrderPeriod='monthly'; renderAdminHome();" class="px-2.5 py-1 rounded-lg text-[10px] font-extrabold ${adminOrderPeriod === 'monthly' ? 'bg-dopen text-white' : 'text-slate-600'}">Bulanan</button>
            </div>
          </div>
          <div class="grid grid-cols-3 gap-2.5 text-center">
            <div class="bg-blue-50 border border-blue-200 rounded-2xl p-3">
              <div class="text-[10px] text-slate-500 font-bold">Total Order</div>
              <div class="text-xl font-black text-dopen mt-0.5">${periodOrders.length}</div>
            </div>
            <div class="bg-emerald-50 border border-emerald-200 rounded-2xl p-3">
              <div class="text-[10px] text-slate-500 font-bold">Selesai</div>
              <div class="text-xl font-black text-emerald-700 mt-0.5">${periodOrders.filter(o => o.status === 'completed').length}</div>
            </div>
            <div class="bg-amber-50 border border-amber-200 rounded-2xl p-3">
              <div class="text-[10px] text-slate-500 font-bold">Tingkat Batal</div>
              <div class="text-xl font-black text-amber-800 mt-0.5">${cancelRatePct}%</div>
            </div>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4 animate-dopen-card">
        <div class="bg-blue-50/80 border-2 border-amber-300 rounded-2xl p-4">
          <div class="text-[10px] font-extrabold text-amber-700 uppercase">Kota Transaksi Tertinggi</div>
          <div class="text-base font-black text-dopen truncate mt-1">${topCity.name}</div>
          <div class="text-xs font-bold text-slate-600 mt-0.5">${topCity.txCount} transaksi tercatat</div>
        </div>
        <div class="bg-blue-50/80 border-2 border-amber-300 rounded-2xl p-4">
          <div class="text-[10px] font-extrabold text-amber-700 uppercase">Driver Paling Aktif</div>
          <div class="text-base font-black text-dopen truncate mt-1">${topDriver ? topDriver.full_name : 'Belum ada'}</div>
          <div class="text-xs font-bold text-slate-600 mt-0.5">${topDriverTrips} trip selesai</div>
        </div>
      </div>

      <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 animate-dopen-card">
        <div class="bg-white border-2 border-slate-200 rounded-2xl p-4 shadow-sm">
          <div class="text-xs font-black text-slate-800 mb-3">Pendapatan & Keseimbangan per Kota</div>
          <div class="space-y-3">
            ${cityStats.map(c => {
              const widthPct = Math.max(6, Math.round((c.revenue / maxCityRev) * 100));
              return `
                <div>
                  <div class="flex justify-between text-xs font-bold mb-1">
                    <span class="text-slate-700">${c.name} <span class="text-slate-400 font-normal">(${c.txCount} order • ${c.onlineCount}/${c.maxSlots} driver)</span></span>
                    <span class="text-dopen font-black">${moneyFmt(c.revenue)}</span>
                  </div>
                  <div class="flex items-center gap-2 mb-1">
                    <span class="px-1.5 py-0.5 rounded text-[9px] font-black ${c.fairActive ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-600'}">${c.fairActive ? 'ADIL' : 'NORMAL'}</span>
                    ${c.curfewActive ? `<span class="px-1.5 py-0.5 rounded text-[9px] font-black bg-slate-900 text-amber-300">NONAKTIF / RAWAN</span>` : ''}
                  </div>
                  <div class="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div class="h-full bg-gradient-to-r from-[#1264D8] to-[#F59E0B] rounded-full" style="width:${widthPct}%"></div>
                  </div>
                </div>
              `;
            }).join('') || '<p class="text-xs text-slate-400 text-center py-2">Belum ada data kota.</p>'}
          </div>
        </div>

        <div class="bg-white border-2 border-slate-200 rounded-2xl p-4 shadow-sm">
          <div class="flex justify-between items-center mb-3">
            <span class="text-xs font-black text-slate-800">Performa & Status Shift Admin Kota</span>
            <button onclick="switchTab('profile')" class="text-[11px] font-extrabold text-dopen underline">+ Kelola RBAC</button>
          </div>
          <div class="space-y-2">
            ${adminPerf.map(ap => `
              <div class="p-2.5 bg-slate-50 border border-slate-200 rounded-xl flex justify-between items-center gap-2 text-xs">
                <div>
                  <div class="font-extrabold text-slate-800 flex items-center gap-1.5">
                    <span>${ap.name}</span>
                    <span class="px-1.5 py-0.5 rounded text-[9px] font-black ${ap.isOnShift ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-500'}">${ap.isOnShift ? '● JAGA' : 'OFF'}</span>
                  </div>
                  <div class="text-[10px] text-amber-700 font-bold">${ap.city} • ${ap.actions} Aksi • Aktif: ${ap.lastAct}</div>
                </div>
                <button onclick="freezeCityAdminKillSwitch('${ap.id}', '${(ap.name || '').replace(/'/g, '')}')" class="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-red-700 text-amber-300 font-black text-[10px] shrink-0">Bekukan</button>
              </div>
            `).join('') || '<p class="text-xs text-slate-400 text-center py-4">Belum ada akun City Admin. Angkat di tab Kota & RBAC.</p>'}
          </div>
        </div>
      </div>
    `;
  } finally {
    if (typeof setDopenLoading === 'function') setDopenLoading(false);
  }
}

async function freezeCityAdminKillSwitch(adminId, adminName) {
  const ok = await showDopenConfirm(
    'Bekukan Akses Admin Kota?',
    `Akses ${adminName} sebagai Admin Kota akan langsung dicabut seketika (Kill-Switch keamanan). Lanjutkan?`,
    'Ya, Bekukan Sekarang',
    'Batal'
  );
  if (!ok) return;

  await window.sb.from('profiles').update({
    role: 'customer',
    assigned_zone_id: null,
    is_on_shift: false
  }).eq('id', adminId);

  await logAdminActivity('KILL_SWITCH_ADMIN', adminName, 'Akses Admin Kota dibekukan seketika oleh Super Admin');
  showDopenToast(`Akses Admin Kota ${adminName} berhasil dibekukan.`);
  renderAdminHome();
}

async function saveCityOperationsControl(zoneId, cityName) {
  const dispatchMode = document.getElementById(`cityDispatchMode-${zoneId}`).value;
  const fairActive = document.getElementById(`cityFairActive-${zoneId}`).checked;
  const curfewEnabled = document.getElementById(`cityCurfewEnabled-${zoneId}`).checked;
  const curfewStart = Number(document.getElementById(`cityCurfewStart-${zoneId}`).value) || 22;
  const curfewEnd = Number(document.getElementById(`cityCurfewEnd-${zoneId}`).value) || 5;
  const curfewNotice = document.getElementById(`cityCurfewNotice-${zoneId}`).value.trim();
  const cityLocalNotice = document.getElementById(`cityLocalNotice-${zoneId}`)?.value.trim() || null;

  await window.sb.from('service_zones').update({
    dispatch_mode: dispatchMode,
    fair_dispatch_active: fairActive,
    curfew_enabled: curfewEnabled,
    curfew_start_hour: curfewStart,
    curfew_end_hour: curfewEnd,
    curfew_notice: curfewNotice || undefined,
    city_notice: cityLocalNotice
  }).eq('id', zoneId);

  await logAdminActivity('UPDATE_CITY_OPS', cityName, `Mode ${dispatchMode}, Rawan: ${curfewEnabled}, Info Lokal: ${cityLocalNotice || '-'}`, zoneId);
  showDopenToast(`Pengaturan operasional & info lokal ${cityName} tersimpan!`);
  renderAdminHome();
}

// =========================================================================
// 2. TAB RIWAYAT, DAGANGAN UMKM, AUDIT ORDER & ADMIN ACTIVITY LOGS
// =========================================================================
async function exportOrdersAuditCSV() {
  const st = window.DOPEN_STATE;
  let query = window.sb.from('orders').select('*').order('created_at', { ascending: false });
  if (isCityAdmin() && st.profile?.assigned_zone_id) query = query.eq('zone_id', st.profile.assigned_zone_id);
  const { data: orders } = await query;
  if (!orders || orders.length === 0) return showDopenToast('Belum ada data transaksi.', 'error');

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
  await logAdminActivity('EXPORT_CSV', 'Laporan Audit Order', `Ekspor ${orders.length} baris transaksi`);
}

function toggleCustomMaterialInput(val) {
  const box = document.getElementById('customMaterialBox');
  if (box) box.classList.toggle('hidden', val !== 'Lainnya');
}

async function renderHistoryTab() {
  toggleCustomerMapPicker(false);
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');

  if (st.profile.role === 'merchant') {
    const { data: shop } = await window.sb.from('merchants').select('*').eq('owner_id', st.user.id).single();
    if (!shop) return renderMerchantOrders();

    const isBuildingShop = shop.category === 'Bahan Bangunan';
    const { data: products } = await window.sb.from('merchant_products').select('*').eq('merchant_id', shop.id).order('created_at', { ascending: false });

    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}
      <h3 class="font-extrabold text-base text-dopen mb-3">Unggah Dagangan (${shop.category})</h3>
      <div class="bg-blue-50/70 border-2 border-amber-300 rounded-2xl p-3.5 mb-4 space-y-2.5 text-sm">
        ${isBuildingShop ? `
          <div class="space-y-2 bg-white p-2.5 rounded-xl border border-amber-300">
            <label class="block text-xs font-extrabold text-dopen">Jenis Material Bangunan:</label>
            <select id="materialTypeSelect" onchange="toggleCustomMaterialInput(this.value)" class="dopen-input">
              <option value="Kayu">Kayu</option><option value="Batu Sertu">Batu Sertu</option><option value="Batu Bata">Batu Bata</option>
              <option value="Bata Ringan">Bata Ringan</option><option value="Batako">Batako</option><option value="Semen">Semen</option>
              <option value="Pasir Halus">Pasir Halus</option><option value="Pasir Kasar">Pasir Kasar</option><option value="Lainnya">Lainnya (Ketik Manual)</option>
            </select>
            <div id="customMaterialBox" class="hidden"><input id="customMaterialInput" type="text" placeholder="Ketik jenis material lainnya..." class="dopen-input" /></div>
            <label class="block text-xs font-extrabold text-slate-700 pt-1">Kesiapan Kendaraan Pengantar Toko:</label>
            <select id="hasFleetSelect" class="dopen-input">
              <option value="true">Sudah Siap Kendaraan Toko (Langsung Antar)</option>
              <option value="false">Belum Ada Kendaraan (Butuh Pick Up / Dump Truck Dopen)</option>
            </select>
          </div>
        ` : ''}
        <input id="prodNameInput" type="text" placeholder="${isBuildingShop ? 'Nama/Ukuran Material (cth: Semen Kupang 40kg)' : 'Nama Barang / Produk...'}" class="dopen-input" />
        <div class="grid grid-cols-2 gap-2">
          <input id="prodPriceInput" type="number" placeholder="Harga (Rp)" class="dopen-input" />
          <select id="prodUnitInput" class="dopen-input">
            ${isBuildingShop ? `<option value="sak">per Sak</option><option value="ret">per Ret / Truk</option><option value="kubik">per Kubik (m³)</option><option value="batang">per Batang</option><option value="buah">per Buah</option>` : `<option value="pcs">per Pcs</option><option value="ikat">per Ikat</option><option value="tumpuk">per Tumpuk</option><option value="kg">per Kg</option><option value="bungkus">per Bungkus</option><option value="porsi">per Porsi</option>`}
          </select>
        </div>
        <label class="block border-2 border-dashed border-amber-400 bg-white rounded-xl p-3 text-center cursor-pointer">
          ${DOPEN_ICONS.camera} <span id="photoLabel" class="text-xs font-bold text-slate-700">Pilih Foto Produk</span>
          <input id="prodPhotoInput" type="file" accept="image/*" onchange="document.getElementById('photoLabel').innerText = this.files[0]?.name || 'Foto dipilih'" class="hidden" />
        </label>
        <button id="btnAddProd" onclick="addMerchantProduct('${shop.id}', ${isBuildingShop})" class="w-full bg-dopen text-white font-extrabold py-3 rounded-xl border border-amber-400 text-xs">+ Tampilkan di Etalase</button>
      </div>
      <div class="space-y-2">
        ${(products || []).map(p => `
          <div class="p-3 bg-white border border-slate-200 rounded-2xl flex gap-3 items-center text-sm">
            ${p.image_url ? `<img src="${p.image_url}" class="w-14 h-14 rounded-xl object-cover border shrink-0" />` : `<div class="w-14 h-14 rounded-xl bg-slate-100 flex items-center justify-center text-dopen shrink-0">${DOPEN_ICONS.umkm3d}</div>`}
            <div class="flex-1 min-w-0">
              <div class="font-bold text-slate-800 truncate">${p.name} ${p.material_type ? `(${p.material_type})` : ''}</div>
              <div class="text-dopen font-extrabold">${moneyFmt(p.price)} / ${p.unit || 'pcs'}</div>
              ${p.material_type ? `<div class="text-[10px] font-bold ${p.has_delivery_fleet ? 'text-emerald-700' : 'text-amber-700'}">${p.has_delivery_fleet ? '✓ Armada Toko Siap' : '⚠ Butuh Pick Up / Dump Truck'}</div>` : ''}
            </div>
            <button onclick="toggleProductStock('${p.id}', ${p.is_available})" class="px-2.5 py-1.5 rounded-xl text-xs font-extrabold ${p.is_available ? 'bg-blue-50 text-dopen border border-amber-400' : 'bg-slate-200 text-slate-600'}">${p.is_available ? 'STOK ADA' : 'HABIS'}</button>
            <button onclick="deleteMerchantProduct('${p.id}')" class="text-slate-400 font-bold text-lg px-1">×</button>
          </div>
        `).join('')}
      </div>
    `;
    return;
  }

  if (isAnyAdmin()) {
    let ordQuery = window.sb.from('orders').select('*').order('created_at', { ascending: false }).limit(40);
    if (isCityAdmin() && st.profile?.assigned_zone_id) ordQuery = ordQuery.eq('zone_id', st.profile.assigned_zone_id);

    let logQuery = window.sb.from('admin_logs').select('*, admin:profiles!admin_id(full_name, role)').order('created_at', { ascending: false }).limit(50);
    if (isCityAdmin()) logQuery = logQuery.eq('admin_id', st.user.id);

    const [{ data: orders }, { data: logs }] = await Promise.all([ordQuery, logQuery]);

    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}
      <div class="flex justify-between items-center mb-3">
        <div class="flex gap-1.5 bg-slate-100 p-1 rounded-xl">
          <button onclick="adminAuditSubTab='orders'; renderHistoryTab();" class="px-3 py-1.5 rounded-lg text-xs font-extrabold ${adminAuditSubTab === 'orders' ? 'bg-dopen text-white' : 'text-slate-600'}">Audit Order</button>
          <button onclick="adminAuditSubTab='logs'; renderHistoryTab();" class="px-3 py-1.5 rounded-lg text-xs font-extrabold ${adminAuditSubTab === 'logs' ? 'bg-dopen text-white' : 'text-slate-600'}">Activity Log</button>
        </div>
        <button onclick="exportOrdersAuditCSV()" class="bg-dopen text-white text-[11px] font-extrabold px-3 py-2 rounded-xl border border-amber-400">Ekspor CSV</button>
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
                <span class="text-emerald-700 font-bold">Komisi: ${moneyFmt(o.platform_fee)}</span>
              </div>
            </div>
          `).join('') || '<p class="text-xs text-slate-400 text-center py-6">Belum ada transaksi.</p>'}
        </div>
      ` : `
        <div class="space-y-2 animate-dopen-card">
          ${(logs || []).map(l => `
            <div class="p-3 bg-blue-50/50 border border-blue-200 rounded-2xl text-xs">
              <div class="flex justify-between items-center mb-0.5">
                <span class="font-black text-dopen">${l.action_type}</span>
                <span class="text-[10px] text-slate-400 font-semibold">${new Date(l.created_at).toLocaleString('id-ID')}</span>
              </div>
              <div class="font-bold text-slate-800">${l.admin?.full_name || 'Admin'} <span class="text-[10px] text-amber-700">(${l.target_info || '-'})</span></div>
              <p class="text-[11px] text-slate-600 mt-0.5">${l.details || ''}</p>
            </div>
          `).join('') || '<p class="text-xs text-slate-400 text-center py-6">Belum ada catatan aktivitas admin.</p>'}
        </div>
      `}
    `;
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
// 3. TAB KAS & KLAIM
// =========================================================================
async function renderWalletOrPromoTab() {
  toggleCustomerMapPicker(false);
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');

  if (st.profile.role === 'customer') {
    const { data: promos } = await window.sb.from('promos').select('*').eq('is_active', true);
    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}
      <h3 class="font-extrabold text-base text-slate-800 mb-3">Voucher Promo Aktif</h3>
      <div class="space-y-2.5">
        ${(promos || []).map(p => `<div class="p-3.5 bg-blue-50 border-2 border-amber-400 rounded-2xl"><div class="font-black text-dopen text-base">${p.code}</div><p class="text-xs text-slate-600 mt-0.5">${p.description}</p></div>`).join('') || '<p class="text-xs text-slate-400 text-center py-6">Belum ada promo aktif.</p>'}
      </div>
    `;
    return;
  }

  if (st.profile.role === 'merchant') return renderMerchantOrders();

  if (st.profile.role === 'driver') {
    const [{ data: txs }, { data: myReqs }] = await Promise.all([
      window.sb.from('wallet_transactions').select('*').eq('user_id', st.user.id).order('created_at', { ascending: false }).limit(15),
      window.sb.from('withdrawals').select('*').eq('driver_id', st.user.id).eq('status', 'pending')
    ]);

    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}
      <div class="bg-blue-50/80 border-2 border-amber-400 rounded-2xl p-3.5 mb-3 space-y-2.5 text-sm">
        <div class="font-extrabold text-dopen">Isi Deposit Kerja (Top-Up)</div>
        <div class="grid grid-cols-3 gap-1.5">
          <button type="button" onclick="document.getElementById('topupAmount').value=25000" class="py-1.5 bg-white border border-amber-300 rounded-xl font-extrabold text-xs text-dopen">Rp 25rb</button>
          <button type="button" onclick="document.getElementById('topupAmount').value=50000" class="py-1.5 bg-white border border-amber-300 rounded-xl font-extrabold text-xs text-dopen">Rp 50rb</button>
          <button type="button" onclick="document.getElementById('topupAmount').value=100000" class="py-1.5 bg-white border border-amber-300 rounded-xl font-extrabold text-xs text-dopen">Rp 100rb</button>
        </div>
        <input id="topupAmount" type="number" placeholder="Nominal top-up (min. Rp 20.000)" class="dopen-input" />
        <select id="topupMethod" class="dopen-input">
          <option value="Setor Tunai di Posko Dopen">Setor Tunai di Posko Dopen</option>
          <option value="Transfer Bank / QRIS Dopen">Transfer Bank / QRIS Dopen</option>
        </select>
        <label class="block border-2 border-dashed border-amber-400 bg-white rounded-xl p-2.5 text-center cursor-pointer text-xs font-bold text-slate-700">
          ${DOPEN_ICONS.camera} <span id="topupProofLabel">Foto Bukti Setor / Transfer</span>
          <input id="topupProofInput" type="file" accept="image/*" onchange="document.getElementById('topupProofLabel').innerText = this.files[0]?.name || 'Bukti dipilih'" class="hidden" />
        </label>
        <button onclick="requestDriverTopup()" class="w-full bg-dopen text-white font-extrabold py-3 rounded-xl border border-amber-400 shadow text-xs">Ajukan Top-Up Deposit</button>
      </div>
      ${(myReqs && myReqs.length > 0) ? `<div class="bg-amber-50 border border-amber-300 rounded-2xl p-3 mb-3 text-xs space-y-1"><div class="font-extrabold text-amber-800">Menunggu Verifikasi (${myReqs.length}):</div>${myReqs.map(r => `<div>• ${r.request_type === 'topup' ? 'Top-Up' : 'Tarik Saldo'} <strong>${moneyFmt(r.amount)}</strong></div>`).join('')}</div>` : ''}
      <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 mb-4 space-y-2.5 text-sm">
        <div class="font-extrabold text-slate-800">Tarik Saldo ke Rekening / E-Wallet</div>
        <input id="wdAmount" type="number" placeholder="Nominal tarik (min. Rp 20.000)" class="dopen-input" />
        <input id="wdBank" type="text" placeholder="Bank / E-Wallet & No. Rek" class="dopen-input" />
        <button onclick="requestDriverWithdraw()" class="w-full bg-slate-800 text-white font-extrabold py-3 rounded-xl text-xs">Ajukan Penarikan</button>
      </div>
      <div class="space-y-2">${(txs || []).map(t => `<div class="p-3 border rounded-xl flex justify-between text-xs"><span>${t.notes || t.type}</span><strong class="text-dopen">${Number(t.amount) >= 0 ? '+' : ''}${moneyFmt(t.amount)}</strong></div>`).join('')}</div>
    `;
    return;
  }

  const isSuper = isSuperAdmin();
  const myZoneId = st.profile?.assigned_zone_id;

  const [
    { data: zones },
    { data: pendingReqs },
    { data: approvals },
    { data: shops },
    { data: incidentOrders },
    { data: suspendedUsers },
    { data: remittances }
  ] = await Promise.all([
    window.sb.from('service_zones').select('*'),
    window.sb.from('withdrawals').select('*, driver:profiles!driver_id(full_name, wallet_balance, assigned_zone_id)').eq('status', 'pending').order('created_at', { ascending: false }),
    window.sb.from('approval_requests').select('*, requester:profiles!requester_id(full_name), zone:service_zones!zone_id(zone_name)').order('created_at', { ascending: false }).limit(30),
    window.sb.from('merchants').select('id, shop_name, zone_id, is_featured_ad').eq('is_open', true),
    window.sb.from('orders').select('*').eq('incident_status', 'pending_review').order('created_at', { ascending: false }),
    window.sb.from('profiles').select('id, full_name, phone, role, suspension_reason, pending_penalty_amount').eq('is_suspended', true),
    window.sb.from('hq_cash_remittances').select('*, zone:service_zones!zone_id(zone_name), submitter:profiles!submitted_by(full_name)').order('created_at', { ascending: false }).limit(30)
  ]);

  const zoneObjMap = Object.fromEntries((zones || []).map(z => [z.id, z]));
  const activeZoneObj = zoneObjMap[myZoneId] || st.activeZone || {};
  const hqAccountLabel = activeZoneObj.hq_bank_account || 'Rekening Resmi Dopen (1 Pintu Pusat)';

  const filteredClaims = (!isSuper && myZoneId)
    ? (incidentOrders || []).filter(o => o.zone_id === myZoneId)
    : (incidentOrders || []);

  const filteredReqs = (!isSuper && myZoneId)
    ? (pendingReqs || []).filter(r => !r.driver?.assigned_zone_id || r.driver.assigned_zone_id === myZoneId)
    : (pendingReqs || []);

  const pendingApprovals = (approvals || []).filter(a => a.status === 'pending');
  const myCityShops = isSuper ? (shops || []) : (shops || []).filter(s => s.zone_id === myZoneId);
  const myRemittances = (!isSuper && myZoneId)
    ? (remittances || []).filter(r => r.zone_id === myZoneId)
    : (remittances || []);

  panel.innerHTML = `
    ${renderEmbeddedUserStrip()}

    ${!isSuper ? `
      <div class="bg-blue-50/80 border-2 border-amber-400 rounded-2xl p-4 mb-5 space-y-2.5 text-xs animate-dopen-card">
        <div class="font-black text-dopen text-sm">Setoran Kas Posko ke Rekening 1 Pintu Perusahaan</div>
        <div class="text-[11px] text-slate-600">Rekening Tujuan Resmi: <strong>${hqAccountLabel}</strong></div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
          <input id="remitAmount" type="number" placeholder="Nominal setoran tunai (Rp)" class="dopen-input" />
          <input id="remitRef" type="text" placeholder="No. Referensi / Tanggal Setor" class="dopen-input" />
        </div>
        <input id="remitNotes" type="text" placeholder="Catatan setoran posko (cth: Setoran top-up tunai shift pagi/siang)..." class="dopen-input" />
        <label class="block border-2 border-dashed border-amber-400 bg-white rounded-xl p-2 text-center cursor-pointer font-bold text-slate-700">
          ${DOPEN_ICONS.camera} <span id="remitProofLabel">Foto Bukti Transfer / Setoran 1 Pintu</span>
          <input id="remitProofInput" type="file" accept="image/*" onchange="document.getElementById('remitProofLabel').innerText = this.files[0]?.name || 'Bukti dipilih'" class="hidden" />
        </label>
        <button onclick="submitHqCashRemittance()" class="w-full bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">Kirim Bukti Setoran Kas ke Pusat</button>
      </div>
    ` : `
      <div class="mb-5 animate-dopen-card">
        <h3 class="font-black text-sm text-dopen mb-2">Setoran Kas 1 Pintu dari Cabang / Kota (${myRemittances.filter(r => r.status === 'pending_hq').length} Menunggu)</h3>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          ${myRemittances.map(rm => `
            <div class="p-3.5 bg-white border-2 ${rm.status === 'pending_hq' ? 'border-amber-400' : 'border-slate-200'} rounded-2xl text-xs space-y-2">
              <div class="flex justify-between items-start">
                <div>
                  <span class="px-2 py-0.5 rounded ${rm.status === 'received_hq' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'} text-[9px] font-black uppercase">${rm.status === 'received_hq' ? 'DITERIMA PUSAT' : (rm.status === 'rejected' ? 'DITOLAK' : 'MENUNGGU')}</span>
                  <div class="font-extrabold text-sm text-slate-900 mt-1">${moneyFmt(rm.amount)} • ${rm.zone?.zone_name || 'Wilayah'}</div>
                  <div class="text-[10px] text-slate-600">Penyetor: <strong>${rm.submitter?.full_name || 'Admin Kota'}</strong> • Ref: ${rm.bank_reference || '-'}</div>
                </div>
              </div>
              ${rm.notes ? `<p class="text-[11px] text-slate-600">${rm.notes}</p>` : ''}
              ${rm.proof_url ? `<img src="${rm.proof_url}" class="w-full max-h-36 object-cover rounded-xl border" />` : ''}
              ${rm.status === 'pending_hq' ? `
                <div class="grid grid-cols-2 gap-2">
                  <button onclick="verifyHqRemittance('${rm.id}', 'rejected')" class="bg-slate-200 text-slate-800 font-bold py-2 rounded-xl">Tolak</button>
                  <button onclick="verifyHqRemittance('${rm.id}', 'received_hq')" class="bg-dopen text-white font-extrabold py-2 rounded-xl border border-amber-400">Terima Kas ke Pusat</button>
                </div>
              ` : ''}
            </div>
          `).join('') || '<p class="text-xs text-slate-400 text-center py-3 bg-slate-50 rounded-2xl col-span-full">Belum ada setoran kas dari cabang.</p>'}
        </div>
      </div>
    `}

    <div class="mb-5 animate-dopen-card">
      <h3 class="font-black text-sm text-dopen mb-2">Validasi Klaim Insiden Driver (${filteredClaims.length})</h3>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        ${filteredClaims.map(c => {
          const z = zoneObjMap[c.zone_id] || st.activeZone || {};
          const isFict = c.incident_type === 'fictitious_order';
          const capAmount = isFict
            ? Number(z.fictitious_order_max_comp ?? 50000)
            : Number(z.tire_repair_max_aid ?? 15000);
          const suggestedComp = isFict
            ? Math.min(capAmount, Number(c.food_subtotal || c.gross_fare || capAmount))
            : capAmount;

          return `
            <div class="p-3.5 bg-white border-2 border-amber-400 rounded-2xl text-xs space-y-2 shadow-sm">
              <div class="flex justify-between items-start">
                <div>
                  <span class="px-2 py-0.5 rounded bg-slate-900 text-amber-300 text-[9px] font-black uppercase">${isFict ? 'ORDER FIKTIF' : 'BAN BOCOR / RUSAK'}</span>
                  <div class="font-extrabold text-sm text-slate-900 mt-1">${c.order_code} • ${z.zone_name || 'Wilayah'}</div>
                </div>
                <span class="text-[10px] font-bold text-slate-500">Plafon: ${moneyFmt(capAmount)}</span>
              </div>
              <p class="text-slate-700">${c.incident_note || '-'}</p>
              ${(c.incident_lat || c.pickup_lat) ? `<a href="https://maps.google.com/?q=${c.incident_lat || c.pickup_lat},${c.incident_lng || c.pickup_lng}" target="_blank" class="inline-block text-[10px] font-extrabold text-dopen underline">Lihat Koordinat GPS di Peta →</a>` : ''}
              ${c.incident_photo_url ? `<img src="${c.incident_photo_url}" class="w-full max-h-40 object-cover rounded-xl border border-slate-200" />` : ''}
              <div>
                <label class="text-[10px] text-slate-500 font-bold">Nominal Kompensasi / Bantuan ke Saldo Driver (Maks ${moneyFmt(capAmount)})</label>
                <input id="claimCompVal-${c.id}" type="number" value="${suggestedComp}" class="dopen-input" />
              </div>
              <div class="grid grid-cols-2 gap-2">
                <button onclick="resolveIncidentClaim('${c.id}', 'rejected')" class="bg-slate-200 text-slate-800 font-bold py-2 rounded-xl">Tolak Klaim</button>
                <button onclick="resolveIncidentClaim('${c.id}', 'approved')" class="bg-dopen text-white font-extrabold py-2 rounded-xl border border-amber-400">Setujui & Cairkan</button>
              </div>
            </div>
          `;
        }).join('') || '<p class="text-xs text-slate-400 text-center py-3 bg-slate-50 rounded-2xl col-span-full">Tidak ada klaim insiden yang menunggu validasi.</p>'}
      </div>
    </div>

    ${(suspendedUsers && suspendedUsers.length > 0) ? `
      <div class="mb-5 animate-dopen-card">
        <h3 class="font-black text-sm text-slate-900 mb-2">Akun Diblokir Sementara / Klarifikasi (${suspendedUsers.length})</h3>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          ${suspendedUsers.map(su => `
            <div class="p-3 bg-amber-50 border-2 border-amber-400 rounded-2xl text-xs flex justify-between items-center gap-2">
              <div>
                <div class="font-extrabold text-slate-900">${su.full_name} <span class="text-[10px] text-amber-800">(${su.role})</span></div>
                <div class="text-[10px] text-slate-600">${su.suspension_reason || 'Pelanggaran order'} • Tagihan: <strong>${moneyFmt(su.pending_penalty_amount)}</strong></div>
              </div>
              <button onclick="unsuspendUserAccount('${su.id}', '${(su.full_name || '').replace(/'/g, '')}')" class="px-3 py-2 rounded-xl bg-dopen text-white font-extrabold text-[10px] border border-amber-400 shrink-0">Cabut Blokir</button>
            </div>
          `).join('')}
        </div>
      </div>
    ` : ''}

    ${isSuper ? `
      <div class="mb-5 animate-dopen-card">
        <h3 class="font-black text-sm text-dopen mb-2">Persetujuan Perubahan & Usulan Cabang (${pendingApprovals.length})</h3>
        <div class="space-y-2.5">
          ${pendingApprovals.map(a => `
            <div class="p-3.5 bg-amber-50/90 border-2 border-amber-400 rounded-2xl text-xs space-y-2 shadow-sm">
              <div class="flex justify-between items-start">
                <div>
                  <span class="px-2 py-0.5 rounded bg-dopen text-white text-[9px] font-black uppercase">${a.request_type.replace('_', ' ')}</span>
                  <div class="font-extrabold text-sm text-slate-900 mt-1">${a.title}</div>
                  <div class="text-[10px] text-slate-600">Usulan: <strong>${a.requester?.full_name || 'Admin Kota'}</strong> (${a.zone?.zone_name || 'Global'})</div>
                </div>
              </div>
              <div class="bg-white/90 p-2 rounded-xl border border-amber-200 text-[11px] text-slate-700 font-semibold">
                ${a.request_type === 'promo_new' ? `Kode: <strong>${a.payload?.code}</strong> • Diskon: ${a.payload?.discount_value}% (Maks ${moneyFmt(a.payload?.max_discount)})` :
                  a.request_type === 'umkm_ad' ? `Sorot Iklan Beranda untuk Toko: <strong>${a.payload?.shop_name}</strong>` :
                  a.request_type === 'partner_reward' ? `Reward Mitra: <strong>${a.payload?.partner_name}</strong> • ${a.payload?.reward_title} (${moneyFmt(a.payload?.amount)})` :
                  `Usul Tarif Baru: Motor ${moneyFmt(a.payload?.base_fare_bike)} + ${moneyFmt(a.payload?.per_km_bike)}/km`}
              </div>
              <div class="grid grid-cols-2 gap-2">
                <button onclick="processApprovalRequest('${a.id}', 'rejected')" class="bg-slate-200 text-slate-800 font-bold py-2 rounded-xl">Tolak</button>
                <button onclick="processApprovalRequest('${a.id}', 'approved')" class="bg-dopen text-white font-extrabold py-2 rounded-xl border border-amber-400">Setujui & Aktifkan</button>
              </div>
            </div>
          `).join('') || '<p class="text-xs text-slate-400 text-center py-3 bg-slate-50 rounded-2xl">Semua pengajuan cabang sudah ditinjau.</p>'}
        </div>
      </div>
    ` : `
      <div class="bg-blue-50/80 border-2 border-amber-400 rounded-2xl p-3.5 mb-5 space-y-2.5 text-xs animate-dopen-card">
        <div class="font-black text-dopen text-sm">Ajukan Persetujuan ke Super Admin</div>
        <select id="cityReqType" onchange="toggleCityReqFields(this.value)" class="dopen-input">
          <option value="promo_new">Usul Kode Promo / Voucher Lokal</option>
          <option value="umkm_ad">Usul Slot Iklan Beranda UMKM</option>
        </select>
        <div id="cityReqPromoBox" class="space-y-2">
          <input id="reqPromoCode" type="text" placeholder="Kode Promo (cth: KUPANGHEMAT)" class="dopen-input uppercase" />
          <div class="grid grid-cols-2 gap-2">
            <input id="reqPromoPct" type="number" placeholder="Diskon (%)" class="dopen-input" />
            <input id="reqPromoMax" type="number" placeholder="Maks Potongan (Rp)" class="dopen-input" />
          </div>
          <input id="reqPromoDesc" type="text" placeholder="Deskripsi singkat promo..." class="dopen-input" />
        </div>
        <div id="cityReqAdBox" class="hidden space-y-2">
          <select id="reqAdShopId" class="dopen-input">
            ${myCityShops.map(s => `<option value="${s.id}">${s.shop_name}</option>`).join('') || '<option value="">Belum ada toko UMKM di kota ini</option>'}
          </select>
        </div>
        <button onclick="submitCityApprovalRequest()" class="w-full bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">Kirim Usulan ke Pusat</button>
      </div>
    `}

    <h3 class="font-black text-sm text-dopen mb-2">Antrean Verifikasi Saldo (${filteredReqs.length})</h3>
    <div class="space-y-2.5 mb-4">
      ${filteredReqs.map(r => {
        const isTopup = r.request_type === 'topup';
        return `
          <div class="p-3.5 bg-blue-50 border-2 border-amber-400 rounded-2xl text-xs space-y-2">
            <div class="flex justify-between font-extrabold">
              <span class="text-dopen">${isTopup ? 'SETOR DEPOSIT' : 'TARIK SALDO'} • ${r.driver?.full_name}</span>
              <span class="text-sm text-slate-900">${moneyFmt(r.amount)}</span>
            </div>
            <div class="text-slate-600">Keterangan: <strong>${r.bank_info}</strong></div>
            ${r.proof_url ? `<img src="${r.proof_url}" class="w-full max-h-40 object-cover rounded-xl border border-slate-300" />` : ''}
            <div class="grid grid-cols-2 gap-2 pt-1">
              <button onclick="rejectWalletRequest('${r.id}')" class="bg-slate-200 text-slate-700 font-bold py-2.5 rounded-xl">Tolak</button>
              <button onclick="approveWalletRequest('${r.id}', '${r.driver_id}', ${r.amount}, ${r.driver?.wallet_balance || 0}, '${r.request_type || 'withdraw'}')" class="bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400">Setujui</button>
            </div>
          </div>
        `;
      }).join('') || '<p class="text-xs text-slate-400 text-center py-3 bg-slate-50 rounded-2xl">Tidak ada pengajuan saldo tertunda.</p>'}
    </div>
  `;
}

async function submitHqCashRemittance() {
  const st = window.DOPEN_STATE;
  const amount = Number(document.getElementById('remitAmount').value);
  const bankRef = document.getElementById('remitRef').value.trim();
  const notes = document.getElementById('remitNotes').value.trim();
  const fileEl = document.getElementById('remitProofInput');

  if (!amount || amount <= 0) return showDopenToast('Isi nominal setoran kas yang valid!', 'error');

  let proofUrl = null;
  if (fileEl && fileEl.files[0]) {
    proofUrl = await compressProductImage(fileEl.files[0], 520);
  }

  const { error } = await window.sb.from('hq_cash_remittances').insert([{
    zone_id: st.profile?.assigned_zone_id || st.activeZone?.id || null,
    submitted_by: st.user.id,
    amount,
    bank_reference: bankRef || null,
    proof_url: proofUrl,
    notes: notes || 'Setoran kas 1 pintu ke rekening pusat',
    status: 'pending_hq'
  }]);

  if (error) return showDopenAlert('Gagal Mengirim Setoran', error.message);
  await logAdminActivity('SUBMIT_HQ_REMITTANCE', moneyFmt(amount), `Ref: ${bankRef || '-'} • ${notes || ''}`);
  showDopenToast('Bukti setoran kas ke rekening 1 pintu dikirim ke Super Admin!');
  renderWalletOrPromoTab();
}

async function verifyHqRemittance(remitId, decision) {
  const st = window.DOPEN_STATE;
  const { data: rm } = await window.sb.from('hq_cash_remittances').select('*').eq('id', remitId).single();
  if (!rm) return;

  await window.sb.from('hq_cash_remittances').update({
    status: decision,
    verified_by: st.user.id,
    verified_at: new Date().toISOString()
  }).eq('id', remitId);

  await logAdminActivity(
    decision === 'received_hq' ? 'RECEIVE_HQ_REMITTANCE' : 'REJECT_HQ_REMITTANCE',
    moneyFmt(rm.amount),
    `Status: ${decision} (Ref: ${rm.bank_reference || '-'})`,
    rm.zone_id
  );
  showDopenToast(decision === 'received_hq' ? 'Setoran kas resmi tercatat diterima di rekening 1 pintu!' : 'Setoran ditolak.');
  renderWalletOrPromoTab();
}

async function resolveIncidentClaim(orderId, decision) {
  const { data: ord } = await window.sb.from('orders').select('*').eq('id', orderId).single();
  if (!ord) return;

  if (decision === 'rejected') {
    await window.sb.from('orders').update({ incident_status: 'rejected' }).eq('id', orderId);
    await logAdminActivity('REJECT_INCIDENT_CLAIM', ord.order_code, `Klaim ${ord.incident_type} ditolak`, ord.zone_id);
    showDopenToast('Klaim insiden ditolak.');
    return renderWalletOrPromoTab();
  }

  const { data: z } = ord.zone_id
    ? await window.sb.from('service_zones').select('*').eq('id', ord.zone_id).single()
    : { data: window.DOPEN_STATE.activeZone };

  const isFict = ord.incident_type === 'fictitious_order';
  const maxCap = isFict
    ? Number(z?.fictitious_order_max_comp ?? 50000)
    : Number(z?.tire_repair_max_aid ?? 15000);

  const inputAmount = Number(document.getElementById(`claimCompVal-${orderId}`)?.value) || 0;
  const finalAmount = Math.max(0, Math.min(maxCap, inputAmount));

  if (typeof creditDriverCompensation === 'function') {
    await creditDriverCompensation(
      ord.driver_id,
      finalAmount,
      'incident_compensation',
      ord.id,
      isFict
        ? `Kompensasi Order Fiktif ${ord.order_code} (Saldo Deposit)`
        : `Bantuan Ban Bocor / Kerusakan Motor ${ord.order_code}`
    );
  }

  await window.sb.from('orders').update({
    incident_status: 'approved',
    incident_comp_amount: finalAmount,
    status: 'cancelled',
    cancel_reason: isFict ? 'Order fiktif / pemesan tidak dapat dihubungi (tervalidasi)' : 'Kendala ban bocor / kerusakan motor saat antar (terbantu)'
  }).eq('id', orderId);

  if (isFict && ord.customer_id) {
    await window.sb.from('profiles').update({
      is_suspended: true,
      suspension_reason: `Akun ditangguhkan sementara akibat order fiktif (${ord.order_code}). Hubungi Admin Posko untuk klarifikasi & penggantian kerugian.`,
      pending_penalty_amount: finalAmount
    }).eq('id', ord.customer_id);
  }

  await logAdminActivity(
    'APPROVE_INCIDENT_CLAIM',
    ord.order_code,
    `Cairkan ${moneyFmt(finalAmount)} ke saldo driver${isFict ? ' & blokir sementara pemesan' : ''}`,
    ord.zone_id
  );

  showDopenToast(`Kompensasi ${moneyFmt(finalAmount)} masuk ke saldo deposit driver!`);
  renderWalletOrPromoTab();
}

async function unsuspendUserAccount(userId, userName) {
  await window.sb.from('profiles').update({
    is_suspended: false,
    suspension_reason: null,
    pending_penalty_amount: 0
  }).eq('id', userId);

  await logAdminActivity('UNSUSPEND_ACCOUNT', userName, 'Blokir akun dicabut setelah klarifikasi dengan Admin');
  showDopenToast(`Blokir akun ${userName} telah dicabut.`);
  renderWalletOrPromoTab();
}

function toggleCityReqFields(val) {
  document.getElementById('cityReqPromoBox')?.classList.toggle('hidden', val !== 'promo_new');
  document.getElementById('cityReqAdBox')?.classList.toggle('hidden', val !== 'umkm_ad');
}

async function submitCityApprovalRequest() {
  const st = window.DOPEN_STATE;
  const reqType = document.getElementById('cityReqType').value;
  let title = '', payload = {};

  if (reqType === 'promo_new') {
    const code = document.getElementById('reqPromoCode').value.trim().toUpperCase();
    const pct = Number(document.getElementById('reqPromoPct').value) || 0;
    const maxDisc = Number(document.getElementById('reqPromoMax').value) || 5000;
    const desc = document.getElementById('reqPromoDesc').value.trim() || `Diskon ${pct}% kode ${code}`;
    if (!code || pct <= 0) return showDopenToast('Isi kode promo & persentase diskon!', 'error');
    title = `Promo Baru: ${code} (${pct}%)`;
    payload = { code, discount_type: 'percent', discount_value: pct, max_discount: maxDisc, description: desc };
  } else {
    const sel = document.getElementById('reqAdShopId');
    if (!sel || !sel.value) return showDopenToast('Pilih mitra UMKM terlebih dahulu!', 'error');
    const shopName = sel.options[sel.selectedIndex].text;
    title = `Iklan Beranda UMKM: ${shopName}`;
    payload = { merchant_id: sel.value, shop_name: shopName };
  }

  const { error } = await window.sb.from('approval_requests').insert([{
    requester_id: st.user.id,
    zone_id: st.profile?.assigned_zone_id || st.activeZone?.id,
    request_type: reqType,
    title,
    payload,
    status: 'pending'
  }]);

  if (error) return showDopenAlert('Gagal Mengajukan', error.message);
  await logAdminActivity('SUBMIT_APPROVAL', title, `Pengajuan ${reqType} dikirim ke Super Admin`);
  showDopenToast('Usulan berhasil dikirim ke Super Admin!');
  renderWalletOrPromoTab();
}

async function processApprovalRequest(reqId, decision) {
  const st = window.DOPEN_STATE;
  const { data: req } = await window.sb.from('approval_requests').select('*').eq('id', reqId).single();
  if (!req) return;

  if (decision === 'approved') {
    if (req.request_type === 'promo_new' && req.payload?.code) {
      await window.sb.from('promos').insert([{
        code: req.payload.code,
        description: req.payload.description || req.title,
        discount_type: req.payload.discount_type || 'percent',
        discount_value: Number(req.payload.discount_value) || 10,
        max_discount: Number(req.payload.max_discount) || 5000,
        zone_id: req.zone_id,
        is_active: true
      }]);
    } else if (req.request_type === 'umkm_ad' && req.payload?.merchant_id) {
      await window.sb.from('merchants').update({ is_featured_ad: true }).eq('id', req.payload.merchant_id);
    } else if (req.request_type === 'partner_reward' && req.payload?.partner_id && Number(req.payload?.amount) > 0) {
      if (typeof creditDriverCompensation === 'function') {
        await creditDriverCompensation(
          req.payload.partner_id,
          Number(req.payload.amount),
          'partner_reward',
          null,
          `Reward Dopen: ${req.payload.reward_title || 'Apresiasi Mitra'}`
        );
      }
    }
  }

  await window.sb.from('approval_requests').update({
    status: decision,
    reviewed_by: st.user.id,
    reviewed_at: new Date().toISOString()
  }).eq('id', reqId);

  await logAdminActivity(decision === 'approved' ? 'APPROVE_REQUEST' : 'REJECT_REQUEST', req.title, `Status: ${decision}`, req.zone_id);
  showDopenToast(decision === 'approved' ? 'Usulan disetujui & langsung aktif!' : 'Usulan ditolak.');
  renderWalletOrPromoTab();
}

async function toggleDopenKit(id, current, driverName = 'Driver') {
  await window.sb.from('profiles').update({ dopen_kit_issued: !current, is_verified: !current }).eq('id', id);
  await logAdminActivity('TOGGLE_DOPEN_KIT', driverName, !current ? 'Aktivasi Dopen Kit' : 'Nonaktifkan Dopen Kit');
  showDopenToast(!current ? `Dopen Kit ${driverName} diaktifkan!` : `Dopen Kit ${driverName} dinonaktifkan.`);
  if (window.DOPEN_STATE?.currentTab === 'partners') renderAdminPartnersTab();
  else renderWalletOrPromoTab();
}

async function approveWalletRequest(reqId, driverId, amount, currentBal, reqType) {
  const st = window.DOPEN_STATE;
  const isTopup = reqType === 'topup';

  if (isCityAdmin() && isTopup) {
    const myZoneId = st.profile?.assigned_zone_id;
    const { data: myZone } = myZoneId
      ? await window.sb.from('service_zones').select('daily_admin_approval_cap').eq('id', myZoneId).single()
      : { data: null };
    const dailyCap = Number(myZone?.daily_admin_approval_cap ?? 500000);
    const todayStart = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()).toISOString();

    const { data: todayApproved } = await window.sb
      .from('withdrawals')
      .select('amount')
      .eq('request_type', 'topup')
      .eq('status', 'approved')
      .gte('processed_at', todayStart);

    const usedToday = (todayApproved || []).reduce((s, r) => s + (Number(r.amount) || 0), 0);
    if (usedToday + Number(amount) > dailyCap) {
      return showDopenAlert(
        'Plafon Harian Admin Kota Tercapai',
        `Total persetujuan top-up hari ini (${moneyFmt(usedToday)}) + nominal ini (${moneyFmt(amount)}) melebihi batas harian ${moneyFmt(dailyCap)}. Silakan hubungi Super Admin melalui Chat Pusat untuk persetujuan.`,
        'Mengerti'
      );
    }
  }

  const newBal = isTopup ? Number(currentBal) + Number(amount) : Math.max(0, Number(currentBal) - Number(amount));
  await window.sb.from('withdrawals').update({ status: 'approved', processed_at: new Date().toISOString() }).eq('id', reqId);
  await window.sb.from('profiles').update({ wallet_balance: newBal }).eq('id', driverId);
  await window.sb.from('wallet_transactions').insert([{
    user_id: driverId, type: isTopup ? 'topup' : 'withdrawal', amount: isTopup ? Number(amount) : -Number(amount),
    balance_after: newBal, notes: isTopup ? `Top-Up Disetujui (Ref: ${reqId.slice(0, 6)})` : `Pencairan Disetujui (Ref: ${reqId.slice(0, 6)})`
  }]);
  await logAdminActivity(isTopup ? 'APPROVE_TOPUP' : 'APPROVE_WITHDRAW', `Ref ${reqId.slice(0, 6)}`, `Nominal ${moneyFmt(amount)}`);
  showDopenToast(isTopup ? 'Saldo deposit berhasil ditambahkan!' : 'Penarikan saldo disetujui!');
  renderWalletOrPromoTab();
}

async function rejectWalletRequest(reqId) {
  const ok = await showDopenConfirm('Tolak Pengajuan Saldo?', 'Pengajuan ini akan ditandai ditolak dan saldo mitra tidak berubah.', 'Ya, Tolak', 'Batal');
  if (!ok) return;
  await window.sb.from('withdrawals').update({ status: 'rejected', processed_at: new Date().toISOString() }).eq('id', reqId);
  await logAdminActivity('REJECT_WALLET_REQ', `Ref ${reqId.slice(0, 6)}`, 'Pengajuan saldo ditolak');
  showDopenToast('Pengajuan ditolak.');
  renderWalletOrPromoTab();
}

// =========================================================================
// 4. TAB PROFILE ELEGAN, SHIFT HANDOVER, GOOGLE AUTHENTICATOR & MULTI-CITY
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

  // ---------------- REDESIGN MENU PROFILE ELEGAN KHUSUS CITY ADMIN ----------------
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

  if (!isSuperAdmin()) {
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
    return;
  }

  const [{ data: zones }, { data: bgSetting }, { data: usersList }, { data: terrainList }, mfaHtml] = await Promise.all([
    window.sb.from('service_zones').select('*').order('created_at', { ascending: true }),
    window.sb.from('app_settings').select('setting_value').eq('setting_key', 'login_bg_url').single(),
    window.sb.from('profiles').select('id, full_name, role, assigned_zone_id').order('full_name', { ascending: true }),
    window.sb.from('zone_terrain_surcharges').select('*').order('created_at', { ascending: false }),
    buildMfaSecurityCardHtml()
  ]);

  const allZones = zones || [];
  const zoneMap = Object.fromEntries(allZones.map(z => [z.id, z.zone_name]));
  const candidates = (usersList || []).filter(u => u.id !== st.user.id && u.role !== 'super_admin');
  const terrains = terrainList || [];

  document.getElementById('rolePanel').innerHTML = `
    ${renderEmbeddedUserStrip()}
    <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
      <div>${identityEditorHtml}</div>
      <div>${mfaHtml}</div>
    </div>

    <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-4">
      <div class="bg-white border-2 border-amber-400 rounded-2xl p-4 space-y-2.5 text-xs shadow-sm">
        <div class="font-black text-sm text-dopen">Manajemen RBAC (Angkat Admin Kota)</div>
        <select id="rbacUserSelect" class="dopen-input">
          ${candidates.map(u => `<option value="${u.id}">${u.full_name} (${u.role})</option>`).join('') || '<option value="">Belum ada akun pengguna lain</option>'}
        </select>
        <select id="rbacZoneSelect" class="dopen-input">
          ${allZones.map(z => `<option value="${z.id}">Tugaskan di: ${z.zone_name}</option>`).join('')}
        </select>
        <div class="grid grid-cols-2 gap-2">
          <button onclick="assignCityAdminRole('customer')" class="bg-slate-200 text-slate-800 font-bold py-2.5 rounded-xl">Cabut Akses</button>
          <button onclick="assignCityAdminRole('city_admin')" class="bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400">Angkat City Admin</button>
        </div>
      </div>

      <div class="bg-blue-50/70 border-2 border-amber-300 rounded-2xl p-4 space-y-2 text-xs">
        <div class="font-extrabold text-dopen text-sm">Buka Wilayah Kota / Kabupaten Baru</div>
        <input id="newZoneName" type="text" placeholder="Nama Wilayah (cth: Kabupaten Malaka, Maumere)" class="dopen-input" />
        <div class="grid grid-cols-3 gap-2">
          <input id="newZoneLat" type="number" step="any" placeholder="Lat (cth: -9.5667)" class="dopen-input" />
          <input id="newZoneLng" type="number" step="any" placeholder="Lng (cth: 124.9000)" class="dopen-input" />
          <input id="newZoneRadius" type="number" step="1" value="35" placeholder="Radius KM" class="dopen-input" />
        </div>
        <button onclick="createNewZone()" class="w-full bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400">Aktifkan Wilayah Baru</button>
      </div>
    </div>

    <h3 class="font-black text-sm text-dopen mb-2.5">Kontrol Layanan, Keseimbangan Driver, Plafon Harian & Selfie per Kota (${allZones.length})</h3>
    <div class="grid grid-cols-1 xl:grid-cols-2 gap-3 mb-4">
      ${allZones.map(z => {
        const svcFlags = parseZoneServices(z.enabled_services);
        return `
          <div class="p-4 bg-slate-50 border-2 border-slate-200 rounded-2xl text-xs space-y-3">
            <div class="flex justify-between items-center">
              <strong class="text-sm text-slate-900">${z.zone_name}</strong>
              <span class="px-2 py-0.5 rounded bg-blue-100 text-dopen font-black text-[10px]">${z.is_active ? 'AKTIF' : 'NONAKTIF'}</span>
            </div>

            <div class="grid grid-cols-3 gap-2">
              <div><label class="text-[10px] text-slate-500 font-bold">Radius (KM)</label><input id="radKm-${z.id}" type="number" value="${z.radius_km ?? 35}" class="dopen-input" /></div>
              <div><label class="text-[10px] text-slate-500 font-bold">Max Driver Online</label><input id="maxDrv-${z.id}" type="number" value="${z.max_online_drivers ?? 50}" class="dopen-input" /></div>
              <div><label class="text-[10px] text-slate-500 font-bold">No. Darurat</label><input id="emgPhone-${z.id}" type="text" value="${z.emergency_phone || '110'}" class="dopen-input" /></div>
            </div>

            <div class="grid grid-cols-3 gap-2">
              <div><label class="text-[10px] text-slate-500 font-bold">Tarif Dasar Motor</label><input id="baseBike-${z.id}" type="number" value="${z.base_fare_bike ?? 5000}" class="dopen-input" /></div>
              <div><label class="text-[10px] text-slate-500 font-bold">Per KM Motor</label><input id="kmBike-${z.id}" type="number" value="${z.per_km_bike ?? 2500}" class="dopen-input" /></div>
              <div><label class="text-[10px] text-slate-500 font-bold">Komisi (%)</label><input id="commPct-${z.id}" type="number" value="${z.commission_pct ?? 15}" class="dopen-input" /></div>
            </div>

            <div class="p-2.5 bg-white rounded-xl border border-slate-200 space-y-2">
              <div class="font-extrabold text-slate-800">Rekening 1 Pintu, Plafon Harian Admin & Selfie</div>
              <input id="hqAcc-${z.id}" type="text" value="${(z.hq_bank_account || 'Rekening Resmi Dopen (1 Pintu Pusat)').replace(/"/g, '&quot;')}" placeholder="Info rekening 1 pintu perusahaan" class="dopen-input" />
              <div>
                <span class="text-[10px] text-slate-500 font-bold">Batas Plafon Persetujuan Top-Up Harian Admin Kota (Rp)</span>
                <input id="dailyCap-${z.id}" type="number" value="${z.daily_admin_approval_cap ?? 500000}" class="dopen-input" />
              </div>
              <label class="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                <input id="selfieChk-${z.id}" type="checkbox" ${z.selfie_check_enabled ? 'checked' : ''} class="accent-blue-600" />
                <span>Wajibkan Verifikasi Selfie Harian Driver (Kunci Go Online jika belum selfie)</span>
              </label>
            </div>

            <div class="p-2.5 bg-blue-50/70 rounded-xl border border-blue-200 space-y-2">
              <div class="font-extrabold text-dopen">Plafon Kompensasi & Bantuan Driver (Kas Pusat)</div>
              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label class="flex items-center gap-1 text-[10px] font-bold text-slate-700 cursor-pointer">
                    <input id="fictEn-${z.id}" type="checkbox" ${z.fictitious_order_comp_enabled !== false ? 'checked' : ''} class="accent-blue-600" />
                    <span>Maks Order Fiktif (Rp)</span>
                  </label>
                  <input id="fictMax-${z.id}" type="number" value="${z.fictitious_order_max_comp ?? 50000}" class="dopen-input mt-0.5" />
                </div>
                <div>
                  <label class="flex items-center gap-1 text-[10px] font-bold text-slate-700 cursor-pointer">
                    <input id="tireEn-${z.id}" type="checkbox" ${z.tire_repair_aid_enabled !== false ? 'checked' : ''} class="accent-blue-600" />
                    <span>Maks Ban Bocor/Rusak (Rp)</span>
                  </label>
                  <input id="tireMax-${z.id}" type="number" value="${z.tire_repair_max_aid ?? 15000}" class="dopen-input mt-0.5" />
                </div>
              </div>
              <div><span class="text-[9px] text-slate-500 font-bold">Kompensasi Batal Sepihak (%)</span><input id="compPct-${z.id}" type="number" value="${z.cancel_compensation_pct ?? 40}" class="dopen-input" /></div>
            </div>

            <div class="p-2.5 bg-white rounded-xl border border-blue-200 space-y-2">
              <div class="font-extrabold text-dopen">Distribusi Order & Jadwal Auto-Dispatch Adil</div>
              <div class="grid grid-cols-3 gap-1.5">
                <select id="dispMode-${z.id}" class="dopen-input">
                  <option value="open_radar" ${z.dispatch_mode !== 'auto_fair' ? 'selected' : ''}>Normal (Rebutan)</option>
                  <option value="auto_fair" ${z.dispatch_mode === 'auto_fair' ? 'selected' : ''}>Auto-Dispatch Adil</option>
                </select>
                <div><span class="text-[9px] text-slate-400">Jam Mulai Adil</span><input id="fairStart-${z.id}" type="number" min="0" max="23" value="${z.fair_dispatch_start_hour ?? 11}" class="dopen-input" /></div>
                <div><span class="text-[9px] text-slate-400">Jam Selesai Adil</span><input id="fairEnd-${z.id}" type="number" min="0" max="23" value="${z.fair_dispatch_end_hour ?? 14}" class="dopen-input" /></div>
              </div>
              <label class="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                <input id="fairForce-${z.id}" type="checkbox" ${z.fair_dispatch_active ? 'checked' : ''} class="accent-blue-600" />
                <span>Aktifkan Auto-Dispatch Adil Sekarang (Manual)</span>
              </label>
            </div>

            <div class="p-2.5 bg-amber-50/80 rounded-xl border border-amber-300 space-y-2">
              <div class="font-extrabold text-amber-900">Pembatasan Jam Rawan & Darurat Keamanan</div>
              <label class="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                <input id="curfewEn-${z.id}" type="checkbox" ${z.curfew_enabled ? 'checked' : ''} class="accent-amber-600" />
                <span>Aktifkan Mode Nonaktif / Jam Rawan di ${z.zone_name}</span>
              </label>
              <div class="grid grid-cols-2 gap-1.5">
                <div><span class="text-[9px] text-slate-500">Jam Mulai Rawan</span><input id="curfewS-${z.id}" type="number" min="0" max="23" value="${z.curfew_start_hour ?? 22}" class="dopen-input" /></div>
                <div><span class="text-[9px] text-slate-500">Jam Selesai Rawan</span><input id="curfewE-${z.id}" type="number" min="0" max="23" value="${z.curfew_end_hour ?? 5}" class="dopen-input" /></div>
              </div>
              <input id="curfewMsg-${z.id}" type="text" value="${(z.curfew_notice || '').replace(/"/g, '&quot;')}" placeholder="Pesan santun ke pelanggan & driver..." class="dopen-input" />
            </div>

            <div class="p-2.5 bg-white rounded-xl border border-slate-200">
              <div class="font-extrabold text-slate-800 mb-1.5">Layanan Aktif di ${z.zone_name}:</div>
              <div class="grid grid-cols-2 gap-1.5">
                ${ALL_SERVICE_FLAGS.map(sf => `
                  <label class="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 cursor-pointer">
                    <input type="checkbox" id="svc-${z.id}-${sf.key}" ${svcFlags[sf.key] ? 'checked' : ''} class="accent-blue-600" />
                    <span>${sf.label}</span>
                  </label>
                `).join('')}
              </div>
            </div>

            <button onclick="updateZoneConfig('${z.id}', '${z.zone_name}')" class="w-full bg-dopen text-white py-2.5 rounded-xl font-extrabold border border-amber-400 shadow">Simpan Semua Pengaturan ${z.zone_name}</button>
          </div>
        `;
      }).join('')}
    </div>

    <div class="bg-white border-2 border-amber-400 rounded-2xl p-4 mb-4 space-y-3 text-xs shadow-sm">
      <div class="font-black text-sm text-dopen">Zona Tarif Khusus: Jalan Rusak & Medan Berbukit</div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
        <select id="terrainZoneId" class="dopen-input">
          ${allZones.map(z => `<option value="${z.id}">${z.zone_name}</option>`).join('')}
        </select>
        <input id="terrainAreaName" type="text" placeholder="Nama Lokasi / Jalan (cth: Bukit Naikolan, Jalan Rusak)" class="dopen-input" />
        <select id="terrainType" class="dopen-input">
          <option value="steep_hill">Medan Berbukit / Tanjakan</option>
          <option value="damaged_road">Jalan Rusak / Berlubang</option>
        </select>
        <div class="grid grid-cols-2 gap-1.5">
          <select id="terrainSurType" class="dopen-input">
            <option value="percent">Tambahan (%)</option>
            <option value="fixed">Tambahan (Rp)</option>
          </select>
          <input id="terrainSurVal" type="number" value="15" placeholder="Nilai (cth: 15 atau 3000)" class="dopen-input" />
        </div>
        <input id="terrainLat" type="number" step="any" placeholder="Latitude Titik" class="dopen-input" />
        <div class="grid grid-cols-2 gap-1.5">
          <input id="terrainLng" type="number" step="any" placeholder="Longitude Titik" class="dopen-input" />
          <input id="terrainRad" type="number" step="0.1" value="1.0" placeholder="Radius KM" class="dopen-input" />
        </div>
      </div>
      <button onclick="addTerrainSurcharge()" class="w-full bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400">+ Tambah Zona Medan Khusus</button>

      <div class="space-y-2 pt-2 border-t border-slate-100">
        ${terrains.map(t => `
          <div class="p-2.5 bg-slate-50 border border-slate-200 rounded-xl flex justify-between items-center">
            <div>
              <div class="font-extrabold text-slate-800">${t.area_name} <span class="text-[10px] text-amber-700">(${t.terrain_type === 'damaged_road' ? 'Jalan Rusak' : 'Medan Berbukit'})</span></div>
              <div class="text-[10px] text-slate-500">${zoneMap[t.zone_id] || 'Wilayah'} • Radius ${t.radius_km} km • +${t.surcharge_type === 'fixed' ? moneyFmt(t.surcharge_value) : t.surcharge_value + '%'}</div>
            </div>
            <button onclick="deleteTerrainSurcharge('${t.id}', '${t.area_name.replace(/'/g, '')}')" class="px-2.5 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-[10px]">Hapus</button>
          </div>
        `).join('') || '<p class="text-[11px] text-slate-400 text-center py-2">Belum ada zona jalan rusak atau berbukit yang ditambahkan.</p>'}
      </div>
    </div>

    <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-4">
      <div class="bg-amber-50 border-2 border-amber-400 rounded-2xl p-4 space-y-2 text-xs">
        <div class="font-extrabold text-slate-900">${DOPEN_ICONS.pin} Pengumuman Pin Global</div>
        <textarea id="pinnedNoticeInput" rows="2" placeholder="Ketik info update aplikasi..." class="dopen-input">${pinnedAnnouncement}</textarea>
        <div class="grid grid-cols-2 gap-2">
          <button onclick="clearPinnedNotice()" class="bg-slate-200 text-slate-700 font-bold py-2 rounded-xl">Hapus Pin</button>
          <button onclick="savePinnedNotice()" class="bg-dopen text-white font-extrabold py-2 rounded-xl border border-amber-400">Pasang Pin</button>
        </div>
      </div>

      <div class="bg-blue-50/70 border-2 border-amber-400 rounded-2xl p-4 space-y-2 text-xs">
        <div class="font-extrabold text-dopen">${DOPEN_ICONS.camera} Background Halaman Login</div>
        ${bgSetting?.setting_value ? `<img src="${bgSetting.setting_value}" class="w-full h-20 object-cover rounded-xl border border-amber-300" />` : ''}
        <label class="block border-2 border-dashed border-amber-400 bg-white rounded-xl p-2 text-center cursor-pointer font-bold text-slate-700">
          <span id="loginBgLabel">Pilih Foto Background</span>
          <input id="loginBgInput" type="file" accept="image/*" onchange="document.getElementById('loginBgLabel').innerText = this.files[0]?.name || 'Foto dipilih'" class="hidden" />
        </label>
        <div class="grid grid-cols-2 gap-2">
          ${bgSetting?.setting_value ? `<button onclick="resetLoginBackground()" class="bg-slate-200 text-slate-700 font-bold py-2 rounded-xl">Hapus Foto</button>` : '<div></div>'}
          <button id="btnSaveLoginBg" onclick="saveLoginBackground()" class="bg-dopen text-white font-extrabold py-2 rounded-xl border border-amber-400">Simpan Background</button>
        </div>
      </div>
    </div>

    <div class="flex justify-end pt-2">
      <button onclick="logoutUser()" class="px-6 py-2.5 rounded-2xl bg-red-50 hover:bg-red-600 text-red-700 hover:text-white border-2 border-red-200 hover:border-red-600 font-extrabold text-xs transition flex items-center gap-2 shadow-sm">
        <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
        <span>Keluar Akun Super Admin</span>
      </button>
    </div>
  `;
}

async function assignCityAdminRole(targetRole) {
  const userSel = document.getElementById('rbacUserSelect');
  const zoneSel = document.getElementById('rbacZoneSelect');
  if (!userSel || !userSel.value) return showDopenToast('Pilih pengguna terlebih dahulu!', 'error');

  const userName = userSel.options[userSel.selectedIndex].text;
  const zoneId = targetRole === 'city_admin' ? zoneSel.value : null;
  const zoneName = zoneSel?.options[zoneSel.selectedIndex]?.text || '-';

  const { error } = await window.sb.from('profiles').update({ role: targetRole, assigned_zone_id: zoneId }).eq('id', userSel.value);
  if (error) return showDopenAlert('Gagal Ubah RBAC', error.message);

  await logAdminActivity('UPDATE_RBAC', userName, targetRole === 'city_admin' ? `Diangkat menjadi City Admin (${zoneName})` : 'Akses City Admin dicabut', zoneId);
  showDopenToast(targetRole === 'city_admin' ? 'City Admin berhasil diangkat!' : 'Akses City Admin dicabut.');
  renderProfileTab();
}

async function updateZoneConfig(zoneId, zoneName) {
  const radKm = Math.max(5, Number(document.getElementById(`radKm-${zoneId}`).value) || 35);
  const maxDrv = Math.max(1, Number(document.getElementById(`maxDrv-${zoneId}`).value) || 50);
  const emgPhone = (document.getElementById(`emgPhone-${zoneId}`)?.value || '110').trim();
  const comm = Math.min(50, Math.max(0, Number(document.getElementById(`commPct-${zoneId}`).value) || 15));
  const comp = Math.min(80, Math.max(0, Number(document.getElementById(`compPct-${zoneId}`).value) || 40));
  const baseBike = Math.max(2000, Number(document.getElementById(`baseBike-${zoneId}`).value) || 5000);
  const kmBike = Math.max(1000, Number(document.getElementById(`kmBike-${zoneId}`).value) || 2500);

  const hqAcc = (document.getElementById(`hqAcc-${zoneId}`)?.value || 'Rekening Resmi Dopen (1 Pintu Pusat)').trim();
  const dailyCap = Math.max(50000, Number(document.getElementById(`dailyCap-${zoneId}`)?.value) || 500000);
  const selfieChk = document.getElementById(`selfieChk-${zoneId}`)?.checked ?? false;

  const fictEn = document.getElementById(`fictEn-${zoneId}`)?.checked ?? true;
  const fictMax = Math.max(0, Number(document.getElementById(`fictMax-${zoneId}`)?.value) || 50000);
  const tireEn = document.getElementById(`tireEn-${zoneId}`)?.checked ?? true;
  const tireMax = Math.max(0, Number(document.getElementById(`tireMax-${zoneId}`)?.value) || 15000);

  const dispMode = document.getElementById(`dispMode-${zoneId}`).value;
  const fairStart = Number(document.getElementById(`fairStart-${zoneId}`).value) || 11;
  const fairEnd = Number(document.getElementById(`fairEnd-${zoneId}`).value) || 14;
  const fairForce = document.getElementById(`fairForce-${zoneId}`).checked;

  const curfewEn = document.getElementById(`curfewEn-${zoneId}`).checked;
  const curfewS = Number(document.getElementById(`curfewS-${zoneId}`).value) || 22;
  const curfewE = Number(document.getElementById(`curfewE-${zoneId}`).value) || 5;
  const curfewMsg = document.getElementById(`curfewMsg-${zoneId}`).value.trim();

  const servicesObj = {};
  ALL_SERVICE_FLAGS.forEach(sf => {
    const chk = document.getElementById(`svc-${zoneId}-${sf.key}`);
    servicesObj[sf.key] = chk ? chk.checked : false;
  });

  await window.sb.from('service_zones').update({
    radius_km: radKm,
    max_online_drivers: maxDrv,
    emergency_phone: emgPhone,
    commission_pct: comm,
    cancel_compensation_pct: comp,
    base_fare_bike: baseBike,
    per_km_bike: kmBike,
    hq_bank_account: hqAcc,
    daily_admin_approval_cap: dailyCap,
    selfie_check_enabled: selfieChk,
    fictitious_order_comp_enabled: fictEn,
    fictitious_order_max_comp: fictMax,
    tire_repair_aid_enabled: tireEn,
    tire_repair_max_aid: tireMax,
    dispatch_mode: dispMode,
    fair_dispatch_start_hour: fairStart,
    fair_dispatch_end_hour: fairEnd,
    fair_dispatch_active: fairForce,
    curfew_enabled: curfewEn,
    curfew_start_hour: curfewS,
    curfew_end_hour: curfewE,
    curfew_notice: curfewMsg || undefined,
    enabled_services: servicesObj
  }).eq('id', zoneId);

  await logAdminActivity('UPDATE_CITY_CONFIG', zoneName, `Plafon harian ${moneyFmt(dailyCap)}, Selfie ${selfieChk}, Radius ${radKm}km`, zoneId);
  showDopenToast(`Semua pengaturan ${zoneName} berhasil disimpan!`);
  renderProfileTab();
}

async function createNewZone() {
  const name = document.getElementById('newZoneName').value.trim();
  const lat = Number(document.getElementById('newZoneLat').value);
  const lng = Number(document.getElementById('newZoneLng').value);
  const rad = Math.max(5, Number(document.getElementById('newZoneRadius')?.value) || 35);
  if (!name || !lat || !lng) return showDopenToast('Isi nama wilayah, Latitude, dan Longitude.', 'error');

  const { data } = await window.sb.from('service_zones').insert([{
    zone_name: name, center_lat: lat, center_lng: lng, radius_km: rad, max_online_drivers: 40, is_active: true,
    base_fare_bike: 5000, per_km_bike: 2500, min_fare_bike: 8000,
    base_fare_car: 10000, per_km_car: 4500, min_fare_car: 15000,
    commission_pct: 15, cancel_compensation_pct: 40, daily_admin_approval_cap: 500000,
    dispatch_mode: 'open_radar', fair_dispatch_active: false,
    enabled_services: { ojek_motor: true, mobil: true, kurir_barang: true, dopen_food: true, titip_belanja: true, isi_galon: false }
  }]).select().single();

  await logAdminActivity('CREATE_CITY', name, `Wilayah baru dibuka di (${lat}, ${lng}) radius ${rad}km`, data?.id);
  showDopenToast(`Wilayah ${name} resmi aktif!`);
  renderProfileTab();
}

async function addTerrainSurcharge() {
  const zoneId = document.getElementById('terrainZoneId').value;
  const areaName = document.getElementById('terrainAreaName').value.trim();
  const terrainType = document.getElementById('terrainType').value;
  const surType = document.getElementById('terrainSurType').value;
  const surVal = Number(document.getElementById('terrainSurVal').value) || 0;
  const lat = Number(document.getElementById('terrainLat').value);
  const lng = Number(document.getElementById('terrainLng').value);
  const rad = Math.max(0.2, Number(document.getElementById('terrainRad').value) || 1.0);

  if (!areaName || !lat || !lng || surVal <= 0) {
    return showDopenToast('Lengkapi nama lokasi, koordinat Lat/Lng, dan nilai tarif tambahan!', 'error');
  }

  const { error } = await window.sb.from('zone_terrain_surcharges').insert([{
    zone_id: zoneId,
    area_name: areaName,
    terrain_type: terrainType,
    center_lat: lat,
    center_lng: lng,
    radius_km: rad,
    surcharge_type: surType,
    surcharge_value: surVal,
    is_active: true
  }]);

  if (error) return showDopenAlert('Gagal Menambah Zona Medan', error.message);
  await logAdminActivity('ADD_TERRAIN_SURCHARGE', areaName, `${terrainType} (+${surVal}${surType === 'fixed' ? 'Rp' : '%'}) radius ${rad}km`, zoneId);
  showDopenToast(`Zona medan "${areaName}" ditambahkan!`);
  renderProfileTab();
}

async function deleteTerrainSurcharge(id, areaName) {
  await window.sb.from('zone_terrain_surcharges').delete().eq('id', id);
  await logAdminActivity('DELETE_TERRAIN_SURCHARGE', areaName, 'Zona medan dihapus');
  showDopenToast(`Zona "${areaName}" dihapus.`);
  renderProfileTab();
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

async function savePinnedNotice() {
  const text = document.getElementById('pinnedNoticeInput').value.trim();
  if (!text) return showDopenToast('Tulis teks pengumuman terlebih dahulu.', 'error');
  await window.sb.from('app_settings').upsert({ setting_key: 'pinned_notice', setting_value: text, updated_at: new Date().toISOString() });
  pinnedAnnouncement = text;
  await logAdminActivity('SET_PINNED_NOTICE', 'Global', text);
  showDopenToast('Pengumuman pin dipasang!');
  renderProfileTab();
}

async function clearPinnedNotice() {
  await window.sb.from('app_settings').delete().eq('setting_key', 'pinned_notice');
  pinnedAnnouncement = '';
  await logAdminActivity('CLEAR_PINNED_NOTICE', 'Global', 'Pengumuman dihapus');
  showDopenToast('Pengumuman pin dihapus.');
  renderProfileTab();
}

async function saveLoginBackground() {
  const fileEl = document.getElementById('loginBgInput');
  const btn = document.getElementById('btnSaveLoginBg');
  if (!fileEl || !fileEl.files[0]) return showDopenToast('Pilih foto background terlebih dahulu!', 'error');
  btn.disabled = true; btn.innerText = 'Menyimpan...';
  try {
    const bgDataUrl = await compressProductImage(fileEl.files[0], 900);
    await window.sb.from('app_settings').upsert({ setting_key: 'login_bg_url', setting_value: bgDataUrl, updated_at: new Date().toISOString() });
    await logAdminActivity('UPDATE_LOGIN_BG', 'Global', 'Background halaman login diperbarui');
    showDopenToast('Background halaman login diperbarui!');
    renderProfileTab();
  } finally { btn.disabled = false; }
}

async function resetLoginBackground() {
  await window.sb.from('app_settings').delete().eq('setting_key', 'login_bg_url');
  await logAdminActivity('RESET_LOGIN_BG', 'Global', 'Background dikembalikan ke standar');
  showDopenToast('Background login dikembalikan ke standar.');
  renderProfileTab();
}

// =========================================================================
// 5. MODUL MITRA UMKM (LAPAK & ETALASE PRODUK)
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
        <input id="shopNameInput" type="text" placeholder="Nama Lapak / Toko / Warung" class="dopen-input" />
        <select id="shopCatInput" class="dopen-input">
          <option value="Sayur & Bumbu">Sayur & Bumbu</option><option value="Buah Segar">Buah Segar</option>
          <option value="Ikan & Lauk">Ikan & Lauk</option><option value="Kuliner">Kuliner</option>
          <option value="Fashion">Fashion & Tenun</option><option value="Bahan Bangunan">Bahan Bangunan & Material</option>
          <option value="Kios & Sembako">Kios & Sembako</option>
        </select>
        <input id="shopAddrInput" type="text" placeholder="Lokasi Lapak / Toko" class="dopen-input" />
        <button onclick="saveMerchantProfile()" class="w-full bg-dopen text-white font-extrabold py-3 rounded-xl border border-amber-400">Buka Lapak</button>
      </div>
    `;
    return;
  }

  const { data: orders } = await window.sb.from('orders').select('*').eq('merchant_id', shop.id).in('status', ['searching', 'accepted', 'arrived_pickup', 'on_trip']).order('created_at', { ascending: false });

  panel.innerHTML = `
    ${renderEmbeddedUserStrip()}
    <div class="flex justify-between items-center mb-3 pb-2 border-b border-slate-200">
      <div><h3 class="font-extrabold text-base text-slate-800">${shop.shop_name}</h3><p class="text-xs text-amber-600 font-bold">${shop.category}</p></div>
      <button onclick="toggleMerchantOpen('${shop.id}', ${shop.is_open})" class="px-3.5 py-2 rounded-xl text-xs font-extrabold border-2 ${shop.is_open ? 'bg-dopen text-white border-amber-400' : 'bg-slate-200 text-slate-600 border-transparent'}">${shop.is_open ? 'BUKA' : 'TUTUP'}</button>
    </div>
    <div class="space-y-2.5">
      ${(orders || []).map(o => `<div class="p-3.5 bg-blue-50 border-2 border-amber-300 rounded-2xl text-sm"><div class="flex justify-between font-extrabold mb-1"><span class="text-dopen">${o.order_code}</span><span>${moneyFmt(o.food_subtotal)}</span></div><p class="font-bold text-slate-800 mb-1">${o.item_description}</p><p class="text-xs text-slate-500 uppercase font-bold">Status: ${o.status}</p></div>`).join('') || '<p class="text-sm text-slate-400 text-center py-6 bg-slate-50 rounded-2xl">Belum ada pesanan masuk.</p>'}
    </div>
  `;
}

async function saveMerchantProfile() {
  const st = window.DOPEN_STATE;
  const name = document.getElementById('shopNameInput').value.trim();
  const cat = document.getElementById('shopCatInput').value;
  const addr = document.getElementById('shopAddrInput').value.trim();
  if (!name || !addr) return showDopenToast('Nama lapak dan lokasi wajib diisi!', 'error');
  await window.sb.from('merchants').insert([{
    owner_id: st.user.id, shop_name: name, category: cat, address: addr,
    lat: st.pickupCoords.lat, lng: st.pickupCoords.lng, zone_id: st.activeZone?.id || null, is_open: true
  }]);
  showDopenToast('Lapak UMKM berhasil dibuka!');
  renderMerchantOrders();
}

async function toggleMerchantOpen(shopId, current) {
  await window.sb.from('merchants').update({ is_open: !current }).eq('id', shopId);
  renderMerchantOrders();
}

async function addMerchantProduct(merchantId, isBuildingShop = false) {
  const name = document.getElementById('prodNameInput').value.trim();
  const price = Number(document.getElementById('prodPriceInput').value);
  const unit = document.getElementById('prodUnitInput').value;
  const fileInput = document.getElementById('prodPhotoInput');
  const btn = document.getElementById('btnAddProd');
  if (!name || !price) return showDopenToast('Nama dagangan dan harga wajib diisi!', 'error');

  let materialType = null, hasDeliveryFleet = false;
  if (isBuildingShop) {
    const selMat = document.getElementById('materialTypeSelect')?.value;
    materialType = selMat === 'Lainnya' ? (document.getElementById('customMaterialInput')?.value.trim() || 'Material Lainnya') : selMat;
    hasDeliveryFleet = document.getElementById('hasFleetSelect')?.value === 'true';
  }

  btn.disabled = true; btn.innerText = 'Mengunggah...';
  try {
    const compressedImg = fileInput.files[0] ? await compressProductImage(fileInput.files[0]) : null;
    await window.sb.from('merchant_products').insert([{
      merchant_id: merchantId, name, price, unit, material_type: materialType, has_delivery_fleet: hasDeliveryFleet, image_url: compressedImg, is_available: true
    }]);
    showDopenToast('Produk berhasil ditambahkan!');
    renderHistoryTab();
  } finally { btn.disabled = false; }
}

async function toggleProductStock(prodId, current) {
  await window.sb.from('merchant_products').update({ is_available: !current }).eq('id', prodId);
  renderHistoryTab();
}

async function deleteMerchantProduct(prodId) {
  await window.sb.from('merchant_products').delete().eq('id', prodId);
  showDopenToast('Produk dihapus.');
  renderHistoryTab();
}

checkSession();
