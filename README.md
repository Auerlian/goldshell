# Goldshell – AI financial companion

Bilingual (Vietnamese/English) web app for tracking everyday debts, loans and group expenses, with a repayment planner. Sign in with Google; data syncs through Supabase. Live at https://goldshell.pages.dev.

- **Set up and deploy:** [docs/SETUP.md](docs/SETUP.md)
- **Product spec and roadmap:** [docs/PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md)

## Two modes

- **Signed in** (when `js/config.js` is filled in): Google sign-in, cloud sync, real groups and invite links, debt confirmation links, VietQR payment codes, push and email reminders, email invites, Gemini fallback for Shelly and document reading.
- **Demo** ("Try it with sample data", or when `js/config.js` is empty): the original prototype. Data stays in the browser and integrations are simulated and labelled.

## Demo script (6 journeys)
1. **Everyday debt:** Home → tap the Shelly box → type `Hôm nay mua cafe cho Linh 60k, cuối tháng Linh trả` → Confirm → *View money coming in*.
2. **Bank loan:** In chat type `T vay Home Credit 20 triệu, mỗi tháng trả 2 triệu vào ngày 15` → answer the rate question (or "Không nhớ" + "12 tháng") → Confirm → *Open wallet*.
3. **Optimisation:** Chip *Tư vấn trả nợ* → answer 5 questions → *Open plan* → *Why?* → *Stress test* → drag sliders → *Use this shock in my plan*.
4. **Group settlement:** Groups → Hội cà phê văn phòng → confirm Linh's expense → **+** add `Lẩu nướng 640k` → *Settle up* (netting).
5. **Quick Pay:** Notifications → *Pay now* on a loan reminder.
6. **Partner campaign (demo only):** Home banner → SaoMai Bank → *I'm interested*.

## Files
| Path | What |
|---|---|
| `js/engine.js` | Financial engine (6 strategies, stress test) |
| `js/nlp.js` | Rule-based Vietnamese/English parser |
| `js/chat.js` | Shelly conversation, AI fallback, document reading |
| `js/data.js` | Data model, sample data, selectors, netting |
| `js/cloud.js` | Supabase: Google sign-in, load/sync, realtime, links, push, AI calls |
| `js/ui-*.js` | Screens (`ui-account.js` = signed-in features) |
| `js/vietqr.js`, `js/banks.js` | VietQR payload + NAPAS bank list |
| `js/main.js` | Controller and boot |
| `confirm.html` | Public page behind debt confirmation links |
| `sw.js`, `manifest.webmanifest` | Offline app shell and push notifications |
| `supabase/migrations` | Database schema and row-level security |
| `supabase/functions` | Edge Functions: `confirm`, `send-email`, `shelly-ai`, `send-reminders`, `delete-account` |
| `scripts/` | `setup-supabase.mjs` (one-shot backend setup from `.env`), `deploy.sh` (Cloudflare Pages) |
| `tests/` | `npm test` (offline) |
