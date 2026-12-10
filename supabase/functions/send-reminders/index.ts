// send-reminders: daily job (scheduled with pg_cron, see docs/SETUP.md). Sends web push reminders for
//   - loan instalments due within the user's reminder window,
//   - everyday debts the user owes that are due within the window,
//   - money owed to the user that is overdue,
//   - group expenses waiting for the user's confirmation.
//
// Auth: requires header `Authorization: Bearer <CRON_SECRET>`.
// Secrets: CRON_SECRET, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (e.g. mailto:you@example.com).
import webpush from "npm:web-push@3.6.7";
import { admin, env, json } from "../_shared/http.ts";

type Rec = { owner_id: string; kind: string; data: Record<string, any> };

const vnd = (n: number) => new Intl.NumberFormat("vi-VN").format(Math.round(n)) + " ₫";
const todayVN = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10); // Asia/Ho_Chi_Minh, UTC+7
const addDays = (iso: string, n: number) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
function nextPayDate(payDay: number, today: string) {
  const [y, m] = today.split("-").map(Number);
  const mk = (yy: number, mm: number) => { const last = new Date(Date.UTC(yy, mm, 0)).getUTCDate(); return `${yy}-${String(mm).padStart(2, "0")}-${String(Math.min(payDay, last)).padStart(2, "0")}`; };
  const d = mk(y, m);
  return d >= today ? d : (m === 12 ? mk(y + 1, 1) : mk(y, m + 1));
}

Deno.serve(async (req) => {
  if ((req.headers.get("authorization") ?? "") !== `Bearer ${env("CRON_SECRET")}`) return json(req, { error: "unauthorized" }, 401);
  webpush.setVapidDetails(env("VAPID_SUBJECT"), env("VAPID_PUBLIC_KEY"), env("VAPID_PRIVATE_KEY"));

  const db = admin();
  const { data: subs } = await db.from("push_subscriptions").select("*");
  if (!subs?.length) return json(req, { sent: 0 });
  const userIds = [...new Set(subs.map((s) => s.user_id))];
  const today = todayVN();

  const [{ data: states }, { data: records }, { data: members }] = await Promise.all([
    db.from("user_state").select("user_id, data").in("user_id", userIds),
    db.from("user_records").select("owner_id, kind, data").in("owner_id", userIds).in("kind", ["informal", "loan"]),
    db.from("group_members").select("id, user_id, group_id, groups(name)").in("user_id", userIds),
  ]);
  const memberIds = (members ?? []).map((m) => m.id);
  const { data: pendingConf } = memberIds.length
    ? await db.from("expense_confirmations").select("member_id").in("member_id", memberIds).eq("status", "pending")
    : { data: [] as { member_id: string }[] };

  let sent = 0, removed = 0;
  for (const uid of userIds) {
    const st = (states ?? []).find((s) => s.user_id === uid)?.data ?? {};
    const lang = st.lang === "en" ? "en" : "vi";
    const L = (vi: string, en: string) => (lang === "en" ? en : vi);
    const days = Number(st.prefs?.reminderDays ?? 5);
    const horizon = addDays(today, days);
    const snooze: Record<string, string> = st.snooze ?? {};
    const mine = (records ?? []).filter((r: Rec) => r.owner_id === uid);
    const lines: string[] = [];

    for (const r of mine.filter((r: Rec) => r.kind === "loan")) {
      const l = r.data;
      if (!(l.balance > 0.5) || !l.payDay) continue;
      const due = nextPayDate(l.payDay, today);
      if (due > horizon || (snooze["loan:" + l.id] ?? "") > today) continue;
      if ((l.paidCycles ?? []).includes(due.slice(0, 7))) continue;
      lines.push(L(`${l.provider}: ${vnd(Math.min(l.monthly, l.balance))} đến hạn ${due.slice(8)}/${due.slice(5, 7)}`, `${l.provider}: ${vnd(Math.min(l.monthly, l.balance))} due ${due.slice(8)}/${due.slice(5, 7)}`));
    }
    for (const r of mine.filter((r: Rec) => r.kind === "informal")) {
      const x = r.data;
      if (x.status === "paid" || !x.due) continue;
      if (x.dir === "out" && x.due <= horizon && x.due >= today) lines.push(L(`Trả ${x.person} ${vnd(x.amount)}`, `Pay ${x.person} ${vnd(x.amount)}`));
      if (x.dir === "in" && x.due < today) lines.push(L(`${x.person} còn nợ bạn ${vnd(x.amount)} (quá hạn)`, `${x.person} still owes you ${vnd(x.amount)} (overdue)`));
    }
    const myMembers = (members ?? []).filter((m) => m.user_id === uid).map((m) => m.id);
    const waiting = (pendingConf ?? []).filter((c) => myMembers.includes(c.member_id)).length;
    if (waiting) lines.push(L(`${waiting} khoản chi nhóm chờ bạn xác nhận`, `${waiting} group expense${waiting > 1 ? "s" : ""} waiting for you`));
    if (!lines.length) continue;

    const payload = JSON.stringify({
      title: L("Shelly nhắc bạn 🐢", "A nudge from Shelly 🐢"),
      body: lines.slice(0, 3).join("\n") + (lines.length > 3 ? L(`\n+${lines.length - 3} mục khác`, `\n+${lines.length - 3} more`) : ""),
      url: "/?tab=notifs",
    });
    for (const s of subs.filter((s) => s.user_id === uid)) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 12 * 3600 });
        sent++;
      } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) { await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint); removed++; }
        else console.error("push failed", e?.statusCode, e?.body);
      }
    }
  }
  return json(req, { sent, removed });
});
