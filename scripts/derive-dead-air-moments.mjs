/**
 * The moments at which Dead Air's scenarios try their faults (design section 40), derived from the game's own
 * simulation and guarded against a fine grid of moments.
 *
 *   node scripts/derive-dead-air-moments.mjs           # sweep, choose the moments, write them, check, write the doc
 *   node scripts/derive-dead-air-moments.mjs --check   # sweep and check the moments as written; write nothing
 *
 * For every design of the space (all 168) and every scenario (a condition with a fault), the sweep runs the
 * scenario's drill at every moment of the fine grid: on a calm ship the fault at every tenth of a tick over one
 * 2-tick cycle; just after a jump the stall's start at every tenth of a tick over one cycle, and the fault at every
 * tenth of a tick from half a tick before the stall starts to ten ticks after. Each scenario has a longest wait over
 * the grid, and may have a wrong suspicion or a missed takeover at some moment. The moments the game tries are chosen
 * from the grid, as few as reach every longest wait and every such event (a greedy cover, in grid order), and written
 * to js/voidbound/exercises/dead-air-board-moments.mjs. The script then measures every design with the game's
 * measureScenario, in fresh workers that read the written moments, and fails if for any design and scenario the
 * game's longest wait, or whether a wrong suspicion or a missed takeover happened, differs from the grid's. Last it
 * writes the table of longest waits into docs/stargazer-dead-air-design-space.md, between its two markers, which a
 * unit test compares with the game (scripts/tests/stargazer-dead-air-moments.test.js).
 *
 * The sweep takes minutes (about 1.4 million runs), so it is not part of the unit suite.
 */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url);
const EXERCISES = new URL('js/voidbound/exercises/', ROOT);
const MOMENTS_FILE = new URL('dead-air-board-moments.mjs', EXERCISES);
const DOC_FILE = new URL('docs/stargazer-dead-air-design-space.md', ROOT);
const BEGIN = '<!-- every-moment table: begin (written by scripts/derive-dead-air-moments.mjs) -->';
const END = '<!-- every-moment table: end -->';

const round = value => Math.round(value * 100) / 100;
const steps = (from, count) => Array.from({ length: count }, (_, i) => round(from + i * 0.1));
/** The fine grid: a calm ship's fault over one cycle; just after a jump, the stall's start over one cycle and the fault around it. */
const GRID = Object.freeze({
  calm: steps(10, 20).map(faultAt => ({ faultAt })),
  afterJump: steps(10, 20).flatMap(stallAt => steps(-0.5, 105).map(after => ({ stallAt, faultAt: round(stallAt + after) }))),
});
const FAILURES = ['rail-a', 'rail-b', 'program-stop', 'watchdog-stop'];
const CONDITIONS = { calm: 'calm', 'after-jump': 'afterJump' };
const KEYS = Object.keys(CONDITIONS).flatMap(condition => FAILURES.map(failure => `${condition}/${failure}`));
const gridOf = key => GRID[CONDITIONS[key.split('/')[0]]];

// ---------------------------------------------------------------- Workers

/** One run, as the cover needs it: the wait, and whether a wrong suspicion or a missed takeover happened. */
const outcome = measured => ({ ticks: measured.longestSilenceTicks, wrong: measured.wrongSuspicions > 0, missed: measured.missedTakeovers > 0 });

if (!isMainThread) {
  const { boardDesign } = await import(new URL('dead-air-board-design.mjs', EXERCISES));
  const { CRITERION_DRILLS, measureDrill, measureScenario, steadyPowerW } = await import(new URL('dead-air-board-measure.mjs', EXERCISES));
  const out = [];
  for (const choices of workerData.designs) {
    const design = boardDesign(choices);
    const row = { choices, powerW: steadyPowerW(design), cells: {} };
    for (const key of KEYS) {
      if (workerData.mode === 'sweep') {
        row.cells[key] = gridOf(key).map(moment => {
          try {
            return outcome(measureDrill(design, CRITERION_DRILLS[key], moment));
          } catch (error) {
            return { error: `${error.message} at ${JSON.stringify(moment)}` };
          }
        });
      } else {
        const measured = measureScenario(design, key);
        row.cells[key] = { ...outcome(measured), moment: measured.moment };
      }
    }
    out.push(row);
    parentPort.postMessage({ progress: 1 });
  }
  parentPort.postMessage({ done: out });
}

async function inWorkers(designs, mode) {
  const count = Math.max(1, Math.min(Number(process.env.WORKERS) || 6, availableParallelism() - 1, designs.length));
  const shares = Array.from({ length: count }, (_, i) => designs.filter((_, j) => j % count === i));
  let finished = 0;
  const results = await Promise.all(shares.map(share => new Promise((resolve, reject) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { designs: share, mode } });
    worker.on('message', message => {
      if (message.done) resolve(message.done);
      else if (++finished % 12 === 0) process.stderr.write(`${mode}: ${finished} of ${designs.length} designs\n`);
    });
    worker.once('error', reject);
  })));
  const order = new Map(designs.map((choices, i) => [JSON.stringify(choices), i]));
  return results.flat().sort((left, right) => order.get(JSON.stringify(left.choices)) - order.get(JSON.stringify(right.choices)));
}

// ---------------------------------------------------------------- Choosing the moments

/**
 * What every scenario of every design needs from the moments of one condition, as sets of grid indices, one of which
 * must be chosen: a moment of its longest wait, and if any moment had one, a moment of a wrong suspicion and of a
 * missed takeover.
 */
function targetsOf(rows, condition) {
  const targets = [];
  for (const row of rows) for (const key of KEYS.filter(item => item.startsWith(condition + '/'))) {
    const runs = row.cells[key];
    const longest = Math.max(...runs.map(run => run.ticks));
    const where = test => runs.flatMap((run, i) => (test(run) ? [i] : []));
    targets.push(where(run => run.ticks === longest));
    for (const field of ['wrong', 'missed']) if (runs.some(run => run[field])) targets.push(where(run => run[field]));
  }
  return targets.map(indices => new Set(indices));
}

/** The fewest grid indices, greedily, that meet every target: each time the index that meets most, the first of equals. */
function cover(targets, size) {
  const open = [...targets];
  const chosen = [];
  while (open.length) {
    const counts = new Array(size).fill(0);
    for (const target of open) for (const index of target) counts[index] += 1;
    const best = counts.indexOf(Math.max(...counts));
    chosen.push(best);
    for (let i = open.length - 1; i >= 0; i -= 1) if (open[i].has(best)) open.splice(i, 1);
  }
  return chosen.sort((left, right) => left - right);
}

function momentsSource(calm, afterJump) {
  const pairs = afterJump.map(moment => `{ stallAt: ${moment.stallAt}, faultAt: ${moment.faultAt} }`);
  const lines = [];
  for (let i = 0; i < pairs.length; i += 4) lines.push('    ' + pairs.slice(i, i + 4).join(', ') + ',');
  return `// Generated by \`node scripts/derive-dead-air-moments.mjs\`; do not edit by hand. The moments at which a scenario of
// Dead Air's board tries its fault (design section 40): few enough to stay quick, and exact, since for every design
// of the space and every scenario the longest wait over these moments is the longest over a grid of moments a tenth
// of a tick apart, and a wrong suspicion or a missed takeover at any moment of that grid happens at one of these.
//
// - \`calm\`: the tick a calm ship's fault strikes, within one 2-tick cycle of the heartbeat and the commands.
// - \`afterJump\`: just after a jump, the tick the link between the rail computers starts to stall (\`stallAt\`, within
//   one cycle) and the tick the fault strikes (\`faultAt\`), from just before the stall starts to after it ends.
export const MOMENTS = Object.freeze({
  calm: Object.freeze([${calm.map(moment => moment.faultAt).join(', ')}]),
  afterJump: Object.freeze([
${lines.join('\n')}
  ].map(Object.freeze)),
});
`;
}

// ---------------------------------------------------------------- The document's table

const SHORT = { RailA: 'A', RailB: 'B', Reserve: 'reserve' };
const COLUMNS = { 'rail-a': 'rail A', 'rail-b': 'rail B', 'program-stop': 'program', 'watchdog-stop': 'watchdog' };
const cellText = ({ ticks, wrong, missed }) => [ticks, wrong && 'W', missed && 'M'].filter(Boolean).join(' ');

function docTable(rows, moments, { coastTicks, powerLimitW }) {
  const header = ['Primary', 'Spare', 'Watchdog', 'Readiness', 'Timeout', 'W',
    ...KEYS.map(key => `${key.startsWith('calm') ? 'Calm' : 'Jump'}: ${COLUMNS[key.split('/')[1]]}`), `Holds ${coastTicks} ticks and ${powerLimitW} W`];
  const holds = row => row.powerW <= powerLimitW && KEYS.every(key => row.cells[key].ticks <= coastTicks);
  const lines = rows.map(row => {
    const { primary, spare, detector, readiness, timeoutTicks } = row.choices;
    return `| ${[SHORT[primary], SHORT[spare], SHORT[detector], readiness === 'active' ? 'both decide' : 'warm spare', timeoutTicks, row.powerW,
      ...KEYS.map(key => cellText(row.cells[key])), holds(row) ? 'yes' : 'no'].join(' | ')} |`;
  });
  const held = rows.filter(holds).map(row => row.choices);
  const say = moment => `(${moment.stallAt}, ${moment.faultAt})`;
  return [BEGIN, '',
    `The game tries a calm ship's fault at tick ${moments.calm.map(moment => moment.faultAt).join(', tick ')}, and just after a jump each of these ${moments.afterJump.length} pairs of (the stall starts, the fault strikes): ${moments.afterJump.map(say).join(', ')}. Over all ${rows.length} designs and all ${KEYS.length} scenarios, the longest wait at these moments is the longest over the fine grid (${GRID.calm.length} moments per calm scenario, ${GRID.afterJump.length} per scenario just after a jump), and so is whether a wrong suspicion or a missed takeover happened.`, '',
    `Each cell gives the longest wait in ticks over every moment, then \`W\` if a wrong suspicion happened at some moment and \`M\` if a takeover was missed at some moment. *W* is the rail computers' power with no drill. The last column holds every scenario within the fans' coast of ${coastTicks} ticks, at most ${powerLimitW} W; Mara's other limit, nothing more on the reserve computer, is not in it.`, '',
    `${held.length} designs hold: ${held.map(choices => `${SHORT[choices.primary]}, ${SHORT[choices.spare]}, ${SHORT[choices.detector]}, ${choices.readiness === 'active' ? 'both decide' : 'warm spare'}, timeout ${choices.timeoutTicks}`).join('; ')}.`, '',
    `| ${header.join(' | ')} |`, `| ${header.map(() => '---').join(' | ')} |`, ...lines, '', END].join('\n');
}

function writeDoc(table) {
  const doc = readFileSync(DOC_FILE, 'utf8');
  const [before, rest] = doc.split(BEGIN);
  if (rest === undefined) throw new Error(`The design space document has no marker ${BEGIN}`);
  const after = rest.split(END)[1];
  writeFileSync(DOC_FILE, before + table + after);
}

// ---------------------------------------------------------------- Main

if (isMainThread) {
  const check = process.argv.includes('--check');
  const started = Date.now();
  const { designChoices, COAST_TICKS } = await import(new URL('dead-air-board-measure.mjs', EXERCISES));
  const { POWER_LIMIT_W } = await import(new URL('dead-air-board-phases.mjs', EXERCISES));
  const designs = designChoices();
  const swept = await inWorkers(designs, 'sweep');
  const errors = swept.flatMap(row => KEYS.flatMap(key => row.cells[key].filter(run => run.error).map(run => `${JSON.stringify(row.choices)} ${key}: ${run.error}`)));
  if (errors.length) {
    console.error(`${errors.length} runs could not be measured, for example:\n${errors.slice(0, 10).join('\n')}`);
    process.exit(1);
  }
  if (!check) {
    const calm = cover(targetsOf(swept, 'calm'), GRID.calm.length).map(i => GRID.calm[i]);
    const afterJump = cover(targetsOf(swept, 'after-jump'), GRID.afterJump.length).map(i => GRID.afterJump[i]);
    writeFileSync(MOMENTS_FILE, momentsSource(calm, afterJump));
    console.error(`Chose ${calm.length} calm moment(s) and ${afterJump.length} after-jump moment(s).`);
  }
  // The game's own values, in fresh workers that read the moments as written.
  const game = await inWorkers(designs, 'game');
  const differences = [];
  const grid = swept.map(row => ({ ...row, cells: Object.fromEntries(KEYS.map(key => {
    const runs = row.cells[key];
    return [key, { ticks: Math.max(...runs.map(run => run.ticks)), wrong: runs.some(run => run.wrong), missed: runs.some(run => run.missed) }];
  })) }));
  grid.forEach((row, i) => {
    for (const key of KEYS) {
      const [want, got] = [row.cells[key], game[i].cells[key]];
      if (want.ticks !== got.ticks || want.wrong !== got.wrong || want.missed !== got.missed) {
        differences.push(`${JSON.stringify(row.choices)} ${key}: the grid ${cellText(want)}, the game ${cellText(got)}`);
      }
    }
  });
  if (differences.length) {
    console.error(`The game's moments miss ${differences.length} scenario(s):\n${differences.slice(0, 20).join('\n')}`);
    process.exit(1);
  }
  const { MOMENTS } = await import(MOMENTS_FILE.href + '?read=' + Date.now());
  const moments = { calm: MOMENTS.calm.map(faultAt => ({ faultAt })), afterJump: MOMENTS.afterJump };
  if (!check) writeDoc(docTable(grid, moments, { coastTicks: COAST_TICKS, powerLimitW: POWER_LIMIT_W }));
  console.error(`Every design and scenario matches the fine grid (${Math.round((Date.now() - started) / 1000)} s).`);
}
