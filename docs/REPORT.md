# Goldshell: prototype report

Goldshell is a bilingual (Vietnamese/English) mobile web app for people in Vietnam who juggle small debts with friends, formal loans and shared group costs. A turtle mascot, **Shelly**, records debts from chat messages, reminds people of due dates and works out the cheapest safe way to repay.

Live: https://goldshell.pages.dev · Code: https://github.com/Auerlian/goldshell

---

## 1. What the demo does

The demo opens with sample data (3 loans, 12 everyday debts, 2 groups) so every journey works straight away. All data stays in the browser.

| Journey | What the user does | What happens |
|---|---|---|
| **Everyday debt** | Types `Mua cafe cho Linh 60k, cuối tháng Linh trả` ("Bought Linh a coffee, 60k, she pays at the end of the month") | Shelly extracts *who* (Linh), *how much* (60,000 ₫), *direction* (Linh owes you) and *due date* (last day of the month), then shows a confirm card. Nothing is saved until the user taps Confirm. |
| **Bank loan** | Types `T vay Home Credit 20 triệu, mỗi tháng trả 2 triệu vào ngày 15` | Shelly fills in lender, balance, monthly payment and pay day, asks only for the missing interest rate, and can **derive the rate** from the payments if the user doesn't know it (35.1%/yr in this example). |
| **Repayment plan** | Answers 3 questions: income, essential costs, savings | The engine simulates 6 repayment strategies month by month and recommends one, with how much extra to pay, to which loan, and how much to keep for emergencies. *Why?* compares all 6 strategies. |
| **Stress test** | Drags sliders: income drop, rate rise, one-off cost, extra monthly costs | Shows how many months savings would last, and can feed the shock back into the plan. |
| **Group settlement** | Adds `Lẩu nướng 640k` (a 640,000 ₫ hotpot dinner) to a group, then taps *Settle up* | Members confirm their share. Only confirmed expenses count. Netting turns many small debts into the fewest transfers (5 → 3 in the sample). |
| **Quick Pay** | Taps *Pay now* on a reminder | Prefilled payment details and a QR code. The loan balance and history update after the user confirms. |
| **Partner offer** | Opens a sponsored banner | Terms, fees and risks shown before a 3-step "I'm interested" form with explicit consent. |

### What is real and what is simulated

The app labels every simulated element in purple ("Simulated").

| Real in the demo | Simulated in the demo |
|---|---|
| Repayment maths, 6-strategy comparison, stress test | Reading photos of contracts and receipts (fixed sample result) |
| Natural-language recording (rule-based parser, Vietnamese and English) | Bank app deep links, payment approval, transaction verification |
| Group splitting, confirmations, netting and settlement | Friends confirming via a web link; other group members' confirmations |
| Reminders feed, achievements, bilingual UI, export/delete data | SMS invites, push notifications, partner submissions, ads, app lock |
| Local persistence (`localStorage`) | Partners (SaoMai Bank, Lotus Wallet, Bamboo Finance) are fictional |

### The signed-in version (built, not yet connected)

Production code also exists for a version where many simulated items become real. It is deployed, but it stays inactive until the backend keys are added (`docs/SETUP.md`):

- **Accounts and sync:** Google sign-in and cloud sync (Supabase).
- **Groups:** real members, invite links and live updates.
- **Debt confirmation links:** a friend can confirm or dispute a debt without an account.
- **Payments:** real **VietQR** codes that any Vietnamese banking app can scan.
- **Reminders:** daily push notifications.
- **AI:** Google Gemini as a fallback for chat messages and for reading photos.

Until then, the live site runs the demo.

---

## 2. Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser (static web app, no build step)"]
    UI["Screens<br/>ui-home · ui-wallet · ui-groups · ui-other · ui-account"]
    Chat["Shelly conversation<br/>chat.js"]
    NLP["Rule-based parser<br/>nlp.js"]
    Engine["Finance engine<br/>engine.js"]
    Data["State S + selectors, netting<br/>data.js"]
    QR["VietQR payload<br/>vietqr.js"]
    Cloud["Cloud sync layer<br/>cloud.js"]
    SW["Service worker<br/>offline + push"]
  end
  subgraph Supabase["Supabase (Singapore)"]
    Auth["Auth<br/>Google OAuth"]
    DB[("Postgres<br/>row-level security")]
    RT["Realtime"]
    F1["confirm"]
    F2["shelly-ai"]
    F3["send-reminders<br/>(daily, pg_cron)"]
    F4["delete-account"]
  end
  Gemini["Google Gemini"]
  Friend["Friend's browser<br/>confirm page"]
  CF["Cloudflare Pages<br/>hosting"]

  UI --> Chat --> NLP
  Chat -. "only if rules fail" .-> Cloud
  UI --> Engine
  UI --> Data
  UI --> QR
  Data <--> Cloud
  Cloud <--> DB
  Cloud <--> Auth
  RT --> Cloud
  Cloud --> F2 --> Gemini
  Friend --> F1 --> DB
  F3 --> SW
  CF --> Browser
```

**Design rules that shape the architecture**

1. **The AI never produces numbers.** Shelly (rules or Gemini) only extracts what the user said. Every balance, rate, plan and stress result comes from `engine.js`, which is deterministic and unit-tested.
2. **Nothing is saved without a confirm card.** Parsed debts and loans always appear for review first, with Edit and Cancel.
3. **Three record types are never mixed:** everyday debts, formal loans and group expenses. Group balances are *derived* from confirmed expenses and settlements, never stored.
4. **Demo and signed-in modes share one codebase.** The screens work on an in-memory state object `S`. In demo mode `save()` writes it to `localStorage`. When signed in, `cloud.js` diffs it against the last synced copy and pushes the changes to Supabase.
5. **Secrets never reach the browser.** The Gemini key and the push private key live in Supabase function secrets. The browser only holds the public anon key, and row-level security limits each user to their own rows and their groups.

| Layer | Files | Size |
|---|---|---|
| Screens and controller | `js/ui-*.js`, `js/main.js`, `css/styles.css` | ~2,400 lines |
| Conversation and parser | `js/chat.js`, `js/nlp.js` | ~750 lines |
| Finance engine and data model | `js/engine.js`, `js/data.js` | ~480 lines |
| Cloud layer, VietQR, confirm page | `js/cloud.js`, `js/vietqr.js`, `js/banks.js`, `js/confirm-page.js` | ~640 lines |
| Backend | `supabase/migrations/*.sql`, 4 Edge Functions | ~650 lines |

---

## 3. Key screens

Captured from the live demo in headless Chrome at phone size (`docs/screens/`).

<table>
<tr>
<td align="center"><img src="screens/02-home.png" width="230"><br><b>Home</b><br>Money in/out, next dues, chat entry</td>
<td align="center"><img src="screens/03-chat-confirm.png" width="230"><br><b>Chat → confirm card</b><br>Parsed from one sentence</td>
<td align="center"><img src="screens/04-chat-loan.png" width="230"><br><b>Loan from chat</b><br>Rate derived from payments</td>
</tr>
<tr>
<td align="center"><img src="screens/05-wallet.png" width="230"><br><b>Loans wallet</b><br>Debt over time, upcoming payments</td>
<td align="center"><img src="screens/06-planner.png" width="230"><br><b>Repayment plan</b><br>Recommendation with reasons</td>
<td align="center"><img src="screens/07-planner-why.png" width="230"><br><b>Why?</b><br>All 6 strategies compared</td>
</tr>
<tr>
<td align="center"><img src="screens/08-stress.png" width="230"><br><b>Stress test</b><br>Income −30%, rates +2%</td>
<td align="center"><img src="screens/10-group-chat.png" width="230"><br><b>Group</b><br>Expenses with per-member confirmation</td>
<td align="center"><img src="screens/11-settle.png" width="230"><br><b>Settle up</b><br>5 debts netted to 3 transfers</td>
</tr>
<tr>
<td align="center"><img src="screens/13-quickpay-demo.png" width="230"><br><b>Quick Pay (demo)</b><br>Simulated QR and bank hand-off</td>
<td align="center"><img src="screens/15-sign-in.png" width="230"><br><b>Sign-in (signed-in build)</b><br>Google or sample data</td>
<td align="center"><img src="screens/16-vietqr.png" width="230"><br><b>Real VietQR</b><br>Standard NAPAS payload</td>
</tr>
</table>

More: `01-onboarding.png`, `09-groups.png`, `12-notifications.png`, `14-about-real-vs-simulated.png`.

---

## 4. Finance logic

All of this is in `js/engine.js` (about 200 lines). Amounts are VND; time steps are months.

### 4.1 Interest

- **Reducing balance** (banks, cards): monthly interest = balance × rate ÷ 12.
- **Flat rate** (common in Vietnamese consumer finance): monthly interest = *original principal* × rate ÷ 12, charged until the loan is fully repaid. This is why a "21% flat" loan costs far more than 21% on a reducing balance. On the sample FE Credit loan, the monthly interest is 525,000 ₫ flat versus 320,793 ₫ if the same balance were on a reducing rate.
- **Effective rate**, used to compare loans: this month's interest × 12 ÷ current balance. FE Credit's 21% flat becomes **34.4%** effective at its current balance.
- **Derived rate:** when the user doesn't know the rate, the engine solves the annuity formula *M = P·i / (1 − (1+i)⁻ⁿ)* for *i* by bisection. For 20M borrowed, 2M a month over 12 months, it finds **35.1%/yr**, which is shown with an "estimated from payments" tag.

### 4.2 The plan: resilience first, then cost

1. **Capacity** = income − essential expenses − all required loan payments. If it's negative, the plan says so ("income isn't covering everything"), shows how long savings last, and recommends nothing extra.
2. **Emergency reserve** = reserve months (1, 3 or 6) × essential expenses. If a stress scenario is active, the reserve grows to cover the one-off cost plus that many months of the scenario's deficit.
3. **Six strategies** are simulated month by month over the same horizon: the months until the current plan is debt-free, clamped to 12–120. Each month, required payments are made first. The surplus then goes to extra repayments in each strategy's order, net of early-repayment fees. Savings above the reserve can be used as a one-off lump sum in month 1.

| Strategy | Extra money goes first to |
|---|---|
| Baseline | Nothing; keep paying the schedule and save the surplus |
| Avalanche | Highest effective rate, net of the prepayment fee |
| Snowball | Smallest balance |
| Cash Flow Index | Lowest balance ÷ monthly payment (frees cash fastest) |
| Maturity | Loan ending soonest |
| Liquidity | Refill the reserve first, then highest rate |

4. **Feasibility filter:** a strategy is dropped if, in any month, savings would fall below the reserve. If savings are already below the reserve, only Baseline and Liquidity are allowed.
5. **Pick by the user's priority:** *Pay less interest* means the lowest interest + fees; *Pay off faster* means the fewest months; *Stay safe* means the most savings kept.

**Worked example (sample data).** Income 28M, essentials 12M, savings 40M, 3-month reserve:
- **Required payments:** 10.99M a month, leaving a capacity of 5.01M.
- **Reserve:** 36M, so 4M of savings can go to debt now.
- **Baseline:** debt-free in 42 months, 49.5M in interest and fees.
- **Recommended:** debt-free in 19 months, 26.5M. The planner screen shows the difference: **23.1M saved, 23 months sooner**, with an extra 5.01M + 4M = **9.008M** to TPBank this month.

### 4.3 Stress test

- **Income** is reduced by the slider percentage.
- **Floating-rate rise:** applies only to reducing-balance loans; flat contracts are fixed.
- **Outflow** = essentials + extra monthly costs + shocked required payments.
- **Result:** survival months = (savings − one-off cost) ÷ monthly deficit.

Sample: income −30% and rates +2% gives a deficit of **3,815,500 ₫ a month** and savings lasting **10.5 months**. Following the plan, which keeps only 36M, that becomes 9.4 months.

### 4.4 Groups

- **Balances:** each member's balance = what they paid − their shares, plus or minus settlements, counting only fully confirmed expenses.
- **Netting:** greedy. The largest debtor pays the largest creditor, and this repeats until everyone is within 500 ₫ of zero.
- **Equal splits:** rounded down to 1,000 ₫, with the remainder given to the first person.

---

## 5. Build workflow

1. **Prototype:** the demo was built as dependency-free vanilla JavaScript that runs by opening `index.html`, with real maths and labelled simulations.
2. **Version control:** the folder was turned into a git repository and connected to GitHub.
3. **Spec:** every feature was listed with its real/simulated status (`docs/PRODUCT_SPEC.md`), followed by a phased plan and open questions. The answers became constraints: Vietnam only, web app only, no budget, no partners yet, AI if cheap, no data-residency rule.
4. **Design decisions recorded in the spec:**
   - **Backend:** Supabase, for Postgres, row-level security, realtime, auth and server functions.
   - **No build step:** the existing scripts are kept as they are, and the two libraries are copied into `vendor/`.
   - **Sign-in:** Zalo was chosen first and later replaced by Google. Phone OTP was ruled out because every SMS costs money.
5. **Phase 1 implementation:**
   - Database schema and access rules.
   - 4 server functions.
   - The cloud sync layer.
   - Signed-in screens and the public confirm page.
   - VietQR, the offline service worker and a draft privacy policy.

   This was written without running against live services, because the keys didn't exist yet.
6. **Verification without keys:**
   - **Tests:** 20 `node --test` tests covering the engine, parser, netting, unique IDs, VietQR (checked field by field against the NAPAS format) and phone numbers. Two render tests draw every screen in both modes and both languages with a stub DOM.
   - **Syntax check:** `npm run check` parses every browser script and server function.
   - **Screenshots:** the demo journeys were driven in headless Chrome, with zero console errors.
   - **Parser probes:** 12 varied real-world messages were run through the parser (section 6).
7. **Deployment:** `npm run deploy` copies only the public files into `dist/` and uploads them to Cloudflare Pages. The live site was then checked with `curl`: status codes, security headers and that private files were never uploaded.
8. **Backend setup:** a one-command script reads `.env` and does the whole backend setup, ready for when the keys arrive (`npm run setup:supabase`).

---

## 6. Errors found in AI output, and fixes

The code was written with an AI coding assistant. Testing found these errors in its output, as well as in the outputs of the app's own rule-based "AI" and finance engine.

| # | Error | How it was found | Fix |
|---|---|---|---|
| 1 | **Syntax error:** a stray `]` in two `splice(...)` calls in `ui-other.js` would have stopped the whole app loading. | `npm run check` | Removed the brackets. The first fix only caught one of the two; the check failed again and the second was fixed. The syntax check now runs on every change. |
| 2 | **IDs too weak for shared data:** IDs were 7 random characters, which was fine for one browser but risky once group messages from many users share one table. | Design review while adding sync | Switched to `crypto.randomUUID()`; a test generates 2,000 IDs and checks they're unique. |
| 3 | **Database permissions that didn't apply:** the schema used `REVOKE UPDATE (column)`, which Postgres ignores while a table-wide grant exists. Users could have edited protected columns such as a group's invite code. | Review of the migration | Revoke at table level, then grant only the editable columns. Not yet run against a real database. |
| 4 | **AI fallback overwrote defaults:** merging Gemini's result copied `desc: undefined` over the default description. | Code review | Only set the description when Gemini returned one. |
| 5 | **Parser misread a credit card as a bank loan:** `thẻ tín dụng TPBank còn nợ 12 triệu` (TPBank credit card, 12M owed) became type *bank*, because the lender's default type won over the words "credit card". | Probing the parser with 12 messages | An explicit "credit card" now always wins; regression test added. |
| 6 | **Privacy headers lost on the live site:** Cloudflare redirects `/confirm.html` to `/confirm`, so the no-referrer and no-store headers aimed at the debt-confirmation page never applied. | `curl` checks after the first deploy | Links and headers now use `/confirm`. |
| 7 | **Offline install could fail:** the service worker pre-cached `index.html`, which also redirects, and one failed file stops the whole cache install. | Same `curl` checks | Removed it from the list and bumped the cache version. |
| 8 | **Avalanche ranks flat-rate loans wrongly:** see below. | Recomputing the planner's numbers by hand for this report | **Not fixed yet.** The recommendation is unaffected (see below); the fix is noted in section 7. |

**Error 8 in detail.** Avalanche orders loans by *current* effective rate. For a flat loan that figure rises as the balance falls, but paying part of a flat loan early does not lower its monthly interest. The only saving comes from finishing it sooner. So Avalanche puts FE Credit first, and on the sample data it costs 26.56M while Snowball costs 26.47M. Snowball should never beat the "highest cost first" strategy on interest.

The recommendation is still right, because the final choice uses the simulated total cost, not the heuristic. The screenshots show Snowball's result (TPBank first). Avalanche's label in *Why?* is the misleading part.

**The app's own AI outputs (parser probes).** The other 11 of the 12 messages parsed as expected. In 4 of them a field was left blank:
- **No direction:** `Trả tiền điện giúp Trang 350k` ("Paid Trang's electricity bill, 350k") and `Bought Minh lunch 85k`.
- **No person:** `Hùng ứng trước tiền vé 1.200.000đ` ("Hùng paid for the tickets up front, 1,200,000 ₫").
- **No pay day:** the TPBank card message.

This is the intended behaviour: Shelly asks a follow-up question ("Who owes whom?") instead of guessing. The Gemini fallback has **not** been tested on live output yet. Its server code validates every field, rejecting non-positive amounts, rates over 200% and malformed dates, before anything reaches the confirm card.

---

## 7. Main limitations

**Untested against live services**
- **Backend never run:** the backend (schema, access rules, server functions, Google sign-in, Gemini, push) has passed syntax and design checks only. It needs an end-to-end run with two real Google accounts once the keys exist.
- **Avalanche with flat-rate loans (error 8):** the fix is to rank flat loans by the interest saved by paying them off, not by the current effective rate.

**Finance model**
- **Fixed assumptions:** income, expenses and rates stay constant, with no inflation, salary growth or variable spending.
- **Simplified card debt:** credit cards are modelled as a fixed monthly payment, not a minimum-payment rule.
- **Missing costs:** there are no late fees or penalty interest.
- **Coarse time steps:** months only, so pay days within a month don't change interest.
- **Rate shocks:** the stress test applies them only to reducing-balance loans and assumes flat contracts are fixed.
- **Not advice:** the plan is guidance; the app shows a disclaimer.

**Language understanding**
- **Rule-based parsing:** it covers common Vietnamese and English phrasing but fails on unusual wording, slang or several debts in one message.
- **Narrow AI fallback:** Gemini only handles debts and loans; planning questions stay rule-based.
- **Partial privacy masking:** only friends already in the user's records have their names hidden before a message goes to Gemini. Google may use free-tier data to improve its services.

**Product and data**
- **Payments unverified:** Goldshell can't see bank transactions, so users mark payments as paid themselves.
- **Simple sync:** last write wins. Two devices editing the same record offline can overwrite each other, and other members' group messages can't be edited.
- **Phone numbers unverified:** they are optional and typed by the user; there is no SMS sign-in without a budget.
- **iPhone push:** iOS only delivers push to the app once it's installed to the home screen.
- **Demo only:** partner offers, the app lock and bank account linking exist only in the demo.

**Engineering and compliance**
- **Global state:** plain scripts share one global state object. Fine at ~4,000 lines, but harder to grow without modules.
- **Thin end-to-end testing:** tests are unit and render tests; there are no browser end-to-end tests and no accessibility audit.
- **Draft privacy policy:** `privacy.html` needs legal review under Vietnam's personal data decree (Decree 13/2023) before public launch.
