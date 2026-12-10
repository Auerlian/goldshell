'use strict';
/* =========================================================
   Goldshell – public configuration.
   Everything here is safe to publish (it ships to every browser).
   Secrets (Zalo app secret, Gemini key, VAPID private key) live in
   Supabase Edge Function secrets, never in this file. See docs/SETUP.md.
   Leave SUPABASE_URL empty to run the app in local demo mode only.
   ========================================================= */
const GS_CONFIG = {
  SUPABASE_URL: '',           // e.g. https://abcd1234.supabase.co
  SUPABASE_ANON_KEY: '',      // Project Settings → API → anon / publishable key
  ZALO_APP_ID: '',            // developers.zalo.me → your app → App ID
  SITE_URL: '',               // e.g. https://goldshell.pages.dev (no trailing slash); also the Zalo callback URL
  VAPID_PUBLIC_KEY: ''        // from `npx web-push generate-vapid-keys`
};
