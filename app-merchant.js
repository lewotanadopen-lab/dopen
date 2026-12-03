// app-merchant.js - Modul Khusus Mitra UMKM (Lapak, Pesanan Masuk & Etalase Dagangan)

function toggleCustomMaterialInput(val) {
  const box = document.getElementById('customMaterialBox');
  if (box) box.classList.toggle('hidden', val !== 'Lainnya');
}

async function renderMerchantCatalogTab() {
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');
  const { data: shop } = await window.sb.from('merchants').select('*').eq('owner_id', st.user.id).single();
  if (!shop) return renderMerchantOrders();

  const isBuildingShop = shop.category === 'Bahan Bangunan';
  const { data: products } = await window.sb
    .from('merchant_products')
    .select('*')
    .eq('merchant_id', shop.id)
    .order('created_at', { ascending: false });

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

  const { data: orders } = await window.sb
    .from('orders')
    .select('*')
    .eq('merchant_id', shop.id)
    .in('status', ['searching', 'accepted', 'arrived_pickup', 'on_trip'])
    .order('created_at', { ascending: false });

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
    renderMerchantCatalogTab();
  } finally { btn.disabled = false; }
}

async function toggleProductStock(prodId, current) {
  await window.sb.from('merchant_products').update({ is_available: !current }).eq('id', prodId);
  renderMerchantCatalogTab();
}

async function deleteMerchantProduct(prodId) {
  await window.sb.from('merchant_products').delete().eq('id', prodId);
  showDopenToast('Produk dihapus.');
  renderMerchantCatalogTab();
}
