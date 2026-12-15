// Local paint servers for one cast member, reusable across costumes.
const svg = (tag, attributes, parent) => window.SongKit.svg(tag, attributes, parent);
let serial = 0;

export function castPaint(figure) {
  const defs = svg('defs', {}, figure);
  const prefix = 'oc-material-' + ++serial + '-';
  const taken = new Set();
  // Every gradient, pattern, mask or shared group of this cast member takes its id from here.
  // A name used again gets an id of its own: a url never paints with another part's paint.
  function id(name) {
    let unique = prefix + name;
    for (let n = 2; taken.has(unique); n++) unique = prefix + name + '-' + n;
    taken.add(unique);
    return unique;
  }
  function gradient(kind, name, geometry, stops) {
    const key = id(name);
    const ramp = svg(kind, { id: key, ...geometry }, defs);
    for (const [offset, color, opacity = 1] of stops) {
      svg('stop', { offset, 'stop-color': color, 'stop-opacity': opacity }, ramp);
    }
    return 'url(#' + key + ')';
  }
  const halo = (name, color) => gradient('radialGradient', name, {}, [
    [0, color, .9], [.46, color, .42], [1, color, 0],
  ]);
  return { defs, prefix, id, gradient, halo };
}
