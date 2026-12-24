/**
 * The ship look of the board (design section 34): the console in blue steel and gold (css/voidbound-ship-look.css), the
 * airflow gauge, the ship's blueprint behind Deployment and the bridge's monitor. Everything here is an addition
 * to the board: with `?look=plain` in the address the board stands without it, and nothing about the look is stored.
 *
 * dressFrame(document) → Promise: the look's styles for the diagram (css/voidbound-diagram.css, voidbound-blueprint.css)
 * in the Studio's frame, applied once it resolves; the board shows the stage only then.
 * mountShipLook({ room, column, stripBox, signalsBox, ctx, bays, onBridge, signal }) → { show({ states, airflow, replaying }), dispose() }
 * `show` hears the ship's signals as the strip does (at rest and at each tick of a replay), with the airflow from 0 to 1.
 */
import { element } from './board-dom.mjs';
import { airflowDial } from './airflow-gauge.mjs';
import { mountBlueprint } from './board-blueprint.mjs';
import { mountBridgeView } from './board-bridge-view.mjs';

/** Whether the address asks for the board without the ship look. */
export const plainLook = (search = location.search) => new URLSearchParams(search).get('look') === 'plain';

const FRAME_STYLES = ['voidbound-diagram.css', 'voidbound-blueprint.css'].map(name => new URL('../../css/' + name, import.meta.url).href);
/**
 * The console is dark in both of the site's themes, and the diagram on it: whatever turns the frame light is undone.
 * Except on paper, which is light: while the print controller (_includes/print-light-controller.html) holds the frame
 * light, this keeps out of its way, or the two would undo each other for ever.
 */
function keepDark(document) {
  const { classList } = document.documentElement;
  const dark = () => { if (!classList.contains('dark-mode') && !classList.contains('print-light-mode')) classList.add('dark-mode'); };
  dark();
  new document.defaultView.MutationObserver(dark).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
}
export function dressFrame(document) {
  keepDark(document);
  return Promise.all(FRAME_STYLES.map(href => new Promise(resolve => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    // A style that does not load leaves the Studio's own look, never an empty stage.
    link.onload = link.onerror = resolve;
    document.head.append(link);
  })));
}

/** The airflow in a word, as the gauge's reading. */
export const airflowWord = airflow => (airflow >= 1 ? 'Full' : airflow > 0 ? 'Falling' : 'None');

export function mountShipLook({ room, column, stripBox, signalsBox, ctx, bays, onBridge, signal }) {
  room.dataset.look = 'ship';
  // The gauge at the strip, where the student watches a run in phase 1; in the top rail the fans' lamp is a small one,
  // so it is in sight in every phase.
  const gauge = airflowDial();
  const reading = element('span', '', 'airflow-reading');
  const panel = element('div', '', 'airflow-gauge');
  const words = element('p', '', 'airflow-words');
  words.append(element('span', 'Airflow', 'airflow-label'), ' ', reading);
  panel.append(gauge.element, words);
  stripBox.prepend(panel);
  const small = airflowDial();
  small.element.classList.add('airflow-dial--small');
  signalsBox.querySelector('[data-signal="fans"]')?.prepend(small.element);
  const blueprint = bays ? mountBlueprint(ctx, bays) : null;
  const bridge = mountBridgeView(column, { signal, onBridge });
  return {
    show({ states, airflow, replaying }) {
      gauge.set(airflow);
      small.set(airflow);
      reading.textContent = airflowWord(airflow);
      blueprint?.update(states);
      bridge.hold(replaying);
    },
    dispose() {
      blueprint?.dispose();
      bridge.dispose();
      panel.remove();
      small.element.remove();
      delete room.dataset.look;
    },
  };
}
