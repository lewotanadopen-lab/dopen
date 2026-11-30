// app-admin.js - Modul Khusus Mitra UMKM (Fashion & Bahan Bangunan) & Dashboard Admin
async function exportOrdersAuditCSV() {
  const { data: orders } = await window.sb.from('orders').select('*').order('created_at', { ascending: false });
  if (!orders || orders.length === 0) return alert('Belum ada data transaksi.');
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
}

function toggleCustomMaterialInput(val) {
  const box = document.getElementById('customMaterialBox');
  if (box) box.classList.toggle('hidden', val !== 'Lainnya');
}

async function renderHistoryTab() {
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
            <select id="materialTypeSelect" onchange="toggleCustomMaterialInput(this.value)" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-xs">
              <option value="Kayu">Kayu</option>
              <option value="Batu Sertu">Batu Sertu</option>
              <option value="Batu Bata">Batu Bata</option>
              <option value="Bata Ringan">Bata Ringan</option>
              <option value="Batako">Batako</option>
              <option value="Semen">Semen</option>
              <option value="Pasir Halus">Pasir Halus</option>
              <option value="Pasir Kasar">Pasir Kasar</option>
              <option value="Lainnya">Lainnya (Ketik Manual)</option>
            </select>
            <div id="customMaterialBox" class="hidden">
              <input id="customMaterialInput" type="text" placeholder="Ketik jenis material lainnya..." class="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs" />
            </div>
            <label class="block text-xs font-extrabold text-slate-700 pt-1">Kesiapan Kendaraan Pengantar Toko:</label>
            <select id="hasFleetSelect" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-xs">
              <option value="true">Sudah Siap Kendaraan Toko (Langsung Antar)</option>
              <option value="false">Belum Ada Kendaraan (Butuh Pick Up / Dump Truck Dopen)</option>
            </select>
          </div>
        ` : ''}

        <input id="prodNameInput" type="text" placeholder="${isBuildingShop ? 'Nama/Ukuran Material (cth: Semen Kupang 40kg, Pasir 1 Ret)' : 'Nama Barang / Produk...'}" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl" />
        <div class="grid grid-cols-2 gap-2">
          <input id="prodPriceInput" type="number" placeholder="Harga (Rp)" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl" />
          <select id="prodUnitInput" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl font-bold">
            ${isBuildingShop ? `
              <option value="sak">per Sak</option>
              <option value="ret">per Ret / Truk</option>
              <option value="kubik">per Kubik (m³)</option>
              <option value="batang">per Batang / Lembar</option>
              <option value="buah">per Buah / Biji</option>
            ` : `
              <option value="pcs">per Pcs / Potong</option>
              <option value="ikat">per Ikat</option>
              <option value="tumpuk">per Tumpuk</option>
              <option value="kg">per Kg</option>
              <option value="bungkus">per Bungkus</option>
              <option value="porsi">per Porsi</option>
            `}
          </select>
        </div>
        <label class="block border-2 border-dashed border-amber-400 bg-white rounded-xl p-3 text-center cursor-pointer">
          ${DOPEN_ICONS.camera} <span id="photoLabel" class="text-xs font-bold text-slate-700">Pilih Foto Produk</span>
          <input id="prodPhotoInput" type="file" accept="image/*" onchange="document.getElementById('photoLabel').innerText = this.files[0]?.name || 'Foto dipilih'" class="hidden" />
        </label>
        <button id="btnAddProd" onclick="addMerchantProduct('${shop.id}', ${isBuildingShop})" class="w-full bg-dopen text-white font-extrabold py-3 rounded-xl border border-amber-400">+ Tampilkan di Etalase</button>
      </div>
      <div class="space-y-2">
        ${(products || []).map(p => `
          <div class="p-3 bg-white border border-slate-200 rounded-2xl flex gap-3 items-center text-sm">
            ${p.image_url ? `<img src="${p.image_url}" class="w-14 h-14 rounded-xl object-cover border shrink-0" />` : `<div class="w-14 h-14 rounded-xl bg-slate-100 flex items-center justify-center text-dopen shrink-0">${DOPEN_ICONS.umkm3d}</div>`}
            <div class="flex-1 min-w-0">
              <div class="font-bold text-slate-800 truncate">${p.name} ${p.material_type ? `(${p.material_type})` : ''}</div>
              <div class="text-dopen font-extrabold">Rp ${Number(p.price).toLocaleString('id-ID')} / ${p.unit || 'pcs'}</div>
              ${p.material_type ? `<div class="text-[10px] font-bold ${p.has_delivery_fleet ? 'text-emerald-700' : 'text-amber-700'}">${p.has_delivery_fleet ? '✓ Armada Toko Siap' : '⚠ Butuh Pick Up / Dump Truck'}</div>` : ''}
            </div>
            <button onclick="toggleProductStock('${p.id}', ${p.is_available})" class="px-2.5 py-1.5 rounded-xl text-xs font-extrabold ${p.is_available ? 'bg-blue-50 text-dopen border border-amber-400' : 'bg-slate-200 text-slate-600'}">
              ${p.is_available ? 'STOK ADA' : 'HABIS'}
            </button>
            <button onclick="deleteMerchantProduct('${p.id}')" class="text-slate-400 font-bold text-lg px-1">×</button>
          </div>
        `).join('')}
      </div>
    `;
    return;
  }

  let query = window.sb.from('orders').select('*').order('created_at', { ascending: false }).limit(25);
  if (st.profile.role === 'customer') query = query.eq('customer_id', st.user.id);
  if (st.profile.role === 'driver') query = query.eq('driver_id', st.user.id);
  const { data: orders } = await query;

  panel.innerHTML = `
    ${renderEmbeddedUserStrip()}
    <div class="flex justify-between items-center mb-3">
      <h3 class="font-extrabold text-base text-slate-800">${st.profile.role === 'admin' ? 'Audit & Semua Order' : 'Riwayat Aktivitas'}</h3>
      ${st.profile.role === 'admin' ? `<button onclick="exportOrdersAuditCSV()" class="bg-dopen text-white text-xs font-extrabold px-3 py-2 rounded-xl border border-amber-400">Ekspor CSV</button>` : ''}
    </div>
    <div class="space-y-2.5">
      ${(orders || []).map(o => `
        <div class="p-3.5 bg-white border border-slate-200 rounded-2xl text-sm">
          <div class="flex justify-between font-extrabold mb-1">
            <span class="text-dopen">${o.order_code}</span>
            <span class="uppercase px-2.5 py-0.5 rounded-lg bg-slate-100 text-xs">${o.status}</span>
          </div>
          <p class="text-xs text-slate-600">${o.pickup_address} → ${o.dropoff_address}</p>
          ${o.cancel_reason ? `<p class="text-xs text-amber-800 bg-amber-50 p-1.5 rounded-lg mt-1 font-semibold">Batal: ${o.cancel_reason} ${Number(o.cancel_compensation) > 0 ? `(Kompensasi: Rp ${Number(o.cancel_compensation).toLocaleString('id-ID')})` : ''}</p>` : ''}
          <p class="font-black text-slate-800 mt-1">Rp ${Number(o.final_fare).toLocaleString('id-ID')}</p>
        </div>
      `).join('') || '<p class="text-sm text-slate-400 text-center py-6">Belum ada transaksi.</p>'}
    </div>
  `;
}

async function renderWalletOrPromoTab() {
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');

  if (st.profile.role === 'customer') {
    const { data: promos } = await window.sb.from('promos').select('*').eq('is_active', true);
    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}
      <h3 class="font-extrabold text-base text-slate-800 mb-3">Voucher Promo</h3>
      <div class="space-y-2.5">
        ${(promos || []).map(p => `<div class="p-3.5 bg-blue-50 border-2 border-amber-400 rounded-2xl"><div class="font-black text-dopen text-base">${p.code}</div><p class="text-xs text-slate-600 mt-0.5">${p.description}</p></div>`).join('')}
      </div>
    `;
  } else if (st.profile.role === 'merchant') {
    renderMerchantOrders();
  } else if (st.profile.role === 'driver') {
    const { data: txs } = await window.sb.from('wallet_transactions').select('*').eq('user_id', st.user.id).order('created_at', { ascending: false }).limit(15);
    const { data: myReqs } = await window.sb.from('withdrawals').select('*').eq('driver_id', st.user.id).eq('status', 'pending');

    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}
      <div class="bg-blue-50/80 border-2 border-amber-400 rounded-2xl p-3.5 mb-3 space-y-2.5 text-sm">
        <div class="font-extrabold text-dopen">Isi Deposit Kerja (Top-Up)</div>
        <div class="grid grid-cols-3 gap-1.5">
          <button type="button" onclick="document.getElementById('topupAmount').value=25000" class="py-1.5 bg-white border border-amber-300 rounded-xl font-extrabold text-xs text-dopen">Rp 25rb</button>
          <button type="button" onclick="document.getElementById('topupAmount').value=50000" class="py-1.5 bg-white border border-amber-300 rounded-xl font-extrabold text-xs text-dopen">Rp 50rb</button>
          <button type="button" onclick="document.getElementById('topupAmount').value=100000" class="py-1.5 bg-white border border-amber-300 rounded-xl font-extrabold text-xs text-dopen">Rp 100rb</button>
        </div>
        <input id="topupAmount" type="number" placeholder="Nominal top-up (min. Rp 20.000)" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl" />
        <select id="topupMethod" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl font-bold text-xs">
          <option value="Setor Tunai di Posko Dopen">Setor Tunai di Posko Dopen</option>
          <option value="Transfer Bank / QRIS Dopen">Transfer Bank / QRIS Dopen</option>
        </select>
        <label class="block border-2 border-dashed border-amber-400 bg-white rounded-xl p-2.5 text-center cursor-pointer text-xs font-bold text-slate-700">
          ${DOPEN_ICONS.camera} <span id="topupProofLabel">Foto Bukti Setor / Transfer</span>
          <input id="topupProofInput" type="file" accept="image/*" onchange="document.getElementById('topupProofLabel').innerText = this.files[0]?.name || 'Bukti dipilih'" class="hidden" />
        </label>
        <button onclick="requestDriverTopup()" class="w-full bg-dopen text-white font-extrabold py-3 rounded-xl border border-amber-400 shadow">Ajukan Top-Up Deposit</button>
      </div>

      ${(myReqs && myReqs.length > 0) ? `
        <div class="bg-amber-50 border border-amber-300 rounded-2xl p-3 mb-3 text-xs space-y-1">
          <div class="font-extrabold text-amber-800">Menunggu Verifikasi Admin (${myReqs.length}):</div>
          ${myReqs.map(r => `<div>• ${r.request_type === 'topup' ? 'Top-Up' : 'Tarik Saldo'} <strong>Rp ${Number(r.amount).toLocaleString('id-ID')}</strong> (${r.bank_info})</div>`).join('')}
        </div>
      ` : ''}

      <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 mb-4 space-y-2.5 text-sm">
        <div class="font-extrabold text-slate-800">Tarik Saldo ke Rekening / E-Wallet</div>
        <input id="wdAmount" type="number" placeholder="Nominal tarik (min. Rp 20.000)" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl" />
        <input id="wdBank" type="text" placeholder="Bank / E-Wallet & No. Rek" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl" />
        <button onclick="requestDriverWithdraw()" class="w-full bg-slate-800 text-white font-extrabold py-3 rounded-xl">Ajukan Penarikan</button>
      </div>

      <div class="space-y-2">
        ${(txs || []).map(t => `<div class="p-3 border rounded-xl flex justify-between text-xs"><span>${t.notes || t.type}</span><strong class="text-dopen">${Number(t.amount) >= 0 ? '+' : ''}Rp ${Number(t.amount).toLocaleString('id-ID')}</strong></div>`).join('')}
      </div>
    `;
  } else {
    const { data: drivers } = await window.sb.from('profiles').select('*').eq('role', 'driver');
    const { data: pendingReqs } = await window.sb.from('withdrawals').select('*, driver:profiles!driver_id(full_name, wallet_balance)').eq('status', 'pending').order('created_at', { ascending: false });

    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}
      <h3 class="font-extrabold text-base text-dopen mb-2">Antrean Verifikasi Saldo (${(pendingReqs || []).length})</h3>
      <div class="space-y-2.5 mb-5">
        ${(pendingReqs || []).map(r => {
          const isTopup = r.request_type === 'topup';
          return `
            <div class="p-3.5 bg-blue-50 border-2 border-amber-400 rounded-2xl text-xs space-y-2">
              <div class="flex justify-between font-extrabold">
                <span class="text-dopen">${isTopup ? 'SETOR DEPOSIT' : 'TARIK SALDO'} • ${r.driver?.full_name}</span>
                <span class="text-sm text-slate-900">Rp ${Number(r.amount).toLocaleString('id-ID')}</span>
              </div>
              <div class="text-slate-600">Keterangan: <strong>${r.bank_info}</strong></div>
              ${r.proof_url ? `<img src="${r.proof_url}" class="w-full max-h-40 object-cover rounded-xl border border-slate-300" />` : ''}
              <div class="grid grid-cols-2 gap-2 pt-1">
                <button onclick="rejectWalletRequest('${r.id}')" class="bg-slate-200 text-slate-700 font-bold py-2.5 rounded-xl">Tolak Pengajuan</button>
                <button onclick="approveWalletRequest('${r.id}', '${r.driver_id}', ${r.amount}, ${r.driver?.wallet_balance || 0}, '${r.request_type || 'withdraw'}')" class="bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400">Setujui Sesuai Nominal</button>
              </div>
            </div>
          `;
        }).join('') || '<p class="text-xs text-slate-400 text-center py-4 bg-slate-50 rounded-2xl">Tidak ada pengajuan saldo tertunda.</p>'}
      </div>

      <h3 class="font-extrabold text-base text-dopen mb-3">Status Dopen Kit Mitra (${(drivers || []).length})</h3>
      <div class="space-y-2.5 mb-4">
        ${(drivers || []).map(d => {
          const tier = getDriverTierBadge(d.total_trips, d.avg_rating);
          return `
            <div class="p-3.5 border-2 border-slate-200 rounded-2xl text-sm space-y-2">
              <div class="flex justify-between items-start">
                <div>
                  <strong>${d.full_name}</strong> <span class="text-xs text-dopen font-bold">(${tier.tierName})</span>
                  <div class="text-xs text-slate-500">HP: ${d.phone || '-'} • Saldo: <strong>Rp ${Number(d.wallet_balance).toLocaleString('id-ID')}</strong></div>
                </div>
                <span class="px-2.5 py-1 rounded-lg text-[10px] font-extrabold ${d.dopen_kit_issued ? 'bg-blue-50 text-dopen border border-amber-400' : 'bg-slate-200 text-slate-600'}">
                  ${d.dopen_kit_issued ? 'KIT AKTIF' : 'BELUM KIT'}
                </span>
              </div>
              <button onclick="toggleDopenKit('${d.id}', ${d.dopen_kit_issued})" class="w-full bg-slate-100 hover:bg-slate-200 text-slate-800 py-2 rounded-xl font-bold text-xs">
                ${d.dopen_kit_issued ? 'Nonaktifkan Dopen Kit' : 'Aktifkan Dopen Kit'}
              </button>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }
}

async function toggleDopenKit(id, current) {
  await window.sb.from('profiles').update({ dopen_kit_issued: !current, is_verified: !current }).eq('id', id);
  renderWalletOrPromoTab();
}

async function approveWalletRequest(reqId, driverId, amount, currentBal, reqType) {
  const isTopup = reqType === 'topup';
  const newBal = isTopup ? Number(currentBal) + Number(amount) : Math.max(0, Number(currentBal) - Number(amount));
  await window.sb.from('withdrawals').update({ status: 'approved', processed_at: new Date().toISOString() }).eq('id', reqId);
  await window.sb.from('profiles').update({ wallet_balance: newBal }).eq('id', driverId);
  await window.sb.from('wallet_transactions').insert([{
    user_id: driverId, type: isTopup ? 'topup' : 'withdrawal', amount: isTopup ? Number(amount) : -Number(amount),
    balance_after: newBal, notes: isTopup ? `Top-Up Disetujui (Ref: ${reqId.slice(0, 6)})` : `Pencairan Disetujui (Ref: ${reqId.slice(0, 6)})`
  }]);
  alert(isTopup ? 'Saldo deposit mitra berhasil ditambahkan!' : 'Penarikan saldo disetujui!');
  renderWalletOrPromoTab();
}

async function rejectWalletRequest(reqId) {
  if (!confirm('Tolak pengajuan saldo ini?')) return;
  await window.sb.from('withdrawals').update({ status: 'rejected', processed_at: new Date().toISOString() }).eq('id', reqId);
  alert('Pengajuan ditolak.');
  renderWalletOrPromoTab();
}

async function renderProfileTab() {
  const st = window.DOPEN_STATE;
  const p = st.profile;
  const avatarSrc = p.avatar_url || 'icon-dopen.png?v=2';
  const tier = p.role === 'driver' ? getDriverTierBadge(p.total_trips, p.avg_rating) : null;

  const identityEditorHtml = `
    <div class="bg-blue-50/70 border-2 border-amber-400 rounded-2xl p-4 mb-4 text-sm space-y-3">
      <div class="font-extrabold text-dopen">Identitas & Foto Profil</div>
      <div class="flex items-center gap-3">
        <img src="${avatarSrc}" class="w-16 h-16 rounded-2xl object-cover border-2 border-amber-400 bg-white shrink-0" />
        <label class="flex-1 border-2 border-dashed border-amber-400 bg-white rounded-xl p-2.5 text-center cursor-pointer text-xs font-bold text-slate-700">
          ${DOPEN_ICONS.camera} <span id="avatarFileLabel">Ganti Foto Profil</span>
          <input id="avatarFileInput" type="file" accept="image/*" onchange="document.getElementById('avatarFileLabel').innerText = this.files[0]?.name || 'Foto dipilih'" class="hidden" />
        </label>
      </div>
      <div class="space-y-2">
        <input id="profNameInput" type="text" value="${p.full_name || ''}" placeholder="Nama Lengkap" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl font-semibold" />
        <input id="profPhoneInput" type="tel" value="${p.phone || ''}" placeholder="Nomor WhatsApp Aktif" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl font-semibold" />
        <input id="emergencyContactInput" type="tel" value="${p.emergency_contact || ''}" placeholder="No. WA Kontak Darurat Keluarga" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl font-semibold" />
      </div>
      <button id="btnSaveIdentity" onclick="saveUserIdentity()" class="w-full bg-dopen text-white font-extrabold py-3 rounded-xl border border-amber-400 shadow">Simpan Perubahan Identitas</button>
    </div>
  `;

  if (p.role !== 'admin') {
    document.getElementById('rolePanel').innerHTML = `
      ${renderEmbeddedUserStrip()}
      ${tier ? `<div class="mb-3 text-center"><span class="inline-block px-3.5 py-1 rounded-full bg-blue-50 text-dopen border border-amber-400 text-xs font-extrabold">${DOPEN_ICONS.shield} ${tier.tierName} (${tier.pct}%)</span></div>` : ''}
      ${identityEditorHtml}
      <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 mb-4 text-xs text-slate-600 space-y-1.5">
        <div class="font-extrabold text-slate-800 text-sm">Perlindungan & Keamanan:</div>
        <div>• Garansi perlindungan paket hingga Rp 250.000.</div>
        <div>• Mitra terlindungi BPJS Ketenagakerjaan BPU.</div>
        <div>• Pembatalan setelah driver jalan dikenakan kompensasi bensin sesuai kebijakan wilayah.</div>
      </div>
      <button onclick="logoutUser()" class="w-full bg-slate-800 text-white font-extrabold py-3.5 rounded-2xl text-sm">Keluar Akun</button>
    `;
    return;
  }

  const { data: zones } = await window.sb.from('service_zones').select('*').order('created_at', { ascending: true });
  const { data: bgSetting } = await window.sb.from('app_settings').select('setting_value').eq('setting_key', 'login_bg_url').single();

  document.getElementById('rolePanel').innerHTML = `
    ${renderEmbeddedUserStrip()}
    ${identityEditorHtml}
    <div class="bg-amber-50 border-2 border-amber-400 rounded-2xl p-3.5 mb-4 space-y-2.5 text-sm">
      <div class="font-extrabold text-slate-900">${DOPEN_ICONS.pin} Pengumuman Pin (Tampil di Semua Pengguna)</div>
      <textarea id="pinnedNoticeInput" rows="2" placeholder="Ketik info update aplikasi..." class="w-full px-3.5 py-2 bg-white border border-amber-300 rounded-xl text-xs font-medium">${pinnedAnnouncement}</textarea>
      <div class="grid grid-cols-2 gap-2">
        <button onclick="clearPinnedNotice()" class="bg-slate-200 text-slate-700 font-bold py-2 rounded-xl text-xs">Hapus Pin</button>
        <button onclick="savePinnedNotice()" class="bg-dopen text-white font-extrabold py-2 rounded-xl border border-amber-400 text-xs">Pasang Pin Info</button>
      </div>
    </div>

    <div class="bg-blue-50/70 border-2 border-amber-400 rounded-2xl p-3.5 mb-4 space-y-2.5 text-sm">
      <div class="font-extrabold text-dopen">${DOPEN_ICONS.camera} Background Halaman Login</div>
      ${bgSetting?.setting_value ? `<img src="${bgSetting.setting_value}" class="w-full h-24 object-cover rounded-xl border border-amber-300" />` : ''}
      <label class="block border-2 border-dashed border-amber-400 bg-white rounded-xl p-2.5 text-center cursor-pointer text-xs font-bold text-slate-700">
        <span id="loginBgLabel">Pilih Foto Background dari Galeri</span>
        <input id="loginBgInput" type="file" accept="image/*" onchange="document.getElementById('loginBgLabel').innerText = this.files[0]?.name || 'Foto dipilih'" class="hidden" />
      </label>
      <div class="grid grid-cols-2 gap-2">
        ${bgSetting?.setting_value ? `<button onclick="resetLoginBackground()" class="bg-slate-200 text-slate-700 font-bold py-2 rounded-xl text-xs">Hapus Foto</button>` : '<div></div>'}
        <button id="btnSaveLoginBg" onclick="saveLoginBackground()" class="bg-dopen text-white font-extrabold py-2 rounded-xl border border-amber-400 text-xs">Simpan Background</button>
      </div>
    </div>

    <h3 class="font-extrabold text-base text-dopen mb-3">Wilayah & Kompensasi Batal Driver</h3>
    <div class="space-y-2.5 mb-4">
      ${(zones || []).map(z => `
        <div class="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs space-y-2">
          <div class="flex justify-between items-center">
            <strong class="text-sm text-slate-800">${z.zone_name}</strong>
            <span class="text-dopen font-bold">Komisi ${z.commission_pct}%</span>
          </div>
          <div class="flex items-center justify-between gap-2 pt-1 border-t border-slate-200">
            <span class="text-slate-600 font-semibold">Kompensasi Batal Driver (%):</span>
            <div class="flex items-center gap-1.5">
              <input id="compPct-${z.id}" type="number" min="0" max="80" value="${z.cancel_compensation_pct ?? 40}" class="w-16 px-2 py-1 border border-slate-300 rounded-lg text-center font-extrabold bg-white" />
              <button onclick="updateZoneCancelComp('${z.id}')" class="bg-dopen text-white px-2.5 py-1 rounded-lg font-bold border border-amber-400">Simpan</button>
            </div>
          </div>
        </div>
      `).join('')}
    </div>

    <div class="bg-blue-50/70 border-2 border-amber-300 rounded-2xl p-3.5 mb-4 space-y-2.5 text-sm">
      <div class="font-extrabold text-dopen">Buka Wilayah Baru (Misal: Maumere, Soe)</div>
      <input id="newZoneName" type="text" placeholder="Nama Kota/Kab" class="w-full px-3.5 py-2.5 bg-white border rounded-xl" />
      <div class="grid grid-cols-2 gap-2">
        <input id="newZoneLat" type="number" step="any" placeholder="Latitude" class="w-full px-3.5 py-2.5 bg-white border rounded-xl" />
        <input id="newZoneLng" type="number" step="any" placeholder="Longitude" class="w-full px-3.5 py-2.5 bg-white border rounded-xl" />
      </div>
      <button onclick="createNewZone()" class="w-full bg-dopen text-white font-extrabold py-3 rounded-xl border border-amber-400">Aktifkan Wilayah</button>
    </div>
    <button onclick="logoutUser()" class="w-full bg-slate-800 text-white font-extrabold py-3.5 rounded-2xl text-sm">Keluar Akun Admin</button>
  `;
}

async function saveUserIdentity() {
  const st = window.DOPEN_STATE;
  const fullName = document.getElementById('profNameInput').value.trim();
  const phone = document.getElementById('profPhoneInput').value.trim();
  const emergency = document.getElementById('emergencyContactInput').value.trim();
  const fileEl = document.getElementById('avatarFileInput');
  const btn = document.getElementById('btnSaveIdentity');
  if (!fullName) return alert('Nama lengkap tidak boleh kosong!');
  btn.disabled = true; btn.innerText = 'Menyimpan...';
  try {
    const updates = { full_name: fullName, phone, emergency_contact: emergency };
    if (fileEl && fileEl.files[0]) updates.avatar_url = await compressProductImage(fileEl.files[0], 300);
    await window.sb.from('profiles').update(updates).eq('id', st.user.id);
    await refreshProfile();
    alert('Identitas & foto profil berhasil diperbarui!');
    renderProfileTab();
  } finally { btn.disabled = false; }
}

async function savePinnedNotice() {
  const text = document.getElementById('pinnedNoticeInput').value.trim();
  if (!text) return alert('Tulis teks pengumuman terlebih dahulu.');
  await window.sb.from('app_settings').upsert({ setting_key: 'pinned_notice', setting_value: text, updated_at: new Date().toISOString() });
  pinnedAnnouncement = text;
  alert('Pengumuman pin dipasang!');
  renderProfileTab();
}

async function clearPinnedNotice() {
  await window.sb.from('app_settings').delete().eq('setting_key', 'pinned_notice');
  pinnedAnnouncement = '';
  alert('Pengumuman pin dihapus.');
  renderProfileTab();
}

async function saveLoginBackground() {
  const fileEl = document.getElementById('loginBgInput');
  const btn = document.getElementById('btnSaveLoginBg');
  if (!fileEl || !fileEl.files[0]) return alert('Pilih foto background terlebih dahulu!');
  btn.disabled = true; btn.innerText = 'Menyimpan...';
  try {
    const bgDataUrl = await compressProductImage(fileEl.files[0], 900);
    await window.sb.from('app_settings').upsert({ setting_key: 'login_bg_url', setting_value: bgDataUrl, updated_at: new Date().toISOString() });
    alert('Background halaman login diperbarui!');
    renderProfileTab();
  } finally { btn.disabled = false; }
}

async function resetLoginBackground() {
  await window.sb.from('app_settings').delete().eq('setting_key', 'login_bg_url');
  alert('Background login dikembalikan ke biru standar Dopen.');
  renderProfileTab();
}

async function updateZoneCancelComp(zoneId) {
  const val = Math.min(80, Math.max(0, Number(document.getElementById(`compPct-${zoneId}`).value) || 0));
  await window.sb.from('service_zones').update({ cancel_compensation_pct: val }).eq('id', zoneId);
  alert(`Kompensasi batal driver diperbarui menjadi ${val}%!`);
  renderProfileTab();
}

async function createNewZone() {
  const name = document.getElementById('newZoneName').value.trim();
  const lat = Number(document.getElementById('newZoneLat').value);
  const lng = Number(document.getElementById('newZoneLng').value);
  if (!name || !lat || !lng) return alert('Isi nama wilayah, Latitude, dan Longitude.');
  await window.sb.from('service_zones').insert([{ zone_name: name, center_lat: lat, center_lng: lng, is_active: true }]);
  alert(`Wilayah ${name} resmi aktif!`);
  renderProfileTab();
}

async function renderMerchantOrders() {
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');
  const { data: shop } = await window.sb.from('merchants').select('*').eq('owner_id', st.user.id).single();

  if (!shop) {
    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}
      <h3 class="font-extrabold text-base text-dopen mb-2">Buka Lapak UMKM</h3>
      <div class="space-y-2.5 text-sm">
        <input id="shopNameInput" type="text" placeholder="Nama Lapak / Toko / Warung" class="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl" />
        <select id="shopCatInput" class="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl bg-white font-bold">
          <option value="Sayur & Bumbu">Sayur & Bumbu</option>
          <option value="Buah Segar">Buah Segar</option>
          <option value="Ikan & Lauk">Ikan & Lauk</option>
          <option value="Kuliner">Kuliner</option>
          <option value="Fashion">Fashion & Tenun</option>
          <option value="Bahan Bangunan">Bahan Bangunan & Material</option>
          <option value="Kios & Sembako">Kios & Sembako</option>
        </select>
        <input id="shopAddrInput" type="text" placeholder="Lokasi Lapak / Toko" class="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl" />
        <button onclick="saveMerchantProfile()" class="w-full bg-dopen text-white font-extrabold py-3 rounded-xl border border-amber-400">Buka Lapak</button>
      </div>
    `;
    return;
  }

  const { data: orders } = await window.sb.from('orders').select('*').eq('merchant_id', shop.id).in('status', ['searching', 'accepted', 'arrived_pickup', 'on_trip']).order('created_at', { ascending: false });

  panel.innerHTML = `
    ${renderEmbeddedUserStrip()}
    <div class="flex justify-between items-center mb-3 pb-2 border-b border-slate-200">
      <div>
        <h3 class="font-extrabold text-base text-slate-800">${shop.shop_name}</h3>
        <p class="text-xs text-amber-600 font-bold">${shop.category}</p>
      </div>
      <button onclick="toggleMerchantOpen('${shop.id}', ${shop.is_open})" class="px-3.5 py-2 rounded-xl text-xs font-extrabold border-2 ${shop.is_open ? 'bg-dopen text-white border-amber-400' : 'bg-slate-200 text-slate-600 border-transparent'}">
        ${shop.is_open ? 'BUKA' : 'TUTUP'}
      </button>
    </div>
    <div class="space-y-2.5">
      ${(orders || []).map(o => `
        <div class="p-3.5 bg-blue-50 border-2 border-amber-300 rounded-2xl text-sm">
          <div class="flex justify-between font-extrabold mb-1"><span class="text-dopen">${o.order_code}</span><span>Rp ${Number(o.food_subtotal).toLocaleString('id-ID')}</span></div>
          <p class="font-bold text-slate-800 mb-1">${o.item_description}</p>
          <p class="text-xs text-slate-500 uppercase font-bold">Status: ${o.status}</p>
        </div>
      `).join('') || '<p class="text-sm text-slate-400 text-center py-6 bg-slate-50 rounded-2xl">Belum ada pesanan masuk.</p>'}
    </div>
  `;
}

async function saveMerchantProfile() {
  const st = window.DOPEN_STATE;
  const name = document.getElementById('shopNameInput').value.trim();
  const cat = document.getElementById('shopCatInput').value;
  const addr = document.getElementById('shopAddrInput').value.trim();
  if (!name || !addr) return alert('Nama lapak dan lokasi wajib diisi!');
  await window.sb.from('merchants').insert([{ owner_id: st.user.id, shop_name: name, category: cat, address: addr, lat: st.pickupCoords.lat, lng: st.pickupCoords.lng, is_open: true }]);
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
  if (!name || !price) return alert('Nama dagangan dan harga wajib diisi!');

  let materialType = null;
  let hasDeliveryFleet = false;
  if (isBuildingShop) {
    const selMat = document.getElementById('materialTypeSelect')?.value;
    materialType = selMat === 'Lainnya'
      ? (document.getElementById('customMaterialInput')?.value.trim() || 'Material Lainnya')
      : selMat;
    hasDeliveryFleet = document.getElementById('hasFleetSelect')?.value === 'true';
  }

  btn.disabled = true; btn.innerText = 'Mengunggah...';
  try {
    const compressedImg = fileInput.files[0] ? await compressProductImage(fileInput.files[0]) : null;
    await window.sb.from('merchant_products').insert([{
      merchant_id: merchantId,
      name,
      price,
      unit,
      material_type: materialType,
      has_delivery_fleet: hasDeliveryFleet,
      image_url: compressedImg,
      is_available: true
    }]);
    renderHistoryTab();
  } finally { btn.disabled = false; }
}

async function toggleProductStock(prodId, current) {
  await window.sb.from('merchant_products').update({ is_available: !current }).eq('id', prodId);
  renderHistoryTab();
}

async function deleteMerchantProduct(prodId) {
  await window.sb.from('merchant_products').delete().eq('id', prodId);
  renderHistoryTab();
}

async function renderAdminHome() {
  const { data: orders } = await window.sb.from('orders').select('*');
  const { data: onlineDrivers } = await window.sb.from('driver_locations').select('*').eq('is_online', true);
  const sosOrders = (orders || []).filter(o => o.sos_alert && o.status !== 'completed' && o.status !== 'cancelled');
  const completed = (orders || []).filter(o => o.status === 'completed');
  const omzet = completed.reduce((s, o) => s + Number(o.gross_fare), 0);
  const komisi = completed.reduce((s, o) => s + Number(o.platform_fee), 0);

  document.getElementById('rolePanel').innerHTML = `
    ${renderEmbeddedUserStrip()}
    ${sosOrders.length > 0 ? `
      <div class="bg-slate-900 text-amber-300 border-2 border-amber-400 p-3.5 rounded-2xl mb-3 text-xs">
        <div class="font-black mb-1">${DOPEN_ICONS.shield} PERINGATAN SOS (${sosOrders.length})</div>
        ${sosOrders.map(s => `<div>Order <strong>${s.order_code}</strong> • ${s.incident_note || s.dropoff_address}</div>`).join('')}
      </div>
    ` : ''}
    <div class="grid grid-cols-3 gap-2 text-center mb-3">
      <div class="bg-blue-50 p-3 rounded-2xl border-2 border-amber-300">
        <div class="text-[11px] text-slate-500 font-bold">Omzet</div>
        <div class="font-black text-sm text-dopen mt-0.5">Rp ${omzet.toLocaleString('id-ID')}</div>
      </div>
      <div class="bg-slate-50 p-3 rounded-2xl border border-slate-200">
        <div class="text-[11px] text-slate-500 font-bold">Komisi</div>
        <div class="font-black text-sm text-slate-800 mt-0.5">Rp ${komisi.toLocaleString('id-ID')}</div>
      </div>
      <div class="bg-blue-50 p-3 rounded-2xl border-2 border-amber-300">
        <div class="text-[11px] text-slate-500 font-bold">Online</div>
        <div class="font-black text-sm text-dopen mt-0.5">${(onlineDrivers || []).length}</div>
      </div>
    </div>
  `;
}

checkSession();
