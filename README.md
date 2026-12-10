# Goldshell – AI Financial Companion (prototype)

**Run:** double-click `index.html` (Chrome, Safari or Edge). No installation needed. Data is saved in the browser (localStorage). *Profile → Restore sample data* resets the demo.

## Demo script (6 journeys)
1. **Everyday debt:** Home → tap the Shelly box → type `Hôm nay mua cafe cho Linh 60k, cuối tháng Linh trả` → Confirm → *View money coming in*.
2. **Bank loan:** In chat type `T vay Home Credit 20 triệu, mỗi tháng trả 2 triệu vào ngày 15` → answer the rate question (or "Không nhớ" + "12 tháng") → Confirm → *Open wallet*. Or use 📎 to upload any image and pick "Loan contract" (simulated extraction).
3. **Optimisation:** Chip *Tư vấn trả nợ* → answer 5 questions → *Open plan* → *Why?* (6 strategies compared) → *Stress test* → drag sliders → *Use this shock in my plan*.
4. **Group settlement:** Groups → Hội cà phê văn phòng → confirm Linh's expense → **+** add `Lẩu nướng 640k` → *Simulate: members confirm* → *Settle up* (netting).
5. **Quick Pay:** Notifications → *Pay now* on a loan reminder → bank app (simulated) → approve → *Update Goldshell*.
6. **Partner campaign:** Home banner → SaoMai Bank → review terms & risks → *I'm interested* → 3-step form.

## What is real vs simulated
- **Real:** repayment maths (6 strategies, resilience-constrained choice), stress test, natural-language parsing (rule-based), netting, bilingual UI, local persistence.
- **Simulated (clearly labelled in-app):** AI image/contract reading, bank apps & VietQR, transaction verification, friend web-link confirmation, SMS, partner submissions, ads. Partners are fictional.

## Files
`js/engine.js` financial engine · `js/nlp.js` language parser · `js/chat.js` Shelly conversation · `js/data.js` data model & sample data · `js/ui-*.js` screens · `js/main.js` controller · `css/styles.css` styles.
