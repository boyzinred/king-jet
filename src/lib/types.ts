// Content model for a book companion. Kept to erasable TypeScript so Node can
// import these files directly from scripts/ (type stripping).

/**
 * A board drawing, written compactly:
 *   "d5:peach"        highlight a square
 *   "f3-e5:mint"      draw an arrow
 * Brushes: peach (look here), mint (good idea / plan), rose (threat),
 * sky (information, e.g. space or a diagonal), butter (key piece).
 */
export type Shape = string;

export interface Quiz {
  /** Question shown before the move is played. */
  prompt: string;
  /** Accepted moves in SAN. Defaults to the step's own move. */
  answers?: string[];
  /** Hints revealed one at a time after wrong guesses. */
  hints?: string[];
  /** Feedback for specific wrong moves the book discusses. */
  feedback?: Record<string, string>;
}

export interface Line {
  title: string;
  /** "before": the line replaces this step's move. "after": it branches once the move is played. */
  from: 'before' | 'after';
  steps: Step[];
}

export interface Step {
  /** Move played to reach this step (SAN). Omitted for a text-only step. */
  san?: string;
  /** Show a fixed position instead of playing a move (concept diagrams). */
  fen?: string;
  /** Text from the book (paraphrased/condensed). */
  text?: string;
  /** Plain-language explanation for a beginner. */
  note?: string;
  /** A guideline worth remembering, shown as a callout. */
  rule?: string;
  shapes?: Shape[];
  page?: number;
  /** The book prints a diagram of this position. */
  diagram?: boolean;
  quiz?: Quiz;
  lines?: Line[];
}

export interface Review {
  themes: string[];
  guidelines: string[];
  advice: string[];
}

export interface Section {
  id: string;
  title: string;
  kind: 'concept' | 'game' | 'supplement' | 'review' | 'answers';
  /** Short summary shown at the top of the section. */
  intro?: string;
  /** Starting position. Defaults to the normal starting position. */
  fen?: string;
  /** Start where the previous section's main line ended. */
  continues?: boolean;
  orientation?: 'white' | 'black';
  steps?: Step[];
  /** Supplementary games are authored as PGN-like movetext: {comments} and {[%s d5:peach] text}. */
  pgn?: string;
  review?: Review;
}

export interface Lesson {
  id: string;
  number: number;
  part: string;
  title: string;
  game: string;
  pages: string;
  themes: string[];
  sections: Section[];
}

export interface Book {
  id: string;
  title: string;
  authors: string;
  lessons: Lesson[];
}
