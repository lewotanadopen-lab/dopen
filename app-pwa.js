// app-pwa.js - Registrasi Service Worker & Banner Install Aplikasi Dopen (Android, iOS & Desktop)
(function initDopenPwaInstaller() {
  if (window._dopenPwaInitialized) return;
  window._dopenPwaInitialized = true;

  // 1. Registrasi Service Worker
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js?v=1', { scope: './' })
        .then((reg) => {
          reg.update().catch(() => {});
        })
        .catch(() => {});
    });
  }

  // Cek apakah sudah berjalan sebagai aplikasi ter-install (Standalone)
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (isStandalone) return;

  // Cek apakah pengguna baru saja menutup banner (tahan 3 hari agar tidak mengganggu)
  const dismissedAt = Number(localStorage.getItem('dopen_pwa_dismissed_at') || 0);
  const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;
  if (dismissedAt && (Date.now() - dismissedAt) < THREE_DAYS_MS) return;

  let deferredPrompt = null;

  function removeBanner() {
    const el = document.getElementById('dopenPwaInstallBanner');
    if (el) el.remove();
  }

  function showInstallBanner(isIosGuide = false) {
    if (document.getElementById('dopenPwaInstallBanner')) return;

    const banner = document.createElement('div');
    banner.id = 'dopenPwaInstallBanner';
    banner.className = 'fixed inset-x-3 bottom-24 lg:inset-x-auto lg:right-5 lg:bottom-5 lg:w-[350px] z-[9990] bg-gradient-to-r from-[#051E4A] via-[#0B3E8C] to-[#1264D8] text-white border-2 border-amber-400 rounded-2xl p-3 shadow-2xl flex items-center gap-3';

    banner.innerHTML = `
      <img src="icon-dopen.png?v=2" alt="Dopen" class="w-11 h-11 rounded-xl bg-white p-0.5 border border-amber-400 shrink-0 object-cover shadow" />
      <div class="flex-1 min-w-0">
        <div class="font-black text-xs text-amber-300 leading-tight">Pasang Aplikasi Dopen</div>
        <div class="text-[10px] text-blue-100 leading-snug mt-0.5">
          ${isIosGuide
            ? 'Ketuk tombol Bagikan (Share) lalu pilih "Tambah ke Layar Utama".'
            : 'Akses lebih cepat, layar penuh & ringan langsung dari layar utama.'}
        </div>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        ${!isIosGuide ? `<button id="btnDopenPwaInstall" type="button" class="px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-900 font-black text-[11px] shadow active:scale-95 transition">Install</button>` : ''}
        <button id="btnDopenPwaClose" type="button" aria-label="Tutup" class="w-7 h-7 rounded-xl bg-white/15 hover:bg-white/25 text-white font-black text-xs flex items-center justify-center">✕</button>
      </div>
    `;

    document.body.appendChild(banner);

    const closeBtn = document.getElementById('btnDopenPwaClose');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        localStorage.setItem('dopen_pwa_dismissed_at', String(Date.now()));
        removeBanner();
      });
    }

    const installBtn = document.getElementById('btnDopenPwaInstall');
    if (installBtn) {
      installBtn.addEventListener('click', async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        deferredPrompt = null;
        removeBanner();
        if (choice && choice.outcome === 'accepted' && typeof showDopenToast === 'function') {
          showDopenToast('Aplikasi Dopen sedang dipasang ke layar utama!');
        }
      });
    }
  }

  // Event resmi Chrome / Edge / Android untuk install PWA
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    setTimeout(() => showInstallBanner(false), 1800);
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    removeBanner();
    localStorage.removeItem('dopen_pwa_dismissed_at');
  });

  // Panduan khusus iPhone/iPad (Safari tidak punya beforeinstallprompt)
  const ua = window.navigator.userAgent.toLowerCase();
  const isIos = /iphone|ipad|ipod/.test(ua);
  const isSafari = /safari/.test(ua) && !/crios|fxios|edgios/.test(ua);
  if (isIos && isSafari) {
    setTimeout(() => showInstallBanner(true), 2500);
  }
})();
