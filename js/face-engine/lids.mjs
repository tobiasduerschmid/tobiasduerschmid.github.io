// An upper eyelid as a surface of its own. The lid is a stiff shell that turns
// about the axis through the two corners of the eye while it slides over the
// eyeball. Its edge keeps its shape and comes to lie on the lower lid in one
// arc, its lashes turn with it, and the skin that was folded away behind it
// comes out. Nothing stretches, so the brow has no part in a blink.
//
// Points are in the camera space of a portrait: pixels, x to the right, y
// down, z towards the viewer. The portrait shows the lid open. Angles are
// radians about the axis, from straight ahead (0) upwards.

const add = (a,b,k = 1) => a.map((v,i) => v+k*b[i]);
const dot = (a,b) => a.reduce((sum,v,i) => sum+v*b[i],0);
const unit = a => { const size = Math.hypot(...a) || 1; return a.map(v => v/size); };
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const mix = (a,b,t) => a+(b-a)*t;
const smooth = t => { const u = Math.max(0,Math.min(1,t)); return u*u*(3-2*u); };

// Outside the stiff plate of the lid the skin leaves the eyeball and climbs
// towards the brow.
const plate = .62, climb = 1.1, rise = .42;
const swell = angle => 1+rise*smooth((angle-plate)/climb);
// By this share of the width of the eye the lid reaches on behind its fold and
// beyond both corners, so that no gap opens there while it turns.
const spare = .06;

// `axis` points so that a positive turn lifts the lid, whichever corner of
// the eye lies on the left.
function frameOf({ inner,outer,forward }) {
  const across = add(outer,inner,-1), line = unit(across);
  const ahead = unit(add(forward,line,-dot(forward,line)));
  const axis = cross(line,ahead)[1] < 0 ? line : line.map(v => -v);
  return { inner, across, axis, ahead, up:cross(axis,ahead) };
}

const direction = ({ ahead,up },angle) => add(ahead.map(v => v*Math.cos(angle)),up,Math.sin(angle));

// Even steps along a traced line, corner to corner.
function resample(line, count) {
  const lengths = [0];
  for (let i = 1; i < line.length; i++)
    lengths.push(lengths[i-1]+Math.hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1]));
  let i = 1;
  return Array.from({ length:count+1 },(_,k) => {
    const at = lengths.at(-1)*k/count;
    while (i < line.length-1 && lengths[i] < at) i++;
    const t = (at-lengths[i-1])/(lengths[i]-lengths[i-1]);
    return line[i].map((v,j) => mix(line[i-1][j],v,t));
  });
}

// A line traced by hand has small corners. The edge of a lid has none.
function fair(line) {
  let points = resample(line,64);
  for (let pass = 0; pass < 24; pass++)
    points = points.map((p,i) => points[i-1] && points[i+1]
      ? p.map((v,k) => .5*v+.25*(points[i-1][k]+points[i+1][k])) : p);
  return points;
}

// The edge of a lid lies in a plane through the axis. Where a traced point
// sits in that plane: how far along the axis, how far away from it.
function inPlane(frame, [x,y], angle) {
  const [ox,oy] = direction(frame,angle), { inner:[ix,iy],across:[ax,ay] } = frame;
  const scale = 1/(ax*oy-ay*ox), dx = x-ix, dy = y-iy;
  return { along:(dx*oy-dy*ox)*scale, reach:Math.max(0,(ax*dy-ay*dx)*scale) };
}

function pointAt({ inner,across,...frame }, { along,reach }, angle) {
  return add(add(inner,across,along),direction(frame,angle),reach);
}

// Binds a lid to a portrait. `roots` is the outer edge of its rim, where the
// lashes grow, `wet` the inner edge on the eyeball, and `fold` the lower
// border of the skin that hangs over the lid. Each is traced from the inner
// to the outer corner, `columns` pieces long. `open`, `wetAngle` and
// `foldAngle` say how high they stand in the portrait.
export function bindLid({ inner,outer,forward,open,wetAngle,foldAngle,roots,wet,fold }, columns) {
  const frame = frameOf({ inner,outer,forward });
  const trace = (line,angle) => resample(fair(line),columns).map(point => inPlane(frame,point,angle));
  return { frame, open, wetAngle, foldAngle,
    roots:trace(roots,open), wet:trace(wet,wetAngle), fold:trace(fold,foldAngle) };
}

// The place of a point of the open lid after the lid has turned.
export function turned({ frame:{ inner,axis } }, point, angle) {
  const d = add(point,inner,-1), c = Math.cos(angle), s = Math.sin(angle);
  const spun = cross(axis,d), rest = dot(axis,d)*(1-c);
  return inner.map((v,k) => v+d[k]*c+spun[k]*s+axis[k]*rest);
}

// The outside of the lid, `above` radians behind its lash line. The part up
// to the fold shows in the portrait. The rest was folded away behind it.
function outside({ frame,open,foldAngle,roots,fold }, k, above) {
  const shown = foldAngle-open, t = Math.min(1,above/shown);
  const along = mix(roots[k].along,fold[k].along,t), reach = mix(roots[k].reach,fold[k].reach,t);
  const margin = spare*Math.hypot(...frame.across)*smooth((above-shown)/.16);
  return pointAt(frame,{ along, reach:reach*swell(above)+margin },open+above);
}

// A grid from the eyeball over the rim and up the outside of the lid, with
// a row per entry of `rows`: -1 is the wet edge, 0 the lash line, and more is
// an angle behind it. `shown` is 1 at the fold, so whatever is larger was
// never in the portrait.
export function lidShell(lid, rows) {
  const { frame,roots,wet,wetAngle,open,foldAngle } = lid;
  const columns = roots.map((_,k) => {
    const root = outside(lid,k,0), brink = pointAt(frame,wet[k],wetAngle);
    return rows.map(row => row < 0 ? add(root,add(brink,root,-1),-row) : outside(lid,k,row));
  });
  const beyond = (column,way) => column.map(point => add(point,frame.across,way*spare));
  const points = [beyond(columns[0],-1),...columns,beyond(columns.at(-1),1)];
  const first = rows.findIndex(row => row >= 0);
  const clamp = (i,low,high) => Math.max(low,Math.min(high,i));
  function normal(k,j) {
    const row = Math.max(first,j), column = i => points[clamp(i,0,points.length-1)];
    const along = add(column(k+1)[row],column(k-1)[row],-1);
    const upwards = add(points[k][clamp(row+1,first,rows.length-1)],points[k][clamp(row-1,first,rows.length-1)],-1);
    const n = unit(cross(along,upwards));
    return dot(n,frame.ahead) < 0 && row === first ? n.map(v => -v) : n;
  }
  return points.map((column,k) => column.map((point,j) => ({
    point, normal:normal(k,j), shown:rows[j] < 0 ? rows[j] : rows[j]/(foldAngle-open),
  })));
}

// A place on the lash line, from 0 at the inner to 1 at the outer corner.
export function lashRoot({ frame,roots,open }, at) {
  const k = Math.min(roots.length-2,Math.floor(at*(roots.length-1))), t = at*(roots.length-1)-k;
  const [a,b] = [roots[k],roots[k+1]];
  return pointAt(frame,{ along:mix(a.along,b.along,t), reach:mix(a.reach,b.reach,t) },open);
}

// One lash of the open lid as a chain of points. `tip` is where it ends as
// seen from its root, with the depth that a portrait does not show. A lash
// leaves the lid a little downwards and curls up.
const sag = .06;
export function growLash(lid, { at,tip }, joints) {
  const root = lashRoot(lid,at), chord = unit(tip), length = Math.hypot(...tip);
  const down = lid.frame.up.map(v => -v), bow = unit(add(down,chord,-dot(down,chord)));
  return Array.from({ length:joints+1 },(_,j) => {
    const t = j/joints;
    return add(add(root,tip,t),bow,length*sag*4*t*(1-t));
  });
}
