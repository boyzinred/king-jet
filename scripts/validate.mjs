// Checks every move in content/<book>/lesson-*.json is legal and prints a summary.
// Usage: npm run validate [-- --print <section-id>]
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { compileLesson, walk, mainline } from '../src/lib/study.ts';

const root = new URL('../content/', import.meta.url);
const printId = process.argv.includes('--print') ? process.argv[process.argv.indexOf('--print') + 1] : null;
let failed = 0;

for (const book of readdirSync(root).filter((d) => statSync(new URL(d, root)).isDirectory())) {
  const dir = new URL(`${book}/`, root);
  const meta = JSON.parse(readFileSync(new URL('book.json', dir), 'utf8'));
  console.log(`\n📚 ${meta.title} (${book})`);
  for (const file of readdirSync(dir).filter((f) => /^lesson-\d+\.json$/.test(f)).sort()) {
    const lesson = JSON.parse(readFileSync(new URL(file, dir), 'utf8'));
    console.log(`\n${file}: Lesson ${lesson.number} — ${lesson.title}`);
    let compiled;
    try {
      compiled = compileLesson(lesson);
    } catch (e) {
      failed++;
      console.log(`  ✗ ${e.message}`);
      continue;
    }
    for (const section of lesson.sections) {
      const r = compiled.get(section.id);
      if (!r) continue;
      let nodes = 0, quizzes = 0, lines = 0;
      walk(r, (n) => {
        nodes++;
        if (n.step.quiz) quizzes++;
        if (n.lineTitle) lines++;
      });
      console.log(`  ✓ ${section.id.padEnd(28)} ${String(nodes).padStart(3)} positions, ${lines} side lines, ${quizzes} quizzes → ${mainline(r).at(-1).label || '(start)'}`);
      if (printId === section.id) walk(r, (n) => console.log(`${'  '.repeat(n.depth + 2)}${n.label || '·'} ${n.lineTitle ? `[${n.lineTitle}]` : ''} ${n.fen.split(' ')[0]}`));
    }
  }
}
if (failed) {
  console.log(`\n${failed} lesson(s) failed`);
  process.exit(1);
}
