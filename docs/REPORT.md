# Goldshell: from prototype to live product

Goldshell is a bilingual (Vietnamese/English) mobile web app for people in Vietnam who juggle small debts with friends, formal loans and shared group costs. A turtle mascot, **Shelly**, records debts from chat messages, reminds people when money is due and works out the cheapest safe way to repay.

- Live: https://goldshell.pages.dev
- Code: https://github.com/Auerlian/goldshell

This report follows the project through three stages, each with screenshots:
- **Stage 1, prototype (10 Dec):** a click-through demo with all data in the browser.
- **Stage 2, first live version (16 Dec):** the version covered by the previous edition of this report.
- **Stage 3, now (18 Dec):** formal and informal debts treated differently, a redesigned home screen, a shared demo dataset for real accounts, and fixes for the problems the first real users hit.

Contents:
1. What the demo does, and what is real versus simulated
2. How it changed, with screenshots of all three stages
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

| Journey | Original prototype (10 Dec) | Now (18 Dec) |
|---|---|---|
| **Home** | Greeting, fictional partner banners, chat box. | **Loan balance box** first, then a **Shelly card** with one live insight from the user's own data ("You have ₫700,000 due in 2 days") and a single composer, then a swipeable row with the Tết campaign and real credit cards. |
| **Record a debt by chatting** | `Mua cafe cho Linh 60k, cuối tháng Linh trả` → confirm card. Rule-based parser only. | Same, plus a Gemini fallback when the rules can't parse a message (signed in). Shelly also understands **repayments** ("Linh paid me back 20k") and **forgiveness** ("Dad said I don't need to pay him back"). |
| **Debts with friends and family** | One kind of debt with a due date; anything late was "overdue". | **Informal debts** have an arrangement: fixed date, no fixed deadline, when affordable, or repayment optional. Only a fixed date can be overdue. Partial repayments, agreed interest, *Mark settled* and *Forgiven*. |
| **Add a loan** | Chat or form. "Read a contract photo" returned a fixed sample result. | Photos are read by Gemini, with the user's consent. Fields the user doesn't know stay marked **Unknown** instead of becoming 0. |
| **Repayment plan and stress test** | 6 strategies, recommendation, *Why?*, sliders. | Same maths, now including informal debts: those with a fixed date are **required**; flexible ones are **optional** and only included if the user switches them on. |
| **Sample data for real accounts** | Not applicable. | The 7 accounts that existed on 18 Dec received 15 clearly labelled fictional records. **Clear demo data** and **Restore sample data** are in Profile. |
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
| Repayment maths (formal and informal), stress test, group netting, split engine | Linking bank accounts |
| Rule-based parser plus Gemini for chat, @shelly and photo reading | Face ID / fingerprint lock |
| Group invites, admins, private chats, edit/delete | In demo mode only: other members' confirmations ("Simulate: Linh confirms") |
| Debt confirmation links, VietQR codes | In real accounts: the 15 demo records are fictional, marked DEMO, and can be removed |
| Push and email reminders, invite and confirmation emails (Brevo) | |
| Credit card library, managed in Supabase | |

---

## 2. Progression

### Timeline (24 commits)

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
| 16 Dec | Navigation | Notifications moved to a top-right bell. *(Stage 2: previous report.)* |
| 17 Dec | Groups fix | Creating a group failed for real users; fixed in the database. Cards merged into the home carousel. Service worker switched to network-first so a deploy reaches users straight away. |
| 18 Dec | Sync fix | Changes made just before a refresh are kept and sent first. The database creates invites itself. Badge for pending invites on Groups. |
| 18 Dec | Home redesign | Loan balance box, Shelly card with live insights and one composer, banner-sized cards. |
| 18 Dec | Demo dataset | 15 fictional records for existing accounts, labelled everywhere, with Clear/Restore. |
| 18 Dec | Formal vs informal | Arrangements, partial repayments, interest, forgive/settle, new Shelly intents, required versus flexible planning. |
| 18 Dec | Polish | Home demo banner and card note removed; card backs fixed. *(Stage 3: this report.)* |

**Size:**

| | Stage 1 → Stage 2 | Stage 2 → Stage 3 | Total since the prototype |
|---|---|---|---|
| Files changed | 91 | 43 | 114 |
| Lines added / removed | ≈ +7,100 | +1,122 / −150 | +8,251 / −201 |
| Database migrations | 4 | +2 (6) | 6 |
| Server functions | 5 | 5 | 5 |
| Automated tests | 41 | +11 (52) | 52 |

All screenshots were taken in headless Chrome at phone size (400 × 820), driving the same journeys on each version.

### Stage 1 → Stage 2: prototype to first live version

Folders: `docs/screens/before` and `docs/screens/after` (home images from `docs/screens/v2`, taken from the Stage 2 commit `539eb7f`).

<table>
<tr><th>Stage 1 (prototype)</th><th>Stage 2 (16 Dec)</th><th>What changed</th></tr>
<tr><td><img src="screens/before/00-start.png" width="200"></td><td><img src="screens/after/00-start.png" width="200"></td><td>Start: language picker only → <b>Sign in with Google</b> or try the sample data.</td></tr>
<tr><td><img src="screens/before/01-home.png" width="200"></td><td><img src="screens/v2/01-home.png" width="200"></td><td>Home: the fictional partner banners are gone; the carousel keeps the Tết card only. The bell sits top-right and the bottom bar has 4 tabs (Alerts removed).</td></tr>
<tr><td></td><td><img src="screens/v2/10-home-library.png" width="200"></td><td>New: <b>credit card library</b> strip under the Tết card, with real products, illustrative artwork and a "no partnership" note.</td></tr>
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

### Stage 2 → Stage 3: what changed since the last report

Folders: `docs/screens/v2` (Stage 2, commit `539eb7f`) and `docs/screens/now` (Stage 3). The Stage 3 screens use the demo dataset that real accounts received, so the numbers differ from the Stage 2 sample data.

<table>
<tr><th>Stage 2 (16 Dec)</th><th>Stage 3 (18 Dec)</th><th>What changed</th></tr>
<tr><td colspan="3"><b>Home</b></td></tr>
<tr><td><img src="screens/v2/01-home.png" width="200"></td><td><img src="screens/now/01-home.png" width="200"></td><td>The home screen opens on what matters most: a <b>loan balance box</b> with the amount still to pay, % of principal repaid, debt-free date, monthly payments and interest saved by the plan. The greeting uses the account name.</td></tr>
<tr><td><img src="screens/v2/10-home-library.png" width="200"></td><td><img src="screens/now/02-shelly-card.png" width="200"></td><td>The <b>Shelly card</b> replaces a fixed slogan and a row of chips. It shows one live insight worked out from the user's data (here ₫700,000 due in 2 days) with a link to act on it, a single composer (attach, voice, send) and four tiles: record a debt, split a bill, add a loan, plan repayments.</td></tr>
<tr><td></td><td><img src="screens/now/03-promo-row.png" width="200"></td><td>Credit cards moved into the top swipeable row at banner size (254 × 160), after the Tết card and before an <b>All cards</b> tile. Tapping flips a card to its fee, FX fee and main benefit. The separate "Credit card library" heading and note left the home screen; the library screen keeps its source notes.</td></tr>
<tr><td></td><td><img src="screens/now/21-home-vi.png" width="200"></td><td>The same home screen in Vietnamese, with Vietnamese number formatting (57.350.000 ₫, 5,49 tr).</td></tr>
<tr><td colspan="3"><b>Loans: formal and informal debts</b></td></tr>
<tr><td><img src="screens/v2/03-loans.png" width="200"></td><td><img src="screens/now/04-loans.png" width="200"></td><td>Loans opens with the same balance box. A note says the account includes fictional demo data and how to remove it.</td></tr>
<tr><td></td><td><img src="screens/now/05-loans-totals.png" width="200"></td><td>New <b>totals by type</b>: formal debts (banks, cards, instalments) 57.35M, informal debts 8.9M split into dated 6.9M and flexible 2M, groups 1.1M. Total owed 67.35M. Below it, Shelly's suggestion for this month.</td></tr>
<tr><td></td><td><img src="screens/now/06-informal-debts.png" width="200"></td><td>New <b>Informal debts</b> list for friends, family and colleagues. Each shows its arrangement: a due date, or "When affordable" for Mẹ. Debts without an agreed date are never shown as overdue.</td></tr>
<tr><td></td><td><img src="screens/now/07-informal-sheet.png" width="200"></td><td>An informal debt opens with its terms and actions: Pay now (VietQR), Paid part, Change arrangement, Mark settled, <b>Mẹ forgave it</b>, Edit and Delete.</td></tr>
<tr><td></td><td><img src="screens/now/08-arrangement-form.png" width="200"></td><td>The form asks for the repayment arrangement: <b>fixed date</b>, <b>no fixed deadline</b>, <b>when affordable</b> or <b>repayment optional</b>. Notes, reminder and agreed interest sit under "More".</td></tr>
<tr><td></td><td><img src="screens/now/09-formal-detail.png" width="200"></td><td>Formal loan details mark missing figures as <b>unknown</b> instead of 0, and show the true effective cost of a flat-rate loan (FE Credit: 28% advertised, about 42% a year now).</td></tr>
<tr><td><img src="screens/v2/04-planner.png" width="200"></td><td><img src="screens/now/10-plan-includes.png" width="200"></td><td>The repayment plan now says <b>what it includes</b>. Required: the 6 formal debts (5.49M a month) and informal debts with a date, each on its date. Flexible: Mẹ's 2M, left out unless the user switches it on ("nobody requires it"). Not included: settled or forgiven debts and money owed to you.</td></tr>
<tr><td colspan="3"><b>Shelly</b></td></tr>
<tr><td><img src="screens/v2/02-chat.png" width="200"></td><td><img src="screens/now/12-shelly-informal-card.png" width="200"></td><td>"I borrowed 2 million from Mum": Shelly recognises a family debt and asks what was agreed about paying it back. "When I can afford it" becomes an <b>informal, family borrowing, when affordable</b> record. Nothing is saved until Confirm.</td></tr>
<tr><td></td><td><img src="screens/now/13-shelly-formal-unknown.png" width="200"></td><td>A Vietcombank loan where the user doesn't know the rate or months left: the card says <b>Unknown – please confirm later</b>, treats the method as reducing balance, and labels the payoff date as an estimate. Before, an unknown rate showed as "≈0%".</td></tr>
<tr><td></td><td><img src="screens/now/14-shelly-forgive.png" width="200"></td><td>New intent: "Dad said I don't need to pay him back anymore" finds the 5,000,000 ₫ owed to <b>Bố</b> and offers to mark it forgiven, which removes it from balances once confirmed.</td></tr>
<tr><td></td><td><img src="screens/now/15-shelly-repay.png" width="200"></td><td>New intent: "Linh paid me back 20k" is recorded as a <b>repayment</b> against Linh's debt (₫30,000 left), not as a new debt.</td></tr>
<tr><td colspan="3"><b>Groups, notifications, profile</b></td></tr>
<tr><td><img src="screens/v2/05-groups.png" width="200"></td><td><img src="screens/now/16-groups.png" width="200"></td><td>Groups now work for real accounts (see errors 18 to 20). The list shows totals and expenses waiting for your confirmation; pending invites get a badge on the Groups tab.</td></tr>
<tr><td><img src="screens/v2/13-shelly-split.png" width="200"></td><td><img src="screens/now/17-group-shelly.png" width="200"></td><td>@shelly in a group is unchanged: the same split, worked out by the split engine, with "Next time, save without asking".</td></tr>
<tr><td><img src="screens/v2/08-notifications.png" width="200"></td><td><img src="screens/now/18-notifications.png" width="200"></td><td>Notifications now include informal debts with a fixed date ("Pay Quang Minh soon"), alongside loan due dates and group expenses.</td></tr>
<tr><td><img src="screens/v2/09-profile.png" width="200"></td><td><img src="screens/now/19-profile.png" width="200"></td><td>Profile has <b>Clear demo data</b> or <b>Restore sample data</b>, so real accounts can start from an empty wallet.</td></tr>
<tr><td><img src="screens/v2/11-library.png" width="200"></td><td><img src="screens/now/20-library.png" width="200"></td><td>Card library: unchanged apart from the shared card styles.</td></tr>
<tr><td><img src="screens/v2/19-sign-in.png" width="200"></td><td><img src="screens/now/00-sign-in.png" width="200"></td><td>Sign-in: unchanged.</td></tr>
</table>

---

## 3. Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser · static web app (no build step)"]
    UI["Screens<br/>ui-home · ui-wallet · ui-debts · ui-groups · ui-products · ui-account · ui-other"]
    Chat["Shelly chat<br/>chat.js"]
    GS["@shelly in groups<br/>group-shelly.js"]
    NLP["Rule-based parser<br/>nlp.js"]
    Eng["Finance engine<br/>engine.js"]
    Debts["Formal / informal debts<br/>debts.js"]
    Demo["Demo dataset<br/>demo-data.js"]
    Split["Split engine<br/>split.js"]
    Data["State + balances + netting<br/>data.js"]
    QR["VietQR<br/>vietqr.js"]
    Cloud["Sync layer + pending queue<br/>cloud.js"]
    SW["Service worker<br/>network-first + push"]
  end
  subgraph Supabase["Supabase · Singapore region"]
    Auth["Auth (Google OAuth)"]
    DB[("Postgres + row-level security<br/>profiles · records · groups · members · invites (auto-created by trigger) · messages · products · demo_provisioning")]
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
  UI --> Debts --> Eng
  Demo --> Data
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
4. **One codebase, two modes.** The screens work on an in-memory state. Demo mode saves it locally; signed-in mode diffs it against the last synced copy and pushes changes to Supabase. Changes not yet sent are kept in a pending queue in the browser and sent **before** the next load, so a refresh can't lose them.
5. **Formal and informal debts are different things.** Banks, cards and instalment loans have contracts, rates and fixed monthly payments. Debts with friends and family have an *arrangement*, and only a fixed date can make one overdue. `debts.js` holds these rules; the finance engine only sees what the user is required to pay, plus flexible debts if the user opts in.
6. **Demo data is always labelled.** Records from `demo-data.js` carry a DEMO tag on every screen that shows them, and can be removed in one tap. `scripts/provision-demo.mjs` gave them only to accounts created before 18 Dec 08:00 UTC, once each, recorded in `demo_provisioning`.
7. **Enforced on the server.**
   - **Access:** row-level security limits people to their own rows and to groups where they're an active member.
   - **Permissions:** admin actions, invites, editing and deleting go through checked database functions. A trigger creates the invite row whenever someone is added to a group by email, so the app can't forget to.
   - **Secrets:** the Gemini, Brevo and push keys live only in server secrets.
8. **Informational catalogue.** The card library is public, read-only, identical for every user and never ranked by personal data.

---

## 4. Finance logic

All amounts are in VND.

### 4.1 Interest (`engine.js`)
- **Reducing balance** (banks, cards): monthly interest = balance × rate ÷ 12.
- **Flat rate** (common in consumer finance): monthly interest = *original* principal × rate ÷ 12. On the sample FE Credit loan this is 525,000 ₫ a month, against 320,793 ₫ for the same balance on a reducing rate. Its effective rate is 34.4%, not the advertised 21%.
- **Derived rate:** if the user doesn't know their rate, the engine solves the annuity formula *M = P·i / (1 − (1+i)⁻ⁿ)* by bisection. For 20M borrowed, 2M a month for 12 months, it finds **35.1% a year**, shown as "estimated from payments".

### 4.2 Informal debts (`debts.js`)
- **Outstanding** = amount + agreed simple interest − repayments, and 0 once settled or forgiven.
- **Interest** is simple, on the principal still outstanding, counted day by day between repayments: principal × rate × days ÷ 365. Most informal debts have no interest, and the field is optional.
- **Arrangements:** *fixed date* (a due date; can be overdue), *no fixed deadline*, *when affordable* and *repayment optional*. The last three never show as overdue and never trigger "late" wording.
- **Required versus flexible:** debts I owe with a fixed date are *required*; the others are *flexible*. Money owed to me, settled and forgiven debts are left out of my plan.
- **Names:** "Dad", "Bố" and "ba" match the same person, but accents are kept when comparing, so "me" (me) never matches "Mẹ" (Mum).

### 4.3 Repayment plan: safety first, then cost
1. **Capacity** = income − essential costs − required loan payments. If it's negative, the plan shows a shortfall and how long savings would last, and recommends nothing extra.
2. **Emergency reserve** = 1, 3 or 6 months of essential costs, raised to cover an active stress scenario.
3. **Six strategies** are simulated month by month over the same horizon: Baseline, Avalanche, Snowball, Cash Flow Index, Maturity and Liquidity. Required payments come first; extra money is applied net of early-repayment fees.
   - **Informal debts in the simulation:** `planObligations()` lists the required informal debts with their dates (anything already past due counts this month), and the flexible total with a monthly amount (by default a twelfth of the total, at least 100,000 ₫). `Engine.informalOutflows()` turns these into money leaving savings in the right month. Flexible debts are added only if the user switches on *Include flexible repayments*.
   - The stress test also counts required informal debts due in the next 6 months.
4. **Safety filter:** any strategy that lets savings fall below the reserve is dropped.
5. **Pick:** by the user's priority: least interest, fastest, or safest.

**Worked example ("Try it with sample data"):** income 28M, essential costs 12M, savings 40M.
- Required payments are 10.99M, leaving 5.01M of capacity. The reserve is 36M.
- **Current schedule:** debt-free in 42 months, 49.5M interest and fees.
- **Recommended:** debt-free in 19 months, 26.5M. That's **23.1M saved, 23 months sooner**, starting with 9.008M extra to TPBank this month.

### 4.4 Stress test
Survival in months = (savings − one-off cost) ÷ monthly shortfall. Rate rises only affect reducing-balance loans. With income down 30% and rates up 2%, the shortfall is 3,815,500 ₫ a month and savings last **10.5 months**.

### 4.5 Groups and splits (`data.js`, `split.js`)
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

### 4.6 VietQR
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
   - **Unit tests:** 52 `node --test` tests in 11 files covering the engine, parser, split engine, Shelly's group logic (with the user's exact sentence), informal debts (arrangements, interest, overdue rules, forgive and repay intents, name matching, planning), the demo dataset, VietQR, the catalogue rules and email validation.
   - **Render tests:** every screen drawn in demo and signed-in mode, in both languages.
   - **Syntax check:** `npm run check` parses every browser script and server function.
   - **Database tests:** two simulated users run against the real database rules in a transaction, which cleans up after itself. 19 checks cover invites, admin limits, editing and deleting.
   - **Browser runs:** headless Chrome drives the real journeys, checks for layout shift, contrast, keyboard use and reduced motion, and takes screenshots.
   - **Live checks:** `curl` checks of status codes and security headers, file-by-file comparison of the live site against the code, and real calls to the deployed AI function with a temporary test user that was deleted afterwards.
5. **Deploy:**
   - `npm run deploy` uploads only the public website files to Cloudflare Pages.
   - `npm run setup:supabase` applies the schema, configures sign-in and secrets, deploys the functions, schedules reminders and writes the public config.
   - `npm run seed:products` loads the card catalogue.
   - `node scripts/provision-demo.mjs` gives the demo dataset to existing accounts, once each.
   - Each release bumps the service worker version; the network-first worker then reloads open tabs onto it.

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

### 6.4 Errors found since the last report

Most of these were found by the first real users or by screenshot reviews of the new screens.

| # | Error | Found by | Fix |
|---|---|---|---|
| 18 | **Creating a group failed** for real users: "new row violates row-level security policy for table group_members". The creator's own membership was written with `INSERT … ON CONFLICT DO NOTHING`, which Postgres also checks against the SELECT policy; the creator wasn't a member yet, so the row was rejected and groups were left with 0 members. | A real user | New migration: people can always read their own membership rows, so the creator's row passes the check. |
| 19 | Users kept seeing the **previous release** after a deploy, because the service worker served cached files first. | Real users | Network-first service worker that falls back to the cache offline and reloads tabs when a new version activates. |
| 20 | **Data lost on refresh:** a change made just before a refresh was dropped, because loading from the server overwrote it before it was sent. | A real user | Unsent changes are kept in a pending queue (`pendingKey`) and pushed before loading. |
| 21 | An invited member (Hoai Anh) **never received the invite**: the app added the member but the separate invite row wasn't created. | A real user | A database trigger (`auto_invite`) now creates it, and a backfill created the missing ones. |
| 22 | **Card backs in the home row were blank:** a card with automatic width and a fixed aspect ratio inside a flex row collapsed to 0 width, so the text was clipped. | Screenshot review | Fixed 254 × 160 size; the back layout was checked in both languages. |
| 23 | "**Dad**" didn't match the debt saved under "**Bố**", while removing accents made "me" match "**Mẹ**". | Unit tests for the new intents | A list of relative names in both languages, compared with accents kept. |
| 24 | "Linh paid me back 20k" **created a new debt** from Linh. | Testing Shelly's replies | New repayment intent, checked before the debt parser. |
| 25 | An unknown interest rate showed as **"≈0%"**, which reads as an interest-free loan. | Screenshot review | Shows "Rate unknown – please confirm later"; the payoff date is labelled as an estimate. |
| 26 | The home composer's placeholder was cut off and tile labels wrapped onto two lines. | Screenshot review | Shorter placeholder and adjusted tile layout. |
| 27 | The plan's "What this plan includes" list was cut off on one line, hiding most informal debts. | Screenshot review for this report | Allowed the line to wrap. |
| 28 | The **Owed to you** tile on Loans didn't fill the screen width, because it's a button rather than a section. | Screenshot review for this report | Full-width, left-aligned tile. |

---

## 7. Main limitations

**Early real use**
- Seven real accounts now use the live site, and their first sessions found errors 18 to 21. Groups have only been tried in two small real groups (FinTech Fellowship and VinUni), so more problems with invites and live updates are likely.
- The demo dataset is fictional. Users have to clear it before their own numbers mean anything, and records they add alongside it are mixed with demo ones until then.
- Email comes from a Gmail address through Brevo, so it may land in spam until a domain is bought. The free plan sends 300 emails a day.

**Finance model**
- **Avalanche with flat-rate loans (still open):** Avalanche ranks loans by *current* effective rate. For flat loans that rises as the balance falls, while prepaying doesn't reduce the monthly interest. On the sample data Avalanche (26.56M) costs slightly more than Snowball (26.47M). The recommendation is still correct, because it picks by simulated total cost; only the Avalanche row in *Why?* is misleading. The fix is to rank flat loans by the interest saved by paying them off.
- **Fixed assumptions:** income, costs and rates stay constant, with no late fees or minimum-payment rules. Time moves in whole months, and only VND is supported.
- **Informal debts are simplified:** interest is simple only (no compounding), flexible debts are planned at one fixed monthly amount, and money owed *to* the user is never counted as future income.
- **Unknown rates:** a loan with an unknown rate and term is simulated as a reducing-balance loan, which can understate the cost of a flat-rate loan until the user fills it in.

**AI and language**
- **Rules fallback:** it covers common phrasing but not complex sentences. Gemini covers those, but on the free tier it can be busy.
- **Privacy:** member names and emails are masked before going to Gemini, but other free text isn't, and Google may use free-tier data.
- **Replies to Shelly:** they need `@shelly` or a tap on its buttons, by design, so Shelly never reads untagged messages.
- **New intents are rule-based:** forgiving and repaying are recognised by the rules in English and Vietnamese. Unusual wording falls through to the debt parser or to Gemini, which may read it as a new debt; the confirm card is the safeguard.

**Product**
- **Payments:** no automatic bank checks; users mark payments as paid.
- **Splits with several payers:** they can't be edited in the form; delete and ask Shelly again.
- **Sync:** last write wins when two devices edit the same record offline.
- **Card library:** the artwork is illustrative and the fees need re-checking regularly.
- **Desktop:** the whole app sits inside a phone-sized frame.

**Engineering and compliance**
- **Code structure:** plain scripts sharing global state, at about 6,800 lines of JavaScript, SQL and TypeScript. That's manageable now, but it would benefit from modules as the code grows.
- **Testing gaps:** there are no automated end-to-end tests with real accounts and no accessibility audit beyond contrast, keyboard and reduced-motion checks.
- **Legal review:** before a public launch, `privacy.html` needs review under Vietnam's personal data decree (Decree 13/2023), along with the credit card wording and permission to use bank artwork.
