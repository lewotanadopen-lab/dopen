// app-merchant.js - Dashboard Mitra UMKM (Verifikasi NIK & Lapak, Antrean Pesanan + WA + Klaim Batal, Katalog Stok, Rekening & Tarik Saldo BI-FAST)
let currentMerchantProfile = null;
let editingProductId = null;

function fmtRpMerchant(val) {
  return 'Rp ' + (Number(val) || 0).toLocaleString('id-ID');
}

function escMerchAttr(val) {
  return String(val ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function formatMerchWaPhone(rawPhone) {
  let clean = String(rawPhone || '').replace(/[^\d]/g, '');
  if (!clean) return '';
  if (clean.startsWith('0')) clean = '62' + clean.slice(1);
  return clean;
}

function validateMerchantNikLocal(rawNik) {
  const nik = String(rawNik || '').replace(/\s+/g, '');
  if (!/^\d{16}$/.test(nik)) {
    return { valid: false, error: 'NIK Pemilik KTP wajib tepat 16 digit angka.' };
  }
  const prov = parseInt(nik.slice(0, 2), 10);
  let dd = parseInt(nik.slice(6, 8), 10);
  const mm = parseInt(nik.slice(8, 10), 10);
  if (dd > 40) dd -= 40;
  if (prov < 11 || prov > 99 || dd < 1 || dd > 31 || mm < 1 || mm > 12) {
    return { valid: false, error: 'Format NIK 16 digit tidak valid. Periksa kembali angka pada KTP Anda.' };
  }
  return { valid: true, nik };
}

// =========================================================================
// 0. HELPER AMBIL / BUAT DATA LAPAK UMKM & GERBANG VERIFIKASI
// =========================================================================
async function loadOrInitMerchantProfile() {
  const st = window.DOPEN_STATE;
  if (!st.user) return null;

  const { data: existing } = await window.sb
    .from('merchants')
    .select('*')
    .eq('owner_id', st.user.id)
    .limit(1)
    .maybeSingle();

  if (existing) {
    currentMerchantProfile = existing;
    return existing;
  }

  const defaultZoneId = st.activeZone?.id || st.allZones?.[0]?.id || null;
  const { data: created } = await window.sb
    .from('merchants')
    .insert([{
      owner_id: st.user.id,
      zone_id: defaultZoneId,
      shop_name: st.profile?.full_name ? `Lapak ${st.profile.full_name}` : 'Lapak UMKM Baru',
      category: 'Kuliner & Makanan',
      address: '',
      is_open: false,
      verification_status: 'unverified',
      open_hours: '08:00 - 21:00'
    }])
    .select()
    .single();

  currentMerchantProfile = created || null;
  return currentMerchantProfile;
}

function renderMerchantVerificationGate(shop) {
  const p = window.DOPEN_STATE?.profile || {};
  const isPending = shop.verification_status === 'pending';
  const isRejected = shop.verification_status === 'rejected';

  if (isPending) {
    return `
      <div class="bg-amber-50 border-2 border-amber-400 rounded-3xl p-5 text-center space-y-3 shadow-sm animate-dopen-card">
        <div class="w-14 h-14 rounded-2xl bg-amber-400 text-slate-900 font-black text-2xl flex items-center justify-center mx-auto shadow">⏳</div>
        <div class="font-black text-base text-slate-900">Berkas Sedang Diverifikasi Admin</div>
        <p class="text-xs text-slate-600 leading-relaxed">
          Terima kasih! Berkas NIK, KTP & Foto Depan Lapak <strong>${shop.shop_name}</strong> sudah kami terima dan sedang diperiksa oleh Admin Kota. Begitu disetujui, tombol <strong>Buka Toko</strong> akan otomatis aktif.
        </p>
        <div class="grid grid-cols-2 gap-2 pt-2">
          ${shop.ktp_url ? `<img src="${shop.ktp_url}" class="w-full h-24 object-cover rounded-xl border border-amber-300" alt="KTP" />` : ''}
          ${shop.shop_photo_url ? `<img src="${shop.shop_photo_url}" class="w-full h-24 object-cover rounded-xl border border-amber-300" alt="Foto Lapak" />` : ''}
        </div>
        <button onclick="renderMerchantOrders()" class="w-full bg-dopen text-white font-extrabold py-3 rounded-2xl border border-amber-400 text-xs shadow">
          Cek Status Verifikasi Terbaru
        </button>
      </div>
    `;
  }

  return `
    <div class="bg-white border-2 border-amber-400 rounded-3xl p-4 space-y-3.5 shadow-md animate-dopen-card">
      <div class="bg-gradient-to-r from-[#051E4A] to-[#1264D8] text-white rounded-2xl p-4 border border-amber-400">
        <span class="px-2 py-0.5 rounded-full bg-amber-400 text-slate-900 text-[9px] font-black uppercase">LANGKAH WAJIB MITRA UMKM</span>
        <h3 class="text-base font-black mt-1">Lengkapi NIK & Berkas Verifikasi Lapak</h3>
        <p class="text-[11px] text-blue-100 mt-0.5">Isi NIK Pemilik 16 digit, upload KTP Pemilik dan Foto Depan Lapak agar toko Anda bisa mulai menerima pesanan di Dopen.</p>
      </div>

      ${isRejected ? `
        <div class="bg-red-50 border border-red-300 text-red-700 rounded-xl p-3 text-xs font-bold">
          Pengajuan sebelumnya ditolak. Pastikan NIK, foto KTP & foto lapak terlihat jelas, lalu kirim ulang.
        </div>
      ` : ''}

      <div class="space-y-2.5 text-xs">
        <div>
          <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Nomor NIK KTP Pemilik (16 Digit)</label>
          <input id="verifMerchantNik" type="text" inputmode="numeric" maxlength="16" value="${escMerchAttr(p.nik_number || '')}" placeholder="16 digit angka sesuai KTP pemilik..." class="dopen-input mt-0.5 font-mono font-bold tracking-wider" />
        </div>
        <div>
          <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Nama Toko / Warung</label>
          <input id="verifShopName" type="text" value="${escMerchAttr(shop.shop_name || '')}" placeholder="cth: Warung Se'i Oebobo" class="dopen-input mt-0.5" />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Kategori Usaha</label>
            <select id="verifShopCat" class="dopen-input mt-0.5">
              ${['Kuliner & Makanan', 'Minuman & Kopi', 'Sembako & Kios', 'Pasar Segar', 'Apotek & Kesehatan', 'Lainnya'].map(c =>
                `<option value="${c}" ${shop.category === c ? 'selected' : ''}>${c}</option>`
              ).join('')}
            </select>
          </div>
          <div>
            <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Jam Operasional</label>
            <input id="verifShopHours" type="text" value="${escMerchAttr(shop.open_hours || '08:00 - 21:00')}" placeholder="08:00 - 21:00" class="dopen-input mt-0.5" />
          </div>
        </div>
        <div>
          <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Alamat Lengkap Lapak</label>
          <input id="verifShopAddr" type="text" value="${escMerchAttr(shop.address || '')}" placeholder="Jl. ..., Kelurahan, Kecamatan" class="dopen-input mt-0.5" />
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <label class="block border-2 border-dashed border-amber-400 bg-blue-50/50 hover:bg-blue-50 rounded-2xl p-3 text-center cursor-pointer transition">
            <div class="font-black text-dopen mb-0.5">${DOPEN_ICONS.camera} Foto KTP Pemilik</div>
            <div id="verifKtpLabel" class="text-[10px] text-slate-500 font-semibold">${shop.ktp_url ? 'Sudah ada (klik ganti)' : 'Wajib jelas & tidak buram'}</div>
            <input id="verifKtpInput" type="file" accept="image/*" onchange="document.getElementById('verifKtpLabel').innerText = this.files[0]?.name || 'KTP dipilih'" class="hidden" />
          </label>

          <label class="block border-2 border-dashed border-amber-400 bg-blue-50/50 hover:bg-blue-50 rounded-2xl p-3 text-center cursor-pointer transition">
            <div class="font-black text-dopen mb-0.5">${DOPEN_ICONS.camera} Foto Depan Lapak</div>
            <div id="verifShopPhotoLabel" class="text-[10px] text-slate-500 font-semibold">${shop.shop_photo_url ? 'Sudah ada (klik ganti)' : 'Tampak depan warung/toko'}</div>
            <input id="verifShopPhotoInput" type="file" accept="image/*" onchange="document.getElementById('verifShopPhotoLabel').innerText = this.files[0]?.name || 'Foto lapak dipilih'" class="hidden" />
          </label>
        </div>

        <button id="btnSubmitMerchantVerif" onclick="submitMerchantVerification()" class="w-full bg-dopen hover:bg-blue-700 text-white font-extrabold py-3.5 rounded-2xl border-2 border-amber-400 shadow text-xs transition">
          Kirim Berkas Verifikasi ke Admin
        </button>
      </div>
    </div>
  `;
}

async function submitMerchantVerification() {
  if (!currentMerchantProfile) return;
  const st = window.DOPEN_STATE;
  const rawNik = document.getElementById('verifMerchantNik')?.value.trim() || '';
  const shopName = document.getElementById('verifShopName')?.value.trim();
  const category = document.getElementById('verifShopCat')?.value;
  const openHours = document.getElementById('verifShopHours')?.value.trim() || '08:00 - 21:00';
  const address = document.getElementById('verifShopAddr')?.value.trim();
  const ktpFile = document.getElementById('verifKtpInput')?.files?.[0];
  const shopFile = document.getElementById('verifShopPhotoInput')?.files?.[0];
  const btn = document.getElementById('btnSubmitMerchantVerif');

  const nikCheck = validateMerchantNikLocal(rawNik);
  if (!nikCheck.valid) return showDopenAlert('NIK Pemilik Tidak Valid', nikCheck.error);
  if (!shopName || !address) return showDopenToast('Nama toko dan alamat wajib diisi!', 'error');
  if (!ktpFile && !currentMerchantProfile.ktp_url) return showDopenToast('Upload Foto KTP Pemilik terlebih dahulu!', 'error');
  if (!shopFile && !currentMerchantProfile.shop_photo_url) return showDopenToast('Upload Foto Depan Lapak terlebih dahulu!', 'error');

  btn.disabled = true; btn.innerText = 'Mengunggah berkas...';
  try {
    const { error: nikErr } = await window.sb.from('profiles').update({
      nik_number: nikCheck.nik
    }).eq('id', st.user.id);

    if (nikErr) {
      if (nikErr.code === '23505' || (nikErr.message || '').includes('idx_profiles_unique_nik')) {
        return showDopenAlert('NIK Sudah Terdaftar', 'Nomor NIK ini sudah digunakan pada akun lain di sistem Dopen.');
      }
      return showDopenAlert('Gagal Simpan NIK', nikErr.message);
    }

    const ktpUrl = ktpFile ? await compressProductImage(ktpFile, 640) : currentMerchantProfile.ktp_url;
    const shopPhotoUrl = shopFile ? await compressProductImage(shopFile, 640) : currentMerchantProfile.shop_photo_url;

    const { error } = await window.sb.from('merchants').update({
      shop_name: shopName,
      category,
      open_hours: openHours,
      address,
      ktp_url: ktpUrl,
      shop_photo_url: shopPhotoUrl,
      verification_status: 'pending'
    }).eq('id', currentMerchantProfile.id);

    if (error) return showDopenAlert('Gagal Mengirim Berkas', error.message);
    await refreshProfile();
    showDopenToast('Berkas & NIK berhasil dikirim! Menunggu persetujuan Admin.');
    renderMerchantOrders();
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = 'Kirim Berkas Verifikasi ke Admin'; }
  }
}

// =========================================================================
// 1. MENU PESANAN (HOME TAB UMKM + WA + KLAIM BATAL/FIKTIF)
// =========================================================================
async function toggleMerchantOpenStatus() {
  if (!currentMerchantProfile) return;
  if (currentMerchantProfile.verification_status !== 'verified') {
    return showDopenToast('Lapak belum terverifikasi Admin.', 'error');
  }
  const nextOpen = !Boolean(currentMerchantProfile.is_open);
  const { error } = await window.sb.from('merchants').update({ is_open: nextOpen }).eq('id', currentMerchantProfile.id);
  if (error) return showDopenToast('Gagal ubah status toko.', 'error');
  currentMerchantProfile.is_open = nextOpen;
  showDopenToast(nextOpen ? 'Toko BUKA! Siap menerima pesanan.' : 'Toko TUTUP sementara.');
  renderMerchantOrders();
}

async function updateMerchantOrderStatus(orderId, nextStatus, labelMsg) {
  const { error } = await window.sb.from('orders').update({ status: nextStatus }).eq('id', orderId);
  if (error) return showDopenToast('Gagal update pesanan: ' + error.message, 'error');
  showDopenToast(labelMsg);
  renderMerchantOrders();
}

function openMerchantCancelClaimModal(orderId, orderCode, foodSubtotal) {
  const modal = document.getElementById('dopenCustomDialog');
  const box = document.getElementById('dopenCustomDialogBox');
  if (!modal || !box) return;

  const zone = window.DOPEN_STATE?.activeZone || {};
  const pct = Number(zone.merchant_cancel_comp_pct ?? 65);
  const maxCap = Number(zone.merchant_cancel_max_comp ?? 60000);
  const estModal = Math.min(maxCap, Math.round((Number(foodSubtotal) * pct) / 100));

  box.innerHTML = `
    <div class="text-left space-y-2.5 text-xs">
      <div class="font-black text-sm text-red-700">Lapor Order Batal / Fiktif (${orderCode})</div>
      <p class="text-[11px] text-slate-600 leading-relaxed">
        Khusus pesanan yang sudah telanjur dimasak/disiapkan namun dibatalkan atau pemesan fiktif. Estimasi ganti modal bahan: <strong class="text-dopen">${fmtRpMerchant(estModal)}</strong> (${pct}%, maks ${fmtRpMerchant(maxCap)}, komisi 0%).
      </p>
      <input id="merchClaimNote" type="text" placeholder="Kronologi (cth: Makanan sudah dimasak, pembeli batal/tidak aktif)..." class="dopen-input" />
      <label class="block border-2 border-dashed border-amber-400 bg-blue-50/40 rounded-xl p-2.5 text-center cursor-pointer font-bold text-slate-700">
        ${DOPEN_ICONS.camera} <span id="merchClaimPhotoLbl">Wajib Foto Makanan / Pesanan Siap Saji *</span>
        <input id="merchClaimPhotoFile" type="file" accept="image/*" onchange="document.getElementById('merchClaimPhotoLbl').innerText = this.files[0]?.name || 'Foto dipilih'" class="hidden" />
      </label>
      <div class="grid grid-cols-2 gap-2 pt-1">
        <button onclick="document.getElementById('dopenCustomDialog').classList.add('hidden')" class="bg-slate-100 text-slate-700 font-bold py-2.5 rounded-xl">Batal</button>
        <button id="btnSubmitMerchClaim" onclick="submitMerchantCancelClaim('${orderId}', '${orderCode}')" class="bg-red-600 hover:bg-red-700 text-white font-extrabold py-2.5 rounded-xl shadow">Kirim Klaim</button>
      </div>
    </div>
  `;
  modal.classList.remove('hidden');
}

async function submitMerchantCancelClaim(orderId, orderCode) {
  const note = document.getElementById('merchClaimNote')?.value.trim();
  const file = document.getElementById('merchClaimPhotoFile')?.files?.[0];
  const btn = document.getElementById('btnSubmitMerchClaim');

  if (!note) return showDopenToast('Tulis kronologi pembatalan / order fiktif!', 'error');
  if (!file) return showDopenToast('Wajib lampirkan foto makanan/pesanan sebagai bukti klaim!', 'error');

  if (btn) { btn.disabled = true; btn.innerText = 'Mengirim...'; }
  try {
    const photoUrl = await compressProductImage(file, 600);
    const { error } = await window.sb.from('orders').update({
      incident_type: 'merchant_cancel_claim',
      incident_status: 'pending_review',
      incident_note: `[KLAIM UMKM - ${currentMerchantProfile?.shop_name || 'Lapak'}] ${note}`,
      incident_photo_url: photoUrl
    }).eq('id', orderId);

    if (error) return showDopenAlert('Gagal Kirim Klaim', error.message);
    document.getElementById('dopenCustomDialog')?.classList.add('hidden');
    showDopenAlert('Klaim Terkirim!', `Laporan order ${orderCode} diteruskan ke Admin untuk validasi ganti modal bahan ke saldo UMKM Anda.`);
    renderMerchantOrders();
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = 'Kirim Klaim'; }
  }
}

async function renderMerchantOrders() {
  toggleCustomerMapPicker(false);
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');
  if (!panel) return;
  if (typeof setDopenLoading === 'function') setDopenLoading(true);

  try {
    const shop = await loadOrInitMerchantProfile();
    if (!shop) {
      panel.innerHTML = `${renderEmbeddedUserStrip()}<p class="text-xs text-red-600 text-center py-6">Gagal memuat data lapak UMKM.</p>`;
      return;
    }

    if (shop.verification_status !== 'verified') {
      panel.innerHTML = `${renderEmbeddedUserStrip()}${renderMerchantVerificationGate(shop)}`;
      return;
    }

    const { data: orders } = await window.sb
      .from('orders')
      .select('*')
      .eq('service_type', 'dopen_food')
      .order('created_at', { ascending: false })
      .limit(50);

    const shopOrders = (orders || []).filter(o => !o.merchant_id || o.merchant_id === shop.id);
    const todayStr = new Date().toISOString().slice(0, 10);
    const todayCompleted = shopOrders.filter(o => o.status === 'completed' && (o.created_at || '').startsWith(todayStr));
    const todayOmzet = todayCompleted.reduce((s, o) => s + (Number(o.food_subtotal) || Number(o.final_fare) || 0), 0);
    const activeOrders = shopOrders.filter(o => ['searching', 'accepted', 'arrived_pickup', 'preparing', 'ready_for_pickup', 'on_trip'].includes(o.status));

    // Ambil kontak Pembeli & Driver untuk tombol komunikasi cepat
    const contactIds = [...new Set(activeOrders.flatMap(o => [o.customer_id, o.driver_id]).filter(Boolean))];
    let contactMap = {};
    if (contactIds.length > 0) {
      const { data: contactRows } = await window.sb.from('profiles').select('id, full_name, phone').in('id', contactIds);
      contactMap = Object.fromEntries((contactRows || []).map(c => [c.id, c]));
    }

    const merchCommPct = Number(st.activeZone?.merchant_commission_pct ?? 10);
    const bankOk = st.profile?.bank_verification_status === 'verified';

    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}

      ${!bankOk ? `
        <button onclick="switchTab('wallet')" class="w-full bg-amber-50 hover:bg-amber-100 border-2 border-amber-400 rounded-2xl p-3 mb-3 flex justify-between items-center text-left text-xs shadow-sm animate-dopen-card">
          <div>
            <div class="font-black text-amber-900">Lengkapi Rekening Pencairan Dana UMKM</div>
            <div class="text-[10px] text-amber-800">Upload foto buku tabungan / screenshot m-Banking di menu Lapak agar pencairan lancar</div>
          </div>
          <span class="px-2.5 py-1 rounded-xl bg-dopen text-white font-black text-[10px] shrink-0">Isi →</span>
        </button>
      ` : ''}

      <div class="bg-gradient-to-br from-[#04183B] via-[#0B3E8C] to-[#1264D8] text-white rounded-3xl p-4 mb-4 border-2 border-amber-400 shadow-lg animate-dopen-card">
        <div class="flex justify-between items-center gap-2 mb-3">
          <div>
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="px-2 py-0.5 rounded-full bg-emerald-400 text-slate-900 text-[9px] font-black uppercase">✓ MITRA TERVERIFIKASI</span>
              <span class="px-2 py-0.5 rounded-full bg-white/15 text-blue-100 text-[9px] font-bold">Komisi ${merchCommPct}%</span>
            </div>
            <h3 class="text-base font-black mt-1 leading-tight">${shop.shop_name}</h3>
            <div class="text-[10px] text-blue-200">${shop.category || 'UMKM'} • ${shop.open_hours || '08:00 - 21:00'}</div>
          </div>
          <button onclick="toggleMerchantOpenStatus()" class="px-4 py-2.5 rounded-2xl font-black text-xs border-2 shadow transition active:scale-95 shrink-0 ${shop.is_open ? 'bg-emerald-400 text-slate-900 border-white' : 'bg-slate-900 text-amber-300 border-amber-400'}">
            ${shop.is_open ? '● TOKO BUKA' : '○ TOKO TUTUP'}
          </button>
        </div>

        <div class="grid grid-cols-2 gap-2.5 pt-3 border-t border-white/15 text-center">
          <div class="bg-white/10 rounded-2xl p-2.5">
            <div class="text-[10px] text-blue-200 font-semibold">Omzet Hari Ini</div>
            <div class="text-base font-black text-amber-300 mt-0.5">${fmtRpMerchant(todayOmzet)}</div>
          </div>
          <div class="bg-white/10 rounded-2xl p-2.5">
            <div class="text-[10px] text-blue-200 font-semibold">Pesanan Aktif</div>
            <div class="text-base font-black text-white mt-0.5">${activeOrders.length} Antrean</div>
          </div>
        </div>
      </div>

      <div class="flex justify-between items-center mb-2.5">
        <h4 class="font-black text-sm text-slate-800">Antrean Pesanan Masuk (${activeOrders.length})</h4>
        <button onclick="renderMerchantOrders()" class="text-[11px] font-extrabold text-dopen underline">Refresh</button>
      </div>

      <div class="space-y-3 animate-dopen-card">
        ${activeOrders.map(o => {
          const subtotal = Number(o.food_subtotal) || Number(o.final_fare) || 0;
          const isNew = o.status === 'searching' || o.status === 'accepted';
          const isPrep = o.status === 'preparing' || o.status === 'arrived_pickup';
          const canClaimCancel = (o.status === 'preparing' || o.status === 'ready_for_pickup') && o.incident_status !== 'pending_review';
          const cust = contactMap[o.customer_id];
          const drv = contactMap[o.driver_id];
          const custWa = formatMerchWaPhone(cust?.phone);
          const drvWa = formatMerchWaPhone(drv?.phone);

          return `
            <div class="p-4 bg-white border-2 ${isNew ? 'border-amber-400' : 'border-blue-200'} rounded-2xl text-xs shadow-sm space-y-2.5">
              <div class="flex justify-between items-start gap-2">
                <div>
                  <span class="font-black text-dopen text-sm">${o.order_code}</span>
                  <div class="text-[10px] text-slate-400 font-semibold">${new Date(o.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WITA • ${o.payment_status === 'paid' ? 'NON-TUNAI LUNAS' : 'TUNAI / QR'}</div>
                </div>
                <span class="px-2.5 py-1 rounded-xl font-black text-[10px] uppercase ${isNew ? 'bg-amber-100 text-amber-900' : 'bg-blue-100 text-dopen'}">${o.status.replace('_', ' ')}</span>
              </div>

              <div class="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-700 leading-relaxed">
                <div class="text-[10px] font-extrabold text-slate-400 uppercase mb-0.5">Rincian Pesanan Pembeli (${cust?.full_name || 'Pelanggan'}):</div>
                <div class="font-bold">${o.stops_info || o.item_description || o.dropoff_address || 'Pesanan UMKM Dopen'}</div>
              </div>

              <div class="flex justify-between items-center pt-1">
                <span class="text-slate-500 font-semibold">Nilai Pesanan Menu</span>
                <span class="text-sm font-black text-emerald-700">${fmtRpMerchant(subtotal)}</span>
              </div>

              ${(custWa || drvWa) ? `
                <div class="flex flex-wrap gap-1.5">
                  ${custWa ? `<a href="https://wa.me/${custWa}?text=${encodeURIComponent(`Halo Kak, kami dari ${shop.shop_name} (Dopen) konfirmasi pesanan ${o.order_code}.`)}" target="_blank" class="flex-1 text-center py-1.5 px-2 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-extrabold text-[10px]">💬 WA Pembeli</a>` : ''}
                  ${drvWa ? `<a href="https://wa.me/${drvWa}?text=${encodeURIComponent(`Halo Kak Driver, ini dari ${shop.shop_name} untuk pesanan ${o.order_code}.`)}" target="_blank" class="flex-1 text-center py-1.5 px-2 rounded-lg bg-blue-50 text-dopen border border-blue-200 font-extrabold text-[10px]">💬 WA Driver (${drv?.full_name || ''})</a>` : ''}
                </div>
              ` : ''}

              <div class="grid grid-cols-2 gap-2 pt-1">
                ${isNew ? `
                  <button onclick="updateMerchantOrderStatus('${o.id}', 'preparing', 'Pesanan diterima & sedang disiapkan!')" class="col-span-2 bg-dopen hover:bg-blue-700 text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">
                    Terima & Siapkan Pesanan
                  </button>
                ` : isPrep ? `
                  <button onclick="updateMerchantOrderStatus('${o.id}', 'ready_for_pickup', 'Status: Siap diambil Driver!')" class="col-span-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-2.5 rounded-xl shadow">
                    ✓ Siap Diambil Driver
                  </button>
                ` : `
                  <div class="col-span-2 text-center py-2 rounded-xl bg-blue-50 text-dopen font-extrabold text-[11px]">
                    Sedang diproses / diantar oleh Driver
                  </div>
                `}
              </div>

              ${canClaimCancel ? `
                <button onclick="openMerchantCancelClaimModal('${o.id}', '${o.order_code}', ${subtotal})" class="w-full py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-extrabold text-[10px]">
                  ⚠ Lapor Pesanan Batal / Fiktif (Klaim Modal Bahan)
                </button>
              ` : o.incident_status === 'pending_review' ? `
                <div class="text-center py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 font-bold text-[10px]">⏳ Klaim batal/fiktif sedang diverifikasi Admin</div>
              ` : ''}
            </div>
          `;
        }).join('') || `
          <div class="bg-slate-50 border border-slate-200 rounded-3xl p-8 text-center space-y-1.5">
            <div class="font-extrabold text-slate-600 text-sm">Belum ada pesanan masuk saat ini</div>
            <p class="text-[11px] text-slate-400">Pastikan status toko dalam keadaan <strong>BUKA</strong> dan menu dagangan Anda tersedia.</p>
          </div>
        `}
      </div>
    `;
  } finally {
    if (typeof setDopenLoading === 'function') setDopenLoading(false);
  }
}

// =========================================================================
// 2. MENU DAGANGAN (KATALOG PRODUK & TOGGLE STOK 1-KLIK)
// =========================================================================
async function renderMerchantCatalogTab() {
  toggleCustomerMapPicker(false);
  const panel = document.getElementById('rolePanel');
  if (!panel) return;
  if (typeof setDopenLoading === 'function') setDopenLoading(true);

  try {
    const shop = await loadOrInitMerchantProfile();
    if (!shop) return;

    const { data: products } = await window.sb
      .from('products')
      .select('*')
      .eq('merchant_id', shop.id)
      .order('created_at', { ascending: false });

    const list = products || [];

    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}

      <div class="bg-white border-2 border-amber-400 rounded-3xl p-4 mb-4 space-y-2.5 text-xs shadow-sm animate-dopen-card">
        <div class="flex justify-between items-center">
          <div class="font-black text-sm text-dopen">${editingProductId ? 'Edit Menu Dagangan' : '+ Tambah Menu / Produk Baru'}</div>
          ${editingProductId ? `<button onclick="editingProductId=null; renderMerchantCatalogTab();" class="text-[10px] font-bold text-slate-500 underline">Batal Edit</button>` : ''}
        </div>

        <input id="prodNameInput" type="text" placeholder="Nama Menu / Produk (cth: Se'i Sapi Komplit)" class="dopen-input" />
        <div class="grid grid-cols-2 gap-2">
          <input id="prodPriceInput" type="number" placeholder="Harga (Rp)" class="dopen-input" />
          <input id="prodCatInput" type="text" placeholder="Kategori (Makanan/Minuman)" class="dopen-input" />
        </div>
        <input id="prodDescInput" type="text" placeholder="Deskripsi singkat (opsional)..." class="dopen-input" />
        <label class="block border-2 border-dashed border-amber-400 bg-blue-50/40 rounded-xl p-2.5 text-center cursor-pointer font-bold text-slate-700">
          ${DOPEN_ICONS.camera} <span id="prodImgLabel">Upload Foto Produk (Opsional)</span>
          <input id="prodImgInput" type="file" accept="image/*" onchange="document.getElementById('prodImgLabel').innerText = this.files[0]?.name || 'Foto dipilih'" class="hidden" />
        </label>
        <button id="btnSaveProd" onclick="saveMerchantProduct()" class="w-full bg-dopen hover:bg-blue-700 text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">
          ${editingProductId ? 'Simpan Perubahan Produk' : '+ Tambahkan ke Katalog'}
        </button>
      </div>

      <div class="flex justify-between items-center mb-2.5">
        <h4 class="font-black text-sm text-slate-800">Daftar Dagangan Anda (${list.length})</h4>
      </div>

      <div class="space-y-2.5 animate-dopen-card">
        ${list.map(p => `
          <div class="p-3 bg-white border border-slate-200 rounded-2xl flex items-center gap-3 shadow-sm">
            <img src="${p.image_url || 'icon-dopen.png?v=2'}" class="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0 bg-slate-50" />
            <div class="flex-1 min-w-0">
              <div class="font-extrabold text-xs text-slate-900 truncate">${p.name}</div>
              <div class="text-xs font-black text-dopen mt-0.5">${fmtRpMerchant(p.price)}</div>
              <div class="text-[10px] text-slate-400 truncate">${p.category || 'Umum'} ${p.description ? '• ' + p.description : ''}</div>
            </div>
            <div class="flex flex-col items-end gap-1.5 shrink-0">
              <button onclick="toggleProductStock('${p.id}', ${!p.is_available})" class="px-2.5 py-1 rounded-lg font-black text-[10px] border transition ${p.is_available !== false ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-slate-200 text-slate-600 border-slate-300'}">
                ${p.is_available !== false ? '● Tersedia' : '○ Habis'}
              </button>
              <button onclick="deleteMerchantProduct('${p.id}', '${(p.name || '').replace(/'/g, '')}')" class="text-[10px] font-bold text-red-500 hover:underline">Hapus</button>
            </div>
          </div>
        `).join('') || '<p class="text-xs text-slate-400 text-center py-6 bg-slate-50 rounded-2xl">Belum ada produk. Tambahkan menu dagangan pertama Anda di atas.</p>'}
      </div>
    `;
  } finally {
    if (typeof setDopenLoading === 'function') setDopenLoading(false);
  }
}

async function saveMerchantProduct() {
  if (!currentMerchantProfile) return;
  const name = document.getElementById('prodNameInput')?.value.trim();
  const price = Number(document.getElementById('prodPriceInput')?.value) || 0;
  const category = document.getElementById('prodCatInput')?.value.trim() || 'Makanan';
  const description = document.getElementById('prodDescInput')?.value.trim() || '';
  const file = document.getElementById('prodImgInput')?.files?.[0];
  const btn = document.getElementById('btnSaveProd');

  if (!name || price <= 0) return showDopenToast('Isi nama produk dan harga yang valid!', 'error');

  btn.disabled = true; btn.innerText = 'Menyimpan...';
  try {
    let imageUrl = null;
    if (file) imageUrl = await compressProductImage(file, 450);

    const payload = {
      merchant_id: currentMerchantProfile.id,
      name,
      price,
      category,
      description,
      is_available: true
    };
    if (imageUrl) payload.image_url = imageUrl;

    const { error } = editingProductId
      ? await window.sb.from('products').update(payload).eq('id', editingProductId)
      : await window.sb.from('products').insert([payload]);

    if (error) return showDopenAlert('Gagal Menyimpan Produk', error.message);
    editingProductId = null;
    showDopenToast('Menu dagangan berhasil disimpan!');
    renderMerchantCatalogTab();
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = '+ Tambahkan ke Katalog'; }
  }
}

async function toggleProductStock(prodId, nextAvail) {
  await window.sb.from('products').update({ is_available: nextAvail }).eq('id', prodId);
  showDopenToast(nextAvail ? 'Stok diaktifkan (Tersedia).' : 'Stok ditandai Habis.');
  renderMerchantCatalogTab();
}

async function deleteMerchantProduct(prodId, prodName) {
  const ok = await showDopenConfirm('Hapus Produk?', `Menu "${prodName}" akan dihapus dari katalog lapak Anda.`, 'Ya, Hapus', 'Batal');
  if (!ok) return;
  await window.sb.from('products').delete().eq('id', prodId);
  showDopenToast('Produk dihapus.');
  renderMerchantCatalogTab();
}

// =========================================================================
// 3. MENU LAPAK (OMZET, TARIK SALDO BI-FAST, REKENING BANK & PROFIL TOKO)
// =========================================================================
function updateMerchantWithdrawPreview() {
  const box = document.getElementById('merchWdCalcPreview');
  if (!box) return;
  const st = window.DOPEN_STATE;
  const p = st.profile || {};
  const zone = st.activeZone || {};
  const amt = Number(document.getElementById('merchWdAmount')?.value) || 0;
  const primaryBank = zone.primary_payout_bank || 'BRI';
  const otherFee = Number(zone.other_bank_admin_fee ?? 2500);
  const isPrimary = (p.bank_name || '').toLowerCase() === primaryBank.toLowerCase();
  const fee = amt > 0 ? (isPrimary ? 0 : otherFee) : 0;
  const net = Math.max(0, amt - fee);

  box.innerHTML = `
    <div class="flex justify-between"><span>Nominal Penarikan</span><strong>${fmtRpMerchant(amt)}</strong></div>
    <div class="flex justify-between"><span>Biaya Admin (${isPrimary ? `${primaryBank} Gratis` : 'BI-FAST Bank Lain'})</span><strong class="${fee === 0 ? 'text-emerald-700' : 'text-amber-800'}">${fee === 0 ? 'Rp 0 (GRATIS)' : '- ' + fmtRpMerchant(fee)}</strong></div>
    <div class="flex justify-between pt-1.5 border-t border-slate-200 text-xs"><span class="font-black text-slate-800">Dana Bersih Diterima</span><strong class="text-dopen font-black">${fmtRpMerchant(net)}</strong></div>
  `;
}

async function requestMerchantWithdraw() {
  const st = window.DOPEN_STATE;
  await refreshProfile();
  const p = st.profile || {};
  const zone = st.activeZone || {};
  const amount = Number(document.getElementById('merchWdAmount')?.value) || 0;
  const minWd = Number(zone.min_withdraw_amount ?? 50000);
  const primaryBank = zone.primary_payout_bank || 'BRI';
  const otherFee = Number(zone.other_bank_admin_fee ?? 2500);
  const btn = document.getElementById('btnReqMerchWithdraw');

  if (p.bank_verification_status !== 'verified' || !p.bank_account_number) {
    return showDopenAlert('Rekening Belum Terverifikasi', 'Lengkapi rekening bank UMKM Anda di bawah dan tunggu verifikasi Admin sebelum menarik dana.');
  }
  if (amount < minWd) {
    return showDopenToast(`Minimal penarikan saldo adalah ${fmtRpMerchant(minWd)}!`, 'error');
  }
  if (amount > Number(p.wallet_balance || 0)) {
    return showDopenToast('Saldo dompet UMKM Anda tidak mencukupi!', 'error');
  }

  const isPrimary = (p.bank_name || '').toLowerCase() === primaryBank.toLowerCase();
  const adminFee = isPrimary ? 0 : otherFee;
  const netAmount = Math.max(0, amount - adminFee);

  const ok = await showDopenConfirm(
    'Konfirmasi Penarikan Saldo UMKM',
    `Tarik ${fmtRpMerchant(amount)} ke ${p.bank_name} (${p.bank_account_number} a.n. ${p.bank_account_holder || p.full_name})? Biaya admin: ${fmtRpMerchant(adminFee)} • Dana bersih diterima: ${fmtRpMerchant(netAmount)}.`,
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
      bank_info: `[UMKM] ${p.bank_name} - ${p.bank_account_number} a.n. ${p.bank_account_holder || p.full_name} (Admin ${fmtRpMerchant(adminFee)}, Bersih ${fmtRpMerchant(netAmount)})`,
      status: 'pending'
    }]);

    if (error) return showDopenAlert('Gagal Ajukan Penarikan', error.message);
    showDopenToast(`Pengajuan pencairan dana ${fmtRpMerchant(amount)} terkirim ke Admin!`);
    renderMerchantLapakTab();
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = `Ajukan Penarikan ke ${p.bank_name}`; }
  }
}

async function renderMerchantLapakTab() {
  toggleCustomerMapPicker(false);
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');
  if (!panel) return;
  if (typeof setDopenLoading === 'function') setDopenLoading(true);

  try {
    await refreshProfile();
    const p = st.profile || {};
    const zone = st.activeZone || {};
    const shop = await loadOrInitMerchantProfile();
    if (!shop) return;

    const [{ data: orders }, { data: pendingWds }, { data: walletTxs }] = await Promise.all([
      window.sb.from('orders').select('created_at, status, food_subtotal, final_fare, merchant_id').eq('service_type', 'dopen_food').eq('status', 'completed').limit(200),
      window.sb.from('withdrawals').select('*').eq('driver_id', st.user.id).eq('status', 'pending').order('created_at', { ascending: false }),
      window.sb.from('wallet_transactions').select('*').eq('user_id', st.user.id).order('created_at', { ascending: false }).limit(12)
    ]);

    const list = (orders || []).filter(o => !o.merchant_id || o.merchant_id === shop.id);
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const monthPrefix = now.toISOString().slice(0, 7);

    const omzetToday = list.filter(o => (o.created_at || '').startsWith(todayStr)).reduce((s, o) => s + (Number(o.food_subtotal) || Number(o.final_fare) || 0), 0);
    const omzetMonth = list.filter(o => (o.created_at || '').startsWith(monthPrefix)).reduce((s, o) => s + (Number(o.food_subtotal) || Number(o.final_fare) || 0), 0);

    const primaryBank = zone.primary_payout_bank || 'BRI';
    const otherFee = Number(zone.other_bank_admin_fee ?? 2500);
    const minWd = Number(zone.min_withdraw_amount ?? 50000);
    const schedule = zone.payout_schedule_note || 'Diproses 2x sehari pukul 11.00 & 16.00 WITA';
    const bStatus = p.bank_verification_status || 'unverified';
    const bankVerified = bStatus === 'verified' && Boolean(p.bank_account_number);
    const isPrimary = (p.bank_name || '').toLowerCase() === primaryBank.toLowerCase();

    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}

      <div class="bg-gradient-to-br from-[#04183B] via-[#0B3E8C] to-[#1264D8] text-white rounded-3xl p-4 mb-4 border-2 border-amber-400 shadow-lg animate-dopen-card">
        <div class="text-[10px] font-black uppercase tracking-widest text-amber-300">Performa Lapak UMKM</div>
        <div class="grid grid-cols-3 gap-2 mt-3 text-center">
          <div class="bg-white/10 rounded-2xl p-2.5">
            <div class="text-[9px] text-blue-200 font-bold">Hari Ini</div>
            <div class="text-xs font-black text-amber-300 mt-0.5">${fmtRpMerchant(omzetToday)}</div>
          </div>
          <div class="bg-white/10 rounded-2xl p-2.5">
            <div class="text-[9px] text-blue-200 font-bold">Bulan Ini</div>
            <div class="text-xs font-black text-emerald-300 mt-0.5">${fmtRpMerchant(omzetMonth)}</div>
          </div>
          <div class="bg-white/10 rounded-2xl p-2.5">
            <div class="text-[9px] text-blue-200 font-bold">Order Selesai</div>
            <div class="text-xs font-black text-white mt-0.5">${list.length}</div>
          </div>
        </div>
      </div>

      <!-- TARIK SALDO UMKM (BANK UTAMA GRATIS VS BI-FAST) -->
      <div class="bg-white border-2 ${bankVerified ? 'border-emerald-300' : 'border-amber-400'} rounded-3xl p-4 mb-4 space-y-2.5 text-xs shadow-sm animate-dopen-card">
        <div class="flex justify-between items-center">
          <div class="font-black text-sm text-dopen">Tarik Saldo Pendapatan UMKM</div>
          <span class="font-black text-emerald-700">${fmtRpMerchant(p.wallet_balance)}</span>
        </div>

        ${(pendingWds && pendingWds.length > 0) ? `
          <div class="p-2.5 bg-amber-50 border border-amber-300 rounded-xl text-[11px] text-amber-900 space-y-0.5">
            <div class="font-black">Menunggu Proses Transfer Admin (${pendingWds.length}):</div>
            ${pendingWds.map(w => `<div>• ${fmtRpMerchant(w.amount)} (Bersih: <strong>${fmtRpMerchant(w.net_amount || w.amount)}</strong>)</div>`).join('')}
          </div>
        ` : ''}

        ${bankVerified ? `
          <div class="p-2.5 rounded-xl border ${isPrimary ? 'bg-emerald-50/80 border-emerald-300' : 'bg-blue-50/60 border-blue-200'}">
            <div class="font-black text-slate-900">${p.bank_name} • ${p.bank_account_number}</div>
            <div class="text-[10px] text-slate-600">a.n. <strong>${p.bank_account_holder || p.full_name}</strong> • ${isPrimary ? 'Gratis Admin Rp 0' : `BI-FAST ${fmtRpMerchant(otherFee)}`}</div>
          </div>
          <input id="merchWdAmount" type="number" oninput="updateMerchantWithdrawPreview()" placeholder="Nominal tarik (min. ${fmtRpMerchant(minWd)})" class="dopen-input" />
          <div id="merchWdCalcPreview" class="p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1 text-[11px] text-slate-600">
            <div class="text-slate-400">Ketik nominal penarikan (min. ${fmtRpMerchant(minWd)}) • Jadwal: ${schedule}</div>
          </div>
          <button id="btnReqMerchWithdraw" onclick="requestMerchantWithdraw()" class="w-full bg-slate-900 hover:bg-dopen text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow transition">
            Ajukan Penarikan ke ${p.bank_name}
          </button>
        ` : `
          <div class="p-2.5 bg-amber-50 border border-amber-300 rounded-xl text-[11px] text-amber-900 leading-relaxed">
            Lengkapi rekening bank UMKM di bawah dan tunggu verifikasi Admin terlebih dahulu agar tombol penarikan dana aktif.
          </div>
        `}
      </div>

      <!-- REKENING PENCAIRAN DANA UMKM -->
      <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 mb-4 space-y-2.5 text-xs shadow-sm animate-dopen-card">
        <div class="flex justify-between items-center">
          <div class="font-black text-sm text-dopen">Rekening Pencairan Dana UMKM</div>
          <span class="px-2 py-0.5 rounded-lg text-[9px] font-black uppercase ${bStatus === 'verified' ? 'bg-emerald-100 text-emerald-800' : (bStatus === 'pending' ? 'bg-amber-100 text-amber-900' : 'bg-slate-200 text-slate-600')}">
            ${bStatus === 'verified' ? '✓ TERVERIFIKASI' : (bStatus === 'pending' ? '⏳ MENUNGGU ADMIN' : bStatus)}
          </span>
        </div>

        <div class="p-2.5 bg-blue-50/70 rounded-xl border border-blue-200 text-[10px] text-slate-700 leading-relaxed">
          Pencairan ke <strong>${primaryBank} = GRATIS (Rp 0)</strong>. Bank lain dipotong biaya BI-FAST <strong>${fmtRpMerchant(otherFee)}</strong>. <strong>Nama rekening wajib sama dengan KTP pemilik.</strong>
        </div>

        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="text-[10px] font-bold text-slate-500 ml-1">Nama Bank</label>
            <select id="merchBankName" class="dopen-input mt-0.5">
              ${['BRI', 'Bank NTT', 'Mandiri', 'BNI', 'BTN', 'BCA', 'BSI', 'SeaBank', 'Bank Jago', 'Lainnya'].map(b => `<option value="${b}" ${(p.bank_name || primaryBank) === b ? 'selected' : ''}>${b}${b === primaryBank ? ' (GRATIS Rp 0)' : ''}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="text-[10px] font-bold text-slate-500 ml-1">Nomor Rekening</label>
            <input id="merchBankAcc" type="text" inputmode="numeric" value="${escMerchAttr(p.bank_account_number || '')}" placeholder="No. Rekening..." class="dopen-input mt-0.5 font-mono font-bold" />
          </div>
        </div>
        <div>
          <label class="text-[10px] font-bold text-slate-500 ml-1">Nama Pemilik Rekening (Sesuai KTP)</label>
          <input id="merchBankHolder" type="text" value="${escMerchAttr(p.bank_account_holder || p.full_name || '')}" class="dopen-input mt-0.5" />
        </div>
        ${p.bank_book_photo_url ? `<img src="${p.bank_book_photo_url}" class="w-full max-h-32 object-cover rounded-xl border border-amber-300" alt="Bukti Rekening" />` : ''}
        <label class="block border-2 border-dashed border-amber-400 bg-blue-50/40 rounded-xl p-2.5 text-center cursor-pointer font-bold text-slate-700">
          ${DOPEN_ICONS.camera} <span id="merchBankPhotoLbl">${p.bank_book_photo_url ? 'Ganti Foto Buku Tabungan / m-Banking' : 'Upload Foto Buku Tabungan / Screenshot m-Banking *'}</span>
          <input id="merchBankPhotoFile" type="file" accept="image/*" onchange="document.getElementById('merchBankPhotoLbl').innerText = this.files[0]?.name || 'Foto dipilih'" class="hidden" />
        </label>
        <button id="btnSaveMerchBank" onclick="saveMerchantBankProfile()" class="w-full bg-dopen hover:bg-blue-700 text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">
          Simpan Rekening (Verifikasi Admin)
        </button>
      </div>

      <!-- PENGATURAN PROFIL LAPAK -->
      <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 mb-4 space-y-3 text-xs shadow-sm animate-dopen-card">
        <div class="flex justify-between items-center">
          <div class="font-black text-sm text-dopen">Pengaturan Profil Lapak</div>
          <span class="px-2 py-0.5 rounded-lg text-[9px] font-black uppercase ${shop.verification_status === 'verified' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}">${shop.verification_status || 'unverified'}</span>
        </div>

        <div>
          <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Nama Lapak</label>
          <input id="editShopName" type="text" value="${escMerchAttr(shop.shop_name || '')}" class="dopen-input mt-0.5" />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Kategori</label>
            <input id="editShopCat" type="text" value="${escMerchAttr(shop.category || '')}" class="dopen-input mt-0.5" />
          </div>
          <div>
            <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Jam Buka</label>
            <input id="editShopHours" type="text" value="${escMerchAttr(shop.open_hours || '08:00 - 21:00')}" class="dopen-input mt-0.5" />
          </div>
        </div>
        <div>
          <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Alamat Lapak</label>
          <input id="editShopAddr" type="text" value="${escMerchAttr(shop.address || '')}" class="dopen-input mt-0.5" />
        </div>
        <button onclick="saveMerchantLapakProfile()" class="w-full bg-dopen hover:bg-blue-700 text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">
          Simpan Profil Lapak
        </button>
      </div>

      ${(walletTxs && walletTxs.length > 0) ? `
        <div class="bg-white border border-slate-200 rounded-3xl p-4 space-y-2 text-xs shadow-sm animate-dopen-card">
          <div class="font-black text-slate-800">Riwayat Mutasi Saldo UMKM</div>
          ${walletTxs.map(t => `
            <div class="p-2.5 bg-slate-50 rounded-xl flex justify-between items-center gap-2">
              <div class="min-w-0">
                <div class="font-bold text-slate-700 truncate">${t.notes || t.type}</div>
                <div class="text-[10px] text-slate-400">${new Date(t.created_at).toLocaleString('id-ID')}</div>
              </div>
              <strong class="shrink-0 ${Number(t.amount) >= 0 ? 'text-emerald-700' : 'text-red-600'}">${Number(t.amount) >= 0 ? '+' : ''}${fmtRpMerchant(t.amount)}</strong>
            </div>
          `).join('')}
        </div>
      ` : ''}
    `;
  } finally {
    if (typeof setDopenLoading === 'function') setDopenLoading(false);
  }
}

async function saveMerchantBankProfile() {
  const st = window.DOPEN_STATE;
  const p = st.profile || {};
  const bankName = document.getElementById('merchBankName')?.value || '';
  const accNum = (document.getElementById('merchBankAcc')?.value || '').replace(/\s+/g, '');
  const holder = (document.getElementById('merchBankHolder')?.value || '').trim();
  const file = document.getElementById('merchBankPhotoFile')?.files?.[0];
  const btn = document.getElementById('btnSaveMerchBank');

  if (!bankName || accNum.length < 6 || !holder) {
    return showDopenToast('Lengkapi Nama Bank, Nomor Rekening, dan Nama Pemilik!', 'error');
  }
  if (!file && !p.bank_book_photo_url) {
    return showDopenToast('Wajib upload foto buku tabungan atau screenshot halaman rekening m-Banking!', 'error');
  }

  if (btn) { btn.disabled = true; btn.innerText = 'Menyimpan...'; }
  try {
    const photoUrl = file ? await compressProductImage(file, 600) : p.bank_book_photo_url;
    const { error } = await window.sb.from('profiles').update({
      bank_name: bankName,
      bank_account_number: accNum,
      bank_account_holder: holder,
      bank_book_photo_url: photoUrl,
      bank_verification_status: 'pending'
    }).eq('id', st.user.id);

    if (error) return showDopenAlert('Gagal Simpan Rekening', error.message);
    await refreshProfile();
    showDopenToast('Rekening UMKM tersimpan & menunggu verifikasi keamanan Admin!');
    renderMerchantLapakTab();
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = 'Simpan Rekening (Verifikasi Admin)'; }
  }
}

async function saveMerchantLapakProfile() {
  if (!currentMerchantProfile) return;
  const shopName = document.getElementById('editShopName')?.value.trim();
  const category = document.getElementById('editShopCat')?.value.trim();
  const openHours = document.getElementById('editShopHours')?.value.trim();
  const address = document.getElementById('editShopAddr')?.value.trim();
  if (!shopName) return showDopenToast('Nama lapak tidak boleh kosong!', 'error');

  const { error } = await window.sb.from('merchants').update({
    shop_name: shopName,
    category,
    open_hours: openHours,
    address
  }).eq('id', currentMerchantProfile.id);

  if (error) return showDopenToast('Gagal simpan profil lapak.', 'error');
  showDopenToast('Profil lapak diperbarui!');
  renderMerchantLapakTab();
}

if (typeof renderWalletOrPromoTab === 'function' && !window._dopenMerchantWalletPatched) {
  window._dopenMerchantWalletPatched = true;
  const origWalletTab = renderWalletOrPromoTab;
  window.renderWalletOrPromoTab = function() {
    if (window.DOPEN_STATE?.profile?.role === 'merchant') {
      return renderMerchantLapakTab();
    }
    return origWalletTab();
  };
}
