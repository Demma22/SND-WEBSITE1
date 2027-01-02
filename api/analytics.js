import { createClient } from '@supabase/supabase-js';

const events = new Set(
  'view time open spread reading add remove quantity checkout request fullscreen gallery signup commission phone email instagram whatsapp section'.split(
    ' ',
  ),
);
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const label = (value) => (typeof value === 'string' ? value.slice(0, 120) : '');
const number = (value, max) => (Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : 0);

export function parseBatch(body, headers) {
  const { visitor, session, rows } = body ?? {};
  if (
    !uuid.test(visitor) ||
    !uuid.test(session) ||
    !Array.isArray(rows) ||
    !rows.length ||
    rows.length > 30
  )
    throw Error();
  return rows.map((row) => {
    const { event, path } = row;
    if (!events.has(event) || typeof path !== 'string' || !/^\/[\w%/-]{0,200}$/.test(path))
      throw Error();
    const details = {};
    for (const key of ['item', 'kind', 'status', 'source', 'device', 'book', 'read']) {
      if (label(row[key])) details[key] = label(row[key]);
    }
    if (event === 'view') {
      details.country = label(headers['x-vercel-ip-country']) || 'Unknown';
      details.city = decodeURIComponent(label(headers['x-vercel-ip-city'])) || 'Unknown';
    }
    if (event === 'time' || event === 'reading') details.seconds = number(row.seconds, 31);
    if (event === 'time') details.depth = number(row.depth, 100);
    if (['add', 'remove', 'quantity', 'checkout'].includes(event)) details.usd = number(row.usd, 1e9);
    if (['open', 'spread', 'reading'].includes(event) && (!details.read || !details.book)) throw Error();
    if (details.read) {
      details.total = number(row.total, 10000);
      details.pages = Array.isArray(row.pages)
        ? row.pages
            .slice(0, 2)
            .map((p) => number(p, 10000))
            .filter(Boolean)
        : [];
    }
    if (Array.isArray(row.images))
      details.images = row.images
        .slice(0, 2)
        .map((src) => (typeof src === 'string' && /^\/_astro\/[\w.-]{1,240}$/.test(src) ? src : ''));
    return { visitor, session_id: session, event, path, details };
  });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  if (
    req.headers['sec-fetch-site'] !== 'same-origin' ||
    !req.headers['content-type']?.startsWith('application/json')
  )
    return res.status(403).end();
  if (+req.headers['content-length'] > 48000) return res.status(413).end();
  let rows;
  try {
    rows = parseBatch(req.body, req.headers);
  } catch {
    return res.status(400).end();
  }
  const db = createClient(process.env.PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  const { error } = await db.from('studio_events').insert(rows);
  return res.status(error ? 503 : 204).end();
}
