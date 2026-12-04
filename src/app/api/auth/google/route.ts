import { connection, NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { OAUTH_COOKIE, OAUTH_COOKIE_PATH, authorizationUrl, googleConfig, newFlow } from "@/server/google-oauth";
import { getActor } from "@/server/session";

/** Memulai alur Google: ?mode=link untuk menautkan (wajib sudah masuk), selain itu untuk login. */
export async function GET(request: NextRequest) {
  // Wajib: tanpa ini rute dijalankan saat build (variabel Google belum ada) dan hasil 404-nya disimpan
  await connection();
  const config = googleConfig();
  if (!config) return new Response("Not found", { status: 404 });

  const mode = request.nextUrl.searchParams.get("mode") === "link" ? "link" : "login";
  let loginHint: string | null = null;
  if (mode === "link") {
    const actor = await getActor();
    if (!actor) return NextResponse.redirect(`${config.appUrl}/login`);
    const [profile] = await db()
      .select({ email: profiles.campus_email })
      .from(profiles)
      .where(eq(profiles.id, actor.id))
      .limit(1);
    loginHint = profile?.email ?? null;
  }

  const flow = newFlow(mode);
  const response = NextResponse.redirect(authorizationUrl(config, flow, loginHint));
  response.cookies.set(OAUTH_COOKIE, JSON.stringify(flow), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: OAUTH_COOKIE_PATH,
    maxAge: 600,
  });
  return response;
}
