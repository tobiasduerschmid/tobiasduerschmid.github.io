// After the film the title of the mission stands alone on the bridge, and the
// instruments follow a moment later. voidbound-workspace.css shows either state.
const titleAlone = 1500;
// Then nothing on the bridge comes up again when it is hidden and shown.
const allThere = 1500;
const presses = ['keydown', 'click'];
let timer;

function showInstruments() {
  clearTimeout(timer);
  for (const press of presses) document.removeEventListener(press, showInstruments, true);
  document.body.dataset.opening = 'instruments';
  timer = setTimeout(() => { document.body.dataset.opening = 'done'; }, allThere);
}

/** Whoever ended the film with a press, and not `calmly`, gets everything at once. So does the next press. */
export function openBridge(calmly) {
  if (!calmly) {
    showInstruments();
    clearTimeout(timer);
    delete document.body.dataset.opening;
    return;
  }
  document.body.dataset.opening = 'title';
  for (const press of presses) document.addEventListener(press, showInstruments, true);
  timer = setTimeout(showInstruments, titleAlone);
}
