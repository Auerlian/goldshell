// confirm: public endpoint behind the friend confirmation link (no account needed).
//
// POST { t: token }                         -> details of the debt
// POST { t: token, action: "confirmed" | "disputed" } -> records the friend's answer
//
// The raw token only exists in the shared link; the database stores its SHA-256 hash.
// Deploy with --no-verify-jwt.
import { admin, cors, json, sha256Hex } from "../_shared/http.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);

  let body: { t?: string; action?: string };
  try { body = await req.json(); } catch { return json(req, { error: "bad_json" }, 400); }
  const token = String(body.t ?? "");
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(token)) return json(req, { error: "invalid_link" }, 404);

  const db = admin();
  const hash = await sha256Hex(token);
  const { data: link } = await db.from("confirm_links").select("*").eq("token_hash", hash).maybeSingle();
  if (!link || new Date(link.expires_at) < new Date()) return json(req, { error: "invalid_link" }, 404);

  const { data: rec } = await db.from("user_records").select("data")
    .eq("owner_id", link.owner_id).eq("kind", "informal").eq("id", link.record_id).maybeSingle();
  if (!rec) return json(req, { error: "invalid_link" }, 404);
  const r = rec.data as Record<string, unknown>;

  const { data: owner } = await db.from("profiles")
    .select("display_name, bank_bin, bank_account, bank_name").eq("id", link.owner_id).maybeSingle();

  const action = body.action;
  if (action === "confirmed" || action === "disputed") {
    if (!link.responded_at && r.status === "pending") {
      const next = { ...r, status: action, respondedAt: new Date().toISOString() };
      await db.from("user_records").update({ data: next, updated_at: new Date().toISOString() })
        .eq("owner_id", link.owner_id).eq("kind", "informal").eq("id", link.record_id);
    }
    if (!link.responded_at) {
      await db.from("confirm_links").update({ responded_at: new Date().toISOString(), response: action }).eq("token_hash", hash);
    }
    return json(req, { ok: true, response: link.response ?? action });
  }

  // Only what the friend needs to see. No other records, no owner phone.
  return json(req, {
    ownerName: owner?.display_name || null,
    dir: r.dir,                  // "in": the friend owes the owner; "out": the owner owes the friend
    person: r.person,
    amount: r.amount,
    desc: r.desc,
    due: r.due ?? null,
    status: r.status,
    responded: link.response ?? null,
    // owner's receiving account, so the friend can pay by VietQR (only when the friend owes the owner)
    payTo: r.dir === "in" && owner?.bank_bin && owner?.bank_account
      ? { bin: owner.bank_bin, account: owner.bank_account, name: owner.bank_name ?? "" }
      : null,
  });
});
