// Local paint servers for one cast member, reusable across costumes.
const svg = (tag, attributes, parent) => window.SongKit.svg(tag, attributes, parent);
let serial = 0;

export function castPaint(figure) {
  const defs = svg('defs', {}, figure);
  const prefix = 'oc-material-' + ++serial + '-';
  function gradient(kind, name, geometry, stops) {
    const id = prefix + name;
    const ramp = svg(kind, { id, ...geometry }, defs);
    for (const [offset, color, opacity = 1] of stops) {
      svg('stop', { offset, 'stop-color': color, 'stop-opacity': opacity }, ramp);
    }
    return 'url(#' + id + ')';
  }
  const halo = (name, color) => gradient('radialGradient', name, {}, [
    [0, color, .9], [.46, color, .42], [1, color, 0],
  ]);
  return { defs, prefix, gradient, halo };
}
