import { visitSource } from '../src/lib/source.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBatch } from '../api/analytics.js';
import { summarize, day } from '../src/lib/report.js';

const body = { visitor: crypto.randomUUID(), session: crypto.randomUUID() };
function report(rows) {
  const events = parseBatch({ ...body, rows: rows.map((r) => ({ path: '/', ...r })) }, {});
  return summarize(
    events.map(({ details, ...r }) => ({ ...r, ...details, created_at: '2026-11-01T00:00:00Z' })),
    [],
    Date.parse('2026-11-01T01:00:00Z'),
  );
}
test('only accepts bounded batches, safe thumbnails and known event names', () => {
  const row = {
    event: 'view',
    path: '/',
    email: 'secret',
    images: ['https://example.com', '/_astro/test.webp'],
  };
  const [entry] = parseBatch({ ...body, rows: [row] }, { 'x-vercel-ip-city': 'New%20York' });
  assert.equal(entry.details.city, 'New York');
  assert.deepEqual(entry.details.images, ['', '/_astro/test.webp']);
  assert.ok(!('email' in entry.details));
  for (const rows of [Array(31).fill(row), [{ ...row, event: 'sale' }], [{ ...row, path: '/?email=x' }]])
    assert.throws(() => parseBatch({ ...body, rows }, {}));
});
test('spreads divide time and drop-offs exclude completed reads', () => {
  const book = { book: 'Sketches', total: 3, read: 'first' };
  const second = { ...book, read: 'second' };
  const {
    books: [b],
  } = report([
    { ...book, event: 'open' },
    { ...book, event: 'spread', pages: [1, 2] },
    { ...book, event: 'reading', pages: [1, 2], seconds: 18 },
    { ...book, event: 'spread', pages: [3] },
    { ...second, event: 'open' },
    { ...second, event: 'spread', pages: [1] },
  ]);
  assert.equal(b.unique, 1);
  assert.equal(b.duration, 9);
  assert.equal(b.rate, 50);
  assert.equal(b.pages[0].seconds, 9);
  assert.equal(b.pages[0].exits, 1);
  assert.equal(b.pages[0].views, 2);
});
test('checkout is separate from a sale and clears abandonment', () => {
  const rows = [
    { event: 'view' },
    { event: 'open', book: 'One', read: 'a', total: 2 },
    { event: 'view', path: '/originals' },
    { event: 'view', path: '/art/one', kind: 'original', item: 'One' },
    { event: 'add', usd: 50 },
  ];
  assert.equal(report(rows).cards['Likely abandoned carts'], 1);
  const result = report([...rows, { event: 'whatsapp' }, { event: 'checkout', usd: 50 }]);
  assert.equal(result.cards['Likely abandoned carts'], 0);
  assert.equal(result.cards['Confirmed sales'], 0);
  assert.deepEqual(result.journey, [1, 1, 1, 1, 1]);
  assert.equal(day(Date.parse('2026-12-31T21:00:00Z')), '2027-01-01');
});

test('Instagram and TikTok tags override missing or conflicting referrers', () => {
  const landing = (tag) => new URL('https://sndstudio-ug.com/?other=1&ref=' + tag);
  assert.equal(visitSource(landing('instagram'), ''), 'instagram');
  assert.equal(visitSource(landing('TikTok'), 'https://l.instagram.com/'), 'tiktok');
  assert.equal(visitSource(landing('unknown'), 'https://www.google.com/'), 'google');
  assert.equal(visitSource(landing('unknown'), ''), 'Direct');
});
