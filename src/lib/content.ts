// Loads the book outline and lessons: from Supabase (behind login) in production,
// or from the local, gitignored content/ folder during development.
import type { Lesson } from './types.ts';
import { supabase } from './supabase.ts';

export interface OutlineLesson {
  number: number;
  id: string;
  title: string;
  game: string;
  page: number;
  topics: string;
}
export interface Outline {
  id: string;
  title: string;
  authors: string;
  parts: { title: string; lessons: OutlineLesson[] }[];
}

export interface Content {
  outline: Outline;
  lessons: Lesson[];
}

export const usesLocalContent = import.meta.env.DEV && import.meta.env.VITE_LOCAL_CONTENT === '1';

export class ContentError extends Error {
  constructor(message: string, readonly kind: 'not-member' | 'not-exposed' | 'network') {
    super(message);
  }
}

export async function loadContent(): Promise<Content> {
  if (import.meta.env.DEV && import.meta.env.VITE_LOCAL_CONTENT === '1') {
    const files = import.meta.glob('../../content/*.json', { import: 'default' });
    let outline: Outline | null = null;
    const lessons: Lesson[] = [];
    for (const [path, load] of Object.entries(files)) {
      const data = (await load()) as unknown;
      if (path.endsWith('book.json')) outline = data as Outline;
      else lessons.push(data as Lesson);
    }
    if (!outline) throw new ContentError('content/book.json is missing', 'network');
    return { outline, lessons: lessons.sort((a, b) => a.number - b.number) };
  }
  if (!supabase) throw new ContentError('Supabase is not configured', 'network');
  const { data, error } = await supabase.from('lessons').select('id, number, data').order('number');
  if (error) {
    if (/schema must be one of|not.*expos|PGRST106/i.test(`${error.message} ${error.code}`))
      throw new ContentError('The king_jet schema is not exposed to the API yet.', 'not-exposed');
    throw new ContentError(error.message, 'network');
  }
  const rows = data ?? [];
  const outlineRow = rows.find((r) => r.id === 'book');
  if (!outlineRow) throw new ContentError('This account is not on the member list.', 'not-member');
  return {
    outline: outlineRow.data as Outline,
    lessons: rows.filter((r) => r.id !== 'book').map((r) => r.data as Lesson),
  };
}
