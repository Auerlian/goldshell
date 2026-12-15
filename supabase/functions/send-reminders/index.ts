// send-reminders: daily job (scheduled with pg_cron by scripts/setup-supabase.mjs).
//
// Push (daily, for users who turned push on): everything currently due or waiting.
// Email (for users with an email and prefs.emailReminders !== false): only items that enter the
// reminder window today or are due today, so the same item is emailed at most twice.
//
// Items: loan instalments due soon, everyday debts the user owes due soon, money owed to the user
// that is overdue, group expenses waiting for the user's confirmation (push only).
//
// Auth: header `Authorization: Bearer <CRON_SECRET>`.
// Secrets: CRON_SECRET. Push: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT. Email: BREVO_API_KEY, EMAIL_FROM.
import webpush from "npm:web-push@3.6.7";
import { admin, env, json } from "../_shared/http.ts";
import { esc, layout, sendEmail, vnd } from "../_shared/email.ts";

type Rec = { owner_id: string; kind: string; data: Record<string, any> };
type Item = { text: { vi: string; en: string }; due: string | null; kind: "loan" | "out" | "overdue" | "group" };

const SITE = (Deno.env.get("SITE_URL") ?? "https://goldshell.pages.dev").replace(/\/$/, "");
const todayVN = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10); // Asia/Ho_Chi_Minh, UTC+7
const addDays = (iso: string, n: number) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dm = (iso: string) => `${iso.slice(8)}/${iso.slice(5, 7)}`;
function nextPayDate(payDay: number, today: string) {
  const [y, m] = today.split("-").map(Number);
  const mk = (yy: number, mm: number) => { const last = new Date(Date.UTC(yy, mm, 0)).getUTCDate(); return `${yy}-${String(mm).padStart(2, "0")}-${String(Math.min(payDay, last)).padStart(2, "0")}`; };
  const d = mk(y, m);
  return d >= today ? d : (m === 12 ? mk(y + 1, 1) : mk(y, m + 1));
}

function itemsFor(mine: Rec[], waiting: number, today: string, horizon: string, snooze: Record<string, string>): Item[] {
  const out: Item[] = [];
  for (const r of mine.filter((r) => r.kind === "loan")) {
    const l = r.data;
    if (!(l.balance > 0.5) || !l.payDay) continue;
    const due = nextPayDate(l.payDay, today);
    if (due > horizon || (snooze["loan:" + l.id] ?? "") > today || (l.paidCycles ?? []).includes(due.slice(0, 7))) continue;
    const amt = vnd(Math.min(l.monthly, l.balance));
    out.push({ kind: "loan", due, text: { vi: `${l.provider}: ${amt} đến hạn ${dm(due)}`, en: `${l.provider}: ${amt} due ${dm(due)}` } });
  }
  for (const r of mine.filter((r) => r.kind === "informal")) {
    const x = r.data;
    if (x.status === "paid" || !x.due) continue;
    if (x.dir === "out" && x.due <= horizon && x.due >= today) out.push({ kind: "out", due: x.due, text: { vi: `Trả ${x.person} ${vnd(x.amount)} trước ${dm(x.due)}`, en: `Pay ${x.person} ${vnd(x.amount)} by ${dm(x.due)}` } });
    if (x.dir === "in" && x.due < today) out.push({ kind: "overdue", due: x.due, text: { vi: `${x.person} còn nợ bạn ${vnd(x.amount)} (hạn ${dm(x.due)})`, en: `${x.person} still owes you ${vnd(x.amount)} (due ${dm(x.due)})` } });
  }
  if (waiting) out.push({ kind: "group", due: null, text: { vi: `${waiting} khoản chi nhóm chờ bạn xác nhận`, en: `${waiting} group expense${waiting > 1 ? "s" : ""} waiting for you` } });
  return out;
}

Deno.serve(async (req) => {
  if ((req.headers.get("authorization") ?? "") !== `Bearer ${env("CRON_SECRET")}`) return json(req, { error: "unauthorized" }, 401);
  const pushOn = !!(Deno.env.get("VAPID_PUBLIC_KEY") && Deno.env.get("VAPID_PRIVATE_KEY"));
  const emailOn = !!(Deno.env.get("BREVO_API_KEY") && Deno.env.get("EMAIL_FROM"));
  if (pushOn) webpush.setVapidDetails(env("VAPID_SUBJECT"), env("VAPID_PUBLIC_KEY"), env("VAPID_PRIVATE_KEY"));

  const db = admin();
  const today = todayVN();
  const [{ data: subs }, { data: profiles }] = await Promise.all([
    pushOn ? db.from("push_subscriptions").select("*") : Promise.resolve({ data: [] as any[] }),
    emailOn ? db.from("profiles").select("id, email, display_name").not("email", "is", null).limit(2000) : Promise.resolve({ data: [] as any[] }),
  ]);
  const userIds = [...new Set([...(subs ?? []).map((s) => s.user_id), ...(profiles ?? []).map((p) => p.id)])];
  if (!userIds.length) return json(req, { pushed: 0, emailed: 0 });

  const [{ data: states }, { data: records }, { data: members }] = await Promise.all([
    db.from("user_state").select("user_id, data").in("user_id", userIds),
    db.from("user_records").select("owner_id, kind, data").in("owner_id", userIds).in("kind", ["informal", "loan"]),
    db.from("group_members").select("id, user_id").in("user_id", userIds),
  ]);
  const memberIds = (members ?? []).map((m) => m.id);
  const { data: pendingConf } = memberIds.length
    ? await db.from("expense_confirmations").select("member_id").in("member_id", memberIds).eq("status", "pending")
    : { data: [] as { member_id: string }[] };

  let pushed = 0, emailed = 0, removed = 0;
  for (const uid of userIds) {
    const st = (states ?? []).find((s) => s.user_id === uid)?.data ?? {};
    const lang: "vi" | "en" = st.lang === "en" ? "en" : "vi";
    const days = Number(st.prefs?.reminderDays ?? 5);
    const horizon = addDays(today, days);
    const myMembers = (members ?? []).filter((m) => m.user_id === uid).map((m) => m.id);
    const waiting = (pendingConf ?? []).filter((c) => myMembers.includes(c.member_id)).length;
    const items = itemsFor((records ?? []).filter((r: Rec) => r.owner_id === uid), waiting, today, horizon, st.snooze ?? {});
    if (!items.length) continue;

    // push: everything, daily
    const mySubs = (subs ?? []).filter((s) => s.user_id === uid);
    if (mySubs.length) {
      const lines = items.map((i) => i.text[lang]);
      const payload = JSON.stringify({
        title: lang === "en" ? "A nudge from Shelly 🐢" : "Shelly nhắc bạn 🐢",
        body: lines.slice(0, 3).join("\n") + (lines.length > 3 ? (lang === "en" ? `\n+${lines.length - 3} more` : `\n+${lines.length - 3} mục khác`) : ""),
        url: "/?tab=notifs",
      });
      for (const s of mySubs) {
        try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 12 * 3600 }); pushed++; }
        catch (e: any) {
          if (e?.statusCode === 404 || e?.statusCode === 410) { await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint); removed++; }
          else console.error("push failed", e?.statusCode, e?.body);
        }
      }
    }

    // email: only items entering the window today or due today (overdue debts: on the 1st and 15th)
    const prof = (profiles ?? []).find((p) => p.id === uid);
    if (!prof?.email || st.prefs?.emailReminders === false) continue;
    const day = today.slice(8);
    const fresh = items.filter((i) => i.kind === "overdue" ? (day === "01" || day === "15") : i.kind !== "group" && (i.due === horizon || i.due === today));
    if (!fresh.length) continue;
    const L = (vi: string, en: string) => (lang === "en" ? en : vi);
    const title = L("Shelly nhắc bạn 🐢", "A nudge from Shelly 🐢");
    try {
      await sendEmail({
        to: prof.email, toName: prof.display_name || undefined,
        subject: `${title} · ${fresh[0].text[lang]}${fresh.length > 1 ? L(` (+${fresh.length - 1})`, ` (+${fresh.length - 1})`) : ""}`,
        html: layout(title, `<ul style="padding-left:18px;line-height:1.7">${fresh.map((i) => `<li>${esc(i.text[lang])}</li>`).join("")}</ul>
          <p style="font-size:12px;color:#7A766C">${esc(L("Tắt email nhắc nhở trong Goldshell: Thông báo → Cài đặt.", "Turn off reminder emails in Goldshell: Notifications → Settings."))}</p>`,
          { url: `${SITE}/?tab=notifs`, label: L("Mở Goldshell", "Open Goldshell") }),
        text: `${title}\n${fresh.map((i) => "- " + i.text[lang]).join("\n")}\n${SITE}/?tab=notifs`,
      });
      emailed++;
    } catch (e) { console.error("email failed", e instanceof Error ? e.message : e); }
  }
  return json(req, { pushed, emailed, removed });
});
