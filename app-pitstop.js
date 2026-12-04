// app-pitstop.js - Dopen Pitstop Pro (Dashboard HP Kepala Bengkel, Scan QR Dinamis, Kamera Live Auto-Watermark, Geofencing, Inventarisasi Stok & Odometer Pintar Driver)
let pitstopVerifiedDriver = null;
let pitstopVerifiedCode = '';
let pitstopCartMap = {}; // { inventoryId: qty }
let pitstopWatermarkedPhoto = null;
let pitstopCaptureCoords = null;
let pitstopZoneInventory = [];
let pitstopQrScannerInstance = null;
let driverPitstopQrTimer = null;

function fmtPitRp(val) {
  return 'Rp ' + (Number(val) || 0).toLocaleString('id-ID');
}

function escPitAttr(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function calcPitDistanceMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (Number(deg) * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function getPitstopGpsOnce() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 10000 }
    );
  });
}

// =========================================================================
// 1. MESIN KAMERA LIVE + AUTO-WATERMARK PERMANEN (ANTI-FOTO GALERI / FIKTIF)
// =========================================================================
function burnPitstopWatermark(file, meta) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca foto kamera.'));
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak valid.'));
      img.onload = () => {
        const maxW = 820;
        const scale = img.width > maxW ? (maxW / img.width) : 1;
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);

        // Bar Watermark Audit Navy-Gold di bagian bawah foto
        const barH = Math.max(96, Math.round(h * 0.19));
        ctx.fillStyle = 'rgba(4, 24, 59, 0.86)';
        ctx.fillRect(0, h - barH, w, barH);

        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(0, h - barH, w, 4);

        const padX = Math.max(14, Math.round(w * 0.025));
        const baseY = h - barH + Math.round(barH * 0.27);
        const stepY = Math.round(barH * 0.21);
        const fTitle = Math.max(13, Math.round(w * 0.022));
        const fBody = Math.max(11, Math.round(w * 0.018));

        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FCD34D';
        ctx.font = `900 ${fTitle}px Arial, sans-serif`;
        ctx.fillText(`DOPEN PITSTOP VALIDATION • ${(meta.zoneName || 'POSKO').toUpperCase()}`, padX, baseY);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 ${fBody}px Arial, sans-serif`;
        ctx.fillText(`${meta.timestampText}  |  GPS: ${meta.gpsText}`, padX, baseY + stepY);

        ctx.fillStyle = '#FDE68A';
        ctx.font = `900 ${fBody}px Arial, sans-serif`;
        ctx.fillText(`ARMADA: ${meta.plate} (${meta.driverName})  •  TOTAL: ${meta.totalText}`, padX, baseY + stepY * 2);

        ctx.fillStyle = '#BFDBFE';
        ctx.font = `700 ${Math.max(10, fBody - 1)}px Arial, sans-serif`;
        ctx.fillText(`PIC BENGKEL: ${meta.picName}  •  KODE DRIVER: ${meta.code}  •  ONGKOS KERJA Rp 0`, padX, baseY + stepY * 3);

        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

// =========================================================================
// 2. DASHBOARD HP KHUSUS KEPALA BENGKEL (TAB 1: SERVIS & SCAN QR)
// =========================================================================
function stopPitstopQrScanner() {
  if (pitstopQrScannerInstance) {
    try {
      pitstopQrScannerInstance.stop().catch(() => {});
      pitstopQrScannerInstance.clear();
    } catch (e) {}
    pitstopQrScannerInstance = null;
  }
  document.getElementById('pitQrScannerBox')?.classList.add('hidden');
}

async function startPitstopQrScanner() {
  const box = document.getElementById('pitQrScannerBox');
  if (!box) return;
  if (typeof Html5Qrcode === 'undefined') {
    return showDopenToast('Scanner kamera belum termuat. Silakan ketik 6 digit kode di bawah QR Driver.', 'error');
  }
  box.classList.remove('hidden');
  stopPitstopQrScanner();
  box.classList.remove('hidden');

  try {
    pitstopQrScannerInstance = new Html5Qrcode('pitQrReaderArea');
    await pitstopQrScannerInstance.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: { width: 220, height: 220 } },
      async (decodedText) => {
        stopPitstopQrScanner();
        // Format QR: DOPENPITSTOP|driver_id|6digit_code
        if (decodedText && decodedText.startsWith('DOPENPITSTOP|')) {
          const parts = decodedText.split('|');
          await verifyPitstopDriverCode(parts[2] || '', parts[1] || null);
        } else {
          await verifyPitstopDriverCode(decodedText, null);
        }
      },
      () => {}
    );
  } catch (err) {
    stopPitstopQrScanner();
    showDopenAlert('Kamera Tidak Dapat Dibuka', 'Izinkan akses kamera pada browser atau ketik langsung 6 digit kode konfirmasi dari layar HP Driver.');
  }
}

async function verifyPitstopDriverCode(rawCode = null, driverId = null) {
  const code = String(rawCode ?? document.getElementById('pitManualCodeInput')?.value ?? '').replace(/\s+/g, '');
  if (code.length !== 6) {
    return showDopenToast('Masukkan tepat 6 digit kode konfirmasi dari HP Driver!', 'error');
  }

  if (typeof setDopenLoading === 'function') setDopenLoading(true);
  try {
    const { data, error } = await window.sb.rpc('verify_driver_for_pitstop', {
      p_code: code,
      p_driver_id: driverId || null
    });

    if (error) return showDopenAlert('Gagal Validasi', error.message);
    if (!data?.ok) return showDopenAlert('Validasi Gagal', data?.error || 'Kode tidak valid.');

    pitstopVerifiedDriver = data;
    pitstopVerifiedCode = code;
    pitstopCartMap = {};
    pitstopWatermarkedPhoto = null;
    pitstopCaptureCoords = null;
    showDopenToast(`Driver ${data.full_name} (${data.plate_number}) terverifikasi!`);
    renderPitstopHeadHome();
  } finally {
    if (typeof setDopenLoading === 'function') setDopenLoading(false);
  }
}

function resetPitstopServiceSession() {
  stopPitstopQrScanner();
  pitstopVerifiedDriver = null;
  pitstopVerifiedCode = '';
  pitstopCartMap = {};
  pitstopWatermarkedPhoto = null;
  pitstopCaptureCoords = null;
  renderPitstopHeadHome();
}

function updatePitstopCartQty(invId, delta) {
  const item = pitstopZoneInventory.find((x) => x.id === invId);
  if (!item) return;
  const cur = pitstopCartMap[invId] || 0;
  const next = Math.max(0, Math.min(Number(item.stock_qty) || 0, cur + delta));
  if (next === 0) delete pitstopCartMap[invId];
  else pitstopCartMap[invId] = next;
  pitstopWatermarkedPhoto = null; // Wajib jepret ulang jika nominal berubah agar watermark akurat
  renderPitstopHeadHome();
}

function computePitstopCartTotal() {
  let total = 0;
  const selected = [];
  Object.entries(pitstopCartMap).forEach(([invId, qty]) => {
    const item = pitstopZoneInventory.find((x) => x.id === invId);
    if (item && qty > 0) {
      const sub = Number(item.sell_price) * qty;
      total += sub;
      selected.push({ inventory_id: invId, item_name: item.item_name, qty, unit_price: Number(item.sell_price), subtotal: sub });
    }
  });
  return { total, selected };
}

async function handlePitstopCameraCapture(inputEl) {
  const file = inputEl?.files?.[0];
  if (!file || !pitstopVerifiedDriver) return;

  const { total } = computePitstopCartTotal();
  if (total <= 0) {
    inputEl.value = '';
    return showDopenToast('Pilih suku cadang terlebih dahulu sebelum mengambil foto validasi!', 'error');
  }

  const st = window.DOPEN_STATE;
  const zone = st.activeZone || {};
  const lbl = document.getElementById('pitCamStatusLbl');
  if (lbl) lbl.innerText = 'Memverifikasi GPS & membakar watermark...';

  try {
    const gps = await getPitstopGpsOnce();
    pitstopCaptureCoords = gps;

    // Cek Geofencing Posko Bengkel jika koordinat bengkel sudah ditetapkan Pusat
    if (Number(zone.pitstop_lat) && Number(zone.pitstop_lng)) {
      if (!gps) {
        return showDopenAlert('GPS Wajib Aktif', 'Aktifkan izin lokasi (GPS) di HP Anda agar sistem dapat memverifikasi bahwa Anda berada di area Posko Dopen Pitstop.');
      }
      const distM = calcPitDistanceMeters(gps.lat, gps.lng, Number(zone.pitstop_lat), Number(zone.pitstop_lng));
      const maxM = Number(zone.pitstop_geofence_meters) || 150;
      if (distM > maxM) {
        return showDopenAlert(
          'Di Luar Radius Posko Bengkel!',
          `Posisi GPS Anda berjarak ${distM} meter dari ${zone.pitstop_name || 'Posko Dopen Pitstop'} (batas maksimal ${maxM} meter). Pengambilan foto validasi hanya diizinkan di area bengkel.`
        );
      }
    }

    const nowStr = new Date().toLocaleString('id-ID', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    }) + ' WITA';
    const gpsStr = gps ? `${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)}` : 'GPS Posko';

    pitstopWatermarkedPhoto = await burnPitstopWatermark(file, {
      zoneName: zone.zone_name || 'DOPEN',
      timestampText: nowStr,
      gpsText: gpsStr,
      plate: pitstopVerifiedDriver.plate_number || '-',
      driverName: pitstopVerifiedDriver.full_name || 'Driver',
      totalText: fmtPitRp(total),
      picName: st.profile?.full_name || 'Kepala Bengkel',
      code: pitstopVerifiedCode
    });

    showDopenToast('Foto validasi ber-watermark berhasil dibuat!');
    renderPitstopHeadHome();
  } catch (err) {
    showDopenAlert('Gagal Memproses Foto', err.message || 'Coba ambil ulang foto.');
  }
}

async function submitPitstopCheckout() {
  const st = window.DOPEN_STATE;
  if (!pitstopVerifiedDriver) return;

  const { total, selected } = computePitstopCartTotal();
  if (selected.length === 0) return showDopenToast('Pilih minimal 1 suku cadang!', 'error');
  if (!pitstopWatermarkedPhoto) return showDopenToast('Wajib ambil foto kamera live ber-watermark terlebih dahulu!', 'error');

  const payMode = document.getElementById('pitHeadPayMode')?.value || 'cash';
  const dpPaid = Number(document.getElementById('pitHeadDpPaid')?.value) || 0;
  const deductPerTrip = Number(document.getElementById('pitHeadDeduct')?.value) || 3000;
  const tenorDays = Number(document.getElementById('pitHeadTenor')?.value) || 14;
  const notes = document.getElementById('pitHeadNotes')?.value.trim() || null;
  const btn = document.getElementById('btnFinishPitCheckout');

  const ok = await showDopenConfirm(
    'Konfirmasi Selesai Servis?',
    `Driver ${pitstopVerifiedDriver.full_name} (${pitstopVerifiedDriver.plate_number}) • Total suku cadang ${fmtPitRp(total)} (Ongkos kerja Rp 0). Stok bengkel otomatis terpotong.`,
    'Ya, Simpan & Potong Stok',
    'Periksa Lagi'
  );
  if (!ok) return;

  if (btn) { btn.disabled = true; btn.innerText = 'Memproses transaksi...'; }
  try {
    const zoneId = st.profile?.assigned_zone_id || st.activeZone?.id || null;
    const payloadItems = selected.map((x) => ({ inventory_id: x.inventory_id, qty: x.qty }));

    const { data, error } = await window.sb.rpc('complete_pitstop_checkout', {
      p_driver_id: pitstopVerifiedDriver.driver_id,
      p_auth_code: pitstopVerifiedCode,
      p_zone_id: zoneId,
      p_items: payloadItems,
      p_pay_mode: payMode,
      p_dp_paid: dpPaid,
      p_deduct_per_trip: deductPerTrip,
      p_tenor_days: tenorDays,
      p_photo_url: pitstopWatermarkedPhoto,
      p_lat: pitstopCaptureCoords?.lat || null,
      p_lng: pitstopCaptureCoords?.lng || null,
      p_notes: notes
    });

    if (error) return showDopenAlert('Gagal Checkout Servis', error.message);
    if (!data?.ok) return showDopenAlert('Transaksi Ditolak Sistem', data?.error || 'Terjadi kesalahan.');

    await showDopenAlert(
      'Servis Berhasil & Stok Terpotong!',
      `Rincian: ${data.item_summary} • Total ${fmtPitRp(data.total_price)}${Number(data.remaining) > 0 ? ` • Sisa cicilan ${fmtPitRp(data.remaining)} akan terpotong otomatis per trip.` : ' • Status LUNAS.'}`
    );
    resetPitstopServiceSession();
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = '✓ Selesaikan Servis & Potong Stok'; }
  }
}

async function renderPitstopHeadHome() {
  if (typeof toggleCustomerMapPicker === 'function') toggleCustomerMapPicker(false);
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');
  if (!panel) return;

  const zoneId = st.profile?.assigned_zone_id || st.activeZone?.id;
  const zoneName = st.activeZone?.zone_name || 'Posko Cabang';
  const pitName = st.activeZone?.pitstop_name || `Dopen Pitstop ${zoneName}`;

  if (typeof setDopenLoading === 'function') setDopenLoading(true);
  try {
    const { data: inv } = await window.sb
      .from('pitstop_inventory')
      .select('id, sku_code, item_name, category, unit, sell_price, stock_qty, min_stock_alert, is_oil_service')
      .eq('zone_id', zoneId)
      .eq('is_active', true)
      .order('category', { ascending: true })
      .order('item_name', { ascending: true });

    pitstopZoneInventory = inv || [];
    const { total, selected } = computePitstopCartTotal();
    const d = pitstopVerifiedDriver;

    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}

      <div class="bg-gradient-to-br from-[#04183B] via-[#0B3E8C] to-[#1264D8] text-white rounded-3xl p-4 mb-4 border-2 border-amber-400 shadow-lg animate-dopen-card">
        <div class="flex justify-between items-center gap-2">
          <div>
            <span class="px-2 py-0.5 rounded-full bg-amber-400 text-slate-900 text-[9px] font-black uppercase">🔧 KEPALA BENGKEL • MODE HP</span>
            <h3 class="text-base font-black mt-1">${escPitAttr(pitName)}</h3>
            <div class="text-[10px] text-blue-200">Ongkos Kerja Rp 0 (Gratis Anggota) • Harga Suku Cadang Terkunci Pusat</div>
          </div>
          ${d ? `<button onclick="resetPitstopServiceSession()" class="px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white font-black text-[10px] border border-white/30 shrink-0">✕ Batal</button>` : ''}
        </div>
      </div>

      ${!d ? `
        <!-- TAHAP 1: SCAN QR DINAMIS DRIVER ATAU INPUT 6 DIGIT KODE -->
        <div class="bg-white border-2 border-amber-400 rounded-3xl p-4 space-y-3.5 text-xs shadow-sm animate-dopen-card">
          <div class="text-center space-y-1">
            <div class="text-sm font-black text-dopen">Langkah 1: Scan QR Servis dari HP Driver</div>
            <p class="text-[11px] text-slate-500">Minta driver membuka menu <strong>QR Servis Pitstop</strong> di HP-nya. Kode berganti otomatis demi mencegah transaksi fiktif.</p>
          </div>

          <button type="button" onclick="startPitstopQrScanner()" class="w-full bg-dopen hover:bg-blue-700 text-white font-black py-4 rounded-2xl border-2 border-amber-400 shadow-md text-sm transition active:scale-95">
            📷 Buka Kamera Scan QR Driver
          </button>

          <div id="pitQrScannerBox" class="hidden space-y-2 p-2.5 bg-slate-900 rounded-2xl border-2 border-amber-400">
            <div id="pitQrReaderArea" class="w-full rounded-xl overflow-hidden"></div>
            <button type="button" onclick="stopPitstopQrScanner()" class="w-full py-2 rounded-xl bg-red-600 text-white font-bold text-xs">Tutup Kamera Scanner</button>
          </div>

          <div class="relative flex py-1 items-center">
            <div class="flex-grow border-t border-slate-200"></div>
            <span class="shrink mx-2 text-[10px] font-bold text-slate-400 uppercase">Atau Ketik 6 Digit Kode</span>
            <div class="flex-grow border-t border-slate-200"></div>
          </div>

          <div class="flex gap-2">
            <input id="pitManualCodeInput" type="text" inputmode="numeric" maxlength="6" placeholder="6 digit kode dari HP Driver..." class="dopen-input flex-1 text-center font-mono font-black text-base tracking-[0.25em]" />
            <button type="button" onclick="verifyPitstopDriverCode()" class="px-4 py-2.5 bg-slate-900 text-amber-300 font-black rounded-xl border border-amber-400 shrink-0">Cek</button>
          </div>
        </div>
      ` : `
        <!-- TAHAP 2: KARTU KELAYAKAN DRIVER + PILIH SUKU CADANG + KAMERA WATERMARK -->
        <div class="space-y-3.5 text-xs animate-dopen-card">
          <div class="p-3.5 rounded-3xl border-2 ${d.credit_eligible ? 'bg-emerald-50 border-emerald-400' : 'bg-amber-50 border-amber-400'} shadow-sm space-y-2">
            <div class="flex justify-between items-start gap-2">
              <div class="flex items-center gap-2.5">
                <img src="${d.avatar_url || 'icon-dopen.png?v=2'}" class="w-12 h-12 rounded-2xl object-cover border-2 border-amber-400 bg-white shrink-0" />
                <div>
                  <div class="font-black text-sm text-slate-900">${escPitAttr(d.full_name)}</div>
                  <div class="text-[11px] font-bold text-dopen">${escPitAttr(d.plate_number)} • ${escPitAttr(d.vehicle_brand)}</div>
                  <div class="text-[10px] text-slate-600">${d.total_trips} Trip • ★ ${Number(d.avg_rating || 5).toFixed(1)} • Odometer: <strong>${d.km_since_last_oil} km</strong></div>
                </div>
              </div>
              <span class="px-2.5 py-1 rounded-xl font-black text-[9px] uppercase shrink-0 ${d.credit_eligible ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-slate-900'}">
                ${d.credit_eligible ? '✓ LAYAK CICIL' : 'TUNAI SAJA'}
              </span>
            </div>
            ${d.has_active_loan ? `
              <div class="p-2 rounded-xl bg-red-50 border border-red-200 text-[10px] text-red-700 font-bold">
                ⚠ Masih ada cicilan aktif (${escPitAttr(d.active_loan_summary)} • Sisa ${fmtPitRp(d.active_loan_remaining)}). Transaksi hari ini wajib Lunas Tunai.
              </div>
            ` : ''}
          </div>

          <!-- KATALOG SUKU CADANG TERKUNCI PUSAT -->
          <div class="bg-white border-2 border-slate-200 rounded-3xl p-3.5 space-y-2.5 shadow-sm">
            <div class="flex justify-between items-center">
              <div class="font-black text-dopen">Langkah 2: Pilih Suku Cadang (Ongkos Rp 0)</div>
              <span class="text-[10px] font-bold text-slate-500">${pitstopZoneInventory.length} item</span>
            </div>

            <div class="space-y-2 max-h-60 overflow-y-auto pr-1">
              ${pitstopZoneInventory.map((item) => {
                const qty = pitstopCartMap[item.id] || 0;
                const low = Number(item.stock_qty) <= Number(item.min_stock_alert || 5);
                const out = Number(item.stock_qty) <= 0;
                return `
                  <div class="p-2.5 rounded-2xl border ${qty > 0 ? 'bg-blue-50/70 border-amber-400' : 'bg-slate-50 border-slate-200'} flex justify-between items-center gap-2">
                    <div class="min-w-0">
                      <div class="font-extrabold text-slate-900 truncate">${escPitAttr(item.item_name)} ${item.is_oil_service ? '<span class="px-1 py-0.5 rounded bg-amber-200 text-amber-900 text-[8px] font-black">OLI</span>' : ''}</div>
                      <div class="text-[11px] font-black text-dopen">${fmtPitRp(item.sell_price)} / ${escPitAttr(item.unit)}</div>
                      <div class="text-[10px] font-bold ${out ? 'text-red-600' : (low ? 'text-amber-700' : 'text-slate-500')}">Stok: ${item.stock_qty} ${escPitAttr(item.unit)} ${out ? '(HABIS)' : (low ? '⚠ Menipis' : '')}</div>
                    </div>
                    <div class="flex items-center gap-1.5 shrink-0">
                      ${qty > 0 ? `<button type="button" onclick="updatePitstopCartQty('${item.id}', -1)" class="w-8 h-8 rounded-xl bg-slate-200 font-black text-sm">-</button><span class="w-5 text-center font-black text-sm">${qty}</span>` : ''}
                      <button type="button" ${out ? 'disabled' : `onclick="updatePitstopCartQty('${item.id}', 1)"`} class="px-3 h-8 rounded-xl font-black text-xs ${out ? 'bg-slate-200 text-slate-400' : 'bg-dopen text-white border border-amber-400'}">+ Pilih</button>
                    </div>
                  </div>
                `;
              }).join('') || '<p class="text-center text-slate-400 py-4">Belum ada katalog suku cadang di wilayah ini. Hubungi Super Admin Pusat untuk mengisi stok awal.</p>'}
            </div>
          </div>

          ${selected.length > 0 ? `
            <!-- SKEMA PEMBAYARAN & KAMERA LIVE WATERMARK -->
            <div class="bg-blue-50/80 border-2 border-amber-400 rounded-3xl p-4 space-y-3 shadow-sm">
              <div class="flex justify-between items-center border-b border-blue-200 pb-2">
                <div>
                  <div class="text-[10px] font-bold text-slate-500 uppercase">Total Suku Cadang (Ongkos Kerja Rp 0)</div>
                  <div class="text-lg font-black text-dopen">${fmtPitRp(total)}</div>
                </div>
                <span class="px-2.5 py-1 rounded-xl bg-emerald-100 text-emerald-800 font-black text-[10px]">${selected.length} Item</span>
              </div>

              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label class="text-[10px] font-bold text-slate-600">Metode Bayar</label>
                  <select id="pitHeadPayMode" onchange="document.getElementById('pitHeadCreditBox').classList.toggle('hidden', this.value === 'cash')" class="dopen-input mt-0.5">
                    ${d.credit_eligible ? `<option value="installment">Cicilan Potong / Trip</option>` : ''}
                    <option value="cash" ${!d.credit_eligible ? 'selected' : ''}>Lunas Tunai di Bengkel</option>
                  </select>
                </div>
                <div>
                  <label class="text-[10px] font-bold text-slate-600">DP Dibayar Tunai (Rp)</label>
                  <input id="pitHeadDpPaid" type="number" value="${!d.credit_eligible ? total : (total > 100000 ? Math.round(total * 0.3 / 1000) * 1000 : 0)}" class="dopen-input mt-0.5" />
                </div>
              </div>

              <div id="pitHeadCreditBox" class="${d.credit_eligible ? '' : 'hidden'} grid grid-cols-2 gap-2">
                <div>
                  <label class="text-[10px] font-bold text-slate-600">Potong / Trip (Rp)</label>
                  <input id="pitHeadDeduct" type="number" value="3000" class="dopen-input mt-0.5" />
                </div>
                <div>
                  <label class="text-[10px] font-bold text-slate-600">Tenor (Hari)</label>
                  <input id="pitHeadTenor" type="number" value="14" min="3" max="30" class="dopen-input mt-0.5" />
                </div>
              </div>

              <input id="pitHeadNotes" type="text" placeholder="Catatan mekanik (opsional)..." class="dopen-input" />

              <!-- KAMERA VALIDASI LIVE BER-WATERMARK -->
              <div class="bg-white border-2 border-amber-400 rounded-2xl p-3 space-y-2">
                <div class="font-black text-amber-900">Langkah 3: Foto Kamera Live (Auto-Watermark)</div>
                <p class="text-[10px] text-slate-500">Foto motor (terlihat plat <strong>${escPitAttr(d.plate_number)}</strong>) bersama suku cadang. Waktu, GPS, & harga otomatis dicap permanen.</p>
                ${pitstopWatermarkedPhoto ? `<img src="${pitstopWatermarkedPhoto}" class="w-full rounded-xl border-2 border-emerald-400 shadow" />` : ''}
                <label class="block border-2 border-dashed border-dopen bg-blue-50/50 hover:bg-blue-50 rounded-2xl p-3 text-center cursor-pointer font-black text-dopen transition">
                  📷 <span id="pitCamStatusLbl">${pitstopWatermarkedPhoto ? 'Ambil Ulang Foto Kamera Live' : 'Buka Kamera Live Validasi *'}</span>
                  <input type="file" accept="image/*" capture="environment" onchange="handlePitstopCameraCapture(this)" class="hidden" />
                </label>
              </div>

              <button id="btnFinishPitCheckout" type="button" onclick="submitPitstopCheckout()" class="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black py-3.5 rounded-2xl border-2 border-amber-300 shadow-lg text-sm transition active:scale-95">
                ✓ Selesaikan Servis & Potong Stok
              </button>
            </div>
          ` : ''}
        </div>
      `}
    `;
  } finally {
    if (typeof setDopenLoading === 'function') setDopenLoading(false);
  }
}

// =========================================================================
// 3. DASHBOARD HP KEPALA BENGKEL (TAB 2: INVENTARISASI STOK & MINTA RESTOK)
// =========================================================================
async function renderPitstopHeadStockTab() {
  stopPitstopQrScanner();
  if (typeof toggleCustomerMapPicker === 'function') toggleCustomerMapPicker(false);
  const st = window.DOPEN_STATE;
  const panel = document.getElementById('rolePanel');
  if (!panel) return;

  const zoneId = st.profile?.assigned_zone_id || st.activeZone?.id;
  if (typeof setDopenLoading === 'function') setDopenLoading(true);
  try {
    const [{ data: inv }, { data: logs }] = await Promise.all([
      window.sb.from('pitstop_inventory').select('id, sku_code, item_name, category, unit, sell_price, stock_qty, min_stock_alert, is_oil_service').eq('zone_id', zoneId).eq('is_active', true).order('stock_qty', { ascending: true }),
      window.sb.from('pitstop_stock_logs').select('*, inv:pitstop_inventory!inventory_id(item_name, unit)').eq('zone_id', zoneId).order('created_at', { ascending: false }).limit(25)
    ]);

    const items = inv || [];
    const lowItems = items.filter((x) => Number(x.stock_qty) <= Number(x.min_stock_alert || 5));

    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}

      <div class="bg-gradient-to-r from-[#051E4A] to-[#1264D8] text-white rounded-3xl p-4 mb-4 border-2 border-amber-400 shadow-md animate-dopen-card">
        <div class="text-[10px] font-black uppercase tracking-widest text-amber-300">Inventarisasi Real-Time</div>
        <h3 class="text-lg font-black">Stok Suku Cadang Bengkel</h3>
        <div class="text-[11px] text-blue-200 mt-0.5">Total Jenis Barang: <strong>${items.length}</strong> • Stok Menipis/Habis: <strong class="${lowItems.length > 0 ? 'text-amber-300' : 'text-emerald-300'}">${lowItems.length}</strong></div>
      </div>

      <div class="space-y-2.5 mb-5 animate-dopen-card">
        ${items.map((it) => {
          const out = Number(it.stock_qty) <= 0;
          const low = Number(it.stock_qty) <= Number(it.min_stock_alert || 5);
          return `
            <div class="p-3.5 bg-white border-2 ${out ? 'border-red-400' : (low ? 'border-amber-400' : 'border-slate-200')} rounded-2xl flex justify-between items-center gap-2 text-xs shadow-sm">
              <div class="min-w-0">
                <div class="font-black text-slate-900 truncate">${escPitAttr(it.item_name)}</div>
                <div class="text-[10px] text-slate-500">${escPitAttr(it.category)} • Harga Anggota: <strong class="text-dopen">${fmtPitRp(it.sell_price)}</strong></div>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <div class="text-right">
                  <div class="text-base font-black ${out ? 'text-red-600' : (low ? 'text-amber-700' : 'text-emerald-700')}">${it.stock_qty}</div>
                  <div class="text-[9px] font-bold text-slate-400 uppercase">${escPitAttr(it.unit)}</div>
                </div>
                ${low ? `<button onclick="requestPitstopRestock('${it.id}', '${escPitAttr(it.item_name)}', ${it.stock_qty})" class="px-2.5 py-2 rounded-xl bg-amber-400 text-slate-900 font-black text-[10px] shadow">Minta Restok</button>` : ''}
              </div>
            </div>
          `;
        }).join('') || '<p class="text-xs text-slate-400 text-center py-6 bg-slate-50 rounded-2xl">Belum ada stok barang dari Pusat.</p>'}
      </div>

      <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 space-y-2 text-xs shadow-sm animate-dopen-card">
        <div class="font-black text-slate-800">Kartu Mutasi Stok Terbaru (${(logs || []).length})</div>
        ${(logs || []).map((lg) => `
          <div class="p-2.5 bg-slate-50 rounded-xl flex justify-between items-center gap-2 border border-slate-100">
            <div class="min-w-0">
              <div class="font-bold text-slate-800 truncate">${escPitAttr(lg.inv?.item_name || 'Suku Cadang')} • <span class="text-slate-500 font-normal">${escPitAttr(lg.notes || lg.change_type)}</span></div>
              <div class="text-[10px] text-slate-400">${new Date(lg.created_at).toLocaleString('id-ID')} • Sisa: ${lg.stock_after}</div>
            </div>
            <span class="px-2 py-0.5 rounded-lg font-black text-[10px] shrink-0 ${lg.change_type === 'restock_request' ? 'bg-amber-100 text-amber-900' : (Number(lg.qty_delta) >= 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-dopen')}">
              ${lg.change_type === 'restock_request' ? `REQ +${lg.qty_delta}` : (Number(lg.qty_delta) >= 0 ? `+${lg.qty_delta}` : lg.qty_delta)}
            </span>
          </div>
        `).join('') || '<p class="text-slate-400 text-center py-4">Belum ada pergerakan stok.</p>'}
      </div>
    `;
  } finally {
    if (typeof setDopenLoading === 'function') setDopenLoading(false);
  }
}

async function requestPitstopRestock(invId, itemName, curStock) {
  const st = window.DOPEN_STATE;
  const qtyStr = await showDopenPrompt(`Ajukan Restok (${itemName})`, `Stok tersisa ${curStock}. Ketik jumlah yang diminta dari Pusat (cth: 20)`);
  if (!qtyStr) return;
  const reqQty = Math.max(1, Number(String(qtyStr).replace(/[^\d]/g, '')) || 0);
  if (reqQty <= 0) return;

  const { error } = await window.sb.from('pitstop_stock_logs').insert([{
    inventory_id: invId,
    zone_id: st.profile?.assigned_zone_id || st.activeZone?.id || null,
    change_type: 'restock_request',
    qty_delta: reqQty,
    stock_after: curStock,
    notes: `Permintaan restok +${reqQty} oleh ${st.profile?.full_name || 'Kepala Bengkel'}`,
    actor_id: st.user.id
  }]);

  if (error) return showDopenAlert('Gagal Kirim Permintaan', error.message);
  showDopenToast(`Permintaan restok ${itemName} (+${reqQty}) dikirim ke Pusat!`);
  renderPitstopHeadStockTab();
}

// =========================================================================
// 4. DASHBOARD HP KEPALA BENGKEL (TAB 3: ID CARD DIGITAL & RIWAYAT SERVIS)
// =========================================================================
async function renderPitstopHeadIdCardTab() {
  stopPitstopQrScanner();
  if (typeof toggleCustomerMapPicker === 'function') toggleCustomerMapPicker(false);
  const st = window.DOPEN_STATE;
  const p = st.profile || {};
  const panel = document.getElementById('rolePanel');
  if (!panel) return;

  const zoneId = p.assigned_zone_id || st.activeZone?.id;
  const zoneName = st.activeZone?.zone_name || 'Cabang Dopen';
  const picCode = `PIT-${String(st.user?.id || '').slice(0, 6).toUpperCase()}`;
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&color=051E4A&bgcolor=FFFFFF&data=${encodeURIComponent(`DOPEN-PIC|${picCode}|${p.full_name || ''}|${zoneName}`)}`;

  const { data: logs } = await window.sb
    .from('pitstop_services')
    .select('*, driver:profiles!driver_id(full_name, plate_number)')
    .eq('zone_id', zoneId)
    .order('created_at', { ascending: false })
    .limit(20);

  panel.innerHTML = `
    ${renderEmbeddedUserStrip()}

    <!-- ID CARD DIGITAL RESMI KEPALA BENGKEL -->
    <div class="relative overflow-hidden bg-gradient-to-br from-[#04183B] via-[#0B3E8C] to-[#1264D8] text-white border-2 border-amber-400 rounded-3xl p-5 mb-4 shadow-2xl animate-dopen-card">
      <div class="flex justify-between items-start gap-3">
        <div>
          <span class="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-900 font-black text-[9px] uppercase">ID CARD RESMI • DOPEN PITSTOP</span>
          <h3 class="text-lg font-black mt-2">${escPitAttr(p.full_name || 'Kepala Bengkel')}</h3>
          <div class="text-xs font-bold text-amber-300">Penanggung Jawab Bengkel</div>
          <div class="text-[11px] text-blue-200 mt-1">Wilayah: <strong>${escPitAttr(zoneName)}</strong></div>
          <div class="text-[10px] font-mono text-blue-200 mt-0.5">ID Petugas: <strong>${picCode}</strong></div>
        </div>
        <div class="bg-white p-1.5 rounded-2xl border-2 border-amber-400 shrink-0 shadow">
          <img src="${qrUrl}" alt="QR ID Card" class="w-24 h-24 rounded-lg" />
        </div>
      </div>
      <div class="mt-3 pt-2.5 border-t border-white/15 flex justify-between items-center text-[10px] text-blue-100">
        <span>✓ Wewenang Validasi Kamera & Servis Anggota</span>
        <button onclick="logoutUser()" class="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-red-500 text-white font-bold">Keluar</button>
      </div>
    </div>

    <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 space-y-2.5 text-xs shadow-sm animate-dopen-card">
      <div class="font-black text-slate-800">Riwayat Servis Tervalidasi (${(logs || []).length})</div>
      ${(logs || []).map((s) => `
        <div class="p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-1.5">
          <div class="flex justify-between items-start gap-2">
            <div>
              <div class="font-black text-slate-900">${escPitAttr(s.driver?.full_name || 'Driver')} (${escPitAttr(s.driver?.plate_number || '-')})</div>
              <div class="text-[11px] font-bold text-dopen">${escPitAttr(s.item_summary)}</div>
              <div class="text-[10px] text-slate-400">${new Date(s.created_at).toLocaleString('id-ID')}</div>
            </div>
            <div class="text-right shrink-0">
              <div class="font-black text-slate-900">${fmtPitRp(s.total_price)}</div>
              <span class="px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${s.status === 'paid_off' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}">${s.status === 'paid_off' ? 'LUNAS' : 'CICILAN'}</span>
            </div>
          </div>
          ${s.validation_photo_url ? `<button onclick="showDopenAlert('Foto Validasi Watermark', '<img src=\\'${s.validation_photo_url}\\' class=\\'w-full rounded-xl border\\' />')" class="text-[10px] font-extrabold text-dopen underline">Lihat Foto Validasi Watermark →</button>` : ''}
        </div>
      `).join('') || '<p class="text-slate-400 text-center py-6">Belum ada transaksi servis tercatat.</p>'}
    </div>
  `;
}

// =========================================================================
// 5. WIDGET ODOMETER PINTAR & MODAL QR DINAMIS 60 DETIK (DI LAYAR DRIVER)
// =========================================================================
async function loadDriverOdometerWidget() {
  const box = document.getElementById('driverPitstopOdometerSlot');
  const st = window.DOPEN_STATE;
  if (!box || !st?.activeZone?.pitstop_enabled || !st.user) return;

  const intervalKm = Number(st.activeZone.pitstop_oil_interval_km) || 2000;
  const lastOilAt = st.profile?.last_pitstop_oil_at || '2020-01-01T00:00:00Z';

  const { data: ords } = await window.sb
    .from('orders')
    .select('distance_km')
    .eq('driver_id', st.user.id)
    .eq('status', 'completed')
    .gt('created_at', lastOilAt);

  const kmTotal = Number(((ords || []).reduce((s, o) => s + (Number(o.distance_km) || 0), 0)).toFixed(1));
  const pct = Math.min(100, Math.round((kmTotal / intervalKm) * 100));
  const needOilSoon = kmTotal >= (intervalKm * 0.85);

  box.innerHTML = `
    <div class="bg-white border-2 ${needOilSoon ? 'border-amber-400 bg-amber-50/40' : 'border-blue-200'} rounded-3xl p-3.5 mb-3 text-xs space-y-2 shadow-sm animate-dopen-card">
      <div class="flex justify-between items-center gap-2">
        <div>
          <div class="font-black text-dopen">🔧 ${escPitAttr(st.activeZone.pitstop_name || 'Dopen Pitstop')} • Odometer Pintar</div>
          <div class="text-[10px] text-slate-600">
            ${needOilSoon
              ? `<strong>Waktunya Ganti Oli!</strong> Tempuh ${kmTotal} / ${intervalKm} km • Ongkos kerja GRATIS.`
              : `Jarak sejak ganti oli terakhir: <strong>${kmTotal} / ${intervalKm} km</strong>`}
          </div>
        </div>
        <button type="button" onclick="openDriverPitstopQrModal()" class="px-3 py-2 rounded-xl bg-dopen hover:bg-blue-700 text-white font-black text-[10px] border border-amber-400 shadow shrink-0">
          QR Servis →
        </button>
      </div>
      <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
        <div class="h-full rounded-full ${needOilSoon ? 'bg-gradient-to-r from-amber-500 to-red-500' : 'bg-gradient-to-r from-[#1264D8] to-emerald-500'}" style="width:${pct}%"></div>
      </div>
    </div>
  `;
}

function closeDriverPitstopQrModal() {
  if (driverPitstopQrTimer) { clearInterval(driverPitstopQrTimer); driverPitstopQrTimer = null; }
  document.getElementById('dopenCustomDialog')?.classList.add('hidden');
}

async function openDriverPitstopQrModal() {
  const modal = document.getElementById('dopenCustomDialog');
  const box = document.getElementById('dopenCustomDialogBox');
  if (!modal || !box) return;

  if (driverPitstopQrTimer) clearInterval(driverPitstopQrTimer);
  modal.classList.remove('hidden');
  box.innerHTML = `<div class="py-6 text-center text-xs font-bold text-dopen">Membuat QR Servis Dinamis 60 Detik...</div>`;

  const [{ data: qrRes, error }, { data: history }] = await Promise.all([
    window.sb.rpc('generate_driver_pitstop_qr'),
    window.sb.from('pitstop_services').select('service_date, item_summary, total_price, status, odometer_km_snapshot').eq('driver_id', window.DOPEN_STATE.user.id).order('created_at', { ascending: false }).limit(5)
  ]);

  if (error || !qrRes?.code) {
    box.innerHTML = `<div class="text-xs text-red-600 p-4 text-center">Gagal membuat QR: ${error?.message || 'Coba lagi'}</div><button onclick="closeDriverPitstopQrModal()" class="w-full py-2.5 bg-slate-200 rounded-xl font-bold text-xs">Tutup</button>`;
    return;
  }

  const qrPayload = `DOPENPITSTOP|${qrRes.driver_id}|${qrRes.code}`;
  const qrImg = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&color=051E4A&bgcolor=FFFFFF&data=${encodeURIComponent(qrPayload)}`;
  let secondsLeft = 60;

  box.innerHTML = `
    <div class="text-center space-y-2.5 text-xs">
      <div class="flex justify-between items-center">
        <span class="px-2 py-0.5 rounded bg-dopen text-white font-black text-[9px] uppercase">QR SERVIS DINAMIS</span>
        <span id="drvPitCountdown" class="font-black text-amber-700 text-[11px]">Perbarui: 60 dtk</span>
      </div>
      <div class="bg-white border-2 border-amber-400 rounded-2xl p-2.5 inline-block mx-auto shadow">
        <img src="${qrImg}" alt="QR Servis Pitstop" class="w-44 h-44 mx-auto" />
      </div>
      <div>
        <div class="text-[10px] text-slate-500 font-bold">Kode Konfirmasi Persetujuan Servis (6 Digit):</div>
        <div class="text-2xl font-mono font-black tracking-[0.25em] text-dopen mt-0.5">${qrRes.code}</div>
      </div>
      <p class="text-[10px] text-slate-500 leading-snug">Tunjukkan QR atau kode ini ke Kepala Bengkel Dopen Pitstop. Kode ini adalah persetujuan resmi Anda dan hanya berlaku 1x transaksi.</p>

      ${(history && history.length > 0) ? `
        <div class="text-left bg-slate-50 border border-slate-200 rounded-2xl p-2.5 space-y-1.5 max-h-32 overflow-y-auto">
          <div class="text-[10px] font-black text-slate-700 uppercase">📖 Buku Servis Elektronik (E-Service Book)</div>
          ${history.map((h) => `
            <div class="flex justify-between text-[10px] border-b border-slate-100 pb-1">
              <span class="truncate pr-2 font-semibold text-slate-700">${h.service_date || '-'} • ${escPitAttr(h.item_summary)}</span>
              <strong class="shrink-0 text-dopen">${fmtPitRp(h.total_price)}</strong>
            </div>
          `).join('')}
        </div>
      ` : ''}

      <button type="button" onclick="closeDriverPitstopQrModal()" class="w-full bg-slate-900 text-white font-extrabold py-2.5 rounded-xl text-xs">Tutup</button>
    </div>
  `;

  driverPitstopQrTimer = setInterval(() => {
    secondsLeft -= 1;
    const el = document.getElementById('drvPitCountdown');
    if (el) el.innerText = `Perbarui: ${Math.max(0, secondsLeft)} dtk`;
    if (secondsLeft <= 0) {
      openDriverPitstopQrModal();
    }
  }, 1000);
}

// =========================================================================
// 6. PANEL MASTER KATALOG & INVENTARISASI STOK (KHUSUS SUPER ADMIN PUSAT)
// =========================================================================
async function renderSuperAdminPitstopInventoryBox(containerId) {
  const el = document.getElementById(containerId);
  if (!el || !isSuperAdmin()) return;

  const [{ data: zones }, { data: inv }, { data: reqLogs }] = await Promise.all([
    window.sb.from('service_zones').select('id, zone_name, pitstop_enabled').order('created_at', { ascending: true }),
    window.sb.from('pitstop_inventory').select('*, zone:service_zones!zone_id(zone_name)').order('created_at', { ascending: false }),
    window.sb.from('pitstop_stock_logs').select('*, inv:pitstop_inventory!inventory_id(item_name), zone:service_zones!zone_id(zone_name)').eq('change_type', 'restock_request').order('created_at', { ascending: false }).limit(10)
  ]);

  const allZones = zones || [];
  const items = inv || [];
  const restockReqs = reqLogs || [];

  el.innerHTML = `
    <div class="bg-white border-2 border-amber-400 rounded-3xl p-4 mb-4 space-y-4 text-xs shadow-sm animate-dopen-card">
      <div class="flex flex-wrap justify-between items-center gap-2 border-b border-slate-100 pb-2.5">
        <div>
          <span class="px-2 py-0.5 rounded bg-dopen text-white font-black text-[9px] uppercase">INVENTARISASI PUSAT</span>
          <div class="font-black text-sm text-slate-900 mt-1">Master Katalog Harga & Stok Suku Cadang Pitstop</div>
        </div>
        <span class="px-2.5 py-1 rounded-xl bg-blue-50 text-dopen font-black text-[10px]">${items.length} SKU Terdaftar</span>
      </div>

      ${restockReqs.length > 0 ? `
        <div class="p-3 bg-amber-50 border border-amber-300 rounded-2xl space-y-1">
          <div class="font-black text-amber-900 text-[11px]">🔔 Permintaan Restok dari Kepala Bengkel (${restockReqs.length}):</div>
          ${restockReqs.slice(0, 5).map((r) => `<div class="text-[11px] text-slate-700">• <strong>${escPitAttr(r.zone?.zone_name || 'Cabang')}</strong> — ${escPitAttr(r.inv?.item_name || 'Barang')} (Minta +${r.qty_delta}) • <span class="text-slate-400">${new Date(r.created_at).toLocaleDateString('id-ID')}</span></div>`).join('')}
        </div>
      ` : ''}

      <!-- FORM TAMBAH BARANG BARU -->
      <div class="p-3.5 bg-blue-50/70 border border-blue-200 rounded-2xl space-y-2">
        <div class="font-black text-dopen">+ Tambah Suku Cadang Baru ke Katalog Cabang</div>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-2">
          <select id="admPitZoneId" class="dopen-input">
            ${allZones.map((z) => `<option value="${z.id}">${escPitAttr(z.zone_name)}</option>`).join('')}
          </select>
          <input id="admPitItemName" type="text" placeholder="Nama Barang (cth: Oli MPX2 0.8L)" class="dopen-input" />
          <select id="admPitItemCat" class="dopen-input">
            <option value="Oli & Pelumas">Oli & Pelumas</option>
            <option value="Ban & Velg">Ban & Velg</option>
            <option value="Rem & Rantai">Rem & Rantai</option>
            <option value="Kelistrikan & Busi">Kelistrikan & Busi</option>
            <option value="Lainnya">Lainnya</option>
          </select>
        </div>
        <div class="grid grid-cols-2 md:grid-cols-4 gap-2">
          <div><label class="text-[10px] font-bold text-slate-500">Harga Modal Grosir (Rp)</label><input id="admPitBuyPrice" type="number" placeholder="46000" class="dopen-input mt-0.5" /></div>
          <div><label class="text-[10px] font-bold text-dopen">Harga Jual Anggota (Rp)</label><input id="admPitSellPrice" type="number" placeholder="58000" class="dopen-input mt-0.5" /></div>
          <div><label class="text-[10px] font-bold text-slate-500">Stok Awal</label><input id="admPitStockQty" type="number" value="20" class="dopen-input mt-0.5" /></div>
          <div><label class="text-[10px] font-bold text-slate-500">Satuan</label><input id="admPitUnit" type="text" value="botol" class="dopen-input mt-0.5" /></div>
        </div>
        <div class="flex flex-wrap justify-between items-center gap-2 pt-1">
          <label class="flex items-center gap-1.5 font-bold text-slate-700 cursor-pointer">
            <input id="admPitIsOil" type="checkbox" class="accent-blue-600" />
            <span>Tandai sebagai Ganti Oli (otomatis reset Odometer Driver)</span>
          </label>
          <button type="button" onclick="saveNewPitstopInventoryItem('${containerId}')" class="px-4 py-2 bg-dopen hover:bg-blue-700 text-white font-black rounded-xl border border-amber-400 shadow">+ Simpan ke Katalog</button>
        </div>
      </div>

      <!-- TABEL STOK & MARGIN -->
      <div class="overflow-x-auto">
        <table class="w-full text-left text-[11px]">
          <thead>
            <tr class="text-slate-400 border-b border-slate-200">
              <th class="pb-2 font-extrabold">Wilayah / Barang</th>
              <th class="pb-2 font-extrabold text-right">Modal</th>
              <th class="pb-2 font-extrabold text-right">Harga Anggota</th>
              <th class="pb-2 font-extrabold text-right">Margin</th>
              <th class="pb-2 font-extrabold text-center">Stok</th>
              <th class="pb-2 font-extrabold text-right">Aksi</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            ${items.map((it) => {
              const margin = (Number(it.sell_price) || 0) - (Number(it.buy_price) || 0);
              const low = Number(it.stock_qty) <= Number(it.min_stock_alert || 5);
              return `
                <tr class="hover:bg-slate-50">
                  <td class="py-2">
                    <div class="font-black text-slate-900">${escPitAttr(it.item_name)}</div>
                    <div class="text-[10px] text-slate-500">${escPitAttr(it.zone?.zone_name || '-')} • ${escPitAttr(it.category)}</div>
                  </td>
                  <td class="py-2 text-right text-slate-500">${fmtPitRp(it.buy_price)}</td>
                  <td class="py-2 text-right font-black text-dopen">${fmtPitRp(it.sell_price)}</td>
                  <td class="py-2 text-right font-bold text-emerald-700">+${fmtPitRp(margin)}</td>
                  <td class="py-2 text-center">
                    <span class="px-2 py-0.5 rounded-lg font-black ${low ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-800'}">${it.stock_qty} ${escPitAttr(it.unit)}</span>
                  </td>
                  <td class="py-2 text-right whitespace-nowrap">
                    <button onclick="restockPitstopItemHQ('${it.id}', '${escPitAttr(it.item_name)}', ${it.stock_qty}, '${containerId}')" class="px-2.5 py-1 rounded-lg bg-dopen text-white font-bold text-[10px]">+ Restok</button>
                  </td>
                </tr>
              `;
            }).join('') || '<tr><td colspan="6" class="py-6 text-center text-slate-400">Belum ada katalog suku cadang. Tambahkan barang pertama di atas.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

async function saveNewPitstopInventoryItem(containerId) {
  if (!isSuperAdmin()) return;
  const zoneId = document.getElementById('admPitZoneId')?.value;
  const itemName = document.getElementById('admPitItemName')?.value.trim();
  const category = document.getElementById('admPitItemCat')?.value || 'Oli & Pelumas';
  const buyPrice = Math.max(0, Number(document.getElementById('admPitBuyPrice')?.value) || 0);
  const sellPrice = Math.max(0, Number(document.getElementById('admPitSellPrice')?.value) || 0);
  const stockQty = Math.max(0, Number(document.getElementById('admPitStockQty')?.value) || 0);
  const unit = document.getElementById('admPitUnit')?.value.trim() || 'pcs';
  const isOil = document.getElementById('admPitIsOil')?.checked ?? false;

  if (!zoneId || !itemName || sellPrice <= 0) {
    return showDopenToast('Lengkapi Wilayah, Nama Barang, dan Harga Jual Anggota!', 'error');
  }

  const { data: created, error } = await window.sb.from('pitstop_inventory').insert([{
    zone_id: zoneId,
    item_name: itemName,
    category,
    buy_price: buyPrice,
    sell_price: sellPrice,
    stock_qty: stockQty,
    unit,
    is_oil_service: isOil,
    is_active: true
  }]).select().single();

  if (error) return showDopenAlert('Gagal Simpan Katalog', error.message);

  if (stockQty > 0 && created?.id) {
    await window.sb.from('pitstop_stock_logs').insert([{
      inventory_id: created.id,
      zone_id: zoneId,
      change_type: 'restock_hq',
      qty_delta: stockQty,
      stock_after: stockQty,
      notes: 'Stok awal dari Pusat',
      actor_id: window.DOPEN_STATE.user.id
    }]);
  }

  if (typeof logAdminActivity === 'function') {
    await logAdminActivity('ADD_PITSTOP_SKU', itemName, `Modal ${fmtPitRp(buyPrice)}, Jual ${fmtPitRp(sellPrice)}, Stok ${stockQty} ${unit}`, zoneId);
  }
  showDopenToast(`${itemName} berhasil masuk ke katalog Dopen Pitstop!`);
  renderSuperAdminPitstopInventoryBox(containerId);
}

async function restockPitstopItemHQ(invId, itemName, curStock, containerId) {
  const qtyStr = await showDopenPrompt(`Restok / Opname (${itemName})`, `Stok saat ini ${curStock}. Ketik jumlah penambahan (cth: 25 atau -2 untuk koreksi opname)`);
  if (!qtyStr) return;
  const delta = parseInt(String(qtyStr).trim(), 10);
  if (!Number.isFinite(delta) || delta === 0) return showDopenToast('Masukkan angka yang valid.', 'error');

  const nextStock = Math.max(0, Number(curStock) + delta);
  const { data: row, error } = await window.sb.from('pitstop_inventory').update({
    stock_qty: nextStock,
    updated_at: new Date().toISOString()
  }).eq('id', invId).select('zone_id').single();

  if (error) return showDopenAlert('Gagal Update Stok', error.message);

  await window.sb.from('pitstop_stock_logs').insert([{
    inventory_id: invId,
    zone_id: row?.zone_id || null,
    change_type: delta > 0 ? 'restock_hq' : 'opname_adjust',
    qty_delta: delta,
    stock_after: nextStock,
    notes: delta > 0 ? `Restok dari Pusat (+${delta})` : `Koreksi Stok Opname (${delta})`,
    actor_id: window.DOPEN_STATE.user.id
  }]);

  showDopenToast(`Stok ${itemName} diperbarui menjadi ${nextStock}!`);
  renderSuperAdminPitstopInventoryBox(containerId);
}
