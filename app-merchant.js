// app-merchant.js - Dashboard Mitra UMKM (Verifikasi KTP & Lapak, Antrean Pesanan, Katalog Stok 1-Klik, & Analitik Lapak)
let currentMerchantProfile = null;
let editingProductId = null;

function fmtRpMerchant(val) {
  return 'Rp ' + (Number(val) || 0).toLocaleString('id-ID');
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

  // Jika belum ada baris lapak, buat draf awal otomatis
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
  const isPending = shop.verification_status === 'pending';
  const isRejected = shop.verification_status === 'rejected';

  if (isPending) {
    return `
      <div class="bg-amber-50 border-2 border-amber-400 rounded-3xl p-5 text-center space-y-3 shadow-sm animate-dopen-card">
        <div class="w-14 h-14 rounded-2xl bg-amber-400 text-slate-900 font-black text-2xl flex items-center justify-center mx-auto shadow">⏳</div>
        <div class="font-black text-base text-slate-900">Berkas Sedang Diverifikasi Admin</div>
        <p class="text-xs text-slate-600 leading-relaxed">
          Terima kasih! Berkas KTP & Foto Depan Lapak <strong>${shop.shop_name}</strong> sudah kami terima dan sedang diperiksa oleh Admin Kota. Begitu disetujui, tombol <strong>Buka Toko</strong> akan otomatis aktif.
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
        <h3 class="text-base font-black mt-1">Lengkapi Berkas Verifikasi Lapak</h3>
        <p class="text-[11px] text-blue-100 mt-0.5">Upload KTP Pemilik dan Foto Depan Lapak agar toko Anda bisa mulai menerima pesanan di Dopen.</p>
      </div>

      ${isRejected ? `
        <div class="bg-red-50 border border-red-300 text-red-700 rounded-xl p-3 text-xs font-bold">
          Pengajuan sebelumnya ditolak. Pastikan foto KTP & foto lapak terlihat jelas, lalu kirim ulang.
        </div>
      ` : ''}

      <div class="space-y-2.5 text-xs">
        <div>
          <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Nama Toko / Warung</label>
          <input id="verifShopName" type="text" value="${(shop.shop_name || '').replace(/"/g, '&quot;')}" placeholder="cth: Warung Se'i Babi Oebobo" class="dopen-input mt-0.5" />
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
            <input id="verifShopHours" type="text" value="${(shop.open_hours || '08:00 - 21:00').replace(/"/g, '&quot;')}" placeholder="08:00 - 21:00" class="dopen-input mt-0.5" />
          </div>
        </div>
        <div>
          <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Alamat Lengkap Lapak</label>
          <input id="verifShopAddr" type="text" value="${(shop.address || '').replace(/"/g, '&quot;')}" placeholder="Jl. ..., Kelurahan, Kecamatan" class="dopen-input mt-0.5" />
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <label class="block border-2 border-dashed border-amber-400 bg-blue-50/50 hover:bg-blue-50 rounded-2xl p-3 text-center cursor-pointer transition">
            <div class="font-black text-dopen mb-0.5">${DOPEN_ICONS.camera} Foto KTP Pemilik</div>
            <div id="verifKtpLabel" class="text-[10px] text-slate-500 font-semibold">Wajib jelas & tidak buram</div>
            <input id="verifKtpInput" type="file" accept="image/*" onchange="document.getElementById('verifKtpLabel').innerText = this.files[0]?.name || 'KTP dipilih'" class="hidden" />
          </label>

          <label class="block border-2 border-dashed border-amber-400 bg-blue-50/50 hover:bg-blue-50 rounded-2xl p-3 text-center cursor-pointer transition">
            <div class="font-black text-dopen mb-0.5">${DOPEN_ICONS.camera} Foto Depan Lapak</div>
            <div id="verifShopPhotoLabel" class="text-[10px] text-slate-500 font-semibold">Tampak depan warung/toko</div>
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
  const shopName = document.getElementById('verifShopName')?.value.trim();
  const category = document.getElementById('verifShopCat')?.value;
  const openHours = document.getElementById('verifShopHours')?.value.trim() || '08:00 - 21:00';
  const address = document.getElementById('verifShopAddr')?.value.trim();
  const ktpFile = document.getElementById('verifKtpInput')?.files?.[0];
  const shopFile = document.getElementById('verifShopPhotoInput')?.files?.[0];
  const btn = document.getElementById('btnSubmitMerchantVerif');

  if (!shopName || !address) return showDopenToast('Nama toko dan alamat wajib diisi!', 'error');
  if (!ktpFile && !currentMerchantProfile.ktp_url) return showDopenToast('Upload Foto KTP Pemilik terlebih dahulu!', 'error');
  if (!shopFile && !currentMerchantProfile.shop_photo_url) return showDopenToast('Upload Foto Depan Lapak terlebih dahulu!', 'error');

  btn.disabled = true; btn.innerText = 'Mengunggah berkas...';
  try {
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
    showDopenToast('Berkas berhasil dikirim! Menunggu persetujuan Admin.');
    renderMerchantOrders();
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = 'Kirim Berkas Verifikasi ke Admin'; }
  }
}

// =========================================================================
// 1. MENU PESANAN (HOME TAB UMKM)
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

async function renderMerchantOrders() {
  toggleCustomerMapPicker(false);
  const panel = document.getElementById('rolePanel');
  if (!panel) return;
  if (typeof setDopenLoading === 'function') setDopenLoading(true);

  try {
    const shop = await loadOrInitMerchantProfile();
    if (!shop) {
      panel.innerHTML = `${renderEmbeddedUserStrip()}<p class="text-xs text-red-600 text-center py-6">Gagal memuat data lapak UMKM.</p>`;
      return;
    }

    // Jika belum diverifikasi, tampilkan gerbang upload berkas
    if (shop.verification_status !== 'verified') {
      panel.innerHTML = `${renderEmbeddedUserStrip()}${renderMerchantVerificationGate(shop)}`;
      return;
    }

    const { data: orders } = await window.sb
      .from('orders')
      .select('*')
      .eq('service_type', 'dopen_food')
      .order('created_at', { ascending: false })
      .limit(40);

    const allFoodOrders = orders || [];
    const todayStr = new Date().toISOString().slice(0, 10);
    const todayCompleted = allFoodOrders.filter(o => o.status === 'completed' && (o.created_at || '').startsWith(todayStr));
    const todayOmzet = todayCompleted.reduce((s, o) => s + (Number(o.food_subtotal) || Number(o.final_fare) || 0), 0);
    const activeOrders = allFoodOrders.filter(o => ['searching', 'accepted', 'arrived_pickup', 'preparing', 'ready_for_pickup', 'on_trip'].includes(o.status));

    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}

      <!-- HEADER STATUS LAPAK 1-KLIK -->
      <div class="bg-gradient-to-br from-[#04183B] via-[#0B3E8C] to-[#1264D8] text-white rounded-3xl p-4 mb-4 border-2 border-amber-400 shadow-lg animate-dopen-card">
        <div class="flex justify-between items-center gap-2 mb-3">
          <div>
            <span class="px-2 py-0.5 rounded-full bg-emerald-400 text-slate-900 text-[9px] font-black uppercase">✓ MITRA TERVERIFIKASI</span>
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
          return `
            <div class="p-4 bg-white border-2 ${isNew ? 'border-amber-400' : 'border-blue-200'} rounded-2xl text-xs shadow-sm space-y-2.5">
              <div class="flex justify-between items-start gap-2">
                <div>
                  <span class="font-black text-dopen text-sm">${o.order_code}</span>
                  <div class="text-[10px] text-slate-400 font-semibold">${new Date(o.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WITA</div>
                </div>
                <span class="px-2.5 py-1 rounded-xl font-black text-[10px] uppercase ${isNew ? 'bg-amber-100 text-amber-900' : 'bg-blue-100 text-dopen'}">${o.status.replace('_', ' ')}</span>
              </div>

              <div class="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-700 leading-relaxed">
                <div class="text-[10px] font-extrabold text-slate-400 uppercase mb-0.5">Catatan / Pesanan Pembeli:</div>
                <div class="font-bold">${o.stops_info || o.dropoff_address || 'Pesanan UMKM Dopen'}</div>
              </div>

              <div class="flex justify-between items-center pt-1">
                <span class="text-slate-500 font-semibold">Nilai Pesanan</span>
                <span class="text-sm font-black text-emerald-700">${fmtRpMerchant(subtotal)}</span>
              </div>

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
// 3. MENU LAPAK (PERFORMA OMZET & PENGATURAN PROFIL TOKO)
// =========================================================================
async function renderMerchantLapakTab() {
  toggleCustomerMapPicker(false);
  const panel = document.getElementById('rolePanel');
  if (!panel) return;
  if (typeof setDopenLoading === 'function') setDopenLoading(true);

  try {
    const shop = await loadOrInitMerchantProfile();
    if (!shop) return;

    const { data: orders } = await window.sb
      .from('orders')
      .select('created_at, status, food_subtotal, final_fare')
      .eq('service_type', 'dopen_food')
      .eq('status', 'completed')
      .limit(200);

    const list = orders || [];
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const monthPrefix = now.toISOString().slice(0, 7);

    const omzetToday = list.filter(o => (o.created_at || '').startsWith(todayStr)).reduce((s, o) => s + (Number(o.food_subtotal) || Number(o.final_fare) || 0), 0);
    const omzetMonth = list.filter(o => (o.created_at || '').startsWith(monthPrefix)).reduce((s, o) => s + (Number(o.food_subtotal) || Number(o.final_fare) || 0), 0);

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

      <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 space-y-3 text-xs shadow-sm animate-dopen-card">
        <div class="flex justify-between items-center">
          <div class="font-black text-sm text-dopen">Pengaturan Profil Lapak</div>
          <span class="px-2 py-0.5 rounded-lg text-[9px] font-black uppercase ${shop.verification_status === 'verified' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}">${shop.verification_status || 'unverified'}</span>
        </div>

        <div>
          <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Nama Lapak</label>
          <input id="editShopName" type="text" value="${(shop.shop_name || '').replace(/"/g, '&quot;')}" class="dopen-input mt-0.5" />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Kategori</label>
            <input id="editShopCat" type="text" value="${(shop.category || '').replace(/"/g, '&quot;')}" class="dopen-input mt-0.5" />
          </div>
          <div>
            <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Jam Buka</label>
            <input id="editShopHours" type="text" value="${(shop.open_hours || '08:00 - 21:00').replace(/"/g, '&quot;')}" class="dopen-input mt-0.5" />
          </div>
        </div>
        <div>
          <label class="text-[10px] font-extrabold text-slate-500 uppercase ml-1">Alamat Lapak</label>
          <input id="editShopAddr" type="text" value="${(shop.address || '').replace(/"/g, '&quot;')}" class="dopen-input mt-0.5" />
        </div>
        <button onclick="saveMerchantLapakProfile()" class="w-full bg-dopen hover:bg-blue-700 text-white font-extrabold py-2.5 rounded-xl border border-amber-400 shadow">
          Simpan Profil Lapak
        </button>
      </div>
    `;
  } finally {
    if (typeof setDopenLoading === 'function') setDopenLoading(false);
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

// Pastikan tab 'wallet' (Lapak) untuk role merchant otomatis diarahkan ke renderMerchantLapakTab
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
