// app-admin-analytics.js - Modul Analisa (RBAC Need-to-Know: Super Admin Full Finansial | Admin Kota Operasional & OPEX Posko Terkunci)
let analyticsZoneFilter = 'all';
let financePeriodFilter = 'this_month'; // 'this_month' | 'last_month' | 'this_year' | 'all'
let financeZoneFilter = 'all';
let cachedFinanceSnapshot = null;

const OPEX_CATEGORIES = [
  'Gaji & Honor Tim',
  'IT, Server & Infrastruktur',
  'Sewa & Utilitas Posko',
  'Pemasaran & Promosi',
  'Atribut & Operasional Mitra',
  'Lain-lain'
];

function classifyBusinessUnit(serviceType) {
  const s = String(serviceType || 'ojek_motor');
  if (s === 'mobil') return 'mobil';
  if (s === 'dopen_food') return 'umkm';
  if (['ojek_motor', 'kurir_barang', 'titip_belanja', 'isi_galon'].includes(s)) return 'motor';
  return 'lainnya';
}

// =========================================================================
// 1. MENU ANALISA UNIT USAHA & KEPADATAN (KOTA: OPERASIONAL | PUSAT: FINANSIAL)
// =========================================================================
async function renderAdminAnalyticsTab() {
  toggleCustomerMapPicker(false);
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');
  const isSuper = isSuperAdmin();
  const myZoneId = st.profile?.assigned_zone_id;

  if (typeof setDopenLoading === 'function') setDopenLoading(true);
  try {
    const orderSelectCols = isSuper
      ? '*'
      : 'id, created_at, zone_id, status, service_type, pickup_address, dropoff_address, cancel_reason';

    const [
      { data: zones },
      { data: orders },
      { data: driverProfiles },
      { data: merchants }
    ] = await Promise.all([
      window.sb.from('service_zones').select('id, zone_name').order('created_at', { ascending: true }),
      window.sb.from('orders').select(orderSelectCols).order('created_at', { ascending: false }).limit(1000),
      window.sb.from('profiles').select('id, role, vehicle_type, assigned_zone_id, driver_verification_status').eq('role', 'driver'),
      window.sb.from('merchants').select('id, zone_id, verification_status, is_open')
    ]);

    const allZones = zones || [];
    const zoneMap = Object.fromEntries(allZones.map(z => [z.id, z.zone_name]));
    const activeZoneId = isSuper ? (analyticsZoneFilter === 'all' ? null : analyticsZoneFilter) : myZoneId;
    const scopeLabel = activeZoneId ? (zoneMap[activeZoneId] || 'Wilayah Cabang') : 'Seluruh Wilayah Nasional';

    const allOrdersRaw = orders || [];
    const list = activeZoneId
      ? allOrdersRaw.filter(o => o.zone_id === activeZoneId)
      : allOrdersRaw;

    const completed = list.filter(o => o.status === 'completed');
    const cancelled = list.filter(o => o.status === 'cancelled');

    // A. UNIT USAHA (MOTOR, MOBIL, UMKM, LAINNYA)
    const verifiedDrivers = (driverProfiles || []).filter(d =>
      d.driver_verification_status === 'verified' && (!activeZoneId || !d.assigned_zone_id || d.assigned_zone_id === activeZoneId)
    );
    const activeMotorDrivers = verifiedDrivers.filter(d => d.vehicle_type !== 'mobil').length;
    const activeCarDrivers = verifiedDrivers.filter(d => d.vehicle_type === 'mobil').length;
    const activeMerchantsCount = (merchants || []).filter(m =>
      m.verification_status === 'verified' && (!activeZoneId || m.zone_id === activeZoneId)
    ).length;

    const unitSummary = {
      motor: { key: 'motor', label: 'Driver Motor & Kurir', activePartners: activeMotorDrivers, orders: 0, gmv: 0, revenue: 0 },
      mobil: { key: 'mobil', label: 'Driver Mobil', activePartners: activeCarDrivers, orders: 0, gmv: 0, revenue: 0 },
      umkm: { key: 'umkm', label: 'Mitra UMKM / Kuliner', activePartners: activeMerchantsCount, orders: 0, gmv: 0, revenue: 0 },
      lainnya: { key: 'lainnya', label: 'Layanan Lainnya', activePartners: null, orders: 0, gmv: 0, revenue: 0 }
    };

    completed.forEach(o => {
      const uKey = classifyBusinessUnit(o.service_type);
      unitSummary[uKey].orders += 1;
      if (isSuper) {
        unitSummary[uKey].gmv += (Number(o.gross_fare) || 0) + (Number(o.food_subtotal) || 0);
        unitSummary[uKey].revenue += Number(o.platform_fee) || 0;
      }
    });

    const unitRows = Object.values(unitSummary);
    const totalUnitRev = unitRows.reduce((s, u) => s + u.revenue, 0);
    const totalUnitGmv = unitRows.reduce((s, u) => s + u.gmv, 0);

    // Matriks Unit Usaha per Kota (Khusus Super Admin tampilan Nasional)
    const cityUnitMatrix = isSuper && !activeZoneId
      ? allZones.map(z => {
          const zComp = allOrdersRaw.filter(o => o.zone_id === z.id && o.status === 'completed');
          const mRev = zComp.filter(o => classifyBusinessUnit(o.service_type) === 'motor').reduce((s, o) => s + (Number(o.platform_fee) || 0), 0);
          const cRev = zComp.filter(o => classifyBusinessUnit(o.service_type) === 'mobil').reduce((s, o) => s + (Number(o.platform_fee) || 0), 0);
          const uRev = zComp.filter(o => classifyBusinessUnit(o.service_type) === 'umkm').reduce((s, o) => s + (Number(o.platform_fee) || 0), 0);
          const lRev = zComp.filter(o => classifyBusinessUnit(o.service_type) === 'lainnya').reduce((s, o) => s + (Number(o.platform_fee) || 0), 0);
          return {
            zoneName: z.zone_name,
            motor: mRev,
            mobil: cRev,
            umkm: uRev,
            lainnya: lRev,
            total: mRev + cRev + uRev + lRev
          };
        }).sort((a, b) => b.total - a.total)
      : [];

    // B. Distribusi Jam Sibuk (00:00 - 23:00)
    const hourCounts = Array(24).fill(0);
    list.forEach(o => {
      if (o.created_at) {
        const h = new Date(o.created_at).getHours();
        if (h >= 0 && h < 24) hourCounts[h] += 1;
      }
    });
    const maxHourCount = Math.max(1, ...hourCounts);
    let peakHour = 0;
    hourCounts.forEach((c, idx) => { if (c > hourCounts[peakHour]) peakHour = idx; });

    // C. Pola Hari Ramai (Senin - Minggu)
    const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    const dayCounts = Array(7).fill(0);
    list.forEach(o => {
      if (o.created_at) dayCounts[new Date(o.created_at).getDay()] += 1;
    });
    const orderedDays = [1, 2, 3, 4, 5, 6, 0].map(idx => ({ label: dayNames[idx], count: dayCounts[idx] }));
    const maxDayCount = Math.max(1, ...orderedDays.map(d => d.count));

    // D. Top 10 Titik Paling Padat (Hotspots Pickup & Dropoff)
    const spotMap = {};
    list.forEach(o => {
      const pAddr = (o.pickup_address || '').split(',')[0].trim();
      const dAddr = (o.dropoff_address || '').split(',')[0].trim();
      if (pAddr && pAddr.length > 2) spotMap[pAddr] = (spotMap[pAddr] || 0) + 1;
      if (dAddr && dAddr.length > 2) spotMap[dAddr] = (spotMap[dAddr] || 0) + 1;
    });
    const topSpots = Object.entries(spotMap)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
    const maxSpotCount = Math.max(1, ...(topSpots.map(s => s.count)));

    // E. Metrik Kebijakan Khusus Super Admin
    const totalGross = isSuper ? completed.reduce((s, o) => s + (Number(o.gross_fare) || 0), 0) : 0;
    const aov = isSuper && completed.length ? Math.round(totalGross / completed.length) : 0;

    const custCounts = {};
    if (isSuper) {
      list.forEach(o => {
        if (o.customer_id) custCounts[o.customer_id] = (custCounts[o.customer_id] || 0) + 1;
      });
    }
    const uniqueCust = Object.keys(custCounts).length;
    const repeatCust = Object.values(custCounts).filter(c => c > 1).length;
    const repeatRatePct = uniqueCust ? Math.round((repeatCust / uniqueCust) * 100) : 0;

    const svcProfitMap = {};
    if (isSuper) {
      completed.forEach(o => {
        const k = o.service_type || 'ojek_motor';
        if (!svcProfitMap[k]) svcProfitMap[k] = { count: 0, fee: 0, gross: 0 };
        svcProfitMap[k].count += 1;
        svcProfitMap[k].fee += Number(o.platform_fee) || 0;
        svcProfitMap[k].gross += Number(o.gross_fare) || 0;
      });
    }
    const svcProfitList = Object.entries(svcProfitMap)
      .map(([k, v]) => ({ label: SERVICE_LABEL_MAP[k] || k, ...v }))
      .sort((a, b) => b.fee - a.fee);

    const cancelReasonMap = {};
    cancelled.forEach(o => {
      const r = (o.cancel_reason || 'Tanpa keterangan').trim();
      cancelReasonMap[r] = (cancelReasonMap[r] || 0) + 1;
    });
    const topCancelReasons = Object.entries(cancelReasonMap)
      .map(([reason, count]) => ({
        reason,
        count,
        pct: cancelled.length ? Math.round((count / cancelled.length) * 100) : 0
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}

      <div class="bg-gradient-to-r from-[#051E4A] to-[#1264D8] text-white rounded-3xl p-5 mb-4 border-2 border-amber-400 shadow-lg flex flex-wrap justify-between items-center gap-3 animate-dopen-card">
        <div>
          <div class="text-[10px] font-black uppercase tracking-widest text-amber-300">${isSuper ? 'Data-Driven Intelligence' : 'Analisa Operasional Wilayah'}</div>
          <h3 class="text-lg font-black">${isSuper ? 'Analisa Unit Usaha & Kepadatan' : 'Analisa Kepadatan & Aktivitas Mitra'} • ${scopeLabel}</h3>
          <div class="text-[11px] text-blue-200 mt-0.5">Sampel Data: <strong>${list.length} Order</strong> • Jam Tersibuk: <strong class="text-amber-300">${String(peakHour).padStart(2, '0')}:00 (${hourCounts[peakHour]} order)</strong></div>
        </div>
        ${isSuper ? `
          <select onchange="analyticsZoneFilter=this.value; renderAdminAnalyticsTab();" class="px-3.5 py-2 rounded-xl bg-white text-slate-900 font-extrabold text-xs border-2 border-amber-400">
            <option value="all" ${analyticsZoneFilter === 'all' ? 'selected' : ''}>Semua Wilayah (Nasional)</option>
            ${allZones.map(z => `<option value="${z.id}" ${analyticsZoneFilter === z.id ? 'selected' : ''}>${z.zone_name}</option>`).join('')}
          </select>
        ` : ''}
      </div>

      <!-- UNIT USAHA: SUPER ADMIN (FINANSIAL PENUH) vs ADMIN KOTA (OPERASIONAL MURNI) -->
      <div class="bg-white border-2 border-amber-400 rounded-3xl p-4 mb-4 shadow-sm animate-dopen-card">
        <div class="flex flex-wrap justify-between items-center gap-2 mb-3">
          <div>
            <div class="text-xs font-black text-dopen">
              ${isSuper ? `Pendapatan & Mitra Aktif per Unit Usaha (${scopeLabel})` : `Aktivitas & Mitra Aktif per Unit Usaha (${scopeLabel})`}
            </div>
            <div class="text-[10px] text-slate-500">
              ${isSuper ? 'Rincian kontribusi lini usaha Driver Motor, Mobil, UMKM, dan Layanan Lainnya' : 'Jumlah mitra aktif dan distribusi volume order operasional wilayah (data finansial dikunci khusus Pusat)'}
            </div>
          </div>
          ${isSuper
            ? `<span class="px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 font-black text-[10px]">Total Komisi: ${moneyFmt(totalUnitRev)}</span>`
            : `<span class="px-2.5 py-1 rounded-xl bg-blue-50 text-dopen border border-blue-200 font-black text-[10px]">${completed.length} Order Selesai</span>`}
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left text-[11px]">
            <thead>
              <tr class="text-slate-400 border-b border-slate-200">
                <th class="pb-2 font-extrabold">Unit Usaha</th>
                <th class="pb-2 font-extrabold text-center">Mitra Aktif</th>
                <th class="pb-2 font-extrabold text-center">Order Selesai</th>
                ${isSuper ? `
                  <th class="pb-2 font-extrabold text-right">GMV (Perputaran)</th>
                  <th class="pb-2 font-extrabold text-right">Pendapatan (Komisi)</th>
                  <th class="pb-2 font-extrabold text-right">Share (%)</th>
                ` : `
                  <th class="pb-2 font-extrabold text-right">Porsi Order (%)</th>
                `}
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${unitRows.map(u => {
                const sharePct = isSuper
                  ? (totalUnitRev > 0 ? ((u.revenue / totalUnitRev) * 100).toFixed(1) : '0.0')
                  : (completed.length > 0 ? ((u.orders / completed.length) * 100).toFixed(1) : '0.0');
                return `
                  <tr class="hover:bg-blue-50/40">
                    <td class="py-2.5 font-black text-slate-800">${u.label}</td>
                    <td class="py-2.5 text-center font-bold text-dopen">${u.activePartners !== null ? `${u.activePartners} Aktif` : '-'}</td>
                    <td class="py-2.5 text-center font-bold text-slate-700">${u.orders}</td>
                    ${isSuper ? `
                      <td class="py-2.5 text-right font-semibold text-slate-600">${moneyFmt(u.gmv)}</td>
                      <td class="py-2.5 text-right font-black text-emerald-700">${moneyFmt(u.revenue)}</td>
                    ` : ''}
                    <td class="py-2.5 text-right">
                      <span class="px-2 py-0.5 rounded-lg bg-blue-50 text-dopen font-black text-[10px]">${sharePct}%</span>
                    </td>
                  </tr>
                `;
              }).join('')}
              <tr class="bg-slate-50 font-black text-slate-900 border-t-2 border-slate-200">
                <td class="py-2.5">${isSuper ? 'TOTAL KONSOLIDASI' : 'TOTAL OPERASIONAL'}</td>
                <td class="py-2.5 text-center text-dopen">${activeMotorDrivers + activeCarDrivers + activeMerchantsCount} Mitra</td>
                <td class="py-2.5 text-center">${completed.length}</td>
                ${isSuper ? `
                  <td class="py-2.5 text-right">${moneyFmt(totalUnitGmv)}</td>
                  <td class="py-2.5 text-right text-emerald-700">${moneyFmt(totalUnitRev)}</td>
                ` : ''}
                <td class="py-2.5 text-right">100%</td>
              </tr>
            </tbody>
          </table>
        </div>

        ${cityUnitMatrix.length > 0 ? `
          <div class="mt-4 pt-3.5 border-t border-slate-200">
            <div class="text-[11px] font-black text-slate-700 mb-2">Matriks Pendapatan Unit Usaha per Kota (Nasional)</div>
            <div class="overflow-x-auto">
              <table class="w-full text-left text-[11px]">
                <thead>
                  <tr class="text-slate-400 border-b border-slate-100">
                    <th class="pb-1.5 font-extrabold">Kota / Wilayah</th>
                    <th class="pb-1.5 font-extrabold text-right">Motor</th>
                    <th class="pb-1.5 font-extrabold text-right">Mobil</th>
                    <th class="pb-1.5 font-extrabold text-right">UMKM</th>
                    <th class="pb-1.5 font-extrabold text-right">Lainnya</th>
                    <th class="pb-1.5 font-extrabold text-right">Total Komisi</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  ${cityUnitMatrix.map(c => `
                    <tr>
                      <td class="py-2 font-extrabold text-slate-800">${c.zoneName}</td>
                      <td class="py-2 text-right text-slate-600">${moneyFmt(c.motor)}</td>
                      <td class="py-2 text-right text-slate-600">${moneyFmt(c.mobil)}</td>
                      <td class="py-2 text-right text-slate-600">${moneyFmt(c.umkm)}</td>
                      <td class="py-2 text-right text-slate-600">${moneyFmt(c.lainnya)}</td>
                      <td class="py-2 text-right font-black text-dopen">${moneyFmt(c.total)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        ` : ''}
      </div>

      ${isSuper ? `
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4 animate-dopen-card">
          <div class="bg-white border-2 border-blue-200 rounded-2xl p-3.5 shadow-sm">
            <div class="text-[10px] font-extrabold text-slate-500 uppercase">Rata-Rata Order (AOV)</div>
            <div class="text-lg font-black text-dopen mt-1">${moneyFmt(aov)}</div>
            <div class="text-[10px] text-slate-400">Dari ${completed.length} order selesai</div>
          </div>
          <div class="bg-white border-2 border-emerald-200 rounded-2xl p-3.5 shadow-sm">
            <div class="text-[10px] font-extrabold text-slate-500 uppercase">Pelanggan Loyal (Repeat)</div>
            <div class="text-lg font-black text-emerald-700 mt-1">${repeatRatePct}%</div>
            <div class="text-[10px] text-slate-400">${repeatCust} dari ${uniqueCust} pelanggan</div>
          </div>
          <div class="bg-white border-2 border-amber-300 rounded-2xl p-3.5 shadow-sm">
            <div class="text-[10px] font-extrabold text-amber-800 uppercase">Layanan Paling Profit</div>
            <div class="text-base font-black text-slate-900 mt-1 truncate">${svcProfitList[0]?.label || '-'}</div>
            <div class="text-[10px] text-amber-700 font-bold">Komisi ${moneyFmt(svcProfitList[0]?.fee || 0)}</div>
          </div>
          <div class="bg-white border-2 border-slate-200 rounded-2xl p-3.5 shadow-sm">
            <div class="text-[10px] font-extrabold text-slate-500 uppercase">Total Pembatalan</div>
            <div class="text-lg font-black text-red-600 mt-1">${cancelled.length}</div>
            <div class="text-[10px] text-slate-400">${list.length ? ((cancelled.length / list.length) * 100).toFixed(1) : 0}% dari total order</div>
          </div>
        </div>
      ` : ''}

      <!-- GRAFIK JAM SIBUK (PEAK HOURS 00 - 23) -->
      <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 mb-4 shadow-sm animate-dopen-card">
        <div class="flex justify-between items-center mb-3">
          <div>
            <div class="text-xs font-black text-slate-800">Grafik Jam Sibuk (Peak Hours 00:00 – 23:00)</div>
            <div class="text-[10px] text-slate-500">Gunakan data ini untuk menentukan jadwal Auto-Dispatch Adil & penempatan armada</div>
          </div>
          <span class="px-2.5 py-1 rounded-xl bg-amber-100 text-amber-900 font-black text-[10px]">Puncak: ${String(peakHour).padStart(2, '0')}:00</span>
        </div>
        <div class="overflow-x-auto pb-1">
          <div class="flex items-end gap-1.5 h-40 min-w-[600px] pt-4 px-1 border-b border-slate-100">
            ${hourCounts.map((cnt, h) => {
              const pct = Math.max(6, Math.round((cnt / maxHourCount) * 100));
              const isPeak = cnt > 0 && h === peakHour;
              return `
                <div class="flex-1 flex flex-col items-center justify-end h-full gap-1">
                  <span class="text-[9px] font-black ${isPeak ? 'text-amber-600' : 'text-slate-500'}">${cnt || ''}</span>
                  <div class="w-full rounded-t-lg transition-all ${isPeak ? 'bg-gradient-to-t from-amber-500 to-amber-300 border border-amber-600' : 'bg-gradient-to-t from-[#1264D8] to-[#60A5FA]'}" style="height:${pct}%"></div>
                  <span class="text-[9px] font-bold text-slate-500">${String(h).padStart(2, '0')}</span>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-4 animate-dopen-card">
        <!-- TOP 10 TITIK PALING PADAT (HOTSPOTS) -->
        <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 shadow-sm">
          <div class="flex justify-between items-center mb-3">
            <div>
              <div class="text-xs font-black text-slate-800">Top 10 Titik Lokasi Paling Padat (Hotspots)</div>
              <div class="text-[10px] text-slate-500">Area penjemputan & tujuan dengan permintaan tertinggi</div>
            </div>
          </div>
          <div class="space-y-2.5">
            ${topSpots.map((s, idx) => {
              const wPct = Math.max(10, Math.round((s.count / maxSpotCount) * 100));
              return `
                <div>
                  <div class="flex justify-between text-[11px] font-bold mb-1 gap-2">
                    <span class="text-slate-800 truncate"><strong class="text-dopen">#${idx + 1}</strong> ${s.name}</span>
                    <span class="text-dopen font-black shrink-0">${s.count} order</span>
                  </div>
                  <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div class="h-full bg-gradient-to-r from-[#1264D8] to-[#F59E0B] rounded-full" style="width:${wPct}%"></div>
                  </div>
                </div>
              `;
            }).join('') || '<p class="text-xs text-slate-400 text-center py-6">Belum ada data alamat order tercatat.</p>'}
          </div>
        </div>

        <!-- POLA HARI RAMAI (SENIN - MINGGU) -->
        <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 shadow-sm flex flex-col justify-between">
          <div>
            <div class="text-xs font-black text-slate-800">Pola Hari Paling Ramai (Senin – Minggu)</div>
            <div class="text-[10px] text-slate-500 mb-3">Memantau perbedaan trafik hari kerja vs akhir pekan</div>
          </div>
          <div class="flex items-end justify-between gap-2 h-44 pt-4 px-2 border-b border-slate-100">
            ${orderedDays.map(d => {
              const hPct = Math.max(10, Math.round((d.count / maxDayCount) * 100));
              return `
                <div class="flex-1 flex flex-col items-center justify-end h-full gap-1">
                  <span class="text-[10px] font-black text-dopen">${d.count}</span>
                  <div class="w-full max-w-[36px] rounded-t-xl bg-gradient-to-t from-[#0B3E8C] to-[#38BDF8] border border-amber-300/70" style="height:${hPct}%"></div>
                  <span class="text-[10px] font-bold text-slate-600 pb-1">${d.label}</span>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>

      ${isSuper ? `
        <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 animate-dopen-card">
          <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 shadow-sm">
            <div class="text-xs font-black text-slate-800 mb-3">Detail Profitabilitas per Sub-Layanan</div>
            <div class="overflow-x-auto">
              <table class="w-full text-left text-[11px]">
                <thead>
                  <tr class="text-slate-400 border-b border-slate-100">
                    <th class="pb-2 font-extrabold">Layanan</th>
                    <th class="pb-2 font-extrabold text-center">Order</th>
                    <th class="pb-2 font-extrabold text-right">GMV</th>
                    <th class="pb-2 font-extrabold text-right">Komisi Dopen</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  ${svcProfitList.map(sv => `
                    <tr>
                      <td class="py-2 font-extrabold text-slate-800">${sv.label}</td>
                      <td class="py-2 text-center font-bold text-slate-600">${sv.count}</td>
                      <td class="py-2 text-right font-semibold text-slate-600">${moneyFmt(sv.gross)}</td>
                      <td class="py-2 text-right font-black text-emerald-700">${moneyFmt(sv.fee)}</td>
                    </tr>
                  `).join('') || '<tr><td colspan="4" class="py-4 text-center text-slate-400">Belum ada order selesai.</td></tr>'}
                </tbody>
              </table>
            </div>
          </div>

          <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 shadow-sm">
            <div class="text-xs font-black text-slate-800 mb-3">Analisa Penyebab Pembatalan Order (${cancelled.length})</div>
            <div class="space-y-2.5">
              ${topCancelReasons.map(cr => `
                <div class="p-2.5 bg-amber-50/70 border border-amber-200 rounded-xl flex justify-between items-center gap-2 text-xs">
                  <span class="font-bold text-slate-800">${cr.reason}</span>
                  <span class="px-2 py-0.5 rounded-lg bg-amber-200 text-amber-900 font-black text-[10px] shrink-0">${cr.count}x (${cr.pct}%)</span>
                </div>
              `).join('') || '<p class="text-xs text-slate-400 text-center py-6">Tidak ada pembatalan order pada periode ini.</p>'}
            </div>
          </div>
        </div>
      ` : ''}
    `;
  } finally {
    if (typeof setDopenLoading === 'function') setDopenLoading(false);
  }
}

// =========================================================================
// 2. BUKU KAS (PUSAT: FULL P&L INVESTOR-READY | CABANG: KHUSUS OPEX POSKO)
// =========================================================================
function isDateInFinancePeriod(dateStr, period) {
  if (!dateStr || period === 'all') return true;
  const d = new Date(dateStr);
  const now = new Date();
  if (period === 'this_month') {
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }
  if (period === 'last_month') {
    const lm = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    return d.getFullYear() === lm.getFullYear() && d.getMonth() === lm.getMonth();
  }
  if (period === 'this_year') {
    return d.getFullYear() === now.getFullYear();
  }
  return true;
}

async function renderAdminFinanceBookTab() {
  toggleCustomerMapPicker(false);
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');
  const isSuper = isSuperAdmin();
  const myZoneId = st.profile?.assigned_zone_id;
  const todayIso = new Date().toISOString().slice(0, 10);

  const periodLabels = {
    this_month: 'Bulan Ini',
    last_month: 'Bulan Lalu',
    this_year: 'Tahun Ini',
    all: 'Semua Waktu'
  };

  if (typeof setDopenLoading === 'function') setDopenLoading(true);
  try {
    // ---------------- TAMPILAN KHUSUS ADMIN KOTA (OPEX POSKO SAJA, TANPA P&L / LABA) ----------------
    if (!isSuper) {
      const [{ data: myZone }, { data: expenses }] = await Promise.all([
        myZoneId ? window.sb.from('service_zones').select('id, zone_name').eq('id', myZoneId).single() : { data: null },
        myZoneId
          ? window.sb.from('company_expenses').select('*, creator:profiles!created_by(full_name)').eq('zone_id', myZoneId).order('expense_date', { ascending: false }).order('created_at', { ascending: false })
          : { data: [] }
      ]);

      const cityName = myZone?.zone_name || 'Wilayah Cabang';
      const periodExpenses = (expenses || []).filter(e => isDateInFinancePeriod(e.expense_date || e.created_at, financePeriodFilter));
      const totalOpexCity = periodExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);

      const opexByCat = {};
      periodExpenses.forEach(e => {
        const cat = e.category || 'Lain-lain';
        opexByCat[cat] = (opexByCat[cat] || 0) + (Number(e.amount) || 0);
      });

      panel.innerHTML = `
        ${renderEmbeddedUserStrip()}

        <div class="bg-gradient-to-br from-[#04183B] via-[#0B3E8C] to-[#1264D8] text-white rounded-3xl p-5 mb-4 border-2 border-amber-400 shadow-xl animate-dopen-card">
          <div class="flex flex-wrap justify-between items-start gap-3 mb-4">
            <div>
              <span class="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-900 text-[9px] font-black uppercase">PENGELUARAN POSKO CABANG</span>
              <h3 class="text-xl font-black mt-1.5">Catatan OPEX Posko • ${cityName}</h3>
              <p class="text-[11px] text-blue-200 mt-0.5">Periode: <strong class="text-amber-300">${periodLabels[financePeriodFilter]}</strong> • Setiap nota wajib difoto & langsung terkunci untuk audit Pusat</p>
            </div>
            <select onchange="financePeriodFilter=this.value; renderAdminFinanceBookTab();" class="px-3 py-2 rounded-xl bg-white text-slate-900 font-extrabold text-xs border-2 border-amber-400">
              <option value="this_month" ${financePeriodFilter === 'this_month' ? 'selected' : ''}>Bulan Ini</option>
              <option value="last_month" ${financePeriodFilter === 'last_month' ? 'selected' : ''}>Bulan Lalu</option>
              <option value="this_year" ${financePeriodFilter === 'this_year' ? 'selected' : ''}>Tahun Ini</option>
              <option value="all" ${financePeriodFilter === 'all' ? 'selected' : ''}>Semua Waktu</option>
            </select>
          </div>

          <div class="grid grid-cols-2 gap-3 pt-3.5 border-t border-white/15">
            <div class="bg-white/10 rounded-2xl p-3">
              <div class="text-[10px] text-blue-200 font-semibold">Total OPEX Posko (${periodLabels[financePeriodFilter]})</div>
              <div class="text-lg font-black text-amber-300 mt-0.5">${moneyFmt(totalOpexCity)}</div>
            </div>
            <div class="bg-white/10 rounded-2xl p-3">
              <div class="text-[10px] text-blue-200 font-semibold">Jumlah Nota Tercatat</div>
              <div class="text-lg font-black mt-0.5">${periodExpenses.length} Nota</div>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-4 animate-dopen-card">
          <div class="bg-blue-50/60 border-2 border-amber-400 rounded-3xl p-4 shadow-sm space-y-2.5 text-xs">
            <div class="font-black text-sm text-dopen">Input Pengeluaran Operasional Posko (OPEX)</div>
            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="text-[10px] font-bold text-slate-500 ml-1">Tanggal</label>
                <input id="opexDateInput" type="date" value="${todayIso}" class="dopen-input mt-0.5" />
              </div>
              <div>
                <label class="text-[10px] font-bold text-slate-500 ml-1">Kategori Biaya</label>
                <select id="opexCatInput" class="dopen-input mt-0.5">
                  ${OPEX_CATEGORIES.map(c => `<option value="${c}">${c}</option>`).join('')}
                </select>
              </div>
            </div>
            <input id="opexTitleInput" type="text" placeholder="Nama Pengeluaran (cth: Bayar Listrik Posko, Wi-Fi, ATK)" class="dopen-input" />
            <div class="grid grid-cols-2 gap-2">
              <input id="opexAmountInput" type="number" placeholder="Nominal (Rp)" class="dopen-input" />
              <select id="opexMethodInput" class="dopen-input">
                <option value="Kas Tunai Posko">Kas Tunai Posko</option>
                <option value="Transfer Bank">Transfer Bank</option>
                <option value="QRIS / E-Wallet">QRIS / E-Wallet</option>
              </select>
            </div>
            <input id="opexNotesInput" type="text" placeholder="Catatan / No. Kwitansi..." class="dopen-input" />
            <label class="block border-2 border-dashed border-amber-400 bg-white rounded-xl p-2.5 text-center cursor-pointer font-bold text-slate-700">
              ${DOPEN_ICONS.camera} <span id="opexReceiptLabel">Wajib Upload Foto Nota / Kwitansi *</span>
              <input id="opexReceiptInput" type="file" accept="image/*" onchange="document.getElementById('opexReceiptLabel').innerText = this.files[0]?.name || 'Nota dipilih'" class="hidden" />
            </label>
            <button id="btnSaveOpex" onclick="saveCompanyExpense()" class="w-full bg-dopen hover:bg-blue-700 text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">
              + Simpan Pengeluaran Posko
            </button>
          </div>

          <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 shadow-sm space-y-2.5 text-xs">
            <div class="font-black text-sm text-dopen border-b border-slate-100 pb-2">Ringkasan OPEX per Kategori (${cityName})</div>
            ${Object.entries(opexByCat).map(([cat, amt]) => `
              <div class="flex justify-between py-1.5 border-b border-slate-50">
                <span class="font-bold text-slate-700">${cat}</span>
                <strong class="text-slate-900">${moneyFmt(amt)}</strong>
              </div>
            `).join('') || '<p class="text-slate-400 text-center py-6">Belum ada pengeluaran posko tercatat pada periode ini.</p>'}
            <div class="p-3 bg-amber-50 border border-amber-300 rounded-2xl text-[11px] text-amber-900 leading-relaxed mt-2">
              <strong>Aturan Audit:</strong> Catatan OPEX yang sudah disimpan tidak dapat dihapus oleh cabang. Jika terjadi salah ketik nominal, silakan hubungi <strong>Super Admin Pusat</strong> melalui menu Chat Pusat.
            </div>
          </div>
        </div>

        <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 shadow-sm animate-dopen-card">
          <div class="text-xs font-black text-slate-800 mb-3">Riwayat Pengeluaran Posko ${cityName} (${periodExpenses.length})</div>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-[11px]">
              <thead>
                <tr class="text-slate-400 border-b border-slate-200">
                  <th class="pb-2 font-extrabold">Tanggal</th>
                  <th class="pb-2 font-extrabold">Kategori</th>
                  <th class="pb-2 font-extrabold">Keterangan</th>
                  <th class="pb-2 font-extrabold text-right">Nominal</th>
                  <th class="pb-2 font-extrabold text-right">Bukti & Status</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${periodExpenses.map(e => `
                  <tr class="hover:bg-slate-50">
                    <td class="py-2.5 font-semibold text-slate-500 whitespace-nowrap">${e.expense_date || (e.created_at || '').slice(0, 10)}</td>
                    <td class="py-2.5"><span class="px-1.5 py-0.5 rounded text-[9px] font-black bg-amber-100 text-amber-900">${e.category}</span></td>
                    <td class="py-2.5 font-semibold text-slate-700">${e.title}${e.notes ? ` • ${e.notes}` : ''} <span class="text-[10px] text-slate-400">(${e.payment_method || 'Kas'})</span></td>
                    <td class="py-2.5 text-right font-black text-red-600 whitespace-nowrap">- ${moneyFmt(e.amount)}</td>
                    <td class="py-2.5 text-right whitespace-nowrap">
                      ${e.receipt_url ? `<button onclick="showDopenAlert('Bukti Nota Pengeluaran', '<img src=\\'${e.receipt_url}\\' class=\\'w-full rounded-xl border\\' />')" class="px-2 py-1 rounded bg-blue-50 text-dopen font-bold text-[10px] mr-1">Lihat Nota</button>` : ''}
                      <span class="px-2 py-0.5 rounded bg-slate-100 text-slate-500 font-bold text-[9px]">Terkunci</span>
                    </td>
                  </tr>
                `).join('') || '<tr><td colspan="5" class="py-6 text-center text-slate-400">Belum ada catatan pengeluaran pada periode ini.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      `;
      return;
    }

    // ---------------- TAMPILAN FULL INVESTOR-READY KHUSUS SUPER ADMIN (PUSAT) ----------------
    const [
      { data: zones },
      { data: orders },
      { data: expenses },
      { data: walletTxs }
    ] = await Promise.all([
      window.sb.from('service_zones').select('id, zone_name').order('created_at', { ascending: true }),
      window.sb.from('orders').select('id, order_code, created_at, zone_id, status, gross_fare, food_subtotal, platform_fee, cancel_compensation, incident_comp_amount, incident_status').order('created_at', { ascending: false }),
      window.sb.from('company_expenses').select('*, creator:profiles!created_by(full_name)').order('expense_date', { ascending: false }).order('created_at', { ascending: false }),
      window.sb.from('wallet_transactions').select('*').in('type', ['partner_reward', 'incident_compensation', 'cancel_compensation']).order('created_at', { ascending: false }).limit(200)
    ]);

    const allZones = zones || [];
    const zoneMap = Object.fromEntries(allZones.map(z => [z.id, z.zone_name]));
    const activeZoneId = financeZoneFilter === 'all' ? null : financeZoneFilter;
    const scopeLabel = activeZoneId ? (zoneMap[activeZoneId] || 'Wilayah Cabang') : 'Konsolidasi Nasional (Pusat & Cabang)';

    const scopedOrders = activeZoneId ? (orders || []).filter(o => o.zone_id === activeZoneId) : (orders || []);
    const scopedExpenses = activeZoneId ? (expenses || []).filter(e => e.zone_id === activeZoneId) : (expenses || []);

    const periodOrders = scopedOrders.filter(o => isDateInFinancePeriod(o.created_at, financePeriodFilter));
    const periodExpenses = scopedExpenses.filter(e => isDateInFinancePeriod(e.expense_date || e.created_at, financePeriodFilter));
    const periodRewards = (walletTxs || []).filter(t => t.type === 'partner_reward' && isDateInFinancePeriod(t.created_at, financePeriodFilter));

    const completedOrders = periodOrders.filter(o => o.status === 'completed');
    const gmvTotal = completedOrders.reduce((s, o) => s + (Number(o.gross_fare) || 0) + (Number(o.food_subtotal) || 0), 0);
    const netRevenue = completedOrders.reduce((s, o) => s + (Number(o.platform_fee) || 0), 0);
    const takeRatePct = gmvTotal > 0 ? ((netRevenue / gmvTotal) * 100).toFixed(1) : '0.0';

    const incidentCompTotal = periodOrders
      .filter(o => o.incident_status === 'approved')
      .reduce((s, o) => s + (Number(o.incident_comp_amount) || 0), 0);
    const cancelCompTotal = periodOrders.reduce((s, o) => s + (Number(o.cancel_compensation) || 0), 0);
    const rewardTotal = periodRewards.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    const totalDirectSubsidy = incidentCompTotal + cancelCompTotal + rewardTotal;

    const grossProfit = netRevenue - totalDirectSubsidy;
    const totalOpex = periodExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const netProfit = grossProfit - totalOpex;
    const netMarginPct = netRevenue > 0 ? ((netProfit / netRevenue) * 100).toFixed(1) : '0.0';

    const revThisMonth = scopedOrders
      .filter(o => o.status === 'completed' && isDateInFinancePeriod(o.created_at, 'this_month'))
      .reduce((s, o) => s + (Number(o.platform_fee) || 0), 0);
    const revLastMonth = scopedOrders
      .filter(o => o.status === 'completed' && isDateInFinancePeriod(o.created_at, 'last_month'))
      .reduce((s, o) => s + (Number(o.platform_fee) || 0), 0);
    const momGrowthPct = revLastMonth > 0
      ? (((revThisMonth - revLastMonth) / revLastMonth) * 100).toFixed(1)
      : (revThisMonth > 0 ? '+100.0' : '0.0');

    const opexByCat = {};
    periodExpenses.forEach(e => {
      const cat = e.category || 'Lain-lain';
      opexByCat[cat] = (opexByCat[cat] || 0) + (Number(e.amount) || 0);
    });

    const ledgerRows = [];
    completedOrders.forEach(o => {
      if (Number(o.platform_fee) > 0) {
        ledgerRows.push({
          date: (o.created_at || '').slice(0, 10),
          ref: o.order_code,
          category: 'Komisi Platform',
          desc: `Komisi order selesai (${zoneMap[o.zone_id] || '-'})`,
          type: 'IN',
          amount: Number(o.platform_fee) || 0,
          id: null,
          receipt: null
        });
      }
    });
    periodOrders.forEach(o => {
      if (o.incident_status === 'approved' && Number(o.incident_comp_amount) > 0) {
        ledgerRows.push({
          date: (o.created_at || '').slice(0, 10),
          ref: o.order_code,
          category: 'Beban Subsidi Insiden',
          desc: `Kompensasi insiden driver (${zoneMap[o.zone_id] || '-'})`,
          type: 'OUT',
          amount: Number(o.incident_comp_amount) || 0,
          id: null,
          receipt: null
        });
      }
    });
    periodExpenses.forEach(e => {
      ledgerRows.push({
        date: e.expense_date || (e.created_at || '').slice(0, 10),
        ref: `OPEX-${e.id.slice(0, 5).toUpperCase()}`,
        category: e.category,
        desc: `${e.title}${e.notes ? ` • ${e.notes}` : ''} (${e.payment_method || 'Kas'}) • ${zoneMap[e.zone_id] || 'Pusat'}`,
        type: 'OUT',
        amount: Number(e.amount) || 0,
        id: e.id,
        receipt: e.receipt_url
      });
    });
    ledgerRows.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    cachedFinanceSnapshot = {
      scopeLabel,
      periodLabel: periodLabels[financePeriodFilter] || 'Bulan Ini',
      gmvTotal,
      netRevenue,
      takeRatePct,
      totalDirectSubsidy,
      grossProfit,
      totalOpex,
      netProfit,
      netMarginPct,
      momGrowthPct,
      opexByCat,
      ledgerRows
    };

    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}

      <div class="bg-gradient-to-br from-[#04183B] via-[#0B3E8C] to-[#1264D8] text-white rounded-3xl p-5 mb-4 border-2 border-amber-400 shadow-xl animate-dopen-card">
        <div class="flex flex-wrap justify-between items-start gap-3 mb-4">
          <div>
            <span class="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-900 text-[9px] font-black uppercase">INVESTOR & BANK-READY LEDGER • KHUSUS PUSAT</span>
            <h3 class="text-xl font-black mt-1.5">Buku Kas & Laporan Laba Rugi (P&L)</h3>
            <p class="text-[11px] text-blue-200 mt-0.5">${scopeLabel} • Periode: <strong class="text-amber-300">${periodLabels[financePeriodFilter]}</strong></p>
          </div>
          <div class="flex flex-wrap gap-1.5">
            <select onchange="financePeriodFilter=this.value; renderAdminFinanceBookTab();" class="px-3 py-2 rounded-xl bg-white text-slate-900 font-extrabold text-xs border-2 border-amber-400">
              <option value="this_month" ${financePeriodFilter === 'this_month' ? 'selected' : ''}>Bulan Ini</option>
              <option value="last_month" ${financePeriodFilter === 'last_month' ? 'selected' : ''}>Bulan Lalu</option>
              <option value="this_year" ${financePeriodFilter === 'this_year' ? 'selected' : ''}>Tahun Ini</option>
              <option value="all" ${financePeriodFilter === 'all' ? 'selected' : ''}>Semua Waktu</option>
            </select>
            <select onchange="financeZoneFilter=this.value; renderAdminFinanceBookTab();" class="px-3 py-2 rounded-xl bg-white text-slate-900 font-extrabold text-xs border-2 border-amber-400">
              <option value="all" ${financeZoneFilter === 'all' ? 'selected' : ''}>Konsolidasi Nasional</option>
              ${allZones.map(z => `<option value="${z.id}" ${financeZoneFilter === z.id ? 'selected' : ''}>${z.zone_name}</option>`).join('')}
            </select>
            <button onclick="printExecutiveFinancialReport()" class="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-900 font-black text-xs shadow">Cetak PDF</button>
            <button onclick="exportFinanceBookCSV()" class="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/30 font-extrabold text-xs">Ekspor CSV</button>
          </div>
        </div>

        <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 pt-3.5 border-t border-white/15">
          <div class="bg-white/10 rounded-2xl p-3">
            <div class="text-[10px] text-blue-200 font-semibold">Total GMV (Perputaran)</div>
            <div class="text-base font-black mt-0.5 truncate">${moneyFmt(gmvTotal)}</div>
            <div class="text-[10px] text-amber-200">Take Rate: ${takeRatePct}%</div>
          </div>
          <div class="bg-white/10 rounded-2xl p-3">
            <div class="text-[10px] text-blue-200 font-semibold">Pendapatan Bersih (Net)</div>
            <div class="text-base font-black text-emerald-300 mt-0.5 truncate">${moneyFmt(netRevenue)}</div>
            <div class="text-[10px] text-blue-200">MoM Growth: ${momGrowthPct}%</div>
          </div>
          <div class="bg-white/10 rounded-2xl p-3">
            <div class="text-[10px] text-blue-200 font-semibold">Total OPEX & Subsidi</div>
            <div class="text-base font-black text-amber-300 mt-0.5 truncate">${moneyFmt(totalOpex + totalDirectSubsidy)}</div>
            <div class="text-[10px] text-blue-200">OPEX: ${moneyFmt(totalOpex)}</div>
          </div>
          <div class="bg-white/10 rounded-2xl p-3">
            <div class="text-[10px] text-blue-200 font-semibold">Laba Bersih (EBITDA)</div>
            <div class="text-base font-black ${netProfit >= 0 ? 'text-emerald-300' : 'text-red-300'} mt-0.5 truncate">${moneyFmt(netProfit)}</div>
            <div class="text-[10px] font-bold ${netProfit >= 0 ? 'text-emerald-200' : 'text-amber-200'}">${netProfit >= 0 ? '● SURPLUS (PROFIT)' : '● DEFISIT (BURN)'} • Margin ${netMarginPct}%</div>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-4 animate-dopen-card">
        <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 shadow-sm space-y-2.5 text-xs">
          <div class="font-black text-sm text-dopen border-b border-slate-100 pb-2">Ringkasan Laba Rugi (Profit & Loss)</div>
          <div class="flex justify-between py-1"><span class="text-slate-600 font-semibold">1. Pendapatan Komisi Platform</span><strong class="text-slate-900">${moneyFmt(netRevenue)}</strong></div>
          <div class="flex justify-between py-1"><span class="text-slate-600 font-semibold">2. (-) Beban Langsung / Subsidi Mitra</span><strong class="text-red-600">- ${moneyFmt(totalDirectSubsidy)}</strong></div>
          <div class="flex justify-between py-1.5 border-y border-slate-100 bg-blue-50/50 px-2 rounded-lg"><span class="font-black text-dopen">3. Laba Kotor (Gross Profit)</span><strong class="text-dopen">${moneyFmt(grossProfit)}</strong></div>
          <div class="flex justify-between py-1"><span class="text-slate-600 font-semibold">4. (-) Total Pengeluaran Operasional (OPEX)</span><strong class="text-red-600">- ${moneyFmt(totalOpex)}</strong></div>
          ${Object.entries(opexByCat).map(([cat, amt]) => `
            <div class="flex justify-between pl-4 text-[11px] text-slate-500"><span>• ${cat}</span><span>${moneyFmt(amt)}</span></div>
          `).join('')}
          <div class="flex justify-between py-2.5 px-3 rounded-2xl border-2 ${netProfit >= 0 ? 'bg-emerald-50 border-emerald-300 text-emerald-900' : 'bg-red-50 border-red-300 text-red-900'}">
            <span class="font-black text-xs">5. LABA BERSIH OPERASIONAL (NET PROFIT)</span>
            <strong class="text-sm font-black">${moneyFmt(netProfit)}</strong>
          </div>
        </div>

        <div class="bg-blue-50/60 border-2 border-amber-400 rounded-3xl p-4 shadow-sm space-y-2.5 text-xs">
          <div class="font-black text-sm text-dopen">Catat Pengeluaran Operasional (OPEX)</div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="text-[10px] font-bold text-slate-500 ml-1">Tanggal</label>
              <input id="opexDateInput" type="date" value="${todayIso}" class="dopen-input mt-0.5" />
            </div>
            <div>
              <label class="text-[10px] font-bold text-slate-500 ml-1">Kategori Biaya</label>
              <select id="opexCatInput" class="dopen-input mt-0.5">
                ${OPEX_CATEGORIES.map(c => `<option value="${c}">${c}</option>`).join('')}
              </select>
            </div>
          </div>
          <input id="opexTitleInput" type="text" placeholder="Nama Pengeluaran (cth: Gaji Admin Posko, Bayar Wi-Fi, Sewa Server)" class="dopen-input" />
          <div class="grid grid-cols-2 gap-2">
            <input id="opexAmountInput" type="number" placeholder="Nominal (Rp)" class="dopen-input" />
            <select id="opexMethodInput" class="dopen-input">
              <option value="Transfer Bank">Transfer Bank</option>
              <option value="Kas Tunai Posko">Kas Tunai Posko</option>
              <option value="QRIS / E-Wallet">QRIS / E-Wallet</option>
            </select>
          </div>
          <input id="opexNotesInput" type="text" placeholder="Catatan tambahan / No. Kwitansi (opsional)..." class="dopen-input" />
          <label class="block border-2 border-dashed border-amber-400 bg-white rounded-xl p-2 text-center cursor-pointer font-bold text-slate-700">
            ${DOPEN_ICONS.camera} <span id="opexReceiptLabel">Upload Foto Nota / Kwitansi (Opsional)</span>
            <input id="opexReceiptInput" type="file" accept="image/*" onchange="document.getElementById('opexReceiptLabel').innerText = this.files[0]?.name || 'Nota dipilih'" class="hidden" />
          </label>
          <button id="btnSaveOpex" onclick="saveCompanyExpense()" class="w-full bg-dopen hover:bg-blue-700 text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">
            + Simpan Pengeluaran ke Buku Kas
          </button>
        </div>
      </div>

      <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 shadow-sm animate-dopen-card">
        <div class="flex justify-between items-center mb-3">
          <div>
            <div class="text-xs font-black text-slate-800">Buku Besar Mutasi Keuangan (${ledgerRows.length} Transaksi)</div>
            <div class="text-[10px] text-slate-500">Alur uang masuk (Komisi) & uang keluar (OPEX & Subsidi) secara kronologis</div>
          </div>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-[11px]">
            <thead>
              <tr class="text-slate-400 border-b border-slate-200">
                <th class="pb-2 font-extrabold">Tanggal</th>
                <th class="pb-2 font-extrabold">Ref / Kategori</th>
                <th class="pb-2 font-extrabold">Keterangan</th>
                <th class="pb-2 font-extrabold text-right">Nominal</th>
                <th class="pb-2 font-extrabold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${ledgerRows.slice(0, 60).map(r => `
                <tr class="hover:bg-slate-50">
                  <td class="py-2.5 font-semibold text-slate-500 whitespace-nowrap">${r.date}</td>
                  <td class="py-2.5">
                    <span class="px-1.5 py-0.5 rounded text-[9px] font-black ${r.type === 'IN' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'}">${r.category}</span>
                    <div class="text-[10px] text-slate-400 font-bold mt-0.5">${r.ref}</div>
                  </td>
                  <td class="py-2.5 font-semibold text-slate-700 max-w-xs">${r.desc}</td>
                  <td class="py-2.5 text-right font-black whitespace-nowrap ${r.type === 'IN' ? 'text-emerald-700' : 'text-red-600'}">
                    ${r.type === 'IN' ? '+' : '-'} ${moneyFmt(r.amount)}
                  </td>
                  <td class="py-2.5 text-right whitespace-nowrap">
                    ${r.receipt ? `<button onclick="showDopenAlert('Bukti Nota Pengeluaran', '<img src=\\'${r.receipt}\\' class=\\'w-full rounded-xl border\\' />')" class="px-2 py-1 rounded bg-blue-50 text-dopen font-bold text-[10px] mr-1">Nota</button>` : ''}
                    ${r.id ? `<button onclick="deleteCompanyExpense('${r.id}', '${r.ref}')" class="px-2 py-1 rounded bg-slate-100 hover:bg-red-100 text-red-600 font-bold text-[10px]">Hapus</button>` : '<span class="text-[10px] text-slate-300">Auto</span>'}
                  </td>
                </tr>
              `).join('') || '<tr><td colspan="5" class="py-6 text-center text-slate-400">Belum ada mutasi keuangan pada periode ini.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } finally {
    if (typeof setDopenLoading === 'function') setDopenLoading(false);
  }
}

async function saveCompanyExpense() {
  const st = window.DOPEN_STATE;
  const isSuper = isSuperAdmin();
  const expenseDate = document.getElementById('opexDateInput')?.value || new Date().toISOString().slice(0, 10);
  const category = document.getElementById('opexCatInput')?.value || 'Lain-lain';
  const title = document.getElementById('opexTitleInput')?.value.trim();
  const amount = Number(document.getElementById('opexAmountInput')?.value) || 0;
  const paymentMethod = document.getElementById('opexMethodInput')?.value || 'Transfer Bank';
  const notes = document.getElementById('opexNotesInput')?.value.trim() || null;
  const fileEl = document.getElementById('opexReceiptInput');
  const btn = document.getElementById('btnSaveOpex');

  if (!title || amount <= 0) {
    return showDopenToast('Isi nama pengeluaran dan nominal yang valid!', 'error');
  }
  if (!isSuper && (!fileEl || !fileEl.files[0])) {
    return showDopenToast('Admin Kota wajib melampirkan foto nota / kwitansi!', 'error');
  }

  btn.disabled = true; btn.innerText = 'Menyimpan...';
  try {
    let receiptUrl = null;
    if (fileEl && fileEl.files[0]) {
      receiptUrl = await compressProductImage(fileEl.files[0], 560);
    }

    const targetZoneId = isSuper
      ? (financeZoneFilter !== 'all' ? financeZoneFilter : null)
      : (st.profile?.assigned_zone_id || null);

    const { error } = await window.sb.from('company_expenses').insert([{
      zone_id: targetZoneId,
      created_by: st.user.id,
      expense_date: expenseDate,
      category,
      title,
      amount,
      payment_method: paymentMethod,
      notes,
      receipt_url: receiptUrl
    }]);

    if (error) return showDopenAlert('Gagal Menyimpan Pengeluaran', error.message);
    await logAdminActivity('ADD_OPEX_EXPENSE', title, `${category} • ${moneyFmt(amount)} (${paymentMethod})`, targetZoneId);
    showDopenToast('Pengeluaran operasional berhasil dicatat!');
    renderAdminFinanceBookTab();
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = isSuper ? '+ Simpan Pengeluaran ke Buku Kas' : '+ Simpan Pengeluaran Posko'; }
  }
}

async function deleteCompanyExpense(expId, refCode) {
  if (!isSuperAdmin()) {
    return showDopenToast('Hanya Super Admin Pusat yang dapat menghapus catatan pengeluaran.', 'error');
  }
  const ok = await showDopenConfirm('Hapus Catatan Pengeluaran?', `Pengeluaran ${refCode} akan dihapus dari Buku Kas. Lanjutkan?`, 'Ya, Hapus', 'Batal');
  if (!ok) return;
  await window.sb.from('company_expenses').delete().eq('id', expId);
  await logAdminActivity('DELETE_OPEX_EXPENSE', refCode, 'Catatan pengeluaran operasional dihapus');
  showDopenToast('Catatan pengeluaran dihapus.');
  renderAdminFinanceBookTab();
}

function exportFinanceBookCSV() {
  if (!isSuperAdmin()) return showDopenToast('Ekspor Buku Kas khusus Super Admin Pusat.', 'error');
  if (!cachedFinanceSnapshot || !cachedFinanceSnapshot.ledgerRows.length) {
    return showDopenToast('Belum ada data mutasi keuangan untuk diekspor.', 'error');
  }
  const headers = ['Tanggal', 'Referensi', 'Kategori', 'Keterangan', 'Tipe', 'Nominal_Rp'];
  const rows = cachedFinanceSnapshot.ledgerRows.map(r => [
    r.date,
    r.ref,
    `"${(r.category || '').replace(/"/g, '')}"`,
    `"${(r.desc || '').replace(/"/g, '')}"`,
    r.type === 'IN' ? 'MASUK' : 'KELUAR',
    r.type === 'IN' ? r.amount : -r.amount
  ]);
  const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
  const link = document.createElement('a');
  link.setAttribute('href', encodeURI(csvContent));
  link.setAttribute('download', `Buku_Kas_Dopen_${financePeriodFilter}_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link); link.click(); document.body.removeChild(link);
  logAdminActivity('EXPORT_FINANCE_CSV', 'Buku Kas Perusahaan', `Ekspor ${rows.length} mutasi keuangan`);
}

function printExecutiveFinancialReport() {
  if (!isSuperAdmin()) return showDopenToast('Cetak Laporan Keuangan khusus Super Admin Pusat.', 'error');
  const snap = cachedFinanceSnapshot;
  if (!snap) return showDopenToast('Data laporan belum siap.', 'error');

  const win = window.open('', '_blank', 'width=860,height=960');
  if (!win) return showDopenAlert('Pop-up Diblokir', 'Izinkan pop-up di browser untuk mencetak Laporan Keuangan PDF.');

  const printDate = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
  win.document.write(`
    <!DOCTYPE html>
    <html lang="id">
    <head>
      <meta charset="UTF-8" />
      <title>Laporan Keuangan Dopen - ${snap.periodLabel}</title>
      <style>
        body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; padding: 32px; margin: 0; }
        .hdr { display: flex; justify-content: space-between; border-bottom: 3px solid #0B3E8C; padding-bottom: 14px; margin-bottom: 20px; }
        .brand { font-size: 22px; font-weight: 900; color: #0B3E8C; }
        .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 20px; }
        .box { border: 1.5px solid #cbd5e1; border-radius: 10px; padding: 10px; text-align: center; background: #f8fafc; }
        .box .lbl { font-size: 10px; color: #64748b; font-weight: 700; text-transform: uppercase; }
        .box .val { font-size: 15px; font-weight: 900; color: #0B3E8C; margin-top: 4px; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 12px; }
        th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
        th { background: #eff6ff; color: #0B3E8C; }
        .right { text-align: right; }
        .total-row { background: #ecfdf5; font-weight: 900; font-size: 13px; }
        @media print { .no-print { display: none; } body { padding: 12px; } }
      </style>
    </head>
    <body>
      <div class="no-print" style="text-align:right; margin-bottom:14px;">
        <button onclick="window.print()" style="background:#0B3E8C; color:#fff; border:none; padding:10px 18px; border-radius:8px; font-weight:700; cursor:pointer;">Cetak / Simpan PDF</button>
      </div>
      <div class="hdr">
        <div>
          <div class="brand">DOPEN INDONESIA</div>
          <div style="font-size:12px; color:#475569;">Executive Financial Report (Profit & Loss Statement)</div>
        </div>
        <div style="text-align:right; font-size:11px; color:#334155;">
          <strong>Wilayah:</strong> ${snap.scopeLabel}<br/>
          <strong>Periode:</strong> ${snap.periodLabel}<br/>
          <strong>Dicetak:</strong> ${printDate}
        </div>
      </div>

      <div class="grid">
        <div class="box"><div class="lbl">Total GMV</div><div class="val">${moneyFmt(snap.gmvTotal)}</div></div>
        <div class="box"><div class="lbl">Net Revenue (${snap.takeRatePct}%)</div><div class="val">${moneyFmt(snap.netRevenue)}</div></div>
        <div class="box"><div class="lbl">Total OPEX</div><div class="val">${moneyFmt(snap.totalOpex)}</div></div>
        <div class="box"><div class="lbl">Net Profit (${snap.netMarginPct}%)</div><div class="val" style="color:${snap.netProfit >= 0 ? '#047857' : '#dc2626'}">${moneyFmt(snap.netProfit)}</div></div>
      </div>

      <h3 style="font-size:14px; color:#0B3E8C; margin-bottom:8px;">I. Laporan Laba Rugi (Profit & Loss)</h3>
      <table>
        <tr><th>Komponen Keuangan</th><th class="right">Jumlah (Rp)</th></tr>
        <tr><td>Pendapatan Bersih Komisi Platform</td><td class="right">${moneyFmt(snap.netRevenue)}</td></tr>
        <tr><td>(-) Beban Langsung / Subsidi & Kompensasi Mitra</td><td class="right">- ${moneyFmt(snap.totalDirectSubsidy)}</td></tr>
        <tr><td><strong>Laba Kotor (Gross Profit)</strong></td><td class="right"><strong>${moneyFmt(snap.grossProfit)}</strong></td></tr>
        ${Object.entries(snap.opexByCat).map(([cat, amt]) => `<tr><td style="padding-left:24px;">(-) OPEX: ${cat}</td><td class="right">- ${moneyFmt(amt)}</td></tr>`).join('')}
        <tr class="total-row"><td>LABA BERSIH OPERASIONAL (EBITDA / NET PROFIT)</td><td class="right">${moneyFmt(snap.netProfit)}</td></tr>
      </table>

      <h3 style="font-size:14px; color:#0B3E8C; margin-bottom:8px;">II. Rincian Mutasi Terakhir (Maks. 30 Transaksi)</h3>
      <table>
        <thead><tr><th>Tanggal</th><th>Ref</th><th>Kategori</th><th>Keterangan</th><th class="right">Nominal</th></tr></thead>
        <tbody>
          ${snap.ledgerRows.slice(0, 30).map(r => `
            <tr>
              <td>${r.date}</td>
              <td>${r.ref}</td>
              <td>${r.category}</td>
              <td>${r.desc}</td>
              <td class="right">${r.type === 'IN' ? '+' : '-'} ${moneyFmt(r.amount)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
      <p style="font-size:10px; color:#64748b;">Laporan ini dihasilkan secara otomatis dari sistem pembukuan elektronik Dopen Indonesia.</p>
    </body>
    </html>
  `);
  win.document.close();
}
