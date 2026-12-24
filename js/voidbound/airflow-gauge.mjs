/**
 * An analogue airflow gauge (design section 34): a half dial whose needle stands at a reading from 0 (no air moves) to 1
 * (the fans are driven). Decorative for assistive technology: the reading is in words beside it, wherever it is mounted.
 *
 * airflowDial() → { element, set(reading) }. The look, the needle's short move and its stillness under the still setting
 * are css/voidbound-ship-look.css.
 */
const SVG = 'http://www.w3.org/2000/svg';
/** Degrees the needle turns from no air to full. */
const SWEEP = 150;
const CENTRE = { x: 50, y: 52 };

export const needleAngle = reading => -SWEEP / 2 + SWEEP * Math.min(1, Math.max(0, reading));

function draw(name, attributes) {
  const item = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) item.setAttribute(key, value);
  return item;
}
const onDial = (reading, radius) => {
  const angle = needleAngle(reading) * Math.PI / 180;
  return `${(CENTRE.x + radius * Math.sin(angle)).toFixed(2)} ${(CENTRE.y - radius * Math.cos(angle)).toFixed(2)}`;
};
const arc = (from, to, radius) => `M${onDial(from, radius)} A${radius} ${radius} 0 0 1 ${onDial(to, radius)}`;

export function airflowDial() {
  const svg = draw('svg', { class: 'airflow-dial', viewBox: '0 0 100 66', 'aria-hidden': 'true', focusable: 'false' });
  const needle = draw('path', { class: 'airflow-needle', d: `M${CENTRE.x - 1.6} ${CENTRE.y + 7} L${CENTRE.x - .7} ${CENTRE.y - 35} h1.4 L${CENTRE.x + 1.6} ${CENTRE.y + 7} Z` });
  const marks = Array.from({ length: 11 }, (_, index) => `M${onDial(index / 10, index % 5 ? 36 : 33)} L${onDial(index / 10, 40)}`).join(' ');
  svg.append(
    draw('path', { class: 'airflow-case', d: 'M3 60 V48 A47 47 0 0 1 97 48 V60 Q97 65 92 65 H8 Q3 65 3 60 Z' }),
    draw('path', { class: 'airflow-face', d: 'M8 57 V48 A42 42 0 0 1 92 48 V57 Q92 60 89 60 H11 Q8 60 8 57 Z' }),
    draw('path', { class: 'airflow-zone airflow-zone--none', d: arc(0, .1, 30) }),
    draw('path', { class: 'airflow-zone airflow-zone--falling', d: arc(.12, .88, 30) }),
    draw('path', { class: 'airflow-zone airflow-zone--full', d: arc(.9, 1, 30) }),
    draw('path', { class: 'airflow-marks', d: marks }),
    needle,
    draw('circle', { class: 'airflow-pivot', cx: CENTRE.x, cy: CENTRE.y, r: 5 }),
    draw('path', { class: 'airflow-glass', d: 'M12 46 A38 38 0 0 1 60 11 Q30 20 24 48 Z' }),
  );
  return { element: svg, set(reading) { needle.style.setProperty('--needle', needleAngle(reading) + 'deg'); } };
}
