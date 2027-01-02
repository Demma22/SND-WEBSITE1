export function visitSource(location, referrer) {
  const tag = new URLSearchParams(location.search).get('ref')?.trim().toLowerCase();
  if (tag === 'instagram' || tag === 'tiktok') return tag;
  if (!referrer) return 'Direct';
  const host = new URL(referrer).hostname;
  if (host === location.hostname) return 'Internal';
  return (
    ['instagram', 'google', 'facebook', 'pinterest', 'youtube', 'bing', 'tiktok'].find((s) =>
      host.split('.').includes(s),
    ) || 'Other website'
  );
}
