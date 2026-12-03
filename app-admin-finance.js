// app-admin-finance.js - Modul Khusus Kas & Klaim (Kas 1 Pintu, Klaim Insiden, Blokir, Approval & Verifikasi Saldo)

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
