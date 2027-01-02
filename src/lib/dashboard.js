import { day, group, summarize } from './report.js';

const $ = (id) => document.getElementById(id);
const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const photo = (url) =>
  /^\/_astro\/[\w.-]+$/.test(url) ? '<img loading="lazy" src="' + url + '" alt=""> ' : '';
const box = (html) => '<div class="box">' + html + '</div>';
const heading = (title) => '<h3>' + escape(title) + '</h3>';
const grid = (html) => '<div class="grid-report">' + html + '</div>';
const counts = (rows, key) =>
  [...group(rows, key)].map(([name, list]) => [name, list.length]).sort((a, b) => b[1] - a[1]);
function rank(title, pairs) {
  const peak = Math.max(1, ...pairs.map((p) => p[1]));
  return box(
    '<b>' +
      escape(title) +
      '</b>' +
      (pairs
        .map(
          ([name, n]) =>
            '<div class="rank" style="--share:' +
            (100 * n) / peak +
            '%"><span>' +
            escape(name) +
            '</span><b>' +
            n +
            '</b></div>',
        )
        .join('') || '<p>No activity</p>'),
  );
}
function table(headers, rows) {
  return box(
    '<table><thead><tr>' +
      headers.map((h) => '<th>' + h + '</th>').join('') +
      '</tr></thead><tbody>' +
      rows.map((row) => '<tr>' + row.map((v) => '<td>' + v + '</td>').join('') + '</tr>').join('') +
      '</tbody></table>',
  );
}
function bookReport(book) {
  const peak = Math.max(1, ...book.pages.map((p) => p.seconds));
  const popular = [...book.pages].sort((a, b) => b.views - a.views)[0];
  return box(
    '<b>' +
      escape(book.title) +
      '</b><p>' +
      book.count +
      ' opens · ' +
      book.unique +
      ' readers · ' +
      book.returning +
      ' returning · ' +
      book.average +
      ' pages per open · ' +
      book.duration +
      's average · ' +
      book.rate +
      '% completed · ' +
      book.covers +
      ' cover only' +
      (popular ? ' · Most viewed page ' + popular.n : '') +
      '</p><div class="heat">' +
      book.pages
        .map(
          (p) =>
            '<div style="--shade:' +
            Math.round(4 + (36 * p.seconds) / peak) +
            '%">' +
            photo(p.image) +
            '<b>Page ' +
            p.n +
            '</b><br>' +
            p.views +
            ' views · ' +
            Math.round(p.seconds) +
            's<br>' +
            p.exits +
            ' drop-offs</div>',
        )
        .join('') +
      '</div>',
  );
}
function trend(data, first, now) {
  const chart = $('trend'),
    label = $('trend-label');
  const rows = data[$('trend-type').value];
  const months = now - first > 100 * 86400000;
  const key = (ms) => day(ms).slice(0, months ? 7 : 10);
  const totals = new Map(counts(rows, (r) => key(Date.parse(r.created_at))));
  const dates = new Set();
  for (let ms = first; ms <= now; ms += 86400000) dates.add(key(ms));
  const peak = Math.max(1, ...totals.values());
  label.textContent = [...dates][0] + ' — ' + key(now) + ' · ' + rows.length + ' total';
  chart.replaceChildren();
  for (const date of dates) {
    const button = document.createElement('button'),
      n = totals.get(date) || 0;
    button.title = date + ' · ' + n;
    button.setAttribute('aria-label', button.title);
    button.style.height = Math.max(2, (100 * n) / peak) + '%';
    button.onfocus = button.onmouseenter = button.onclick = () => (label.textContent = button.title);
    chart.append(button);
  }
}
async function mapReport(countries, el) {
  const { default: world } = await import('@svg-maps/world');
  const totals = new Map(countries);
  const peak = Math.max(1, ...totals.values());
  el.innerHTML =
    '<svg viewBox="' +
    world.viewBox +
    '" aria-label="Visits by country">' +
    world.locations
      .map((place) => {
        const n = totals.get(place.id.toUpperCase()) || 0;
        return (
          '<path style="fill:var(--' + (n ? 'black' : 'gray-100') + ')" fill-opacity="' +
          (n ? 0.35 + (0.65 * n) / peak : 1) +
          '" stroke="var(--white)" stroke-width=".4" d="' +
          place.path +
          '"><title>' +
          escape(place.name) +
          ' · ' +
          n +
          '</title></path>'
        );
      })
      .join('') +
    '</svg><small>Map adapted from <a href="https://mapsvg.com/maps/world">MapSVG</a> via @svg-maps/world · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></small>';
}
function draw(data, previous, first, now, sales) {
  const { cards, events, visits, views, books, pieces, journey } = data;
  const links = ['whatsapp', 'email', 'phone', 'instagram'];
  const contacts = links.flatMap(events);
  const countries = counts(visits, (r) => r.country);
  const local = (r) => new Date(Date.parse(r.created_at) + 10800000);
  const metrics = (...labels) => '<div class="grid-report cards">' + labels
    .map((label) => {
      const n = cards[label];
      const before = previous?.cards[label];
      const delta = before ? Math.round((100 * (n - before)) / before) : 0;
      return box(
        label +
          '<strong>' +
          n.toLocaleString() +
          '</strong><small>' +
          (before ? (delta > 0 ? '+' : '') + delta + '%' : previous ? 'Previous 0' : '') +
          '</small>',
      );
    })
    .join('') + '</div>';
  $('results').innerHTML =
    metrics('Visitors', 'Page views', 'Artwork views', 'Sketchbook opens') +
    box(
      '<select id="trend-type" aria-label="Chart metric"><option value="visits">Visits</option><option value="views">Page views</option><option value="art">Artwork views</option><option value="opens">Sketchbook opens</option></select><p id="trend-label"></p><div class="trend" id="trend"></div>',
    ) +
    heading('Sketchbook reading') +
    metrics('Unique readers', 'Returning readers') +
    '<p>Darker pages received more visible time. A spread splits time equally. Completion means every page appeared. Drop-offs show the last page seen before the end.</p>' +
    (books.map(bookReport).join('') || '<p>No opens yet.</p>') +
    heading('Artwork interest') +
    table(
      [
        'Artwork',
        'Type',
        'Status at last view',
        'Views',
        'Avg. seconds',
        'Fullscreen',
        'Enquiry clicks',
        'Adds',
        'Checkout requests',
      ],
      pieces.map((p) => [
        photo(p.images?.[0]) + escape(p.item),
        escape(p.kind),
        escape(p.status),
        p.views,
        p.seconds,
        p.fullscreen,
        p.enquiries,
        p.adds,
        p.requests,
      ]),
    ) +
    grid(
      rank(
        'Sold works · views',
        pieces.filter((p) => p.status === 'sold').map((p) => [p.item, p.views]),
      ) +
        rank(
          'Views without enquiry or checkout',
          pieces.filter((p) => !p.requests && !p.enquiries).map((p) => [p.item, p.views]),
        ) +
        rank(
          'Collections · views',
          counts(
            views.filter((r) => r.path.startsWith('/collections/')),
            (r) => r.path.split('/').pop(),
          ),
        ),
    ) +
    heading('Shopping and contact') +
    metrics('Cart additions', 'Removals', 'Likely abandoned carts', 'Left in carts · USD', 'WhatsApp checkouts', 'Checkout value · USD', 'Confirmed sales', 'Sales · USD') +
    '<p>Checkout measures WhatsApp clicks. Confirmed sales are entered separately. Carts with a positive balance after 30 minutes of inactivity are estimates by session.</p>' +
    grid(
      rank(
        'Products requested',
        counts(events('request'), (r) => r.item),
      ) +
        rank(
          'Contact clicks',
          counts(contacts, (r) => r.event),
        ) +
        rank(
          'Ordered journey · visits',
          ['Homepage', 'Sketchbook opened', 'Originals', 'Artwork', 'WhatsApp'].map((k, i) => [
            k,
            journey[i],
          ]),
        ),
    ) +
    heading('Audience') +
    metrics('Visits', 'Returning visitors', 'Avg. visible seconds / visit', 'Avg. home scroll %') +
    '<div id="country-map"></div>' +
    grid(
      rank('Countries', countries) +
        rank(
          'Approximate cities',
          counts(visits, (r) => r.city),
        ) +
        rank(
          'Devices',
          counts(visits, (r) => r.device),
        ) +
        rank(
          'Sources',
          counts(visits, (r) => r.source === 'instagram' ? 'Instagram' : r.source === 'tiktok' ? 'TikTok' : r.source),
        ) +
        rank(
          'Busiest days',
          counts(visits, (r) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][local(r).getUTCDay()]),
        ) +
        rank(
          'Visit start times',
          counts(visits, (r) => local(r).getUTCHours() + ':00'),
        ),
    ) +
    heading('Engagement') +
    metrics('Commission form submissions', 'Community signups') +
    grid(
      rank(
        'Sections · clicks',
        counts(events('section'), (r) => r.item),
      ) +
        rank(
          'Stories · views',
          counts(
            views.filter((r) => r.path.startsWith('/inside-stories/')),
            (r) => r.path.split('/').pop(),
          ),
        ) +
        rank(
          'Gallery interactions',
          counts(events('gallery'), (r) => r.item || 'Gallery'),
        ) +
        rank(
          'Pages · views',
          counts(views, (r) => r.path),
        ),
    );
  $('trend-type').onchange = () => trend(data, first, now);
  trend(data, first, now);
  if (countries.length) mapReport(countries, $('country-map')).catch(() => {});
  $('sales-list').innerHTML = table(
    ['Date', 'Item', 'USD', ''],
    sales.map((s) => [
      escape(s.sold_on),
      escape(s.item),
      s.usd,
      '<button data-delete-sale="' + escape(s.id) + '">Delete</button>',
    ]),
  );
}

let db,
  generation = 0;
async function load(tableName, column, start, token) {
  const rows = [];
  for (;;) {
    let query = db
      .from(tableName)
      .select('*')
      .order(column)
      .order('id')
      .range(rows.length, rows.length + 499);
    if (start) query = query.gte(column, start);
    const { data, error } = await query;
    if (error || generation !== token) throw Error();
    rows.push(...data);
    if (data.length < 500) return rows;
  }
}
async function refresh() {
  const token = ++generation;
  const days = Number($('period').value),
    now = Date.now();
  const today = Date.parse(day(now) + 'T00:00:00+03:00');
  const first = today - (days - 1) * 86400000,
    prior = first - days * 86400000;
  $('report-status').textContent = 'Loading reports…';
  $('results').replaceChildren();
  $('sales-list').replaceChildren();
  try {
    const [raw, sales] = await Promise.all([
      load('studio_events', 'created_at', days && new Date(prior).toISOString(), token),
      load('studio_sales', 'sold_on', days && day(prior), token),
    ]);
    if (token !== generation) return;
    const rows = raw.map(({ details, ...row }) => ({ ...details, ...row }));
    const current = (r) => !days || Date.parse(r.created_at) >= first;
    const included = (s) => !days || s.sold_on >= day(first);
    const selected = sales.filter(included);
    const data = summarize(rows.filter(current), selected, now);
    const previous = days
      ? summarize(
          rows.filter((r) => !current(r)),
          sales.filter((s) => !included(s)),
          first,
        )
      : null;
    draw(
      data,
      previous,
      days ? first : Date.parse(day(Date.parse(rows[0]?.created_at) || now) + 'T00:00:00+03:00'),
      now,
      selected,
    );
    $('report-status').textContent = data.views.length ? '' : 'No tracked visits in this period.';
  } catch {
    if (token === generation)
      $('report-status').textContent =
        'Could not load analytics. Check the connection, studio sign-in and Supabase migration 0006.';
  }
}
$('analytics').addEventListener('report', (e) => {
  db = e.detail;
  refresh();
});
$('refresh-report').onclick = $('period').onchange = refresh;
const form = $('record-sale');
form.elements.sold_on.value = form.elements.sold_on.max = day(Date.now());
form.onsubmit = async (e) => {
  e.preventDefault();
  const button = form.querySelector('button');
  button.disabled = true;
  const { error } = await db.from('studio_sales').insert(Object.fromEntries(new FormData(form)));
  button.disabled = false;
  $('sale-status').textContent = error ? 'Unable to save this sale.' : 'Sale saved.';
  if (!error) {
    form.elements.item.value = form.elements.usd.value = '';
    refresh();
  }
};
$('sales-list').onclick = async (e) => {
  const sale = e.target.dataset.deleteSale;
  if (!sale || !confirm('Delete this sale from the report?')) return;
  const { error } = await db.from('studio_sales').delete().eq('id', sale);
  $('sale-status').textContent = error ? 'Unable to delete sale.' : 'Sale deleted.';
  if (!error) refresh();
};
