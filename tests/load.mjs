// Loads the browser's classic scripts into one VM context, like <script> tags sharing globals.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const FILES = ['js/core.js', 'js/engine.js', 'js/data.js', 'js/debts.js', 'js/demo-data.js', 'js/nlp.js', 'js/banks.js', 'js/vietqr.js', 'js/split.js', 'js/group-shelly.js', 'js/products.js', 'js/ui-account.js', 'js/visual.js', 'js/lenders.js'];
export function loadApp() {
  const store = new Map();
  const ctx = vm.createContext({
    console, crypto: globalThis.crypto, Intl, Date, Math, JSON, URLSearchParams, TextEncoder,
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    sessionStorage: { getItem: () => null, setItem() { }, removeItem() { } },
    window: {}, navigator: {}, document: { querySelector: () => null, querySelectorAll: () => [] }
  });
  for (const f of FILES) vm.runInContext(readFileSync(f, 'utf8'), ctx, { filename: f });
  vm.runInContext("S = seedState('vi', 'Test');", ctx);
  return { run: code => vm.runInContext(code, ctx), ctx };
}
