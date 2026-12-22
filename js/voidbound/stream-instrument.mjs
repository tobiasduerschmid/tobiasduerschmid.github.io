// The stream instrument: Keep Watching the Star's timeline of one run. Two rows of 30 bars, one bar per 200 ms of
// readings from second 0 to 6: how old guidance's oldest reading in that window was, and how late the archive stored
// its latest. Each row draws its limit as a labelled line. A sweep steps through the windows once after each run,
// naming the window it is on; Pause stops it and shows every bar, and with reduced motion there is no sweep. The
// sentence is the text alternative, announced at most once per change; the windows also come as a table.
// `mountStreamInstrument` touches the page only when called.

const SCALE_MS = 5000;
const ARCHIVE_LIMIT_MS = 5000;
const SWEEP_MS = 120;
// A square-root scale, so that 10 ms and 2,000 ms both show: the bar's share of the row's height.
const share = ms => Math.min(1, Math.sqrt(Math.max(0, ms) / SCALE_MS));
const msText = ms => (ms === null ? 'nothing arrived' : ms.toLocaleString('en-US') + ' ms');
const windowText = atMs => `${(atMs / 1000).toFixed(1)} to ${((atMs + 200) / 1000).toFixed(1)} s`;

/** The sweep's words for the window it is on: a bar of each row. */
export const nowText = (guidance, archive) => `Window ${windowText(guidance.atMs)}: guidance ${msText(guidance.ageMs)} old, archive ${msText(archive.delayMs)} late.`;

/** What the instrument assumes, shown in its disclosure. */
export const ASSUMPTIONS = [
  'The collector takes a reading every 50 ms, 20 a second, from second 0 to second 6.',
  'The archive’s stall is a recalibration job that holds it for two seconds from second 1; readings wait for it. The four-second stall holds it for four.',
  'Each bar is one window of 200 ms of readings: the oldest a reading in it was when guidance used it, or the latest the archive stored one.',
  'The longest gap between guidance’s updates is shown as at most 50 ms plus the worst age minus the best age, because the Studio does not report the gap itself yet.',
];

/** The instrument's fixed words, in the order the student reads them. */
export const WORDS = Object.freeze({
  title: 'Stream instrument',
  age: 'Guidance’s oldest reading',
  gap: 'Longest gap between updates',
  delay: 'The archive’s latest reading',
  lost: 'Readings the archive lost',
  pause: 'Pause the sweep',
  play: 'Play the sweep',
  guidanceRow: 'Guidance: how old each window’s oldest reading was',
  guidanceLimit: '200 ms limit',
  archiveRow: 'Archive: how late each window’s latest reading was stored',
  archiveLimit: '5 s limit',
  table: 'The run window by window',
  tableCaption: 'Each window of 200 ms: how old guidance’s oldest reading was, and how late the archive stored its latest',
  window: 'Window',
  guidance: 'Guidance',
  archive: 'Archive',
  assumptions: 'What this assumes',
});

const TEMPLATE = `
  <h4 class="stream-title">${WORDS.title}</h4>
  <p class="stream-sentence" role="status"></p>
  <dl class="stream-numbers">
    <div><dt>${WORDS.age}</dt><dd data-stream="age"></dd></div>
    <div><dt>${WORDS.gap}</dt><dd data-stream="gap"></dd></div>
    <div><dt>${WORDS.delay}</dt><dd data-stream="delay"></dd></div>
    <div><dt>${WORDS.lost}</dt><dd data-stream="lost"></dd></div>
  </dl>
  <p class="stream-style" data-stream="style"></p>
  <div class="stream-controls">
    <button type="button" class="stream-pause" aria-pressed="false">${WORDS.pause}</button>
    <p class="stream-now" data-stream="now"></p>
  </div>
  <div class="stream-chart" aria-hidden="true">
    <p class="stream-row-label">${WORDS.guidanceRow}</p>
    <div class="stream-row stream-row--guidance"><span class="stream-limit" data-stream="guidance-limit"><span>${WORDS.guidanceLimit}</span></span><ol data-stream="guidance"></ol></div>
    <p class="stream-row-label">${WORDS.archiveRow}</p>
    <div class="stream-row stream-row--archive"><span class="stream-limit" data-stream="archive-limit"><span>${WORDS.archiveLimit}</span></span><ol data-stream="archive"></ol></div>
    <p class="stream-axis"><span>0 s</span><span>3 s</span><span>6 s</span></p>
  </div>
  <details class="stream-table">
    <summary>${WORDS.table}</summary>
    <table>
      <caption>${WORDS.tableCaption}</caption>
      <thead><tr><th scope="col">${WORDS.window}</th><th scope="col">${WORDS.guidance}</th><th scope="col">${WORDS.archive}</th></tr></thead>
      <tbody data-stream="table"></tbody>
    </table>
  </details>
  <details class="stream-assumptions">
    <summary>${WORDS.assumptions}</summary>
    ${ASSUMPTIONS.map(sentence => `<p>${sentence}</p>`).join('')}
  </details>`;

function bar(value, limit) {
  const item = document.createElement('li');
  item.className = 'stream-bar' + (value === null ? ' is-lost' : value > limit ? ' is-over' : '');
  item.style.setProperty('--stream-bar', String(value === null ? 1 : share(value)));
  return item;
}

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('still');

/** Renders the instrument into `container`. `show` announces a changed sentence; `replay` announces it again. */
export function mountStreamInstrument(container) {
  container.innerHTML = TEMPLATE;
  container.classList.add('stream-instrument');
  const part = name => container.querySelector(`[data-stream="${name}"]`);
  const status = container.querySelector('[role="status"]');
  const pause = container.querySelector('.stream-pause');
  part('guidance-limit').style.setProperty('--stream-limit', String(share(200)));
  part('archive-limit').style.setProperty('--stream-limit', String(share(ARCHIVE_LIMIT_MS)));
  let announced = null;
  let rows = null;
  let timer = null;
  let index = 0;
  let paused = false;

  function mark(at) {
    for (const list of [part('guidance'), part('archive')]) {
      [...list.children].forEach((item, position) => item.classList.toggle('is-now', position === at));
    }
    part('now').textContent = at === null ? '' : nowText(rows.guidance[at], rows.archive[at]);
  }

  function stop() {
    clearInterval(timer);
    timer = null;
    if (rows) mark(null);
  }

  function sweep() {
    stop();
    if (paused || reducedMotion() || !rows) return;
    index = 0;
    mark(index);
    timer = setInterval(() => {
      index += 1;
      if (index >= rows.guidance.length) return stop();
      mark(index);
    }, SWEEP_MS);
  }

  pause.addEventListener('click', () => {
    paused = !paused;
    pause.setAttribute('aria-pressed', String(paused));
    pause.textContent = paused ? WORDS.play : WORDS.pause;
    if (paused) stop();
    else sweep();
  });

  function draw(readout) {
    rows = readout.rows;
    part('guidance').replaceChildren(...rows.guidance.map(item => bar(item.ageMs, readout.limitMs)));
    part('archive').replaceChildren(...rows.archive.map(item => bar(item.delayMs, ARCHIVE_LIMIT_MS)));
    part('table').innerHTML = rows.guidance.map((item, position) =>
      `<tr><th scope="row">${windowText(item.atMs)}</th><td>${msText(item.ageMs)} old</td><td>${msText(rows.archive[position].delayMs)} late</td></tr>`).join('');
    part('age').textContent = readout.numbers.age;
    part('gap').textContent = readout.numbers.gap;
    part('delay').textContent = readout.numbers.delay;
    part('lost').textContent = readout.numbers.lost;
    part('style').textContent = readout.style ?? '';
    part('style').hidden = !readout.style;
    sweep();
  }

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
