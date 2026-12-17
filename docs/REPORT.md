# Goldshell: from prototype to live product

Goldshell is a bilingual (Vietnamese/English) mobile web app for people in Vietnam who juggle small debts with friends, formal loans and shared group costs. A turtle mascot, **Shelly**, records debts from chat messages, reminds people when money is due and works out the cheapest safe way to repay.

- Live: https://goldshell.pages.dev
- Code: https://github.com/Auerlian/goldshell

This report shows how the project progressed from the original click-through prototype to the current live product:
1. What the demo does, and what is real versus simulated
2. How it changed, with before-and-after screenshots
3. The architecture
4. The finance logic
5. How it was built
6. The errors found when testing the AI's output, and how they were fixed
7. The main limitations

---

## 1. What the demo does, then and now

The site has two modes:
- **Try it with sample data** runs entirely in the browser with sample loans, debts and groups. Anything that needs another person or an outside service is simulated and labelled.
- **Sign in with Google** stores data in the user's account, syncs it across devices, and works with real people.

| Journey | Original prototype (10 Dec) | Now (16 Dec) |
|---|---|---|
| **Record a debt by chatting** | `Mua cafe cho Linh 60k, cuối tháng Linh trả` → confirm card. Rule-based parser only. | Same, plus a Gemini fallback when the rules can't parse a message (signed in). |
| **Add a loan** | Chat or form. "Read a contract photo" returned a fixed sample result. | Photos are read by Gemini, with the user's consent. |
| **Repayment plan and stress test** | 6 strategies, recommendation, *Why?*, sliders. | Unchanged; the maths was already real. |
| **Groups** | One person's view. Other members' confirmations and invites were simulated buttons. | Real members, **email invites with Accept/Decline**, **admins**, live updates, **@shelly** in the chat, **flexible splits**, **private 1:1 chats** for personal debts, edit and delete after confirming. |
| **Friend confirms a debt** | Mock-up of a web page. | A real link (`/confirm#t=…`) that works without an account. It can also be emailed. |
| **Pay someone** | Fake QR code and fake bank app. | A real **VietQR** code that any Vietnamese banking app can scan. The user marks it paid. |
| **Reminders** | In-app list only. | Plus **push notifications** and **email** at 08:00 Vietnam time, including debts with a due date. |
| **Bank offers** | Fictional partners (SaoMai, Lotus, Bamboo) in the home carousel. | Carousel keeps only Goldshell's Tết campaign. A separate **credit card library** shows 6 real cards with figures checked against the banks' official pages. No partnership is implied. |
| **Notifications** | A tab in the bottom bar. | A bell in the top-right of every tab. The bottom bar has 4 items. |

### Real versus simulated today

| Real | Still simulated, or not available |
|---|---|
| Google sign-in, cloud sync, offline cache | Automatic bank transaction checks (users mark payments themselves) |
| Repayment maths, stress test, group netting, split engine | Linking bank accounts |
| Rule-based parser plus Gemini for chat, @shelly and photo reading | Face ID / fingerprint lock |
| Group invites, admins, private chats, edit/delete | In demo mode only: other members' confirmations ("Simulate: Linh confirms") |
| Debt confirmation links, VietQR codes | |
| Push and email reminders, invite and confirmation emails (Brevo) | |
| Credit card library, managed in Supabase | |

---

## 2. Progression

### Timeline (16 commits)

| Date | Step | What changed |
|---|---|---|
| 10 Dec | Prototype | Vanilla JS app, ~3,400 lines, all data in `localStorage`. |
| 10 Dec | Spec | Feature inventory (real versus simulated), phased plan, open questions answered by the team. |
| 10 Dec | Phase 1 | Supabase schema and row-level security, sync layer, confirmation links, VietQR, push, Gemini fallback. Zalo sign-in at first. |
| 11 Dec | Hosting | Cloudflare Pages deploy script that uploads only public files. |
| 15 Dec | Sign-in | Zalo replaced by **Google** (Supabase Auth). One-command backend setup. |
| 15 Dec | Email | Phone numbers replaced by Google-verified email. Brevo for invites, links and reminders. |
| 15 Dec | Live backend | Supabase project connected; schema, functions and secrets deployed. |
| 16 Dec | Card library | 6 real credit cards in a Supabase table, flip cards, comparison. |
| 16 Dec | Groups v2 | Email invites, admins, @shelly, flexible splits, private chats, edit/delete, due-date reminders. |
| 16 Dec | AI and keys | Gemini 3.5 Flash-Lite, retries, push keys, email on. |
| 16 Dec | Navigation | Notifications moved to a top-right bell. |

**Size:** 91 files changed and about 7,100 lines added since the prototype. There are now 4 database migrations, 5 server functions and 41 automated tests.

### Before and after

Both versions were driven through the same journeys in headless Chrome at phone size (`docs/screens/before`, `docs/screens/after`).

<table>
<tr><th>Before (original prototype)</th><th>After (today)</th><th>What changed</th></tr>
<tr><td><img src="screens/before/00-start.png" width="200"></td><td><img src="screens/after/00-start.png" width="200"></td><td>Start: language picker only → <b>Sign in with Google</b> or try the sample data.</td></tr>
<tr><td><img src="screens/before/01-home.png" width="200"></td><td><img src="screens/after/01-home.png" width="200"></td><td>Home: the fictional partner banners are gone; the carousel keeps the Tết card only. The bell sits top-right and the bottom bar has 4 tabs (Alerts removed).</td></tr>
<tr><td></td><td><img src="screens/after/10-home-cards.png" width="200"></td><td>Credit cards now share the top swipeable row with the Tết campaign, followed by an <b>All cards</b> tile and a "no partnership" note.</td></tr>
<tr><td><img src="screens/before/02-chat.png" width="200"></td><td><img src="screens/after/02-chat.png" width="200"></td><td>Chat: the same confirm-first flow. When signed in, messages the rules can't parse go to Gemini.</td></tr>
<tr><td><img src="screens/before/03-loans.png" width="200"></td><td><img src="screens/after/03-loans.png" width="200"></td><td>Loans: the bell has been added to the header; the screen is otherwise unchanged.</td></tr>
<tr><td><img src="screens/before/04-planner.png" width="200"></td><td><img src="screens/after/04-planner.png" width="200"></td><td>Planner: unchanged. The finance engine was already real.</td></tr>
<tr><td><img src="screens/before/05-groups.png" width="200"></td><td><img src="screens/after/05-groups.png" width="200"></td><td>Groups list: bell added. When signed in, pending <b>invites</b> appear here with Accept/Decline, and private chats are listed.</td></tr>
<tr><td><img src="screens/before/06-group-chat.png" width="200"></td><td><img src="screens/after/13-shelly-split.png" width="200"></td><td>Group chat: <b>@shelly</b>. "hotpot 640k I paid, split with everyone, Minh 2 shares" → Minh 256k, the other three 128k each. Only the person who asked can confirm.</td></tr>
<tr><td></td><td><img src="screens/after/14-shelly-nonmember.png" width="200"></td><td>The user's scenario: "James owe me 100k, said he would pay me tomorrow". James isn't a member, so Shelly offers to invite him, start a private chat, or record it just for you.</td></tr>
<tr><td></td><td><img src="screens/after/15-shelly-debt.png" width="200"></td><td>A debt between you and one member is a <b>personal debt</b>, saved to a private chat with a due date.</td></tr>
<tr><td></td><td><img src="screens/after/18-private-chat.png" width="200"></td><td>The private 1:1 chat: the debt waits for Linh's confirmation and either person can edit or delete it.</td></tr>
<tr><td></td><td><img src="screens/after/16-shelly-answer.png" width="200"></td><td>Questions like "who hasn't paid?" are answered from the group maths, not by the AI.</td></tr>
<tr><td><img src="screens/before/07-settle.png" width="200"></td><td><img src="screens/after/07-settle.png" width="200"></td><td>Settle up: same netting. Debts in private chats stay out of group balances.</td></tr>
<tr><td></td><td><img src="screens/after/17-group-admin.png" width="200"></td><td>New: <b>admins</b> invite by email, remove members, and allow or block Shelly from reading recent messages. Anyone can leave.</td></tr>
<tr><td><img src="screens/before/08-notifications.png" width="200"></td><td><img src="screens/after/08-notifications.png" width="200"></td><td>Notifications: was a tab, now a screen opened from the bell, with a back arrow.</td></tr>
<tr><td></td><td><img src="screens/after/11-library.png" width="200"></td><td>Library: a 2-column grid. Tap a card to flip it (3D, 420 ms) for fees and benefits; sort by fee or bank.</td></tr>
<tr><td></td><td><img src="screens/after/12-compare.png" width="200"></td><td>Compare 2 to 4 cards side by side, with the source and the date each figure was checked.</td></tr>
<tr><td><img src="screens/before/09-profile.png" width="200"></td><td><img src="screens/after/09-profile.png" width="200"></td><td>Profile: bell added. When signed in, there's an Account section with email, bank account for VietQR, sign out, sign out everywhere and delete account.</td></tr>
</table>

---

## 3. Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser · static web app (no build step)"]
    UI["Screens<br/>ui-home · ui-wallet · ui-groups · ui-products · ui-account · ui-other"]
    Chat["Shelly chat<br/>chat.js"]
    GS["@shelly in groups<br/>group-shelly.js"]
    NLP["Rule-based parser<br/>nlp.js"]
    Eng["Finance engine<br/>engine.js"]
    Split["Split engine<br/>split.js"]
    Data["State + balances + netting<br/>data.js"]
    QR["VietQR<br/>vietqr.js"]
    Cloud["Sync layer<br/>cloud.js"]
    SW["Service worker<br/>offline + push"]
  end
  subgraph Supabase["Supabase · Singapore region"]
    Auth["Auth (Google OAuth)"]
    DB[("Postgres + row-level security<br/>profiles · records · groups · members · invites · messages · products")]
    RT["Realtime"]
    F1["confirm"]
    F2["shelly-ai"]
    F3["send-email"]
    F4["send-reminders (pg_cron 08:00)"]
    F5["delete-account"]
  end
  Google["Google sign-in"]
  Gemini["Google Gemini 3.5 Flash-Lite"]
  Brevo["Brevo email"]
  Friend["Friend's browser · /confirm"]
  CF["Cloudflare Pages"]

  UI --> Chat --> NLP
  UI --> GS --> NLP
  GS --> Split
  Chat -. "rules failed" .-> Cloud
  GS -. "names masked as M1, M2…" .-> Cloud
  UI --> Eng
  UI --> Data
  UI --> QR
  Data <--> Cloud <--> DB
  Cloud <--> Auth <--> Google
  RT --> Cloud
  Cloud --> F2 --> Gemini
  Cloud --> F3 --> Brevo
  F4 --> Brevo
  F4 --> SW
  Friend --> F1 --> DB
  CF --> Browser
```

**Design rules**
1. **The AI never produces numbers.** Gemini and the rules only describe what the user said: who, how much, how the cost is split, when it's due. Amounts come from `engine.js` and `split.js`, which are deterministic and unit-tested.
2. **Confirm before saving.** Every parsed debt or split appears as a card. In groups, the person who owes must also confirm before it counts. Users can opt in to "save without asking next time", which keeps an Undo button.
3. **Personal versus group.** A debt between two people lives in their private chat. A split between three or more lives in the group. Group balances are derived from confirmed expenses and settlements, never stored.
4. **One codebase, two modes.** The screens work on an in-memory state. Demo mode saves it locally; signed-in mode diffs it against the last synced copy and pushes changes to Supabase.
5. **Enforced on the server.**
   - **Access:** row-level security limits people to their own rows and to groups where they're an active member.
   - **Permissions:** admin actions, invites, editing and deleting go through checked database functions.
   - **Secrets:** the Gemini, Brevo and push keys live only in server secrets.
6. **Informational catalogue.** The card library is public, read-only, identical for every user and never ranked by personal data.

---

## 4. Finance logic

All amounts are in VND.

### 4.1 Interest (`engine.js`)
- **Reducing balance** (banks, cards): monthly interest = balance × rate ÷ 12.
- **Flat rate** (common in consumer finance): monthly interest = *original* principal × rate ÷ 12. On the sample FE Credit loan this is 525,000 ₫ a month, against 320,793 ₫ for the same balance on a reducing rate. Its effective rate is 34.4%, not the advertised 21%.
- **Derived rate:** if the user doesn't know their rate, the engine solves the annuity formula *M = P·i / (1 − (1+i)⁻ⁿ)* by bisection. For 20M borrowed, 2M a month for 12 months, it finds **35.1% a year**, shown as "estimated from payments".

### 4.2 Repayment plan: safety first, then cost
1. **Capacity** = income − essential costs − required loan payments. If it's negative, the plan shows a shortfall and how long savings would last, and recommends nothing extra.
2. **Emergency reserve** = 1, 3 or 6 months of essential costs, raised to cover an active stress scenario.
3. **Six strategies** are simulated month by month over the same horizon: Baseline, Avalanche, Snowball, Cash Flow Index, Maturity and Liquidity. Required payments come first; extra money is applied net of early-repayment fees.
4. **Safety filter:** any strategy that lets savings fall below the reserve is dropped.
5. **Pick:** by the user's priority: least interest, fastest, or safest.

**Worked example (sample data):** income 28M, essential costs 12M, savings 40M.
- Required payments are 10.99M, leaving 5.01M of capacity. The reserve is 36M.
- **Current schedule:** debt-free in 42 months, 49.5M interest and fees.
- **Recommended:** debt-free in 19 months, 26.5M. That's **23.1M saved, 23 months sooner**, starting with 9.008M extra to TPBank this month.

### 4.3 Stress test
Survival in months = (savings − one-off cost) ÷ monthly shortfall. Rate rises only affect reducing-balance loans. With income down 30% and rates up 2%, the shortfall is 3,815,500 ₫ a month and savings last **10.5 months**.

### 4.4 Groups and splits (`data.js`, `split.js`)
- **Balance** per member = what they paid − their shares ± settlements. Only fully confirmed, non-deleted expenses count. Several payers are supported.
- **Netting** is greedy: the largest debtor pays the largest creditor until everyone is within 500 ₫.
- **Split engine.** The AI or rules produce a *description*: payers, plus parts that are equal, exact, percent or shares. The engine then allocates:
  1. Exact amounts first.
  2. Then percentages of the total.
  3. The rest by weight, rounded to 1,000 ₫, with any leftover handed out 1,000 ₫ at a time so the total always matches exactly.
  4. If the parts or payers don't add up, Shelly asks a follow-up question instead of guessing.
- **Example:** "dinner 900k, M2 paid 600k and I paid the rest, split between all of us but M3 had extra drinks so they pay 100k more".
  - Gemini returns payers {M2: 600k, M1: rest} and parts {M1, M2, M3 equal; M3 +100k exact}.
  - The engine allocates 267k, 267k and 366k (900k in total), and records M1 as having paid 300k.

### 4.5 VietQR
The QR codes use the standard NAPAS/EMVCo payload: bank BIN, account, amount and an ASCII note, with a CRC-16 checksum. A test checks it field by field against the specification.

---

## 5. Build workflow

1. **Prototype first:** the original was dependency-free JavaScript with real maths and clearly labelled simulations.
2. **Spec before code:** `docs/PRODUCT_SPEC.md` lists every feature as real or simulated, gives a phased plan, and records the team's decisions as they were made:
   - Vietnam only, web only, no budget, no partners yet.
   - Zalo sign-in, later replaced by Google.
   - Email instead of phone numbers.
   - The answers to the 15 group questions.
3. **Build in layers:** database migration → deterministic logic (split engine) → AI and parsing → screens → tests → deploy.
4. **Verify without keys, then with them.**
   - **Unit tests:** 41 `node --test` tests covering the engine, parser, split engine, Shelly's group logic (with the user's exact sentence), VietQR, the catalogue rules and email validation.
   - **Render tests:** every screen drawn in demo and signed-in mode, in both languages.
   - **Syntax check:** `npm run check` parses every browser script and server function.
   - **Database tests:** two simulated users run against the real database rules in a transaction, which cleans up after itself. 19 checks cover invites, admin limits, editing and deleting.
   - **Browser runs:** headless Chrome drives the real journeys, checks for layout shift, contrast, keyboard use and reduced motion, and takes screenshots.
   - **Live checks:** `curl` checks of status codes and security headers, file-by-file comparison of the live site against the code, and real calls to the deployed AI function with a temporary test user that was deleted afterwards.
5. **Deploy:**
   - `npm run deploy` uploads only the public website files to Cloudflare Pages.
   - `npm run setup:supabase` applies the schema, configures sign-in and secrets, deploys the functions, schedules reminders and writes the public config.
   - `npm run seed:products` loads the card catalogue.

---

## 6. Errors found when testing the AI's output, and fixes

There are two kinds of AI output in this project:
- the **code written by the AI coding assistant**;
- the **answers from Goldshell's own AI**: the rule-based parser and Gemini.

Both were tested, and these are the errors that testing caught.

### 6.1 Errors in AI-written code

| # | Error | Found by | Fix |
|---|---|---|---|
| 1 | Stray `]` in two `splice()` calls would have stopped the app loading. | `npm run check` | Removed. The first fix missed one; the check caught it again. |
| 2 | 7-character IDs: too weak once many users share one table. | Design review | `crypto.randomUUID()`; a test generates 2,000 IDs and checks they're unique. |
| 3 | Column-level `REVOKE` is ignored by Postgres while a table grant exists, so users could edit protected columns. | Migration review | Table-level revoke plus explicit column grants. The two-user test later confirmed a group's invite code can't be edited. |
| 4 | AI merge overwrote the default description with `undefined`. | Code review | Only set it when present. |
| 5 | Cloudflare redirects `/confirm.html` to `/confirm`, so the confirmation page's privacy headers never applied. | `curl` after deploy | Links and headers use `/confirm`. |
| 6 | The offline cache included a redirecting URL, which can make the install fail. | `curl` | Removed it from the list; cache version bumped. |
| 7 | The new library's CSS class `.pc-grid` clashed with an existing planner rule, turning card text grey on coloured cards. | Screenshot review | Library classes renamed with a `gsc-` prefix. |
| 8 | Narrow card backs clipped the benefit text. | Screenshot review | A narrow layout with shorter labels and one benefit; a check confirms every back fits. |
| 9 | `edit_expense` failed: a column name clashed with a variable inside the database function. | Two-user database test | New migration with an explicit column alias. |
| 10 | **The AI function crashed on every request:** the group instructions referred to the shared rules text before it was defined. | Running the function locally with Deno against the real project | Moved the definition first. Every Gemini call had been failing silently back to the rules. |
| 11 | Shelly's bubble lost its cream colour to a more specific rule; "Linh owes **You**" was capitalised mid-sentence. | Browser run | Selector fixed; lowercase "you" mid-sentence. |
| 12 | Tests failed because objects created inside the test sandbox weren't deep-equal outside it (the values were right). | Test run | Compare plain JSON copies. |

### 6.2 Errors in Goldshell's AI output

| # | Input | Wrong output | Fix |
|---|---|---|---|
| 13 | `thẻ tín dụng TPBank còn nợ 12 triệu` (a TPBank credit card) | Classified as a *bank loan*, because the lender's default type won. | An explicit "credit card" always wins; regression test added. |
| 14 | Any Gemini call | API error: the configured model is no longer offered to new accounts. | Switched to `gemini-3.5-flash-lite`, set as a secret so it can change without code. |
| 15 | Complex split message | Gemini replied 503 "high demand" and Shelly fell back to the rules. | Retries twice with a short pause, then falls back to the rules. |
| 16 | "M2 owe me 100k, said he would pay me tomorrow" | Debt correct, but `due: null`. | The prompt now tells Gemini to convert relative dates; the app's date parser fills any date the model misses. Retest: `due: 2026-12-17`. |
| 17 | Rule parser on 12 real-world phrases | 4 left a field blank (direction, person or pay day). | Intended: Shelly asks a follow-up instead of guessing. |

**Gemini on the live function after the fixes:**

| Message | Result |
|---|---|
| "M2 owe me 100k, said he would pay me tomorrow" | debt M2 → me, 100k, due 17 Dec ✓ |
| "dinner 900k, M2 paid 600k and I paid the rest, split between all of us but M3 had extra drinks so they pay 100k more" | two payers + an extra 100k for M3 ✓ |
| "lẩu 640k mình trả, chia cả nhóm, M3 ăn gấp đôi, cuối tuần trả nhé" | payer me, M3 2 shares, due at the weekend ✓ |
| "James owes me 300k" (James not a member) | `from_name: "James"` → offers to add him ✓ |
| "split the taxi 240k between M2 and M3" | no payer → Shelly asks "Who paid?" ✓ |

### 6.3 Setup problems (configuration, not code)
- **Google** returned `redirect_uri_mismatch` until the Supabase callback was added to the client, and "Publish app" stayed disabled until the Branding page was filled in.
- **Brevo** rejected the key until IP blocking was turned off for API keys.
- **Gemini** keys now start with `AQ.`; it worked once the model was updated.

---

## 7. Main limitations

**Not yet tried by real users**
- The invite, accept, chat and @shelly flow has been tested with simulated users at the database level and in the demo, but not yet with two real Google accounts.
- Email comes from a Gmail address through Brevo, so it may land in spam until a domain is bought. The free plan sends 300 emails a day.

**Finance model**
- **Avalanche with flat-rate loans (still open):** Avalanche ranks loans by *current* effective rate. For flat loans that rises as the balance falls, while prepaying doesn't reduce the monthly interest. On the sample data Avalanche (26.56M) costs slightly more than Snowball (26.47M). The recommendation is still correct, because it picks by simulated total cost; only the Avalanche row in *Why?* is misleading. The fix is to rank flat loans by the interest saved by paying them off.
- **Fixed assumptions:** income, costs and rates stay constant, with no late fees or minimum-payment rules. Time moves in whole months, and only VND is supported.

**AI and language**
- **Rules fallback:** it covers common phrasing but not complex sentences. Gemini covers those, but on the free tier it can be busy.
- **Privacy:** member names and emails are masked before going to Gemini, but other free text isn't, and Google may use free-tier data.
- **Replies to Shelly:** they need `@shelly` or a tap on its buttons, by design, so Shelly never reads untagged messages.

**Product**
- **Payments:** no automatic bank checks; users mark payments as paid.
- **Splits with several payers:** they can't be edited in the form; delete and ask Shelly again.
- **Sync:** last write wins when two devices edit the same record offline.
- **Card library:** the artwork is illustrative and the fees need re-checking regularly.
- **Desktop:** the whole app sits inside a phone-sized frame.

**Engineering and compliance**
- **Code structure:** plain scripts sharing global state, at about 6,700 lines of JavaScript, SQL and TypeScript. That's manageable now, but it would benefit from modules as the code grows.
- **Testing gaps:** there are no automated end-to-end tests with real accounts and no accessibility audit beyond contrast, keyboard and reduced-motion checks.
- **Legal review:** before a public launch, `privacy.html` needs review under Vietnam's personal data decree (Decree 13/2023), along with the credit card wording and permission to use bank artwork.
