# King Jet

A dynamic study companion for chess books, in the spirit of Lichess studies: chapters on the side, a board in the middle, and the book's ideas drawn right on it.

The first book is *Best Lessons of a Chess Coach* (Weeramantry & Eusebi). Lessons 1–2 are in.

## What it does

- **Watch** — step through each game with ← →. The book's comments sit beside the board, with arrows and highlighted squares for the ideas it's explaining, plus plain-language beginner notes.
- **Your move** — at the book's questions the board waits for you to find the move. Wrong moves get hints, or the book's own explanation of why they fail.
- **What if?** — leave the book line, play your own idea, and let Stockfish (running in your browser) answer. The evaluation bar shows who the change favours.
- **Themes** — seven pastel presets, a palette generator from any colour, and a full editor for every colour, the flat piece set, fonts, corners and highlight strength. Themes import/export as JSON.
- Progress and settings sync to Supabase when signed in.

Highlight colours have meanings: **peach** look here · **mint** good ideas · **rose** threats · **sky** information · **butter** pieces worth noticing.

## How it's built

Svelte 5 + Vite, [chessground](https://github.com/lichess-org/chessground) for the board, [chess.js](https://github.com/jhlywa/chess.js) for rules, [Stockfish 19 lite](https://github.com/nmrugg/stockfish.js) (GPL, see `public/stockfish/COPYING.txt`) for analysis, Supabase for login and data. Hosted on GitHub Pages.

## Book content is private

The lessons are transcribed from a commercial book, so they are **not in this repository**. They live in a gitignored `content/` folder and in the `king_jet` schema of a Supabase project, readable only by signed-in accounts listed in `king_jet.members`.

Each lesson is a JSON file (see `src/lib/types.ts`): sections made of steps, each with a move, book text, a beginner note, board shapes (`"d5:peach"`, `"f3-e5:mint"`), optional quizzes and nested side lines. Supplementary games use PGN-style movetext.

```sh
npm run validate   # every move must be legal; prints a summary per section
npm run seed       # validate + upload content/ to Supabase (needs `npx supabase login`)
```

## Running locally

```sh
npm install
cp .env.example .env.local        # fill in the Supabase URL and publishable key
npm run dev                       # signs in against Supabase
VITE_LOCAL_CONTENT=1 npm run dev  # or read content/ directly, no login
```

## Database

`supabase/migrations/` creates the `king_jet` schema (lessons, members, progress, settings) with row-level security. The schema must be added to **Exposed schemas** in the project's Data API settings. Members are added with:

```sql
insert into king_jet.members (email) values ('you@example.com');
```
