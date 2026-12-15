#!/usr/bin/env node
// One-shot Supabase setup from .env. Safe to re-run. Never prints secret values.
//
// Required in .env:  SUPABASE_ACCESS_TOKEN, SUPABASE_PROJECT_REF, SUPABASE_DB_PASSWORD,
//                    GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
// Optional in .env:  GEMINI_API_KEY (enables Shelly's AI), PUSH_CONTACT_EMAIL (enables push reminders),
//                    BREVO_API_KEY + EMAIL_FROM (enables invite, confirmation and reminder emails),
//                    SITE_URL (default https://goldshell.pages.dev)
// Generated into .env if missing: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, CRON_SECRET
//
// Steps: link project → apply schema → configure auth (Google on, email/password off, redirect URLs)
//        → function secrets → deploy functions → schedule daily reminders → fill in js/config.js
import { readFileSync, writeFileSync, appendFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const ENV_FILE = join(ROOT, '.env');
const API = 'https://api.supabase.com/v1';

function readEnv() {
  const out = {};
  for (const line of readFileSync(ENV_FILE, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && m[2]) out[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
  return out;
}
const env = readEnv();
const step = s => console.log(`\n▶ ${s}`);
const fail = s => { console.error(`✖ ${s}`); process.exit(1); };

const missing = ['SUPABASE_ACCESS_TOKEN', 'SUPABASE_PROJECT_REF', 'SUPABASE_DB_PASSWORD', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'].filter(k => !env[k]);
if (missing.length) fail(`Missing in .env: ${missing.join(', ')}`);
if (!/^[a-z0-9]{20}$/.test(env.SUPABASE_PROJECT_REF)) fail('SUPABASE_PROJECT_REF should be the 20-character id from https://<ref>.supabase.co');
const REF = env.SUPABASE_PROJECT_REF;
const SITE = (env.SITE_URL || 'https://goldshell.pages.dev').replace(/\/$/, '');
const SUPABASE_URL = `https://${REF}.supabase.co`;

function addToEnv(key, value) { appendFileSync(ENV_FILE, `\n${key}=${value}`); env[key] = value; }
function sh(args, { input } = {}) {
  const r = spawnSync('npx', ['--yes', 'supabase@2', ...args], {
    cwd: ROOT, input, encoding: 'utf8', stdio: [input ? 'pipe' : 'ignore', 'pipe', 'pipe'],
    env: { ...process.env, SUPABASE_ACCESS_TOKEN: env.SUPABASE_ACCESS_TOKEN, SUPABASE_DB_PASSWORD: env.SUPABASE_DB_PASSWORD }
  });
  const text = (r.stdout + r.stderr).split(env.SUPABASE_DB_PASSWORD).join('***');
  if (r.status !== 0) fail(`supabase ${args[0]} ${args[1] || ''} failed:\n${text.slice(-2000)}`);
  return text;
}
async function api(method, path, body) {
  const r = await fetch(API + path, {
    method, headers: { Authorization: `Bearer ${env.SUPABASE_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await r.text();
  if (!r.ok) fail(`${method} ${path} → ${r.status}: ${text.slice(0, 500)}`);
  try { return JSON.parse(text); } catch { return text; }
}

// 0. Generated secrets
if (!env.CRON_SECRET) addToEnv('CRON_SECRET', randomBytes(32).toString('hex'));
const pushOn = !!env.PUSH_CONTACT_EMAIL;
if (pushOn && !(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY)) {
  step('Generating web push keys');
  const r = spawnSync('npx', ['--yes', 'web-push@3.6.7', 'generate-vapid-keys', '--json'], { encoding: 'utf8' });
  if (r.status !== 0) fail('web-push key generation failed');
  const k = JSON.parse(r.stdout);
  addToEnv('VAPID_PUBLIC_KEY', k.publicKey); addToEnv('VAPID_PRIVATE_KEY', k.privateKey);
}

step(`Linking project ${REF}`);
sh(['link', '--project-ref', REF, '--password', env.SUPABASE_DB_PASSWORD]);

step('Applying database schema');
sh(['db', 'push', '--password', env.SUPABASE_DB_PASSWORD], { input: 'y\n' });

step('Configuring sign-in (Google on, email/password off)');
await api('PATCH', `/projects/${REF}/config/auth`, {
  site_url: SITE,
  uri_allow_list: [`${SITE}/`, `${SITE}/**`, 'http://localhost:5173/'].join(','),
  external_google_enabled: true,
  external_google_client_id: env.GOOGLE_CLIENT_ID,
  external_google_secret: env.GOOGLE_CLIENT_SECRET,
  external_email_enabled: false,       // no email/password accounts can be created with the public key
  disable_signup: false                 // Google sign-in must be able to create new users
});

step('Setting function secrets');
const secrets = { CRON_SECRET: env.CRON_SECRET, ALLOWED_ORIGINS: `${SITE},http://localhost:5173`, SITE_URL: SITE };
const emailOn = !!(env.BREVO_API_KEY && env.EMAIL_FROM);
if (emailOn) Object.assign(secrets, { BREVO_API_KEY: env.BREVO_API_KEY, EMAIL_FROM: env.EMAIL_FROM });
if (env.GEMINI_API_KEY) secrets.GEMINI_API_KEY = env.GEMINI_API_KEY;
if (pushOn) Object.assign(secrets, { VAPID_PUBLIC_KEY: env.VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY: env.VAPID_PRIVATE_KEY, VAPID_SUBJECT: `mailto:${env.PUSH_CONTACT_EMAIL}` });
const dir = mkdtempSync(join(tmpdir(), 'gs-')), file = join(dir, 'secrets.env');
writeFileSync(file, Object.entries(secrets).map(([k, v]) => `${k}=${v}`).join('\n'), { mode: 0o600 });
try { sh(['secrets', 'set', '--project-ref', REF, '--env-file', file]); } finally { rmSync(dir, { recursive: true, force: true }); }
console.log(`  set: ${Object.keys(secrets).join(', ')}`);

step('Deploying functions');
for (const [fn, noJwt] of [['confirm', true], ['send-reminders', true], ['shelly-ai', false], ['send-email', false], ['delete-account', false]]) {
  sh(['functions', 'deploy', fn, '--project-ref', REF, '--use-api', ...(noJwt ? ['--no-verify-jwt'] : [])]);
  console.log(`  deployed ${fn}`);
}

if (pushOn || emailOn) {
  step('Scheduling daily reminders (08:00 Vietnam time)');
  const q = s => `'${String(s).replace(/'/g, "''")}'`;
  await api('POST', `/projects/${REF}/database/query`, { query: `
    create extension if not exists pg_cron;
    create extension if not exists pg_net;
    select cron.unschedule(jobid) from cron.job where jobname = 'goldshell-reminders';
    select cron.schedule('goldshell-reminders', '0 1 * * *', $cron$
      select net.http_post(
        url := ${q(`${SUPABASE_URL}/functions/v1/send-reminders`)},
        headers := jsonb_build_object('Authorization', ${q('Bearer ' + env.CRON_SECRET)}, 'Content-Type', 'application/json'),
        body := '{}'::jsonb);
    $cron$);` });
} else console.log('\n• Reminders skipped (add PUSH_CONTACT_EMAIL and/or BREVO_API_KEY + EMAIL_FROM to .env)');

step('Writing public values into js/config.js');
const keys = await api('GET', `/projects/${REF}/api-keys?reveal=false`);
const anon = (keys.find(k => k.name === 'anon') || keys.find(k => k.type === 'publishable'))?.api_key;
if (!anon) fail('Could not find the anon / publishable key');
const cfgPath = join(ROOT, 'js/config.js');
let cfg = readFileSync(cfgPath, 'utf8');
const setCfg = (k, v) => { cfg = cfg.replace(new RegExp(`(${k}:\\s*)'[^']*'`), `$1'${v}'`); };
setCfg('SUPABASE_URL', SUPABASE_URL); setCfg('SUPABASE_ANON_KEY', anon); setCfg('SITE_URL', SITE);
if (pushOn) setCfg('VAPID_PUBLIC_KEY', env.VAPID_PUBLIC_KEY);
writeFileSync(cfgPath, cfg);

console.log(`\n✔ Supabase is set up. Shelly AI: ${env.GEMINI_API_KEY ? 'on' : 'off (no GEMINI_API_KEY)'} · Push: ${pushOn ? 'on' : 'off'} · Email: ${emailOn ? 'on' : 'off (needs BREVO_API_KEY and EMAIL_FROM)'}`);
console.log('  Next: run `npm run deploy` to publish the updated js/config.js.');
