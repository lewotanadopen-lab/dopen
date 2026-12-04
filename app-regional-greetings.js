// app-regional-greetings.js - CMS Sapaan Bahasa Daerah (Super Admin) & Kartu Notifikasi Digital Ekspansi (Pelanggan)
let cachedRegionalGreetings = [];
let editingGreetingId = null;
let greetingSearchQuery = '';

function escRgHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function calcRgDistanceKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = (deg) => (Number(deg) * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// =========================================================================
// 1. TAMPILAN KARTU NOTIFIKASI DIGITAL BAHASA DAERAH (PELANGGAN DI LUAR ZONA AKTIF)
// =========================================================================
function buildRegionalGreetingCardMarkup(g, opts = {}) {
  const isPreview = Boolean(opts.isPreview);
  const alreadyVoted = Boolean(opts.alreadyVoted);
  const demandCount = Number(g.demand_count) || 0;
  const shareMsg = encodeURIComponent(
    `${g.headline_local}\n\n${g.message_local}\n\nYuk ikut tekan tombol dukungan biar Dopen cepat buka di ${g.region_name}! Buka aplikasinya di: ${window.location.origin}${window.location.pathname}`
  );

  return `
    <div class="relative overflow-hidden bg-gradient-to-br from-[#04183B] via-[#0B3E8C] to-[#1264D8] text-white border-2 border-amber-400 rounded-3xl p-5 shadow-2xl animate-dopen-card">
      <div class="absolute -top-10 -right-10 w-36 h-36 rounded-full bg-amber-400/15 blur-2xl pointer-events-none"></div>
      <div class="absolute -bottom-12 -left-10 w-40 h-40 rounded-full bg-sky-400/15 blur-2xl pointer-events-none"></div>

      <div class="relative z-10 space-y-3.5 text-center">
        <div class="flex flex-wrap justify-center items-center gap-1.5">
          <span class="px-3 py-1 rounded-full bg-amber-400 text-slate-900 font-black text-[10px] uppercase tracking-wider shadow">
            ✦ ${escRgHtml(g.language_name || 'Sapaan Lokal')}
          </span>
          <span class="px-3 py-1 rounded-full bg-white/15 border border-white/25 text-blue-100 font-extrabold text-[10px]">
            ${escRgHtml(g.region_name)}
          </span>
        </div>

        <div class="w-16 h-16 rounded-2xl bg-white/10 border-2 border-amber-400/80 p-1.5 mx-auto shadow-lg flex items-center justify-center">
          <img src="icon-dopen.png?v=2" alt="Dopen" class="w-full h-full object-contain rounded-xl bg-white p-0.5" />
        </div>

        <h2 class="text-xl font-black text-amber-300 leading-snug tracking-tight">
          ${escRgHtml(g.headline_local)}
        </h2>

        <p class="text-xs sm:text-sm text-white/95 font-semibold leading-relaxed bg-white/10 border border-white/15 rounded-2xl p-3.5">
          ${escRgHtml(g.message_local)}
        </p>

        ${g.translation_id ? `
          <div class="text-[11px] text-blue-200 italic leading-relaxed px-2">
            "${escRgHtml(g.translation_id)}"
          </div>
        ` : ''}

        <div class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-900/60 border border-amber-400/50 text-[11px] font-extrabold text-amber-200">
          <span>🔥</span>
          <span>Sudah <strong id="rgVoteCountDisplay" class="text-white">${demandCount}</strong> warga ${escRgHtml(g.region_name)} menunggu Dopen!</span>
        </div>

        <div id="rgVoteActionBox" class="space-y-2 pt-1">
          ${alreadyVoted ? `
            <div class="bg-emerald-500/20 border-2 border-emerald-400 rounded-2xl p-3 text-xs font-extrabold text-emerald-200">
              ✓ ${escRgHtml(g.thanks_local || 'Terima kasih banyak! Suaramu sudah kami catat.')}
            </div>
            <a href="https://wa.me/?text=${shareMsg}" target="_blank" class="block w-full bg-amber-400 hover:bg-amber-300 text-slate-900 font-black py-3 rounded-2xl text-xs shadow-lg transition">
              📲 Ajak Teman di ${escRgHtml(g.region_name)} Ikut Vote via WA
            </a>
          ` : `
            <button
              type="button"
              ${isPreview ? 'disabled' : `onclick="castRegionalExpansionVote('${g.id}')"`}
              id="btnCastExpansionVote"
              class="w-full bg-gradient-to-r from-amber-400 to-yellow-300 hover:from-amber-300 hover:to-yellow-200 text-slate-900 font-black py-3.5 rounded-2xl border-2 border-white/70 shadow-xl text-xs sm:text-sm transition active:scale-95"
            >
              ✋ ${escRgHtml(g.button_text_local || 'Minta Dopen Buka di Sini!')}
            </button>
          `}
        </div>

        ${!isPreview ? `
          <div class="pt-1">
            <button type="button" onclick="renderCustomerForm()" class="text-[11px] font-bold text-blue-200 hover:text-white underline">
              Periksa Ulang Lokasi GPS Saya
            </button>
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

async function renderInactiveRegionGreetingCard(panel) {
  const st = window.DOPEN_STATE;
  const userLat = Number(st.pickupCoords?.lat);
  const userLng = Number(st.pickupCoords?.lng);

  panel.innerHTML = `${renderEmbeddedUserStrip()}${typeof renderDopenSkeleton === 'function' ? renderDopenSkeleton() : '<p class="text-xs text-center py-6 text-slate-400">Mendeteksi wilayah Anda...</p>'}`;

  const { data: greetings } = await window.sb
    .from('regional_greetings')
    .select('*')
    .eq('is_active', true);

  const list = greetings || [];
  cachedRegionalGreetings = list;

  // Cari daerah terdekat yang mencakup titik GPS pengguna
  let matched = null;
  let bestDist = Infinity;
  if (Number.isFinite(userLat) && Number.isFinite(userLng)) {
    list.forEach((g) => {
      const d = calcRgDistanceKm(userLat, userLng, Number(g.center_lat), Number(g.center_lng));
      const rad = Number(g.radius_km) || 45;
      if (d <= rad && d < bestDist) {
        bestDist = d;
        matched = g;
      }
    });
  }

  if (matched) {
    let alreadyVoted = Boolean(localStorage.getItem(`dopen_rg_voted_${matched.id}`));
    if (!alreadyVoted && st.user?.id) {
      const { data: prev } = await window.sb
        .from('expansion_requests')
        .select('id')
        .eq('user_id', st.user.id)
        .eq('greeting_id', matched.id)
        .limit(1);
      if (prev && prev.length > 0) alreadyVoted = true;
    }

    panel.innerHTML = `
      ${renderEmbeddedUserStrip()}
      ${buildRegionalGreetingCardMarkup(matched, { isPreview: false, alreadyVoted })}
    `;
    return;
  }

  // Fallback Nasional (Jika pengguna membuka Dopen dari luar NTT / daerah yang belum didaftarkan)
  panel.innerHTML = `
    ${renderEmbeddedUserStrip()}
    <div class="relative overflow-hidden bg-gradient-to-br from-[#04183B] via-[#0B3E8C] to-[#1264D8] text-white border-2 border-amber-400 rounded-3xl p-5 shadow-2xl animate-dopen-card">
      <div class="relative z-10 space-y-3.5 text-center">
        <span class="inline-block px-3 py-1 rounded-full bg-amber-400 text-slate-900 font-black text-[10px] uppercase tracking-wider">
          ✦ DOPEN NUSANTARA • SEGERA HADIR
        </span>
        <div class="w-16 h-16 rounded-2xl bg-white/10 border-2 border-amber-400/80 p-1.5 mx-auto flex items-center justify-center">
          <img src="icon-dopen.png?v=2" alt="Dopen" class="w-full h-full object-contain rounded-xl bg-white p-0.5" />
        </div>
        <h2 class="text-xl font-black text-amber-300 leading-snug">Halo Saudara di Nusantara!</h2>
        <p class="text-xs text-blue-100 leading-relaxed bg-white/10 border border-white/15 rounded-2xl p-3.5">
          Layanan Dopen saat ini belum aktif di titik lokasi Anda. Tulis nama kota atau kabupaten Anda di bawah ini agar tim kami memprioritaskan pembukaan cabang di daerah Anda!
        </p>
        <div id="rgCustomCityBox" class="space-y-2 text-left">
          <input id="rgCustomCityInput" type="text" placeholder="Ketik Nama Kota / Kabupaten Anda (cth: Denpasar, Makassar, Surabaya)..." class="w-full px-3.5 py-2.5 rounded-xl bg-white text-slate-900 font-bold text-xs border-2 border-amber-400 focus:outline-none" />
          <button id="btnCustomCityVote" type="button" onclick="castCustomCityExpansionVote()" class="w-full bg-amber-400 hover:bg-amber-300 text-slate-900 font-black py-3 rounded-2xl text-xs shadow-lg transition">
            ✋ Minta Dopen Hadir di Kotaku!
          </button>
        </div>
      </div>
    </div>
  `;
}

async function castRegionalExpansionVote(greetingId) {
  const st = window.DOPEN_STATE;
  const g = cachedRegionalGreetings.find((x) => x.id === greetingId);
  if (!g) return;

  const btn = document.getElementById('btnCastExpansionVote');
  if (btn) { btn.disabled = true; btn.innerText = 'Mencatat suaramu...'; }

  try {
    const { data, error } = await window.sb.rpc('vote_dopen_expansion', {
      p_greeting_id: g.id,
      p_region_name: g.region_name,
      p_lat: Number(st.pickupCoords?.lat) || g.center_lat,
      p_lng: Number(st.pickupCoords?.lng) || g.center_lng
    });

    if (error) return showDopenAlert('Gagal Mencatat Suara', error.message);

    localStorage.setItem(`dopen_rg_voted_${g.id}`, '1');
    g.demand_count = Number(data?.demand_count ?? (Number(g.demand_count) + 1));

    const panel = document.getElementById('rolePanel');
    if (panel) {
      panel.innerHTML = `
        ${renderEmbeddedUserStrip()}
        ${buildRegionalGreetingCardMarkup(g, { isPreview: false, alreadyVoted: true })}
      `;
    }
    showDopenToast(g.thanks_local || 'Terima kasih! Suaramu tercatat.');
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function castCustomCityExpansionVote() {
  const st = window.DOPEN_STATE;
  const cityName = document.getElementById('rgCustomCityInput')?.value.trim();
  const btn = document.getElementById('btnCustomCityVote');
  if (!cityName || cityName.length < 3) {
    return showDopenToast('Ketik nama kota atau kabupaten Anda terlebih dahulu!', 'error');
  }

  if (btn) { btn.disabled = true; btn.innerText = 'Mengirim...'; }
  try {
    const { error } = await window.sb.rpc('vote_dopen_expansion', {
      p_greeting_id: null,
      p_region_name: cityName,
      p_lat: Number(st.pickupCoords?.lat) || null,
      p_lng: Number(st.pickupCoords?.lng) || null
    });
    if (error) return showDopenAlert('Gagal Mengirim', error.message);

    const box = document.getElementById('rgCustomCityBox');
    if (box) {
      box.innerHTML = `
        <div class="bg-emerald-500/20 border-2 border-emerald-400 rounded-2xl p-3 text-center text-xs font-extrabold text-emerald-200">
          ✓ Terima kasih! Permintaan pembukaan cabang untuk <strong>${escRgHtml(cityName)}</strong> sudah tercatat di Pusat Dopen.
        </div>
      `;
    }
    showDopenToast(`Suara ekspansi untuk ${cityName} tercatat!`);
  } finally {
    if (btn) btn.disabled = false;
  }
}

// =========================================================================
// 2. PANEL CMS SAPAAN BAHASA DAERAH & PETA SUARA EKSPANSI (KHUSUS SUPER ADMIN)
// =========================================================================
async function renderAdminRegionalGreetingsPanel() {
  const container = document.getElementById('adminRegionalGreetingsContainer');
  if (!container) return;

  const [{ data: greetings }, { data: customVotes }] = await Promise.all([
    window.sb.from('regional_greetings').select('*').order('demand_count', { ascending: false }).order('region_name', { ascending: true }),
    window.sb.from('expansion_requests').select('region_name, created_at').is('greeting_id', null).order('created_at', { ascending: false }).limit(50)
  ]);

  cachedRegionalGreetings = greetings || [];
  const totalVotes = cachedRegionalGreetings.reduce((s, x) => s + (Number(x.demand_count) || 0), 0) + (customVotes || []).length;
  const customizedCount = cachedRegionalGreetings.filter((x) => x.is_customized).length;
  const topDemand = [...cachedRegionalGreetings].filter((x) => Number(x.demand_count) > 0).slice(0, 5);
  const maxDemand = Math.max(1, ...topDemand.map((x) => Number(x.demand_count) || 0));

  // Kelompokkan permintaan luar daftar berdasarkan nama kota
  const outsideMap = {};
  (customVotes || []).forEach((v) => {
    const k = (v.region_name || 'Lainnya').trim();
    outsideMap[k] = (outsideMap[k] || 0) + 1;
  });
  const outsideList = Object.entries(outsideMap).sort((a, b) => b[1] - a[1]);

  const editObj = editingGreetingId ? cachedRegionalGreetings.find((x) => x.id === editingGreetingId) : null;

  container.innerHTML = `
    <!-- 1. PETA ANTUSIASME EKSPANSI (SUARA WARGA) -->
    <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-4 animate-dopen-card">
      <div class="bg-white border-2 border-amber-400 rounded-3xl p-4 shadow-sm space-y-3 text-xs">
        <div class="flex justify-between items-center">
          <div>
            <div class="font-black text-sm text-dopen">🔥 Peringkat Daerah Paling Dinanti Warga</div>
            <div class="text-[10px] text-slate-500">Data otomatis dari tombol "Minta Dopen Buka di Sini!" untuk menentukan prioritas cabang baru</div>
          </div>
          <span class="px-2.5 py-1 rounded-xl bg-amber-100 text-amber-900 font-black text-[10px]">${totalVotes} Suara</span>
        </div>

        ${topDemand.length > 0 ? `
          <div class="space-y-2.5">
            ${topDemand.map((t, idx) => {
              const pct = Math.max(10, Math.round(((Number(t.demand_count) || 0) / maxDemand) * 100));
              return `
                <div>
                  <div class="flex justify-between text-[11px] font-bold mb-1">
                    <span class="text-slate-800"><strong class="text-dopen">#${idx + 1}</strong> ${escRgHtml(t.region_name)} <span class="text-[10px] text-slate-400">(${escRgHtml(t.province)})</span></span>
                    <span class="font-black text-dopen">${t.demand_count} suara</span>
                  </div>
                  <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div class="h-full bg-gradient-to-r from-[#1264D8] to-[#F59E0B] rounded-full" style="width:${pct}%"></div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        ` : `<p class="text-[11px] text-slate-400 text-center py-4 bg-slate-50 rounded-2xl">Belum ada suara permintaan masuk. Begitu warga di luar Kupang menekan tombol dukungan, peringkat langsung muncul di sini.</p>`}

        ${outsideList.length > 0 ? `
          <div class="pt-2 border-t border-slate-100">
            <div class="text-[10px] font-black text-slate-600 uppercase mb-1.5">Permintaan dari Kota di Luar Daftar:</div>
            <div class="flex flex-wrap gap-1.5">
              ${outsideList.map(([name, cnt]) => `<span class="px-2.5 py-1 rounded-xl bg-blue-50 border border-blue-200 text-dopen font-bold text-[10px]">${escRgHtml(name)} (${cnt})</span>`).join('')}
            </div>
          </div>
        ` : ''}
      </div>

      <!-- 2. FORM INPUT / EDIT SAPAAN BAHASA DAERAH -->
      <div id="rgFormBox" class="bg-blue-50/70 border-2 border-amber-400 rounded-3xl p-4 shadow-sm space-y-2.5 text-xs">
        <div class="flex justify-between items-center">
          <div>
            <div class="font-black text-sm text-dopen">${editObj ? `Edit Sapaan: ${escRgHtml(editObj.region_name)}` : '+ Tambah Sapaan Bahasa Daerah Baru'}</div>
            <div class="text-[10px] text-slate-500">Klik tombol <strong>Edit</strong> pada daftar 21 kabupaten di bawah, atau tambah daerah baru se-Indonesia</div>
          </div>
          ${editObj ? `<button type="button" onclick="cancelEditRegionalGreeting()" class="px-2.5 py-1 rounded-lg bg-slate-200 text-slate-700 font-bold text-[10px]">Batal Edit</button>` : ''}
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <label class="text-[10px] font-bold text-slate-500 ml-1">Nama Kabupaten / Kota *</label>
            <input id="rgRegionName" type="text" value="${escRgHtml(editObj?.region_name || '')}" placeholder="cth: Belu (Atambua)" class="dopen-input mt-0.5" />
          </div>
          <div>
            <label class="text-[10px] font-bold text-slate-500 ml-1">Provinsi</label>
            <input id="rgProvince" type="text" value="${escRgHtml(editObj?.province || 'Nusa Tenggara Timur')}" placeholder="cth: Nusa Tenggara Timur" class="dopen-input mt-0.5" />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <div class="sm:col-span-1">
            <label class="text-[10px] font-bold text-slate-500 ml-1">Bahasa / Dialek</label>
            <input id="rgLangName" type="text" value="${escRgHtml(editObj?.language_name || '')}" placeholder="cth: Bahasa Tetun" class="dopen-input mt-0.5" />
          </div>
          <div>
            <label class="text-[10px] font-bold text-slate-500 ml-1">Latitude *</label>
            <input id="rgLat" type="number" step="any" value="${editObj?.center_lat ?? ''}" placeholder="-9.1061" class="dopen-input mt-0.5" />
          </div>
          <div>
            <label class="text-[10px] font-bold text-slate-500 ml-1">Longitude *</label>
            <input id="rgLng" type="number" step="any" value="${editObj?.center_lng ?? ''}" placeholder="124.8925" class="dopen-input mt-0.5" />
          </div>
          <div>
            <label class="text-[10px] font-bold text-slate-500 ml-1">Radius (KM)</label>
            <input id="rgRadius" type="number" min="5" max="200" value="${editObj?.radius_km ?? 45}" class="dopen-input mt-0.5" />
          </div>
        </div>

        <div>
          <label class="text-[10px] font-bold text-dopen ml-1">1. Sapaan Pembuka / Headline (Bahasa Daerah) *</label>
          <input id="rgHeadline" type="text" value="${escRgHtml(editObj?.headline_local || '')}" placeholder="cth: Halo Maun-Alin sira iha Atambua!" class="dopen-input mt-0.5 font-bold" />
        </div>

        <div>
          <label class="text-[10px] font-bold text-dopen ml-1">2. Pesan Utama (Bahasa Daerah, maks. 2 kalimat) *</label>
          <textarea id="rgMessage" rows="2" placeholder="Ketik pesan hangat dalam bahasa daerah setempat..." class="dopen-input mt-0.5">${escRgHtml(editObj?.message_local || '')}</textarea>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <label class="text-[10px] font-bold text-dopen ml-1">3. Teks Tombol (Bahasa Daerah)</label>
            <input id="rgBtnText" type="text" value="${escRgHtml(editObj?.button_text_local || 'Minta Dopen Buka di Sini!')}" class="dopen-input mt-0.5" />
          </div>
          <div>
            <label class="text-[10px] font-bold text-dopen ml-1">4. Pesan Terima Kasih Setelah Klik</label>
            <input id="rgThanks" type="text" value="${escRgHtml(editObj?.thanks_local || 'Terima kasih banyak! Suaramu sudah kami catat.')}" class="dopen-input mt-0.5" />
          </div>
        </div>

        <div>
          <label class="text-[10px] font-bold text-slate-500 ml-1">Terjemahan Halus Bahasa Indonesia (untuk pendatang/wisatawan)</label>
          <input id="rgTransId" type="text" value="${escRgHtml(editObj?.translation_id || '')}" placeholder="cth: Dopen sedang bersiap hadir di Belu. Berikan suaramu agar segera dibuka!" class="dopen-input mt-0.5" />
        </div>

        <div class="grid grid-cols-3 gap-2 pt-1">
          <button type="button" onclick="previewRegionalGreetingDraft()" class="col-span-1 bg-white hover:bg-slate-100 text-dopen border-2 border-dopen font-extrabold py-2.5 rounded-xl">
            👁 Preview HP
          </button>
          <button id="btnSaveRg" type="button" onclick="saveRegionalGreetingForm()" class="col-span-2 bg-dopen hover:bg-blue-700 text-white font-black py-2.5 rounded-xl border-2 border-amber-400 shadow">
            ${editObj ? 'Simpan Perubahan Sapaan' : '+ Simpan Sapaan Daerah'}
          </button>
        </div>
      </div>
    </div>

    <!-- 3. DAFTAR SELURUH DAERAH TERDAFTAR (21 KABUPATEN NTT + NASIONAL) -->
    <div class="bg-white border-2 border-slate-200 rounded-3xl p-4 shadow-sm animate-dopen-card">
      <div class="flex flex-wrap justify-between items-center gap-2 mb-3">
        <div>
          <div class="text-xs font-black text-slate-800">Daftar Sapaan Bahasa Daerah (${cachedRegionalGreetings.length} Wilayah)</div>
          <div class="text-[10px] text-slate-500">Sudah diterjemahkan ke bahasa daerah: <strong class="text-emerald-700">${customizedCount}</strong> / ${cachedRegionalGreetings.length} wilayah</div>
        </div>
        <input type="text" value="${escRgHtml(greetingSearchQuery)}" oninput="greetingSearchQuery=this.value; renderRegionalGreetingsDirectoryList();" placeholder="Cari kabupaten / bahasa..." class="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold w-full sm:w-64 focus:outline-none focus:border-amber-400" />
      </div>

      <div id="rgDirectoryGrid" class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5"></div>
    </div>
  `;

  renderRegionalGreetingsDirectoryList();
}

function renderRegionalGreetingsDirectoryList() {
  const grid = document.getElementById('rgDirectoryGrid');
  if (!grid) return;

  const q = greetingSearchQuery.trim().toLowerCase();
  const filtered = cachedRegionalGreetings.filter((r) => {
    if (!q) return true;
    return (
      (r.region_name || '').toLowerCase().includes(q) ||
      (r.province || '').toLowerCase().includes(q) ||
      (r.language_name || '').toLowerCase().includes(q) ||
      (r.headline_local || '').toLowerCase().includes(q)
    );
  });

  grid.innerHTML = filtered.map((r) => `
    <div class="p-3 rounded-2xl border-2 ${editingGreetingId === r.id ? 'bg-blue-50 border-dopen' : (r.is_customized ? 'bg-emerald-50/40 border-emerald-200' : 'bg-slate-50 border-slate-200')} text-xs flex flex-col justify-between gap-2">
      <div>
        <div class="flex justify-between items-start gap-1.5">
          <div class="font-black text-slate-900 leading-tight">${escRgHtml(r.region_name)}</div>
          <span class="px-1.5 py-0.5 rounded text-[9px] font-black shrink-0 ${r.is_customized ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}">
            ${r.is_customized ? 'BAHASA LOKAL ✓' : 'SIAP DIEDIT'}
          </span>
        </div>
        <div class="text-[10px] font-bold text-dopen mt-0.5">${escRgHtml(r.language_name || '-')} • Radius ${r.radius_km || 45} km</div>
        <div class="text-[11px] font-bold text-slate-700 mt-1.5 line-clamp-1">"${escRgHtml(r.headline_local)}"</div>
        <div class="text-[10px] text-slate-500 mt-0.5 line-clamp-2">${escRgHtml(r.message_local)}</div>
      </div>

      <div class="flex justify-between items-center pt-2 border-t border-slate-200/70 gap-1.5">
        <span class="text-[10px] font-extrabold text-amber-700">🔥 ${r.demand_count || 0} Suara</span>
        <div class="flex gap-1">
          <button type="button" onclick="previewSavedRegionalGreeting('${r.id}')" class="px-2 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold text-[10px]">Lihat</button>
          <button type="button" onclick="editRegionalGreeting('${r.id}')" class="px-2.5 py-1 rounded-lg bg-dopen text-white font-extrabold text-[10px]">Edit</button>
          <button type="button" onclick="deleteRegionalGreeting('${r.id}')" class="px-2 py-1 rounded-lg bg-red-50 text-red-600 font-bold text-[10px]">✕</button>
        </div>
      </div>
    </div>
  `).join('') || '<p class="col-span-full text-xs text-slate-400 text-center py-6">Tidak ada wilayah yang cocok.</p>';
}

function editRegionalGreeting(id) {
  editingGreetingId = id;
  renderAdminRegionalGreetingsPanel().then(() => {
    document.getElementById('rgFormBox')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
}

function cancelEditRegionalGreeting() {
  editingGreetingId = null;
  renderAdminRegionalGreetingsPanel();
}

function previewSavedRegionalGreeting(id) {
  const g = cachedRegionalGreetings.find((x) => x.id === id);
  if (!g) return;
  showDopenAlert(
    `Preview Tampilan HP (${g.region_name})`,
    buildRegionalGreetingCardMarkup(g, { isPreview: true, alreadyVoted: false }),
    'Tutup Preview'
  );
}

function previewRegionalGreetingDraft() {
  const draft = {
    id: 'preview',
    region_name: document.getElementById('rgRegionName')?.value.trim() || 'Nama Daerah',
    language_name: document.getElementById('rgLangName')?.value.trim() || 'Bahasa Daerah',
    headline_local: document.getElementById('rgHeadline')?.value.trim() || 'Sapaan Pembuka Daerah',
    message_local: document.getElementById('rgMessage')?.value.trim() || 'Pesan utama dalam bahasa daerah akan tampil di sini.',
    button_text_local: document.getElementById('rgBtnText')?.value.trim() || 'Minta Dopen Buka di Sini!',
    thanks_local: document.getElementById('rgThanks')?.value.trim() || 'Terima kasih banyak!',
    translation_id: document.getElementById('rgTransId')?.value.trim() || '',
    demand_count: 42
  };
  showDopenAlert(
    `Preview Kartu Digital (${draft.region_name})`,
    buildRegionalGreetingCardMarkup(draft, { isPreview: true, alreadyVoted: false }),
    'Tutup Preview'
  );
}

async function saveRegionalGreetingForm() {
  if (!isSuperAdmin()) return showDopenToast('Khusus Super Admin Pusat.', 'error');

  const regionName = document.getElementById('rgRegionName')?.value.trim();
  const province = document.getElementById('rgProvince')?.value.trim() || 'Nusa Tenggara Timur';
  const languageName = document.getElementById('rgLangName')?.value.trim() || 'Bahasa Daerah';
  const centerLat = Number(document.getElementById('rgLat')?.value);
  const centerLng = Number(document.getElementById('rgLng')?.value);
  const radiusKm = Math.max(5, Number(document.getElementById('rgRadius')?.value) || 45);
  const headlineLocal = document.getElementById('rgHeadline')?.value.trim();
  const messageLocal = document.getElementById('rgMessage')?.value.trim();
  const buttonTextLocal = document.getElementById('rgBtnText')?.value.trim() || 'Minta Dopen Buka di Sini!';
  const thanksLocal = document.getElementById('rgThanks')?.value.trim() || 'Terima kasih banyak! Suaramu sudah kami catat.';
  const translationId = document.getElementById('rgTransId')?.value.trim() || '';
  const btn = document.getElementById('btnSaveRg');

  if (!regionName || !Number.isFinite(centerLat) || !Number.isFinite(centerLng) || !headlineLocal || !messageLocal) {
    return showDopenToast('Lengkapi Nama Daerah, Latitude, Longitude, Headline, dan Pesan Utama!', 'error');
  }

  if (btn) { btn.disabled = true; btn.innerText = 'Menyimpan...'; }
  try {
    const payload = {
      region_name: regionName,
      province,
      language_name: languageName,
      center_lat: centerLat,
      center_lng: centerLng,
      radius_km: radiusKm,
      headline_local: headlineLocal,
      message_local: messageLocal,
      button_text_local: buttonTextLocal,
      thanks_local: thanksLocal,
      translation_id: translationId,
      is_customized: true,
      is_active: true,
      updated_at: new Date().toISOString()
    };

    const { error } = editingGreetingId
      ? await window.sb.from('regional_greetings').update(payload).eq('id', editingGreetingId)
      : await window.sb.from('regional_greetings').insert([payload]);

    if (error) return showDopenAlert('Gagal Simpan Sapaan Daerah', error.message);

    if (typeof logAdminActivity === 'function') {
      await logAdminActivity('SAVE_REGIONAL_GREETING', regionName, `Bahasa ${languageName} • "${headlineLocal}"`);
    }
    editingGreetingId = null;
    showDopenToast(`Sapaan bahasa daerah untuk ${regionName} berhasil disimpan!`);
    await renderAdminRegionalGreetingsPanel();
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function deleteRegionalGreeting(id) {
  if (!isSuperAdmin()) return;
  const g = cachedRegionalGreetings.find((x) => x.id === id);
  if (!g) return;
  const ok = await showDopenConfirm('Hapus Sapaan Daerah?', `Data sapaan untuk ${g.region_name} akan dihapus dari daftar.`, 'Ya, Hapus', 'Batal');
  if (!ok) return;

  await window.sb.from('regional_greetings').delete().eq('id', id);
  if (editingGreetingId === id) editingGreetingId = null;
  showDopenToast(`Sapaan ${g.region_name} dihapus.`);
  await renderAdminRegionalGreetingsPanel();
}
