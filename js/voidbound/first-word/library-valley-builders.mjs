import { clipping, head } from './library-valley-light.mjs';
import { fromParts } from './library-valley-parts.mjs';
import { palmOf } from './library-valley-pencil.mjs';
import { city, isGate, isRead, middleOf, onWall } from './library-valley-places.mjs';
import { instance } from './library-valley-stones.mjs';

// Two of the builders, whole, each on a tower of its own. On monolith 7 of the reading wall one stretches both hands out before him, so that one can count twelve fingers, and on the last tower before the empty place one
// raises a hand and shows with the other where to go down. They have been sculpted beforehand, as a height over the stone, see tools/builder. Here that height is a real form: from near one glides past a hand that stands
// out, and it hides what is behind it. How it leans, its hollows and its shadows come out of pictures, and the stone is the same as everywhere.

const address = (name, kind) => new URL(`../../../assets/voidbound/film/first-word-builder-${name}-${kind}.webp`, import.meta.url).href;
const f = x => x.toFixed(6);
/**
 * What the pictures mean, as tools/builder/bake.py has written them: the steepest slope, the height of the highest place in kilometres, how much the tone changes, and the way to the light by which the shadows were
 * worked out: away from the stone, up, and to the left.
 */
const steepest = 2.4, highest = .032, tones = .6, castBy = [.29, .51, -.86];
/**
 * Where a builder is carved: the NUMBER of the monolith, the lower left corner of the relief on its face, how large a PATCH of it is, in kilometres, how MANY there are beside and over each other, and how many POINTS its
 * picture has. RELIEF says which patches carry anything that stands out, row by row from below. So far from the middle as SINKS says the relief goes down into the stone, whose own face shows the worn edge. COUNTS is there
 * if somebody counts his fingers: how long he is, how high his middle is, and how his wings beat, see whole in library-valley-wall.mjs.
 */
const builders = {
  wall:{
    number:city.findIndex(one => isRead(one) && Math.abs(one.z-onWall(middleOf(7), 0)[2]) < .01), from:[-.256, .254171], patch:.512/14, many:[14, 34], points:[1600, 3886], sinks:.253, counts:{ long:.280, up:1.05, beat:6.2 },
    relief:'00400040006000600060006000600060004000c000c000c000c020c130c330c318c61dee1ffe0ffc0ffc0ffc07f807f803f007f807f806d80ccc0cce1e1f3e1f1e1e0000',
  },
  gate:{
    number:city.findIndex(isGate), from:[-.3072, .576], patch:.0384, many:[16, 24], points:[1920, 2880], sinks:.300,
    relief:'03e00330060006000610c610461267377fff3fff3ff81ff01fe00fe00fc00fc00f800f801b8019803c003c003c000800',
  },
};
/** Into how many cells the side of a patch is divided, from near to far. A patch on which nothing stands out is one cell. */
const fineness = [64, 32, 16, 8], flat = 1, atTheRim = 8;

const vertex = `${head}
${instance}
${clipping}
out vec3 place;
out vec3 local;
out vec3 bent;
flat out vec4 mine;
flat out vec4 stands;
flat out vec4 shows;
flat out vec2 foot;
flat out float read_;
flat out float worn;
flat out float thick;
out vec3 block;
uniform sampler2D builderMarks;
uniform vec4 builderCovers;
uniform float coarse;    // which of the smaller pictures of the height a mesh with these cells takes
uniform float sinks;
// CORNER is a place on a patch, from 0 to 1, and in Z whether it belongs to the hem that goes down into the stone, so that no gap opens between a fine patch and a coarse one. FACING is where the patch begins, and its size.
void main() {
  Stone s=stoneOf(which);
  vec2 q=facing.xy+corner.xy*facing.z, at=(q-builderCovers.xy)/builderCovers.zw;
  float tall=topAt(vec2(1.,0.),s), up=(q.y+.05)/(tall+.05), narrow=1.-(s.shape.w > .5 ? .006 : .035*lattice(vec2(s.where.w,73.)).y)*up;
  float high=max(0.,textureLod(builderMarks,at,coarse).w*${f(highest)}-.00006)-.0014*corner.z-.014*smoothstep(sinks-.004,sinks,abs(q.x));
  worn=1.; thick=thickOf(s);
  local=vec3(.5*thick*narrow+.00003+high,q.y,-q.x);
  block=vec3(1.,2.*up-1.,-q.x/(.5*s.slot.z*narrow));
  place=standing(local,s);
  bent=turnedRound(leant(vec3(1.,0.,0.),s),s);
  mine=vec4(s.where.w,s.shape.x,s.slot.xy); stands=vec4(cos(s.shape.y),sin(s.shape.y),s.slot.zw); shows=s.shows; foot=s.where.xz; read_=s.shape.w;
  gl_Position=clipped(place);
}`;
/** For the shader of the stones: what has been sculpted at a place Q of the face, which changes by AX and AY from one point of the picture to the next. It takes the place of everything that this shader would look up and form by itself. */
export const builderLook = `
uniform sampler2D builderForm;   // how the relief leans, to the right and upwards
uniform sampler2D builderMarks;  // X how much of the sky a place sees, Y its tone, Z how much light reaches it past everything that stands out, W how high it stands
uniform vec4 builderCovers;      // the lower left corner of the relief on its face, and its size, in kilometres
uniform vec3 castBy;             // the way to the light by which its shadows fall
uniform vec4 palm;               // where its right palm is, how long the builder is, and how far that hand leans
uniform float counted;           // how many of its fingers somebody has counted, 0 if nobody counts
// How it leans; how much of the sky it sees; how much paler it is; how much of the light does not reach it; 1 where something stands out; and 0 at the border of the relief, where the stone is as it is everywhere.
struct Sculpted { vec2 leans; float sky, pale, shaded, stands, within; };
Sculpted sculptedAt(vec2 q,vec2 ax,vec2 ay) {
  vec2 u=(q-builderCovers.xy)/builderCovers.zw, x=ax/builderCovers.zw, y=ay/builderCovers.zw, rim=min(u,1.-u)*builderCovers.zw;
  vec4 marks=textureGrad(builderMarks,u,x,y);
  return Sculpted((textureGrad(builderForm,u,x,y).xy*2.-1.)*${f(steepest)},marks.x,(marks.y-.5)*${f(tones)},1.-marks.z,smoothstep(.008,.035,marks.w),smoothstep(0.,.009,min(rim.x,rim.y)));
}
// Both hands, from the left to the right: the fingers that somebody has counted are brighter.
float countedAt(vec2 q) {
  if (counted <= 0.) return 0.;
  vec2 d=vec2(abs(q.x)-palm.x,q.y-palm.y)/palm.z;
  float far=length(d), turn=atan(d.x,d.y)-palm.w, finger=clamp(floor((turn+1.08)/.43+.5),0.,5.);
  return clamp(counted-(q.x < 0. ? 5.-finger : 6.+finger),0.,1.)*smoothstep(.09,.13,far)*smoothstep(.42,.38,far)*smoothstep(1.42,1.30,abs(turn));
}`;
const partsShader = many => `${head}
out vec4 color;
uniform sampler2D gray;
uniform float high;
float part(ivec2 at,int which) { return texelFetch(gray,ivec2(at.x,at.y+which*int(high)),0).r; }
void main() { ivec2 at=ivec2(gl_FragCoord.xy); color=vec4(${[0, 1, 2, 3].map(n => n < many ? `part(at,${n})` : '1.').join(',')}); }`;

/** A patch with so many CELLS beside each other, and a hem around it. */
function patchOf(cells) {
  const corners = [], index = [], row = cells+3, last = cells+1;
  for (let j = -1; j <= last; j++) for (let i = -1; i <= last; i++) corners.push(...[i, j].map(v => Math.min(cells, Math.max(0, v))/cells), i < 0 || j < 0 || i === last || j === last ? 1 : 0);
  for (let j = 0; j < row-1; j++) for (let i = 0; i < row-1; i++) { const a = j*row+i; index.push(a, a+1, a+row+1, a, a+row+1, a+row); }
  return { corners:new Float32Array(corners), index:new Uint16Array(index) };
}
/** Every patch of a builder: where it begins on the face, whether anything stands out on it, and whether it goes down into the stone at its RIM. */
function patchesOf({ from, patch, many:[wide, high], sinks, relief }) {
  const digits = Math.ceil(wide/4);
  return Array.from({ length:wide*high }, (_, n) => {
    const i = n%wide, j = Math.floor(n/wide), row = parseInt(relief.slice(j*digits, (j+1)*digits), 16), at = [from[0]+i*patch, from[1]+j*patch];
    return { at, stands:Boolean(row>>(wide-1-i)&1), rim:Math.max(-at[0], at[0]+patch) > sinks-.004 };
  });
}
/** The patches that a CAMERA sees, by the number of cells they need: none of these is larger than two points of a picture so many points WIDE. */
function inSight({ number, patch, patches }, { eye, look, focal }, width) {
  const { x, y, z } = city[number], lists = new Map([...fineness, flat].map(cells => [cells, []])), round = .75*patch+.03;
  for (const { at, stands, rim } of patches) {
    const d = [x+.075-eye[0], y+at[1]+patch/2-eye[1], z-at[0]-patch/2-eye[2]], [right, up, back] = [0, 3, 6].map(i => d[0]*look[i]+d[1]*look[i+1]+d[2]*look[i+2]);
    if (-back < -round || Math.abs(right) > -back*800/focal+1.4*round || Math.abs(up) > -back*450/focal+1.2*round) continue;
    const point = Math.hypot(...d)*1600/(focal*width), cells = stands ? fineness.findLast(n => patch/n < Math.max(.00062, 2.2*point)) ?? fineness[0] : rim ? atTheRim : flat;
    lists.get(cells).push([...at, patch]);
  }
  return [...lists].filter(([, list]) => list.length);
}
/** Where the right palm of a builder is on whose fingers somebody COUNTS, how long he is, and how far that hand leans. */
function palmFor(counts) {
  if (!counts) return [0, 0, 1, 0];
  const { long, up, beat } = counts, { aside, ahead, leans } = palmOf(beat);
  return [aside*long, up+ahead*long, long, leans];
}

/** The builders. FRAGMENT is the shader of the stones for a face that has been sculpted, see builderLook. PASS is the program that draws them. */
export function createBuilders(gl, store, programs, tell, fragment, small) {
  const pass = programs.ask(fragment, vertex), two = programs.ask(partsShader(2)), four = programs.ask(partsShader(4)), meshes = new Map(), wayOfShadows = castBy.map(v => v/Math.hypot(...castBy));
  const known = Object.entries(builders).map(([name, one]) => {
    const [wide, high] = one.points, [halfWide, halfHigh] = one.points.map(v => v/2);
    return {
      ...one, covers:[...one.from, ...one.many.map(n => n*one.patch)], patches:patchesOf(one), palm:palmFor(one.counts),
      form:fromParts(gl, store, tell, { file:address(name, 'form'), wide, high, parts:2, pass:two, numbers:{ high }, format:gl.RG8 }),
      marks:fromParts(gl, store, tell, { file:address(name, 'marks'), wide:halfWide, high:halfHigh, parts:4, pass:four, numbers:{ high:halfHigh } }),
    };
  });
  /** Prepares the mesh with so many CELLS. It is drawn once for every patch of a list. */
  function upload(cells) {
    const { corners, index } = patchOf(cells), array = store.array();
    gl.bindVertexArray(array);
    store.buffer(gl.ELEMENT_ARRAY_BUFFER, index);
    store.buffer(gl.ARRAY_BUFFER, corners);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
    const begins = store.buffer(gl.ARRAY_BUFFER, new Float32Array(3));
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 12, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.bindVertexArray(null);
    meshes.set(cells, list => {
      gl.bindVertexArray(array);
      gl.bindBuffer(gl.ARRAY_BUFFER, begins);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list.flat()), gl.STREAM_DRAW);
      gl.drawElementsInstanced(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0, list.length);
      gl.bindVertexArray(null);
    });
  }
  return {
    pass,
    jobs:[...[...fineness, flat].map(cells => () => upload(small ? Math.min(cells, 32) : cells)), ...known.flatMap(({ form, marks }) => [...form.jobs, ...marks.jobs])],
    /** Draws them for a camera that has been told, before everything else, so that the faces behind them cost nothing. HANDS gives the pictures that the stones need, and COUNTED how many fingers somebody has counted. */
    draw(camera, width, { hands, table, counted = 0 }) {
      // From far away the card cannot tell a relief on a face from the face itself. So it takes the relief for a little nearer than it is.
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(-1, -3);
      for (const one of known) {
        if (camera.eye[0] < city[one.number].x+.08) continue;
        tell.pictures(pass, { table, ...hands, builderForm:one.form.picture(), builderMarks:one.marks.picture() });
        tell.numbers(pass, { builderCovers:one.covers, sinks:one.sinks, castBy:wayOfShadows, palm:one.palm, counted:one.counts ? counted : 0 });
        gl.vertexAttribI4ui(2, one.number, 0, 0, 0);
        for (const [cells, list] of inSight(one, camera, width)) {
          // The height has half as many points as the picture. A cell takes the size in which one of them is as large as it is.
          tell.numbers(pass, { coarse:cells === flat ? 0 : Math.max(0, Math.log2(one.points[0]/(2*one.many[0]*cells))) });
          meshes.get(cells)(list);
        }
      }
      gl.disable(gl.POLYGON_OFFSET_FILL);
    },
  };
}
