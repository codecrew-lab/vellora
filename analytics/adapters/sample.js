/* SAMPLE adapter: generated numbers for previewing the layout only.
   - The dashboard loads it only on a local machine (localhost / 127.0.0.1) with ?sample=1.
     On the live site it is never used, so it cannot pass sample numbers off as real ones.
   - Every screen shows a "Sample data, not real" banner while it is active.
   - Book names are placeholders ("Sample book 1"), never real or invented titles.
   - Countries are left unmeasured, the owner's choice. */
const rand = (seed) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const days = (r) => { const out = []; let d = new Date(r.from + 'T00:00:00Z'); const end = Date.parse(r.to + 'T00:00:00Z'); while (d.getTime() <= end) { out.push(d.toISOString().slice(0, 10)); d = new Date(d.getTime() + 864e5); } return out; };
const seedOf = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const visitorsOn = (day) => { const r = rand(seedOf(day))(); const dow = new Date(day + 'T00:00:00Z').getUTCDay(); const t = (Date.parse(day) - Date.parse('2026-01-01')) / 864e5; return Math.round(38 + t * 0.08 + (dow === 0 || dow === 6 ? 14 : 0) + r * 22); };
const sum = (a, k) => a.reduce((s, x) => s + x[k], 0);
const wait = () => new Promise((r) => setTimeout(r, 250));

function dailyRows(range) { return days(range).map((date) => { const v = visitorsOn(date); return { date, visitors: v, pageViews: Math.round(v * (2.6 + rand(seedOf(date + 'p'))() * 0.8)) }; }); }
function share(total, parts) { const w = parts.reduce((s, p) => s + p[1], 0); return parts.map(([name, wt]) => ({ name, value: Math.round((total * wt) / w) })); }

export default {
  id: 'sample', label: 'Sample data', kind: 'sample',
  capabilities: { overview: true, traffic: true, reading: true, audience: true, activity: true, realtime: false },
  async getOverview(range) {
    await wait();
    const n = days(range).length, prevTo = new Date(Date.parse(range.from + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
    const prevFrom = new Date(Date.parse(prevTo + 'T00:00:00Z') - (n - 1) * 864e5).toISOString().slice(0, 10);
    const tot = (r) => { const d = dailyRows(r), v = sum(d, 'visitors'); return { pageViews: sum(d, 'pageViews'), visitors: Math.round(v * 0.72), returning: Math.round(v * 0.31), readingSessions: Math.round(v * 0.58), totalReadingMs: Math.round(Math.max(0, Math.round(v * 0.58)) * (540 + Math.round(rand(seedOf(r.from))() * 160)) * 1000) }; };
    return { current: tot(range), previous: tot({ from: prevFrom, to: prevTo }) };
  },
  async getTraffic(range) {
    await wait();
    const d = dailyRows(range), v = sum(d, 'visitors'), pv = sum(d, 'pageViews');
    return {
      daily: d,
      sources: share(v, [['Direct', 38], ['Google Search', 27], ['Instagram', 16], ['WhatsApp', 12], ['Other', 7]]).map((x) => ({ name: x.name, visitors: x.value })),
      pages: [['/', 'Home', 44], ['/reader.html', 'Reader', 41], ['/submit.html', 'Submit a book', 9], ['/analytics/', 'Analytics', 1]].map(([path, title, w]) => ({ path, title, pageViews: Math.round((pv * w) / 95) }))
    };
  },
  async getReading(range) {
    await wait();
    const d = dailyRows(range), opens = Math.round(sum(d, 'visitors') * 0.58), r = rand(seedOf(range.to));
    const books = Array.from({ length: 8 }, (_, i) => ({ id: 'sample-' + (i + 1), title: 'Sample book ' + (i + 1), opens: Math.round((opens * (0.3 / (i + 1.2))) + r() * 6) }));
    books.forEach((b) => { b.completions = Math.round(b.opens * (0.22 + r() * 0.25)); });
    return {
      books,
      categories: share(opens, [['Drama', 31], ['Romance', 24], ['Mystery', 18], ['Poetry', 15], ['Fantasy', 12]]).map((x) => ({ name: x.name, opens: x.value })),
      bookTime: books.map((b) => ({ id: b.id, title: b.title, sessions: Math.max(0, Math.round(b.opens * 0.7)), totalMs: Math.max(0, Math.round(b.opens * 0.7)) * (360 + Math.round(r() * 900)) * 1000 })),
      sessionsDaily: d.map((x) => { const sessions = Math.round(x.visitors * 0.58), seconds = 420 + Math.round(rand(seedOf(x.date + 's'))() * 360); return { date: x.date, sessions, totalMs: sessions * seconds * 1000 }; }),\n      sessions: [],
      completionRate: sum(books, 'completions') / Math.max(1, sum(books, 'opens'))
    };
  },
  async getAudience(range) {
    await wait();
    const d = dailyRows(range), v = sum(d, 'visitors');
    return {
      devices: share(v, [['Mobile', 71], ['Desktop', 23], ['Tablet', 6]]).map((x) => ({ name: x.name, visitors: x.value })),
      browsers: share(v, [['Chrome', 58], ['Safari', 24], ['Samsung Internet', 8], ['Edge', 6], ['Firefox', 4]]).map((x) => ({ name: x.name, visitors: x.value })),
      countries: null,
      newReturningDaily: d.map((x) => { const ret = Math.round(x.visitors * 0.31); return { date: x.date, new: x.visitors - ret, returning: ret }; })
    };
  },
  async getActivity({ limit }) {
    await wait();
    const now = Date.now(), r = rand(seedOf(String(Math.floor(now / 6e4))));
    const kinds = [['page_view', 'Viewed Home', '/'], ['book_open', 'Opened Sample book 2', 'Reader'], ['page_view', 'Viewed Reader', '/reader.html'], ['book_open', 'Opened Sample book 5', 'Reader'], ['page_view', 'Viewed Submit a book', '/submit.html']];
    return Array.from({ length: Math.min(limit, 14) }, (_, i) => { const k = kinds[Math.floor(r() * kinds.length)]; return { at: new Date(now - i * (60 + r() * 400) * 1000).toISOString(), type: k[0], label: k[1], detail: k[2] }; });
  }
};
