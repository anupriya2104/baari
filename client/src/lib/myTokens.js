import { today } from './time.js';

// Patients have no account, so the phone itself remembers today's tokens.
const KEY = 'baari-tokens';

export function myTokens() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) ?? [];
    return saved.filter((entry) => entry.day === today()).map((entry) => entry.key);
  } catch {
    return [];
  }
}

export function rememberToken(key) {
  try {
    const entries = [key, ...myTokens().filter((other) => other !== key)].slice(0, 6);
    localStorage.setItem(KEY, JSON.stringify(entries.map((entry) => ({ key: entry, day: today() }))));
  } catch { /* storage is off; the link in the address bar still works */ }
}
