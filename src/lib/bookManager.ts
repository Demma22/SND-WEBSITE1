import type { SupabaseClient } from '@supabase/supabase-js';
import { loadBooks, type Page, type Book } from './sketchbooks';

type Upload = (folder: string, file: File) => Promise<{url: string; width: number; height: number}>;

export function setupBookManager(db: SupabaseClient, upload: Upload) {
  const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const tools = get('bookTools');
  const message = get('bookMsg');
  const name = get<HTMLInputElement>('bookName');
  const files = get<HTMLInputElement>('pageFiles');
  const shelf = get('bookList');
  const grid = get('bookPages');
  const loose = get('looseList');
  let books: Book[] = [];
  let pages: Page[] = [];
  let current: Book | undefined;
  let busy = false;
  const members = () => pages.filter(p => p.book_id === current?.id);

  function note(text: string, bad = false) {
    message.textContent = text;
    message.classList.toggle('is-bad', bad);
  }

  async function reload() {
    const result = await loadBooks(db);
    if (!result) {
      tools.hidden = true;
      throw new Error('Run 0005_sketchbooks.sql in Supabase to enable Sketchbooks.');
    }
    tools.hidden = false;
    books = result.books;
    pages = result.pages;
    current = books.find(b => b.id === current?.id);
    render();
  }

  async function run(task: () => Promise<void>) {
    if (busy) return;
    busy = tools.inert = true;
    note('Saving…');
    try {
      await task();
      await reload();
      note('Saved. Press Publish to update the site.');
    } catch (err: any) {
      try { await reload(); } catch { /* retain the original error */ }
      note(err.message, true);
    } finally {
      busy = tools.inert = false;
    }
  }

  function select(book?: Book) {
    current = book;
    note('');
    render();
  }

  function button(label: string, click: () => void, style = 'btn-ghost') {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = label;
    el.className = style;
    el.onclick = click;
    return el;
  }

  function image(src: string, alt: string) {
    const el = new Image();
    el.src = src;
    el.alt = alt;
    el.loading = 'lazy';
    el.draggable = false;
    return el;
  }

  function move(from: number, to: number) {
    if (!current || busy || from === to) return;
    const order = members().map(p => p.id);
    if (!order[from] || !order[to]) return;
    order.splice(to, 0, order.splice(from, 1)[0]);
    const target_book = current.id;
    void run(async () => {
      const {error} = await db.rpc('order_sketchbook', {target_book, ordered_ids: order});
      if (error) throw error;
    });
  }

  function appendPosition() {
    return (members().at(-1)?.position ?? 0) + 1;
  }

  function pageCard(page: Page, index: number, count: number) {
    const card = document.createElement('div');
    card.className = 'page-card';
    card.append(image(page.url, page.title));
    if (!page.book_id) {
      if (current) card.append(button('Add to book', () => run(async () => {
        const {error} = await db.from('sketchbook_pages').update({
          book_id: current!.id, position: appendPosition(),
        }).eq('id', page.id).is('book_id', null).select('id').single();
        if (error) throw error;
      })));
      if (!page.piece_id) card.append(button('Delete photo', () => {
        if (!confirm('Delete this detached page from Gallery?')) return;
        void run(async () => {
          const {error} = await db.from('sketchbook_pages').delete().eq('id', page.id).is('book_id', null).select('id').single();
          if (error) throw error;
        });
      }, 'btn-ghost btn-danger'));
      return card;
    }

    card.draggable = true;
    card.ondragstart = e => e.dataTransfer?.setData('application/x-sketchbook-page', page.id);
    card.ondragover = e => {
      e.preventDefault();
      card.classList.add('over');
    };
    card.ondragleave = () => card.classList.remove('over');
    card.ondrop = e => {
      e.preventDefault();
      card.classList.remove('over');
      const id = e.dataTransfer?.getData('application/x-sketchbook-page');
      move(members().findIndex(p => p.id === id), index);
    };
    const actions = document.createElement('div');
    actions.className = 'page-actions';
    const label = document.createElement('span');
    label.textContent = 'Page ' + (index + 1);
    const prev = button('←', () => move(index, index - 1));
    const next = button('→', () => move(index, index + 1));
    prev.setAttribute('aria-label', 'Move page ' + (index + 1) + ' earlier');
    next.setAttribute('aria-label', 'Move page ' + (index + 1) + ' later');
    prev.disabled = index === 0;
    next.disabled = index === count - 1;
    actions.append(prev, label, next);
    card.append(actions, button('Remove', () => {
      if (!confirm('Remove this page from the book? It will stay in Gallery.')) return;
      void run(async () => {
        const {error} = await db.from('sketchbook_pages').update({ book_id: null })
          .eq('id', page.id).eq('book_id', page.book_id).select('id').single();
        if (error) throw error;
      });
    }));
    return card;
  }

  function render() {
    name.value = current?.name ?? '';
    get('saveName').textContent = current ? 'Rename' : 'Create sketchbook';
    get('backToBooks').hidden = get('pageEditor').hidden = !current;
    shelf.hidden = !!current;
    shelf.replaceChildren();
    grid.replaceChildren();
    if (!current) {
      for (const book of books) {
        const items = pages.filter(p => p.book_id === book.id);
        const card = button('', () => select(book), 'card');
        const caption = document.createElement('span');
        caption.className = 'card-body';
        caption.textContent = book.name + ' · ' + items.length + (items.length === 1 ? ' page' : ' pages');
        card.append(image(items[0]?.url ?? '/sketchbook/front-cover.webp', ''), caption);
        shelf.append(card);
      }
    } else {
      const items = members();
      if (!items.length) grid.textContent = 'Upload the first page to make this book visible after publishing.';
      items.forEach((page, i) => grid.append(pageCard(page, i, items.length)));
    }
    loose.replaceChildren();
    for (const page of pages.filter(p => !p.book_id)) loose.append(pageCard(page, 0, 0));
    get('loosePages').hidden = !loose.childElementCount;
  }

  get('backToBooks').onclick = () => select();
  get<HTMLFormElement>('bookNameForm').onsubmit = event => {
    event.preventDefault();
    const value = name.value.trim();
    if (!value) return note('Enter a name.', true);
    if (books.some(b => b.id !== current?.id && b.name.toLowerCase() === value.toLowerCase()))
      return note('That name is already in use.', true);
    void run(async () => {
      const table = db.from('sketchbooks');
      const save = current ? table.update({name: value}).eq('id', current.id) : table.insert({name: value});
      const {data, error} = await save.select('id,name').single();
      if (error) throw error;
      current = data;
    });
  };
  get('deleteBook').onclick = () => {
    if (!current || !confirm(`Delete “${current.name}”? Its photos will remain in Gallery.`)) return;
    void run(async () => {
      const {error} = await db.from('sketchbooks').delete().eq('id', current!.id).select('id').single();
      if (error) throw error;
      current = undefined;
    });
  };
  get('addPages').onclick = () => files.click();
  files.onchange = () => {
    const selected = Array.from(files.files ?? []);
    files.value = '';
    if (!current || !selected.length) return;
    const book_id = current.id;
    void run(async () => {
      const start = appendPosition();
      for (const [i, file] of selected.entries()) {
        note(`Uploading page ${i + 1} of ${selected.length}…`);
        try {
          const photo = await upload('sketchbooks/' + book_id, file);
          const {error} = await db.from('sketchbook_pages').insert({ ...photo, book_id, position: start + i });
          if (error) throw error;
        } catch (err: any) {
          throw new Error(`${i} of ${selected.length} saved. Stopped at ${file.name}. ${err.message}`);
        }
      }
    });
  };

  return async () => {
    if (busy) return;
    busy = tools.inert = true;
    current = undefined;
    note('Loading…');
    try { await reload(); note(''); }
    catch (err: any) { note(err.message, true); }
    finally { busy = tools.inert = false; }
  };
}
