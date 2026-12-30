// The existing gallery JSON array can also contain legacy detail photos.
import type { GalleryEntry as Entry } from './hero';

export function instagramUrl(value: string): string | undefined {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
        !['instagram.com', 'www.instagram.com', 'm.instagram.com'].includes(url.hostname)) return;
    return url.href;
  } catch {
    return;
  }
}

export function readInstagram(entries: Entry[] | null = []) {
  return instagramUrl(entries?.find(entry => entry.type === 'instagram')?.url ?? '');
}

export function withInstagram(entries: Entry[], value: string) {
  const retained = entries.filter(entry => entry.type !== 'instagram');
  if (!value.trim()) return retained;
  const url = instagramUrl(value);
  if (!url) throw new Error('Enter an Instagram link starting with https://www.instagram.com/ or leave it blank.');
  return [...retained, { type: 'instagram', url }];
}
