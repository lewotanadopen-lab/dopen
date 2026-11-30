// app-customer.js - Modul Pelanggan (Kartu Info Semi-Transparan + Tombol Batal di Semua Layanan)
let selectedMerchant = null;
let selectedShopCategory = 'Semua';
let productSearchQuery = '';
let foodCart = {};
let gallonQty = 1;
let gallonDepotMode = 'nearest';
let selectedPraiseStatus = 'puas';
let selectedBadges = [];
let showCancelModal = false;
let extraStops = [];
let selectedCarSubtype = 'mobil_kecil';
let selectedCargoSubtype = 'motor_kurir';
let selectedPaymentMethod = 'cash';
let isServiceExpanded = false;
let isOrderForOther = false;

function safeMoney(val) {
  const num = Number(val);
  return Number.isFinite(num) ? Math.max(0, num) : 0;
}

// Reset/Batal Draft Pemesanan di Semua Layanan
function resetCustomerDraft() {
  const st = window.DOPEN_STATE;
  st.dropoffCoords = null;
  st.distanceKm = 0;
  st.grossFare = 0;
  st.discount = 0;
  st.finalFare = 0;
  st.promoId = null;
  extraStops = [];
  foodCart = {};
  selectedMerchant = null;
  isOrderForOther = false;
  isServiceExpanded = false;
  if (typeof resetMapRoute === 'function') resetMapRoute();
  toggleCustomerMapPicker(false);
  renderCustomerForm();
}

function getSavedPlaces() {
  try {
    return JSON.parse(localStorage.getItem('dopen_saved_places') || '[]');
  } catch (e) { return []; }
}

function saveCustomPlace(targetType) {
  const st = window.DOPEN_STATE;
  const coords = targetType === 'pickup' ? st.pickupCoords : st.dropoffCoords;
  if (!coords) return alert('Tentukan titik lokasi di peta terlebih dahulu!');
  const labelName = prompt('Beri nama lokasi ini (cth: Rumah Naikolan, Kantor, Kos Adik):');
  if (!labelName || !labelName.trim()) return;

  const list = getSavedPlaces();
  list.unshift({ name: labelName.trim(), lat: coords.lat, lng: coords.lng });
  localStorage.setItem('dopen_saved_places', JSON.stringify(list.slice(0, 8)));
  alert(`Lokasi "${labelName.trim()}" berhasil disimpan!`);
  renderTransportAndCourierArea();
}

function applySavedPlace(targetType, idx) {
  const place = getSavedPlaces()[idx];
  if (!place) return;
  selectSearchedPlace(targetType, place.lat, place.lng, place.name);
}

function selectService(type) {
  window.DOPEN_STATE.selectedService = type;
  isServiceExpanded = true;
  selectedMerchant = null;
  productSearchQuery = '';
  foodCart = {};
  extraStops = [];

  if (type === 'ojek_motor' || type === 'mobil' || type === 'kurir_barang') {
    toggleCustomerMapPicker(true, 'dropoff');
  } else {
    toggleCustomerMapPicker(false);
  }

  if (typeof resetMapRoute === 'function' && window.DOPEN_STATE.dropoffCoords) calculateRouteAndFare();
  renderCustomerForm();
}

async function renderCustomerForm() {
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');

  if (!isZoneAvailable) {
    panel.innerHTML = `${renderEmbeddedUserStrip()}<div class="bg-blue-50 border-2 border-amber-400 rounded-2xl p-5 text-center space-y-2"><div class="text-base font-black text-dopen">Wilayah Belum Aktif</div><p class="text-sm text-slate-600">Layanan Dopen belum dibuka di lokasi Anda saat ini.</p></div>`;
    return;
  }

  const services = [
    { id: 'ojek_motor', icon: DOPEN_ICONS.motor3d, title: 'Motor', desc: 'Cepat & hemat' },
    { id: 'mobil', icon: DOPEN_ICONS.mobil3d, title: 'Mobil', desc: 'Nyaman ber-AC' },
    { id: 'kurir_barang', icon: DOPEN_ICONS.kurir3d, title: 'Angkut Barang', desc: 'Paket & material' },
    { id: 'dopen_food', icon: DOPEN_ICONS.umkm3d, title: 'UMKM', desc: 'Belanja lokal' },
    { id: 'titip_belanja', icon: DOPEN_ICONS.titip3d, title: 'Titip Belanja', desc: 'Jasa ke pasar' },
    { id: 'isi_galon', icon: DOPEN_ICONS.galon3d, title: 'Galon PP', desc: 'Isi ulang air' }
  ];

  const menuHtml = isServiceExpanded ? `
    <div class="flex items-center gap-1.5 overflow-x-auto pb-2 mb-3 border-b border-slate-100">
      ${services.map(s => `
        <button onclick="selectService('${s.id}')" class="px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 shrink-0 border transition ${st.selectedService === s.id ? 'bg-dopen text-white border-amber-400 shadow-sm' : 'bg-slate-50 text-slate-600 border-slate-200'}">
          <span class="w-5 h-5 flex items-center justify-center scale-75">${s.icon}</span>
          <span class="text-[11px] font-extrabold">${s.title}</span>
        </button>
      `).join('')}
      <button onclick="resetCustomerDraft()" class="px-2.5 py-1.5 rounded-xl bg-amber-100 text-amber-900 text-[10px] font-black shrink-0">
        Semua Menu
      </button>
    </div>
  ` : `
    <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mb-4">
      ${services.map(s => `
        <button onclick="selectService('${s.id}')" class="p-3 rounded-2xl flex flex-col items-center justify-center text-center menu-emboss ${st.selectedService === s.id ? 'menu-emboss-active text-dopen' : 'text-slate-700'}">
          ${s.icon}
          <div class="text-xs font-extrabold mt-1.5 leading-tight">${s.title}</div>
          <div class="text-[10px] font-medium text-slate-500 mt-0.5 leading-tight">${s.desc}</div>
        </button>
      `).join('')}
    </div>
  `;

  panel.innerHTML = `
    ${isServiceExpanded ? '' : renderEmbeddedUserStrip()}
    ${menuHtml}
    <div id="serviceDynamicArea"></div>
  `;

  if (st.selectedService === 'dopen_food') await renderDopenUmkmCatalog();
  else if (st.selectedService === 'titip_belanja') renderTitipBelanjaForm();
  else if (st.selectedService === 'isi_galon') renderDopenGalonForm();
  else renderTransportAndCourierArea();
}

function renderModernPaymentSelector(onChangeCallback = 'renderTransportAndCourierArea') {
  return `
    <div class="mt-3">
      <div class="text-[11px] font-extrabold text-slate-600 mb-1.5">Metode Pembayaran:</div>
      <div class="grid grid-cols-2 gap-2">
        <button type="button" onclick="selectedPaymentMethod='cash'; ${onChangeCallback}();" class="p-2.5 rounded-xl border-2 text-left transition ${selectedPaymentMethod === 'cash' ? 'bg-blue-50/90 border-amber-400 text-dopen shadow-sm' : 'bg-white/70 border-slate-200 text-slate-600'}">
          <div class="font-extrabold text-xs">Tunai (Cash)</div>
          <div class="text-[10px] text-slate-500">Bayar langsung</div>
        </button>
        <button type="button" onclick="selectedPaymentMethod='wallet_qr'; ${onChangeCallback}();" class="p-2.5 rounded-xl border-2 text-left transition ${selectedPaymentMethod === 'wallet_qr' ? 'bg-blue-50/90 border-amber-400 text-dopen shadow-sm' : 'bg-white/70 border-slate-200 text-slate-600'}">
          <div class="font-extrabold text-xs">Dopen Pay QR</div>
          <div class="text-[10px] text-slate-500">Potong saldo otomatis</div>
        </button>
      </div>
    </div>
  `;
}

// =========================================================================
// 1. TITIP BELANJA (KARTU INFO TRANSPARAN + TOMBOL BATAL)
// =========================================================================
function renderTitipBelanjaForm() {
  const st = window.DOPEN_STATE;
  const deliveryFee = safeMoney(st.activeZone?.min_fare_bike || 8000);

  document.getElementById('serviceDynamicArea').innerHTML = `
    <div class="bg-blue-50/60 backdrop-blur-md border-2 border-amber-300 rounded-2xl p-3.5 mb-3 space-y-2.5 text-sm">
      <div>
        <div class="font-extrabold text-dopen">Titip Belanja Pasar & Kios</div>
        <div class="text-[11px] text-slate-500">Mitra membelanjakan kebutuhanmu & mengantar ke rumah</div>
      </div>
      <input id="titipMarketName" type="text" placeholder="Nama Pasar / Kios (cth: Pasar Oebobo)" class="w-full px-3.5 py-2.5 bg-white/90 border border-slate-200 rounded-xl text-xs font-semibold" />
      <textarea id="titipListInput" rows="3" placeholder="Daftar belanjaan (cth: Kangkung 2 ikat, Tomat 1 tumpuk)" class="w-full px-3.5 py-2 bg-white/90 border border-slate-200 rounded-xl text-xs"></textarea>
      <input id="titipBudgetInput" type="number" oninput="updateTitipSummaryPreview()" placeholder="Perkiraan total belanja Rp (maks. 100.000)" class="w-full px-3.5 py-2.5 bg-white/90 border border-slate-200 rounded-xl text-xs font-semibold" />
    </div>

    <!-- KARTU INFO SEMI-TRANSPARAN + TOMBOL BATAL -->
    <div class="bg-blue-50/55 backdrop-blur-md border-2 border-amber-400/80 rounded-2xl p-3.5 mb-3 text-xs space-y-1.5 shadow-lg">
      <div class="flex justify-between"><span class="text-slate-600">Jarak Estimasi</span><strong>1.5 km</strong></div>
      <div class="flex justify-between"><span class="text-slate-600">Ongkir Jasa Belanja</span><strong>Rp ${deliveryFee.toLocaleString('id-ID')}</strong></div>
      <div class="flex justify-between"><span class="text-slate-600">Est. Talangan Belanja</span><strong id="titipEstBudgetText">Rp 0</strong></div>
      <div class="flex justify-between text-base font-black text-dopen border-t border-blue-200/70 pt-2">
        <span>Total Bayar</span>
        <span id="titipGrandTotalText">Rp ${deliveryFee.toLocaleString('id-ID')}</span>
      </div>
      <div class="grid grid-cols-3 gap-2 pt-2">
        <button type="button" onclick="resetCustomerDraft()" class="col-span-1 bg-white/80 hover:bg-slate-200 text-slate-700 font-extrabold py-3 rounded-2xl border border-slate-300 text-xs transition">
          Batal
        </button>
        <button type="button" onclick="submitTitipBelanjaOrder()" class="col-span-2 bg-dopen hover:bg-blue-700 text-white font-extrabold py-3 rounded-2xl border-2 border-amber-400 shadow-md text-xs transition">
          Pesan Titip Belanja
        </button>
      </div>
    </div>
  `;
}

function updateTitipSummaryPreview() {
  const st = window.DOPEN_STATE;
  const deliveryFee = safeMoney(st.activeZone?.min_fare_bike || 8000);
  const budget = safeMoney(document.getElementById('titipBudgetInput')?.value);
  const estEl = document.getElementById('titipEstBudgetText');
  const totEl = document.getElementById('titipGrandTotalText');
  if (estEl) estEl.innerText = `Rp ${budget.toLocaleString('id-ID')}`;
  if (totEl) totEl.innerText = `Rp ${(deliveryFee + budget).toLocaleString('id-ID')}`;
}

async function submitTitipBelanjaOrder() {
  const st = window.DOPEN_STATE;
  const marketName = document.getElementById('titipMarketName').value.trim();
  const listText = document.getElementById('titipListInput').value.trim();
  const budget = safeMoney(document.getElementById('titipBudgetInput').value);
  if (!marketName || !listText) return alert('Nama pasar dan daftar belanjaan wajib diisi!');
  if (budget > 100000) return alert('Maksimal titip belanja tunai adalah Rp 100.000.');

  const deliveryFee = safeMoney(st.activeZone?.min_fare_bike || 8000);
  const commPct = safeMoney(st.activeZone?.commission_pct || 15);
  const platformFee = Math.round((deliveryFee * commPct) / 100);

  const { data, error } = await window.sb.from('orders').insert([{
    order_code: 'DPN-B' + Date.now().toString().slice(-5), customer_id: st.user.id, zone_id: st.activeZone.id,
    service_type: 'titip_belanja', pickup_address: `Belanja di ${marketName}`, pickup_lat: st.pickupCoords.lat, pickup_lng: st.pickupCoords.lng,
    dropoff_address: 'Antar ke Lokasi Pembeli', dropoff_lat: st.pickupCoords.lat, dropoff_lng: st.pickupCoords.lng,
    item_description: `${listText} (Est: Rp ${budget.toLocaleString('id-ID')})`, distance_km: 1.5, shopping_budget: budget,
    gross_fare: deliveryFee, final_fare: deliveryFee + budget, platform_fee: platformFee, driver_net_income: deliveryFee - platformFee,
    payment_method: 'cash', payment_status: 'unpaid', status: 'searching'
  }]).select().single();

  if (error) alert('Gagal: ' + error.message);
  else { st.activeOrder = data; renderCustomerActiveOrder(); }
}

// =========================================================================
// 2. GALON PP (KARTU INFO TRANSPARAN + TOMBOL BATAL)
// =========================================================================
function updateGallonQty(delta) {
  gallonQty = Math.min(3, Math.max(1, gallonQty + delta));
  renderDopenGalonForm();
}

function renderDopenGalonForm() {
  const st = window.DOPEN_STATE;
  const basePpDelivery = Math.max(10000, safeMoney(st.activeZone?.min_fare_bike || 8000) + 2000);
  const totalDeliveryFee = basePpDelivery + ((gallonQty - 1) * 2500);
  const refillEstimate = gallonQty * 6000;
  const grandTotal = totalDeliveryFee + refillEstimate;

  document.getElementById('serviceDynamicArea').innerHTML = `
    <div class="bg-blue-50/60 backdrop-blur-md border-2 border-amber-300 rounded-2xl p-3.5 mb-3 text-sm space-y-3">
      <div>
        <div class="font-extrabold text-dopen">Isi Galon Pulang-Pergi</div>
        <div class="text-[11px] text-slate-500">Jemput galon kosong, isi di depot & antar kembali</div>
      </div>
      <div class="bg-white/90 p-3 rounded-xl border border-slate-200 flex justify-between items-center">
        <span class="font-bold text-slate-800 text-xs">Jumlah Galon</span>
        <div class="flex items-center gap-3">
          <button onclick="updateGallonQty(-1)" class="w-8 h-8 rounded-xl bg-slate-200 font-black text-base">-</button>
          <span class="font-black text-lg text-dopen">${gallonQty}</span>
          <button onclick="updateGallonQty(1)" class="w-8 h-8 rounded-xl bg-dopen text-white font-black text-base border border-amber-400">+</button>
        </div>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <button onclick="gallonDepotMode='nearest'; renderDopenGalonForm();" class="p-2.5 rounded-xl border-2 text-left ${gallonDepotMode === 'nearest' ? 'bg-dopen text-white border-amber-400' : 'bg-white/90 text-slate-600 border-slate-200'}">
          <div class="font-extrabold text-xs">Depot Terdekat</div>
          <div class="text-[10px] opacity-80">Otomatis sekitar Anda</div>
        </button>
        <button onclick="gallonDepotMode='custom'; renderDopenGalonForm();" class="p-2.5 rounded-xl border-2 text-left ${gallonDepotMode === 'custom' ? 'bg-dopen text-white border-amber-400' : 'bg-white/90 text-slate-600 border-slate-200'}">
          <div class="font-extrabold text-xs">Depot Langganan</div>
          <div class="text-[10px] opacity-80">Tulis nama depot</div>
        </button>
      </div>
      ${gallonDepotMode === 'custom' ? `<input id="customDepotInput" type="text" placeholder="Nama & alamat depot..." class="w-full px-3.5 py-2.5 bg-white/90 border border-slate-200 rounded-xl text-xs" />` : ''}
      <input id="gallonHomeAddr" type="text" value="Rumah Saya (${st.pickupCoords.lat.toFixed(4)}, ${st.pickupCoords.lng.toFixed(4)})" class="w-full px-3.5 py-2.5 bg-white/90 border border-slate-200 rounded-xl text-xs" />
    </div>

    <!-- KARTU INFO SEMI-TRANSPARAN + TOMBOL BATAL -->
    <div class="bg-blue-50/55 backdrop-blur-md border-2 border-amber-400/80 rounded-2xl p-3.5 mb-3 text-xs space-y-1.5 shadow-lg">
      <div class="flex justify-between"><span class="text-slate-600">Jarak PP Estimasi</span><strong>2.0 km</strong></div>
      <div class="flex justify-between"><span class="text-slate-600">Ongkir PP (${gallonQty} galon)</span><strong>Rp ${totalDeliveryFee.toLocaleString('id-ID')}</strong></div>
      <div class="flex justify-between"><span class="text-slate-600">Est. Isi Air</span><strong>Rp ${refillEstimate.toLocaleString('id-ID')}</strong></div>
      <div class="flex justify-between text-base font-black text-dopen border-t border-blue-200/70 pt-2"><span>Total Bayar</span><span>Rp ${grandTotal.toLocaleString('id-ID')}</span></div>
      ${renderModernPaymentSelector('renderDopenGalonForm')}
      <div class="grid grid-cols-3 gap-2 pt-2.5">
        <button type="button" onclick="resetCustomerDraft()" class="col-span-1 bg-white/80 hover:bg-slate-200 text-slate-700 font-extrabold py-3.5 rounded-2xl border border-slate-300 text-xs transition">
          Batal
        </button>
        <button type="button" onclick="submitGallonOrder(${totalDeliveryFee}, ${refillEstimate})" class="col-span-2 bg-dopen hover:bg-blue-700 text-white font-extrabold py-3.5 rounded-2xl border-2 border-amber-400 shadow-lg text-sm transition">
          Pesan Galon
        </button>
      </div>
    </div>
  `;
}

async function submitGallonOrder(deliveryFee, refillEstimate) {
  const st = window.DOPEN_STATE;
  const homeAddr = document.getElementById('gallonHomeAddr').value.trim();
  const depotName = gallonDepotMode === 'custom' ? (document.getElementById('customDepotInput')?.value.trim() || 'Depot Air Langganan') : 'Depot Air Terdekat';
  const commPct = safeMoney(st.activeZone?.commission_pct || 15);
  const platformFee = Math.round((deliveryFee * commPct) / 100);

  const { data, error } = await window.sb.from('orders').insert([{
    order_code: 'DPN-G' + Date.now().toString().slice(-5), customer_id: st.user.id, zone_id: st.activeZone.id,
    service_type: 'isi_galon', gallon_count: gallonQty, pickup_address: `${homeAddr} (${gallonQty} Galon Kosong)`,
    pickup_lat: st.pickupCoords.lat, pickup_lng: st.pickupCoords.lng, dropoff_address: `${depotName} → ${homeAddr}`,
    dropoff_lat: st.pickupCoords.lat, dropoff_lng: st.pickupCoords.lng, item_description: `Isi ${gallonQty} Galon PP di ${depotName}`,
    distance_km: 2.0, shopping_budget: refillEstimate, gross_fare: deliveryFee, final_fare: deliveryFee + refillEstimate,
    platform_fee: platformFee, driver_net_income: deliveryFee - platformFee, payment_method: selectedPaymentMethod,
    payment_status: 'unpaid', status: 'searching'
  }]).select().single();

  if (error) alert('Gagal pesan: ' + error.message);
  else { st.activeOrder = data; renderCustomerActiveOrder(); }
}

// =========================================================================
// 3. MOTOR, MOBIL & ANGKUT BARANG (KARTU INFO TRANSPARAN + TOMBOL BATAL)
// =========================================================================
function addExtraStop() {
  if (extraStops.length >= 3) return alert('Maksimal 3 titik singgah.');
  extraStops.push({ address: '', lat: null, lng: null });
  renderTransportAndCourierArea();
}

async function removeExtraStop(idx) {
  extraStops.splice(idx, 1);
  if (window.DOPEN_STATE.dropoffCoords) await calculateRouteAndFare();
  else renderTransportAndCourierArea();
}

function updateExtraStopText(idx, val) { if (extraStops[idx]) extraStops[idx].address = val; }

function pickStopOnMap(idx) {
  toggleCustomerMapPicker(true, 'stop');
  activeStopMapIndex = idx;
}

async function setStopCoordsFromMap(idx, name, lat, lng) {
  if (!extraStops[idx]) extraStops[idx] = { address: name, lat, lng };
  else { extraStops[idx].address = name; extraStops[idx].lat = lat; extraStops[idx].lng = lng; }
  if (window.DOPEN_STATE.dropoffCoords) await calculateRouteAndFare();
  else renderTransportAndCourierArea();
}

function getFleetFareMultiplier() {
  const svc = window.DOPEN_STATE.selectedService;
  if (svc === 'mobil') {
    if (selectedCarSubtype === 'mobil_sedang') return 1.15;
    if (selectedCarSubtype === 'mobil_besar') return 1.4;
    return 1;
  }
  if (svc === 'kurir_barang') {
    if (selectedCargoSubtype === 'pick_up') return 2.2;
    if (selectedCargoSubtype === 'dump_truck') return 4.0;
    return 1;
  }
  return 1;
}

function renderTransportAndCourierArea() {
  const st = window.DOPEN_STATE;
  const validStopsCount = extraStops.filter(s => s && (s.address.trim().length > 0 || (s.lat && s.lng))).length;
  const isDetour = safeMoney(st.detourKm) > 0.5;
  const extraStopFee = (validStopsCount > 0 && isDetour) ? (validStopsCount * 2500) : 0;

  const baseGross = safeMoney(st.grossFare);
  const discountVal = safeMoney(st.discount);
  const mult = getFleetFareMultiplier();
  const adjustedGross = Math.round((baseGross * mult) / 500) * 500;
  const totalWithStops = Math.max(0, adjustedGross - discountVal) + extraStopFee;
  const savedPlaces = getSavedPlaces();

  const isRouteReady = Boolean(st.dropoffCoords && safeMoney(st.distanceKm) > 0);

  const carOptions = [
    { id: 'mobil_kecil', title: 'Mobil Kecil', desc: '1-4 Penumpang • City Car' },
    { id: 'mobil_sedang', title: 'Mobil Sedang', desc: '5-7 Penumpang • MPV' },
    { id: 'mobil_besar', title: 'Mobil Besar', desc: 'Rombongan • Minibus' }
  ];

  const cargoOptions = [
    { id: 'motor_kurir', title: 'Motor Kurir', desc: 'Paket & dokumen ringan' },
    { id: 'pick_up', title: 'Mobil Pick Up', desc: 'Pindahan, kayu & semen' },
    { id: 'dump_truck', title: 'Dump Truck', desc: 'Pasir, batu sertu & proyek' }
  ];

  document.getElementById('serviceDynamicArea').innerHTML = `
    <div class="space-y-2 mb-3 relative">
      <div class="flex gap-1.5 items-center">
        <span class="w-7 h-7 rounded-full bg-dopen text-white border border-amber-400 text-xs font-black flex items-center justify-center shrink-0">J</span>
        <input id="pickupText" onfocus="toggleCustomerMapPicker(true, 'pickup')" oninput="searchLocation(this.value, 'pickup')" type="text" placeholder="Ketik atau tunjuk lokasi jemput..." class="w-full px-3 py-2 border-2 border-slate-200 focus:border-amber-500 rounded-xl text-xs font-semibold focus:outline-none" />
        <button type="button" onclick="saveCustomPlace('pickup')" title="Simpan & Namai Lokasi Jemput" class="text-[11px] bg-amber-100 text-amber-900 px-2.5 py-2 rounded-xl font-extrabold shrink-0">+ Namai</button>
        <button type="button" onclick="toggleCustomerMapPicker(true, 'pickup')" class="text-[11px] bg-slate-100 text-slate-700 px-2.5 py-2 rounded-xl font-bold shrink-0">Peta</button>
      </div>

      ${extraStops.map((stopObj, idx) => `
        <div class="flex gap-1.5 items-center pl-2">
          <span class="w-6 h-6 rounded-full bg-amber-400 text-slate-900 text-[11px] font-black flex items-center justify-center shrink-0">${idx + 1}</span>
          <input type="text" value="${stopObj.address || ''}" onfocus="pickStopOnMap(${idx})" oninput="updateExtraStopText(${idx}, this.value)" placeholder="Singgah ke-${idx + 1} (ATM, Kios)..." class="w-full px-3 py-2 border-2 border-amber-300 bg-amber-50/40 rounded-xl text-xs font-semibold focus:outline-none" />
          <button type="button" onclick="pickStopOnMap(${idx})" class="text-[11px] bg-blue-50 text-dopen border border-amber-400 px-2.5 py-2 rounded-xl font-extrabold shrink-0">Peta</button>
          <button type="button" onclick="removeExtraStop(${idx})" class="w-7 h-8 rounded-xl bg-slate-200 text-slate-700 font-bold text-xs shrink-0">✕</button>
        </div>
      `).join('')}

      <div class="flex gap-1.5 items-center">
        <span class="w-7 h-7 rounded-full bg-white text-dopen border-2 border-amber-500 text-xs font-black flex items-center justify-center shrink-0">T</span>
        <input id="dropoffText" onfocus="toggleCustomerMapPicker(true, 'dropoff')" oninput="searchLocation(this.value, 'dropoff')" type="text" placeholder="Ketik atau ketuk titik tujuan di peta..." class="w-full px-3 py-2 border-2 border-slate-200 focus:border-amber-500 rounded-xl text-xs font-semibold focus:outline-none" />
        ${st.dropoffCoords ? `<button type="button" onclick="saveCustomPlace('dropoff')" title="Simpan & Namai Lokasi Tujuan" class="text-[11px] bg-amber-100 text-amber-900 px-2.5 py-2 rounded-xl font-extrabold shrink-0">+ Namai</button>` : ''}
        <button type="button" onclick="toggleCustomerMapPicker(true, 'dropoff')" class="text-[11px] bg-blue-50 text-dopen border border-amber-300 px-2.5 py-2 rounded-xl font-bold shrink-0">Peta</button>
      </div>

      ${savedPlaces.length > 0 ? `
        <div class="flex gap-1.5 overflow-x-auto py-1">
          ${savedPlaces.map((pl, i) => `
            <button type="button" onclick="applySavedPlace('dropoff', ${i})" class="px-2.5 py-1 rounded-full bg-blue-50 text-dopen border border-blue-200 text-[10px] font-extrabold shrink-0">
              ★ ${pl.name}
            </button>
          `).join('')}
        </div>
      ` : ''}

      <div id="addressSuggestions" class="hidden bg-white border-2 border-amber-400 rounded-xl shadow-lg max-h-44 overflow-y-auto z-30"></div>

      <div class="pt-1">
        <button type="button" onclick="isOrderForOther=!isOrderForOther; renderTransportAndCourierArea();" class="text-xs font-extrabold px-3 py-1.5 rounded-xl border transition ${isOrderForOther ? 'bg-dopen text-white border-amber-400' : 'bg-slate-50 text-slate-600 border-slate-200'}">
          ${isOrderForOther ? '✓ Memesankan untuk Orang Lain' : '+ Pesankan Jemputan untuk Orang Lain'}
        </button>
        ${isOrderForOther ? `
          <div class="grid grid-cols-2 gap-2 mt-2 bg-amber-50/70 p-2.5 rounded-xl border border-amber-300">
            <input id="passengerNameInput" type="text" placeholder="Nama Penumpang..." class="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold" />
            <input id="passengerPhoneInput" type="tel" placeholder="No. WA Penumpang..." class="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold" />
          </div>
        ` : ''}
      </div>

      ${(st.selectedService === 'ojek_motor' || st.selectedService === 'mobil') && extraStops.length < 3 ? `<button type="button" onclick="addExtraStop()" class="text-xs font-extrabold text-dopen bg-blue-50 hover:bg-blue-100 border border-amber-300 px-3 py-1.5 rounded-xl">+ Tambah Titik Singgah (Gratis Jika Searah!)</button>` : ''}
    </div>

    ${st.selectedService === 'mobil' ? `
      <div class="bg-blue-50/60 border border-amber-300 p-2.5 rounded-2xl mb-3">
        <div class="text-[11px] font-extrabold text-dopen mb-1.5">Pilih Kelas Mobil Penumpang:</div>
        <div class="grid grid-cols-3 gap-1.5">
          ${carOptions.map(c => `
            <button type="button" onclick="selectedCarSubtype='${c.id}'; renderTransportAndCourierArea();" class="p-2 rounded-xl border-2 text-center transition ${selectedCarSubtype === c.id ? 'bg-white border-amber-400 shadow-sm' : 'bg-white/70 border-slate-200'}">
              <div class="font-extrabold text-[11px] ${selectedCarSubtype === c.id ? 'text-dopen' : 'text-slate-800'}">${c.title}</div>
              <div class="text-[9px] text-slate-500 mt-0.5">${c.desc}</div>
            </button>
          `).join('')}
        </div>
      </div>
    ` : ''}

    ${st.selectedService === 'kurir_barang' ? `
      <div class="bg-blue-50/60 border border-amber-300 p-2.5 rounded-2xl mb-3 space-y-2">
        <div class="text-[11px] font-extrabold text-dopen">Pilih Armada Angkut Barang / Material:</div>
        <div class="grid grid-cols-3 gap-1.5">
          ${cargoOptions.map(cg => `
            <button type="button" onclick="selectedCargoSubtype='${cg.id}'; renderTransportAndCourierArea();" class="p-2 rounded-xl border-2 text-center transition ${selectedCargoSubtype === cg.id ? 'bg-white border-amber-400 shadow-sm' : 'bg-white/70 border-slate-200'}">
              <div class="font-extrabold text-[11px] ${selectedCargoSubtype === cg.id ? 'text-dopen' : 'text-slate-800'}">${cg.title}</div>
              <div class="text-[9px] text-slate-500 mt-0.5">${cg.desc}</div>
            </button>
          `).join('')}
        </div>
        <input id="itemDescInput" type="text" placeholder="Rincian barang / muatan (cth: Pasir 1 ret, Lemari, Dokumen)..." class="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs" />
        <div class="grid grid-cols-2 gap-2">
          <input id="recipientNameInput" type="text" placeholder="Nama Penerima" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs" />
          <input id="recipientPhoneInput" type="tel" placeholder="No. HP Penerima" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs" />
        </div>
      </div>
    ` : ''}

    ${!isRouteReady ? `
      <div class="bg-amber-50/80 backdrop-blur-sm border border-amber-300 rounded-2xl p-3 text-center text-xs font-bold text-amber-900 space-y-2">
        <div>Ketuk titik tujuan pada peta di atas atau ketik nama tujuan untuk melihat tarif & memesan.</div>
        <button type="button" onclick="resetCustomerDraft()" class="px-4 py-1.5 rounded-xl bg-white text-slate-700 border border-slate-300 text-[11px] font-extrabold">Batal / Kembali</button>
      </div>
    ` : `
      <!-- KARTU INFO TARIF SEMI-TRANSPARAN + TOMBOL BATAL PESANAN -->
      <div id="fareSummaryBox" class="bg-blue-50/55 backdrop-blur-md border-2 border-amber-400/80 rounded-2xl p-3.5 mb-3 text-xs shadow-lg">
        <div class="flex justify-between mb-1"><span class="text-slate-600">Total Jarak Rute</span><strong id="distDisplay">${safeMoney(st.distanceKm)} km</strong></div>
        <div class="flex justify-between mb-1"><span class="text-slate-600">Tarif Armada</span><span id="grossFareDisplay">Rp ${adjustedGross.toLocaleString('id-ID')}</span></div>
        ${validStopsCount > 0 ? `<div class="flex justify-between mb-1 ${extraStopFee === 0 ? 'text-dopen font-bold' : 'text-slate-700'}"><span>Singgah (${validStopsCount} titik • ${extraStopFee === 0 ? 'Searah' : 'Memutar'})</span><strong>${extraStopFee === 0 ? 'GRATIS (Rp 0)' : '+ Rp ' + extraStopFee.toLocaleString('id-ID')}</strong></div>` : ''}
        <div class="flex justify-between text-amber-700 font-semibold mb-2"><span>Diskon Promo</span><span id="discountDisplay">- Rp ${discountVal.toLocaleString('id-ID')}</span></div>
        <div class="flex justify-between text-base font-black text-dopen border-t border-blue-200/70 pt-2"><span>Total Bayar</span><span id="finalFareDisplay">Rp ${totalWithStops.toLocaleString('id-ID')}</span></div>
        
        <div class="flex gap-2 mt-2.5"><input id="promoInput" type="text" placeholder="Kode promo..." class="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs uppercase bg-white/90 font-bold" /><button onclick="applyPromoCode()" class="bg-slate-800 text-white text-xs px-3.5 py-2 rounded-xl font-bold">Pakai</button></div>
        <p id="promoMsg" class="hidden"></p>
        ${renderModernPaymentSelector('renderTransportAndCourierArea')}

        <div class="grid grid-cols-3 gap-2 pt-3 mt-1">
          <button type="button" onclick="resetCustomerDraft()" class="col-span-1 bg-white/80 hover:bg-slate-200 text-slate-700 font-extrabold py-3.5 rounded-2xl border border-slate-300 text-xs transition">
            Batal
          </button>
          <button type="button" onclick="submitOrder()" class="col-span-2 bg-dopen hover:bg-blue-700 text-white font-extrabold py-3.5 rounded-2xl border-2 border-amber-400 shadow-lg text-sm transition">
            Pesan Sekarang
          </button>
        </div>
      </div>
    `}
  `;
  syncAddressInputs();
}

// =========================================================================
// 4. UMKM (KARTU INFO TRANSPARAN + TOMBOL BATAL)
// =========================================================================
async function renderDopenUmkmCatalog() {
  const st = window.DOPEN_STATE;
  const area = document.getElementById('serviceDynamicArea');

  if (!selectedMerchant) {
    const categories = ['Semua', 'Sayur & Bumbu', 'Buah Segar', 'Ikan & Lauk', 'Kuliner', 'Fashion', 'Bahan Bangunan', 'Kios & Sembako'];
    const { data: shops } = await window.sb.from('merchants').select('*').eq('is_open', true);
    const { data: allProducts } = await window.sb.from('merchant_products').select('*, merchant:merchants!merchant_id(id, shop_name, is_open)').eq('is_available', true);
    const filteredShops = (shops || []).filter(s => selectedShopCategory === 'Semua' || s.category === selectedShopCategory);
    const searchedProducts = productSearchQuery.trim().length >= 2 ? (allProducts || []).filter(p => p.merchant?.is_open && p.name.toLowerCase().includes(productSearchQuery.toLowerCase())) : [];

    area.innerHTML = `
      <div class="mb-2.5"><input type="text" value="${productSearchQuery}" oninput="productSearchQuery=this.value; renderDopenUmkmCatalog();" placeholder="Cari produk UMKM, fashion, semen, pasir, sayur..." class="w-full px-3.5 py-2.5 bg-slate-50 border-2 border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-amber-500" /></div>
      ${productSearchQuery.trim().length >= 2 ? `<div class="space-y-2 mb-3 max-h-56 overflow-y-auto">${searchedProducts.map(p => `<button onclick="openMerchantShop('${p.merchant.id}')" class="w-full text-left p-2.5 bg-white border-2 border-slate-200 hover:border-amber-400 rounded-xl flex gap-3 items-center text-sm">${p.image_url ? `<img src="${p.image_url}" class="w-14 h-14 rounded-xl object-cover border shrink-0" />` : `<div class="w-14 h-14 rounded-xl bg-slate-100 flex items-center justify-center text-dopen shrink-0">${DOPEN_ICONS.umkm3d}</div>`}<div class="flex-1 min-w-0"><div class="font-bold text-slate-800 truncate">${p.name}</div><div class="text-dopen font-extrabold">Rp ${safeMoney(p.price).toLocaleString('id-ID')} / ${p.unit || 'porsi'}</div>${p.material_type ? `<div class="text-[10px] font-bold ${p.has_delivery_fleet ? 'text-emerald-700' : 'text-amber-700'}">${p.has_delivery_fleet ? '✓ Armada Toko Siap' : '⚠ Butuh Pick Up / Dump Truck'}</div>` : ''}<div class="text-xs text-slate-500">${p.merchant.shop_name}</div></div></button>`).join('') || '<p class="text-xs text-slate-400 text-center py-4">Produk tidak ditemukan.</p>'}</div>` : `
        <div class="flex gap-1.5 overflow-x-auto pb-2 mb-2">${categories.map(c => `<button onclick="selectedShopCategory='${c}'; renderDopenUmkmCatalog();" class="px-3 py-1.5 rounded-full text-xs font-bold shrink-0 border-2 transition ${selectedShopCategory === c ? 'bg-dopen text-white border-amber-400' : 'bg-white text-slate-600 border-slate-200'}">${c}</button>`).join('')}</div>
        <div class="space-y-2 max-h-56 overflow-y-auto">${filteredShops.map(s => `<button onclick="openMerchantShop('${s.id}')" class="w-full text-left p-3.5 bg-white border-2 border-slate-200 hover:border-amber-400 rounded-2xl flex justify-between items-center transition"><div><div class="font-extrabold text-sm text-slate-800">${s.shop_name}</div><div class="text-xs text-amber-600 font-bold">${s.category}</div><div class="text-xs text-slate-500">${s.address}</div></div><span class="text-xs font-extrabold text-dopen bg-blue-50 px-3 py-1.5 rounded-xl border border-amber-300 shrink-0">Buka</span></button>`).join('') || '<p class="text-xs text-slate-400 text-center py-6 bg-slate-50 rounded-xl">Belum ada mitra UMKM di kategori ini.</p>'}</div>
      `}
      <button type="button" onclick="resetCustomerDraft()" class="mt-3 w-full bg-slate-200 text-slate-700 font-extrabold py-2.5 rounded-2xl text-xs">Batal / Kembali</button>
    `;
    return;
  }

  const { data: products } = await window.sb.from('merchant_products').select('*').eq('merchant_id', selectedMerchant.id).eq('is_available', true);
  const foodSubtotal = Object.values(foodCart).reduce((sum, item) => sum + (safeMoney(item.price) * safeMoney(item.qty)), 0);
  const deliveryFee = safeMoney(st.grossFare) || 8000;
  const grandTotal = foodSubtotal + deliveryFee;

  area.innerHTML = `
    <div class="bg-blue-50 border-2 border-amber-300 rounded-2xl p-3 mb-3 flex justify-between items-center">
      <div><div class="font-extrabold text-sm text-dopen">${selectedMerchant.shop_name}</div><div class="text-xs text-slate-600">${selectedMerchant.address}</div></div>
      <button onclick="selectedMerchant=null; renderDopenUmkmCatalog();" class="text-xs bg-white text-slate-700 px-3 py-1.5 rounded-xl border border-slate-200 font-bold">Kembali</button>
    </div>
    <div class="space-y-2.5 mb-3 max-h-52 overflow-y-auto">
      ${(products || []).map(p => {
        const qty = foodCart[p.id]?.qty || 0, unitLabel = p.unit || 'porsi';
        return `<div class="p-2.5 bg-white border border-slate-200 rounded-2xl flex gap-3 items-center text-sm">${p.image_url ? `<img src="${p.image_url}" class="w-16 h-16 rounded-xl object-cover border shrink-0" />` : `<div class="w-16 h-16 rounded-xl bg-slate-100 flex items-center justify-center text-dopen shrink-0">${DOPEN_ICONS.umkm3d}</div>`}<div class="flex-1 min-w-0"><div class="font-bold text-slate-800 truncate">${p.name} ${p.material_type ? `<span class="text-[10px] text-slate-500">(${p.material_type})</span>` : ''}</div><div class="text-dopen font-extrabold">Rp ${safeMoney(p.price).toLocaleString('id-ID')} <span class="text-slate-400 font-normal text-xs">/ ${unitLabel}</span></div>${p.material_type ? `<div class="text-[10px] font-bold ${p.has_delivery_fleet ? 'text-emerald-700' : 'text-amber-700'}">${p.has_delivery_fleet ? '✓ Armada Toko Siap Antar' : '⚠ Butuh Pick Up / Dump Truck'}</div>` : ''}<div class="flex items-center gap-2 mt-1.5">${qty > 0 ? `<button onclick="updateFoodCart('${p.id}', '${p.name.replace(/'/g, "\\'")}', ${p.price}, '${unitLabel}', -1)" class="w-7 h-7 rounded-lg bg-slate-200 font-bold">-</button><span class="font-bold">${qty}</span>` : ''}<button onclick="updateFoodCart('${p.id}', '${p.name.replace(/'/g, "\\'")}', ${p.price}, '${unitLabel}', 1)" class="px-3 h-7 rounded-lg bg-dopen text-white font-bold text-xs border border-amber-400">+ Tambah</button></div></div></div>`;
      }).join('') || '<p class="text-xs text-slate-400 text-center py-4">Belum ada produk.</p>'}
    </div>
    <input id="foodDeliveryAddr" type="text" value="Lokasi Saya (${st.pickupCoords.lat.toFixed(4)}, ${st.pickupCoords.lng.toFixed(4)})" class="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs mb-3" />

    <!-- KARTU INFO SEMI-TRANSPARAN + TOMBOL BATAL -->
    <div class="bg-blue-50/55 backdrop-blur-md border-2 border-amber-400/80 rounded-2xl p-3.5 mb-3 text-xs space-y-1 shadow-lg">
      <div class="flex justify-between"><span class="text-slate-600">Jarak Lapak</span><strong>${safeMoney(st.distanceKm) || 1} km</strong></div>
      <div class="flex justify-between"><span class="text-slate-600">Total Belanja</span><strong>Rp ${foodSubtotal.toLocaleString('id-ID')}</strong></div>
      <div class="flex justify-between"><span class="text-slate-600">Ongkir Dopen</span><strong>Rp ${deliveryFee.toLocaleString('id-ID')}</strong></div>
      <div class="flex justify-between text-base font-black text-dopen border-t border-blue-200/70 pt-1.5"><span>Total Bayar</span><span>Rp ${grandTotal.toLocaleString('id-ID')}</span></div>
      ${renderModernPaymentSelector('renderDopenUmkmCatalog')}
      <div class="grid grid-cols-3 gap-2 pt-2.5">
        <button type="button" onclick="resetCustomerDraft()" class="col-span-1 bg-white/80 hover:bg-slate-200 text-slate-700 font-extrabold py-3.5 rounded-2xl border border-slate-300 text-xs transition">
          Batal
        </button>
        <button type="button" onclick="submitFoodOrder(${foodSubtotal}, ${deliveryFee})" class="col-span-2 bg-dopen text-white font-extrabold py-3.5 rounded-2xl border-2 border-amber-400 text-sm shadow">
          Pesan & Antar
        </button>
      </div>
    </div>
  `;
}

async function openMerchantShop(merchantId) {
  const st = window.DOPEN_STATE;
  const { data: shop } = await window.sb.from('merchants').select('*').eq('id', merchantId).single();
  if (!shop) return;
  selectedMerchant = shop;
  const customerLoc = { ...st.pickupCoords };
  st.pickupCoords = { lat: Number(shop.lat), lng: Number(shop.lng) };
  setDropoffPin(customerLoc.lat, customerLoc.lng);
  await calculateRouteAndFare();
  st.pickupCoords = customerLoc;
  renderDopenUmkmCatalog();
}

function updateFoodCart(id, name, price, unit, delta) {
  if (!foodCart[id]) foodCart[id] = { name, price: safeMoney(price), unit, qty: 0 };
  foodCart[id].qty += delta;
  if (foodCart[id].qty <= 0) delete foodCart[id];
  renderDopenUmkmCatalog();
}

async function submitFoodOrder(foodSubtotal, deliveryFee) {
  const st = window.DOPEN_STATE;
  const itemsList = Object.values(foodCart);
  if (itemsList.length === 0) return alert('Pilih minimal 1 produk!');
  const summaryText = itemsList.map(i => `${i.qty} ${i.unit} ${i.name}`).join(', ');
  const commPct = safeMoney(st.activeZone?.commission_pct || 15);
  const platformFee = Math.round((deliveryFee * commPct) / 100);

  const { data, error } = await window.sb.from('orders').insert([{
    order_code: 'DPN-P' + Date.now().toString().slice(-5), customer_id: st.user.id, merchant_id: selectedMerchant.id,
    zone_id: st.activeZone.id, service_type: 'dopen_food', pickup_address: `${selectedMerchant.shop_name} (${selectedMerchant.address})`,
    pickup_lat: selectedMerchant.lat, pickup_lng: selectedMerchant.lng, dropoff_address: document.getElementById('foodDeliveryAddr').value.trim(),
    dropoff_lat: st.pickupCoords.lat, dropoff_lng: st.pickupCoords.lng, item_description: summaryText, distance_km: safeMoney(st.distanceKm) || 1,
    food_subtotal: foodSubtotal, gross_fare: deliveryFee, final_fare: foodSubtotal + deliveryFee, platform_fee: platformFee,
    driver_net_income: deliveryFee - platformFee, payment_method: selectedPaymentMethod, payment_status: 'unpaid', status: 'searching'
  }]).select().single();

  if (error) alert('Gagal: ' + error.message);
  else { st.activeOrder = data; renderCustomerActiveOrder(); }
}

function togglePraiseStatus(status) { selectedPraiseStatus = status; selectedBadges = []; renderCustomerActiveOrder(); }
function toggleBadgeTag(tag) {
  if (selectedBadges.includes(tag)) selectedBadges = selectedBadges.filter(t => t !== tag);
  else selectedBadges.push(tag);
  renderCustomerActiveOrder();
}

async function renderCustomerActiveOrder() {
  const st = window.DOPEN_STATE;
  const o = st.activeOrder;
  if (!o) return renderCustomerForm();

  const compPct = safeMoney(st.activeZone?.cancel_compensation_pct ?? 40);
  const estCompensation = (o.driver_id && (o.status === 'accepted' || o.status === 'arrived_pickup')) ? Math.min(15000, Math.round((safeMoney(o.gross_fare) * compPct) / 100)) : 0;

  let driverCardHtml = '';
  if (o.driver_id) {
    const { data: drv } = await window.sb.from('profiles').select('full_name, total_trips, avg_rating').eq('id', o.driver_id).single();
    const { data: loc } = await window.sb.from('driver_locations').select('plate_number, vehicle_brand').eq('driver_id', o.driver_id).single();
    if (drv) {
      const tier = getDriverTierBadge(drv.total_trips, drv.avg_rating);
      driverCardHtml = `<div class="bg-white/90 border-2 border-amber-300 rounded-xl p-3 mt-2.5 flex justify-between items-center"><div><div class="font-extrabold text-sm text-slate-800">${drv.full_name}</div><div class="text-xs text-dopen font-bold">${DOPEN_ICONS.shield} ${tier.tierName} • ${tier.pct}%</div></div><div class="text-right"><div class="text-sm font-black text-slate-800">${loc?.plate_number || '-'}</div><div class="text-xs text-slate-500">${loc?.vehicle_brand || 'Mitra Dopen'}</div></div></div>`;
    }
  }

  const isGalon = o.service_type === 'isi_galon';
  const labels = { searching: 'Mencari Mitra terdekat...', accepted: isGalon ? 'Mitra menjemput galon kosong...' : 'Mitra menuju titik jemput...', arrived_pickup: isGalon ? 'Galon dijemput, menuju depot...' : 'Mitra tiba di lokasi!', on_trip: isGalon ? 'Galon terisi, diantar kembali...' : 'Dalam perjalanan ke tujuan...', completed: 'Pengantaran Selesai!', disputed: 'Dalam Penanganan Posko' };
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=190x190&color=1264D8&bgcolor=FFFFFF&data=${encodeURIComponent(`DOPENPAY|${o.id}|${o.order_code}|${safeMoney(o.final_fare)}`)}`;
  const shareText = encodeURIComponent(`Pantau perjalanan Dopen (${o.order_code}): https://maps.google.com/?q=${o.dropoff_lat},${o.dropoff_lng}`);
  const praiseTags = selectedPraiseStatus === 'puas' ? ['Tepat Waktu', 'Berkendara Aman', 'Ramah & Sopan', 'Barang Utuh'] : ['Terlambat Jemput', 'Rute Kurang Tepat', 'Kurang Ramah', 'Barang Kurang Sesuai'];
  const canCustomerCancel = o.status === 'searching' || o.status === 'accepted';
  const cancelReasons = ['Salah titik jemput / tujuan', 'Perubahan rencana perjalanan', 'Menunggu terlalu lama', 'Driver meminta dibatalkan'];

  document.getElementById('rolePanel').innerHTML = `
    ${renderEmbeddedUserStrip()}
    <div class="bg-blue-50/75 backdrop-blur-md border-2 border-amber-400 rounded-2xl p-4 mb-3 shadow-md">
      <div class="flex justify-between items-center mb-1"><span class="text-xs font-black text-dopen">${o.order_code}</span><span class="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-dopen text-white border border-amber-400 uppercase">${(o.vehicle_subtype || o.service_type).replace('_', ' ')}</span></div>
      <p class="text-base font-extrabold text-slate-800 mb-2">${labels[o.status] || o.status}</p>
      <div class="text-xs text-slate-600 space-y-1 border-t border-blue-200 pt-2">
        <div><strong>Asal:</strong> ${o.pickup_address}</div>
        ${o.stops_info ? `<div class="text-amber-800 font-bold"><strong>Singgah:</strong> ${o.stops_info}</div>` : ''}
        <div><strong>Tujuan:</strong> ${o.dropoff_address}</div>
        ${o.recipient_name ? `<div class="text-dopen font-bold"><strong>Penumpang/Penerima:</strong> ${o.recipient_name} (${o.recipient_phone || '-'})</div>` : ''}
        <div class="flex justify-between items-center pt-1.5"><span class="text-sm"><strong>Total:</strong> <strong class="text-dopen">Rp ${safeMoney(o.final_fare).toLocaleString('id-ID')}</strong></span><span class="px-2.5 py-0.5 rounded text-xs font-extrabold ${o.payment_status === 'paid' ? 'bg-dopen text-white' : 'bg-white text-slate-700 border border-slate-300'}">${o.payment_status === 'paid' ? 'LUNAS' : 'BELUM BAYAR'}</span></div>
      </div>
      ${driverCardHtml}
      ${o.status !== 'completed' && o.status !== 'cancelled' ? `<div class="grid grid-cols-2 gap-2 mt-3 pt-2.5 border-t border-blue-200"><a href="https://wa.me/?text=${shareText}" target="_blank" class="text-center bg-white text-dopen border border-amber-400 py-2.5 rounded-xl text-xs font-extrabold">${DOPEN_ICONS.share} Bagikan Rute</a><button onclick="triggerCustomerSOS('${o.id}')" class="bg-slate-800 text-white py-2.5 rounded-xl text-xs font-extrabold">${DOPEN_ICONS.shield} ${o.sos_alert ? 'SOS TERKIRIM' : 'Darurat SOS'}</button></div>` : ''}
    </div>
    ${o.payment_status !== 'paid' && o.status !== 'cancelled' && (o.payment_method === 'wallet_qr' || o.payment_method === 'wallet_qr_request' || o.driver_id) ? `<div class="bg-white/90 backdrop-blur-md border-2 border-amber-400 rounded-2xl p-4 mb-3 text-center shadow"><div class="text-xs font-black text-dopen uppercase mb-1">${DOPEN_ICONS.qris} Bayar Pakai Saldo (Dopen Pay QR)</div><img src="${qrImageUrl}" class="w-40 h-40 mx-auto border-2 border-blue-100 rounded-2xl p-1.5 my-2" /><button onclick="approveCustomerWalletQrPay('${o.id}')" class="w-full bg-dopen text-white font-extrabold py-3 rounded-xl text-xs border border-amber-400 shadow">Setujui Potong Saldo (Rp ${safeMoney(o.final_fare).toLocaleString('id-ID')})</button></div>` : ''}
    ${o.proof_photo_url ? `<div class="bg-white border border-slate-200 rounded-2xl p-3 mb-3 text-center"><div class="text-xs font-bold text-dopen mb-1.5">Bukti Serah-Terima</div><img src="${o.proof_photo_url}" class="w-full max-h-48 object-cover rounded-xl border" /></div>` : ''}
    ${canCustomerCancel && !showCancelModal ? `<button onclick="showCancelModal=true; renderCustomerActiveOrder();" class="w-full bg-slate-200 hover:bg-slate-300 text-slate-800 font-extrabold py-3 rounded-2xl text-sm">Batalkan Pesanan</button>` : ''}
    ${canCustomerCancel && showCancelModal ? `
      <div class="bg-white/95 backdrop-blur-md border-2 border-slate-300 rounded-2xl p-4 space-y-2.5 text-sm shadow-lg">
        <div class="font-extrabold text-slate-800">Pilih Alasan Pembatalan:</div>
        <div class="space-y-1.5">
          ${cancelReasons.map((r, i) => `
            <label class="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer">
              <input type="radio" name="cancelReasonRadio" value="${r}" ${i === 0 ? 'checked' : ''} class="accent-blue-600" />
              <span>${r}</span>
            </label>
          `).join('')}
        </div>
        <input id="cancelReasonNote" type="text" placeholder="Keterangan tambahan..." class="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs" />
        ${estCompensation > 0 ? `<div class="bg-amber-50 border border-amber-300 rounded-xl p-2.5 text-xs text-amber-900">Kompensasi bensin mitra sebesar <strong>Rp ${estCompensation.toLocaleString('id-ID')}</strong> otomatis diberikan ke mitra.</div>` : ''}
        <div class="grid grid-cols-2 gap-2"><button onclick="showCancelModal=false; renderCustomerActiveOrder();" class="bg-slate-100 text-slate-700 font-bold py-2.5 rounded-xl text-xs">Batal</button><button id="btnConfirmCancel" onclick="confirmCustomerCancel(${estCompensation})" class="bg-slate-900 text-white font-extrabold py-2.5 rounded-xl text-xs">Ya, Batalkan</button></div>
      </div>
    ` : ''}
    ${o.status === 'completed' ? `<div class="bg-white border-2 border-amber-300 rounded-2xl p-4 text-sm space-y-3"><div class="font-extrabold text-slate-800">Apresiasi Pelayanan Mitra:</div><div class="grid grid-cols-2 gap-2"><button onclick="togglePraiseStatus('puas')" class="py-2.5 rounded-xl font-extrabold border-2 ${selectedPraiseStatus === 'puas' ? 'bg-dopen text-white border-amber-400' : 'bg-white text-slate-600 border-slate-200'}">${DOPEN_ICONS.thumbUp} Puas</button><button onclick="togglePraiseStatus('kendala')" class="py-2.5 rounded-xl font-extrabold border-2 ${selectedPraiseStatus === 'kendala' ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-200'}">${DOPEN_ICONS.thumbDown} Kendala</button></div><div class="flex flex-wrap gap-1.5">${praiseTags.map(tag => `<button onclick="toggleBadgeTag('${tag}')" class="px-3 py-1.5 rounded-full text-xs font-bold border-2 ${selectedBadges.includes(tag) ? 'bg-blue-50 text-dopen border-amber-400' : 'bg-slate-50 text-slate-600 border-slate-200'}">${selectedBadges.includes(tag) ? '✓ ' : '+ '}${tag}</button>`).join('')}</div><input id="praiseComment" type="text" placeholder="Catatan..." class="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm" /><button onclick="submitPraiseAndFinish()" class="w-full bg-dopen text-white font-extrabold py-3.5 rounded-2xl border-2 border-amber-400 shadow">Selesai</button></div>` : ''}
    ${o.status === 'disputed' ? `<button onclick="finishReview()" class="w-full bg-dopen text-white font-extrabold py-3 rounded-xl text-sm">Kembali ke Beranda</button>` : ''}
  `;
}

async function confirmCustomerCancel(compensationAmount) {
  const st = window.DOPEN_STATE, o = st.activeOrder;
  if (!o) return;
  const { data: freshOrder } = await window.sb.from('orders').select('*').eq('id', o.id).single();
  const targetOrder = freshOrder || o;
  const checkedRadio = document.querySelector('input[name="cancelReasonRadio"]:checked');
  const reasonMain = checkedRadio ? checkedRadio.value : 'Dibatalkan pelanggan';
  const reasonNote = document.getElementById('cancelReasonNote')?.value.trim();
  const fullReason = reasonNote ? `${reasonMain} (${reasonNote})` : reasonMain;
  const compPct = safeMoney(st.activeZone?.cancel_compensation_pct ?? 40);
  const calcComp = Math.min(15000, Math.round((safeMoney(targetOrder.gross_fare) * compPct) / 100));
  const finalComp = (reasonMain !== 'Driver meminta dibatalkan' && targetOrder.driver_id && (targetOrder.status === 'accepted' || targetOrder.status === 'arrived_pickup')) ? Math.max(safeMoney(compensationAmount), calcComp) : 0;

  await window.sb.from('orders').update({ status: 'cancelled', cancel_reason: fullReason, cancel_compensation: finalComp }).eq('id', targetOrder.id);
  if (targetOrder.driver_id && finalComp > 0) await window.sb.rpc('grant_cancel_compensation', { p_order_id: targetOrder.id, p_driver_id: targetOrder.driver_id, p_amount: finalComp });

  showCancelModal = false; st.activeOrder = null; isServiceExpanded = false; alert('Pesanan dibatalkan.'); renderCustomerForm();
}

async function submitPraiseAndFinish() {
  const st = window.DOPEN_STATE, o = st.activeOrder;
  const commentText = document.getElementById('praiseComment')?.value.trim() || '';
  if (selectedPraiseStatus === 'kendala' && selectedBadges.length === 0 && !commentText) return alert('Pilih minimal 1 poin kendala.');
  if (o?.driver_id) {
    await window.sb.from('reviews').insert([{ order_id: o.id, reviewer_id: st.user.id, target_id: o.driver_id, rating: selectedPraiseStatus === 'puas' ? 5 : 2, comment: `[${selectedPraiseStatus.toUpperCase()}] ${selectedBadges.join(', ')}${commentText ? ' — ' + commentText : ''}` }]);
  }
  selectedPraiseStatus = 'puas'; selectedBadges = []; await finishReview();
}

async function triggerCustomerSOS(orderId) {
  if (!confirm('Kirim sinyal darurat SOS?')) return;
  const { data } = await window.sb.from('orders').update({ sos_alert: true }).eq('id', orderId).select().single();
  if (data) { window.DOPEN_STATE.activeOrder = data; alert('Sinyal SOS terkirim!'); renderCustomerActiveOrder(); }
}

async function finishReview() {
  resetCustomerDraft();
}

async function applyPromoCode() {
  const st = window.DOPEN_STATE, code = document.getElementById('promoInput').value.trim().toUpperCase(), promoMsg = document.getElementById('promoMsg');
  if (!code) return;
  const { data: promo, error } = await window.sb.from('promos').select('*').eq('code', code).eq('is_active', true).single();
  if (error || !promo) { promoMsg.innerText = 'Kode promo tidak valid.'; promoMsg.className = 'text-xs text-slate-500 mt-1'; st.discount = 0; st.promoId = null; }
  else {
    st.discount = promo.discount_type === 'fixed' ? safeMoney(promo.discount_value) : Math.min(safeMoney(promo.max_discount), (safeMoney(st.grossFare) * safeMoney(promo.discount_value)) / 100);
    st.promoId = promo.id; promoMsg.innerText = `Hemat Rp ${safeMoney(st.discount).toLocaleString('id-ID')}!`; promoMsg.className = 'text-xs text-dopen font-bold mt-1';
  }
  recalculateFare();
  renderTransportAndCourierArea();
}

async function submitOrder() {
  const st = window.DOPEN_STATE;
  if (!st.dropoffCoords || safeMoney(st.distanceKm) <= 0) return alert('Tentukan titik tujuan!');
  const validStops = extraStops.map(s => s.address.trim()).filter(Boolean);
  const extraStopFee = (validStops.length > 0 && safeMoney(st.detourKm) > 0.5) ? (validStops.length * 2500) : 0;

  const mult = getFleetFareMultiplier();
  const adjustedGross = Math.round((safeMoney(st.grossFare) * mult) / 500) * 500;
  const totalGross = adjustedGross + extraStopFee;
  const totalFinal = Math.max(0, adjustedGross - safeMoney(st.discount)) + extraStopFee;

  const commPct = safeMoney(st.activeZone?.commission_pct || 15);
  const platformFee = Math.round((totalGross * commPct) / 100);

  const chosenSubtype = st.selectedService === 'mobil'
    ? selectedCarSubtype
    : (st.selectedService === 'kurir_barang' ? selectedCargoSubtype : 'motor_standar');

  const passengerName = isOrderForOther
    ? (document.getElementById('passengerNameInput')?.value.trim() || '')
    : (document.getElementById('recipientNameInput')?.value.trim() || '');
  const passengerPhone = isOrderForOther
    ? (document.getElementById('passengerPhoneInput')?.value.trim() || '')
    : (document.getElementById('recipientPhoneInput')?.value.trim() || '');

  const { data, error } = await window.sb.from('orders').insert([{
    order_code: 'DPN-' + Date.now().toString().slice(-6), customer_id: st.user.id, zone_id: st.activeZone.id, service_type: st.selectedService,
    vehicle_subtype: chosenSubtype,
    pickup_address: document.getElementById('pickupText').value.trim() || 'Titik Jemput', pickup_lat: st.pickupCoords.lat, pickup_lng: st.pickupCoords.lng,
    dropoff_address: document.getElementById('dropoffText').value.trim() || 'Titik Tujuan', dropoff_lat: st.dropoffCoords.lat, dropoff_lng: st.dropoffCoords.lng,
    stops_info: validStops.length > 0 ? `${validStops.join(' → ')} (${extraStopFee === 0 ? 'Searah' : 'Memutar'})` : null, stops_count: validStops.length,
    item_description: st.selectedService === 'kurir_barang' ? (document.getElementById('itemDescInput')?.value || '') : (isOrderForOther ? `Jemput Tamu: ${passengerName}` : null),
    recipient_name: passengerName || null,
    recipient_phone: passengerPhone || null,
    distance_km: safeMoney(st.distanceKm), gross_fare: totalGross, promo_id: st.promoId, discount_amount: safeMoney(st.discount), final_fare: totalFinal,
    platform_fee: platformFee, driver_net_income: totalGross - platformFee, payment_method: selectedPaymentMethod,
    payment_status: 'unpaid', status: 'searching'
  }]).select().single();

  if (error) alert('Gagal pesan: ' + error.message);
  else { st.activeOrder = data; renderCustomerActiveOrder(); }
}
