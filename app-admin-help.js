// app-admin-help.js - Kamus Panduan SOP Built-in (Tombol Ikon '?' Minimalis di Dashboard Admin)
const DOPEN_HELP_GUIDES = {
  open_zone: {
    title: 'Panduan: Buka Wilayah & Poligon Geofencing',
    func: 'Membuka kota, kabupaten, atau pulau baru sebagai area layanan aktif Dopen.',
    steps: [
      'Untuk kabupaten NTT, pilih cepat di dropdown "Isi Otomatis Wilayah NTT" — atau ketik nama wilayah baru (misal: Waiwerang – Adonara).',
      'Isi "Grup Daratan" yang sama untuk wilayah bertetangga di 1 daratan (cth: Daratan Timor) agar driver bisa antar & narik balik lintas kota. Untuk pulau terpisah (cth: Pulau Adonara), beri nama grup pulau tersendiri agar tidak bocor menyeberang selat.',
      'Klik "Gambar Poligon Batas di Peta", aktifkan Mode Satelit, lalu klik mengelilingi pemukiman / jalan utama yang dilayani (minimal 3 titik), lalu Simpan.'
    ],
    note: 'Jika Poligon sudah digambar, batas layanan mengikuti lekuk garis poligon secara ketat (tidak meluber ke laut).'
  },
  rbac: {
    title: 'Panduan: Manajemen RBAC (Admin Kota & Kepala Bengkel)',
    func: 'Mengangkat atau mencabut jabatan operasional staf cabang tanpa membuka akses data rahasia Pusat.',
    steps: [
      'Minta calon Admin Kota atau Kepala Bengkel mendaftar akun biasa terlebih dahulu di halaman Login Dopen.',
      'Pilih akun tersebut di daftar pengguna, pilih wilayah tugasnya, lalu klik tombol "City Admin" atau "Kepala Bengkel".',
      'Minta yang bersangkutan Logout lalu Login ulang agar tampilan dashboard langsung berubah sesuai jabatan.'
    ],
    note: 'Kepala Bengkel mendapat tampilan khusus Mode HP (Scan QR, Kamera Watermark & Stok), sedangkan Admin Kota hanya bisa diakses di Komputer/Laptop.'
  },
  zone_ops: {
    title: 'Panduan: Kontrol Operasional & Dopen Pitstop per Kota',
    func: 'Mengatur poligon batas, mode pembagian order, jam rawan, layanan aktif, serta mengaktifkan Dopen Pitstop per wilayah.',
    steps: [
      'Klik "Gambar / Edit Poligon" kapan saja untuk memperluas area layanan saat jumlah driver bertambah.',
      'Centang "Aktifkan Dopen Pitstop" untuk memunculkan kartu Odometer Pintar & tombol QR Servis di HP seluruh Driver wilayah tersebut.',
      'Gunakan tombol "Pilih di Peta" pada Posko Bengkel jika ingin mengunci kamera validasi Kepala Bengkel hanya di radius 150 meter sekitar bengkel.'
    ],
    note: 'Klik tombol "Simpan Operasional" di bagian bawah kartu kota setiap kali selesai mengubah pengaturan.'
  },
  pricing_cfg: {
    title: 'Panduan: Kebijakan Tarif, Komisi, Dopen Kit & Pencairan Pusat',
    func: 'Pusat kendali tunggal untuk seluruh aturan harga, komisi platform, standar atribut Kit, stiker branding, dan bank utama per wilayah.',
    steps: [
      'Pilih wilayah di dropdown pojok kanan atas kartu.',
      'Sesuaikan Tarif Dasar, Tarif/KM, Komisi Motor/Mobil/UMKM, dan Plafon Kompensasi Anti-Fraud.',
      'Klik "Simpan Semua Kebijakan Pusat" di bagian bawah. Perubahan langsung berlaku otomatis untuk transaksi berikutnya.'
    ],
    note: 'Admin Kota hanya dapat melihat ringkasan SOP (Read-Only) dan tidak dapat mengubah harga maupun komisi.'
  },
  terrain_cfg: {
    title: 'Panduan: Zona Tarif Khusus (Jalan Rusak & Medan Berbukit)',
    func: 'Memberikan tambahan ongkos otomatis bagi driver jika titik jemput atau tujuan melewati jalan rusak atau tanjakan curam.',
    steps: [
      'Pilih wilayah, ketik nama lokasi/tanjakan, lalu pilih jenis medan dan besaran tambahan (% atau Rp).',
      'Klik "Pilih Titik di Peta" untuk menandai titik lokasi jalan rusak tanpa perlu mencari Latitude/Longitude manual.',
      'Atur radius kecil (0.5 – 2 KM) lalu klik "+ Tambah Zona Medan Khusus".'
    ],
    note: 'Tambahan ongkos otomatis dihitung oleh sistem saat pelanggan memesan melewati koordinat tersebut.'
  }
};

function dopenHelpBtn(key) {
  return `<button type="button" onclick="openDopenHelp('${key}')" title="Panduan penggunaan" class="w-6 h-6 rounded-full bg-amber-400/20 hover:bg-amber-400 text-dopen hover:text-slate-900 border border-amber-400 font-black text-[11px] inline-flex items-center justify-center shrink-0 transition active:scale-90">?</button>`;
}

function openDopenHelp(key) {
  const g = DOPEN_HELP_GUIDES[key];
  if (!g) return;
  const html = `
    <div class="text-left space-y-2.5 text-xs">
      <div class="p-2.5 bg-blue-50 border border-blue-200 rounded-xl text-slate-700 leading-relaxed">
        <strong class="text-dopen">Fungsi:</strong> ${g.func}
      </div>
      <div class="space-y-1.5">
        <div class="font-black text-slate-800">Langkah Penggunaan:</div>
        <ol class="list-decimal pl-4 space-y-1 text-slate-600 leading-relaxed">
          ${g.steps.map((s) => `<li>${s}</li>`).join('')}
        </ol>
      </div>
      <div class="p-2.5 bg-amber-50 border border-amber-300 rounded-xl text-[11px] text-amber-900 leading-relaxed">
        <strong>Catatan:</strong> ${g.note}
      </div>
    </div>
  `;
  if (typeof showDopenAlert === 'function') {
    showDopenAlert(g.title, html, 'Siap, Mengerti');
  }
}
