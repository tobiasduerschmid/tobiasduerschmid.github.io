// The collar rides on the shoulders. The cast moves the neck between the
// lining and the folded edge, and the chin shadow above both.
const svg = (tag, attrs, parent) => window.SongKit.svg(tag, attrs, parent);
const shade = 'var(--oc-occlusion)';
const dark = 'var(--oc-cloth-shade)';
const cloth = 'var(--oc-cloth)';
const light = 'var(--oc-cloth-light)';
const rim = 'var(--mars-glint)';
// The light of the scene behind, where the rig names one.
const backlight = 'var(--oc-scene-light, var(--oc-cloth-light))';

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
  seam(front, opening, light, .33, .4, '.15 .42');
  seam(front, 'M68.9 72C68.4 74.1 69.2 77.8 68.5 79.5 M90.9 71.9Q91.6 74.8 91.3 77', rim, .29, .44);
  // Stitching in the cloth's own colour, as on the body below.
  seam(front, 'M69.2 79.3Q70.6 81.1 77.6 83.5 M82.3 83.5Q88.7 81.2 90.9 79', light, .18, .36, '.46 .39');
  // The original slider meets the existing chest tape at its new height.
  const zip = svg('g', {transform:'translate(80 82.2) scale(.86) translate(-80 -72.4)'}, front);
  zip.append(...hardware);
}

function fleece(front, back, {gradient, panel, contact}) {
  const cords = front.querySelectorAll('.oc-eyelet,.oc-eyelet ~ *');
  front.replaceChildren();
  // The hood lies down the back. From the front its rolled rim rises from each
  // shoulder to the nape, with a strip of shaded lining between rim and neck.
  const lining = gradient('lining', [66, 73, 94, 73], [[0, dark], [.2, shade], [.5, shade], [.8, shade], [1, dark]]);
  path(back, 'M61.4 83.9C63 79.6 65.9 75.5 69.6 72.6C73 70.9 87 70.9 90.4 72.6C94.1 75.5 97 79.6 98.6 83.9Q80 89 61.4 83.9Z', lining);
  // Keep a sliver of the inner rib visible as the chin rises.
  path(front, 'M71.6 77.4Q80 82.8 88.4 77.4L88 82.4L80 85.2L72 82.4Z', shade);
  seam(front, 'M72.4 78.5Q80 83.2 87.6 78.5', cloth, .22, .8);
  // Each side of the hood is a soft mass behind the neck, thickest over the collarbone: lit
  // where it rounds over at the top, shaded where it lies on the shoulder. One half has
  // slipped a little lower on the shoulder.
  const left = 'M71.9 71.8C67.4 73 63 76.6 61.2 81.6Q60.8 83.4 62.6 84.5C66 85.9 69.6 85.2 72.5 83.6C71.3 79.8 71.1 75.6 71.9 71.8Z';
  const right = 'M88.1 72.3C92.6 73.4 97 77 98.9 82Q99.3 83.8 97.5 84.9C94.1 86.2 90.5 85.5 87.6 83.8C88.8 80.1 88.9 76 88.1 72.3Z';
  panel(front, left, gradient('left', [64.2, 75.6, 68.6, 85.4], [[0, light], [.3, cloth], [.7, dark], [1, shade]]));
  panel(front, right, gradient('right', [95.8, 76.2, 91.4, 85.6], [[0, light], [.34, cloth], [.72, dark], [1, shade]]));
  // The rim turns over at its top edge, lit from the window behind, and sinks toward the neck.
  path(front, 'M71.9 71.8C67.4 73 63 76.6 61.2 81.6C63.6 77.8 67 75.2 71.5 73.9Z', backlight, .42);
  path(front, 'M88.1 72.3C92.6 73.4 97 77 98.9 82C96.5 78.2 93 75.6 88.5 74.4Z', backlight, .3);
  path(front, 'M71.9 71.8C71.1 75.6 71.3 79.8 72.5 83.6C70.2 80.4 69.5 76 71.9 71.8Z', shade, .42);
  path(front, 'M88.1 72.3C88.9 76 88.8 80.1 87.6 83.8C89.9 80.6 90.5 76.4 88.1 72.3Z', shade, .5);
  // The front edge, the drawcord's channel, is a thick roll that dips round the front of the
  // neck and rises up each side of it, turning back into the hood behind.
  const edge = 'M68.4 76.2C69.6 76.6 70.6 77.2 71.8 78.1C75 80.9 78 81.8 80.2 81.9Q85.6 80.4 88 77.6C89.4 77 90.4 76.6 91.6 76.2' +
    'C92.8 75.8 93.7 76.8 93.3 78C92.6 81.4 88.6 85.2 82.1 87.6Q80 88.8 77.3 87.5C71.4 85.2 67.4 81.4 66.7 78C66.3 76.8 67.2 75.8 68.4 76.2Z';
  // The roll and the hood's sides shade the shoulders and chest they lie on.
  contact(edge + left + right);
  panel(front, edge, gradient('roll', [66, 80, 94, 80], [[0, shade], [.1, dark], [.3, cloth], [.5, cloth], [.72, light], [.88, cloth], [1, dark]]));
  path(front, edge, gradient('pile', [80, 78, 80, 88], [[0, light], [.41, cloth], [.7, dark], [1, shade]]), .36);
  // A soft sheen along the top of the roll, and its stitching in the cloth's own colour.
  seam(front, 'M68.8 77.2Q70.4 77.8 71.7 79.2Q75 82 79.3 83 M82 82.8Q87 80.5 88.1 78.9Q89.6 78 91.2 77.2', light, 1, .12);
  seam(front, 'M67.8 79.2C69.4 82.4 72.6 85 77 86.4Q80 87.4 83.4 86.2C87.6 84.6 90.6 82.2 92.2 79.2', light, .16, .22, '.47 .35');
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
