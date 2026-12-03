// app-admin.js - Inti Dashboard Admin (Analitik, SOS, Chat, Peta Radar, Pengaturan Tarif & Komisi Pusat, Audit & Log, Profile)
let adminOrderPeriod = 'monthly';
let adminAuditSubTab = 'orders';
let adminSettingsSubTab = 'pricing'; // 'pricing' | 'ops'
let selectedPricingZoneId = null;
let adminLogCategoryFilter = 'all';
let adminLogSearchQuery = '';
let cachedAdminLogs = [];
let selectedChatZoneId = null;
let pendingMfaFactorId = null;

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
// 1. CHAT INTERNAL PUSAT <-> ADMIN KOTA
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
// 2. PETA RADAR ADMIN (DENGAN MODE FULL-SCREEN PETA)
// =========================================================================
function toggleAdminRadarPanel(hidePanel, isLeavingRadar = false) {
  const rolePanel = document.getElementById('rolePanel');
  const showBtn = document.getElementById('btnShowRadarPanel');
  if (!rolePanel) return;

  if (hidePanel) {
    rolePanel.classList.add('hidden');
    if (showBtn) {
      showBtn.classList.remove('hidden');
      showBtn.classList.add('flex');
    }
  } else {
    rolePanel.classList.remove('hidden');
    if (showBtn) {
      showBtn.classList.add('hidden');
      showBtn.classList.remove('flex');
    }
    if (isLeavingRadar && isAnyAdmin() && isDesktopViewport()) {
      rolePanel.classList.remove('lg:w-[380px]', 'lg:shrink-0');
      rolePanel.classList.add('lg:flex-1', 'lg:w-auto');
    }
  }

  if (window.dopenMap) {
    setTimeout(() => window.dopenMap.invalidateSize(true), 180);
  }
}

async function renderAdminRadarMapTab() {
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');
  const isSuper = isSuperAdmin();
  const myZoneId = st.profile?.assigned_zone_id;

  if (panel && isDesktopViewport()) {
    panel.classList.remove('hidden', 'lg:flex-1', 'lg:w-auto', 'lg:w-[460px]');
    panel.classList.add('lg:w-[380px]', 'lg:shrink-0');
  }
  const showBtn = document.getElementById('btnShowRadarPanel');
  if (showBtn) {
    showBtn.classList.add('hidden');
    showBtn.classList.remove('flex');
  }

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
      <div class="flex justify-between items-center gap-2">
        <span class="font-black text-sm text-dopen">Peta Radar Operasional</span>
        <button onclick="toggleAdminRadarPanel(true)" title="Sembunyikan panel untuk peta penuh" class="px-3 py-1.5 rounded-xl bg-dopen hover:bg-blue-700 text-white border border-amber-400 font-black text-[11px] shadow-sm shrink-0">
          ⛶ Full Peta
        </button>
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
      window.dopenMap.invalidateSize(true);
      loadOnlineDriversOnMap();
    }, 220);
  }
}

// =========================================================================
// 3. DASHBOARD MURNI DATA: SUPER ADMIN & CITY ADMIN (GRAFIK + DETAIL SOS)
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
                <button onclick="switchTab('settings')" class="px-3 py-1.5 rounded-xl bg-amber-400 text-slate-900 font-black text-[10px] shadow">Pengaturan Kota</button>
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

        <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 animate-dopen-card">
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
      `;
      return;
    }

    // ---------------- TAMPILAN DATA EKSEKUTIF SUPER ADMIN (PUSAT) ----------------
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

    const globalLast7Days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const dayLabel = d.toLocaleDateString('id-ID', { weekday: 'short' });
      const cnt = allOrders.filter(o => (o.created_at || '').startsWith(key)).length;
      globalLast7Days.push({ key, dayLabel, count: cnt });
    }
    const maxGlobal7Day = Math.max(1, ...globalLast7Days.map(x => x.count));

    const globalSvcMap = {};
    allOrders.forEach(o => {
      const k = o.service_type || 'ojek_motor';
      globalSvcMap[k] = (globalSvcMap[k] || 0) + 1;
    });
    const globalSvcBreakdown = Object.entries(globalSvcMap)
      .map(([key, count]) => ({
        key,
        label: SERVICE_LABEL_MAP[key] || key,
        count,
        pct: allOrders.length ? Math.round((count / allOrders.length) * 100) : 0
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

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
        <div class="bg-gradient-to-br from-[#04183B] via-[#0B3E8C] to-[#1264D8] text-white rounded-3xl p-5 border-2 border-amber-400 shadow-xl flex flex-col justify-between">
          <div class="flex justify-between items-start gap-2">
            <div>
              <span class="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-900 text-[9px] font-black uppercase">EXECUTIVE HQ • PUSAT</span>
              <div class="text-[10px] font-extrabold text-blue-200 uppercase tracking-widest mt-2">Total Pendapatan Platform</div>
              <div class="text-3xl font-black mt-0.5 tracking-tight">${moneyFmt(totalPlatformRevenue)}</div>
              <div class="text-[11px] text-blue-200 mt-1">Omzet Bruto: <strong class="text-white">${moneyFmt(totalGrossOmzet)}</strong> • Kas 1 Pintu: <strong class="text-amber-200">${moneyFmt(totalReceivedHq)}</strong></div>
            </div>
            <span class="px-3 py-1 rounded-xl bg-white/15 border border-amber-300/60 text-[11px] font-black text-amber-200 shrink-0">${allOnline.length} Online</span>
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

      <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-4 animate-dopen-card">
        <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 shadow-sm">
          <div class="flex justify-between items-center mb-3">
            <div>
              <div class="text-xs font-black text-slate-800">Grafik Tren Order Global (7 Hari Terakhir)</div>
              <div class="text-[10px] text-slate-500">Gabungan seluruh wilayah operasional Dopen</div>
            </div>
            <span class="px-2 py-0.5 rounded-lg bg-blue-50 text-dopen font-black text-[10px]">7 HARI</span>
          </div>
          <div class="flex items-end justify-between gap-2 h-36 pt-4 px-1 border-b border-slate-100">
            ${globalLast7Days.map(d => {
              const heightPct = Math.max(10, Math.round((d.count / maxGlobal7Day) * 100));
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
              <div class="text-xs font-black text-slate-800">Infografis Proporsi Layanan Nasional</div>
              <div class="text-[10px] text-slate-500">Distribusi minat layanan pelanggan di seluruh kota</div>
            </div>
            <span class="px-2 py-0.5 rounded-lg bg-amber-50 text-amber-800 font-black text-[10px]">${allOrders.length} TOTAL</span>
          </div>
          <div class="space-y-2.5">
            ${globalSvcBreakdown.map(sv => `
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
        <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 shadow-sm">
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

        <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 shadow-sm">
          <div class="flex justify-between items-center mb-3">
            <span class="text-xs font-black text-slate-800">Performa & Status Shift Admin Kota</span>
            <button onclick="adminSettingsSubTab='ops'; switchTab('settings');" class="text-[11px] font-extrabold text-dopen underline">+ Kelola RBAC</button>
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
            `).join('') || '<p class="text-xs text-slate-400 text-center py-4">Belum ada akun City Admin. Angkat di menu Pengaturan.</p>'}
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

// =========================================================================
// 4. MENU PENGATURAN (ADMIN KOTA: OPERASIONAL | SUPER ADMIN: TARIF & KOMISI + OPS)
// =========================================================================
async function renderAdminSettingsTab() {
  toggleCustomerMapPicker(false);
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');
  const isSuper = isSuperAdmin();

  if (typeof setDopenLoading === 'function') setDopenLoading(true);
  try {
    if (!isSuper) {
      const myZoneId = st.profile?.assigned_zone_id;
      const { data: myZone } = myZoneId
        ? await window.sb.from('service_zones').select('*').eq('id', myZoneId).single()
        : { data: null };

      if (!myZone) {
        panel.innerHTML = `
          ${renderEmbeddedUserStrip()}
          <div class="bg-amber-50 border-2 border-amber-400 rounded-3xl p-6 text-center text-xs text-amber-900 font-bold">
            Wilayah tugas Admin Kota Anda belum ditetapkan oleh Super Admin.
          </div>
        `;
        return;
      }

      const cityName = myZone.zone_name;
      panel.innerHTML = `
        ${renderEmbeddedUserStrip()}
        <div class="bg-gradient-to-r from-[#051E4A] to-[#1264D8] text-white rounded-3xl p-4 mb-4 border-2 border-amber-400 shadow-md animate-dopen-card">
          <div class="text-[10px] font-black uppercase tracking-widest text-amber-300">Pusat Kendali Wilayah</div>
          <h3 class="text-lg font-black">Pengaturan Operasional • ${cityName}</h3>
          <div class="text-[11px] text-blue-200 mt-0.5">Atur mode distribusi order, pembatasan jam rawan, dan pengumuman lokal kota. (Tarif & Komisi dikendalikan Pusat)</div>
        </div>

        <div class="bg-white border-2 border-slate-200 rounded-3xl p-5 space-y-4 text-xs shadow-sm animate-dopen-card">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div class="p-4 bg-blue-50/60 rounded-2xl border border-blue-200 space-y-2.5">
              <div class="font-black text-dopen text-sm">Mode Distribusi Order</div>
              <select id="cityDispatchMode-${myZone.id}" class="dopen-input">
                <option value="open_radar" ${myZone.dispatch_mode !== 'auto_fair' ? 'selected' : ''}>Mode Normal (Rebutan Radar)</option>
                <option value="auto_fair" ${myZone.dispatch_mode === 'auto_fair' ? 'selected' : ''}>Auto-Dispatch Adil (Antrean & Jarak)</option>
              </select>
              <label class="flex items-center gap-2 font-bold text-slate-700 pt-1 cursor-pointer">
                <input id="cityFairActive-${myZone.id}" type="checkbox" ${myZone.fair_dispatch_active ? 'checked' : ''} class="accent-blue-600" />
                <span>Paksa Aktifkan Auto-Dispatch Adil Sekarang</span>
              </label>
            </div>

            <div class="p-4 bg-amber-50/70 rounded-2xl border border-amber-300 space-y-2.5">
              <div class="font-black text-amber-900 text-sm">Status Jam Rawan / Darurat Keamanan</div>
              <label class="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                <input id="cityCurfewEnabled-${myZone.id}" type="checkbox" ${myZone.curfew_enabled ? 'checked' : ''} class="accent-amber-600" />
                <span>Nonaktifkan Layanan (Darurat / Jam Rawan)</span>
              </label>
              <div class="grid grid-cols-2 gap-2">
                <div><span class="text-[10px] text-slate-500 font-bold">Mulai Jam (0-23)</span><input id="cityCurfewStart-${myZone.id}" type="number" min="0" max="23" value="${myZone.curfew_start_hour ?? 22}" class="dopen-input mt-0.5" /></div>
                <div><span class="text-[10px] text-slate-500 font-bold">Selesai Jam (0-23)</span><input id="cityCurfewEnd-${myZone.id}" type="number" min="0" max="23" value="${myZone.curfew_end_hour ?? 5}" class="dopen-input mt-0.5" /></div>
              </div>
            </div>
          </div>

          <div class="space-y-3 pt-1">
            <div>
              <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Pesan Santun Saat Layanan Nonaktif / Jam Rawan</label>
              <input id="cityCurfewNotice-${myZone.id}" type="text" value="${(myZone.curfew_notice || '').replace(/"/g, '&quot;')}" placeholder="Pesan santun ke pelanggan & driver saat layanan nonaktif..." class="dopen-input mt-0.5" />
            </div>
            <div>
              <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Pengumuman Lokal Kota (Tampil di HP Driver & Pelanggan ${cityName})</label>
              <input id="cityLocalNotice-${myZone.id}" type="text" value="${(myZone.city_notice || '').replace(/"/g, '&quot;')}" placeholder="cth: Info pengalihan jalan, cuaca ekstrem, atau jam layanan posko..." class="dopen-input mt-0.5" />
            </div>
          </div>

          <button onclick="saveCityOperationsControl('${myZone.id}', '${cityName}')" class="w-full bg-dopen hover:bg-blue-700 text-white font-extrabold py-3 rounded-2xl border-2 border-amber-400 shadow text-xs transition">
            Simpan Semua Pengaturan ${cityName}
          </button>
        </div>
      `;
      return;
    }

    // ---------------- PENGATURAN SUPER ADMIN (2 SUB-TAB) ----------------
    const [{ data: zones }, { data: bgSetting }, { data: usersList }, { data: terrainList }] = await Promise.all([
      window.sb.from('service_zones').select('*').order('created_at', { ascending: true }),
      window.sb.from('app_settings').select('setting_value').eq('setting_key', 'login_bg_url').single(),
      window.sb.from('profiles').select('id, full_name, role, assigned_zone_id').order('full_name', { ascending: true }),
      window.sb.from('zone_terrain_surcharges').select('*').order('created_at', { ascending: false })
    ]);

    const allZones = zones || [];
    const zoneMap = Object.fromEntries(allZones.map(z => [z.id, z.zone_name]));
    const candidates = (usersList || []).filter(u => u.id !== st.user.id && u.role !== 'super_admin');
    const terrains = terrainList || [];

    if (!selectedPricingZoneId && allZones.length > 0) selectedPricingZoneId = allZones[0].id;
    const pz = allZones.find(z => z.id === selectedPricingZoneId) || allZones[0] || null;

    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}

      <div class="bg-gradient-to-r from-[#051E4A] to-[#1264D8] text-white rounded-3xl p-4 mb-4 border-2 border-amber-400 shadow-md flex flex-wrap justify-between items-center gap-3 animate-dopen-card">
        <div>
          <div class="text-[10px] font-black uppercase tracking-widest text-amber-300">Pusat Kendali Sistem Global</div>
          <h3 class="text-lg font-black">Pengaturan Tarif, Komisi & Multi-Kota</h3>
          <div class="text-[11px] text-blue-200 mt-0.5">Kendali penuh Super Admin untuk kebijakan harga per wilayah, komisi, dan operasional cabang.</div>
        </div>
        <div class="flex gap-1.5 bg-white/15 p-1 rounded-2xl border border-white/25">
          <button onclick="adminSettingsSubTab='pricing'; renderAdminSettingsTab();" class="px-3.5 py-2 rounded-xl text-xs font-black transition ${adminSettingsSubTab === 'pricing' ? 'bg-amber-400 text-slate-900 shadow' : 'text-white hover:bg-white/10'}">Tarif & Komisi (Pusat)</button>
          <button onclick="adminSettingsSubTab='ops'; renderAdminSettingsTab();" class="px-3.5 py-2 rounded-xl text-xs font-black transition ${adminSettingsSubTab === 'ops' ? 'bg-amber-400 text-slate-900 shadow' : 'text-white hover:bg-white/10'}">Operasional, Kota & RBAC</button>
        </div>
      </div>

      ${adminSettingsSubTab === 'pricing' ? `
        ${pz ? `
          <div class="bg-white border-2 border-amber-400 rounded-3xl p-5 mb-4 shadow-sm space-y-4 text-xs animate-dopen-card">
            <div class="flex flex-wrap justify-between items-center gap-2 pb-3 border-b border-slate-200">
              <div>
                <span class="px-2 py-0.5 rounded bg-dopen text-white font-black text-[9px] uppercase">KHUSUS ADMIN PUSAT</span>
                <div class="text-base font-black text-slate-900 mt-1">Kebijakan Tarif & Komisi • ${pz.zone_name}</div>
              </div>
              <select onchange="selectedPricingZoneId=this.value; renderAdminSettingsTab();" class="px-3.5 py-2 rounded-xl bg-blue-50 text-dopen font-black text-xs border-2 border-amber-400">
                ${allZones.map(z => `<option value="${z.id}" ${z.id === pz.id ? 'selected' : ''}>Wilayah: ${z.zone_name}</option>`).join('')}
              </select>
            </div>

            <div class="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <!-- TARIF MOTOR -->
              <div class="p-4 bg-blue-50/50 border border-blue-200 rounded-2xl space-y-2.5">
                <div class="font-black text-sm text-dopen">1. Tarif Dopen Motor & Kurir</div>
                <div class="grid grid-cols-3 gap-2">
                  <div><label class="text-[10px] font-bold text-slate-500">Tarif Dasar (Rp)</label><input id="pzBaseBike" type="number" value="${pz.base_fare_bike ?? 5000}" class="dopen-input mt-0.5" /></div>
                  <div><label class="text-[10px] font-bold text-slate-500">Tarif / KM (Rp)</label><input id="pzKmBike" type="number" value="${pz.per_km_bike ?? 2500}" class="dopen-input mt-0.5" /></div>
                  <div><label class="text-[10px] font-bold text-slate-500">Tarif Min (Rp)</label><input id="pzMinBike" type="number" value="${pz.min_fare_bike ?? 8000}" class="dopen-input mt-0.5" /></div>
                </div>
              </div>

              <!-- TARIF MOBIL -->
              <div class="p-4 bg-blue-50/50 border border-blue-200 rounded-2xl space-y-2.5">
                <div class="font-black text-sm text-dopen">2. Tarif Dopen Car (Mobil)</div>
                <div class="grid grid-cols-3 gap-2">
                  <div><label class="text-[10px] font-bold text-slate-500">Tarif Dasar (Rp)</label><input id="pzBaseCar" type="number" value="${pz.base_fare_car ?? 10000}" class="dopen-input mt-0.5" /></div>
                  <div><label class="text-[10px] font-bold text-slate-500">Tarif / KM (Rp)</label><input id="pzKmCar" type="number" value="${pz.per_km_car ?? 4500}" class="dopen-input mt-0.5" /></div>
                  <div><label class="text-[10px] font-bold text-slate-500">Tarif Min (Rp)</label><input id="pzMinCar" type="number" value="${pz.min_fare_car ?? 15000}" class="dopen-input mt-0.5" /></div>
                </div>
              </div>

              <!-- SKEMA KOMISI PLATFORM -->
              <div class="p-4 bg-emerald-50/60 border border-emerald-300 rounded-2xl space-y-2.5">
                <div class="font-black text-sm text-emerald-900">3. Skema Komisi Platform (%)</div>
                <div class="grid grid-cols-2 gap-2">
                  <div><label class="text-[10px] font-bold text-slate-600">Komisi Driver Motor (%)</label><input id="pzCommMotor" type="number" min="0" max="50" value="${pz.commission_pct ?? 15}" class="dopen-input mt-0.5" /></div>
                  <div><label class="text-[10px] font-bold text-slate-600">Komisi Mitra UMKM (%)</label><input id="pzCommMerch" type="number" min="0" max="50" value="${pz.merchant_commission_pct ?? 10}" class="dopen-input mt-0.5" /></div>
                  <div><label class="text-[10px] font-bold text-slate-600">Mobil Standar / Polosan (%)</label><input id="pzCommCarStd" type="number" min="0" max="50" value="${pz.car_commission_standard_pct ?? 18}" class="dopen-input mt-0.5" /></div>
                  <div><label class="text-[10px] font-bold text-emerald-800">Mobil Branding Stiker (%)</label><input id="pzCommCarBrand" type="number" min="0" max="50" value="${pz.car_commission_branding_pct ?? 12}" class="dopen-input mt-0.5" /></div>
                </div>
              </div>

              <!-- SKEMA DOPEN KIT & CICILAN -->
              <div class="p-4 bg-amber-50/70 border border-amber-300 rounded-2xl space-y-2.5">
                <div class="font-black text-sm text-amber-900">4. Harga & Skema Cicilan Dopen Kit</div>
                <div class="grid grid-cols-2 gap-2">
                  <div><label class="text-[10px] font-bold text-slate-600">Harga Kit Motor (Rp)</label><input id="pzKitMotor" type="number" value="${pz.kit_price_motor ?? 200000}" class="dopen-input mt-0.5" /></div>
                  <div><label class="text-[10px] font-bold text-slate-600">Harga Car Kit / Polo (Rp)</label><input id="pzKitCar" type="number" value="${pz.kit_price_car ?? 150000}" class="dopen-input mt-0.5" /></div>
                  <div><label class="text-[10px] font-bold text-slate-600">DP Minimum (%)</label><input id="pzKitDp" type="number" min="0" max="100" value="${pz.kit_dp_pct ?? 50}" class="dopen-input mt-0.5" /></div>
                  <div><label class="text-[10px] font-bold text-slate-600">Potong Cicilan / Trip (Rp)</label><input id="pzKitDeduct" type="number" value="${pz.kit_deduct_per_trip ?? 2000}" class="dopen-input mt-0.5" /></div>
                </div>
              </div>
            </div>

            <!-- PROTEKSI & KOMPENSASI -->
            <div class="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5">
              <div class="font-black text-sm text-slate-800">5. Proteksi & Plafon Kompensasi Driver (${pz.zone_name})</div>
              <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                <div>
                  <label class="text-[10px] font-bold text-slate-500">Kompensasi Batal Sepihak (%)</label>
                  <input id="pzCancelComp" type="number" min="0" max="80" value="${pz.cancel_compensation_pct ?? 40}" class="dopen-input mt-0.5" />
                </div>
                <div>
                  <label class="flex items-center gap-1.5 text-[10px] font-bold text-slate-700 cursor-pointer">
                    <input id="pzFictEn" type="checkbox" ${pz.fictitious_order_comp_enabled !== false ? 'checked' : ''} class="accent-blue-600" />
                    <span>Maks Order Fiktif (Rp)</span>
                  </label>
                  <input id="pzFictMax" type="number" value="${pz.fictitious_order_max_comp ?? 50000}" class="dopen-input mt-0.5" />
                </div>
                <div>
                  <label class="flex items-center gap-1.5 text-[10px] font-bold text-slate-700 cursor-pointer">
                    <input id="pzTireEn" type="checkbox" ${pz.tire_repair_aid_enabled !== false ? 'checked' : ''} class="accent-blue-600" />
                    <span>Maks Ban Bocor / Rusak (Rp)</span>
                  </label>
                  <input id="pzTireMax" type="number" value="${pz.tire_repair_max_aid ?? 15000}" class="dopen-input mt-0.5" />
                </div>
              </div>
            </div>

            <button onclick="saveZonePricingConfig('${pz.id}', '${pz.zone_name}')" class="w-full bg-dopen hover:bg-blue-700 text-white font-black py-3.5 rounded-2xl border-2 border-amber-400 shadow text-xs transition">
              Simpan Kebijakan Tarif & Komisi ${pz.zone_name}
            </button>
          </div>
        ` : '<p class="text-xs text-slate-400 text-center py-6">Belum ada wilayah aktif.</p>'}

        <!-- ZONA TARIF KHUSUS: JALAN RUSAK & MEDAN BERBUKIT -->
        <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 mb-4 space-y-3 text-xs shadow-sm animate-dopen-card">
          <div class="font-black text-sm text-dopen">Zona Tarif Khusus: Jalan Rusak & Medan Berbukit</div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
            <select id="terrainZoneId" class="dopen-input">
              ${allZones.map(z => `<option value="${z.id}" ${z.id === pz?.id ? 'selected' : ''}>${z.zone_name}</option>`).join('')}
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
      ` : `
        <!-- SUB-TAB 2: OPERASIONAL, KOTA & RBAC -->
        <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-4 animate-dopen-card">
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

        <h3 class="font-black text-sm text-dopen mb-2.5">Kontrol Operasional, Keseimbangan Driver & Layanan per Kota (${allZones.length})</h3>
        <div class="grid grid-cols-1 xl:grid-cols-2 gap-3 mb-4 animate-dopen-card">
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

                <div class="p-2.5 bg-white rounded-xl border border-slate-200 space-y-2">
                  <div class="font-extrabold text-slate-800">Rekening 1 Pintu, Plafon Harian Admin & Selfie</div>
                  <input id="hqAcc-${z.id}" type="text" value="${(z.hq_bank_account || 'Rekening Resmi Dopen (1 Pintu Pusat)').replace(/"/g, '&quot;')}" placeholder="Info rekening 1 pintu perusahaan" class="dopen-input" />
                  <div>
                    <span class="text-[10px] text-slate-500 font-bold">Batas Plafon Persetujuan Top-Up Harian Admin Kota (Rp)</span>
                    <input id="dailyCap-${z.id}" type="number" value="${z.daily_admin_approval_cap ?? 500000}" class="dopen-input" />
                  </div>
                  <label class="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                    <input id="selfieChk-${z.id}" type="checkbox" ${z.selfie_check_enabled ? 'checked' : ''} class="accent-blue-600" />
                    <span>Wajibkan Verifikasi Selfie Harian Driver</span>
                  </label>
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

                <button onclick="updateZoneConfig('${z.id}', '${z.zone_name}')" class="w-full bg-dopen text-white py-2.5 rounded-xl font-extrabold border border-amber-400 shadow">Simpan Operasional ${z.zone_name}</button>
              </div>
            `;
          }).join('')}
        </div>

        <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-4 animate-dopen-card">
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
      `}
    `;
  } finally {
    if (typeof setDopenLoading === 'function') setDopenLoading(false);
  }
}

async function saveZonePricingConfig(zoneId, zoneName) {
  if (!isSuperAdmin()) return showDopenToast('Hanya Admin Pusat yang dapat mengubah tarif & komisi.', 'error');

  const payload = {
    base_fare_bike: Math.max(1000, Number(document.getElementById('pzBaseBike')?.value) || 5000),
    per_km_bike: Math.max(500, Number(document.getElementById('pzKmBike')?.value) || 2500),
    min_fare_bike: Math.max(2000, Number(document.getElementById('pzMinBike')?.value) || 8000),
    base_fare_car: Math.max(2000, Number(document.getElementById('pzBaseCar')?.value) || 10000),
    per_km_car: Math.max(1000, Number(document.getElementById('pzKmCar')?.value) || 4500),
    min_fare_car: Math.max(5000, Number(document.getElementById('pzMinCar')?.value) || 15000),
    commission_pct: Math.min(50, Math.max(0, Number(document.getElementById('pzCommMotor')?.value) || 15)),
    merchant_commission_pct: Math.min(50, Math.max(0, Number(document.getElementById('pzCommMerch')?.value) || 10)),
    car_commission_standard_pct: Math.min(50, Math.max(0, Number(document.getElementById('pzCommCarStd')?.value) || 18)),
    car_commission_branding_pct: Math.min(50, Math.max(0, Number(document.getElementById('pzCommCarBrand')?.value) || 12)),
    kit_price_motor: Math.max(0, Number(document.getElementById('pzKitMotor')?.value) || 200000),
    kit_price_car: Math.max(0, Number(document.getElementById('pzKitCar')?.value) || 150000),
    kit_dp_pct: Math.min(100, Math.max(0, Number(document.getElementById('pzKitDp')?.value) || 50)),
    kit_deduct_per_trip: Math.max(0, Number(document.getElementById('pzKitDeduct')?.value) || 2000),
    cancel_compensation_pct: Math.min(80, Math.max(0, Number(document.getElementById('pzCancelComp')?.value) || 40)),
    fictitious_order_comp_enabled: document.getElementById('pzFictEn')?.checked ?? true,
    fictitious_order_max_comp: Math.max(0, Number(document.getElementById('pzFictMax')?.value) || 50000),
    tire_repair_aid_enabled: document.getElementById('pzTireEn')?.checked ?? true,
    tire_repair_max_aid: Math.max(0, Number(document.getElementById('pzTireMax')?.value) || 15000)
  };

  const { error } = await window.sb.from('service_zones').update(payload).eq('id', zoneId);
  if (error) return showDopenAlert('Gagal Simpan Tarif', error.message);

  await logAdminActivity(
    'UPDATE_CITY_CONFIG',
    `Tarif & Komisi ${zoneName}`,
    `Motor ${moneyFmt(payload.per_km_bike)}/km (${payload.commission_pct}%), Mobil ${moneyFmt(payload.per_km_car)}/km (Std ${payload.car_commission_standard_pct}% / Brand ${payload.car_commission_branding_pct}%), UMKM ${payload.merchant_commission_pct}%`,
    zoneId
  );
  showDopenToast(`Tarif & Komisi wilayah ${zoneName} berhasil diperbarui!`);
  renderAdminSettingsTab();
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
  renderAdminSettingsTab();
}

// =========================================================================
// 5. TAB RIWAYAT, AUDIT ORDER & LOG PERUBAHAN SISTEM (FILTER + CARI + CSV)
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
                <span class="text-emerald-700 font-bold">Komisi: ${moneyFmt(o.platform_fee)}</span>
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
// 6. TAB PROFILE MURNI AKUN PRIBADI (IDENTITAS, SHIFT & 2FA)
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

// =========================================================================
// 7. AKSI PENGATURAN SUPER ADMIN & IDENTITAS
// =========================================================================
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
  renderAdminSettingsTab();
}

async function updateZoneConfig(zoneId, zoneName) {
  const radKm = Math.max(5, Number(document.getElementById(`radKm-${zoneId}`).value) || 35);
  const maxDrv = Math.max(1, Number(document.getElementById(`maxDrv-${zoneId}`).value) || 50);
  const emgPhone = (document.getElementById(`emgPhone-${zoneId}`)?.value || '110').trim();
  const hqAcc = (document.getElementById(`hqAcc-${zoneId}`)?.value || 'Rekening Resmi Dopen (1 Pintu Pusat)').trim();
  const dailyCap = Math.max(50000, Number(document.getElementById(`dailyCap-${zoneId}`)?.value) || 500000);
  const selfieChk = document.getElementById(`selfieChk-${zoneId}`)?.checked ?? false;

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
    hq_bank_account: hqAcc,
    daily_admin_approval_cap: dailyCap,
    selfie_check_enabled: selfieChk,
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

  await logAdminActivity('UPDATE_CITY_OPS', zoneName, `Plafon harian ${moneyFmt(dailyCap)}, Selfie ${selfieChk}, Radius ${radKm}km`, zoneId);
  showDopenToast(`Pengaturan operasional ${zoneName} berhasil disimpan!`);
  renderAdminSettingsTab();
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
    commission_pct: 15, car_commission_standard_pct: 18, car_commission_branding_pct: 12, merchant_commission_pct: 10,
    cancel_compensation_pct: 40, daily_admin_approval_cap: 500000,
    dispatch_mode: 'open_radar', fair_dispatch_active: false,
    enabled_services: { ojek_motor: true, mobil: true, kurir_barang: true, dopen_food: true, titip_belanja: true, isi_galon: false }
  }]).select().single();

  await logAdminActivity('CREATE_CITY', name, `Wilayah baru dibuka di (${lat}, ${lng}) radius ${rad}km`, data?.id);
  showDopenToast(`Wilayah ${name} resmi aktif!`);
  renderAdminSettingsTab();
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
  renderAdminSettingsTab();
}

async function deleteTerrainSurcharge(id, areaName) {
  await window.sb.from('zone_terrain_surcharges').delete().eq('id', id);
  await logAdminActivity('DELETE_TERRAIN_SURCHARGE', areaName, 'Zona medan dihapus');
  showDopenToast(`Zona "${areaName}" dihapus.`);
  renderAdminSettingsTab();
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
  renderAdminSettingsTab();
}

async function clearPinnedNotice() {
  await window.sb.from('app_settings').delete().eq('setting_key', 'pinned_notice');
  pinnedAnnouncement = '';
  await logAdminActivity('CLEAR_PINNED_NOTICE', 'Global', 'Pengumuman dihapus');
  showDopenToast('Pengumuman pin dihapus.');
  renderAdminSettingsTab();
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
    renderAdminSettingsTab();
  } finally { btn.disabled = false; }
}

async function resetLoginBackground() {
  await window.sb.from('app_settings').delete().eq('setting_key', 'login_bg_url');
  await logAdminActivity('RESET_LOGIN_BG', 'Global', 'Background dikembalikan ke standar');
  showDopenToast('Background login dikembalikan ke standar.');
  renderAdminSettingsTab();
}

// Pastikan panel otomatis kembali normal saat berpindah dari Peta Radar ke tab lain
if (typeof switchTab === 'function' && !window._dopenRadarSwitchPatched) {
  window._dopenRadarSwitchPatched = true;
  const origSwitchTab = switchTab;
  window.switchTab = function(tabId) {
    if (tabId !== 'radar_map') {
      toggleAdminRadarPanel(false, true);
    }
    return origSwitchTab(tabId);
  };
}

checkSession();
