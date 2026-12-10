// shelly-ai: Gemini-backed fallback for Shelly.
//
// POST { mode: "parse", text, today }                       -> { intent, informal?, loan? }
// POST { mode: "extract", docType, image (base64), mime }   -> { loan? | receipt? | transfer? }
//
// The model only extracts what the user wrote or what the document shows. It never computes
// balances, plans or advice: all maths stays in the client engine. Results are validated here
// and shown to the user in a confirm card before anything is saved.
//
// Secrets: GEMINI_API_KEY. Optional: GEMINI_MODEL (default gemini-2.5-flash-lite), AI_DAILY_LIMIT (default 30).
import { admin, cors, env, json, requireUser } from "../_shared/http.ts";

const MODEL = Deno.env.get("GEMINI_MODEL") ?? "gemini-2.5-flash-lite";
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

async function gemini(parts: unknown[], schema: unknown) {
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
