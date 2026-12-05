import { NextResponse, type NextRequest } from "next/server";
import { isAdmin, isSuperAdmin } from "@/server/guard";
import { SESSION_COOKIE, findActorByToken } from "@/server/session-store";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Setiap API route memeriksa sesi dan perannya sendiri
  if (pathname.startsWith("/api/")) return NextResponse.next();

  const redirectTo = (target: string) => {
    const url = request.nextUrl.clone();
    url.pathname = target;
    url.search = "";
    return NextResponse.redirect(url);
  };

  const actor = await findActorByToken(request.cookies.get(SESSION_COOKIE)?.value);
  const isAuthRoute = pathname === "/login" || pathname === "/register";
  const isWaitingRoute = pathname === "/waiting-approval";

  // Server Action di halaman ini tidak boleh dialihkan: jawabannya akan hilang, misalnya "Cek Status"
  // tepat setelah akun disetujui. Setiap action memeriksa pelakunya sendiri.
  if ((isAuthRoute || isWaitingRoute) && request.headers.has("next-action")) return NextResponse.next();

  if (!actor) return isAuthRoute ? NextResponse.next() : redirectTo("/login");

  if (actor.status === "pending" || actor.status === "rejected") {
    return isWaitingRoute ? NextResponse.next() : redirectTo("/waiting-approval");
  }

  if (pathname === "/" || isAuthRoute || isWaitingRoute) return redirectTo("/dashboard");

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    if (!isAdmin(actor)) return redirectTo("/dashboard");
    const superOnly = ["/admin/pengaturan", "/admin/kampus"].some(
      (base) => pathname === base || pathname.startsWith(`${base}/`)
    );
    if (superOnly && !isSuperAdmin(actor)) return redirectTo("/admin");
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.json|sw.js|pwa-install.js|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
