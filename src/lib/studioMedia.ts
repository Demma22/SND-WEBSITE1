import type { SupabaseClient } from '@supabase/supabase-js';

export const STUDIO_BUCKET = 'studio-media';
export const STUDIO_MAX_BYTES = 50 * 1024 * 1024;
export const mediaFolders = { studio: '', inspiration: 'inspiration' } as const;
export type MediaSection = keyof typeof mediaFolders;

export function mediaPath(section: MediaSection, file: string) {
  const folder = mediaFolders[section];
  return folder ? `${folder}/${file}` : file;
}

export interface StudioItem {
  name: string;
  url: string;
  video: boolean;
  createdAt: string;
}

export async function studioMedia(db: SupabaseClient, section: MediaSection): Promise<StudioItem[]> {
  const bucket = db.storage.from(STUDIO_BUCKET);
  const media: StudioItem[] = [];
  const limit = 100;
  for (let offset = 0; ; offset += limit) {
    const { data, error } = await bucket.list(mediaFolders[section], {
      limit, offset, sortBy: { column: 'name', order: 'desc' },
    });
    if (error) {
      if (/bucket not found/i.test(error.message)) return [];
      throw error;
    }
    for (const file of data) {
      if (!file.id || !/\.(webp|mp4|webm)$/i.test(file.name)) continue;
      const name = mediaPath(section, file.name);
      media.push({
        name,
        createdAt: file.created_at,
        url: bucket.getPublicUrl(name).data.publicUrl,
        video: !file.name.endsWith('.webp'),
      });
    }
    if (data.length < limit) return media;
  }
}
