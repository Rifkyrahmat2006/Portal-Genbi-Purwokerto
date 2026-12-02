/**
 * Mengambil dan menormalkan konfigurasi Supabase dari environment variables.
 * Menghapus akhiran `/rest/v1/` jika tidak sengaja tersalin dari Data API URL.
 */
export function getSupabaseConfig() {
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  const url = rawUrl
    ? rawUrl.replace(/\/rest\/v1\/?$/i, "").replace(/\/+$/, "")
    : undefined;

  return { url, anonKey };
}

