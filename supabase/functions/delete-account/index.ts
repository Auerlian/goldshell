// delete-account: permanently deletes the signed-in user's account and personal data.
// Personal tables cascade from auth.users. In shared groups the member row stays
// (so other members' balances still add up) but is anonymised.
import { admin, cors, json, requireUser } from "../_shared/http.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);
  const user = await requireUser(req);
  if (!user) return json(req, { error: "unauthorized" }, 401);

  const db = admin();
  const { error: mErr } = await db.from("group_members")
    .update({ display_name: "Deleted user", email: null, bank_bin: null, bank_account: null, bank_name: null })
    .eq("user_id", user.id);
  if (mErr) return json(req, { error: "anonymise_failed" }, 500);

  const { error } = await db.auth.admin.deleteUser(user.id);
  if (error) return json(req, { error: "delete_failed" }, 500);
  return json(req, { ok: true });
});
