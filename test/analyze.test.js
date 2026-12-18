// Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const { analyze } = require('../analyze.js');

const GOOD = `Jordan Rivera
jordan.rivera@example.com | 555-010-0199 | github.com/jordan-example

Experience
Developer Intern, Northwind Labs    May 2025 - Aug 2025
• Built a caching layer that cut response time from 420 ms to 95 ms
• Wrote 140 unit tests, raising coverage from 48% to 81%
• Migrated 12 cron jobs to a worker queue, removing 3 weekly pages
• Led a team of 4 to ship the billing rewrite in 6 weeks
• Automated a monthly report in Python, saving 6 hours per run
• Designed a dashboard used daily by 45 dispatchers

Education
Example State University    Sep 2023 - Apr 2027

Skills
Python, TypeScript, SQL
`;

function check(r, id) { return r.checks.find((c) => c.id === id); }

test('max score adds up to 100', () => {
  assert.strictEqual(analyze(GOOD, { source: 'text' }).max, 100);
});

test('finds contact info, sections and bullets', () => {
  const r = analyze(GOOD, { source: 'text' });
  assert.strictEqual(check(r, 'contact').score, 12);
  assert.strictEqual(check(r, 'sections').score, 12); // no Projects or Summary heading
  assert.strictEqual(r.stats.bullets, 6);
  assert.strictEqual(check(r, 'verbs').score, 14);
  assert.strictEqual(check(r, 'numbers').score, 16);
  assert.strictEqual(check(r, 'dates').score, 8);
});

test('flags buzzwords and weak openers', () => {
  const bad = GOOD.replace('• Built a caching layer', '• Responsible for a caching layer') + '\nHardworking team player.';
  const r = analyze(bad, { source: 'text' });
  assert.ok(check(r, 'buzzwords').score <= 2);
  assert.ok(check(r, 'verbs').examples.some((e) => /Weak opener/.test(e.note)));
});

test('flags mixed date formats', () => {
  const r = analyze(GOOD.replace('Sep 2023 - Apr 2027', '09/2023 - 04/2027'), { source: 'text' });
  assert.ok(check(r, 'dates').score < 8);
});

test('a PDF with no text is reported as scanned', () => {
  const r = analyze([], { source: 'pdf', pages: 1 });
  assert.strictEqual(check(r, 'readable').score, 0);
  assert.strictEqual(r.unreadable, true);
});

test('wrapped bullet lines are joined', () => {
  const lines = [
    { text: 'Experience', x: 54 },
    { text: '• Built a caching layer for the search API that cut', x: 62 },
    { text: 'median response time from 420 ms to 95 ms', x: 76 },
    { text: '• Wrote 140 unit tests', x: 62 },
  ];
  const r = analyze(lines, { source: 'pdf', pages: 1 });
  assert.strictEqual(r.stats.bullets, 2);
});
