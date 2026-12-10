# Goldshell setup: from keys to a live site

Everything below uses free plans. Until step 6 is done the app runs in demo mode (sample data, all integrations simulated).

You need: Node 18+, the Supabase CLI (`brew install supabase/tap/supabase`), and this repo on GitHub.

## 1. Supabase project

1. Create a project at supabase.com. Region: **Southeast Asia (Singapore)**.
2. Note from Project Settings → API: **Project URL**, **anon (publishable) key**, and the **project ref** (the `abcd1234` in `abcd1234.supabase.co`).
3. Authentication → Sign In / Providers:
   - Keep **Email** enabled (the Zalo sign-in uses it internally to mint sessions; no emails are sent).
   - Turn **off** "Allow new users to sign up". Accounts are only created by the `zalo-auth` function.
4. Link and push the schema:
   ```sh
   supabase login
   supabase link --project-ref <ref>
   supabase db push
   ```

## 2. Zalo app

1. Go to developers.zalo.me → create an app → add the **Social API / Đăng nhập với Zalo** product.
2. Set the **callback URL** to your site URL with a trailing slash, e.g. `https://goldshell.pages.dev/`. It must match `SITE_URL + '/'` exactly.
3. Note the **App ID** and **Secret key**.
4. Open question from the spec: check whether Zalo will grant phone-number access for web login. The app works without it (users type their phone, stored as unverified).

## 3. Gemini API key

Google AI Studio (aistudio.google.com) → Get API key. Free tier, rate-limited. The `shelly-ai` function also caps each user at 30 AI calls per day (`AI_DAILY_LIMIT`).

## 4. Web push keys (generated locally, no account)

```sh
npx web-push generate-vapid-keys
```

## 5. Edge Function secrets and deploy

```sh
supabase secrets set \
  ZALO_APP_ID=<app id> ZALO_APP_SECRET=<secret key> \
  GEMINI_API_KEY=<key> \
  VAPID_PUBLIC_KEY=<public> VAPID_PRIVATE_KEY=<private> VAPID_SUBJECT=mailto:<your email> \
  CRON_SECRET=$(openssl rand -hex 32) \
  ALLOWED_ORIGINS=https://goldshell.pages.dev

supabase functions deploy zalo-auth --no-verify-jwt
supabase functions deploy confirm --no-verify-jwt
supabase functions deploy send-reminders --no-verify-jwt
supabase functions deploy shelly-ai
supabase functions deploy delete-account
```

`SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are provided to functions automatically.
Keep the `CRON_SECRET` value; step 8 needs it.

## 6. Public config

Fill in `js/config.js` (all values are public):

```js
SUPABASE_URL: 'https://<ref>.supabase.co',
SUPABASE_ANON_KEY: '<anon key>',
ZALO_APP_ID: '<app id>',
SITE_URL: 'https://goldshell.pages.dev',
VAPID_PUBLIC_KEY: '<public>'
```

## 7. Hosting (Cloudflare Pages)

Cloudflare dashboard → Workers & Pages → Create → Pages → connect the GitHub repo.
Build command: *(none)*. Output directory: `/`. Every push to `main` deploys.
`_headers` sets the security headers (CSP allows only this site and `*.supabase.co`).
Bump `VERSION` in `sw.js` on each release so installed apps pick up new files.

## 8. Daily reminders

In the Supabase SQL editor (Database → Extensions: enable `pg_cron` and `pg_net` first):

```sql
select cron.schedule('goldshell-reminders', '0 1 * * *', $$
  select net.http_post(
    url := 'https://<ref>.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object('Authorization', 'Bearer <CRON_SECRET>', 'Content-Type', 'application/json'),
    body := '{}'::jsonb);
$$);
```

`0 1 * * *` is 01:00 UTC = 08:00 in Vietnam.

## 9. Before public launch

- Have `privacy.html` (a draft) reviewed for Decree 13/2023 and fill in the bracketed fields.
- Check the end-to-end flows listed in `docs/PRODUCT_SPEC.md` with two real Zalo accounts.

## Local development

```sh
npm test            # unit + render tests (no network)
npm run check       # syntax check of browser scripts and Edge Functions
npm run serve       # http://localhost:5173
```

With `js/config.js` empty, the local site runs in demo mode. Zalo only redirects to registered callback URLs, so test sign-in on the deployed site unless Zalo accepts a localhost callback for your app.
