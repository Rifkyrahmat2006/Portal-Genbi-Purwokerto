-- ============================================================================
-- SKEMA DATABASE SUPABASE (POSTGRESQL)
-- Sistem Informasi Absensi & Tracking Keaktifan GenBI Komisariat UMP
-- ============================================================================
-- Petunjuk: Jalankan seluruh script ini melalui SQL Editor di Dashboard Supabase.
-- ============================================================================

-- 1. CUSTOM ENUM TYPES
CREATE TYPE public.user_role AS ENUM ('member', 'admin', 'super_admin');
CREATE TYPE public.account_status AS ENUM ('pending', 'active', 'inactive', 'rejected');
CREATE TYPE public.event_category AS ENUM ('rapat', 'proker', 'kegiatan_bi', 'nasional', 'lainnya');
CREATE TYPE public.attendance_status AS ENUM ('hadir', 'izin', 'sakit', 'alpha');
CREATE TYPE public.attendance_method AS ENUM ('qr_scan', 'manual', 'selfie_gps');
CREATE TYPE public.verification_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE public.achievement_level AS ENUM ('universitas', 'kabupaten', 'provinsi', 'nasional', 'internasional');
CREATE TYPE public.busyness_type AS ENUM ('magang', 'kkn', 'kerja', 'organisasi', 'pertukaran_pelajar', 'lainnya');

-- ============================================================================
-- 2. TABLES
-- ============================================================================

-- A. Konfigurasi Periode & Bobot Penilaian
CREATE TABLE public.scoring_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_name TEXT NOT NULL UNIQUE, -- Contoh: '2026/2027'
  is_active BOOLEAN NOT NULL DEFAULT true,
  weight_attendance NUMERIC(4,2) NOT NULL DEFAULT 0.40,
  weight_medsos NUMERIC(4,2) NOT NULL DEFAULT 0.30,
  weight_achievement NUMERIC(4,2) NOT NULL DEFAULT 0.20,
  weight_participation NUMERIC(4,2) NOT NULL DEFAULT 0.10,
  target_medsos_reports INT NOT NULL DEFAULT 12, -- Target jumlah laporan wajib dalam 1 periode
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT weights_sum_check CHECK (
    weight_attendance + weight_medsos + weight_achievement + weight_participation = 1.00
  )
);

-- B. Profil Anggota (Terhubung dengan auth.users Supabase)
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nim TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  faculty_code TEXT NOT NULL,
  faculty_name TEXT NOT NULL,
  prodi_code TEXT NOT NULL,
  prodi_name TEXT NOT NULL,
  degree TEXT NOT NULL DEFAULT 'S1', -- D3, D4, S1
  division TEXT NOT NULL, -- Pendidikan, Kewirausahaan, Lingkungan Hidup, dll.
  batch_year INT NOT NULL, -- Tahun angkatan penerima GenBI (misal: 2025, 2026)
  whatsapp TEXT,
  personal_email TEXT,
  avatar_url TEXT,
  role public.user_role NOT NULL DEFAULT 'member',
  status public.account_status NOT NULL DEFAULT 'pending',
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- C. Kegiatan / Event
CREATE TABLE public.events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  category public.event_category NOT NULL DEFAULT 'proker',
  location TEXT NOT NULL,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  radius_meters INT NOT NULL DEFAULT 100,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  qr_token TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(16), 'hex'),
  qr_expires_at TIMESTAMPTZ,
  target_type TEXT NOT NULL DEFAULT 'all' CHECK (target_type IN ('all', 'division', 'specific')),
  target_divisions TEXT[] DEFAULT '{}',
  is_mandatory BOOLEAN NOT NULL DEFAULT true,
  points_weight INT NOT NULL DEFAULT 10,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- D. Target Peserta Spesifik (Jika events.target_type = 'specific')
CREATE TABLE public.event_targets (
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  PRIMARY KEY (event_id, user_id)
);

-- E. Data Absensi
CREATE TABLE public.attendances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status public.attendance_status NOT NULL DEFAULT 'hadir',
  method public.attendance_method NOT NULL DEFAULT 'qr_scan',
  proof_url TEXT, -- URL foto bukti kehadiran / surat izin / surat sakit
  checkin_latitude DOUBLE PRECISION,
  checkin_longitude DOUBLE PRECISION,
  distance_meters NUMERIC(8,2),
  notes TEXT,
  verification_status public.verification_status NOT NULL DEFAULT 'pending',
  admin_notes TEXT,
  verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  checked_in_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (event_id, user_id)
);

-- F. Master Target Akun Media Sosial Wajib
CREATE TABLE public.medsos_targets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  platform TEXT NOT NULL CHECK (platform IN ('instagram', 'tiktok', 'youtube', 'linkedin', 'x', 'lainnya')),
  account_name TEXT NOT NULL, -- Contoh: 'KPwBI Purwokerto'
  account_handle TEXT NOT NULL, -- Contoh: '@bank_indonesia_purwokerto'
  account_url TEXT,
  instruction TEXT DEFAULT 'Follow, like, dan komentar pada unggahan terbaru bulan ini.',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- G. Laporan Media Sosial Bulanan (Wajib & Keaktifan Pribadi)
CREATE TABLE public.medsos_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  period_month TEXT NOT NULL CHECK (period_month ~ '^\d{4}-\d{2}$'), -- Format: 'YYYY-MM'
  report_type TEXT NOT NULL CHECK (report_type IN ('wajib', 'pribadi')),
  target_id UUID REFERENCES public.medsos_targets(id) ON DELETE SET NULL,
  platform TEXT NOT NULL,
  post_url TEXT, -- Wajib untuk keaktifan pribadi
  proof_url TEXT, -- Screenshot bukti interaksi wajib
  description TEXT,
  verification_status public.verification_status NOT NULL DEFAULT 'pending',
  admin_notes TEXT,
  verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- H. Data Prestasi Mahasiswa
CREATE TABLE public.achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  organizer TEXT NOT NULL,
  level public.achievement_level NOT NULL DEFAULT 'universitas',
  rank_achieved TEXT NOT NULL, -- Contoh: 'Juara 1', 'Finalis', 'Best Speaker'
  event_date DATE NOT NULL,
  certificate_url TEXT NOT NULL,
  verification_status public.verification_status NOT NULL DEFAULT 'pending',
  admin_notes TEXT,
  verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- I. Data Kesibukan Mahasiswa
CREATE TABLE public.busyness_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type public.busyness_type NOT NULL DEFAULT 'magang',
  institution_name TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE,
  description TEXT,
  proof_url TEXT,
  verification_status public.verification_status NOT NULL DEFAULT 'pending',
  admin_notes TEXT,
  verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- J. Pengumuman
CREATE TABLE public.announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  target_type TEXT NOT NULL DEFAULT 'all' CHECK (target_type IN ('all', 'division')),
  target_divisions TEXT[] DEFAULT '{}',
  is_pinned BOOLEAN NOT NULL DEFAULT false,
  attachment_url TEXT,
  expires_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- K. Polling / Voting
CREATE TABLE public.polls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  target_type TEXT NOT NULL DEFAULT 'all' CHECK (target_type IN ('all', 'division')),
  target_divisions TEXT[] DEFAULT '{}',
  is_anonymous BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  closes_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.poll_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id UUID NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  option_text TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0
);

CREATE TABLE public.poll_votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id UUID NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  option_id UUID NOT NULL REFERENCES public.poll_options(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  voted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (poll_id, user_id)
);

-- ============================================================================
-- 3. INDEXES UNTUK PERFORMA QUERY
-- ============================================================================
CREATE INDEX idx_profiles_status ON public.profiles(status);
CREATE INDEX idx_profiles_division ON public.profiles(division);
CREATE INDEX idx_events_start_time ON public.events(start_time DESC);
CREATE INDEX idx_attendances_user_id ON public.attendances(user_id);
CREATE INDEX idx_attendances_event_id ON public.attendances(event_id);
CREATE INDEX idx_medsos_reports_user_month ON public.medsos_reports(user_id, period_month);
CREATE INDEX idx_achievements_user_id ON public.achievements(user_id);
CREATE INDEX idx_busyness_user_id ON public.busyness_records(user_id);
CREATE INDEX idx_poll_votes_poll_id ON public.poll_votes(poll_id);

-- ============================================================================
-- 4. FUNCTIONS & TRIGGERS
-- ============================================================================

-- Trigger otomatis memperbarui kolom updated_at
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER trg_scoring_configs_updated BEFORE UPDATE ON public.scoring_configs FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_events_updated BEFORE UPDATE ON public.events FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_attendances_updated BEFORE UPDATE ON public.attendances FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_medsos_reports_updated BEFORE UPDATE ON public.medsos_reports FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_achievements_updated BEFORE UPDATE ON public.achievements FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_busyness_updated BEFORE UPDATE ON public.busyness_records FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_announcements_updated BEFORE UPDATE ON public.announcements FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_polls_updated BEFORE UPDATE ON public.polls FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Helper Functions SECURITY DEFINER (Mencegah Infinite Recursion pada RLS & search_path dikunci)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND status = 'active'
      AND role IN ('admin', 'super_admin')
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND status = 'active'
      AND role = 'super_admin'
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public;

CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND status = 'active'
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public;

-- ============================================================================
-- 5. VIEW PERHITUNGAN SKOR KEAKTIFAN & LEADERBOARD (0 - 100)
-- ============================================================================
CREATE OR REPLACE VIEW public.v_member_scores
WITH (security_invoker = true) AS
WITH active_cfg AS (
  SELECT * FROM public.scoring_configs WHERE is_active = true LIMIT 1
),
total_mandatory_events AS (
  SELECT GREATEST(COUNT(*), 1)::NUMERIC AS cnt FROM public.events WHERE is_mandatory = true
),
total_polls AS (
  SELECT GREATEST(COUNT(*), 1)::NUMERIC AS cnt FROM public.polls
),
stats AS (
  SELECT
    p.id AS user_id,
    p.nim,
    p.full_name,
    p.faculty_name,
    p.prodi_name,
    p.division,
    p.avatar_url,
    COALESCE((
      SELECT COUNT(*) FROM public.attendances a
      WHERE a.user_id = p.id AND a.status = 'hadir' AND a.verification_status = 'approved'
    ), 0) AS hadir_count,
    COALESCE((
      SELECT COUNT(*) FROM public.medsos_reports m
      WHERE m.user_id = p.id AND m.report_type = 'wajib' AND m.verification_status = 'approved'
    ), 0) AS medsos_wajib_count,
    COALESCE((
      SELECT COUNT(*) FROM public.medsos_reports m
      WHERE m.user_id = p.id AND m.report_type = 'pribadi' AND m.verification_status = 'approved'
    ), 0) AS medsos_pribadi_count,
    COALESCE((
      SELECT COUNT(*) FROM public.achievements ac
      WHERE ac.user_id = p.id AND ac.verification_status = 'approved'
    ), 0) AS achievement_count,
    COALESCE((
      SELECT COUNT(*) FROM public.poll_votes pv
      WHERE pv.user_id = p.id
    ), 0) AS poll_vote_count
  FROM public.profiles p
  WHERE p.status = 'active'
)
SELECT
  s.*,
  ROUND(LEAST(100, (s.hadir_count::NUMERIC / tme.cnt) * 100), 2) AS score_attendance,
  ROUND(LEAST(100, (s.medsos_wajib_count::NUMERIC / GREATEST(cfg.target_medsos_reports, 1)) * 100), 2) AS score_medsos,
  ROUND(LEAST(100, (s.achievement_count * 40) + (s.medsos_pribadi_count * 15)), 2) AS score_achievement,
  ROUND(LEAST(100, (s.poll_vote_count::NUMERIC / tp.cnt) * 100), 2) AS score_participation,
  ROUND(
    (cfg.weight_attendance * LEAST(100, (s.hadir_count::NUMERIC / tme.cnt) * 100)) +
    (cfg.weight_medsos * LEAST(100, (s.medsos_wajib_count::NUMERIC / GREATEST(cfg.target_medsos_reports, 1)) * 100)) +
    (cfg.weight_achievement * LEAST(100, (s.achievement_count * 40) + (s.medsos_pribadi_count * 15))) +
    (cfg.weight_participation * LEAST(100, (s.poll_vote_count::NUMERIC / tp.cnt) * 100)),
    2
  ) AS total_score
FROM stats s
CROSS JOIN active_cfg cfg
CROSS JOIN total_mandatory_events tme
CROSS JOIN total_polls tp
ORDER BY total_score DESC, s.full_name ASC;

-- RPC Agregat Leaderboard Terkontrol (mengembalikan skor agregat saja untuk anggota aktif)
CREATE OR REPLACE FUNCTION public.get_leaderboard_scores()
RETURNS SETOF public.v_member_scores AS $$
BEGIN
  IF NOT public.is_active_user() THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT *
  FROM public.v_member_scores
  ORDER BY total_score DESC, full_name ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public;

-- ============================================================================
-- 6. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
ALTER TABLE public.scoring_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medsos_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medsos_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.busyness_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_votes ENABLE ROW LEVEL SECURITY;

-- Policies: scoring_configs
CREATE POLICY "Active users can view scoring configs" ON public.scoring_configs
  FOR SELECT USING (public.is_active_user());
CREATE POLICY "Super admins manage scoring configs" ON public.scoring_configs
  FOR ALL USING (public.is_super_admin());

-- Policies: profiles
CREATE POLICY "Users can view own profile" ON public.profiles
  FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Active users can view active directory" ON public.profiles
  FOR SELECT USING (public.is_active_user() AND status = 'active');
CREATE POLICY "Admins can view all profiles" ON public.profiles
  FOR SELECT USING (public.is_admin());
CREATE POLICY "Users can insert own profile on register" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id AND role = 'member' AND status = 'pending');
CREATE POLICY "Users can update own basic profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id AND public.is_active_user())
  WITH CHECK (
    auth.uid() = id
    AND public.is_active_user()
    AND EXISTS (
      SELECT 1
      FROM public.profiles existing_p
      WHERE existing_p.id = auth.uid()
        AND profiles.role = existing_p.role
        AND profiles.status = existing_p.status
        AND profiles.nim = existing_p.nim
        AND profiles.faculty_code = existing_p.faculty_code
        AND profiles.faculty_name = existing_p.faculty_name
        AND profiles.prodi_code = existing_p.prodi_code
        AND profiles.prodi_name = existing_p.prodi_name
        AND profiles.degree = existing_p.degree
        AND profiles.division = existing_p.division
        AND profiles.batch_year = existing_p.batch_year
        AND profiles.approved_by IS NOT DISTINCT FROM existing_p.approved_by
        AND profiles.approved_at IS NOT DISTINCT FROM existing_p.approved_at
    )
  );
CREATE POLICY "Admins can update member profiles" ON public.profiles
  FOR UPDATE USING (
    public.is_super_admin()
    OR (public.is_admin() AND role <> 'super_admin')
  )
  WITH CHECK (
    public.is_super_admin()
    OR (
      public.is_admin()
      AND role <> 'super_admin'
      AND role = (SELECT p.role FROM public.profiles p WHERE p.id = profiles.id)
    )
  );

-- Policies: events & event_targets
CREATE POLICY "Active users can view events" ON public.events
  FOR SELECT USING (public.is_active_user());
CREATE POLICY "Admins manage events" ON public.events
  FOR ALL USING (public.is_admin());

CREATE POLICY "Active users can view event targets" ON public.event_targets
  FOR SELECT USING (public.is_active_user());
CREATE POLICY "Admins manage event targets" ON public.event_targets
  FOR ALL USING (public.is_admin());

-- Policies: attendances
CREATE POLICY "Users view own attendances" ON public.attendances
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins view all attendances" ON public.attendances
  FOR SELECT USING (public.is_admin());
CREATE POLICY "Active users submit own attendance" ON public.attendances
  FOR INSERT WITH CHECK (auth.uid() = user_id AND public.is_active_user());
CREATE POLICY "Admins update/delete attendances" ON public.attendances
  FOR ALL USING (public.is_admin());

-- Policies: medsos_targets & medsos_reports
CREATE POLICY "Active users view medsos targets" ON public.medsos_targets
  FOR SELECT USING (public.is_active_user());
CREATE POLICY "Admins manage medsos targets" ON public.medsos_targets
  FOR ALL USING (public.is_admin());

CREATE POLICY "Users manage own medsos reports" ON public.medsos_reports
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own medsos reports" ON public.medsos_reports
  FOR INSERT WITH CHECK (auth.uid() = user_id AND public.is_active_user() AND verification_status = 'pending');
CREATE POLICY "Users update rejected/pending own medsos reports" ON public.medsos_reports
  FOR UPDATE USING (auth.uid() = user_id AND verification_status IN ('pending', 'rejected'))
  WITH CHECK (auth.uid() = user_id AND verification_status = 'pending');
CREATE POLICY "Admins manage all medsos reports" ON public.medsos_reports
  FOR ALL USING (public.is_admin());

-- Policies: achievements
CREATE POLICY "Users view own achievements" ON public.achievements
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own achievements" ON public.achievements
  FOR INSERT WITH CHECK (auth.uid() = user_id AND public.is_active_user() AND verification_status = 'pending');
CREATE POLICY "Users update pending/rejected achievements" ON public.achievements
  FOR UPDATE USING (auth.uid() = user_id AND verification_status IN ('pending', 'rejected'))
  WITH CHECK (auth.uid() = user_id AND verification_status = 'pending');
CREATE POLICY "Admins manage all achievements" ON public.achievements
  FOR ALL USING (public.is_admin());

-- Policies: busyness_records
CREATE POLICY "Users view own busyness" ON public.busyness_records
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own busyness" ON public.busyness_records
  FOR INSERT WITH CHECK (auth.uid() = user_id AND public.is_active_user() AND verification_status = 'pending');
CREATE POLICY "Users update pending/rejected busyness" ON public.busyness_records
  FOR UPDATE USING (auth.uid() = user_id AND verification_status IN ('pending', 'rejected'))
  WITH CHECK (auth.uid() = user_id AND verification_status = 'pending');
CREATE POLICY "Admins manage all busyness" ON public.busyness_records
  FOR ALL USING (public.is_admin());

-- Policies: announcements
CREATE POLICY "Active users view announcements" ON public.announcements
  FOR SELECT USING (public.is_active_user());
CREATE POLICY "Admins manage announcements" ON public.announcements
  FOR ALL USING (public.is_admin());

-- Policies: polls, poll_options, poll_votes
CREATE POLICY "Active users view polls" ON public.polls
  FOR SELECT USING (public.is_active_user());
CREATE POLICY "Admins manage polls" ON public.polls
  FOR ALL USING (public.is_admin());

CREATE POLICY "Active users view poll options" ON public.poll_options
  FOR SELECT USING (public.is_active_user());
CREATE POLICY "Admins manage poll options" ON public.poll_options
  FOR ALL USING (public.is_admin());

CREATE POLICY "Active users view poll votes" ON public.poll_votes
  FOR SELECT USING (public.is_active_user());
CREATE POLICY "Active users submit one vote" ON public.poll_votes
  FOR INSERT WITH CHECK (auth.uid() = user_id AND public.is_active_user());
CREATE POLICY "Admins manage poll votes" ON public.poll_votes
  FOR ALL USING (public.is_admin());

-- ============================================================================
-- 7. STORAGE BUCKETS & POLICIES
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('avatars', 'avatars', true, 1048576, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('attendance-proofs', 'attendance-proofs', false, 1048576, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('medsos-proofs', 'medsos-proofs', false, 1048576, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('certificates', 'certificates', false, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('busyness-proofs', 'busyness-proofs', false, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Catatan Struktur Folder Upload di Frontend:
-- Gunakan path: `{user_id}/{nama_file}` agar policy kepemilikan file bekerja akurat.

CREATE POLICY "Public avatars read" ON storage.objects
  FOR SELECT USING (bucket_id = 'avatars');

CREATE POLICY "Users upload own files" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id IN ('avatars', 'attendance-proofs', 'medsos-proofs', 'certificates', 'busyness-proofs')
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users and admins read private proofs" ON storage.objects
  FOR SELECT USING (
    bucket_id IN ('attendance-proofs', 'medsos-proofs', 'certificates', 'busyness-proofs')
    AND (auth.uid()::text = (storage.foldername(name))[1] OR public.is_admin())
  );

CREATE POLICY "Users delete own files" ON storage.objects
  FOR DELETE USING (
    bucket_id IN ('avatars', 'attendance-proofs', 'medsos-proofs', 'certificates', 'busyness-proofs')
    AND (auth.uid()::text = (storage.foldername(name))[1] OR public.is_admin())
  );

-- ============================================================================
-- 8. HARDENING HAK AKSES ANON & AUTHENTICATED
-- ============================================================================
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon;
REVOKE ALL ON public.v_member_scores FROM anon;

REVOKE ALL ON FUNCTION public.get_leaderboard_scores() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_leaderboard_scores() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_active_user() TO authenticated;

-- ============================================================================
-- 9. SEED DATA AWAL GENBI UMP
-- ============================================================================
INSERT INTO public.scoring_configs (period_name, is_active, weight_attendance, weight_medsos, weight_achievement, weight_participation, target_medsos_reports)
VALUES ('2026/2027', true, 0.40, 0.30, 0.20, 0.10, 12)
ON CONFLICT (period_name) DO NOTHING;

INSERT INTO public.medsos_targets (platform, account_name, account_handle, instruction)
VALUES
  ('instagram', 'KPwBI Purwokerto', '@bank_indonesia_purwokerto', 'Follow, like, dan berikan komentar positif pada unggahan resmi KPwBI Purwokerto bulan ini.'),
  ('instagram', 'GenBI Purwokerto', '@genbipurwokerto', 'Follow, like, komentar, dan repost story informasi kegiatan GenBI Purwokerto.'),
  ('instagram', 'GenBI Komisariat UMP', '@genbi_ump', 'Follow, like, dan komentar pada unggahan resmi GenBI Komisariat UMP.'),
  ('youtube', 'Bank Indonesia Purwokerto', 'Bank Indonesia Purwokerto', 'Subscribe dan like konten edukasi terbaru dari KPwBI Purwokerto.');