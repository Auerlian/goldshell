// Email sending through Brevo's transactional API.
// Secrets: BREVO_API_KEY, EMAIL_FROM (a sender address verified in Brevo). Optional: EMAIL_FROM_NAME.
import { env } from "./http.ts";

export const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
export const vnd = (n: number) => new Intl.NumberFormat("vi-VN").format(Math.round(n)) + " ₫";
export const validEmail = (e: unknown) => typeof e === "string" && e.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);

/** Simple, mobile-friendly HTML layout. `body` must already be escaped. */
export function layout(title: string, body: string, button?: { url: string; label: string }) {
  const btn = button
    ? `<p style="margin:24px 0"><a href="${esc(button.url)}" style="background:#FFC400;color:#1C1B18;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:14px;display:inline-block">${esc(button.label)}</a></p>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#FFF9EC;font-family:Arial,Helvetica,sans-serif;color:#1C1B18">
<div style="max-width:480px;margin:0 auto;padding:24px">
  <p style="font-size:20px;font-weight:800;margin:0 0 16px">🐢 Goldshell</p>
  <div style="background:#fff;border-radius:20px;padding:24px">
    <h1 style="font-size:20px;margin:0 0 12px">${esc(title)}</h1>
    ${body}${btn}
  </div>
  <p style="font-size:12px;color:#7A766C;margin-top:16px">Goldshell không bao giờ hỏi mật khẩu hay mã OTP ngân hàng. · Goldshell never asks for bank passwords or OTPs.</p>
</div></body></html>`;
}

export async function sendEmail(opts: {
  to: string; toName?: string; subject: string; html: string; text: string; replyTo?: { email: string; name?: string };
}) {
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": env("BREVO_API_KEY"), "Content-Type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { email: env("EMAIL_FROM"), name: Deno.env.get("EMAIL_FROM_NAME") ?? "Goldshell" },
      to: [{ email: opts.to, ...(opts.toName ? { name: opts.toName.slice(0, 60) } : {}) }],
      subject: opts.subject.slice(0, 150),
      htmlContent: opts.html,
      textContent: opts.text,
      ...(opts.replyTo && validEmail(opts.replyTo.email) ? { replyTo: opts.replyTo } : {}),
    }),
  });
  if (!res.ok) throw new Error(`brevo ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}
