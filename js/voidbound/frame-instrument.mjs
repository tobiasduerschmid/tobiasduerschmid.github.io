// The frame instrument: one docking frame on a ten-tick ruler, one bar per job from the tick it started to the tick
// it finished, its deadline marked and written beside it, and a sweep that plays the frame tick by tick. Pause stops
// the sweep and shows the whole frame; with reduced motion the frame is shown whole at once. The readout's sentence
// is the text alternative, announced at most once per change; the table holds every number. Nothing flashes.
import { FRAME_ASSUMPTIONS } from './frame-readout.mjs';

const STEP_MS = 350;
const STYLESHEET = new URL('../../css/voidbound-frame-instrument.css', import.meta.url).href;

// The stylesheet comes with the instrument until the page links it itself.
function linkStylesheet(document) {
  if ([...document.querySelectorAll('link[rel="stylesheet"]')].some(link => link.href.endsWith('/css/voidbound-frame-instrument.css'))) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = STYLESHEET;
  document.head.append(link);
}

/** The instrument's fixed words, also read by Last Light's ledger walk. */
export const FRAME_WORDS = Object.freeze({
  title: 'Frame instrument', late: 'Late in this frame', answer: 'Docking knows pod air acted', pause: 'Pause',
  shown: 'Frame shown in full.', playing: tick => `Playing the frame: tick ${tick}.`, table: 'The frame job by job',
  caption: 'Each job in the order the processor took it: how it ran, when it started and finished, and its deadline',
  headings: ['Job', 'Ran', 'Started', 'Finished', 'Due', 'On time'], assumptions: 'What this assumes',
});

const TEMPLATE = `
  <h4 class="frame-instrument-title">${FRAME_WORDS.title}</h4>
  <dl class="frame-numbers">
    <div><dt>${FRAME_WORDS.late}</dt><dd data-frame-late></dd></div>
    <div><dt>${FRAME_WORDS.answer}</dt><dd data-frame-answer></dd></div>
  </dl>
  <div class="frame-controls">
    <button type="button" class="frame-pause" aria-pressed="false" data-frame-pause>${FRAME_WORDS.pause}</button>
    <p class="frame-now" data-frame-now></p>
  </div>
  <div class="frame-chart" aria-hidden="true">
    <ol class="frame-ruler" data-frame-ruler></ol>
    <ul class="frame-bars" data-frame-bars></ul>
  </div>
  <p class="frame-sentence" role="status"></p>
  <details class="frame-table">
    <summary>${FRAME_WORDS.table}</summary>
    <table>
      <caption>${FRAME_WORDS.caption}</caption>
      <thead><tr>${FRAME_WORDS.headings.map(heading => `<th scope="col">${heading}</th>`).join('')}</tr></thead>
      <tbody data-frame-table></tbody>
    </table>
  </details>
  <details class="frame-assumptions">
    <summary>${FRAME_WORDS.assumptions}</summary>
    ${FRAME_ASSUMPTIONS.map(sentence => `<p>${sentence}</p>`).join('')}
  </details>`;

const element = (document, tag, text = '', className = '') => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
};

/** Renders the instrument into `container`. `show` announces a changed sentence; `replay` plays the frame again. */
export function mountFrameInstrument(container) {
  const document = container.ownerDocument;
  linkStylesheet(document);
  container.innerHTML = TEMPLATE;
  const late = container.querySelector('[data-frame-late]');
  const answer = container.querySelector('[data-frame-answer]');
  const ruler = container.querySelector('[data-frame-ruler]');
  const barList = container.querySelector('[data-frame-bars]');
  const table = container.querySelector('[data-frame-table]');
  const status = container.querySelector('[role="status"]');
  const pause = container.querySelector('[data-frame-pause]');
  const nowLine = container.querySelector('[data-frame-now]');
  const reduced = document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)');
  let announced = null;
  let current = null;
  let span = 0;
  let now = 0;
  let timer = null;
  let paused = false;

  function stop() {
    if (timer !== null) document.defaultView.clearInterval(timer);
    timer = null;
  }

  // The bars as far as the sweep has reached; the whole frame when it is done or paused.
  function drawSweep() {
    for (const item of barList.children) {
      const shown = Math.max(0, Math.min(Number(item.dataset.to), now) - Number(item.dataset.from));
      item.querySelector('.frame-bar').style.setProperty('--shown', String(shown));
    }
    nowLine.textContent = now >= span ? FRAME_WORDS.shown : FRAME_WORDS.playing(now);
  }

  function finish() {
    stop();
    now = span;
    drawSweep();
  }

  function play() {
    stop();
    if (paused || reduced?.matches) return finish();
    now = 0;
    drawSweep();
    timer = document.defaultView.setInterval(() => {
      now += 1;
      if (now >= span) finish();
      else drawSweep();
    }, STEP_MS);
  }

  function draw(readout) {
    current = readout;
    span = Math.max(readout.limit, ...readout.bars.map(bar => bar.to)) + 1;
    container.style.setProperty('--frame-span', String(span));
    late.textContent = readout.late;
    answer.textContent = readout.answer;
    ruler.replaceChildren(...Array.from({ length: span }, (_, tick) => {
      const mark = element(document, 'li', String(tick), 'frame-tick' + (tick === readout.limit ? ' is-frame-end' : ''));
      mark.style.setProperty('--at', String(tick));
      return mark;
    }));
    barList.replaceChildren(...readout.bars.map(bar => {
      const item = element(document, 'li', '', 'frame-row' + (bar.late ? ' is-late' : ''));
      item.dataset.from = String(bar.from);
      item.dataset.to = String(bar.to);
      const label = element(document, 'span', `${bar.name}, ${bar.ran}: ticks ${bar.from} to ${bar.to}, due ${bar.due}${bar.late ? ', late' : ''}`, 'frame-label');
      const lane = element(document, 'span', '', 'frame-lane');
      const fill = element(document, 'span', '', 'frame-bar');
      fill.style.setProperty('--from', String(bar.from));
      fill.style.setProperty('--length', String(bar.to - bar.from));
      // The deadline is a line on the lane; its number is in the row's label, so no text sits on a bar.
      const deadline = element(document, 'span', '', 'frame-due');
      deadline.style.setProperty('--at', String(bar.due));
      lane.append(fill, deadline);
      item.append(label, lane);
      return item;
    }));
    table.replaceChildren(...readout.bars.map(bar => {
      const row = element(document, 'tr');
      row.append(element(document, 'th', bar.name), ...[bar.ran, 'tick ' + bar.from, 'tick ' + bar.to, 'tick ' + bar.due, bar.late ? 'No, late' : 'Yes']
        .map(text => element(document, 'td', text)));
      row.firstChild.scope = 'row';
      return row;
    }));
    play();
  }

  pause.addEventListener('click', () => {
    paused = !paused;
    pause.setAttribute('aria-pressed', String(paused));
    if (paused) finish();
    else if (current) play();
  });

  return {
    show(readout) {
      if (JSON.stringify(readout) !== JSON.stringify(current)) draw(readout);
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
