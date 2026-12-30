import { soft } from '../cold-plates-cameras.mjs';

// What the ship's screen writes into a picture: a word that a sign could mean, small and calm, white on a dark plate. A wrong guess is struck out by a thin line and
// stays, paler, because one learns from it. Nothing here glows or moves. Places are given on the layout of the film, 1600 wide.

/** A line of writing is 2.4 % of the picture's width high. */
export const lineHigh = 38;
const letters = 29, aside = 15, corner = 6, between = 5, fades = 1/3, family = 'Inter, "Avenir Next", "Segoe UI", system-ui, sans-serif';
// The font has to be there before the first word is, or the word would change its shape.
globalThis.document?.fonts?.load(`500 ${letters}px Inter`);

/** From 0 to 1 within a third of a second after a second of the film, or never. */
const since = (time, second) => second === undefined ? 0 : soft(time, second, second+fades);

function plate(pen, [x, y], wide) {
  pen.fillStyle = 'rgba(9,11,16,.80)';
  pen.beginPath();
  pen.roundRect(x-wide/2, y-lineHigh/2, wide, lineHigh, corner);
  pen.fill();
}
/**
 * Writes WORDS with their middle at AT. FROM is the second at which they appear, UNTIL the one at which they go, and STRUCK the one at which they are struck out, if they ever are.
 * They fade in and out, and the line is drawn from the left to the right.
 */
export function write(pen, time, { words, at, from, until, struck }) {
  const there = since(time, from)*(1-since(time, until)), out = since(time, struck);
  if (there <= 0) return;
  pen.save();
  pen.globalAlpha *= there;
  pen.font = `500 ${letters}px ${family}`;
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  const wide = pen.measureText(words).width, [x, y] = at;
  plate(pen, at, wide+2*aside);
  pen.fillStyle = `rgba(255,255,255,${(.97-.35*out).toFixed(3)})`;
  pen.fillText(words, x, y+letters*.04);
  if (out > 0) {
    pen.strokeStyle = 'rgba(255,255,255,.92)';
    pen.lineWidth = 2;
    pen.beginPath();
    pen.moveTo(x-wide/2-4, y);
    pen.lineTo(x-wide/2-4+(wide+8)*out, y);
    pen.stroke();
  }
  pen.restore();
}
/** Writes several words under each other. AT is the middle of the first. */
export function writeUnder(pen, time, [x, y], list) {
  list.forEach((one, n) => write(pen, time, { ...one, at:[x, y+n*(lineHigh+between)] }));
}
