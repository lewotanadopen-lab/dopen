<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <meta name="theme-color" content="#1264D8" />
  <link rel="manifest" href="manifest.json?v=2" />
  <title>Dopen - Delivering Beyond Destinations</title>
  <link rel="icon" type="image/png" href="icon-dopen.png?v=2" />
  <link rel="apple-touch-icon" href="icon-dopen.png?v=2" />
  
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@500;600;700;800;900&display=swap" rel="stylesheet">
  
  <script src="https://cdn.tailwindcss.com"></script>
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
  <script src="https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js"></script>
  
  <script>
    tailwind.config = {
      theme: {
        extend: {
          fontFamily: {
            sans: ['Montserrat', 'sans-serif'],
          }
        }
      }
    }
  </script>

  <style>
    body { font-family: 'Montserrat', sans-serif; }
    .bg-dopen { background-color: #1264D8; }
    .bg-dopen-hero { background: linear-gradient(155deg, #051E4A 0%, #1264D8 55%, #1E78F5 100%); }
    .text-dopen { color: #1264D8; }
    .border-dopen { border-color: #1264D8; }
    
    @keyframes digiFloat {
      0%, 100% { transform: translateY(0px) scale(1); filter: drop-shadow(0 0 14px rgba(56, 189, 248, 0.75)) drop-shadow(0 12px 24px rgba(3, 15, 40, 0.8)); }
      50% { transform: translateY(-5px) scale(1.02); filter: drop-shadow(0 0 22px rgba(251, 191, 36, 0.85)) drop-shadow(0 16px 28px rgba(3, 15, 40, 0.9)); }
    }
    .logo-digitek {
      animation: digiFloat 3.6s ease-in-out infinite;
    }

    .glass-login-card {
      background: rgba(8, 34, 84, 0.45);
      backdrop-filter: blur(20px);
      -webkit-backdrop-filter: blur(20px);
      border: 1.5px solid rgba(251, 191, 36, 0.55);
      box-shadow: 0 22px 50px rgba(3, 14, 38, 0.65), inset 0 1px 1px rgba(255, 255, 255, 0.35);
    }
    .glass-input {
      background: rgba(255, 255, 255, 0.14);
      border: 1.5px solid rgba(255, 255, 255, 0.3);
      color: #FFFFFF;
      backdrop-filter: blur(8px);
    }
    .glass-input::placeholder { color: rgba(226, 232, 240, 0.8); }
    .glass-input:focus {
      background: rgba(255, 255, 255, 0.22);
      border-color: #FBBF24;
      outline: none;
    }
    .glass-input option {
      background-color: #0B3E8C;
      color: #FFFFFF;
    }

    .menu-emboss {
      background: linear-gradient(145deg, #ffffff, #f1f5f9);
      border: 1.5px solid #e2e8f0;
      box-shadow: 0 5px 12px rgba(15, 23, 42, 0.08), inset 0 2px 1px rgba(255, 255, 255, 0.95), inset 0 -2px 4px rgba(15, 23, 42, 0.05);
      transition: all 0.18s cubic-bezier(0.4, 0, 0.2, 1);
    }
    .menu-emboss:hover {
      transform: translateY(-3px);
      border-color: #F59E0B;
      box-shadow: 0 10px 20px rgba(18, 100, 216, 0.16), inset 0 2px 1px rgba(255, 255, 255, 1);
    }
    .menu-emboss:active {
      transform: translateY(1px) scale(0.96);
    }
    .menu-emboss-active {
      background: linear-gradient(145deg, #EFF6FF, #FFFBEB) !important;
      border: 2px solid #F59E0B !important;
      box-shadow: 0 8px 18px rgba(245, 158, 11, 0.26), inset 0 2px 2px rgba(255, 255, 255, 1) !important;
      transform: translateY(-2px);
    }

    /* Floating Bottom Navigation Biru Soft Semi-Transparan */
    .floating-nav-dock {
      background: rgba(219, 234, 254, 0.78);
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
      border: 1.5px solid rgba(147, 197, 253, 0.85);
      box-shadow: 0 10px 28px rgba(18, 100, 216, 0.16), inset 0 1px 1px rgba(255, 255, 255, 0.9);
    }
    .nav-pill-active {
      background: rgba(18, 100, 216, 0.14);
      color: #1264D8 !important;
      border: 1.5px solid rgba(245, 158, 11, 0.85);
      box-shadow: 0 4px 12px rgba(18, 100, 216, 0.15);
      transform: translateY(-3px);
    }

    #map { height: 42vh; width: 100%; z-index: 1; }
    @media (min-width: 1024px) {
      #map { height: 100vh; }
    }
  </style>
</head>
<body class="bg-slate-100 text-slate-800 pb-28 lg:pb-0">

  <!-- HALAMAN LOGIN -->
  <main id="authSection" class="min-h-screen bg-dopen-hero bg-cover bg-center relative flex flex-col justify-center items-center px-5 py-8">
    <div id="loginBgOverlay" class="absolute inset-0 bg-gradient-to-b from-[#051E4A]/75 via-[#1264D8]/60 to-[#051E4A]/85 pointer-events-none"></div>

    <div class="w-full max-w-md relative z-10">
      <div class="text-center mb-6">
        <canvas id="cleanLogoCanvas" class="h-24 md:h-28 w-auto mx-auto logo-digitek mb-2"></canvas>
        <img id="rawLogoSource" src="logo-dopen.png?v=2" alt="Logo Dopen" crossorigin="anonymous" class="hidden" />
        <p class="text-[11px] font-extrabold text-amber-300 tracking-[0.22em] uppercase drop-shadow">Delivering Beyond Destinations</p>
      </div>

      <div class="glass-login-card rounded-3xl p-6">
        <h2 id="authTitle" class="text-xl font-extrabold text-white text-center mb-5 tracking-wide drop-shadow">Masuk Akun</h2>

        <div id="registerFields" class="hidden space-y-3.5 mb-3.5">
          <input id="regName" type="text" placeholder="Nama Lengkap" class="w-full px-4 py-3.5 rounded-2xl text-sm font-semibold glass-input transition" />
          <input id="regPhone" type="tel" placeholder="Nomor WhatsApp (08...)" class="w-full px-4 py-3.5 rounded-2xl text-sm font-semibold glass-input transition" />
          <select id="regRole" class="w-full px-4 py-3.5 rounded-2xl text-sm font-bold glass-input transition">
            <option value="customer">Penumpang / Pembeli</option>
            <option value="driver">Mitra Pengantar (Driver)</option>
            <option value="merchant">Mitra Pasar / UMKM</option>
          </select>
        </div>

        <div class="space-y-3.5">
          <input id="emailInput" type="email" placeholder="Email" class="w-full px-4 py-3.5 rounded-2xl text-sm font-semibold glass-input transition" />
          <input id="passwordInput" type="password" placeholder="Password" class="w-full px-4 py-3.5 rounded-2xl text-sm font-semibold glass-input transition" />
        </div>

        <p id="authMessage" class="text-xs font-bold text-amber-200 bg-slate-900/60 border border-amber-400/60 rounded-xl px-3 py-2 mt-3 hidden"></p>

        <button id="btnSubmitAuth" onclick="handleAuth()" class="w-full bg-gradient-to-r from-[#1264D8] to-[#1D75F2] hover:from-blue-700 hover:to-blue-600 text-white font-extrabold py-4 rounded-2xl mt-5 text-base border-2 border-amber-400 shadow-[0_10px_25px_rgba(245,158,11,0.35)] transition active:scale-[0.98]">
          Masuk
        </button>

        <div class="text-center mt-5 pt-4 border-t border-white/20">
          <span id="toggleText" class="text-xs text-blue-100 font-medium">Belum punya akun?</span>
          <button onclick="toggleAuthMode()" id="toggleBtn" class="text-sm text-amber-300 font-extrabold ml-1.5 underline decoration-amber-400 decoration-2">Daftar Baru</button>
        </div>
      </div>
    </div>
  </main>

  <!-- HALAMAN UTAMA APLIKASI -->
  <section id="appSection" class="hidden">
    <div class="lg:flex lg:h-screen lg:overflow-hidden">
      <aside id="desktopSidebar" class="hidden lg:flex lg:flex-col lg:w-64 bg-dopen text-white p-4 justify-between shrink-0 border-r-2 border-amber-400 transition-all">
        <div>
          <div class="flex items-center justify-between px-1 mb-6">
            <img src="logo-dopen.png?v=2" alt="Dopen" class="h-10 w-auto object-contain logo-digitek" />
            <button onclick="toggleDesktopSidebar()" title="Sembunyikan Menu" class="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 text-white font-bold text-sm">
              ✕
            </button>
          </div>
          <div id="desktopNavItems" class="space-y-2"></div>
        </div>
        <div class="text-[11px] text-amber-200/90 px-2 pt-3 border-t border-blue-400/40 font-semibold">
          Dopen • v2.1 Multi-Stop & QR
        </div>
      </aside>

      <div id="rolePanel" class="order-2 lg:order-1 w-full lg:w-[460px] lg:shrink-0 p-4 -mt-5 lg:mt-0 relative z-10 bg-white rounded-t-3xl lg:rounded-none shadow-2xl lg:shadow-none border-t-2 border-amber-400 lg:border-t-0 lg:border-r lg:border-slate-200 min-h-[58vh] lg:h-full lg:overflow-y-auto"></div>

      <div id="mapWrapper" class="order-1 lg:order-2 flex-1 relative">
        <div id="map"></div>
      </div>
    </div>
  </section>

  <!-- FLOATING DOCK NAVIGATION BIRU SOFT SEMI-TRANSPARAN -->
  <nav id="bottomNav" class="hidden lg:hidden fixed bottom-3 left-3 right-3 rounded-3xl floating-nav-dock p-1.5 z-50 flex items-center justify-between"></nav>

  <!-- MODAL KAMERA SCANNER QR DOPEN PAY (UNTUK DRIVER) -->
  <div id="qrScannerModal" class="hidden fixed inset-0 bg-slate-950/90 backdrop-blur-md z-[60] flex flex-col justify-center items-center p-5">
    <div class="w-full max-w-sm bg-white rounded-3xl p-5 border-2 border-amber-400 shadow-2xl text-center">
      <div class="font-extrabold text-base text-dopen mb-1">Scan QR Dopen Pay</div>
      <p class="text-xs text-slate-500 mb-3">Arahkan kamera ke kode QR di layar HP Pelanggan</p>
      <div id="qrReaderBox" class="w-full rounded-2xl overflow-hidden border-2 border-dopen bg-black"></div>
      <button onclick="stopDopenQrScanner()" class="mt-4 w-full bg-slate-800 text-white font-extrabold py-3 rounded-2xl text-sm">
        Tutup Kamera
      </button>
    </div>
  </div>

  <!-- MODAL BAYAR QR DOPEN PAY (UNTUK CUSTOMER) -->
  <div id="customerQrModal" class="hidden fixed inset-0 bg-slate-950/85 backdrop-blur-md z-[60] flex flex-col justify-center items-center p-5">
    <div id="customerQrModalContent" class="w-full max-w-sm bg-white rounded-3xl p-5 border-2 border-amber-400 shadow-2xl text-center"></div>
  </div>

  <script src="config.js"></script>
  <script src="map.js"></script>
  <script src="app.js"></script>
</body>
</html>
