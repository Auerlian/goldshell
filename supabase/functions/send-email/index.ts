// send-email: emails sent on behalf of the signed-in user. Content is always built here from
// the database, never taken from the request, so this can't be used to send arbitrary mail.
//
// POST { type: "invite", group_id, member_id }
//   -> invites a placeholder group member who has an email address
// POST { type: "confirm", record_id, link, to }
//   -> sends a debt confirmation link; the link's token must belong to the caller and that record
//
// Replies go to the sender's own email. Limit: EMAIL_DAILY_LIMIT per user per day (default 20).
import { admin, cors, json, requireUser, sha256Hex } from "../_shared/http.ts";
import { esc, layout, sendEmail, validEmail, vnd } from "../_shared/email.ts";

const DAILY = Number(Deno.env.get("EMAIL_DAILY_LIMIT") ?? "20");
const SITE = (Deno.env.get("SITE_URL") ?? "https://goldshell.pages.dev").replace(/\/$/, "");
const desc = (d: unknown) => typeof d === "string" ? d : (d as { vi?: string; en?: string })?.vi ?? (d as { en?: string })?.en ?? "";
const fmtDate = (s?: string | null) => s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : "";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);
  const user = await requireUser(req);
  if (!user) return json(req, { error: "unauthorized" }, 401);
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json(req, { error: "bad_json" }, 400); }

  const db = admin();
  const { data: me } = await db.from("profiles").select("display_name, email").eq("id", user.id).maybeSingle();
  const myName = (me?.display_name || "Một người bạn").slice(0, 60);
  const replyTo = me?.email ? { email: me.email, name: myName } : undefined;

  let mail: Parameters<typeof sendEmail>[0];

  if (body.type === "invite") {
    const gid = String(body.group_id ?? ""), mid = String(body.member_id ?? "");
    // only group admins invite, and only for a pending invite they created through the app
    const { data: mine } = await db.from("group_members").select("id").eq("group_id", gid).eq("user_id", user.id).eq("status", "active").eq("role", "admin").maybeSingle();
    if (!mine) return json(req, { error: "not_admin" }, 403);
    const { data: m } = await db.from("group_members").select("display_name, email, user_id").eq("id", mid).eq("group_id", gid).maybeSingle();
    const { data: inv } = await db.from("group_invites").select("email").eq("group_id", gid).eq("member_id", mid).eq("status", "pending").maybeSingle();
    if (!m || m.user_id || !inv || !validEmail(inv.email)) return json(req, { error: "no_invite" }, 400);
    m.email = inv.email;
    const { data: g } = await db.from("groups").select("name, emoji").eq("id", gid).maybeSingle();
    if (!g) return json(req, { error: "not_found" }, 404);
    const url = `${SITE}/?tab=groups`;
    const title = `${myName} mời bạn vào nhóm “${g.name}”`;
    mail = {
      to: m.email, toName: m.display_name, replyTo,
      subject: `${title} · ${myName} invited you to “${g.name}”`,
      html: layout(title, `<p>${esc(myName)} đang dùng Goldshell để chia tiền trong nhóm <b>${esc(g.emoji)} ${esc(g.name)}</b>. Đăng nhập bằng Google với địa chỉ này (${esc(m.email)}), rồi bấm <b>Chấp nhận</b> trong mục Nhóm.</p>
        <p style="color:#7A766C">${esc(myName)} is using Goldshell to split costs in <b>${esc(g.name)}</b>. Sign in with Google with this address, then tap <b>Accept</b> under Groups.</p>`,
        { url, label: "Xem lời mời · View invite" }),
      text: `${title}\n${myName} invited you to "${g.name}" on Goldshell.\nSign in with Google using ${m.email} and accept it under Groups:\n${url}`,
    };
  } else if (body.type === "confirm") {
    const recId = String(body.record_id ?? ""), to = String(body.to ?? "").trim().toLowerCase(), link = String(body.link ?? "");
    if (!validEmail(to)) return json(req, { error: "bad_email" }, 400);
    const token = link.startsWith(`${SITE}/confirm#t=`) ? link.slice(`${SITE}/confirm#t=`.length) : "";
    if (!/^[A-Za-z0-9_-]{32,64}$/.test(token)) return json(req, { error: "bad_link" }, 400);
    const { data: cl } = await db.from("confirm_links").select("record_id, expires_at")
      .eq("token_hash", await sha256Hex(token)).eq("owner_id", user.id).maybeSingle();
    if (!cl || cl.record_id !== recId || new Date(cl.expires_at) < new Date()) return json(req, { error: "bad_link" }, 403);
    const { data: rec } = await db.from("user_records").select("data").eq("owner_id", user.id).eq("kind", "informal").eq("id", recId).maybeSingle();
    if (!rec) return json(req, { error: "not_found" }, 404);
    const r = rec.data as { dir: string; person: string; amount: number; desc: unknown; due?: string };
    const what = `${vnd(r.amount)} · ${desc(r.desc)}${r.due ? ` · hạn ${fmtDate(r.due)}` : ""}`;
    const title = r.dir === "in" ? `${myName} ghi lại: bạn nợ ${vnd(r.amount)}` : `${myName} ghi lại: ${myName} nợ bạn ${vnd(r.amount)}`;
    mail = {
      to, toName: r.person, replyTo,
      subject: `${title} · Please confirm`,
      html: layout(title, `<p style="font-size:28px;font-weight:800;margin:8px 0">${esc(vnd(r.amount))}</p><p>${esc(what)}</p>
        <p>Bạn bấm nút bên dưới để xác nhận hoặc báo chưa đúng. Không cần tài khoản. Link hết hạn sau 30 ngày.</p>
        <p style="color:#7A766C">${esc(myName)} recorded this on Goldshell. Tap below to confirm or say it isn't right. No account needed.</p>`,
        { url: link, label: "Xem & xác nhận · Review" }),
      text: `${title}\n${what}\nConfirm or dispute (no account needed): ${link}`,
    };
  } else {
    return json(req, { error: "bad_request" }, 400);
  }

  const { data: allowed, error: limErr } = await db.rpc("email_usage_bump", { uid: user.id, max_per_day: DAILY });
  if (limErr) return json(req, { error: "limit_check_failed" }, 500);
  if (!allowed) return json(req, { error: "daily_limit" }, 429);
  try {
    await sendEmail(mail);
    return json(req, { ok: true });
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    return json(req, { error: "send_failed" }, 502);
  }
});
