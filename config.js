// config.js - Konfigurasi Koneksi Supabase & State Global Dopen
const SUPABASE_URL = 'GANTI_DENGAN_PROJECT_URL_SUPABASE_KAMU';
const SUPABASE_ANON_KEY = 'GANTI_DENGAN_ANON_PUBLIC_KEY_SUPABASE_KAMU';

window.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

window.DOPEN_STATE = {
  user: null,
  profile: null,
  allZones: [],
  activeZone: null,
  selectedService: 'ojek_motor',
  pickupCoords: { lat: -10.1772, lng: 123.6070 }, // Default Kota Kupang
  dropoffCoords: null,
  distanceKm: 0,
  grossFare: 0,
  discount: 0,
  finalFare: 0,
  promoId: null,
  activeOrder: null,
  isDriverOnline: false,
  currentTab: 'home'
};
