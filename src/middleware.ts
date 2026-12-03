import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database";
import { getSupabaseConfig } from "@/lib/supabase/config";

function redirectWithCookies(
  pathname: string,
  request: NextRequest,
  sourceResponse: NextResponse
) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  const redirectResponse = NextResponse.redirect(url);
  sourceResponse.cookies.getAll().forEach((cookie) => {
    redirectResponse.cookies.set(cookie);
  });
  return redirectResponse;
}

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const { url: supabaseUrl, anonKey: supabaseAnonKey } = getSupabaseConfig();

  if (!supabaseUrl || !supabaseAnonKey) {
    return supabaseResponse;
  }

  const supabase = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isApiRoute = pathname.startsWith("/api/");
  const isAuthRoute = pathname === "/login" || pathname === "/register";
  const isWaitingRoute = pathname === "/waiting-approval";
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");

  if (isApiRoute) {
    return supabaseResponse;
  }

  // Pengguna belum login hanya boleh mengakses /login dan /register
  if (!user) {
    if (isAuthRoute) {
      return supabaseResponse;
    }
    return redirectWithCookies("/login", request, supabaseResponse);
  }

  // Ambil role & status akun dari tabel profiles
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, status")
    .eq("id", user.id)
    .maybeSingle();

  // Pengguna login berstatus pending atau rejected diarahkan ke /waiting-approval
  if (
    !profile ||
    profile.status === "pending" ||
    profile.status === "rejected"
  ) {
    if (isWaitingRoute) {
      return supabaseResponse;
    }
    return redirectWithCookies("/waiting-approval", request, supabaseResponse);
  }

  // Pengguna aktif tidak perlu kembali ke halaman auth / waiting-approval atau root
  if (pathname === "/" || isAuthRoute || isWaitingRoute) {
    return redirectWithCookies("/dashboard", request, supabaseResponse);
  }

  // Route /admin/* hanya untuk status === 'active' dan role admin / super_admin
  if (isAdminRoute) {
    const isAdminUser =
      profile.status === "active" &&
      (profile.role === "admin" || profile.role === "super_admin");

    if (!isAdminUser) {
      return redirectWithCookies("/dashboard", request, supabaseResponse);
    }

    const isSuperAdminOnlyRoute =
      pathname === "/admin/pengaturan" ||
      pathname.startsWith("/admin/pengaturan/");

    if (isSuperAdminOnlyRoute && profile.role !== "super_admin") {
      return redirectWithCookies("/admin", request, supabaseResponse);
    }
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.json|sw.js|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
