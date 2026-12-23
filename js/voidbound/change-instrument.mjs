// The change instrument: the crew's module list in its three layers, with what one change request does to each
// module, stepped through one row at a time; a Pause control that stops the stepping and shows every mark; one
// sentence, announced once per change; a table of every module against each change shown so far; and what it
// assumes. Every mark has a word beside it, never colour alone. With reduced motion every mark shows at once.
import { LAYERS, MARK_WORDS } from './change-readout.mjs';

const STEP_MS = 450;

/** What the instrument assumes, shown in its disclosure. */
export const ASSUMPTIONS = [
  'The module list is the crew’s. A module counts as edited when what it uses, its settings or its public contract changes.',
  'A changed public contract counts once more, and every module that reads a format whose shape changed counts one.',
  'Added modules and added formats are listed, not counted: they are new code, not changes to finished code.',
  'Each count starts from the same design without the heat stream. Moving today’s pipeline to another style is a one-time cost these counts leave out.',
  'A new optical camera comes with its own driver; what has to change is whatever reads its raw format.',
  'The replay is one Architecture Studio run of last night’s optical frames: one frame every 10 ms for 100 ms.',
];

const SYMBOLS = { added: '+', edited: '±', contract: '!', reader: '±', same: '·' };

const TEMPLATE = `
  <h4 class="change-instrument-title">Change count</h4>
  <p class="change-request" data-change-title></p>
  <p class="change-caption">The crew’s module list, layer by layer. A module may use modules on its own layer or the layer just below it; a use that reaches further down breaks a module rule.</p>
  <div class="change-controls">
    <button type="button" class="change-pause" aria-pressed="false" data-change-pause>Pause</button>
  </div>
  <div class="change-layers" aria-hidden="true" data-change-layers></div>
  <ul class="change-legend" aria-hidden="true">
    ${Object.entries(MARK_WORDS).map(([mark, word]) => `<li><span class="change-mark change-mark--${mark}">${SYMBOLS[mark]}</span> ${word}</li>`).join('')}
  </ul>
  <ul class="change-rules" data-change-rules></ul>
  <p class="change-live" data-change-live></p>
  <p class="change-sentence" role="status"></p>
  <details class="change-table">
    <summary>Every module against each change</summary>
    <table>
      <caption>What each change request shown so far does to every module of this design</caption>
      <thead data-change-head></thead>
      <tbody data-change-body></tbody>
    </table>
  </details>
  <details class="change-assumptions">
    <summary>What this assumes</summary>
    ${ASSUMPTIONS.map(sentence => `<p>${sentence}</p>`).join('')}
  </details>`;

const escape = text => String(text).replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]);
const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true;

function layerMarkup(rows) {
  return LAYERS.map(({ layer, label }) => {
    const items = rows.filter(row => row.layer === layer).map(row => `
      <li class="change-row change-row--${row.mark}" data-change-row>
        <span class="change-module">${escape(row.module)}</span>
        <span class="change-mark change-mark--${row.mark}">${SYMBOLS[row.mark]}</span>
        <span class="change-word">${escape(row.word)}</span>
        ${row.why ? `<span class="change-why">${escape(row.why)}</span>` : ''}
      </li>`).join('');
    return `<section class="change-layer"><h5>${escape(label)}</h5><ol>${items}</ol></section>`;
  }).join('');
}

/** Renders the instrument into `container`. `show` announces a changed sentence; `replay` steps and announces again. */
export function mountChangeInstrument(container) {
  container.innerHTML = TEMPLATE;
  const title = container.querySelector('[data-change-title]');
  const layers = container.querySelector('[data-change-layers]');
  const rules = container.querySelector('[data-change-rules]');
  const live = container.querySelector('[data-change-live]');
  const status = container.querySelector('[role="status"]');
  const pause = container.querySelector('[data-change-pause]');
  const head = container.querySelector('[data-change-head]');
  const body = container.querySelector('[data-change-body]');
  // Each change shown for the current module list, by its title, for the table.
  let seen = new Map();
  let moduleList = '';
  let announced = null;
  let timer = null;
  let paused = false;

  const rowsShown = () => [...layers.querySelectorAll('[data-change-row]')];

  function stop() {
    clearTimeout(timer);
    timer = null;
  }

  function revealAll() {
    stop();
    for (const row of rowsShown()) row.classList.add('is-shown');
  }

  // One row after another, from the top layer down the list; paused or with reduced motion, all at once.
  function step() {
    stop();
    const rows = rowsShown();
    if (paused || reducedMotion()) return revealAll();
    let index = 0;
    const next = () => {
      rows[index]?.classList.add('is-shown');
      index += 1;
      if (index < rows.length) timer = setTimeout(next, STEP_MS);
      else timer = null;
    };
    next();
  }

  function drawTable() {
    const changes = [...seen.entries()];
    const modules = changes[0]?.[1].rows.map(row => row.module) ?? [];
    head.innerHTML = `<tr><th scope="col">Module</th>${changes.map(([name]) => `<th scope="col">${escape(name)}</th>`).join('')}</tr>`;
    body.innerHTML = modules.map(module => `<tr><th scope="row">${escape(module)}</th>${changes.map(([, readout]) => {
      const row = readout.rows.find(item => item.module === module);
      return `<td>${escape(row ? row.word + (row.why ? ': ' + row.why : '') : 'not on the list')}</td>`;
    }).join('')}</tr>`).join('');
  }

  function draw(readout) {
    const list = readout.rows.map(row => row.module).sort().join();
    if (list !== moduleList) {
      moduleList = list;
      seen = new Map();
    }
    seen.set(readout.title, readout);
    title.textContent = readout.title;
    layers.innerHTML = layerMarkup(readout.rows);
    rules.replaceChildren(...readout.rules.map(rule => {
      const item = document.createElement('li');
      item.textContent = 'Module rule broken: ' + rule + '.';
      return item;
    }));
    rules.hidden = !readout.rules.length;
    live.textContent = readout.live;
    live.hidden = !readout.live;
    drawTable();
    step();
  }

  pause.addEventListener('click', () => {
    paused = !paused;
    pause.setAttribute('aria-pressed', String(paused));
    if (paused) revealAll();
    else step();
  });

  return {
    show(readout) {
      draw(readout);
      if (readout.sentence === announced) return;
      announced = readout.sentence;
      status.textContent = readout.sentence;
    },
    replay(readout) {
      draw(readout);
      // Emptying the region first lets a screen reader announce an unchanged sentence again.
      status.textContent = '';
      announced = readout.sentence;
      status.textContent = readout.sentence;
    },
  };
}
