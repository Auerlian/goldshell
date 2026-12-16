// shelly-ai: Gemini-backed fallback for Shelly.
//
// POST { mode: "parse", text, today }                       -> { intent, informal?, loan? }
// POST { mode: "extract", docType, image (base64), mime }   -> { loan? | receipt? | transfer? }
// POST { mode: "group", text, members:["M1",...], me, context?, pending?, lang } -> { action, expense?, debt?, question?, ask? }
//   (member names are replaced by M1, M2… on the client; the split amounts are computed by the client's engine)
//
// The model only extracts what the user wrote or what the document shows. It never computes
// balances, plans or advice: all maths stays in the client engine. Results are validated here
// and shown to the user in a confirm card before anything is saved.
//
// Secrets: GEMINI_API_KEY. Optional: GEMINI_MODEL (default gemini-3.5-flash-lite), AI_DAILY_LIMIT (default 30).
import { admin, cors, env, json, requireUser } from "../_shared/http.ts";

const MODEL = Deno.env.get("GEMINI_MODEL") ?? "gemini-3.5-flash-lite";
const DAILY = Number(Deno.env.get("AI_DAILY_LIMIT") ?? "30");
const MAX_IMAGE_BYTES = 4_000_000;

const num = { type: "NUMBER", nullable: true };
const str = { type: "STRING", nullable: true };
const INFORMAL = {
  type: "OBJECT", nullable: true,
  properties: {
    dir: { type: "STRING", enum: ["in", "out"], description: "in = the other person owes the user; out = the user owes them" },
    person: str, amount: num, desc: str,
    due: { type: "STRING", nullable: true, description: "Due date as YYYY-MM-DD, only if the user said one" },
  },
};
const LOAN = {
  type: "OBJECT", nullable: true,
  properties: {
    provider: str,
    kind: { type: "STRING", enum: ["bank", "card", "consumer", "bnpl"], nullable: true },
    principal: num, balance: num, monthly: num,
    payDay: { type: "INTEGER", nullable: true }, rate: { ...num, description: "Annual interest rate in percent" },
    method: { type: "STRING", enum: ["flat", "reducing"], nullable: true },
    term: { type: "INTEGER", nullable: true, description: "Term in months" },
    prepayFee: { ...num, description: "Early repayment fee in percent" },
  },
};
const SCHEMAS: Record<string, unknown> = {
  parse: { type: "OBJECT", properties: { intent: { type: "STRING", enum: ["informal", "loan", "unknown"] }, informal: INFORMAL, loan: LOAN }, required: ["intent"] },
  loan: { type: "OBJECT", properties: { loan: LOAN } },
  receipt: { type: "OBJECT", properties: { receipt: { type: "OBJECT", nullable: true, properties: { merchant: str, total: num, date: str } } } },
  transfer: { type: "OBJECT", properties: { transfer: { type: "OBJECT", nullable: true, properties: { amount: num, counterpart: str, date: str, note: str, direction: { type: "STRING", enum: ["sent", "received"], nullable: true } } } } },
};

const RULES = `You extract structured data for a Vietnamese personal-finance app. Amounts are in VND as plain integers
(60k = 60000, 2tr / 2 triệu = 2000000, 1 tỷ = 1000000000). Only fill fields that are explicitly stated;
use null for anything missing. Never guess, never calculate interest or balances, never give advice.`;

const REF = { type: "STRING", nullable: true, description: "Member reference like M2, or null" };
const GROUP = {
  type: "OBJECT",
  properties: {
    action: { type: "STRING", enum: ["expense", "debt", "question", "clarify", "unknown"] },
    expense: {
      type: "OBJECT", nullable: true, description: "A shared cost split between 2+ people",
      properties: {
        desc: str, total: num, due: { type: "STRING", nullable: true },
        payers: { type: "ARRAY", items: { type: "OBJECT", properties: { ref: REF, name: str, amount: num } } },
        parts: { type: "ARRAY", items: { type: "OBJECT", properties: {
          ref: REF, name: { ...str, description: "Only for people who are not members" },
          mode: { type: "STRING", enum: ["equal", "exact", "percent", "shares"] }, value: num } } },
      },
    },
    debt: {
      type: "OBJECT", nullable: true, description: "One person owes one other person",
      properties: { from_ref: { ...REF, description: "Who owes" }, from_name: str, to_ref: { ...REF, description: "Who is owed" }, to_name: str, amount: num, desc: str, due: { type: "STRING", nullable: true } },
    },
    question: {
      type: "OBJECT", nullable: true,
      properties: { kind: { type: "STRING", enum: ["balance", "who_unpaid", "my_debts", "summary"] }, about_ref: REF },
    },
    ask: { ...str, description: "If something needed is missing or ambiguous: ONE short follow-up question for the user, in the user's language" },
  },
  required: ["action"],
};
const GROUP_RULES = `You read one message sent to Shelly in a group chat of a Vietnamese money app. Members are given as
references (M1, M2, ...). The sender is the reference marked ME; words like "I", "me", "tôi", "mình", "em" mean ME.
"everyone", "cả nhóm", "mọi người", "all of us" means every member listed.
Decide:
- "expense": a shared cost split between two or more people (including the sender if they say "with me" / "chúng mình").
  Payers: who paid and how much (amount null means they paid the rest). Default payer is ME only if the sender says they paid
  or it is clearly implied ("I paid", "mình trả"). If nobody is said to have paid, leave payers empty and ask.
  Parts: one entry per person and portion. Use mode "exact" for amounts, "percent", "shares" for weights
  ("Mai takes 2 shares", "x2", "gấp đôi" = shares 2), "equal" for an equal share. A person may appear more than once.
- "debt": exactly one person owes one other person (e.g. "M2 owes me 100k"). from = who owes, to = who is owed.
- "question": asking about balances ("how much do I owe M2?" = balance about M2, "who hasn't paid?" = who_unpaid,
  "what do I owe?" = my_debts, "summary" = overall).
- "clarify": you need more information; put ONE question in "ask".
Dates: convert relative dates ("tomorrow", "ngày mai", "Friday", "cuối tháng", "next week") to YYYY-MM-DD using today's date. "due" is when the money should be paid back.
People mentioned by a name that is not a member reference: put the name in "name"/"from_name"/"to_name" with ref null.
${RULES}`;


async function gemini(parts: unknown[], schema: unknown) {
  // the free tier is sometimes busy (429/503): retry twice with a short backoff
  for (let attempt = 0; ; attempt++) {
    try { return await geminiOnce(parts, schema); }
    catch (e) {
      const busy = e instanceof Error && /gemini (429|500|503)/.test(e.message);
      if (!busy || attempt >= 2) throw e;
      await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
    }
  }
}
async function geminiOnce(parts: unknown[], schema: unknown) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": env("GEMINI_API_KEY") },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: schema },
    }),
  });
  if (!res.ok) throw new Error(`gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const out = await res.json();
  const text = out?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("gemini: empty response");
  return JSON.parse(text);
}

// ---- validation: keep only sane values ----
const money = (v: unknown) => (typeof v === "number" && isFinite(v) && v > 0 && v < 1e13 ? Math.round(v) : null);
const pct = (v: unknown) => (typeof v === "number" && isFinite(v) && v >= 0 && v <= 200 ? v : null);
const text = (v: unknown, n = 80) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : null);
const isoDate = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const int = (v: unknown, lo: number, hi: number) => (Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? v as number : null);

function cleanLoan(l: Record<string, unknown> | null | undefined) {
  if (!l) return null;
  const kinds = ["bank", "card", "consumer", "bnpl"];
  return {
    provider: text(l.provider, 60), kind: kinds.includes(l.kind as string) ? l.kind : null,
    principal: money(l.principal), balance: money(l.balance), monthly: money(l.monthly),
    payDay: int(l.payDay, 1, 31), rate: pct(l.rate),
    method: l.method === "flat" || l.method === "reducing" ? l.method : null,
    term: int(l.term, 1, 600), prepayFee: pct(l.prepayFee),
  };
}
function cleanInformal(r: Record<string, unknown> | null | undefined) {
  if (!r) return null;
  return { dir: r.dir === "out" ? "out" : "in", person: text(r.person, 40), amount: money(r.amount), desc: text(r.desc, 80), due: isoDate(r.due) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);
  const user = await requireUser(req);
  if (!user) return json(req, { error: "unauthorized" }, 401);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json(req, { error: "bad_json" }, 400); }

  const { data: allowed, error: limErr } = await admin().rpc("ai_usage_bump", { uid: user.id, max_per_day: DAILY });
  if (limErr) return json(req, { error: "limit_check_failed" }, 500);
  if (!allowed) return json(req, { error: "daily_limit" }, 429);

  try {
    if (body.mode === "parse") {
      const msg = text(body.text, 500);
      if (!msg) return json(req, { error: "bad_request" }, 400);
      const today = isoDate(body.today) ?? new Date().toISOString().slice(0, 10);
      const out = await gemini([{ text: `${RULES}\nToday is ${today}. Classify the message as an everyday debt between people ("informal"), a formal loan from a bank/card/finance company ("loan"), or "unknown", and extract its fields.\nMessage: """${msg}"""` }], SCHEMAS.parse);
      const intent = ["informal", "loan"].includes(out.intent) ? out.intent : "unknown";
      return json(req, { intent, informal: intent === "informal" ? cleanInformal(out.informal) : null, loan: intent === "loan" ? cleanLoan(out.loan) : null });
    }

    if (body.mode === "group") {
      const msg = text(body.text, 600);
      const refs = Array.isArray(body.members) ? (body.members as unknown[]).filter((r): r is string => typeof r === "string" && /^M\d{1,3}$/.test(r)).slice(0, 60) : [];
      const me = typeof body.me === "string" && refs.includes(body.me) ? body.me : null;
      if (!msg || !me) return json(req, { error: "bad_request" }, 400);
      const today = isoDate(body.today) ?? new Date().toISOString().slice(0, 10);
      const lang = body.lang === "en" ? "English" : "Vietnamese";
      const ctx = Array.isArray(body.context) ? (body.context as { who?: string; text?: string }[]).slice(-10)
        .map((c) => `${refs.includes(String(c.who)) ? c.who : "?"}: ${text(c.text, 200) ?? ""}`).join("\n") : "";
      const pending = body.pending ? JSON.stringify(body.pending).slice(0, 1500) : "";
      const prompt = `${GROUP_RULES}\nToday is ${today}. Reply language for "ask": ${lang}.\nMembers: ${refs.map((r) => r === me ? r + " (ME)" : r).join(", ")}.` +
        (ctx ? `\nRecent group messages (context only):\n${ctx}` : "") +
        (pending ? `\nShelly previously asked a follow-up about this draft; the new message answers it. Previous draft: ${pending}` : "") +
        `\nMessage from ${me}: \"\"\"${msg}\"\"\"`;
      const out = await gemini([{ text: prompt }], GROUP);
      const ref = (v: unknown) => (typeof v === "string" && refs.includes(v) ? v : null);
      const mode = (v: unknown) => (["equal", "exact", "percent", "shares"].includes(v as string) ? v as string : "equal");
      const action = ["expense", "debt", "question", "clarify"].includes(out.action) ? out.action : "unknown";
      const e = out.expense, d = out.debt, q = out.question;
      return json(req, {
        action,
        expense: action === "expense" && e ? {
          desc: text(e.desc, 80), total: money(e.total), due: isoDate(e.due),
          payers: (e.payers ?? []).slice(0, 20).map((p: any) => ({ ref: ref(p.ref), name: ref(p.ref) ? null : text(p.name, 40), amount: money(p.amount) })).filter((p: any) => p.ref || p.name),
          parts: (e.parts ?? []).slice(0, 60).map((p: any) => ({ ref: ref(p.ref), name: ref(p.ref) ? null : text(p.name, 40), mode: mode(p.mode), value: typeof p.value === "number" && isFinite(p.value) && p.value >= 0 && p.value < 1e13 ? p.value : null })).filter((p: any) => p.ref || p.name),
        } : null,
        debt: action === "debt" && d ? {
          from_ref: ref(d.from_ref), from_name: ref(d.from_ref) ? null : text(d.from_name, 40),
          to_ref: ref(d.to_ref), to_name: ref(d.to_ref) ? null : text(d.to_name, 40),
          amount: money(d.amount), desc: text(d.desc, 80), due: isoDate(d.due),
        } : null,
        question: action === "question" && q ? { kind: ["balance", "who_unpaid", "my_debts", "summary"].includes(q.kind) ? q.kind : "summary", about_ref: ref(q.about_ref) } : null,
        ask: text(out.ask, 200),
      });
    }

    if (body.mode === "extract") {
      const docType = body.docType as string;
      if (!["loan", "receipt", "transfer"].includes(docType)) return json(req, { error: "bad_request" }, 400);
      const image = String(body.image ?? "");
      const mime = ["image/jpeg", "image/png", "image/webp"].includes(body.mime as string) ? body.mime as string : "image/jpeg";
      if (!image || image.length * 0.75 > MAX_IMAGE_BYTES) return json(req, { error: "image_too_large" }, 413);
      const what = { loan: "a loan contract or loan/credit-card statement", receipt: "a shop or restaurant receipt", transfer: "a bank transfer screenshot" }[docType];
      const out = await gemini([
        { text: `${RULES}\nThe image is ${what}. Extract its fields. If the image is not that kind of document, return null.` },
        { inline_data: { mime_type: mime, data: image } },
      ], SCHEMAS[docType]);
      if (docType === "loan") return json(req, { loan: cleanLoan(out.loan) });
      if (docType === "receipt") {
        const r = out.receipt;
        return json(req, { receipt: r ? { merchant: text(r.merchant, 60), total: money(r.total), date: isoDate(r.date) } : null });
      }
      const t = out.transfer;
      return json(req, { transfer: t ? { amount: money(t.amount), counterpart: text(t.counterpart, 40), date: isoDate(t.date), note: text(t.note, 80), direction: t.direction === "received" ? "received" : t.direction === "sent" ? "sent" : null } : null });
    }
    return json(req, { error: "bad_request" }, 400);
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    return json(req, { error: "ai_failed" }, 502);
  }
});
