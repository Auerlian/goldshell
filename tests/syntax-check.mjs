// Syntax-checks every browser script and Edge Function without running them.
import { readdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
let bad = 0;
for (const f of readdirSync('js').filter(f => f.endsWith('.js')).map(f => 'js/' + f).concat(['sw.js'])) {
  try { new vm.Script(readFileSync(f, 'utf8'), { filename: f }); } catch (e) { bad++; console.error(f, e.message); }
}
const ts = readdirSync('supabase/functions', { recursive: true }).filter(f => f.endsWith('.ts')).map(f => 'supabase/functions/' + f);
for (const f of ts) {
  try { execFileSync('npx', ['--yes', 'esbuild@0.24.0', f, '--loader:.ts=ts', '--log-level=error'], { stdio: ['ignore', 'ignore', 'pipe'] }); }
  catch (e) { bad++; console.error(f, String(e.stderr)); }
}
console.log(bad ? `${bad} file(s) with syntax errors` : `OK: ${ts.length} Edge Function files and all browser scripts parse`);
process.exit(bad ? 1 : 0);
