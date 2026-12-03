-- ============================================================================
-- MIGRATION: SECURITY HARDENING (RBAC, SEARCH_PATH, SECURITY INVOKER, ANON REVOKE)
-- Jalankan script ini di Supabase Dashboard -> SQL Editor (bersifat idempoten).
-- ============================================================================

-- 1. Kunci search_path = public pada fungsi trigger dan SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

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

-- 2. Ubah v_member_scores agar memakai SECURITY INVOKER (mengikuti RLS pemanggil)
ALTER VIEW IF EXISTS public.v_member_scores SET (security_invoker = true);

-- 3. RPC Leaderboard Terkontrol (mengembalikan skor agregat saja untuk user aktif)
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

-- 4. Perketat RLS UPDATE pada public.profiles (Cegah privilege escalation)
DROP POLICY IF EXISTS "Users can update own basic profile" ON public.profiles;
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

DROP POLICY IF EXISTS "Admins can update member profiles" ON public.profiles;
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

-- 5. Cabut akses role anon ke tabel, view, sequence, dan fungsi sensitif di schema public
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon;
REVOKE ALL ON public.v_member_scores FROM anon;

REVOKE ALL ON FUNCTION public.get_leaderboard_scores() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_leaderboard_scores() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_active_user() TO authenticated;

-- 6. Batasi file_size_limit & allowed_mime_types di bucket Supabase Storage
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

