# King Jet

A chess library of interactive study companions, in the spirit of Lichess studies: chapters on the side, a board in the middle, and each book's ideas drawn right on it.

The first book is *Best Lessons of a Chess Coach* (Weeramantry & Eusebi); lessons 1–2 are in. More books slot into the library as they're added.

## What it does

- **Library** — the home page: every book with its progress and a "continue" button.
- **Watch** — step through each game with ← →. The book's comments sit beside the board, with arrows and highlighted squares for the ideas it's explaining, plus plain-language beginner notes.
- **Your move** — at the book's questions the board waits for you to find the move (arrow keys are disabled so answers can't be peeked). Wrong moves get hints, or the book's own explanation of why they fail.
- **What if?** — leave the book line, play your own idea, and let Stockfish (running in your browser) answer. The evaluation bar shows who the change favours.
- **Settings** (gear icon, top right, everywhere) — seven pastel presets, a palette generator from any colour, and an editor for every colour, the flat piece set, fonts, corners and highlight strength. Themes import/export as JSON.
- Progress and settings are saved to Supabase as you study, so every device picks up where you left off. The browser only keeps the session key and the active theme.

Highlight colours have meanings: **peach** look here · **mint** good ideas · **rose** threats · **sky** information · **butter** pieces worth noticing.

## How it's built

Svelte 5 + Vite, [chessground](https://github.com/lichess-org/chessground) for the board, [chess.js](https://github.com/jhlywa/chess.js) for rules, [Stockfish 19 lite](https://github.com/nmrugg/stockfish.js) (GPL, see `public/stockfish/COPYING.txt`) for analysis, and Supabase for data. Hosted on Vercel.

## Access and private content

The site is behind a single password. The password is checked by a database function (`king_jet.unlock`), which hands back a session key; every other call requires that key. The tables themselves are closed to the API, and failed attempts are rate-limited.

Book content is transcribed from commercial books, so it is **not in this repository**. It lives in a gitignored `content/<book-id>/` folder (`book.json` + `lesson-NN.json`) and in the `king_jet` schema.

Each lesson is a JSON file (see `src/lib/types.ts`): sections made of steps, each with a move, book text, a beginner note, board shapes (`"d5:peach"`, `"f3-e5:mint"`), optional quizzes and nested side lines. Supplementary games use PGN-style movetext.

```sh
npm run validate   # every move must be legal; prints a summary per section
npm run seed       # validate + upload every book in content/ (needs `npx supabase login`)
```

## Running locally

```sh
npm install
cp .env.example .env.local        # Supabase URL and publishable key
npm run dev                       # asks for the site password
VITE_LOCAL_CONTENT=1 npm run dev  # or read content/ directly, no password, no syncing
```

## Database

`supabase/migrations/` creates the `king_jet` schema. The schema must be listed under **Exposed schemas** in the project's Data API settings. Set or change the site password (or the isolated dev/admin password using `'admin_password_hash'`) with:

```sql
insert into king_jet.config (key, value)
values ('password_hash', extensions.crypt('<password>', extensions.gen_salt('bf')))
on conflict (key) do update set value = excluded.value;
```
