// VELLORA smoke test: opens every main page in a real browser at phone and desktop sizes.
// Fails on any uncaught script error or a page wider than the screen.
// Read-only: it only loads pages (the live library is read like any visitor would).
// Usage: node tests/smoke.mjs http://127.0.0.1:8080/vellora/
import puppeteer from 'puppeteer';
import { readFileSync } from 'node:fs';

const BASE = (process.argv[2] || 'http://127.0.0.1:8080/vellora/').replace(/\/?$/, '/');
const sitemap = readFileSync(new URL('../sitemap.xml', import.meta.url), 'utf8');
const bookId = (sitemap.match(/reader\.html\?id=([0-9a-f-]{36})/) || [])[1];
const pages = [
  ['Home', ''],
  ['Reader', bookId ? 'reader.html?id=' + bookId : 'reader.html'],
  ['Submit', 'submit.html'],
  ['Admin', 'admin.html'],
  ['Analytics', 'analytics/']
];
const sizes = [[390, 844, 'phone'], [1440, 900, 'desktop']];
const IGNORE = [/favicon/i, /net::ERR_/i, /Failed to load resource/i, /ERR_BLOCKED_BY_CLIENT/i];

const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
let failed = 0;
const lines = [];
for (const [name, path] of pages) {
  for (const [w, h, label] of sizes) {
    const page = await browser.newPage();
    await page.setViewport({ width: w, height: h, isMobile: w < 600, hasTouch: w < 600 });
    const errors = [], warnings = [];
    page.on('pageerror', (e) => errors.push(String(e.message || e).split('\n')[0]));
    page.on('console', (m) => { if (m.type() === 'error' && !IGNORE.some((r) => r.test(m.text()))) warnings.push(m.text().slice(0, 160)); });
    let status = 0;
    try {
      const res = await page.goto(BASE + path, { waitUntil: 'networkidle2', timeout: 45000 });
      status = res ? res.status() : 0;
      await new Promise((r) => setTimeout(r, 2500));
      const { sw, iw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
      if (sw > iw + 1) errors.push(`page is ${sw}px wide on a ${iw}px screen`);
    } catch (e) { errors.push('could not load: ' + e.message); }
    if (status >= 400) errors.push('HTTP ' + status);
    const ok = errors.length === 0;
    if (!ok) failed++;
    lines.push(`${ok ? 'PASS' : 'FAIL'}  ${name} (${label})${errors.length ? '\n      ' + errors.join('\n      ') : ''}${warnings.length ? '\n      console: ' + warnings.slice(0, 3).join(' | ') : ''}`);
    await page.close();
  }
}
await browser.close();
console.log(lines.join('\n'));
console.log(failed ? `\n${failed} check(s) failed` : '\nAll pages passed');
process.exit(failed ? 1 : 0);
