# Goldshell: product spec and production plan

Status: draft for discussion. Based on the prototype in this repo (vanilla JS, ~3,400 lines, all data in `localStorage`).

## 1. What the prototype does today

Goldshell is a bilingual (Vietnamese/English) mobile-first money companion. A turtle mascot, Shelly, helps users track debts, plan repayments and split shared costs.

| Area | Feature | Prototype status |
|---|---|---|
| Onboarding | Language pick, optional name, sample data | Real (local only, no account) |
| Shelly chat | Record debts/loans in natural language (`Mua cafe cho Linh 60k`), answer "how much do I owe?", guided flows with chips, confirm/undo cards | Real, rule-based parser (`js/nlp.js`, `js/chat.js`) |
| Shelly chat | Voice input | Browser speech API |
| Shelly chat | Read a photo of a contract/receipt | Simulated (canned result) |
| Informal debts | People who owe you / you owe; due dates; statuses pending, confirmed, overdue, paid | Real (local) |
| Informal debts | Friend confirms the debt via a web link | Simulated |
| Informal debts | Reminder messages in 3 tones (funny, friendly, serious) | Text generation real; sending simulated |
| Formal loans | Banks, cards, consumer finance, BNPL; reducing vs flat interest; pay day; prepay fee; implied-rate derivation | Real (`js/engine.js`) |
| Wallet | Debt-over-time chart, loan detail, payment history, "money coming in" and "loans & payments" summaries | Real |
| Planner | Income/expenses/savings questionnaire; 6 repayment strategies (avalanche, snowball, cash-flow index, maturity, liquidity, baseline); recommendation by priority (interest, speed, safety); "Why?" explanation | Real |
| Stress test | Sliders for income drop, rate rise, one-off cost, extra monthly payment; apply shock to plan | Real |
| Groups | Group chat feed, add expense (4-step: what, payer, who, review), per-member confirmations, netting, settle up, invites | Netting real; member confirmation and SMS invites simulated |
| Quick Pay | Pay a loan, friend or group member: VietQR, bank app deep link, transaction verification, update records | All simulated |
| Notifications | Due reminders, events feed, snooze, preferences (days before due) | In-app only; push/SMS simulated |
| Partner campaigns | Banner carousel, partner offer page with terms/risks, consolidation suggestion, 3-step expression-of-interest form with consent | UI real; partners fictional; submission simulated |
| Profile | Name, age, photo, achievements (private), financial info, language, tone, privacy toggles, app lock, export JSON, reset, delete all | Real (local); app lock simulated; "Connected accounts" placeholder |

Design principles already baked in and worth keeping: numbers always come from the deterministic engine, never from AI; informal debts, loans and group balances are separate record types and never double-counted; Goldshell never asks for bank passwords or OTPs; financial data is never used for ad targeting.

## 2. Target: a real product

Users sign in with a Vietnamese phone number, their data lives in the cloud and syncs across devices, friends and group members are real users (or reachable by link/SMS), and the simulated features are replaced by real integrations in phases.

## 3. Features to build, by phase

### Phase 1: MVP (accounts and sync)

1. **Phone sign-in**
   - Enter phone (default +84, normalize `09x` → `+849x`), receive 6-digit OTP, verify.
   - OTP rules: 5-minute expiry, max 5 attempts per code, resend cooldown 60 s, per-number and per-IP rate limits, CAPTCHA or device check to block SMS-pumping fraud.
   - Session: short-lived access token + refresh token; "log out of all devices".
   - Account deletion (required by app stores and by Vietnam's Decree 13/2023 on personal data).
2. **Profile**: name, avatar upload, language, Shelly tone, reminder preferences. Age is optional; consider dropping it unless it feeds a feature.
3. **Cloud data**: informal debts, loans, payments, finance profile, chat history, achievements, groups, stored per user with access control enforced on the server.
4. **Import from prototype**: on first sign-in, offer to upload existing `localStorage` data; otherwise start empty (sample data becomes an optional "demo mode" outside the real account).
5. **Friend confirmation link (real)**: when a user records "Linh owes me 60k", generate a signed, expiring link. Linh opens it without an account, sees amount/description, taps Confirm or Dispute. Sharing goes through the device share sheet (Zalo, Messenger, SMS app), which costs nothing.
6. **Groups with real members**
   - Invite by link or phone number. Members with accounts see the group; others can be placeholder members that are claimed when that phone number signs up.
   - Expense confirmations and settlements made by real members; group feed updates live.
   - Balances stay derived from confirmed expenses + settlements (as in the prototype).
7. **Reminders**: scheduled server job computes upcoming dues daily and sends web push notifications (PWA). In-app notification feed backed by the server.
8. **Manual payment recording**: "I paid" / "I received" with date and amount, replacing the simulated bank verification.
9. **VietQR (real, no bank partnership needed)**: generate a standard VietQR/NAPAS payment QR from the payee's saved bank account + amount + memo. The payer scans it with any banking app. Goldshell still cannot see whether the transfer happened, so the user marks it paid.
10. **Export and delete** stay; export now pulls from the server.
11. **About screen**: update "real vs simulated" list honestly; remove "Restore sample data" from real accounts.

### Phase 2: quality and reach

1. **Installable PWA**: offline cache, add-to-home-screen, app icon. Offline edits queue and sync on reconnect.
2. *(Deferred: no budget.)* **SMS / Zalo reminders to non-users** (opt-in, paid per message, with the recipient able to opt out). Zalo ZNS is usually cheaper and more widely read in Vietnam than SMS.
3. **Receipt and contract reading (real)**: send the image to an OCR or vision-language model, extract fields (lender, amount, monthly payment, rate, term, pay day), and show them in the existing confirm card for the user to check. The engine still does all maths.
4. **Smarter Shelly**: keep the rule-based parser as the first pass (fast, free, predictable); fall back to an LLM for messages the rules can't parse, constrained to output the same draft structure. Never let the LLM produce balances or advice numbers.
5. **App lock**: WebAuthn/passkey or a PIN on the device.
6. *(Dropped for now: web app only.)* **Native apps**: wrap the PWA with Capacitor for App Store / Play Store if push reliability on iOS or store presence matters.

### Phase 3: partnerships (deferred: no partners yet)

1. **Bank deep links / payment initiation**: requires agreements with banks or a payment aggregator.
2. **Automatic transaction verification / linked accounts**: requires open-banking style API access (e.g. through a licensed aggregator). This is the "Connected accounts — coming soon" item.
3. **Partner campaigns and lead forms**: real partners, a partner dashboard or API to receive consented leads, consent records stored per submission, audit trail.
4. **Employer wellness plans** (mentioned in the privacy copy): aggregate-only reporting.

## 4. Recommended architecture

| Layer | Recommendation | Why |
|---|---|---|
| Front end | Keep the existing vanilla JS UI as plain scripts with no build step (decided during Phase 1: Cloudflare Pages serves the site files as-is; libraries are vendored in `vendor/`). The in-memory `S` state stays; `js/cloud.js` syncs it to Supabase. Add a bundler later only if the code grows past what plain scripts handle well. | Reuses the 3,400 lines that already work, no toolchain to maintain. |
| Engine | Keep `engine.js` and `nlp.js` as shared, unit-tested modules usable on client and server. | Deterministic maths is the product's core claim. |
| Backend + DB | **Supabase** (managed Postgres, auth with phone OTP, row-level security, realtime, storage, scheduled functions). | Relational data (groups, members, expenses, settlements) fits Postgres; realtime covers the group feed; phone auth is built in. |
| Alternative | Firebase (Auth phone sign-in + Firestore). Simplest phone OTP setup, but group netting and reporting are awkward in a document DB. | |
| SMS / OTP | Supabase phone auth via Twilio or Vonage to start; move to a Vietnamese provider (e.g. eSMS, SpeedSMS) or Zalo ZNS via a custom SMS hook when volume grows. | Vietnam requires registered sender brandnames for A2P SMS; local providers handle that and are cheaper. |
| Hosting | Static front end on Vercel, Netlify or Cloudflare Pages; custom domain with HTTPS. | Cheap, simple, auto-deploys from GitHub. |
| Monitoring | Sentry for errors; basic product analytics without financial data. | |

### Data model (first cut)

- `profiles` (id = auth user id, phone, name, avatar_url, lang, tone, prefs JSON, created_at)
- `contacts` (owner_id, name, phone nullable, linked_user_id nullable)
- `informal_debts` (id, owner_id, contact_id, direction in/out, amount, description, due_date, status, confirm_token_hash, confirmed_at, paid_at, source)
- `loans` (id, owner_id, provider, kind, principal, balance, rate, method, monthly, pay_day, prepay_fee, start_date, end_date, end_estimated, notes, source)
- `payments` (id, owner_id, kind, ref_id, amount, interest, principal_part, date, method)
- `finance_profiles` (user_id, income, expenses, savings, updated_at)
- `groups`, `group_members` (group_id, user_id nullable, display_name, phone nullable), `group_messages`, `expenses`, `expense_shares`, `expense_confirmations`, `settlements`
- `notifications`, `chat_messages`, `achievements`, `partner_leads` (with consent text and timestamp)

Money stored as integer VND (`bigint`), never floats.

## 5. Security and compliance checklist

- Row-level security on every table; group data visible only to members.
- Confirmation/invite links: random tokens, stored hashed, expiring, single purpose.
- Rate limiting and fraud protection on OTP sending (SMS pumping is the main cost risk).
- Personal data: Vietnam Decree 13/2023 on personal data protection (consent, purpose, deletion, data-processing impact assessment). Financial and phone data count as sensitive or basic personal data under it.
- Data location: Vietnam's cybersecurity rules (Decree 53/2022) can require storing some user data in Vietnam; confirm whether they apply before picking a cloud region.
- Debt-related reminders to third parties must avoid harassment; keep tone options, opt-out for recipients, and limits on frequency.
- Partner offers: showing or referring credit products may be regulated; get legal advice before Phase 3 campaigns. Keep the "not investment advice" disclaimer.

## 6. Suggested delivery order (Phase 1)

1. Tooling: Vite build, lint, unit tests for `engine.js` and `nlp.js`, CI on GitHub, preview deploys.
2. Supabase project, schema, RLS policies, phone auth with a test SMS provider.
3. Sign-in screen and session handling in the app; replace `loadState`/`save` with API calls plus a local cache.
4. Move informal debts, loans, payments, finance, profile to the server; import-from-device flow.
5. Groups with real members, invite links, realtime feed.
6. Friend confirmation links (public page).
7. Reminders job + web push; notification feed.
8. VietQR generation from saved bank accounts.
9. Privacy policy, terms, account deletion, About screen update.
10. Beta with a small group of real users; monitor OTP cost and error rates.

## 7. Decisions so far

| Question | Decision | Effect on the plan |
|---|---|---|
| Market | Vietnam only | +84 numbers only, VND only, Vietnamese-first copy (English stays as a toggle). |
| Platform | Web app for now | PWA; Capacitor/native apps dropped from Phase 2. |
| Budget | None | Free tiers only (see section 8). Paid SMS reminders to non-users dropped; share links only. |
| Partners | None yet | Partner campaigns and lead forms hidden at launch; code kept behind a flag. |
| Real AI | Yes, if cheap | Free-tier LLM for chat fallback and document reading, with privacy limits (section 8). |
| Data residency | Not required | Any cloud region; pick Singapore for latency. |
| Sign-in | Sign in with Google (replaced the earlier Zalo choice) | Free and built into Supabase Auth, so no custom sign-in server code. Email (verified by Google) replaces the phone number. Phone OTP can be linked later if there is budget. |
| Email sending | Brevo free plan, sender address verified in Brevo | Free (300 emails a day). Gmail-based senders may land in spam; move to a domain sender later. |

## 8. Zero-budget constraints

**Phone OTP is never fully free.** Every OTP is a real SMS that a carrier charges for. Firebase only sends verification SMS on its pay-as-you-go (Blaze) plan (source: firebase.google.com/docs/auth/limits). Supabase phone auth needs a paid SMS provider such as Twilio. Options:

| Option | Cost | Trade-off |
|---|---|---|
| A. Firebase phone auth on Blaze, with a budget alert and per-day SMS cap | Pay per SMS; small for a beta of tens to hundreds of users, but needs a card on file | True phone sign-in. Must enable App Check/reCAPTCHA to block SMS-pumping fraud, which is the main cost risk. |
| B. Sign in with Zalo (OAuth) | Free | Almost every Vietnamese user has Zalo, and Zalo accounts are tied to a phone number. Reading the phone number needs Zalo app review. Depends on one platform. |
| C. Sign in with Google, phone number stored as an unverified profile field | Free | Not phone sign-in; friends/groups can still match by phone. |

Phone OTP can be added later on top of B or C without losing accounts (link the phone credential to the existing user).

**Other free tiers to plan around (verify limits at sign-up; they change):**
- Supabase free plan: one small Postgres database; projects pause after a period of inactivity.
- Cloudflare Pages: free static hosting, custom domain, allowed for commercial use (Vercel's free Hobby plan is non-commercial).
- Web push: free (browser push services). iOS needs the site installed to the home screen.
- AI: Google Gemini API free tier (rate-limited). On free tiers, providers may use prompts to improve their models, so do not send identifiable financial data: strip names and phone numbers before sending, and keep the rule-based parser as the first pass so most messages never reach the model. Document reading sends the image itself, so make it opt-in with a clear notice.

### 8.1 Google sign-in design

Supabase Auth handles Google OAuth directly:

1. The web app calls `supabase.auth.signInWithOAuth({ provider: 'google' })` (PKCE flow). The user picks a Google account.
2. Google returns to Supabase, which redirects back to the site with a one-time code. The app exchanges it for a session.
3. On the first sign-in, a database trigger copies the Google name and picture into `profiles`.
4. Email/password sign-up is turned off, so accounts can only be created through Google.

Goldshell receives the user's name, email address and profile picture. **Email replaces the phone number everywhere** (decided after the switch to Google): the user's own email comes from Google and is verified, so nothing is typed during onboarding.

### 8.2 Email

- **Add by email:** group members are added by name and, optionally, email. On sign-in, `claim_email_invites()` attaches any placeholder member with the user's verified email to their account, so they join without an invite link.
- **Emails sent through Brevo** by the `send-email` function: group invites and debt confirmation links. The content is built on the server from the database, so the function can't be used to send arbitrary mail. Replies go to the sender's own address. Limit: 20 per user per day.
- **Reminder emails:** the daily `send-reminders` job emails each item at most twice (when it enters the reminder window and on its due date); overdue money owed to the user is emailed on the 1st and 15th. Users can turn reminder emails off.
- **Not built:** sign-in with an email code. Google is the only sign-in.

Setup needed from the team (free): a Supabase project and a Google Cloud OAuth client (Web application). Optional: a Gemini API key. Steps in `docs/SETUP.md`.

### 8.3 Credit card library (informational)

- **Home:** the carousel shows only Goldshell's own campaigns (the Tết card, unchanged). Below it, a horizontal strip of bank credit cards and a *View all* link to the full library screen (2-column grid, user-controlled sort by fee, FX fee or bank).
- **Products:** 6 real credit cards (Techcombank Everyday, Spark, Style, Visa Signature; ACB Visa Platinum, Visa Gold). Figures were checked on 16 Dec 2026 against the banks' official product pages and Techcombank's published fee schedule. Values the banks don't publish on those pages (ACB's foreign transaction fee; Techcombank Everyday and Style card tiers; Techcombank eligibility) are left empty and shown as "Not published".
- **No partnership:** every product has `sponsored = false` and no affiliate link; links go to the bank's official page. A database check requires `sponsored = true` before an affiliate link can be set. Sponsored items (none today) respect the *Partner offers* preference.
- **Same for everyone:** no ranking or filtering by personal data.
- **Artwork:** illustrative Goldshell designs, not the banks' card images (reuse permission not obtained).
- **Managed in Supabase:** table `products` (public read of active rows only). Edit, reorder (`sort_order`), hide (`active = false`) in the Supabase Table Editor; changes appear on the next app load with no deploy. `npm run seed:products` re-seeds from `js/products.js`, which is also the offline fallback.
- **Interactions:** tap or Enter flips the card (3D, 420 ms, reduced-motion aware); bank links and compare checkboxes never flip it; compare 2–4 cards side by side.
- **Before launch:** legal review of wording, and re-check figures (banks change fees and promotions often).

### 8.4 Formal and informal debts

- **Type and direction are separate.** Formal (`S.loans`: banks, cards, instalments, BNPL) and informal (`S.informal`: people). Direction: informal `dir` = `out` (you owe) or `in` (owed to you); formal debts are always owed by you.
- **Formal fields:** lender, description, outstanding balance, rate (null = unknown, flagged for confirmation), repayment amount and frequency (monthly, fortnightly, weekly, quarterly; planned at the monthly equivalent), next payment date, schedule, fees (annual, late, early repayment; null = unknown) and payment history.
- **Informal fields:** only person, amount and direction are required. Arrangement: fixed date, no fixed deadline, when affordable, repayment optional. Optional notes, reminder date, agreed simple interest and partial repayments. Status: pending, confirmed, disputed, paid (settled) or forgiven. Forgiveness is only ever set after the user confirms.
- **Overdue** applies only to a fixed agreed date. No date is never overdue, in the app or in reminders.
- **Planning:** required = formal payments + informal debts with a date (as one-off payments in their month). Flexible debts stay visible and are only included if the user turns that on, at a monthly amount they choose. Settled and forgiven debts are excluded. Every plan and stress test lists what it includes.
- **Migration** (on load, idempotent): records with a date become "fixed date", without one "no fixed deadline". Records that look like a company or are ≥ ₫50M are flagged for the user to confirm as person or formal loan.

## 9. Open questions for the team

1. Who owns legal review (privacy policy, Decree 13 compliance)?
