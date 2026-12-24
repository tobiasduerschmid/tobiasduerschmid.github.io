/**
 * How fast Kite speaks: one of five speeds, chosen beside his voice switch and kept with it in the guide record
 * (`voiceSpeed`, saved with the voyage in `stargazer-voyage`). The speed is his alone: the crew and the opening film
 * keep their own pace. Playing it is kite-voice.mjs `setSpeed`.
 *
 * kiteSpeedOf(record) → the saved speed, or 1 when there is none or it is not one of KITE_SPEEDS
 * withKiteSpeed(record, speed) → a copy of `record` with `speed`; throws for a speed not offered
 * kiteSpeedControl(document, { id, value, onChange(speed), className }) → a span holding the label "Kite’s speed" (its
 *   first word for screen readers only) and its select
 */
export const KITE_SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const NORMAL = 1;

export const kiteSpeedOf = record => (KITE_SPEEDS.includes(record?.voiceSpeed) ? record.voiceSpeed : NORMAL);

export function withKiteSpeed(record, speed) {
  if (!KITE_SPEEDS.includes(speed)) throw new Error('Kite has no speed ' + String(speed));
  return { ...record, voiceSpeed: speed };
}

export function kiteSpeedControl(document, { id, value, onChange, className }) {
  const label = document.createElement('label');
  label.htmlFor = id;
  // Beside "Kite’s voice" the label reads "Speed"; a screen reader hears whose.
  const whose = document.createElement('span');
  whose.className = 'sr-only';
  whose.textContent = 'Kite’s ';
  label.append(whose, 'Speed');
  const select = document.createElement('select');
  select.id = id;
  for (const speed of KITE_SPEEDS) select.add(new Option(speed + '×', String(speed), false, speed === value));
  select.addEventListener('change', () => onChange(Number(select.value)));
  const control = document.createElement('span');
  control.className = className;
  control.append(label, select);
  return control;
}
