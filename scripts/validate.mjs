// Checks every move in content/*.json is legal and prints a summary.
// Usage: npm run validate [-- --print <section-id>]
import { readFileSync, readdirSync } from 'node:fs';
import { compileLesson, walk, mainline } from '../src/lib/study.ts';

const dir = new URL('../content/', import.meta.url);
const files = readdirSync(dir).filter((f) => /^lesson-\d+\.json$/.test(f)).sort();
const printId = process.argv.includes('--print') ? process.argv[process.argv.indexOf('--print') + 1] : null;
let failed = 0;

for (const file of files) {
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
    if (!compiled.has(section.id)) continue;
    try {
      const root = compiled.get(section.id);
      let nodes = 0, quizzes = 0, lines = 0;
      walk(root, (n) => {
        nodes++;
        if (n.step.quiz) quizzes++;
        if (n.lineTitle) lines++;
      });
      const main = mainline(root);
      console.log(`  ✓ ${section.id.padEnd(28)} ${String(nodes).padStart(3)} positions, ${lines} side lines, ${quizzes} quizzes → ${main.at(-1).label || '(start)'}`);
      if (printId === section.id) walk(root, (n) => console.log(`${'  '.repeat(n.depth + 2)}${n.label || '·'} ${n.lineTitle ? `[${n.lineTitle}]` : ''} ${n.fen.split(' ')[0]}`));
    } catch (e) {
      failed++;
      console.log(`  ✗ ${section.id}: ${e.message}`);
    }
  }
}
if (failed) {
  console.log(`\n${failed} section(s) failed`);
  process.exit(1);
}
