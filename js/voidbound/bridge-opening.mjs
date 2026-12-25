// After the film the title of the mission stands alone on the bridge, and the
// instruments follow a moment later. voidbound-workspace.css shows either state.
const titleAlone = 1500;
// Then nothing on the bridge comes up again when it is hidden and shown.
const allThere = 1500;
const presses = ['keydown', 'click'];
// After the first clip nothing covers the window until the probe is nearly at the star.
const toSee = 5000;
let timer, whenThere;

function showInstruments() {
  clearTimeout(timer);
  for (const press of presses) document.removeEventListener(press, showInstruments, true);
  document.body.dataset.opening = 'instruments';
  whenThere?.();
  whenThere = undefined;
  timer = setTimeout(() => { document.body.dataset.opening = 'done'; }, allThere);
}

function showTitle() {
  document.body.dataset.opening = 'title';
  timer = setTimeout(showInstruments, titleAlone);
}

/**
 * Whoever ended the film with a press, and not `calmly`, gets everything at once. So does the next press.
 * `arrival` says that something happens outside first. `then` runs as the instruments come up.
 */
export function openBridge(calmly, { arrival = false, then } = {}) {
  whenThere = then;
  if (!calmly) {
    showInstruments();
    clearTimeout(timer);
    delete document.body.dataset.opening;
    return;
  }
  for (const press of presses) document.addEventListener(press, showInstruments, true);
  if (!arrival) return showTitle();
  document.body.dataset.opening = 'arrival';
  timer = setTimeout(showTitle, toSee);
}
