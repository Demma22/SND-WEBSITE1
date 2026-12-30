// The piece's gallery JSON stores metadata alongside its detail photos.
export type GalleryEntry = { type?: string; url?: string };

export function inHero(entries?: GalleryEntry[] | null) {
  return entries?.some(entry => entry.type === 'hero') ?? false;
}

export function withHero(entries: GalleryEntry[], selected: boolean) {
  const retained = entries.filter(entry => entry.type !== 'hero');
  if (selected) retained.push({ type: 'hero' });
  return retained;
}
