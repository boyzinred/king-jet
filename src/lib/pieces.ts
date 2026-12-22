// A flat, rounded piece set drawn as SVG so every colour can follow the theme.
import type { Theme } from './theme.ts';

type Role = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king';

const BASE = '<rect x="9.5" y="35" width="26" height="5.5" rx="2.75"/>';

// Each entry: body shapes (filled) and detail shapes (drawn in the stroke colour).
const SHAPES: Record<Role, { body: string; detail?: string }> = {
  pawn: {
    body: `${BASE}<path d="M15.5 35.5C15.5 29 18.5 25 20.2 21.5h4.6C26.5 25 29.5 29 29.5 35.5z"/><rect x="17.5" y="19.2" width="10" height="3.4" rx="1.7"/><circle cx="22.5" cy="13.8" r="5.6"/>`,
  },
  rook: {
    body: `${BASE}<path d="M13.5 35.5l2-4.5V19.5h14V31l2 4.5z"/><path d="M12 19.8V10.5h4.2v3.2h4.2v-3.2h4.2v3.2h4.2v-3.2H33v9.3z"/>`,
    detail: '<path d="M15.6 22.5h13.8M15.6 30.5h13.8" fill="none"/>',
  },
  knight: {
    body: `${BASE}<path d="M30.5 35.5H14c0-6 2.6-8.8 6.3-11.6-3.2.4-6.8 1.4-8.8-.8-1.6-1.8-1-4.2.6-5.8l7.6-7.6.9-4.2 3.4 3.1C30.4 10 33.6 16.4 33.6 24c0 4.4-1.4 8-3.1 11.5z"/>`,
    detail: '<circle cx="22.2" cy="15.6" r="1.3" stroke="none"/><path d="M14.5 20.5l1.6-.4" fill="none"/>',
  },
  bishop: {
    body: `${BASE}<path d="M15.8 35.5c1.2-3.4 3.4-5.4 6.7-5.4s5.5 2 6.7 5.4z"/><rect x="17.6" y="26.8" width="9.8" height="3.6" rx="1.8"/><path d="M22.5 8c-5.3 4.6-7.6 9.4-7.6 13.4 0 3.6 3 5.6 7.6 5.6s7.6-2 7.6-5.6C30.1 17.4 27.8 12.6 22.5 8z"/><circle cx="22.5" cy="6.4" r="2.5"/>`,
    detail: '<path d="M25 14.2l-4.6 5.6" fill="none"/>',
  },
  queen: {
    body: `${BASE}<path d="M10 14l4 15.5h17L35 14l-6 8-.5-11-3.5 9-2.5-11.5-2.5 11.5-3.5-9-.5 11z"/><rect x="13.8" y="29.3" width="17.4" height="4" rx="2"/><circle cx="10" cy="13.6" r="2.3"/><circle cx="16.5" cy="10.6" r="2.3"/><circle cx="22.5" cy="8.2" r="2.3"/><circle cx="28.5" cy="10.6" r="2.3"/><circle cx="35" cy="13.6" r="2.3"/>`,
  },
  king: {
    body: `${BASE}<path d="M14.8 35.5c0-7.4 1.8-13.6 7.7-18.4 5.9 4.8 7.7 11 7.7 18.4z"/><rect x="15.6" y="25.4" width="13.8" height="3.6" rx="1.8"/><rect x="21" y="3.8" width="3" height="11.4" rx="1.4"/><rect x="17.4" y="6.8" width="10.2" height="3" rx="1.4"/>`,
  },
};

function svg(role: Role, fill: string, stroke: string, width: number): string {
  const s = SHAPES[role];
  const detail = s.detail
    ? `<g stroke="${stroke}" fill="${stroke}" stroke-width="${width * 1.05}" stroke-linecap="round">${s.detail}</g>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45"><g fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round">${s.body}</g>${detail}</svg>`;
}

const url = (s: string) => `url("data:image/svg+xml;utf8,${encodeURIComponent(s)}")`;

/** CSS that paints chessground pieces inside `scope` with the theme's piece colours. */
export function pieceCss(t: Theme, scope: string): string {
  if (t.pieces.set === 'classic') return '';
  const width = t.pieces.set === 'outline' ? 2.4 : 1.4;
  const roles: Role[] = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
  return roles
    .map((r) => {
      const w = svg(r, t.pieces.light, t.pieces.lightStroke, width);
      const b = svg(r, t.pieces.dark, t.pieces.darkStroke, width);
      return `${scope} piece.${r}.white{background-image:${url(w)}}${scope} piece.${r}.black{background-image:${url(b)}}`;
    })
    .join('\n');
}

/** A single piece as an image URL, for previews in settings. */
export function pieceImage(t: Theme, role: Role, color: 'white' | 'black'): string {
  const width = t.pieces.set === 'outline' ? 2.4 : 1.4;
  return color === 'white'
    ? url(svg(role, t.pieces.light, t.pieces.lightStroke, width))
    : url(svg(role, t.pieces.dark, t.pieces.darkStroke, width));
}
