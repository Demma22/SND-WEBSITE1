import type { SupabaseClient } from '@supabase/supabase-js';

export type Book = { id: string; name: string };
export type Page = {
  id: string;
  book_id: string | null;
  piece_id: string | null;
  position: number;
  created_at: string;
  url: string;
  width: number;
  height: number;
  title: string;
};

export async function loadBooks(db: SupabaseClient) {
  const result = await db.from('sketchbooks').select('id,name').order('name');
  if (result.error?.code === 'PGRST205') return null; // Pre-migration site
  if (result.error) throw result.error;
  const books: Book[] = result.data.sort((a,b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
  const pages: Page[] = [];
  for (let start = 0; ; start += 500) {
    const {data, error} = await db.from('sketchbook_pages')
      .select('*,piece:pieces(title,cover_url,cover_width,cover_height)')
      .order('position').order('id').range(start, start + 499);
    if (error) throw error;
    for (const row of data) {
      pages.push({
        id: row.id, book_id: row.book_id, position: row.position, piece_id: row.piece_id,
        created_at: row.created_at, title: row.piece?.title ?? 'Sketchbook page',
        url: row.piece?.cover_url ?? row.url, width: row.piece?.cover_width ?? row.width,
        height: row.piece?.cover_height ?? row.height,
      });
    }
    if (data.length < 500) break;
  }
  return { books, pages };
}
