// app-admin.js - Inti Dashboard Admin (Dashboard Eksekutif Pusat & Cabang, Peringatan SOS, Peta Radar Full-Screen & Chat Internal)
let adminOrderPeriod = 'monthly';
let selectedChatZoneId = null;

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
// 3. DASHBOARD EKSEKUTIF: SUPER ADMIN & CITY ADMIN (GRAFIK + DETAIL SOS)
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

// Sinkronisasi tombol menu Admin agar 'Pengaturan' dan 'Peta Radar' tidak pernah tertukar
function syncAdminNavButtons() {
  if (typeof isAnyAdmin !== 'function' || !isAnyAdmin()) return;
  const navBtns = document.querySelectorAll('aside button, nav button, [id*="sidebar" i] button, [id*="nav" i] button');
  navBtns.forEach(btn => {
    if (btn.closest('#rolePanel')) return;
    const txt = (btn.innerText || btn.textContent || '').trim().toLowerCase();
    const oc = btn.getAttribute('onclick') || '';
    if (txt.includes('pengaturan') && !oc.includes("'settings'") && !oc.includes('"settings"')) {
      btn.setAttribute('onclick', "switchTab('settings')");
    } else if (txt.includes('peta radar') && !oc.includes("'radar_map'") && !oc.includes('"radar_map"')) {
      btn.setAttribute('onclick', "switchTab('radar_map')");
    }
  });
}

function highlightAdminNavState(targetTab) {
  const containers = document.querySelectorAll('aside, nav, [id*="sidebar" i], [id*="nav" i]');
  containers.forEach(container => {
    if (container.closest('#rolePanel')) return;
    const btns = Array.from(container.querySelectorAll('button[onclick*="switchTab"]'));
    if (!btns.length) return;
    const targetBtn = btns.find(b => (b.getAttribute('onclick') || '').includes(`'${targetTab}'`) || (b.getAttribute('onclick') || '').includes(`"${targetTab}"`));
    if (!targetBtn) return;

    btns.forEach(b => {
      const isTarget = b === targetBtn;
      if (isTarget) {
        b.classList.add('bg-dopen', 'text-white', 'border-amber-400', 'shadow');
        b.classList.remove('text-slate-600', 'text-slate-700', 'bg-transparent');
      } else {
        b.classList.remove('bg-dopen', 'text-white', 'border-amber-400', 'shadow');
        if (!b.className.includes('text-red')) b.classList.add('text-slate-600');
      }
    });
  });

  // Tutup drawer sidebar mobile jika sedang terbuka
  const mobileBackdrop = document.getElementById('mobileSidebarBackdrop') || document.getElementById('sidebarOverlay');
  if (mobileBackdrop && !mobileBackdrop.classList.contains('hidden')) {
    mobileBackdrop.click();
  }
}

// Kunci routing tab Admin secara pasti (mencegah Pengaturan tertukar ke Peta Radar)
if (typeof switchTab === 'function' && !window._dopenRadarSwitchPatched) {
  window._dopenRadarSwitchPatched = true;
  const origSwitchTab = switchTab;
  window.switchTab = function(tabId) {
    syncAdminNavButtons();

    if (typeof isAnyAdmin === 'function' && isAnyAdmin()) {
      if (tabId === 'settings') {
        toggleAdminRadarPanel(false, true);
        toggleCustomerMapPicker(false);
        highlightAdminNavState('settings');
        if (window.DOPEN_STATE) window.DOPEN_STATE.activeTab = 'settings';
        if (typeof renderAdminSettingsTab === 'function') return renderAdminSettingsTab();
      }
      if (tabId === 'radar_map') {
        highlightAdminNavState('radar_map');
        if (window.DOPEN_STATE) window.DOPEN_STATE.activeTab = 'radar_map';
        if (typeof renderAdminRadarMapTab === 'function') return renderAdminRadarMapTab();
      }
    }

    if (tabId !== 'radar_map') {
      toggleAdminRadarPanel(false, true);
    }
    return origSwitchTab(tabId);
  };
}

// Pantau render sidebar agar tombol otomatis sinkron setelah login
const _adminNavObserver = new MutationObserver(() => syncAdminNavButtons());
_adminNavObserver.observe(document.body, { childList: true, subtree: true });

checkSession();
