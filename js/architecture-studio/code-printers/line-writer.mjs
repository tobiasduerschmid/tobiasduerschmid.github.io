// The one way a printer writes text: line by line, each line recorded with the member it belongs to, its origin,
// and the character ranges of the names that are links, so the line map cannot drift from the text.
import { originMark } from '../code-comments.mjs';

/**
 * @typedef {import('../code-model.mjs').Origin} Origin
 * @typedef {import('../code-targets.mjs').CodeTarget} CodeTarget
 * @typedef {{ start: number, end: number, target?: CodeTarget, concept?: string }} Link
 * @typedef {{ member: string|null, part?: string, origin: Origin, links: Link[] }} Line
 * @typedef {{ text: string, lines: Line[] }} Printed
 * @typedef {string|{ text: string, target?: CodeTarget, concept?: string }} Piece
 */

/** A name that leads to a model element. */
export const elementLink = (text, target) => ({ text, target });
/** A name that leads to a framework class. */
export const conceptLink = (text, concept) => ({ text, concept });

/**
 * A writer for one unit's text.
 * @param {{ indent: string, comment: (text: string) => string, origin: Origin }} style The indentation of one
 *   level, how the language writes a trailing comment, and the origin of lines that belong to no member.
 */
export function lineWriter({ indent, comment, origin: unitOrigin }) {
  const texts = [];
  const lines = [];
  /**
   * Appends one line of `pieces` at `depth`. With `marked`, a non-authored origin adds its mark as a trailing comment;
   * a `note` (a derived comment, such as a component's life-cycle times) follows it in the same comment.
   * @param {number} depth
   * @param {Piece[]} pieces
   * @param {{ member?: string|null, part?: string, origin?: Origin, marked?: boolean, note?: string|null }} [about]
   */
  function line(depth, pieces, { member = null, part, origin = unitOrigin, marked = false, note = null } = {}) {
    let text = indent.repeat(depth);
    const links = [];
    for (const piece of pieces) {
      if (typeof piece === 'string') {
        text += piece;
        continue;
      }
      const { text: name, ...leadsTo } = piece;
      links.push({ start: text.length, end: text.length + name.length, ...leadsTo });
      text += name;
    }
    const trailing = [marked ? originMark(origin) : null, note].filter(Boolean).join('; ');
    texts.push(trailing ? `${text}  ${comment(trailing)}` : text);
    lines.push({ member, ...(part && { part }), origin, links });
  }
  return {
    line,
    /**
     * Appends one line that is a comment of `pieces`, in the language's comment syntax, at `depth`.
     * @param {number} depth
     * @param {Piece[]} pieces
     * @param {{ member?: string|null, part?: string, origin?: Origin }} [about]
     */
    remark(depth, pieces, about = {}) {
      line(depth, [comment(''), ...pieces], { ...about, marked: false });
    },
    /** Appends an empty line. */
    blank() {
      texts.push('');
      lines.push({ member: null, origin: unitOrigin, links: [] });
    },
    /** @returns {Printed} */
    printed() {
      return { text: texts.join('\n'), lines };
    },
  };
}
