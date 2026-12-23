// Loads the library: from Supabase (behind the site password) in production, or
// straight from the local, gitignored content/ folder during development.
import type { Lesson } from './types.ts';
import { getLibrary, type Library, type BookMeta } from './api.ts';

export const usesLocalContent = import.meta.env.DEV && import.meta.env.VITE_LOCAL_CONTENT === '1';

export async function loadLibrary(): Promise<Library> {
  if (import.meta.env.DEV && import.meta.env.VITE_LOCAL_CONTENT === '1') {
    const files = import.meta.glob('../../content/*/*.json', { import: 'default' });
    const books = new Map<string, BookMeta>();
    const lessons: { bookId: string; lesson: Lesson }[] = [];
    for (const [path, load] of Object.entries(files)) {
      const [, bookId, file] = /content\/([^/]+)\/([^/]+)\.json$/.exec(path) ?? [];
      const data = (await load()) as unknown;
      if (file === 'book') books.set(bookId, { ...(data as BookMeta), id: bookId, available: [] });
      else lessons.push({ bookId, lesson: data as Lesson });
    }
    for (const { bookId, lesson } of lessons) books.get(bookId)?.available.push(lesson.id);
    lessons.sort((a, b) => a.lesson.number - b.lesson.number);
    return { books: [...books.values()], lessons };
  }
  return getLibrary();
}
