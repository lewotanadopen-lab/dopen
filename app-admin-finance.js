// app-admin-finance.js - Modul Kas, Rekap Kas Fisik Wajib Setor (Posko + Pitstop), Pencairan BI-FAST, Klaim Insiden Anti-Fraud, Approval & Dopen Pitstop
let adminWalletSubTab = 'cash'; // 'cash' | 'pitstop'

function escFinAttr(val) {
  return String(val ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function fillRemittanceFromCalc(amount, noteText) {
  const amtEl = document.getElementById('remitAmount');
  const noteEl = document.getElementById('remitNotes');
  const refEl = document.getElementById('remitRef');
  if (amtEl) amtEl.value = Math.max(0, Math.round(Number(amount) || 0));
  if (noteEl) noteEl.value = noteText || 'Setoran kas fisik posko & Dopen Pitstop ke Rekening 1 Pintu';
  if (refEl && !refEl.value) {
    const tgl = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' });
    refEl.placeholder = `No. Ref Transfer / Setor (${tgl})`;
  }
  amtEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  showDopenToast('Nominal wajib setor otomatis diisi ke formulir!');
}

function updateDriverWithdrawPreview() {
  const box = document.getElementById('wdCalcPreview');
  if (!box) return;
  const st = window.DOPEN_STATE;
  const p = st.profile || {};
  const zone = st.activeZone || {};
  const amt = Number(document.getElementById('wdAmount')?.value) || 0;
  const primaryBank = zone.primary_payout_bank || 'BRI';
  const otherFee = Number(zone.other_bank_admin_fee ?? 2500);
  const isPrimary = (p.bank_name || '').toLowerCase() === primaryBank.toLowerCase();
  const fee = amt > 0 ? (isPrimary ? 0 : otherFee) : 0;
  const net = Math.max(0, amt - fee);

  box.innerHTML = `
    <div class="flex justify-between"><span>Nominal Penarikan</span><strong>${moneyFmt(amt)}</strong></div>
    <div class="flex justify-between"><span>Biaya Admin (${isPrimary ? `${primaryBank} Gratis` : 'BI-FAST Bank Lain'})</span><strong class="${fee === 0 ? 'text-emerald-700' : 'text-amber-800'}">${fee === 0 ? 'Rp 0 (GRATIS)' : '- ' + moneyFmt(fee)}</strong></div>
    <div class="flex justify-between pt-1.5 border-t border-slate-200 text-xs"><span class="font-black text-slate-800">Dana Bersih Diterima</span><strong class="text-dopen font-black">${moneyFmt(net)}</strong></div>
  `;
}

// =========================================================================
// 1. RENDER TAB DOMPET / PROMO / KAS & DOPEN PITSTOP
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

  if (st.profile.role === 'merchant') {
    return typeof renderMerchantLapakTab === 'function' ? renderMerchantLapakTab() : renderMerchantOrders();
  }

  // ---------------- TAMPILAN DOMPET MITRA DRIVER ----------------
  if (st.profile.role === 'driver') {
    await refreshProfile();
    const p = st.profile || {};
    const zone = st.activeZone || {};
    const primaryBank = zone.primary_payout_bank || 'BRI';
    const otherFee = Number(zone.other_bank_admin_fee ?? 2500);
    const minWd = Number(zone.min_withdraw_amount ?? 50000);
    const schedule = zone.payout_schedule_note || 'Diproses 2x sehari pukul 11.00 & 16.00 WITA';
    const bankVerified = p.bank_verification_status === 'verified' && Boolean(p.bank_account_number);
    const isPrimary = (p.bank_name || '').toLowerCase() === primaryBank.toLowerCase();

    const [{ data: txs }, { data: myReqs }, { data: myPitstops }] = await Promise.all([
      window.sb.from('wallet_transactions').select('*').eq('user_id', st.user.id).order('created_at', { ascending: false }).limit(20),
      window.sb.from('withdrawals').select('*').eq('driver_id', st.user.id).eq('status', 'pending').order('created_at', { ascending: false }),
      window.sb.from('pitstop_services').select('*').eq('driver_id', st.user.id).eq('status', 'active').order('created_at', { ascending: true })
    ]);

    const activePitstop = (myPitstops && myPitstops.length > 0) ? myPitstops[0] : null;

    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}

      ${activePitstop ? (() => {
        const tot = Number(activePitstop.total_price) || 0;
        const paid = Number(activePitstop.paid_amount) || 0;
        const rem = Math.max(0, tot - paid);
        const pct = tot > 0 ? Math.min(100, Math.round((paid / tot) * 100)) : 100;
        return `
          <div class="bg-indigo-50 border-2 border-indigo-400 rounded-2xl p-3.5 mb-3 text-xs space-y-1.5 shadow-sm animate-dopen-card">
            <div class="flex justify-between items-center font-black text-indigo-900">
              <span>🔧 Cicilan Dopen Pitstop (${pct}%)</span>
              <span>Sisa: ${moneyFmt(rem)}</span>
            </div>
            <div class="text-[11px] font-bold text-slate-700">${activePitstop.item_summary} (${activePitstop.workshop_name || 'Dopen Pitstop'})</div>
            <div class="w-full h-2 bg-white rounded-full overflow-hidden border border-indigo-200">
              <div class="h-full bg-gradient-to-r from-[#1264D8] to-emerald-500 rounded-full" style="width:${pct}%"></div>
            </div>
            <div class="flex justify-between text-[10px] text-slate-500 font-semibold">
              <span>Potong otomatis ${moneyFmt(activePitstop.deduct_per_trip || 3000)} / trip</span>
              ${activePitstop.due_date ? `<span>Jatuh tempo: <strong>${activePitstop.due_date}</strong></span>` : ''}
            </div>
          </div>
        `;
      })() : ''}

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
        <button id="btnReqTopup" onclick="requestDriverTopup()" class="w-full bg-dopen text-white font-extrabold py-3 rounded-xl border border-amber-400 shadow text-xs">Ajukan Top-Up Deposit</button>
      </div>

      ${(myReqs && myReqs.length > 0) ? `
        <div class="bg-amber-50 border border-amber-300 rounded-2xl p-3 mb-3 text-xs space-y-1">
          <div class="font-extrabold text-amber-800">Menunggu Verifikasi (${myReqs.length}):</div>
          ${myReqs.map(r => `<div>• ${r.request_type === 'topup' ? 'Top-Up' : 'Tarik Saldo'} <strong>${moneyFmt(r.amount)}</strong>${r.request_type !== 'topup' && Number(r.net_amount) > 0 ? ` (Bersih: ${moneyFmt(r.net_amount)})` : ''}</div>`).join('')}
        </div>
      ` : ''}

      <div class="bg-white border-2 ${bankVerified ? 'border-slate-200' : 'border-amber-400'} rounded-2xl p-3.5 mb-4 space-y-2.5 text-xs shadow-sm">
        <div class="flex justify-between items-center">
          <div class="font-black text-sm text-slate-800">Tarik Saldo ke Rekening Bank</div>
          <span class="px-2 py-0.5 rounded-lg text-[9px] font-black ${bankVerified ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}">
            ${bankVerified ? 'REKENING TERVERIFIKASI ✓' : 'PERLU VERIFIKASI'}
          </span>
        </div>

        ${bankVerified ? `
          <div class="p-2.5 rounded-xl border ${isPrimary ? 'bg-emerald-50/80 border-emerald-300' : 'bg-blue-50/60 border-blue-200'} space-y-0.5">
            <div class="font-black text-slate-900">${p.bank_name} • ${p.bank_account_number}</div>
            <div class="text-[11px] text-slate-600">a.n. <strong>${p.bank_account_holder || p.full_name}</strong></div>
            <div class="text-[10px] font-bold ${isPrimary ? 'text-emerald-700' : 'text-amber-800'} pt-0.5">
              ${isPrimary ? `✓ Bank Utama Dopen — Bebas Biaya Admin (Rp 0)` : `Bank lain — Potong BI-FAST ${moneyFmt(otherFee)} • Jadwal: ${schedule}`}
            </div>
          </div>

          <input id="wdAmount" type="number" oninput="updateDriverWithdrawPreview()" placeholder="Nominal tarik (min. ${moneyFmt(minWd)})" class="dopen-input" />
          <div id="wdCalcPreview" class="p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1 text-[11px] text-slate-600">
            <div class="text-slate-400">Ketik nominal penarikan (min. ${moneyFmt(minWd)}) untuk melihat rincian dana bersih diterima.</div>
          </div>
          <button id="btnReqWithdraw" onclick="requestDriverWithdraw()" class="w-full bg-slate-900 hover:bg-dopen text-white font-extrabold py-3 rounded-xl border border-amber-400 text-xs transition">
            Ajukan Penarikan ke ${p.bank_name}
          </button>
        ` : `
          <div class="p-3 bg-amber-50 border border-amber-300 rounded-xl text-amber-900 space-y-2 leading-relaxed">
            <div>Demi keamanan saldo Anda, penarikan dana hanya bisa dikirim ke <strong>rekening bank milik sendiri yang sudah diverifikasi Admin</strong>.</div>
            <div class="text-[10px] text-slate-600">Bank Utama Gratis Admin: <strong>${primaryBank} (Rp 0)</strong> • Bank lain BI-FAST ${moneyFmt(otherFee)}.</div>
            <button onclick="showDriverBankForm=true; switchTab('home');" class="w-full bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400 text-xs">
              Lengkapi / Cek Status Rekening di Radar →
            </button>
          </div>
        `}
      </div>

      <div class="font-black text-xs text-slate-700 mb-2">Riwayat Mutasi Dompet</div>
      <div class="space-y-2">
        ${(txs || []).map(t => `
          <div class="p-3 bg-white border border-slate-200 rounded-xl flex justify-between items-center gap-2 text-xs">
            <div class="min-w-0">
              <div class="font-bold text-slate-800 truncate">${t.notes || t.type}</div>
              <div class="text-[10px] text-slate-400">${new Date(t.created_at).toLocaleString('id-ID')}</div>
            </div>
            <strong class="shrink-0 ${Number(t.amount) >= 0 ? 'text-emerald-700' : 'text-red-600'}">${Number(t.amount) >= 0 ? '+' : ''}${moneyFmt(t.amount)}</strong>
          </div>
        `).join('') || '<p class="text-xs text-slate-400 text-center py-4 bg-slate-50 rounded-xl">Belum ada mutasi saldo.</p>'}
      </div>
    `;
    return;
  }

  // ---------------- TAMPILAN ADMIN (PUSAT & CABANG: 2 SUB-TAB) ----------------
  const isSuper = isSuperAdmin();
  const myZoneId = st.profile?.assigned_zone_id;

  if (typeof setDopenLoading === 'function') setDopenLoading(true);
  try {
    if (adminWalletSubTab === 'pitstop') {
      return await renderAdminPitstopSubTab(panel, isSuper, myZoneId);
    }

    const nowObj = new Date();
    const todayStr = nowObj.toISOString().slice(0, 10);
    const startOfMonthIso = new Date(nowObj.getFullYear(), nowObj.getMonth(), 1).toISOString();

    let pitCashQuery = window.sb
      .from('pitstop_services')
      .select('id, zone_id, dp_paid, manual_cash_paid, total_price, status, item_summary, created_at, driver:profiles!driver_id(full_name, plate_number)')
      .order('created_at', { ascending: false })
      .limit(500);
    if (!isSuper && myZoneId) pitCashQuery = pitCashQuery.eq('zone_id', myZoneId);

    const [
      { data: zones },
      { data: pendingReqs },
      { data: approvedTopups },
      { data: approvals },
      { data: allShops },
      { data: incidentOrders },
      { data: monthApprovedClaims },
      { data: suspendedUsers },
      { data: remittances },
      { data: driverVehicles },
      { data: pitCashRows }
    ] = await Promise.all([
      window.sb.from('service_zones').select('*').order('created_at', { ascending: true }),
      window.sb.from('withdrawals').select('*, driver:profiles!driver_id(full_name, role, wallet_balance, assigned_zone_id, bank_name, bank_account_number, bank_account_holder, bank_verification_status)').eq('status', 'pending').order('created_at', { ascending: false }),
      window.sb.from('withdrawals').select('amount, bank_info, processed_at, created_at, driver:profiles!driver_id(assigned_zone_id)').eq('request_type', 'topup').eq('status', 'approved').limit(1000),
      window.sb.from('approval_requests').select('*, requester:profiles!requester_id(full_name), zone:service_zones!zone_id(zone_name)').order('created_at', { ascending: false }).limit(30),
      window.sb.from('merchants').select('id, owner_id, shop_name, zone_id, is_open, is_featured_ad'),
      window.sb.from('orders').select('*').eq('incident_status', 'pending_review').order('created_at', { ascending: false }),
      window.sb.from('orders').select('driver_id, merchant_id').eq('incident_status', 'approved').gte('created_at', startOfMonthIso),
      window.sb.from('profiles').select('id, full_name, phone, role, suspension_reason, pending_penalty_amount').eq('is_suspended', true),
      window.sb.from('hq_cash_remittances').select('*, zone:service_zones!zone_id(zone_name), submitter:profiles!submitted_by(full_name)').order('created_at', { ascending: false }).limit(500),
      window.sb.from('profiles').select('id, vehicle_type, full_name').eq('role', 'driver'),
      pitCashQuery
    ]);

    const allZonesList = zones || [];
    const zoneObjMap = Object.fromEntries(allZonesList.map(z => [z.id, z]));
    const drvMap = Object.fromEntries((driverVehicles || []).map(d => [d.id, d]));
    const shopMap = Object.fromEntries((allShops || []).map(s => [s.id, s]));
    const activeZoneObj = zoneObjMap[myZoneId] || st.activeZone || allZonesList[0] || {};
    const hqAccountLabel = activeZoneObj.hq_bank_account || 'Rekening Resmi Dopen (1 Pintu Pusat)';
    const fallbackZoneId = activeZoneObj.id || allZonesList[0]?.id || null;

    // -----------------------------------------------------------------------
    // HITUNG OTOMATIS KAS FISIK WAJIB SETOR PER WILAYAH (TOP-UP TUNAI + PITSTOP)
    // -----------------------------------------------------------------------
    const cashLedgerByZone = {};
    const ensureLedger = (zId) => {
      const key = zId || fallbackZoneId || 'global';
      if (!cashLedgerByZone[key]) {
        cashLedgerByZone[key] = {
          zoneId: key,
          zoneName: zoneObjMap[key]?.zone_name || 'Wilayah Utama',
          topupCashTotal: 0,
          topupCashToday: 0,
          pitstopCashTotal: 0,
          pitstopCashToday: 0,
          remittedReceived: 0,
          remittedPending: 0
        };
      }
      return cashLedgerByZone[key];
    };

    allZonesList.forEach(z => ensureLedger(z.id));

    // 1) Top-Up Tunai Posko yang sudah disetujui
    (approvedTopups || []).forEach(t => {
      const methodStr = (t.bank_info || '').toLowerCase();
      if (!methodStr.includes('tunai')) return; // Transfer Bank/QRIS langsung ke rekening pusat, bukan kas fisik posko
      const zKey = t.driver?.assigned_zone_id || fallbackZoneId;
      const rec = ensureLedger(zKey);
      const amt = Number(t.amount) || 0;
      rec.topupCashTotal += amt;
      if (((t.processed_at || t.created_at || '')).startsWith(todayStr)) {
        rec.topupCashToday += amt;
      }
    });

    // 2) Kas Fisik Dopen Pitstop (Servis Tunai + DP Cicilan + Pelunasan Tunai di Posko; potong per trip TIDAK dihitung)
    (pitCashRows || []).forEach(ps => {
      const zKey = ps.zone_id || fallbackZoneId;
      const rec = ensureLedger(zKey);
      const cashAmt = (Number(ps.dp_paid) || 0) + (Number(ps.manual_cash_paid) || 0);
      rec.pitstopCashTotal += cashAmt;
      if ((ps.created_at || '').startsWith(todayStr)) {
        rec.pitstopCashToday += cashAmt;
      }
    });

    // 3) Setoran Kas 1 Pintu (Diterima Pusat & Menunggu Verifikasi)
    (remittances || []).forEach(rm => {
      const zKey = rm.zone_id || fallbackZoneId;
      const rec = ensureLedger(zKey);
      const amt = Number(rm.amount) || 0;
      if (rm.status === 'received_hq') rec.remittedReceived += amt;
      else if (rm.status === 'pending_hq') rec.remittedPending += amt;
    });

    const myCashLedger = ensureLedger(myZoneId || fallbackZoneId);
    const myCashTotalIn = myCashLedger.topupCashTotal + myCashLedger.pitstopCashTotal;
    const myCashDueNow = Math.max(0, myCashTotalIn - myCashLedger.remittedReceived - myCashLedger.remittedPending);
    const myCashTodayIn = myCashLedger.topupCashToday + myCashLedger.pitstopCashToday;
    const autoRemitNote = `Setoran Kas ${myCashLedger.zoneName} • Top-Up Tunai ${moneyFmt(myCashLedger.topupCashTotal)} + Pitstop Tunai/DP ${moneyFmt(myCashLedger.pitstopCashTotal)}`;

    const recentPitCashList = (pitCashRows || [])
      .filter(ps => ((Number(ps.dp_paid) || 0) + (Number(ps.manual_cash_paid) || 0)) > 0)
      .slice(0, 5);

    const branchCashRows = Object.values(cashLedgerByZone)
      .map(b => {
        const totalIn = b.topupCashTotal + b.pitstopCashTotal;
        const dueNow = Math.max(0, totalIn - b.remittedReceived - b.remittedPending);
        return { ...b, totalIn, dueNow };
      })
      .filter(b => b.totalIn > 0 || b.remittedReceived > 0 || b.remittedPending > 0 || zoneObjMap[b.zoneId]?.is_active);

    const monthlyClaimCountMap = {};
    (monthApprovedClaims || []).forEach(c => {
      if (c.driver_id) monthlyClaimCountMap[c.driver_id] = (monthlyClaimCountMap[c.driver_id] || 0) + 1;
      if (c.merchant_id) monthlyClaimCountMap[`m_${c.merchant_id}`] = (monthlyClaimCountMap[`m_${c.merchant_id}`] || 0) + 1;
    });

    const filteredClaims = (!isSuper && myZoneId)
      ? (incidentOrders || []).filter(o => o.zone_id === myZoneId)
      : (incidentOrders || []);

    const filteredReqs = (!isSuper && myZoneId)
      ? (pendingReqs || []).filter(r => !r.driver?.assigned_zone_id || r.driver.assigned_zone_id === myZoneId)
      : (pendingReqs || []);

    const pendingApprovals = (approvals || []).filter(a => a.status === 'pending');
    const openShops = (allShops || []).filter(s => s.is_open);
    const myCityShops = isSuper ? openShops : openShops.filter(s => s.zone_id === myZoneId);
    const myRemittances = ((!isSuper && myZoneId)
      ? (remittances || []).filter(r => r.zone_id === myZoneId)
      : (remittances || [])).slice(0, 30);

    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}

      <div class="bg-gradient-to-r from-[#051E4A] to-[#1264D8] text-white rounded-3xl p-4 mb-4 border-2 border-amber-400 shadow-md flex flex-wrap justify-between items-center gap-3 animate-dopen-card">
        <div>
          <div class="text-[10px] font-black uppercase tracking-widest text-amber-300">Pusat Kas, Klaim & Layanan Armada</div>
          <h3 class="text-lg font-black">${isSuper ? 'Approval, Kas 1 Pintu & Dopen Pitstop' : 'Kas Posko, Klaim & Dopen Pitstop'}</h3>
        </div>
        <div class="flex gap-1.5 bg-white/15 p-1 rounded-2xl border border-white/25">
          <button onclick="adminWalletSubTab='cash'; renderWalletOrPromoTab();" class="px-3.5 py-2 rounded-xl text-xs font-black transition bg-amber-400 text-slate-900 shadow">Kas, Pencairan & Klaim</button>
          <button onclick="adminWalletSubTab='pitstop'; renderWalletOrPromoTab();" class="px-3.5 py-2 rounded-xl text-xs font-black transition text-white hover:bg-white/10">🔧 Dopen Pitstop (Bengkel)</button>
        </div>
      </div>

      ${!isSuper ? `
        <!-- KARTU REKAP KAS FISIK WAJIB SETOR OTOMATIS (ADMIN KOTA: POSKO + PITSTOP) -->
        <div class="bg-gradient-to-br from-[#04183B] via-[#0B3E8C] to-[#1264D8] text-white border-2 border-amber-400 rounded-3xl p-4 mb-4 shadow-lg space-y-3 text-xs animate-dopen-card">
          <div class="flex flex-wrap justify-between items-start gap-2">
            <div>
              <span class="px-2 py-0.5 rounded-full bg-amber-400 text-slate-900 font-black text-[9px] uppercase">REKAP OTOMATIS • POSKO + PITSTOP</span>
              <h3 class="text-base font-black mt-1">Kas Fisik Wajib Setor (${myCashLedger.zoneName})</h3>
              <div class="text-[10px] text-blue-200">Hanya menghitung uang tunai di tangan (Top-Up Tunai + Servis Tunai/DP Pitstop). Potongan cicilan per trip sudah otomatis masuk Pusat.</div>
            </div>
            <div class="text-right bg-white/10 border border-amber-300/60 rounded-2xl px-3.5 py-2 shrink-0">
              <div class="text-[9px] text-amber-200 font-bold uppercase">Wajib Setor Sekarang</div>
              <div class="text-xl font-black ${myCashDueNow > 0 ? 'text-amber-300' : 'text-emerald-300'}">${moneyFmt(myCashDueNow)}</div>
            </div>
          </div>

          <div class="grid grid-cols-2 md:grid-cols-4 gap-2">
            <div class="bg-white/10 rounded-2xl p-2.5 border border-white/15">
              <div class="text-[9px] text-blue-200 font-bold">Top-Up Tunai Posko</div>
              <div class="text-sm font-black text-white mt-0.5">${moneyFmt(myCashLedger.topupCashTotal)}</div>
              <div class="text-[9px] text-emerald-300">Hari ini: ${moneyFmt(myCashLedger.topupCashToday)}</div>
            </div>
            <div class="bg-white/10 rounded-2xl p-2.5 border border-white/15">
              <div class="text-[9px] text-blue-200 font-bold">🔧 Kas Tunai/DP Pitstop</div>
              <div class="text-sm font-black text-amber-300 mt-0.5">${moneyFmt(myCashLedger.pitstopCashTotal)}</div>
              <div class="text-[9px] text-emerald-300">Hari ini: ${moneyFmt(myCashLedger.pitstopCashToday)}</div>
            </div>
            <div class="bg-white/10 rounded-2xl p-2.5 border border-white/15">
              <div class="text-[9px] text-blue-200 font-bold">Sudah Diterima Pusat</div>
              <div class="text-sm font-black text-emerald-300 mt-0.5">${moneyFmt(myCashLedger.remittedReceived)}</div>
              <div class="text-[9px] text-blue-200">Kas masuk hari ini: ${moneyFmt(myCashTodayIn)}</div>
            </div>
            <div class="bg-white/10 rounded-2xl p-2.5 border border-white/15">
              <div class="text-[9px] text-blue-200 font-bold">Menunggu Verifikasi Pusat</div>
              <div class="text-sm font-black text-sky-200 mt-0.5">${moneyFmt(myCashLedger.remittedPending)}</div>
              <div class="text-[9px] text-blue-200">Total kas masuk: ${moneyFmt(myCashTotalIn)}</div>
            </div>
          </div>

          ${recentPitCashList.length > 0 ? `
            <div class="bg-slate-950/35 border border-white/15 rounded-2xl p-2.5 space-y-1">
              <div class="flex justify-between items-center text-[10px] font-black text-amber-300">
                <span>Uang Tunai Masuk Terbaru dari Kepala Bengkel Pitstop:</span>
                <button type="button" onclick="adminWalletSubTab='pitstop'; renderWalletOrPromoTab();" class="underline text-blue-200 hover:text-white">Lihat Semua →</button>
              </div>
              ${recentPitCashList.map(ps => {
                const cAmt = (Number(ps.dp_paid) || 0) + (Number(ps.manual_cash_paid) || 0);
                return `<div class="flex justify-between text-[10px] text-blue-100 border-t border-white/10 pt-1">
                  <span class="truncate pr-2">${ps.driver?.full_name || 'Driver'} (${ps.driver?.plate_number || '-'}) • ${ps.item_summary}</span>
                  <strong class="text-amber-300 shrink-0">${moneyFmt(cAmt)}</strong>
                </div>`;
              }).join('')}
            </div>
          ` : ''}

          ${myCashDueNow > 0 ? `
            <button type="button" onclick="fillRemittanceFromCalc(${myCashDueNow}, '${escFinAttr(autoRemitNote)}')" class="w-full bg-amber-400 hover:bg-amber-300 text-slate-900 font-black py-2.5 rounded-xl shadow transition">
              ↓ Isi Otomatis Nominal Wajib Setor (${moneyFmt(myCashDueNow)}) ke Formulir
            </button>
          ` : `
            <div class="text-center py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 font-extrabold text-[11px]">
              ✓ Kas Fisik Posko & Pitstop Sudah Klop / Tidak Ada Tunggakan Setoran
            </div>
          `}
        </div>

        <div class="bg-blue-50/80 border-2 border-amber-400 rounded-2xl p-4 mb-5 space-y-2.5 text-xs animate-dopen-card">
          <div class="font-black text-dopen text-sm">Setoran Kas Posko ke Rekening 1 Pintu Perusahaan</div>
          <div class="text-[11px] text-slate-600">Rekening Tujuan Resmi: <strong>${hqAccountLabel}</strong></div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
            <input id="remitAmount" type="number" placeholder="Nominal setoran tunai (Rp)" class="dopen-input" />
            <input id="remitRef" type="text" placeholder="No. Referensi / Tanggal Setor" class="dopen-input" />
          </div>
          <input id="remitNotes" type="text" placeholder="Catatan setoran posko (cth: Setoran top-up tunai & kas bengkel Pitstop)..." class="dopen-input" />
          <label class="block border-2 border-dashed border-amber-400 bg-white rounded-xl p-2 text-center cursor-pointer font-bold text-slate-700">
            ${DOPEN_ICONS.camera} <span id="remitProofLabel">Foto Bukti Transfer / Setoran 1 Pintu</span>
            <input id="remitProofInput" type="file" accept="image/*" onchange="document.getElementById('remitProofLabel').innerText = this.files[0]?.name || 'Bukti dipilih'" class="hidden" />
          </label>
          <button onclick="submitHqCashRemittance()" class="w-full bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">Kirim Bukti Setoran Kas ke Pusat</button>
        </div>
      ` : `
        <!-- MONITORING KAS FISIK CABANG (KHUSUS SUPER ADMIN PUSAT) -->
        <div class="bg-white border-2 border-amber-400 rounded-3xl p-4 mb-5 shadow-sm text-xs space-y-3 animate-dopen-card">
          <div class="flex justify-between items-center">
            <div>
              <span class="px-2 py-0.5 rounded bg-dopen text-white font-black text-[9px] uppercase">AUDIT KAS 1 PINTU</span>
              <h3 class="font-black text-sm text-slate-900 mt-1">Pantauan Kas Fisik Wajib Setor per Cabang (Top-Up Tunai + Pitstop)</h3>
            </div>
            <span class="px-2.5 py-1 rounded-xl bg-amber-100 text-amber-900 font-black text-[10px]">
              Total Belum Disetor: ${moneyFmt(branchCashRows.reduce((s, b) => s + b.dueNow, 0))}
            </span>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-[11px]">
              <thead>
                <tr class="text-slate-400 border-b border-slate-200">
                  <th class="pb-2 font-extrabold">Wilayah Cabang</th>
                  <th class="pb-2 font-extrabold text-right">Top-Up Tunai</th>
                  <th class="pb-2 font-extrabold text-right">Kas Pitstop</th>
                  <th class="pb-2 font-extrabold text-right">Diterima Pusat</th>
                  <th class="pb-2 font-extrabold text-right">Menunggu</th>
                  <th class="pb-2 font-extrabold text-right">Wajib Setor</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${branchCashRows.map(b => `
                  <tr class="hover:bg-slate-50">
                    <td class="py-2 font-black text-slate-900">${b.zoneName}</td>
                    <td class="py-2 text-right">${moneyFmt(b.topupCashTotal)}</td>
                    <td class="py-2 text-right font-bold text-indigo-700">${moneyFmt(b.pitstopCashTotal)}</td>
                    <td class="py-2 text-right text-emerald-700 font-bold">${moneyFmt(b.remittedReceived)}</td>
                    <td class="py-2 text-right text-amber-700 font-bold">${moneyFmt(b.remittedPending)}</td>
                    <td class="py-2 text-right">
                      <span class="px-2 py-0.5 rounded-lg font-black ${b.dueNow > 0 ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-800'}">${moneyFmt(b.dueNow)}</span>
                    </td>
                  </tr>
                `).join('') || '<tr><td colspan="6" class="py-4 text-center text-slate-400">Belum ada pergerakan kas fisik cabang.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>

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

      <!-- ANTREAN VERIFIKASI SALDO & PENARIKAN DANA (DRIVER & UMKM) -->
      <div class="mb-5 animate-dopen-card">
        <h3 class="font-black text-sm text-dopen mb-2">Antrean Verifikasi Saldo & Penarikan Dana (${filteredReqs.length})</h3>
        <div class="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
          ${filteredReqs.map(r => {
            const isTopup = r.request_type === 'topup';
            const isMerchWd = r.driver?.role === 'merchant';
            const dZone = zoneObjMap[r.driver?.assigned_zone_id] || activeZoneObj;
            const bankName = r.bank_name || r.driver?.bank_name || '';
            const bankNum = r.bank_account_number || r.driver?.bank_account_number || '';
            const bankHolder = r.bank_account_holder || r.driver?.bank_account_holder || r.driver?.full_name || '';
            const pBank = dZone.primary_payout_bank || 'BRI';
            const isPrim = bankName && bankName.toLowerCase() === pBank.toLowerCase();
            const admFee = isTopup ? 0 : (r.admin_fee !== null && r.admin_fee !== undefined ? Number(r.admin_fee) : (isPrim ? 0 : Number(dZone.other_bank_admin_fee ?? 2500)));
            const netTransfer = isTopup ? Number(r.amount) : (Number(r.net_amount) > 0 ? Number(r.net_amount) : Math.max(0, Number(r.amount) - admFee));

            return `
              <div class="p-3.5 bg-blue-50/90 border-2 border-amber-400 rounded-2xl text-xs space-y-2 shadow-sm">
                <div class="flex justify-between items-start gap-2">
                  <div>
                    <span class="px-2 py-0.5 rounded text-[9px] font-black uppercase ${isTopup ? 'bg-dopen text-white' : (isMerchWd ? 'bg-amber-500 text-slate-900' : 'bg-slate-900 text-amber-300')}">${isTopup ? 'SETOR DEPOSIT' : (isMerchWd ? 'TARIK SALDO UMKM' : 'TARIK SALDO DRIVER')}</span>
                    <div class="font-black text-sm text-slate-900 mt-1">${r.driver?.full_name || 'Mitra'}</div>
                  </div>
                  <div class="text-right">
                    <div class="text-[10px] text-slate-500 font-bold">${isTopup ? 'Nominal Top-Up' : 'Potong Saldo'}</div>
                    <div class="text-sm font-black text-slate-900">${moneyFmt(r.amount)}</div>
                  </div>
                </div>

                ${!isTopup ? `
                  <div class="bg-white rounded-xl p-2.5 border border-blue-200 space-y-1">
                    <div class="font-extrabold text-dopen">${bankName ? `${bankName} • ${bankNum}` : (r.bank_info || '-')}</div>
                    ${bankName ? `<div class="text-[10px] text-slate-600">a.n. <strong>${bankHolder}</strong> ${r.driver?.bank_verification_status === 'verified' ? '<span class="text-emerald-700 font-black">✓ Rekening Terverifikasi</span>' : ''}</div>` : ''}
                    <div class="flex justify-between pt-1 border-t border-slate-100 text-[11px]">
                      <span class="text-slate-500">Admin (${admFee === 0 ? 'Gratis Bank Utama' : 'BI-FAST'}): <strong>${moneyFmt(admFee)}</strong></span>
                      <span class="font-black text-emerald-700">Transfer Bersih: ${moneyFmt(netTransfer)}</span>
                    </div>
                  </div>
                ` : `
                  <div class="text-slate-600">Metode: <strong>${r.bank_info || '-'}</strong></div>
                `}

                ${r.proof_url ? `<img src="${r.proof_url}" class="w-full max-h-40 object-cover rounded-xl border border-slate-300" />` : ''}
                <div class="grid grid-cols-2 gap-2 pt-1">
                  <button onclick="rejectWalletRequest('${r.id}')" class="bg-slate-200 text-slate-700 font-bold py-2.5 rounded-xl">Tolak</button>
                  <button onclick="approveWalletRequest('${r.id}', '${r.driver_id}', ${r.amount}, ${r.driver?.wallet_balance || 0}, '${r.request_type || 'withdraw'}', ${netTransfer}, ${admFee})" class="bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400">
                    ${isTopup ? 'Setujui Top-Up' : `Transfer ${moneyFmt(netTransfer)} ✓`}
                  </button>
                </div>
              </div>
            `;
          }).join('') || '<p class="text-xs text-slate-400 text-center py-3 bg-slate-50 rounded-2xl col-span-full">Tidak ada pengajuan saldo tertunda.</p>'}
        </div>
      </div>

      <!-- VALIDASI KLAIM INSIDEN MITRA (DRIVER MOTOR / MOBIL / UMKM + REM ANTI-FRAUD) -->
      <div class="mb-5 animate-dopen-card">
        <h3 class="font-black text-sm text-dopen mb-2">Validasi Klaim Insiden Driver & UMKM (${filteredClaims.length})</h3>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          ${filteredClaims.map(c => {
            const z = zoneObjMap[c.zone_id] || st.activeZone || {};
            const isMerchClaim = c.incident_type === 'merchant_cancel_claim';
            const shopInfo = c.merchant_id ? shopMap[c.merchant_id] : null;
            const drvInfo = drvMap[c.driver_id] || {};
            const isCar = !isMerchClaim && (drvInfo.vehicle_type === 'mobil' || c.service_type === 'mobil');
            const isFict = c.incident_type === 'fictitious_order';
            const usedClaims = isMerchClaim ? (monthlyClaimCountMap[`m_${c.merchant_id}`] || 0) : (monthlyClaimCountMap[c.driver_id] || 0);
            const maxClaims = Number(z.max_claims_per_month ?? 2);
            const overQuota = usedClaims >= maxClaims;

            let capAmount = 15000;
            let suggestedComp = 15000;
            if (isMerchClaim) {
              capAmount = Number(z.merchant_cancel_max_comp ?? 60000);
              const pct = Number(z.merchant_cancel_comp_pct ?? 65);
              suggestedComp = Math.min(capAmount, Math.round((Number(c.food_subtotal || c.final_fare || 0) * pct) / 100));
            } else if (isCar) {
              capAmount = isFict ? Number(z.car_cancel_max_comp ?? 15000) : Number(z.car_tire_max_aid ?? 25000);
              suggestedComp = isFict ? Math.min(capAmount, Number(c.gross_fare || capAmount)) : capAmount;
            } else {
              capAmount = isFict ? Number(z.fictitious_order_max_comp ?? 50000) : Number(z.tire_repair_max_aid ?? 15000);
              suggestedComp = isFict ? Math.min(capAmount, Number(c.food_subtotal || c.gross_fare || capAmount)) : capAmount;
            }

            return `
              <div class="p-3.5 bg-white border-2 ${overQuota ? 'border-red-400' : 'border-amber-400'} rounded-2xl text-xs space-y-2 shadow-sm">
                <div class="flex justify-between items-start gap-2">
                  <div>
                    <div class="flex flex-wrap items-center gap-1">
                      <span class="px-2 py-0.5 rounded text-[9px] font-black uppercase ${isMerchClaim ? 'bg-amber-500 text-slate-900' : 'bg-slate-900 text-amber-300'}">${isMerchClaim ? 'KLAIM MODAL UMKM' : (isFict ? 'ORDER FIKTIF' : 'BAN BOCOR / DARURAT')}</span>
                      ${!isMerchClaim ? `<span class="px-2 py-0.5 rounded bg-blue-100 text-dopen text-[9px] font-black uppercase">${isCar ? 'DOPEN CAR' : 'MOTOR'}</span>` : ''}
                      <span class="px-2 py-0.5 rounded text-[9px] font-black ${overQuota ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-800'}">Klaim Bln Ini: ${usedClaims}/${maxClaims}</span>
                    </div>
                    <div class="font-extrabold text-sm text-slate-900 mt-1">${c.order_code} • ${isMerchClaim ? (shopInfo?.shop_name || 'Mitra UMKM') : (drvInfo.full_name || 'Driver')}</div>
                  </div>
                  <span class="text-[10px] font-bold text-slate-500 shrink-0">Plafon: ${moneyFmt(capAmount)}</span>
                </div>
                ${overQuota ? `<div class="p-2 bg-red-50 border border-red-200 rounded-xl text-[10px] text-red-700 font-bold">⚠ Peringatan Anti-Fraud: Mitra ini sudah mencapai batas kuota ${maxClaims}x klaim bulan ini!</div>` : ''}
                <p class="text-slate-700">${c.incident_note || '-'}</p>
                ${(c.incident_lat || c.pickup_lat) ? `<a href="https://maps.google.com/?q=${c.incident_lat || c.pickup_lat},${c.incident_lng || c.pickup_lng}" target="_blank" class="inline-block text-[10px] font-extrabold text-dopen underline">Lihat Koordinat GPS di Peta →</a>` : ''}
                ${c.incident_photo_url ? `<img src="${c.incident_photo_url}" class="w-full max-h-40 object-cover rounded-xl border border-slate-200" />` : ''}
                <div>
                  <label class="text-[10px] text-slate-500 font-bold">Nominal Kompensasi ke Saldo ${isMerchClaim ? 'UMKM' : 'Driver'} (Maks ${moneyFmt(capAmount)})</label>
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
    `;
  } finally {
    if (typeof setDopenLoading === 'function') setDopenLoading(false);
  }
}

// =========================================================================
// 2. SUB-TAB DOPEN PITSTOP (BENGKEL SERVIS RINGAN ONGKOS GRATIS + CICILAN)
// =========================================================================
async function renderAdminPitstopSubTab(panel, isSuper, myZoneId) {
  let pitQuery = window.sb
    .from('pitstop_services')
    .select('*, driver:profiles!driver_id(full_name, plate_number, vehicle_type, total_trips, avg_rating)')
    .order('created_at', { ascending: false })
    .limit(60);
  if (!isSuper && myZoneId) pitQuery = pitQuery.eq('zone_id', myZoneId);

  const [{ data: pitList }, { data: drivers }] = await Promise.all([
    pitQuery,
    window.sb.from('profiles').select('id, full_name, plate_number, vehicle_type, total_trips, avg_rating, assigned_zone_id, driver_verification_status').eq('role', 'driver').eq('driver_verification_status', 'verified').order('full_name', { ascending: true })
  ]);

  const allPit = pitList || [];
  const activePit = allPit.filter(x => x.status === 'active');
  const todayStr = new Date().toISOString().slice(0, 10);
  const totalPiutang = activePit.reduce((s, x) => s + Math.max(0, (Number(x.total_price) || 0) - (Number(x.paid_amount) || 0)), 0);
  const totalKasTunaiPit = allPit.reduce((s, x) => s + (Number(x.dp_paid) || 0) + (Number(x.manual_cash_paid) || 0), 0);
  const todayKasTunaiPit = allPit
    .filter(x => (x.created_at || '').startsWith(todayStr))
    .reduce((s, x) => s + (Number(x.dp_paid) || 0) + (Number(x.manual_cash_paid) || 0), 0);
  const eligibleDrivers = (drivers || []).filter(d => isSuper || !myZoneId || !d.assigned_zone_id || d.assigned_zone_id === myZoneId);

  panel.innerHTML = `
    ${renderEmbeddedUserStrip()}

    <div class="bg-gradient-to-r from-[#051E4A] to-[#1264D8] text-white rounded-3xl p-4 mb-4 border-2 border-amber-400 shadow-md flex flex-wrap justify-between items-center gap-3 animate-dopen-card">
      <div>
        <div class="text-[10px] font-black uppercase tracking-widest text-amber-300">Program Loyalitas & Perawatan Armada</div>
        <h3 class="text-lg font-black">🔧 Dopen Pitstop (Servis Ringan & Cicilan)</h3>
        <div class="text-[11px] text-blue-200 mt-0.5">
          Kas Tunai/DP Hari Ini: <strong class="text-emerald-300">${moneyFmt(todayKasTunaiPit)}</strong> • Total Kas Tunai: <strong class="text-amber-300">${moneyFmt(totalKasTunaiPit)}</strong> • Cicilan Aktif: <strong>${activePit.length}</strong> (Piutang: <strong class="text-white">${moneyFmt(totalPiutang)}</strong>)
        </div>
      </div>
      <div class="flex gap-1.5 bg-white/15 p-1 rounded-2xl border border-white/25">
        <button onclick="adminWalletSubTab='cash'; renderWalletOrPromoTab();" class="px-3.5 py-2 rounded-xl text-xs font-black transition text-white hover:bg-white/10">Kas, Pencairan & Klaim</button>
        <button onclick="adminWalletSubTab='pitstop'; renderWalletOrPromoTab();" class="px-3.5 py-2 rounded-xl text-xs font-black transition bg-amber-400 text-slate-900 shadow">🔧 Dopen Pitstop (Bengkel)</button>
      </div>
    </div>

    ${isSuper ? '<div id="superAdminPitstopInvMount"></div>' : ''}

    <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-4 animate-dopen-card">
      <div class="bg-blue-50/70 border-2 border-amber-400 rounded-3xl p-4 space-y-2.5 text-xs shadow-sm">
        <div class="font-black text-sm text-dopen">Catat Servis Ringan Mitra (Ongkos Kerja Gratis)</div>
        <div class="p-2.5 bg-white rounded-xl border border-blue-200 text-[10px] text-slate-600 leading-relaxed">
          <strong>Rem Kredit Sehat:</strong> Cicilan otomatis hanya untuk driver aktif <strong>≥ 30 trip & rating ≥ 4,7</strong>, maksimal <strong>1 cicilan aktif</strong>. Servis &gt; Rp 100.000 disarankan DP 30%–50%.
        </div>
        <div>
          <label class="text-[10px] font-bold text-slate-500 ml-1">Pilih Mitra Driver Terverifikasi</label>
          <select id="pitDriverSelect" class="dopen-input mt-0.5">
            ${eligibleDrivers.map(d => {
              const okCredit = (Number(d.total_trips) || 0) >= 30 && (Number(d.avg_rating || 5) >= 4.7);
              return `<option value="${d.id}">${d.full_name} (${d.plate_number || '-'}) • ${d.total_trips || 0} Trip ★${Number(d.avg_rating || 5).toFixed(1)} ${okCredit ? '✓ Layak Cicil' : '• Tunai Saja'}</option>`;
            }).join('') || '<option value="">Belum ada driver terverifikasi</option>'}
          </select>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <input id="pitWorkshopInput" type="text" value="Dopen Pitstop Posko" placeholder="Nama Bengkel / Rekanan" class="dopen-input" />
          <select id="pitPayMode" onchange="document.getElementById('pitCreditFields').classList.toggle('hidden', this.value === 'cash')" class="dopen-input">
            <option value="installment">Cicilan Potong Otomatis / Trip</option>
            <option value="cash">Lunas Tunai di Posko</option>
          </select>
        </div>
        <input id="pitItemsInput" type="text" placeholder="Rincian Suku Cadang (cth: Ganti Oli MPX2 + Kampas Rem Depan)" class="dopen-input" />
        <div class="grid grid-cols-2 gap-2">
          <input id="pitTotalPrice" type="number" placeholder="Total Harga Suku Cadang (Rp)" class="dopen-input" />
          <input id="pitDpPaid" type="number" value="0" placeholder="DP Dibayar (Rp)" class="dopen-input" />
        </div>
        <div id="pitCreditFields" class="grid grid-cols-2 gap-2">
          <div>
            <label class="text-[10px] font-bold text-slate-500 ml-1">Potong Cicilan / Trip (Rp)</label>
            <input id="pitDeductTrip" type="number" value="3000" class="dopen-input mt-0.5" />
          </div>
          <div>
            <label class="text-[10px] font-bold text-slate-500 ml-1">Tenor Jatuh Tempo (Hari)</label>
            <input id="pitTenorDays" type="number" value="14" min="3" max="30" class="dopen-input mt-0.5" />
          </div>
        </div>
        <label class="block border-2 border-dashed border-amber-400 bg-white rounded-xl p-2 text-center cursor-pointer font-bold text-slate-700">
          ${DOPEN_ICONS.camera} <span id="pitReceiptLbl">Upload Foto Nota Suku Cadang / Servis</span>
          <input id="pitReceiptInput" type="file" accept="image/*" onchange="document.getElementById('pitReceiptLbl').innerText = this.files[0]?.name || 'Nota dipilih'" class="hidden" />
        </label>
        <button id="btnSavePitstop" onclick="createPitstopService()" class="w-full bg-dopen hover:bg-blue-700 text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">
          + Catat Servis Dopen Pitstop
        </button>
      </div>

      <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 space-y-3 text-xs shadow-sm">
        <div class="font-black text-sm text-slate-800">Daftar Cicilan & Riwayat Servis (${allPit.length})</div>
        <div class="space-y-2.5 max-h-[470px] overflow-y-auto pr-1">
          ${allPit.map(x => {
            const tot = Number(x.total_price) || 0;
            const paid = Number(x.paid_amount) || 0;
            const cashReceived = (Number(x.dp_paid) || 0) + (Number(x.manual_cash_paid) || 0);
            const rem = Math.max(0, tot - paid);
            const pct = tot > 0 ? Math.min(100, Math.round((paid / tot) * 100)) : 100;
            const isPaidOff = x.status === 'paid_off' || rem === 0;
            const proofImg = x.validation_photo_url || x.receipt_url;

            return `
              <div class="p-3 rounded-2xl border-2 ${isPaidOff ? 'bg-slate-50 border-slate-200' : 'bg-indigo-50/50 border-indigo-300'} space-y-2">
                <div class="flex justify-between items-start gap-2">
                  <div>
                    <div class="font-black text-slate-900">${x.driver?.full_name || 'Driver'} <span class="text-[10px] text-dopen">(${x.driver?.plate_number || '-'})</span></div>
                    <div class="text-[11px] font-bold text-slate-700 mt-0.5">${x.item_summary}</div>
                    <div class="text-[10px] text-slate-500">${x.workshop_name || 'Dopen Pitstop'} • ${x.service_date || (x.created_at || '').slice(0, 10)} • Kas Fisik: <strong class="text-emerald-700">${moneyFmt(cashReceived)}</strong></div>
                  </div>
                  <span class="px-2 py-0.5 rounded-lg text-[9px] font-black uppercase shrink-0 ${isPaidOff ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}">
                    ${isPaidOff ? 'LUNAS ✓' : 'CICILAN AKTIF'}
                  </span>
                </div>

                <div class="space-y-1">
                  <div class="flex justify-between text-[10px] font-bold">
                    <span>Terbayar: ${moneyFmt(paid)} / ${moneyFmt(tot)} (${pct}%)</span>
                    <span class="${rem > 0 ? 'text-red-600' : 'text-emerald-700'}">Sisa: ${moneyFmt(rem)}</span>
                  </div>
                  <div class="w-full h-2 bg-white rounded-full overflow-hidden border border-slate-200">
                    <div class="h-full bg-gradient-to-r from-[#1264D8] to-emerald-500 rounded-full" style="width:${pct}%"></div>
                  </div>
                </div>

                <div class="flex flex-wrap justify-between items-center gap-2 pt-1">
                  <div class="text-[10px] text-slate-500">
                    ${!isPaidOff ? `Potong ${moneyFmt(x.deduct_per_trip || 3000)}/trip • Tempo: <strong>${x.due_date || '-'}</strong>` : 'Selesai dilunasi'}
                  </div>
                  <div class="flex items-center gap-1.5">
                    ${proofImg ? `<button onclick="showDopenAlert('Foto Validasi / Nota Pitstop', '<img src=\\'${proofImg}\\' class=\\'w-full rounded-xl border\\' />')" class="px-2 py-1 rounded-lg bg-blue-50 text-dopen font-bold text-[10px]">Foto/Nota</button>` : ''}
                    ${!isPaidOff ? `<button onclick="recordPitstopManualPay('${x.id}', ${rem}, '${escFinAttr(x.driver?.full_name || 'Driver')}')" class="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-black text-[10px]">Bayar / Lunasi</button>` : ''}
                  </div>
                </div>
              </div>
            `;
          }).join('') || '<p class="text-slate-400 text-center py-8">Belum ada catatan servis Dopen Pitstop.</p>'}
        </div>
      </div>
    </div>
  `;

  if (isSuper && typeof renderSuperAdminPitstopInventoryBox === 'function') {
    await renderSuperAdminPitstopInventoryBox('superAdminPitstopInvMount');
  }
}

async function createPitstopService() {
  const st = window.DOPEN_STATE;
  const driverId = document.getElementById('pitDriverSelect')?.value;
  const workshopName = (document.getElementById('pitWorkshopInput')?.value || 'Dopen Pitstop Posko').trim();
  const payMode = document.getElementById('pitPayMode')?.value || 'installment';
  const itemSummary = (document.getElementById('pitItemsInput')?.value || '').trim();
  const totalPrice = Number(document.getElementById('pitTotalPrice')?.value) || 0;
  let dpPaid = Math.max(0, Number(document.getElementById('pitDpPaid')?.value) || 0);
  const deductPerTrip = Math.max(1000, Number(document.getElementById('pitDeductTrip')?.value) || 3000);
  const tenorDays = Math.max(3, Number(document.getElementById('pitTenorDays')?.value) || 14);
  const fileEl = document.getElementById('pitReceiptInput');
  const btn = document.getElementById('btnSavePitstop');

  if (!driverId || !itemSummary || totalPrice <= 0) {
    return showDopenToast('Pilih driver, isi rincian suku cadang, dan total harga!', 'error');
  }

  const { data: drv } = await window.sb.from('profiles').select('full_name, total_trips, avg_rating, assigned_zone_id').eq('id', driverId).single();
  if (!drv) return;

  if (payMode === 'installment') {
    const trips = Number(drv.total_trips) || 0;
    const rating = Number(drv.avg_rating || 5);
    if ((trips < 30 || rating < 4.7) && !isSuperAdmin()) {
      return showDopenAlert(
        'Belum Memenuhi Syarat Cicilan',
        `Rem Kredit Sehat: Cicilan Pitstop khusus driver aktif minimal 30 trip & rating ≥ 4,7 (Saat ini: ${trips} trip, ★ ${rating.toFixed(1)}). Gunakan skema Lunas Tunai atau minta persetujuan Super Admin.`
      );
    }

    const { data: existingActive } = await window.sb.from('pitstop_services').select('id, item_summary').eq('driver_id', driverId).eq('status', 'active').limit(1);
    if (existingActive && existingActive.length > 0) {
      return showDopenAlert(
        'Masih Ada Cicilan Pitstop Aktif',
        `${drv.full_name} masih memiliki cicilan servis aktif ("${existingActive[0].item_summary}"). Lunasi terlebih dahulu sebelum membuka cicilan baru.`
      );
    }
    if (dpPaid > totalPrice) dpPaid = totalPrice;
  } else {
    dpPaid = totalPrice;
  }

  if (btn) { btn.disabled = true; btn.innerText = 'Menyimpan...'; }
  try {
    let receiptUrl = null;
    if (fileEl && fileEl.files[0]) receiptUrl = await compressProductImage(fileEl.files[0], 560);

    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + tenorDays);
    const isPaidOff = dpPaid >= totalPrice;

    const { error } = await window.sb.from('pitstop_services').insert([{
      driver_id: driverId,
      zone_id: drv.assigned_zone_id || st.profile?.assigned_zone_id || st.activeZone?.id || null,
      created_by: st.user.id,
      workshop_name: workshopName,
      item_summary: itemSummary,
      total_price: totalPrice,
      dp_paid: dpPaid,
      manual_cash_paid: 0,
      paid_amount: dpPaid,
      deduct_per_trip: isPaidOff ? 0 : deductPerTrip,
      due_date: isPaidOff ? null : dueDate.toISOString().slice(0, 10),
      status: isPaidOff ? 'paid_off' : 'active',
      receipt_url: receiptUrl
    }]);

    if (error) return showDopenAlert('Gagal Mencatat Servis', error.message);
    await logAdminActivity('PITSTOP_SERVICE', drv.full_name, `${itemSummary} • Total ${moneyFmt(totalPrice)} (DP/Tunai ${moneyFmt(dpPaid)})`);
    showDopenToast(`Servis Dopen Pitstop untuk ${drv.full_name} berhasil dicatat!`);
    renderWalletOrPromoTab();
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = '+ Catat Servis Dopen Pitstop'; }
  }
}

async function recordPitstopManualPay(pitId, remainingAmt, driverName) {
  const valStr = await showDopenPrompt(`Bayar Tunai / Lunasi Cicilan (${driverName})`, `Sisa ${moneyFmt(remainingAmt)} — ketik nominal bayar tunai di Posko`);
  if (!valStr) return;
  const rawPay = Number(String(valStr).replace(/[^\d]/g, '')) || 0;
  if (rawPay <= 0) return showDopenToast('Nominal pembayaran tidak valid.', 'error');

  const { data: rec } = await window.sb.from('pitstop_services').select('total_price, paid_amount, manual_cash_paid').eq('id', pitId).single();
  if (!rec) return;

  const actualRem = Math.max(0, (Number(rec.total_price) || 0) - (Number(rec.paid_amount) || 0));
  const payAmt = Math.min(actualRem, rawPay);
  const nextPaid = (Number(rec.paid_amount) || 0) + payAmt;
  const nextManualCash = (Number(rec.manual_cash_paid) || 0) + payAmt;
  const isLunas = nextPaid >= Number(rec.total_price);

  const { error } = await window.sb.from('pitstop_services').update({
    paid_amount: nextPaid,
    manual_cash_paid: nextManualCash,
    status: isLunas ? 'paid_off' : 'active'
  }).eq('id', pitId);

  if (error) return showDopenAlert('Gagal', error.message);
  await logAdminActivity('PITSTOP_PAY_MANUAL', driverName, `Bayar cicilan Pitstop tunai di posko ${moneyFmt(payAmt)}${isLunas ? ' (LUNAS)' : ''}`);
  showDopenToast(isLunas ? `Cicilan Dopen Pitstop ${driverName} LUNAS! Kas fisik +${moneyFmt(payAmt)} masuk rekap wajib setor.` : `Pembayaran tunai ${moneyFmt(payAmt)} tercatat ke rekap kas posko.`);
  renderWalletOrPromoTab();
}

// =========================================================================
// 3. AKSI TOP-UP & PENARIKAN SALDO MITRA (REKENING TERVERIFIKASI + BI-FAST)
// =========================================================================
async function requestDriverTopup() {
  const st = window.DOPEN_STATE;
  const amount = Number(document.getElementById('topupAmount')?.value) || 0;
  const method = document.getElementById('topupMethod')?.value || 'Setor Tunai di Posko Dopen';
  const fileEl = document.getElementById('topupProofInput');
  const btn = document.getElementById('btnReqTopup');

  if (amount < 20000) return showDopenToast('Nominal top-up minimal Rp 20.000!', 'error');

  if (btn) { btn.disabled = true; btn.innerText = 'Mengirim...'; }
  try {
    let proofUrl = null;
    if (fileEl && fileEl.files[0]) proofUrl = await compressProductImage(fileEl.files[0], 560);

    const { error } = await window.sb.from('withdrawals').insert([{
      driver_id: st.user.id,
      request_type: 'topup',
      amount,
      bank_info: method,
      proof_url: proofUrl,
      status: 'pending'
    }]);

    if (error) return showDopenAlert('Gagal Ajukan Top-Up', error.message);
    showDopenToast('Pengajuan Top-Up terkirim! Menunggu verifikasi Admin.');
    renderWalletOrPromoTab();
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = 'Ajukan Top-Up Deposit'; }
  }
}

async function requestDriverWithdraw() {
  const st = window.DOPEN_STATE;
  await refreshProfile();
  const p = st.profile || {};
  const zone = st.activeZone || {};
  const amount = Number(document.getElementById('wdAmount')?.value) || 0;
  const minWd = Number(zone.min_withdraw_amount ?? 50000);
  const primaryBank = zone.primary_payout_bank || 'BRI';
  const otherFee = Number(zone.other_bank_admin_fee ?? 2500);
  const btn = document.getElementById('btnReqWithdraw');

  if (p.bank_verification_status !== 'verified' || !p.bank_account_number) {
    return showDopenAlert('Rekening Belum Terverifikasi', 'Lengkapi dan tunggu verifikasi rekening bank Anda oleh Admin sebelum melakukan penarikan saldo.');
  }
  if (amount < minWd) {
    return showDopenToast(`Minimal penarikan saldo adalah ${moneyFmt(minWd)}!`, 'error');
  }
  if (amount > Number(p.wallet_balance || 0)) {
    return showDopenToast('Saldo Anda tidak mencukupi untuk nominal tersebut!', 'error');
  }

  const isPrimary = (p.bank_name || '').toLowerCase() === primaryBank.toLowerCase();
  const adminFee = isPrimary ? 0 : otherFee;
  const netAmount = Math.max(0, amount - adminFee);

  const ok = await showDopenConfirm(
    'Konfirmasi Penarikan Saldo',
    `Tarik ${moneyFmt(amount)} ke ${p.bank_name} (${p.bank_account_number} a.n. ${p.bank_account_holder || p.full_name})? Biaya admin: ${moneyFmt(adminFee)} • Dana bersih diterima: ${moneyFmt(netAmount)}.`,
    'Ya, Ajukan Tarik',
    'Batal'
  );
  if (!ok) return;

  if (btn) { btn.disabled = true; btn.innerText = 'Mengajukan...'; }
  try {
    const { error } = await window.sb.from('withdrawals').insert([{
      driver_id: st.user.id,
      request_type: 'withdraw',
      amount,
      bank_name: p.bank_name,
      bank_account_number: p.bank_account_number,
      bank_account_holder: p.bank_account_holder || p.full_name,
      admin_fee: adminFee,
      net_amount: netAmount,
      bank_info: `${p.bank_name} - ${p.bank_account_number} a.n. ${p.bank_account_holder || p.full_name} (Admin ${moneyFmt(adminFee)}, Bersih ${moneyFmt(netAmount)})`,
      status: 'pending'
    }]);

    if (error) return showDopenAlert('Gagal Ajukan Penarikan', error.message);
    showDopenToast(`Pengajuan tarik saldo ${moneyFmt(amount)} terkirim!`);
    renderWalletOrPromoTab();
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = `Ajukan Penarikan ke ${p.bank_name}`; }
  }
}

// =========================================================================
// 4. AKSI KAS 1 PINTU, KLAIM INSIDEN (DRIVER & UMKM), BLOKIR & APPROVAL
// =========================================================================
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

  const isMerchClaim = ord.incident_type === 'merchant_cancel_claim';
  const [{ data: z }, { data: drv }, { data: shop }] = await Promise.all([
    ord.zone_id ? window.sb.from('service_zones').select('*').eq('id', ord.zone_id).single() : { data: window.DOPEN_STATE.activeZone },
    ord.driver_id ? window.sb.from('profiles').select('vehicle_type').eq('id', ord.driver_id).single() : { data: null },
    ord.merchant_id ? window.sb.from('merchants').select('owner_id, shop_name').eq('id', ord.merchant_id).single() : { data: null }
  ]);

  const isCar = !isMerchClaim && (drv?.vehicle_type === 'mobil' || ord.service_type === 'mobil');
  const isFict = ord.incident_type === 'fictitious_order';
  const maxCap = isMerchClaim
    ? Number(z?.merchant_cancel_max_comp ?? 60000)
    : isCar
      ? (isFict ? Number(z?.car_cancel_max_comp ?? 15000) : Number(z?.car_tire_max_aid ?? 25000))
      : (isFict ? Number(z?.fictitious_order_max_comp ?? 50000) : Number(z?.tire_repair_max_aid ?? 15000));

  const inputAmount = Number(document.getElementById(`claimCompVal-${orderId}`)?.value) || 0;
  const finalAmount = Math.max(0, Math.min(maxCap, inputAmount));
  const recipientUserId = isMerchClaim ? shop?.owner_id : ord.driver_id;

  if (recipientUserId && typeof creditDriverCompensation === 'function') {
    await creditDriverCompensation(
      recipientUserId,
      finalAmount,
      'incident_compensation',
      ord.id,
      isMerchClaim
        ? `Ganti Modal Bahan Order Batal UMKM ${ord.order_code} (Komisi 0%)`
        : isFict
          ? `Kompensasi Order Fiktif ${ord.order_code} (${isCar ? 'Dopen Car' : 'Motor'})`
          : `Bantuan Tambal Ban / Kendala ${ord.order_code} (${isCar ? 'Dopen Car' : 'Motor'})`
    );
  }

  const ordUpdates = {
    incident_status: 'approved',
    incident_comp_amount: finalAmount,
    status: 'cancelled',
    cancel_reason: isMerchClaim
      ? 'Order batal/fiktif setelah disiapkan UMKM (ganti modal bahan tervalidasi)'
      : isFict
        ? 'Order fiktif / pemesan tidak dapat dihubungi (tervalidasi)'
        : 'Kendala ban bocor / darurat saat antar (terbantu)'
  };
  if (isMerchClaim) ordUpdates.platform_fee = 0;

  await window.sb.from('orders').update(ordUpdates).eq('id', orderId);

  if ((isFict || isMerchClaim) && ord.customer_id) {
    await window.sb.from('profiles').update({
      is_suspended: true,
      suspension_reason: `Akun ditangguhkan sementara akibat order fiktif/batal sepihak (${ord.order_code}). Hubungi Admin Posko untuk klarifikasi & penggantian kerugian.`,
      pending_penalty_amount: finalAmount
    }).eq('id', ord.customer_id);
  }

  await logAdminActivity(
    'APPROVE_INCIDENT_CLAIM',
    ord.order_code,
    `Cairkan ${moneyFmt(finalAmount)} ke saldo ${isMerchClaim ? 'UMKM' : 'Driver'}${(isFict || isMerchClaim) ? ' & blokir sementara pemesan' : ''}`,
    ord.zone_id
  );

  showDopenToast(`Kompensasi ${moneyFmt(finalAmount)} masuk ke saldo ${isMerchClaim ? 'Mitra UMKM' : 'Driver'}!`);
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

async function approveWalletRequest(reqId, driverId, amount, fallbackBal, reqType, netTransfer = null, adminFee = 0) {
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

  const { data: freshDrv } = await window.sb.from('profiles').select('wallet_balance').eq('id', driverId).single();
  const currentBal = Number(freshDrv?.wallet_balance ?? fallbackBal ?? 0);
  const newBal = isTopup ? currentBal + Number(amount) : Math.max(0, currentBal - Number(amount));

  await window.sb.from('withdrawals').update({ status: 'approved', processed_at: new Date().toISOString() }).eq('id', reqId);
  await window.sb.from('profiles').update({ wallet_balance: newBal }).eq('id', driverId);

  const txNote = isTopup
    ? `Top-Up Disetujui (Ref: ${reqId.slice(0, 6)})`
    : `Pencairan Disetujui • Transfer Bersih ${moneyFmt(netTransfer ?? amount)}${Number(adminFee) > 0 ? ` (BI-FAST ${moneyFmt(adminFee)})` : ' (Gratis Admin)'}`;

  await window.sb.from('wallet_transactions').insert([{
    user_id: driverId,
    type: isTopup ? 'topup' : 'withdrawal',
    amount: isTopup ? Number(amount) : -Number(amount),
    balance_after: newBal,
    notes: txNote
  }]);

  await logAdminActivity(
    isTopup ? 'APPROVE_TOPUP' : 'APPROVE_WITHDRAW',
    `Ref ${reqId.slice(0, 6)}`,
    isTopup ? `Top-Up ${moneyFmt(amount)}` : `Tarik ${moneyFmt(amount)} • Transfer Bersih ${moneyFmt(netTransfer ?? amount)} (Admin ${moneyFmt(adminFee)})`
  );
  showDopenToast(isTopup ? 'Saldo deposit berhasil ditambahkan!' : `Penarikan disetujui! Transfer bersih ${moneyFmt(netTransfer ?? amount)}.`);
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
