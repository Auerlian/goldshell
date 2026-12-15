# Goldshell setup: from keys to a live site

Everything below uses free plans. The site is live at https://goldshell.pages.dev and runs in demo mode until `js/config.js` is filled in (the setup script does that).

All secrets go in `/Users/lapslie/Downloads/goldshell/.env`. Git ignores it and `npm run deploy` never uploads it.

## 1. Supabase project

1. Create a project at supabase.com: Free plan, region **Southeast Asia (Singapore)**. Set a database password.
2. In `.env`:
   - `SUPABASE_PROJECT_REF=` the 20-character id in `https://<ref>.supabase.co`
   - `SUPABASE_DB_PASSWORD=` the database password
   - `SUPABASE_ACCESS_TOKEN=` a personal access token from supabase.com → Account → Access Tokens

## 2. Google sign-in

1. console.cloud.google.com → create a project (e.g. "Goldshell").
2. APIs & Services → **OAuth consent screen** (Google Auth Platform):
   - User type **External**. App name Goldshell, your support email.
   - App domain: home page `https://goldshell.pages.dev`, privacy policy `https://goldshell.pages.dev/privacy`.
   - Scopes: only `openid`, `email`, `profile` (the defaults). These need no Google review.
   - Publish the app (status **In production**), otherwise only listed test users can sign in.
3. APIs & Services → **Credentials** → Create credentials → **OAuth client ID** → type **Web application**:
   - Authorised JavaScript origins: `https://goldshell.pages.dev`
   - Authorised redirect URI: `https://<ref>.supabase.co/auth/v1/callback`
4. In `.env`: `GOOGLE_CLIENT_ID=` and `GOOGLE_CLIENT_SECRET=`.

## 3. Optional

- **Shelly AI:** Google AI Studio (aistudio.google.com) → Get API key → `GEMINI_API_KEY=`. Without it, Shelly uses the rules only.
- **Push reminders:** `PUSH_CONTACT_EMAIL=` an address sent to browser push services as a contact. The script generates the push keys.
- **Email (Brevo):** group invites, debt confirmation links and reminder emails.
  - `BREVO_API_KEY=` from Brevo → SMTP & API → API Keys.
  - `EMAIL_FROM=` a sender address verified in Brevo (Senders, Domains & Dedicated IPs → Senders → add, then click the link Brevo emails you).
  - Brevo → Security → **Authorised IPs**: turn off IP blocking. Supabase functions don't send from fixed IP addresses, so an IP allowlist blocks every email.
  - Each user can send up to 20 emails a day (`EMAIL_DAILY_LIMIT`). Mail from a Gmail address sent through Brevo may land in spam; a sender on your own domain fixes that.

## 4. Run the setup

```sh
npm run setup:supabase   # schema, auth config, secrets, functions, reminder schedule, js/config.js
npm run deploy           # publish the site with the new config
```

The script is safe to re-run. It:
- applies `supabase/migrations` (tables, row-level security, the trigger that creates profiles);
- turns Google sign-in on and email/password sign-in off, and sets the allowed redirect URLs;
- stores secrets for the Edge Functions (`GEMINI_API_KEY`, push keys, `BREVO_API_KEY`, `EMAIL_FROM`, `CRON_SECRET`, `ALLOWED_ORIGINS`, `SITE_URL`);
- deploys `confirm`, `send-reminders`, `shelly-ai`, `send-email`, `delete-account`;
- schedules reminders daily at 01:00 UTC (08:00 in Vietnam) with `pg_cron`;
- writes `SUPABASE_URL`, the public anon key, `SITE_URL` and the push public key into `js/config.js`.

## 5. Before public launch

- Have `privacy.html` (a draft) reviewed for Decree 13/2023 and fill in the bracketed fields.
- Test the flows with two real Google accounts: sign-in, import, group invite and join, expense confirmation, settlement, confirmation link, VietQR, push reminder, AI parsing and photo reading, account deletion.

## Local development

```sh
npm test            # unit + render tests (no network)
npm run check       # syntax check of browser scripts and Edge Functions
npm run serve       # http://localhost:5173 (allowed as a sign-in redirect)
```

To test Google sign-in locally, also add `http://localhost:5173` to the OAuth client's JavaScript origins.
