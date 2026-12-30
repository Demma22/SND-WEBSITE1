export interface ArtCollection {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  year: number | null;
  cover_url: string | null;
  sort_order: number;
}

export function byCollectionOrder(a: ArtCollection, b: ArtCollection) {
  return b.sort_order - a.sort_order || a.name.localeCompare(b.name);
}
