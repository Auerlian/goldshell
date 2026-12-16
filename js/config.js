'use strict';
/* =========================================================
   Goldshell – public configuration.
   Everything here is safe to publish (it ships to every browser).
   Secrets (Google OAuth secret, Gemini key, VAPID private key) live in
   Supabase Edge Function secrets, never in this file. See docs/SETUP.md.
   Leave SUPABASE_URL empty to run the app in local demo mode only.
   ========================================================= */
const GS_CONFIG = {
  SUPABASE_URL: 'https://cihrxwwhahqqlghgpkso.supabase.co',           // e.g. https://abcd1234.supabase.co
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNpaHJ4d3doYWhxcWxnaGdwa3NvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczNTEyNjMsImV4cCI6MjExMjkyNzI2M30.VeIQyd12N-GHhPeCi1JozhLEv5BVpDpqH85ApHaPkzI',      // Project Settings → API → anon / publishable key
  SITE_URL: 'https://goldshell.pages.dev',               // e.g. https://goldshell.pages.dev (no trailing slash); Google sign-in returns here
  VAPID_PUBLIC_KEY: 'BME7tEW_23_D2YTgSjNYwepEZiJGvA9IagdoCGg9jV2ZfLD8our2V6InnOGYa0WDJrKanzSp1Mb3OpSHmspkfBE'        // from `npx web-push generate-vapid-keys`
};
