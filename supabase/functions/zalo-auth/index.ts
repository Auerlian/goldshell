// zalo-auth: exchanges a Zalo OAuth v4 authorization code (PKCE) for a Supabase session.
//
// Request:  POST { code: string, code_verifier: string }
// Response: { access_token, refresh_token, expires_in, user: { id, name, avatar } }
//
// Secrets: ZALO_APP_ID, ZALO_APP_SECRET. Optional: AUTH_EMAIL_DOMAIN, ALLOWED_ORIGINS.
// Deploy with --no-verify-jwt (the caller is not signed in yet).
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { admin, cors, env, json } from "../_shared/http.ts";

const ZALO_TOKEN_URL = "https://oauth.zaloapp.com/v4/access_token";
const ZALO_ME_URL = "https://graph.zalo.me/v2.0/me?fields=id,name,picture";

// Supabase users need an email; we use a synthetic, never-mailed address keyed on the Zalo id.
const EMAIL_DOMAIN = Deno.env.get("AUTH_EMAIL_DOMAIN") ?? "zalo.goldshell.invalid";

type ZaloToken = { access_token?: string; error?: number | string; error_name?: string; error_description?: string };
type ZaloMe = { id?: string; name?: string; picture?: { data?: { url?: string } }; error?: number; message?: string };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);

  let body: { code?: string; code_verifier?: string };
  try { body = await req.json(); } catch { return json(req, { error: "bad_json" }, 400); }
  const code = String(body.code ?? "");
  const verifier = String(body.code_verifier ?? "");
  if (!code || code.length > 2048 || !/^[A-Za-z0-9\-._~]{43,128}$/.test(verifier)) {
    return json(req, { error: "bad_request" }, 400);
  }

  // 1. Code -> Zalo access token
  const tokenRes = await fetch(ZALO_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "secret_key": env("ZALO_APP_SECRET") },
    body: new URLSearchParams({ code, app_id: env("ZALO_APP_ID"), grant_type: "authorization_code", code_verifier: verifier }),
  });
  const tok = (await tokenRes.json().catch(() => ({}))) as ZaloToken;
  if (!tok.access_token) {
    console.error("zalo token error", tok.error, tok.error_name, tok.error_description);
    return json(req, { error: "zalo_token_failed" }, 401);
  }

  // 2. Zalo profile
  const meRes = await fetch(ZALO_ME_URL, { headers: { access_token: tok.access_token } });
  const me = (await meRes.json().catch(() => ({}))) as ZaloMe;
  if (!me.id || me.error) {
    console.error("zalo profile error", me.error, me.message);
    return json(req, { error: "zalo_profile_failed" }, 401);
  }
  const zaloId = String(me.id);
  const name = (me.name ?? "").slice(0, 60);
  const avatar = me.picture?.data?.url ?? null;
  const email = `zalo_${zaloId}@${EMAIL_DOMAIN}`;

  // 3. Find or create the Supabase user
  const db = admin();
  const { data: existing } = await db.from("profiles").select("id").eq("zalo_id", zaloId).maybeSingle();
  let userId = existing?.id as string | undefined;
  if (!userId) {
    const { data: created, error } = await db.auth.admin.createUser({
      email,
      email_confirm: true,
      app_metadata: { provider: "zalo", zalo_id: zaloId },
      user_metadata: { name, avatar_url: avatar },
    });
    // If the auth user already exists (earlier profile insert failed), generateLink below still finds it.
    if (error) console.warn("createUser:", error.message);
    userId = created?.user?.id;
  } else {
    // keep avatar fresh; never overwrite a name the user changed in Goldshell
    await db.from("profiles").update({ avatar_url: avatar, updated_at: new Date().toISOString() }).eq("id", userId);
  }

  // 4. Mint a session: one-time magic-link token (not emailed), verified server-side
  const { data: link, error: linkErr } = await db.auth.admin.generateLink({ type: "magiclink", email });
  const hashed = link?.properties?.hashed_token;
  if (linkErr || !hashed) {
    console.error("generateLink failed", linkErr?.message);
    return json(req, { error: "session_failed" }, 500);
  }
  userId = userId ?? link.user?.id;
  if (!userId) return json(req, { error: "user_create_failed" }, 500);
  if (!existing) {
    const { error: pErr } = await db.from("profiles").upsert({ id: userId, zalo_id: zaloId, display_name: name, avatar_url: avatar }, { onConflict: "id" });
    if (pErr) console.error("profile upsert failed", pErr.message);
  }
  const anon = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { auth: { persistSession: false } });
  const { data: verified, error: vErr } = await anon.auth.verifyOtp({ token_hash: hashed, type: "magiclink" });
  if (vErr || !verified.session) {
    console.error("verifyOtp failed", vErr?.message);
    return json(req, { error: "session_failed" }, 500);
  }

  return json(req, {
    access_token: verified.session.access_token,
    refresh_token: verified.session.refresh_token,
    expires_in: verified.session.expires_in,
    user: { id: userId, name, avatar },
  });
});
