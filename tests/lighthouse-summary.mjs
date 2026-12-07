// Turns Lighthouse JSON reports into a score table plus the top issues to fix.
// Usage: node tests/lighthouse-summary.mjs <dir-with-*.json>
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] || 'lh';
const cats = ['performance', 'accessibility', 'best-practices', 'seo'];
const out = ['| Page | Performance | Accessibility | Best practices | SEO |', '|---|---|---|---|---|'];
const issues = [];
for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
  const r = JSON.parse(readFileSync(join(dir, f), 'utf8'));
  const s = (c) => (r.categories[c] && r.categories[c].score != null ? Math.round(r.categories[c].score * 100) : '–');
  out.push(`| ${f.replace('.json', '')} | ${cats.map(s).join(' | ')} |`);
  for (const c of cats) {
    for (const ref of (r.categories[c] && r.categories[c].auditRefs) || []) {
      const a = r.audits[ref.id];
      if (ref.weight > 0 && a && a.score !== null && a.score < 0.9) issues.push(`- **${f.replace('.json', '')}** · ${c}: ${a.title}${a.displayValue ? ' (' + a.displayValue + ')' : ''}`);
    }
  }
}
console.log(out.join('\n'));
console.log('\n### Items below 90\n' + (issues.length ? [...new Set(issues)].slice(0, 60).join('\n') : 'None'));
