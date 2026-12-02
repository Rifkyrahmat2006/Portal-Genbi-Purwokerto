-- ============================================================================
-- MIGRASI DATABASE: ABSENSI SELFIE KAMERA + GEOFENCING GPS
-- Jalankan script ini pada SQL Editor di Supabase Dashboard Anda.
-- ============================================================================

-- 1. Tambah nilai metode absensi 'selfie_gps' pada enum attendance_method
ALTER TYPE public.attendance_method ADD VALUE IF NOT EXISTS 'selfie_gps';

-- 2. Tambah kolom titik koordinat lokasi & radius toleransi pada tabel events
ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS radius_meters INT NOT NULL DEFAULT 100;

-- 3. Tambah kolom audit koordinat & jarak saat check-in pada tabel attendances
ALTER TABLE public.attendances
  ADD COLUMN IF NOT EXISTS checkin_latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS checkin_longitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS distance_meters NUMERIC(8, 2);

