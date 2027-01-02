// No identifiers or requests until the visitor opts in.
let visitor,
  session,
  path,
  queue = [],
  book,
  art,
  start,
  depth,
  last;
const id = () => crypto.randomUUID();
const choice = 'snd.analytics';
const clean = (url) => (url?.startsWith('/_astro/') ? url : '');
function source() {
  if (!document.referrer) return 'Direct';
  const host = new URL(document.referrer).hostname;
  if (host === location.hostname) return 'Internal';
  return (
    ['instagram', 'google', 'facebook', 'pinterest', 'youtube', 'bing', 'tiktok'].find((s) =>
      host.split('.').includes(s),
    ) || 'Other website'
  );
}
function flush() {
  if (!queue.length || !visitor) return;
  const body = JSON.stringify({ visitor, session, rows: queue });
  queue = [];
  fetch('/api/analytics', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: true,
  }).catch(() => {});
}
function record(event, data = {}) {
  if (!visitor || !path) return;
  queue.push({ event, path, ...data });
  if (queue.length >= 15) flush();
}
function scrollDepth() {
  depth = Math.max(
    depth,
    Math.min(100, Math.round((100 * (scrollY + innerHeight)) / document.documentElement.scrollHeight)),
  );
}
function tick() {
  if (!start || !path) return;
  const seconds = Math.min(30, (performance.now() - start) / 1000);
  if (book) record('reading', { ...book, seconds });
  else record('time', { seconds, depth, item: art?.item });
  start = document.hidden ? 0 : performance.now();
}
function stop() {
  visitor = path = book = null;
  queue = [];
  sessionStorage.removeItem('snd.session');
}
window.addEventListener('storage', (e) => {
  if (e.key === choice && e.newValue !== 'yes') stop();
});
function enter() {
  try {
    const consent = localStorage.getItem(choice);
    const prompt = document.querySelector('#metrics-choice');
    if (!prompt) return;
    prompt.hidden = !!consent;
    if (consent !== 'yes') return;
    visitor = localStorage.getItem('snd.visitor') || id();
    localStorage.setItem('snd.visitor', visitor);
    session =
      (Date.now() - Number(sessionStorage.getItem('snd.last')) < 1800000 &&
        sessionStorage.getItem('snd.session')) ||
      id();
    sessionStorage.setItem('snd.session', session);
    sessionStorage.setItem('snd.last', String(Date.now()));
  } catch {
    return;
  }
  path = location.pathname.replace(/\/$/, '') || '/';
  const piece = document.querySelector('[data-art-title]');
  art = piece && {
    item: piece.dataset.artTitle,
    kind: piece.dataset.kind,
    status: piece.dataset.status,
    images: [clean(piece.querySelector('.piece-figure img')?.getAttribute('src'))],
  };
  depth = 0;
  scrollDepth();
  start = document.hidden ? 0 : performance.now();
  record('view', {
    ...art,
    source: source(),
    device: matchMedia('(pointer:coarse)').matches ? 'Mobile / tablet' : 'Desktop',
  });
  flush();
}
function leave() {
  tick();
  flush();
  path = book = start = null;
}
document.addEventListener('astro:page-load', enter);
document.addEventListener('astro:before-swap', leave);
window.addEventListener('pagehide', leave);
window.addEventListener('pageshow', (e) => {
  if (e.persisted) enter();
});
window.addEventListener('scroll', scrollDepth, { passive: true });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    tick();
    flush();
    last = Date.now();
  } else if (path && Date.now() - last > 1800000) {
    leave();
    enter();
  } else start = performance.now();
});
setInterval(() => {
  if (!path || document.hidden) return;
  tick();
  flush();
  try {
    sessionStorage.setItem('snd.last', String(Date.now()));
  } catch {}
}, 20000);
window.addEventListener('snd:metric', ({ detail: { event, ...data } }) => {
  if (!path) return;
  if (event === 'spread' || event === 'close') {
    tick();
    book = event === 'spread' ? data : null;
    if (!book) return flush();
  }
  record(event, data);
  if (['signup', 'commission', 'checkout'].includes(event)) flush();
});
document.addEventListener(
  'click',
  (e) => {
    const el = e.target.closest('a,button,[data-panel],.photo');
    if (!el) return;
    const prompt = document.querySelector('#metrics-choice');
    if (el.hasAttribute('data-preferences')) {
      prompt.hidden = false;
      return;
    }
    if (el.dataset.consent) {
      prompt.hidden = true;
      try {
        localStorage.setItem(choice, el.dataset.consent);
        if (el.dataset.consent === 'no') {
          stop();
          localStorage.removeItem('snd.visitor');
        } else if (!path) enter();
      } catch {}
      return;
    }
    if (!path) return;
    const section =
      el.dataset.panel ||
      el.closest('[data-section]')?.dataset.section ||
      el.closest('section,header,footer')?.id ||
      el.closest('header,footer')?.localName;
    if (section) record('section', { item: section });
    if (el.closest('.photo-grid')) record('gallery', { item: el.closest('[id]')?.id });
    if (el.matches('[data-expand]') && art) record('fullscreen', art);
    const url = el.getAttribute('href') || '';
    const contact = url.startsWith('tel:')
      ? 'phone'
      : url.startsWith('mailto:')
        ? 'email'
        : url.includes('instagram.com/')
          ? 'instagram'
          : url.includes('wa.me/')
            ? 'whatsapp'
            : null;
    if (el.id === 'orderBtn') {
      record('request', { item: 'Lineless Pocket Notebook' });
      record('checkout', { item: 'Lineless Pocket Notebook', usd: Number(el.dataset.total) });
    }
    if (contact) {
      record(contact, { item: el.closest('.enquire') ? art?.item : undefined });
      flush();
    }
  },
  true,
);
document.addEventListener(
  'play',
  (e) => {
    if (e.target.closest?.('.photo-grid')) record('gallery', { item: e.target.closest('[id]')?.id });
  },
  true,
);
