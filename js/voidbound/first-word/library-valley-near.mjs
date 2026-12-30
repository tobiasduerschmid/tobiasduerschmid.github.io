import { lampWay } from '../crater-shape.mjs';
import { ball } from './library-valley-ball.mjs';
import { clipping, head, setting } from './library-valley-light.mjs';

// The ground right before a camera that stands only some ten metres high. From far away the floor is a level sheet, and all its craters and stones are painted on it. From so near one would see that. So here the
// same craters that are painted there are real hollows with real rims: a net of triangles goes with the camera, fine where it stands and coarser farther out, and takes its heights from the picture from which the
// painter has worked out the shadows. On it lie pebbles, each with a shadow of its own. When the camera rises, all of that sinks back into the sheet, so nobody sees it come or go.

/** How often each picture of the floor comes in a kilometre, where it begins, and how much of its relief is real. The ground is painted with the same numbers. */
export const floorLooks = { huge:{ often:.0871, from:[.21, .43] }, wide:{ often:.353, from:[.37, .71], real:.22 }, near:{ often:1.31, from:[.13, .29], real:1 }, fine:{ often:8.7, from:[.61, .17], real:.75 } };
/** The relief is whole up to a distance of WHOLE from the camera, and gone at GONE, in kilometres. It begins to rise when the camera comes lower than HIGHEST, and stands from LOWEST on. */
const whole = 1.25, gone = 2.0, highest = .42, lowest = .16;
/** Below this net the sheet is pushed down, or it would cover the hollows. It has corners so far apart that it needs some way for that. */
const sinksFrom = 3.3, sinksTo = 2.3;
/** How much relief there is around a camera that stands so HIGH over the ground. */
export const reliefFor = high => { const u = Math.min(1, Math.max(0, (highest-high)/(highest-lowest))); return u*u*(3-2*u); };

const fixed = v => v.toFixed(5), real = Object.values(floorLooks).filter(({ real }) => real);
/** For shaders that lie on the floor. */
export const reliefLook = `
uniform sampler2D relief; // how high the dust lies, in parts of the width of its picture
uniform vec3 nearAt;      // where a low camera stands, and how much relief there is around it
// The builders have made the ground level where a row of monoliths stands, and the empty place they have swept.
float unlevelled(vec2 q) { vec2 k=straight(q); return smoothstep(.09,.36,abs(k.x-lineAt(nearestLine(k.x,apart.x,inField.x),apart.x,inField.x)))*(1.-emptyAt(k)); }
// How high the dust lies over the plain form of the crater at Q, in kilometres, for a net whose corners are so many kilometres apart.
float reliefAt(vec2 q,float cell) {
  float much=nearAt.z > 0. ? nearAt.z*smoothstep(${fixed(gone)},${fixed(whole)},distance(q,nearAt.xy)) : 0.; if (much <= 0.) return 0.;
  float mean=textureLod(relief,vec2(.5),20.).x, side=float(textureSize(relief,0).x)*cell;
  return much*unlevelled(q)*(${real.map(({ often, from, real }) => `${fixed(real/often)}*(textureLod(relief,q*${fixed(often)}+vec2(${from.map(fixed)}),log2(max(1.,side*${fixed(often)}))).x-mean)`).join('+')});
}
// The sheet lies deeper where the net covers it.
float sunkAt(vec2 q) { return nearAt.z > 0. ? .25*smoothstep(${fixed(sinksFrom)},${fixed(sinksTo)},distance(q,nearAt.xy)) : 0.; }`;

// --- The net ----------------------------------------------------------------------------------------------------------------------------------------------------------
/**
 * The finest cells are so wide, in kilometres. Each ring has cells twice as wide as the one inside it. A ring is made of patches with so many cells along each side, goes so many patches out from the middle, and begins
 * one patch before the finer one ends. Up to there the finer one has to have melted into it.
 */
const finest = .0022, rings = 5, along = 16, out = 7, inner = 3, melted = 2*inner*along-2;
export const netVertex = `${head}
layout(location=0) in vec3 patch_; // its first corner, in cells from the middle, and how many times its cells have been doubled
${setting}
${reliefLook}
${clipping}
out vec3 place;
out vec2 heap;
out float dark;
void main() {
  float cell=${fixed(finest)}*exp2(patch_.z); vec2 middle=round(eye.xz/(2.*cell))*2.*cell, at=patch_.xy+vec2(gl_VertexID%${along+1},gl_VertexID/${along+1}), q=middle+at*cell;
  // Towards the border of its ring every second corner melts into its neighbour, until the net is that of the next ring. So there is no crack between them, and nothing jumps when the camera moves.
  vec2 off=abs(q-eye.xz)/cell; float melts=clamp((max(off.x,off.y)-${fixed(melted-26)})/26.,0.,1.);
  q-=fract(at*.5)*2.*cell*melts;
  place=vec3(q.x,craterGround(q)+reliefAt(q,cell*exp2(melts)),q.y); heap=vec2(0.); dark=0.;
  gl_Position=clipped(place);
}`;
/** The patches of all rings, each as [x, z, ring]. */
const patches = Array.from({ length:rings }, (_, ring) => {
  const list = [];
  for (let x = -out; x < out; x++) for (let z = -out; z < out; z++) if (!ring || x < -inner || x >= inner || z < -inner || z >= inner) list.push([x*along, z*along, ring]);
  return list;
}).flat();

// --- The pebbles ------------------------------------------------------------------------------------------------------------------------------------------------------
/** They lie in square fields so many kilometres wide, with so many pebbles in each, and one sees them so far. Up to FINETO their form is fine. Farther away most of them are only a few points large. */
const fieldWide = .06, pebblesInAField = 56, seenTo = .95, fineTo = .42;
const pebble = `
uniform float least; // a stone whose size is less than this part of its distance is gone
layout(location=1) in vec2 which;  // the number of the pebble in its field, and that of the corner in its ball
layout(location=2) in vec2 square; // which field it is
// Where one lies on the floor, half its size, and a number of its own. Small ones are many, and large ones few. They lie in swarms.
vec4 pebbleAt(out vec4 own) {
  vec4 a=lattice(square*61.+vec2(which.x,17.)); own=lattice(square*67.+vec2(which.x,29.)); vec2 q=(square+a.xy)*${fixed(fieldWide)};
  float swarm=smoothstep(.15,.75,.5+.35*sin(q.x*9.1+2.*sin(q.y*5.3))+.35*sin(q.y*11.7+2.3*sin(q.x*6.1+1.))), size=min(.0052,.00042*pow(max(1e-4,1.-a.z),-.47))*step(a.w,.22+.78*swarm);
  float far_=distance(vec3(q.x,craterGround(q),q.y),eye);
  return vec4(q,size*smoothstep(least,1.8*least,size/far_)*smoothstep(${fixed(seenTo)},${fixed(.75*seenTo)},far_)*min(1.,nearAt.z*1.5)*unlevelled(q),own.x);
}`;
export const pebbleVertex = `${head}
layout(location=0) in vec3 corner;
${setting}
${reliefLook}
${clipping}
${pebble}
out vec3 place;
flat out vec4 one;
out float high;
void main() {
  vec4 own, p=pebbleAt(own); float turn=own.y*6.2831853, c=cos(turn), s=sin(turn);
  // Every corner has been chipped off differently. The corners of a coarse ball are also those of a fine one, so both have the same form.
  vec4 chip=lattice(vec2(which.y,floor(own.x*4096.))); vec3 v=corner*(.62+.55*chip.x)*vec3(1.,.55+.35*own.z,.62+.38*own.w);
  v=vec3(v.x*c-v.z*s,v.y,v.x*s+v.z*c); high=v.y;
  vec3 lies=vec3(p.x,craterGround(p.xy)+reliefAt(p.xy,${fixed(finest)}),p.y); place=lies+p.z*(v+vec3(0.,.22,0.)); one=vec4(lies,own.x);
  gl_Position=clipped(place);
}`;
const flat_ = Math.hypot(lampWay[0], lampWay[2]);
/** The shadow of a pebble in the light of the plates: it lies on the ground, away from them, and gets softer towards its end. The ground is painted there once more, without that light. */
export const pebbleShadowVertex = `${head}
layout(location=0) in vec3 corner; // along the shadow and across, and how dark it is there
${setting}
${reliefLook}
${clipping}
${pebble}
out vec3 place;
out vec2 heap;
out float dark;
void main() {
  vec4 own, p=pebbleAt(own); const vec2 goes=vec2(${fixed(-lampWay[0]/flat_)},${fixed(-lampWay[2]/flat_)});
  float high=p.z*(.62+.5*own.z); vec2 q=p.xy+goes*corner.x*high*${fixed(flat_/lampWay[1])}+vec2(-goes.y,goes.x)*corner.y*p.z;
  place=vec3(q.x,craterGround(q)+reliefAt(q,${fixed(finest)}),q.y); heap=vec2(0.); dark=corner.z;
  gl_Position=clipped(place); gl_Position.z-=.00002*gl_Position.w;
}`;

/** The outline of a shadow, from under the pebble to its soft end. */
const shade = { corners:[[-.25, 0, 1], [0, -.72, 1], [0, .72, 1], [.55, -.60, .95], [.55, .60, .95], [1.02, -.28, 0], [1.02, .28, 0]], faces:[[0, 1, 2], [1, 3, 2], [2, 3, 4], [3, 5, 4], [4, 5, 6]] };

export function createNear(gl, store, programs, tell, groundFragment, rockFragment) {
  const passes = { net:programs.ask(groundFragment, netVertex), shades:programs.ask(groundFragment, pebbleShadowVertex), pebbles:programs.ask(rockFragment, pebbleVertex) };
  let net, shades, finePebbles, coarsePebbles;
  /** A mesh of which each copy gets SIZE numbers of its own, at the input PLACE. Gives a function that draws the first MANY copies of a LIST. */
  function copied(index, corners, place, size) {
    const array = store.array();
    gl.bindVertexArray(array);
    store.buffer(gl.ELEMENT_ARRAY_BUFFER, index);
    if (corners) {
      store.buffer(gl.ARRAY_BUFFER, corners);
      for (const [input, many, from] of [[0, 3, 0], [1, 2, 12]]) { gl.enableVertexAttribArray(input); gl.vertexAttribPointer(input, many, gl.FLOAT, false, 20, from); }
    }
    const each = store.buffer(gl.ARRAY_BUFFER, new Float32Array(size));
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, size, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(place, 1);
    gl.bindVertexArray(null);
    return ({ list, many }) => {
      if (!many) return;
      gl.bindVertexArray(array);
      gl.bindBuffer(gl.ARRAY_BUFFER, each);
      gl.bufferData(gl.ARRAY_BUFFER, list.subarray(0, size*many), gl.STREAM_DRAW);
      gl.drawElementsInstanced(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0, many);
      gl.bindVertexArray(null);
    };
  }
  /** All pebbles of a field as one mesh, whose corners know to which of them they belong. */
  function allOfAField({ corners, faces }, place) {
    const many = corners.length, all = Array.from({ length:pebblesInAField }, (_, n) => corners.map((corner, i) => [...corner, n, i])).flat(2), index = Array.from({ length:pebblesInAField }, (_, n) => faces.map(face => face.map(i => i+n*many))).flat(2);
    return copied(new Uint16Array(index), new Float32Array(all), place, 2);
  }
  /**
   * For a CAMERA that stands so HIGH: whether it sees something of a square on the floor whose middle is X, Z, and that is twice HALF wide. That is asked thousands of times in every picture, so what stays the same is
   * worked out only once.
   */
  function sightOf({ eye:[eyeX, , eyeZ], look, focal }, high) {
    const wide = 800/focal, tall = 450/focal, wideSlant = Math.hypot(1, wide), tallSlant = Math.hypot(1, tall);
    return (x, z, half) => {
      const dx = x-eyeX, dz = z-eyeZ, round = half*1.42+.03, ahead = high*look[7]-dx*look[6]-dz*look[8];
      return ahead > -round && Math.abs(dx*look[0]-high*look[1]+dz*look[2]) < ahead*wide+round*wideSlant && Math.abs(dx*look[3]-high*look[4]+dz*look[5]) < ahead*tall+round*tallSlant;
    };
  }
  // What is drawn in one picture. The lists stay, and only what stands in them changes.
  const seenPatches = { list:new Float32Array(3*patches.length), many:0 }, reach = Math.ceil(seenTo/fieldWide), [nearFields, farFields] = [0, 1].map(() => ({ list:new Float32Array(2*(2*reach+1)**2), many:0 }));
  return {
    passes,
    jobs:[
      () => {
        const index = [];
        for (let z = 0; z < along; z++) for (let x = 0; x < along; x++) { const a = z*(along+1)+x, b = a+1, c = a+along+1; index.push(a, c, b, b, c, c+1); }
        net = copied(new Uint16Array(index), undefined, 0, 3);
      },
      () => { finePebbles = allOfAField(ball(1), 2); },
      () => { coarsePebbles = allOfAField(ball(0), 2); },
      () => { shades = allOfAField(shade, 2); },
    ],
    /** Draws the net as a CAMERA sees it that stands so HIGH over the ground. Each program has been told everything about the light before its turn. */
    drawNet(camera, high) {
      const [x, , z] = camera.eye, sees = sightOf(camera, high);
      seenPatches.many = 0;
      for (const patch of patches) {
        const cell = finest*2**patch[2], half = cell*along/2;
        if (sees(Math.round(x/(2*cell))*2*cell+patch[0]*cell+half, Math.round(z/(2*cell))*2*cell+patch[1]*cell+half, half)) seenPatches.list.set(patch, 3*seenPatches.many++);
      }
      net(seenPatches);
    },
    /** The fields of pebbles that it sees, for the two that follow: those near by, and those far away. */
    fields(camera, high) {
      const [x, z] = [camera.eye[0], camera.eye[2]].map(v => Math.floor(v/fieldWide)), sees = sightOf(camera, high), farthest = (seenTo/fieldWide+1)**2, nearest = (fineTo/fieldWide)**2;
      nearFields.many = farFields.many = 0;
      for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) {
        const far = i*i+j*j;
        if (far >= farthest || !sees((x+i+.5)*fieldWide, (z+j+.5)*fieldWide, fieldWide/2)) continue;
        const fields = far < nearest ? nearFields : farFields, at = 2*fields.many++;
        fields.list[at] = x+i;
        fields.list[at+1] = z+j;
      }
      return [nearFields, farFields];
    },
    /** The pebbles of these fields, and their shadows. */
    drawPebbles([near, far]) {
      finePebbles(near);
      coarsePebbles(far);
    },
    drawShades:fields => fields.forEach(shades),
    /** Half the size of the smallest pebble that is still drawn, in parts of its distance, for a picture so many points WIDE. */
    least:({ focal }, width) => .55/(focal*width/1600),
  };
}
