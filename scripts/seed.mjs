// Validates content/<book>/ and uploads books + lessons to the king_jet schema.
// Usage: npm run seed            (needs `npx supabase login` once)
// content/ is gitignored, so book text never lands in the public repo.
import { readFileSync, readdirSync, statSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { compileLesson } from '../src/lib/study.ts';

const PROJECT_REF = process.env.SUPABASE_PROJECT_REF ?? 'bwpnuehrxttmwmwlssxl';
const root = new URL('../content/', import.meta.url);
const q = (s) => `$kj$${s}$kj$`;
const stmts = [];
let lessonCount = 0;

for (const bookId of readdirSync(root).filter((d) => statSync(new URL(d, root)).isDirectory())) {
  const dir = new URL(`${bookId}/`, root);
  const book = { ...JSON.parse(readFileSync(new URL('book.json', dir), 'utf8')), id: bookId };
  const lessons = readdirSync(dir)
    .filter((f) => /^lesson-\d+\.json$/.test(f))
    .sort()
    .map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
  lessons.forEach((l) => compileLesson(l)); // throws on any illegal move
  book.available = lessons.map((l) => l.id);
  stmts.push(
    `insert into king_jet.books (id, title, sort, data, updated_at) values (${q(bookId)}, ${q(book.title)}, ${book.sort ?? 0}, ${q(JSON.stringify(book))}::jsonb, now())
     on conflict (id) do update set title = excluded.title, sort = excluded.sort, data = excluded.data, updated_at = now();`,
    // Replace this book's lessons with the current files.
    `delete from king_jet.lessons where book_id = ${q(bookId)};`,
    ...lessons.map(
      (l) => `insert into king_jet.lessons (book_id, id, number, data) values (${q(bookId)}, ${q(l.id)}, ${l.number}, ${q(JSON.stringify(l))}::jsonb);`,
    ),
  );
  lessonCount += lessons.length;
}

const file = join(mkdtempSync(join(tmpdir(), 'king-jet-')), 'seed.sql');
writeFileSync(file, `begin;\n${stmts.join('\n')}\ncommit;`);
execFileSync('npx', ['-y', 'supabase', 'db', 'query', `--remote=${PROJECT_REF}`, '--yes', '-f', file], { stdio: ['ignore', 'ignore', 'inherit'] });
console.log(`Uploaded ${lessonCount} lesson(s).`);
