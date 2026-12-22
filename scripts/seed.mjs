// Validates content/*.json and uploads it to king_jet.lessons via the Supabase CLI.
// Usage: npm run seed            (needs `npx supabase login` once)
// The content folder is gitignored, so book text never lands in the public repo.
import { readFileSync, readdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { compileLesson } from '../src/lib/study.ts';

const PROJECT_REF = process.env.SUPABASE_PROJECT_REF ?? 'bwpnuehrxttmwmwlssxl';
const BOOK_ID = 'best-lessons';
const dir = new URL('../content/', import.meta.url);

const rows = readdirSync(dir)
  .filter((f) => /^lesson-\d+\.json$/.test(f))
  .sort()
  .map((f) => {
    const lesson = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
    compileLesson(lesson); // throws on any illegal move
    return lesson;
  });

const book = JSON.parse(readFileSync(new URL('book.json', dir), 'utf8'));
const q = (s) => `$kj$${s}$kj$`;
const values = rows
  .map((l) => `(${q(l.id)}, ${q(BOOK_ID)}, ${l.number}, ${q(l.title)}, ${q(JSON.stringify(l))}::jsonb, now())`)
  .concat([`(${q('book')}, ${q(BOOK_ID)}, 0, ${q(book.title)}, ${q(JSON.stringify(book))}::jsonb, now())`]);

const sql = `insert into king_jet.lessons (id, book_id, number, title, data, updated_at) values
${values.join(',\n')}
on conflict (id) do update set number = excluded.number, title = excluded.title, data = excluded.data, updated_at = now();`;

const file = join(mkdtempSync(join(tmpdir(), 'king-jet-')), 'seed.sql');
writeFileSync(file, sql);
execFileSync('npx', ['-y', 'supabase', 'db', 'query', `--remote=${PROJECT_REF}`, '--yes', '-f', file], { stdio: 'inherit' });
console.log(`Uploaded ${rows.length} lesson(s) + book outline.`);
