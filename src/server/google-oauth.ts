// Alur OAuth 2.0 authorization code + PKCE ke Google, tanpa pustaka tambahan.
import { createHash, randomBytes } from "node:crypto";

export const OAUTH_COOKIE = "genbi_google";
export const OAUTH_COOKIE_PATH = "/api/auth/google";
const AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

/** null bila login Google belum dikonfigurasi; tombolnya tidak ditampilkan. */
export function googleConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const appUrl = process.env.APP_URL?.trim().replace(/\/+$/, "");
  if (!clientId || !clientSecret || !appUrl) return null;
  return { clientId, clientSecret, appUrl, redirectUri: `${appUrl}/api/auth/google/callback` };
}

export type GoogleConfig = NonNullable<ReturnType<typeof googleConfig>>;

export interface OAuthFlow {
  mode: "login" | "link";
  state: string;
  nonce: string;
  verifier: string;
}

const random = () => randomBytes(32).toString("base64url");

export const newFlow = (mode: OAuthFlow["mode"]): OAuthFlow => ({
  mode,
  state: random(),
  nonce: random(),
  verifier: random(),
});

export function parseFlow(raw: string | undefined): OAuthFlow | null {
  try {
    const value = JSON.parse(raw ?? "") as OAuthFlow;
    const complete = [value.state, value.nonce, value.verifier].every((v) => typeof v === "string" && v.length > 20);
    return complete && (value.mode === "login" || value.mode === "link") ? value : null;
  } catch {
    return null;
  }
}

export function authorizationUrl(config: GoogleConfig, flow: OAuthFlow, loginHint?: string | null) {
  const url = new URL(AUTHORIZE_URL);
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: createHash("sha256").update(flow.verifier).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
    ...(loginHint ? { login_hint: loginHint } : {}),
  }).toString();
  return url.toString();
}

/**
 * Menukar kode dengan ID token. Token diterima langsung dari Google lewat TLS, sehingga
 * tanda tangannya tidak perlu diverifikasi ulang; klaimnya tetap diperiksa di services/google.ts.
 */
export async function exchangeCode(config: GoogleConfig, code: string, verifier: string): Promise<unknown> {
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Penukaran kode Google gagal (${response.status}).`);

  const { id_token: idToken } = (await response.json()) as { id_token?: string };
  const payload = idToken?.split(".")[1];
  if (!payload) throw new Error("ID token Google tidak ada.");
  return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
}
