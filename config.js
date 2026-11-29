// config.js - Konfigurasi Koneksi Supabase & State Global Dopen
const SUPABASE_URL = 'https://yqjemzobmxylixjkchii.supabase.co/rest/v1/';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlxamVtem9ibXh5bGl4amtjaGlpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU3ODcyNzIsImV4cCI6MjExMTM2MzI3Mn0.j2xVSkpDB-rUgM__9B6hFrqiFBfi0FRVaF3-u-sLzF0';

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
