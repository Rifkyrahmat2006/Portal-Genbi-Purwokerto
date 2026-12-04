import { cookies } from "next/headers";
import { connection, NextResponse, type NextRequest } from "next/server";
import { SafeAppError } from "@/lib/security-helpers";
import { OAUTH_COOKIE, OAUTH_COOKIE_PATH, exchangeCode, googleConfig, parseFlow } from "@/server/google-oauth";
import { consumeRateLimit } from "@/server/rate-limit";
import { importGoogleAvatar } from "@/server/services/google-avatar";
import { ipFrom } from "@/server/request";
import { GoogleAuthError, findGoogleLogin, linkGoogle, verifyClaims } from "@/server/services/google";
import { getActor, startSession } from "@/server/session";

export async function GET(request: NextRequest) {
  // Wajib: tanpa ini rute dijalankan saat build (variabel Google belum ada) dan hasil 404-nya disimpan
  await connection();
  const config = googleConfig();
  if (!config) return new Response("Not found", { status: 404 });

  const store = await cookies();
  const flow = parseFlow(store.get(OAUTH_COOKIE)?.value);
  const params = request.nextUrl.searchParams;

  const finish = (path: string) => {
    const response = NextResponse.redirect(`${config.appUrl}${path}`);
    // Satu cookie alur hanya boleh dipakai sekali
    response.cookies.set(OAUTH_COOKIE, "", { path: OAUTH_COOKIE_PATH, maxAge: 0 });
    return response;
  };
  const page = flow?.mode === "link" ? "/profil" : "/login";

  try {
    await consumeRateLimit(`google:ip:${ipFrom(request.headers)}`, 60, 15 * 60);

    if (params.get("error")) return finish(`${page}?google=dibatalkan`);
    const code = params.get("code");
    // `state` harus cocok dengan cookie browser ini, agar login tidak bisa dipaksakan dari situs lain
    if (!flow || !code || params.get("state") !== flow.state) return finish(`${page}?google=gagal`);

    const claims = await exchangeCode(config, code, flow.verifier);
    const identity = verifyClaims(claims, { clientId: config.clientId, nonce: flow.nonce });

    if (flow.mode === "link") {
      const actor = await getActor();
      if (!actor) return finish("/login");
      await linkGoogle(actor, identity);
      await importGoogleAvatar(actor.id, identity.picture);
      return finish("/profil?google=tertaut");
    }

    const { userId, status } = await findGoogleLogin(identity);
    await startSession(userId);
    if (status === "active") await importGoogleAvatar(userId, identity.picture);
    return finish(status === "pending" || status === "rejected" ? "/waiting-approval" : "/dashboard");
  } catch (error) {
    if (error instanceof GoogleAuthError) return finish(`${page}?google=${error.code}`);
    if (!(error instanceof SafeAppError)) console.error(error);
    return finish(`${page}?google=gagal`);
  }
}
