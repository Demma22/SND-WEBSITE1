import type { SupabaseClient } from '@supabase/supabase-js';
import { STUDIO_BUCKET, STUDIO_MAX_BYTES, studioMedia, mediaPath, type MediaSection } from './studioMedia';

export function setupStudioUploads(db: SupabaseClient, section: MediaSection, processImage: (file: File) => Promise<{blob: Blob}>) {
  const bucket = db.storage.from(STUDIO_BUCKET);
  const container = document.querySelector<HTMLElement>(`[data-uploads="${section}"]`)!;
  const list = container.querySelector<HTMLElement>('.list')!;
  const input = container.querySelector<HTMLInputElement>('input')!;
  const message = container.querySelector<HTMLElement>('.msg')!;
  const pick = container.querySelector<HTMLButtonElement>('button')!;
  const note = (text: string, bad = false) => {
    message.textContent = text;
    message.classList.toggle('is-bad', bad);
  };
  const failure = (err: unknown) => {
    const text = err instanceof Error ? err.message : 'Could not access studio uploads.';
    return /bucket not found/i.test(text) ? 'Run 0004_studio_media.sql in Supabase to enable uploads.' : text;
  };

  let busy = false;
  function lock(value: boolean) {
    busy = pick.disabled = value;
    list.inert = value;
  }

  async function refresh() {
    const items = await studioMedia(db, section);
    list.replaceChildren();
    if (!items.length) list.textContent = 'No photos or videos yet.';
    for (const item of items) {
      const card = document.createElement('div');
      card.className = 'card';
      const preview = document.createElement(item.video ? 'video' : 'img');
      if (preview instanceof HTMLVideoElement) {
        preview.controls = true;
        preview.preload = 'metadata';
        preview.playsInline = true;
      } else {
        preview.loading = 'lazy';
        preview.alt = section === 'studio' ? 'Studio photo' : 'Inspiration photo';
      }
      preview.src = item.url;
      const remove = document.createElement('button');
      remove.className = 'btn-ghost btn-danger';
      remove.textContent = item.video ? 'Delete video' : 'Delete photo';
      remove.onclick = async () => {
        if (busy || !confirm('Permanently delete this file? Its public link will stop working immediately.')) return;
        lock(true);
        try {
          const { error } = await bucket.remove([item.name]);
          if (error) throw error;
          await refresh();
          note('Deleted. Press Publish to update the homepage.');
        } catch (err) { note(failure(err), true); }
        finally { lock(false); }
      };
      card.append(preview, remove);
      list.append(card);
    }
  }

  pick.onclick = () => input.click();
  input.onchange = async () => {
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length || busy) return;
    lock(true);
    let saved = 0;
    const errors: string[] = [];
    for (const [i, file] of files.entries()) {
      note(`Uploading ${i + 1} of ${files.length}…`);
      try {
        if (file.size > STUDIO_MAX_BYTES) throw new Error('File exceeds 50 MB.');
        const photo = file.type.startsWith('image/');
        const extension = photo ? 'webp' : file.type === 'video/mp4' ? 'mp4' : file.type === 'video/webm' ? 'webm' : '';
        if (!extension) throw new Error('Choose a photo, MP4 or WebM video.');
        const body = photo ? (await processImage(file)).blob : file;
        if (photo && body.type !== 'image/webp') throw new Error('This browser cannot convert the photo to WebP.');
        const { error } = await bucket.upload(mediaPath(section, `${Date.now()}-${crypto.randomUUID()}.${extension}`), body, {contentType: body.type});
        if (error) throw error;
        saved++;
      } catch (err) {
        errors.push(`${file.name} — ${failure(err)}`);
      }
    }
    try { await refresh(); } catch (err) { errors.push(failure(err)); }
    lock(false);
    note([saved ? `${saved} uploaded. Press Publish to update the homepage.` : '', ...errors].join(' '), !!errors.length);
  };

  return async () => {
    if (busy) return;
    lock(true);
    note('Loading…');
    try { await refresh(); note(''); }
    catch (err) { note(failure(err), true); }
    finally { lock(false); }
  };
}
