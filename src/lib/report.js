export const day = (ms) => new Date(ms + 10800000).toISOString().slice(0, 10);
export const group = (rows, key) => {
  const result = new Map();
  for (const row of rows) {
    const k = key(row);
    if (!result.has(k)) result.set(k, []);
    result.get(k).push(row);
  }
  return result;
};
const sum = (rows, key) => rows.reduce((n, r) => n + (r[key] || 0), 0);
const ratio = (a, b) => (b ? a / b : 0);
const pct = (a, b) => Math.round(100 * ratio(a, b));
const people = (rows) => new Set(rows.map((r) => r.visitor)).size;
export function summarize(rows, sales, now = Date.now()) {
  const events = (name) => rows.filter((r) => r.event === name);
  const views = events('view'),
    opens = events('open'),
    art = views.filter((r) => r.kind);
  const sessions = [...group(rows, (r) => r.session_id).values()];
  const visits = sessions.map((s) => s.find((r) => r.event === 'view')).filter(Boolean);
  const returning = (list) =>
    [...group(list, (r) => r.visitor).values()].filter(
      (v) => new Set(v.map((r) => r.session_id)).size > 1,
    ).length;
  const readKey = (r) => [r.visitor, r.session_id, r.read].join('/');
  const readers = group(
    rows.filter((r) => r.read),
    readKey,
  );
  const books = [];
  for (const [title, list] of group(opens, (r) => r.book)) {
    const pages = new Map();
    let completed = 0,
      seconds = 0,
      seen = 0,
      covers = 0;
    for (const open of list) {
      const distinct = new Set();
      let end = 0;
      for (const row of readers.get(readKey(open)) || []) {
        if (row.event === 'reading') seconds += row.seconds;
        for (const [i, n] of row.pages.entries()) {
          if (!pages.has(n)) pages.set(n, { n, image: row.images?.[i], views: 0, seconds: 0, exits: 0 });
          const page = pages.get(n);
          if (row.event === 'spread') {
            end = n;
            page.views++;
            distinct.add(n);
          } else if (row.event === 'reading') page.seconds += row.seconds / row.pages.length;
        }
      }
      seen += distinct.size;
      if (distinct.size === open.total && open.total) completed++;
      if (end && end < open.total) pages.get(end).exits++;
      if (!end) covers++;
    }
    for (let n = 1; n <= Math.min(1000, list.at(-1).total); n++) {
      if (!pages.has(n)) pages.set(n, { n, views: 0, seconds: 0, exits: 0 });
    }
    books.push({
      title,
      count: list.length,
      unique: people(list),
      returning: returning(list),
      covers,
      average: ratio(seen, list.length).toFixed(1),
      duration: Math.round(seconds / list.length),
      rate: pct(completed, list.length),
      pages: [...pages.values()].sort((a, b) => a.n - b.n),
    });
  }
  books.sort((a, b) => b.count - a.count);
  const cart = [],
    journey = [0, 0, 0, 0, 0];
  for (const session of sessions) {
    let step = 0,
      basket;
    for (const r of session) {
      if (
        [
          r.event === 'view' && r.path === '/',
          r.event === 'open',
          r.event === 'view' && r.path === '/originals',
          r.event === 'view' && !!r.kind,
          r.event === 'whatsapp',
        ][step]
      )
        journey[step++]++;
      if (['add', 'quantity', 'remove'].includes(r.event)) basket = r;
      if (r.event === 'checkout' && !r.item) basket = null;
    }
    if (basket?.usd && now - Date.parse(session.at(-1).created_at) >= 1800000) cart.push(basket);
  }
  const paths = group(rows, (r) => r.path);
  const requested = group(events('request'), (r) => r.item);
  const pieces = [...group(art, (r) => r.path)]
    .map(([path, list]) => {
      const related = paths.get(path);
      const latest = list.at(-1);
      return {
        ...latest,
        views: list.length,
        seconds: Math.round(
          sum(
            related.filter((r) => r.event === 'time'),
            'seconds',
          ) / list.length,
        ),
        fullscreen: related.filter((r) => r.event === 'fullscreen').length,
        enquiries: related.filter((r) => r.item && ['whatsapp', 'email'].includes(r.event)).length,
        requests: requested.get(latest.item)?.length || 0,
        adds: related.filter((r) => r.event === 'add').length,
      };
    })
    .sort((a, b) => b.views - a.views);
  const home = views.filter((r) => r.path === '/');
  const depths = [
    ...group(
      events('time').filter((r) => r.path === '/'),
      (r) => r.session_id,
    ).values(),
  ].map((s) => Math.max(...s.map((r) => r.depth)));
  return {
    views,
    visits,
    opens,
    art,
    books,
    journey,
    pieces,
    events,
    cards: {
      Visitors: people(views),
      Visits: visits.length,
      'Returning visitors': returning(views),
      'Page views': views.length,
      'Avg. visible seconds / visit': Math.round(
        ratio(sum(events('time'), 'seconds') + sum(events('reading'), 'seconds'), visits.length),
      ),
      'Artwork views': art.length,
      'Sketchbook opens': opens.length,
      'Unique readers': people(opens),
      'Returning readers': returning(opens),
      'Cart additions': events('add').length,
      Removals: events('remove').length,
      'Likely abandoned carts': cart.length,
      'Left in carts · USD': Math.round(sum(cart, 'usd')),
      'WhatsApp checkouts': events('checkout').length,
      'Checkout value · USD': Math.round(sum(events('checkout'), 'usd')),
      'Commission form submissions': events('commission').length,
      'Community signups': events('signup').length,
      'Confirmed sales': sales.length,
      'Sales · USD': +sum(sales, 'usd').toFixed(2),
      'Avg. home scroll %': home.length
        ? Math.round(
            ratio(
              depths.reduce((a, b) => a + b, 0),
              depths.length,
            ),
          )
        : 0,
    },
  };
}
