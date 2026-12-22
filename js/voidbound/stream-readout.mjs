// The stream instrument's readout: what a Keep Watching the Star measurement shows, as numbers per window of 200 ms,
// one sentence, and the style check's verdict on the design. Pure; stream-instrument.mjs renders it. The sentence is
// the instrument's text alternative.
import { styleProfiles } from '../architecture-studio/analysis.mjs';
import { FRESH_LIMIT_MS, WINDOW_MS, claimedStyle } from './exercises/keep-watching-design.mjs';

// Milliseconds in full, so that a change of one reading's service time shows: reordering the calls moves 25 ms.
const ms = value => value.toLocaleString('en-US') + ' ms';
const readings = count => count + (count === 1 ? ' reading' : ' readings');
const finite = values => values.filter(value => typeof value === 'number');

/** The second by which the archive stores readings as fast as they come again, after the last late window. */
function caughtUpSecond(windows) {
  const delays = finite(windows.map(window => window.archiveDelayMs));
  const normal = Math.min(...delays);
  const late = windows.filter(window => window.archiveDelayMs > normal).at(-1);
  return late ? Math.ceil((late.atMs + WINDOW_MS) / 1000) : null;
}

function guidancePart(m) {
  const fresh = m.worstAgeMs !== null && m.worstAgeMs <= FRESH_LIMIT_MS && !m.missingGuidance;
  if (!m.stall) return { fresh, text: `With no stall, guidance’s readings were at most ${ms(m.worstAgeMs)} old` };
  if (fresh) return { fresh, text: `Guidance stayed fresh, every reading at most ${ms(m.worstAgeMs)} old` };
  const lost = m.missingGuidance ? `, and ${readings(m.missingGuidance)} never reached guidance` : '';
  return { fresh, text: `During the stall guidance’s readings were up to ${ms(m.worstAgeMs)} old${lost}` };
}

function archivePart(m, fresh) {
  if (m.missingArchive) return `${readings(m.missingArchive)} never reached the archive`;
  if (!m.stall) return `the archive stored each within ${ms(m.worstArchiveDelayMs)}`;
  const second = caughtUpSecond(m.windows);
  if (fresh && second) return `the archive was complete and caught up by second ${second}`;
  return `the archive was complete, its worst reading ${ms(m.worstArchiveDelayMs)} late`;
}

/** The style check's verdict on the design the student built, in one line. */
export function styleLine(design) {
  const style = claimedStyle(design);
  if (!style) return 'Style check: your design claims no style yet.';
  const label = styleProfiles[style.profile]?.label ?? style.profile;
  return style.problems
    ? `Style check: your design claims ${label}, and the check finds ${style.problems} ${style.problems === 1 ? 'problem' : 'problems'}.`
    : `Style check: your design claims ${label}, and the check passes.`;
}

/**
 * What the stream instrument shows for one measurement: `sentence`, a bar per window for guidance's worst age and
 * the archive's worst delay (null where nothing arrived), the 200 ms limit, and the style line when `design` is given.
 */
export function streamReadout(m, design) {
  const guidance = guidancePart(m);
  const joiner = m.stall ? '; ' : ' and ';
  return {
    sentence: guidance.text + joiner + archivePart(m, guidance.fresh) + '.',
    rows: {
      guidance: m.windows.map(({ atMs, ageMs }) => ({ atMs, ageMs })),
      archive: m.windows.map(({ atMs, archiveDelayMs }) => ({ atMs, delayMs: archiveDelayMs })),
    },
    numbers: {
      age: m.worstAgeMs === null ? 'none arrived' : ms(m.worstAgeMs),
      gap: m.gapBoundMs === null ? 'not known: a reading never arrived' : 'at most ' + ms(m.gapBoundMs),
      delay: m.worstArchiveDelayMs === null ? 'none stored' : ms(m.worstArchiveDelayMs),
      lost: String(m.missingArchive),
    },
    limitMs: FRESH_LIMIT_MS,
    stall: m.stall,
    ...(design && { style: styleLine(design) }),
  };
}
