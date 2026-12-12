// The collar rides on the shoulders. The cast moves the neck between the
// lining and the folded edge, and the chin shadow above both.
const svg = (tag, attrs, parent) => window.SongKit.svg(tag, attrs, parent);
const shade = 'var(--oc-occlusion)';
const dark = 'var(--oc-cloth-shade)';
const cloth = 'var(--oc-cloth)';
const light = 'var(--oc-cloth-light)';
const rim = 'var(--mars-glint)';

function path(layer, d, fill, opacity = 1) {
  return svg('path', {d, fill, opacity}, layer);
}

function seam(layer, d, stroke, width, opacity, dash) {
  const line = svg('path', {d, fill:'none', stroke, 'stroke-width':width, 'stroke-linecap':'round', opacity}, layer);
  if (dash) line.setAttribute('stroke-dasharray', dash);
}

function collarPaint(figure, oldEdge) {
  const weave = figure.querySelector('pattern[id$="-weave"]');
  const defs = weave.parentNode;
  function gradient(name, [x1, y1, x2, y2], stops) {
    const id = weave.id + '-' + name;
    const ramp = svg('linearGradient', {id, gradientUnits:'userSpaceOnUse', x1, y1, x2, y2}, defs);
    for (const [offset, color] of stops) svg('stop', {offset, 'stop-color':color}, ramp);
    return 'url(#' + id + ')';
  }
  function panel(layer, d, paint) {
    path(layer, d, paint);
    path(layer, d, 'url(#' + weave.id + ')', .77);
  }
  // Reuse the cast's soft contact shadows. They are clipped to the chest,
  // so the shadow ends at the shoulder even as the arms rise in front.
  function contact(d) {
    for (const edge of figure.querySelectorAll('.oc-contact-shadow path')) {
      if (edge.getAttribute('d') === oldEdge) edge.setAttribute('d', d);
    }
  }
  return {gradient, panel, contact};
}

function flightJacket(front, back, {gradient, panel, contact}) {
  const hardware = [...front.querySelectorAll('.oc-zip-slider,.oc-zip-pull,.oc-zip-hole')];
  front.replaceChildren();
  const lining = gradient('lining', [69, 0, 91, 0], [[0, cloth], [.19, dark], [.34, shade], [.73, shade], [.95, dark], [1, cloth]]);
  path(back, 'M69 72C70 69 75 68 80 68Q90 68 91 72L90 81H70Z', lining);
  seam(back, 'M69.3 71.4Q72 68 80 68.5Q87 68.2 90.6 71.7', cloth, .6, .8);
  seam(back, 'M69.5 71.2Q72 68.5 80 68.5Q87 68.2 90.6 71.7', light, .17, .6);
  // A soft inner shirt bridges the two halves above the zip.
  path(front, 'M72 75Q80 81 88 75L85 82L80 86L74 82Z', dark);
  seam(front, 'M73 76Q80 80.7 87 76', shade, .72, .87);
  seam(front, 'M74 77.2Q80 81 86 77.2', light, .18, .34);

  const left = 'M69 71.5C70.8 69.2 75 75.3 79.7 82.7L79.4 85.5C75.7 83.4 70.5 83 68.4 79.8C68.9 77.1 68.1 73 69 71.5Z';
  const right = 'M90.9 71.7C89.9 70.1 86.8 73.4 84.5 76.7L80.3 82.7L80.6 85.4C84 82.9 89.8 82.1 91.9 79.2C91.1 77.6 91.9 73.4 90.9 71.7Z';
  contact(left + right);
  panel(front, left, gradient('left', [68, 80, 77.5, 75], [[0, dark], [.21, cloth], [.44, light], [.58, cloth], [.91, dark], [1, shade]]));
  panel(front, right, gradient('right', [83, 77, 91.8, 81], [[0, shade], [.38, dark], [.63, cloth], [.83, light], [1, dark]]));
  const depth = gradient('depth', [80, 69, 80, 84], [[0, shade], [.29, dark], [.64, cloth], [.94, dark], [1, shade]]);
  path(front, left + right, depth, .34);
  path(front, 'M69 71.5C71.8 72.6 74.4 73.9 78.9 82.8C75.6 79 73 75 69 71.5Z', shade, .6);
  path(front, 'M91 72C87.7 75 84.7 80 81.3 82.7C83.8 78.9 86.6 73 91 72Z', dark, .73);
  const opening = 'M69.5 71.2C72 70.7 75.2 76.8 80 83C84.4 77 88.1 71.1 90.6 71.6';
  seam(front, opening, shade, 1.02, .93);
  seam(front, opening, light, .33, .65, '.15 .42');
  seam(front, 'M68.9 72C68.4 74.1 69.2 77.8 68.5 79.5 M90.9 71.9Q91.6 74.8 91.3 77', rim, .29, .44);
  seam(front, 'M69.2 79.3Q70.6 81.1 77.6 83.5 M82.3 83.5Q88.7 81.2 90.9 79', light, .18, .7, '.46 .39');
  // The original slider meets the existing chest tape at its new height.
  const zip = svg('g', {transform:'translate(80 82.2) scale(.86) translate(-80 -72.4)'}, front);
  zip.append(...hardware);
}

function fleece(front, back, {gradient, panel, contact}) {
  const cords = front.querySelectorAll('.oc-eyelet,.oc-eyelet ~ *');
  front.replaceChildren();
  const lining = gradient('lining', [63, 73, 97, 73], [[0, cloth], [.27, dark], [.5, shade], [.78, dark], [1, cloth]]);
  path(back, 'M62 83Q63 69 72 67Q88 65 95 72L98 82Q83 89 62 83Z', lining);
  // Keep a sliver of the inner rib visible as the chin rises.
  path(front, 'M71 76.6Q80 82.4 89 76.6L88 82L80 85L72 82Z', shade);
  seam(front, 'M72 77.9Q80 82.9 88 77.9', cloth, .22, .8);
  // One half of the hood has slipped lower on the shoulder. A second
  // compressed fold catches the light just above the drawstring channel.
  const left = 'M79.8 85.7C75.6 83 68.7 80.8 69.8 72.3Q70 68.6 73.5 66C67.5 65.7 61.5 69.5 61.3 74.7C58.7 76.4 59.8 80 58.7 82Q61.3 85.5 66 86Q72.8 86 79.8 85.7Z';
  const right = 'M80 85.7Q89 79 89.2 71Q89 68.2 86.7 66.8C90.2 66.1 94.3 68.3 96.6 72.5Q99 73.4 99.7 78Q102.5 79.1 102 82.6C98.9 85.1 88.5 87.3 80 85.7Z';
  panel(front, left, gradient('left', [60, 74, 73, 81], [[0, dark], [.24, cloth], [.47, light], [.63, cloth], [.8, dark], [1, shade]]));
  panel(front, right, gradient('right', [89, 77, 99.7, 80], [[0, shade], [.19, dark], [.57, cloth], [.79, light], [1, dark]]));
  const valley = gradient('valley', [67, 70, 71, 78], [[0, dark], [.32, cloth], [.64, shade], [1, dark]]);
  path(front, 'M59 81.8C61.5 77.8 66 77.6 69.2 73.7Q65.6 80.2 59 81.8Z', valley, .62);
  path(front, 'M61.3 74.7Q67 72.6 70 68C67.6 72.9 65.2 74.7 61.3 74.7Z', shade, .32);
  path(front, 'M61.3 76.3Q67 74.5 68.3 71.8Q67 75.8 61.3 76.3Z', rim, .23);
  path(front, 'M99.8 78.2Q94.3 77.3 91.6 71.3Q95 75.5 99.8 78.2Z', dark, .61);
  path(front, 'M89.2 74.6Q93 80.8 101.5 81C94 81.8 90.1 79.6 89.2 74.6Z', shade, .36);
  const edge = 'M60.6 81.8C68.7 80.3 69 76 71.8 78.1C75 80.9 78 81.8 80.2 81.9Q85.6 80.4 88 77.6C90 76 91.6 81.4 101 82.4C95.7 86.4 88.3 84.2 82.1 87.6Q80 88.8 77.3 87.5C71.7 85.8 64 86.7 60.6 81.8Z';
  contact(edge);
  panel(front, edge, gradient('roll', [64, 80, 97, 80], [[0, dark], [.14, light], [.3, cloth], [.47, dark], [.55, shade], [.66, cloth], [.8, light], [1, dark]]));
  path(front, edge, gradient('pile', [80, 78, 80, 88], [[0, light], [.41, cloth], [.7, dark], [1, shade]]), .36);
  seam(front, 'M62.1 82.4C67.6 81.8 70.2 77.7 71.7 79.2Q75 82 79.3 83 M82 82.8Q87 80.5 88.1 78.9Q93.1 82.9 99.8 82.6', rim, .29, .39);
  seam(front, 'M63 83Q65 84.4 71 84.7C76 85 77.5 88 81.3 87Q86 84.8 94.8 84.2', rim, .16, .39, '.47 .35');
  svg('g', {transform:'translate(0 2.2)'}, front).append(...cords);
}

export function fitCollar(figure) {
  if (!figure.dataset.interviewCostume) return;
  const edge = figure.querySelector('.oc-hood-band,.oc-collar');
  const neck = figure.querySelector('[data-hero-neck-base]')?.ownerSVGElement;
  if (!edge || !neck) return;
  const front = edge.parentNode;
  const back = svg('g');
  neck.parentNode.before(back);
  const paint = collarPaint(figure, edge.getAttribute('d'));
  if (figure.dataset.interviewCostume === 'casual-hoodie') {
    figure.querySelector('.oc-hood').parentNode.replaceChildren();
    fleece(front, back, paint);
  } else flightJacket(front, back, paint);
}
