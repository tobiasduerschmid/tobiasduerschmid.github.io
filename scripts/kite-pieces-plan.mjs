/**
 * Which of Kite's lines on Dead Air's board are joined at runtime from recorded pieces, and which pieces they need.
 *
 * A line of the script (dead-air-board-script.mjs) with a number in it is a template. Its rail, part or host names
 * are filled in first: each filling is a variant, with fixed text between its numbers. A variant that the board can
 * reach with more than one set of numbers is joined: its fixed pieces are cut from one recording of the variant,
 * and each number comes from a unit, the number said with the word after it ("24 ticks", "5.99 watts") or alone,
 * in the middle of a sentence or at its end (a falling unit). A variant the board reaches with one set of numbers
 * only is recorded whole, like every line of Kite's without a number.
 *
 *   node scripts/kite-pieces-plan.mjs   # JSON: { variants: [...], units: { kind: [values] } }
 */
import { boardKiteWordings } from './stargazer-kite-board-lines.mjs';
import { unitKindFor } from '../js/voidbound/kite-join.mjs';

const load = file => import(new URL('../js/voidbound/' + file, import.meta.url));
const NUMBER = String.raw`(\d+(?:\.\d+)?)`;
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The unit a number slot needs, from the words after it in the line. */
export function unitKind(after) {
  const word = /^ (ticks|watts|minutes|parts)\b/.exec(after)?.[1] ?? '';
  const rest = word ? after.slice(word.length + 1) : after;
  return { word, position: /^[.?!]/.test(rest) ? 'final' : 'mid', kind: `${word || 'bare'}-${/^[.?!]/.test(rest) ? 'final' : 'mid'}` };
}

/** A variant's text cut at its number slots: fixed text and slots, in order. A slot's unit takes the word after it. */
export function segments(text) {
  const out = [];
  let rest = text;
  for (;;) {
    const found = /\{(\w+)\}/.exec(rest);
    if (!found) break;
    const before = rest.slice(0, found.index);
    const after = rest.slice(found.index + found[0].length);
    const unit = unitKind(after);
    if (before) out.push({ fixed: before });
    out.push({ slot: found[1], ...unit });
    rest = unit.word ? after.slice(unit.word.length + 1) : after;
  }
  if (rest) out.push({ fixed: rest });
  return out;
}

/** The pattern that recognises a rendered wording of a variant, one group per number. */
export function variantPattern(text) {
  // "1 tick" is written in the singular (board-units.mjs counted), so a unit's word may lose its s.
  return '^' + segments(text).map(part => (part.fixed !== undefined ? escape(part.fixed) : NUMBER + (part.word ? ' ' + part.word.slice(0, -1) + 's?' : ''))).join('') + '$';
}

export async function piecesPlan() {
  const { scriptLines } = await load('exercises/dead-air-board-phases.mjs');
  const { wordsClip } = await load('kite-clips.mjs');
  const found = await boardKiteWordings();
  const wordings = found.spoken.map(item => item.text).filter(text => /\d/.test(text));
  const numeric = /\{(ticks|coast|limit|worst|timeout|watts|calmWorst|passiveTicks|passiveWatts|activeTicks|activeWatts|shortTimeout|longTimeout)\}/;
  const templates = scriptLines().filter(line => line.speaker === 'Kite' && numeric.test(line.text));
  const variants = [];
  const units = {};
  for (const template of templates) {
    // Every placeholder as a group: a number, or a name that the variant fills in.
    const names = [...template.text.matchAll(/\{(\w+)\}/g)].map(found => found[1]);
    // A placeholder's own word may be singular in the wording ("1 tick"): match it either way.
    const any = new RegExp('^' + template.text.split(/\{\w+\}/).map(escape).join('(.+?)').replace(/\(\.\+\?\) (tick|watt)s/g, '(.+?) $1s?') + '$');
    const byVariant = new Map();
    for (const words of wordings) {
      const match = any.exec(words);
      if (!match) continue;
      const values = Object.fromEntries(names.map((name, i) => [name, match[i + 1]]));
      if (names.some(name => numeric.test(`{${name}}`) && !/^\d+(?:\.\d+)?$/.test(values[name]))) continue;
      let text = template.text;
      for (const name of names) if (!numeric.test(`{${name}}`)) text = text.replace(`{${name}}`, values[name]);
      if (!byVariant.has(text)) byVariant.set(text, []);
      byVariant.get(text).push({ words, values });
    }
    for (const [text, reached] of byVariant) {
      const slots = segments(text).filter(part => part.slot);
      const sets = new Set(reached.map(item => slots.map(slot => item.values[slot.slot]).join('|')));
      if (sets.size < 2) continue;
      const values = Object.fromEntries(slots.map(slot => [slot.slot, [...new Set(reached.map(item => item.values[slot.slot]))]
        .sort((a, b) => Number(a) - Number(b))]));
      // The fixed pieces are cut from the variant said with the reachable wording nearest the middle of each range.
      const carrier = reached[Math.floor(reached.length / 2)].words;
      // Fixed text with no word in it (the ", " between "ticks" and "watts") is no piece: the units meet there.
      const parts = segments(text).map((part, i) => (part.fixed !== undefined ? { ...part, piece: wordsClip('kitep', text + '#' + i) } : part))
        .filter(part => part.fixed === undefined || /[\p{L}\p{N}]/u.test(part.fixed));
      const own = [];
      for (const slot of slots) for (const value of values[slot.slot]) {
        (units[unitKindFor(slot.kind, value)] ??= new Set()).add(value);
        own.push([unitKindFor(slot.kind, value), value]);
      }
      variants.push({ id: template.id, text, pattern: variantPattern(text), carrier, parts, values, units: own, reached: reached.length });
    }
  }
  const other = await newInstrumentVariants();
  variants.push(...other.variants);
  return {
    // Every reachable wording with a number, so a rebuild can tell which lines would lose their plan.
    wordings,
    variants,
    unitSpecs: other.unitSpecs,
    // Exercise 2's templates with a value the table of spoken values does not declare yet.
    undeclared: other.undeclared,
    units: Object.fromEntries(Object.entries(units).map(([kind, values]) => [kind, [...values].sort((a, b) => Number(a) - Number(b))])),
  };
}

// Exercise 2's Kite lines with values (A New Instrument Before Dawn): every template of its table of spoken values
// (new-instrument-board-spoken-values.mjs), with each value's whole domain. A number below a hundred is one unit; a
// larger one, or a decimal, is composed of units (kite-join.mjs unitsFor); a name is one unit.
const UNIT_WORDS = { ms: ['milliseconds', 'millisecond'], minutes: ['minutes', 'minute'], parts: ['parts', 'part'], '%': ['percent', 'percent'],
  seconds: ['seconds', 'second'], millimetres: ['millimetres', 'millimetre'] };
const UNIT_KEYS = { ms: 'ms', minutes: 'minutes', parts: 'parts', '%': 'percent', seconds: 'seconds', millimetres: 'millimetres' };
const SMALL = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
  'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
/** A whole number below a hundred in words, as the voice says it: 87 is eighty-seven. */
const below100 = n => (n < 20 ? SMALL[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + SMALL[n % 10] : ''));

/** A slot's unit kind from the words after it in the line: its unit word, if it has one, and how the sentence goes on. */
function slotKind(after, numeric) {
  const found = /^ (ms|minutes|minute|parts|part|%|seconds|millimetres)(?=$|[\s.,;:!?])/.exec(after);
  const rest = found ? after.slice(found[0].length) : after;
  const position = /^’s/.test(rest) ? 'poss' : /^[.!?]/.test(rest) ? 'final' : /^[,;:]/.test(rest) ? 'pause' : 'mid';
  const key = found ? UNIT_KEYS[found[1].replace(/^minute$/, 'minutes').replace(/^part$/, 'parts')] : null;
  return { word: found ? found[1] : '', kind: `${numeric ? key ?? 'bare' : 'name'}-${position}`, position };
}

/** Every value of a domain, as the line writes it. */
export function domainValues(domain) {
  if (domain.kind === 'set') return domain.values;
  if (domain.kind === 'integer') return Array.from({ length: domain.max - domain.min + 1 }, (_, i) => String(domain.min + i));
  const step = 10 ** domain.places, out = [];
  for (let i = Math.round(domain.min * step); i <= Math.round(domain.max * step); i++) {
    const value = i / step;
    out.push(Number.isInteger(value) ? String(value) : value.toFixed(domain.places).replace(/0+$/, ''));
  }
  return [...new Set(out)];
}

/** The carrier sentence for unit `id` and the span of its words: { id, words, from, to }. */
function carrierOf(id, { kind, token, name }) {
  const say = (before, unit, after) => {
    const words = [...before.split(' ').filter(Boolean), ...unit.split(' '), ...after.split(' ').filter(Boolean)];
    const from = before.split(' ').filter(Boolean).length;
    return { id, words, from, to: from + unit.split(' ').length };
  };
  const lead = /^lead-(thousand-and|thousand-point|thousand|hundred-and|hundred-point|point)$/.exec(kind)?.[1];
  if (lead) {
    const n = Number(token);
    const word = { 'thousand-and': [`${below100(n)} thousand and`, 'twelve of them.'], thousand: [`${below100(n)} thousand`, 'five hundred of them.'],
      'thousand-point': [`${below100(n)} thousand point`, 'five in all.'], 'hundred-and': [`${below100(n)} hundred and`, 'twelve of them.'],
      'hundred-point': [`${below100(n)} hundred point`, 'five in all.'], point: [`${below100(n)} point`, 'five in all.'] }[lead];
    return say(lead.endsWith('point') ? 'It came to' : 'There were', word[0], word[1]);
  }
  const [base, position] = /^(.*)-(mid|final|pause|poss)$/.exec(kind.replace(/-(hundred|thousand|dec1|dec2)$/, ''))?.slice(1) ?? [kind, 'mid'];
  const scale = /-(hundred|thousand|dec1|dec2)$/.exec(kind)?.[1];
  let unit;
  if (base === 'name') unit = name;
  else {
    const n = Number(token);
    const spoken = scale === 'hundred' ? `${below100(n)} hundred` : scale === 'thousand' ? `${below100(n)} thousand`
      : scale ? token.split('').map(d => SMALL[Number(d)]).join(' ') : below100(n);
    // A singular kind ("minute-mid", for the value one) says its unit word too.
    const plural = { minute: 'minutes', part: 'parts' }[base] ?? base;
    const words = UNIT_WORDS[Object.keys(UNIT_KEYS).find(k => UNIT_KEYS[k] === plural)];
    unit = words ? `${spoken} ${n === 1 && !scale ? words[1] : words[0]}` : spoken;
    if (scale?.startsWith('dec')) {
      const lead = 'seven point';
      const frame = { mid: ['We counted ' + lead, 'on the strip today.'], final: ['On the strip today, we counted ' + lead, ''], pause: ['We counted ' + lead, 'and then a little more.'] }[position];
      const spec = say(frame[0], unit + (position === 'final' ? '.' : position === 'pause' ? ',' : ''), frame[1]);
      return spec;
    }
  }
  if (position === 'poss') return say('The burst of', unit + '’s', 'line came late.');
  if (base === 'name') {
    // A clause (a reason, why a filter was added) ends a sentence after a colon; a name ends one after "is".
    if (position === 'final') return say(unit.split(' ').length > 3 ? 'Here is why it matters:' : 'The one to look at is', unit + '.', '');
    if (position === 'pause') return say('Look at', unit + ':', 'it is there.');
    return say('Then', unit, 'takes over from here.');
  }
  if (position === 'final') return say('On the strip today, we counted', unit + '.', '');
  if (position === 'pause') return say('We counted', unit + ',', 'and then a little more.');
  return say('We counted', unit, 'on the strip today.');
}

/** Exercise 2's variants and the units they need, with how each unit is recorded. */
async function newInstrumentVariants() {
  const { wordsClip } = await load('kite-clips.mjs');
  const { unitsFor, wholeUnits, pointUnits, nameToken } = await load('kite-join.mjs');
  const { LINES } = await load('exercises/new-instrument-board-script.mjs');
  const { SPOKEN_VALUES, SPOKEN_TEMPLATES } = await load('exercises/new-instrument-board-spoken-values.mjs');
  const variants = [], specs = new Map(), undeclared = [];
  const numeric = domain => domain.kind !== 'set' || domain.values.every(value => /^\d+(?:\.\d+)?$/.test(value));
  for (const id of Object.keys(SPOKEN_TEMPLATES)) {
    const line = LINES[id];
    if (line.speaker !== 'Kite') continue;
    // A template whose value has no domain in the table yet cannot be joined; it is listed and passed over.
    if (SPOKEN_TEMPLATES[id].some(name => !SPOKEN_VALUES[name])) { undeclared.push(id); continue; }
    const text = line.text;
    const pieces = text.split(/(\{\w+\})/);
    const parts = [], units = [], alternates = [];
    let pattern = '^', carrier = '';
    pieces.forEach((piece, i) => {
      const name = /^\{(\w+)\}$/.exec(piece)?.[1];
      if (!name) {
        // The words after a slot that its unit says ("ms") are cut with the unit, not with the fixed piece.
        const word = parts.at(-1)?.word && parts.at(-1).wordTaken === undefined ? parts.at(-1).word : '';
        let fixed = piece;
        if (word) { parts.at(-1).wordTaken = true; fixed = piece.slice(word.length + 1); }
        // A possessive's “’s” is said with its number ("thirty-seven’s"), so the fixed piece starts after it.
        if (parts.at(-1)?.kind?.endsWith('-poss') && fixed.startsWith('’s')) fixed = fixed.slice(2);
        pattern += piece.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        carrier += piece;
        for (let k = 0; k < 3; k++) (alternates[k] ??= { carrier: '', counts: [] }).carrier += piece;
        if (/[\p{L}\p{N}]/u.test(fixed)) parts.push({ fixed, piece: wordsClip('kitep', text + '#' + i) });
        return;
      }
      const domain = SPOKEN_VALUES[name];
      const values = domainValues(domain);
      const { word, kind } = slotKind(pieces[i + 1] ?? '', numeric(domain));
      const sample = values[Math.floor(values.length * 0.4)];
      // Other samples, should Whisper and the aligner fail to place every word of the first carrier.
      for (const [k, at] of [0.15, 0.65, 0.9].entries()) {
        const other = values[Math.floor(values.length * at)] ?? sample;
        (alternates[k] ??= { carrier: '', counts: [] }).carrier += other;
        alternates[k].counts.push(other.split(' ').length + (word ? 1 : 0));
      }
      pattern += domain.kind === 'set' ? '(' + [...values].sort((a, b) => b.length - a.length).map(v => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')' : String.raw`(\d+(?:\.\d+)?)`;
      carrier += sample;
      parts.push({ slot: name, kind, word, count: sample.split(' ').length + (word ? 1 : 0) });
      for (const value of values) {
        const needed = kind.startsWith('name-') ? [`kiteu-${kind}-${nameToken(value)}`]
          : /\./.test(value) ? [...pointUnits(Number(value.split('.')[0])), `kiteu-${kind}-dec${value.split('.')[1].length}-${value.split('.')[1]}`]
          : wholeUnits(unitKindFor(kind, value), Number(value));
        for (const unit of needed) {
          if (!specs.has(unit)) specs.set(unit, { name: kind.startsWith('name-') ? value : null });
          units.push(unit);
        }
      }
    });
    for (const part of parts) delete part.wordTaken;
    variants.push({ id, text, pattern: pattern + '$', carrier, alternates, parts, values: {}, units: [], newUnits: [...new Set(units)], reached: 0 });
  }
  // How each unit is recorded: a carrier sentence and the span of its words.
  const unitSpecs = [...specs].map(([unit, { name }]) => {
    const cut = name === null ? unit.lastIndexOf('-') : unit.indexOf('-', 'kiteu-name-'.length);
    const kind = name === null ? unit.slice('kiteu-'.length, cut) : unit.slice('kiteu-'.length, cut);
    return carrierOf(unit, { kind, token: name === null ? unit.slice(cut + 1) : null, name });
  });
  return { variants, unitSpecs, undeclared };
}

/** The name of a number unit's recording. */
export const unitClip = (kind, value) => `kiteu-${kind}-${String(value).replace('.', 'p')}`;

if (import.meta.url === new URL(process.argv[1], 'file:').href) console.log(JSON.stringify(await piecesPlan(), null, 1));
