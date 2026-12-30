import { lampWay } from '../crater-shape.mjs';
import { isRehearsal } from '../first-draws.mjs';

// The shadows of the monoliths in the light of the plates. The plates stand still for as long as a count lasts, so the shadows of the whole valley are drawn only once. Around the place at which the camera
// looks they are drawn again, finely, so that a shadow begins exactly at the foot of a stone, and so that boulders and fragments have theirs. When the ship lights the whole crater, the plates are dark, and the large
// picture shows her shadows instead.

const unit = v => v.map(x => x/Math.hypot(...v)), cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], dot = (a, b) => a.reduce((sum, v, i) => sum+v*b[i], 0);
const back = unit(lampWay), right = unit(cross([0, 1, 0], back)), axes = [right, cross(back, right), back.map(v => -v)];
/** The box around the whole valley, in kilometres: its middle, and half its size aside, up and along the light. */
const valley = { middle:[0, 1, 0], half:[34, 18, 40] };
const matrixOf = ({ middle, half }) => {
  const rows = axes.map((axis, i) => axis.map(v => v/half[i])), off = rows.map(row => -dot(row, middle));
  return new Float32Array([0, 1, 2, 3].flatMap(k => k < 3 ? [...rows.map(row => row[k]), 0] : [...off, 1]));
};
/**
 * The same for lamps that hang at a PLACE high over the valley, as a CAMERA sees it. A shadow on a level floor is a flat picture, and so is what a camera sees of that floor. So the shadows are drawn just as they lie in the
 * camera's picture, with a little room around it: their edges are as fine as the screen, near and far. A point P throws its shadow to X = (P.x*y-x*P.y)/(y-P.y), and Z likewise.
 */
function matrixFrom([x, y, z], { eye, look, focal }) {
  const w = [0, -1, 0, y], hit = [[y, -x, 0, 0], [0, 0, 0, 0], [0, -z, y, 0]], seen = hit.map((row, i) => row.map((v, k) => v-eye[i]*w[k]));
  const along = (axis, share) => [0, 1, 2, 3].map(k => share*[0, 1, 2].reduce((sum, i) => sum+look[axis+i]*seen[i][k], 0));
  const { aside, below, above } = room, depth = along(6, -1), high = along(3, focal/450), nearest = (y-2.6)*.7*eye[1], farthest = (y+.6)*65, b = 2/(1/nearest-1/farthest), a = -1+b/nearest;
  const rows = [along(0, focal/800/aside), high.map((v, k) => (2*v-(above+below)*depth[k])/(above-below)), depth.map((v, k) => a*v-(k === 3 ? b : 0)), depth];
  return new Float32Array([0, 1, 2, 3].flatMap(k => rows.map(row => row[k])));
}
/** So far the picture of these shadows goes beyond that of the camera, where 1 is its edge. Above the middle there is soon no floor any more. */
const room = { aside:1.12, below:-1.5, above:.62 };
const sizes = { wide:4096, near:2048 }, deep = 9;

/** The box that goes with a camera. It takes steps of whole points, and grows in steps, so that no edge of a shadow swims when the camera moves. */
function boxFor({ eye, look }, side) {
  const ahead = [6, 7, 8].map(i => -look[i]), high = Math.max(.05, eye[1]-.2), flat = Math.hypot(ahead[0], ahead[2]) || 1;
  const half = 2*1.25**Math.ceil(Math.log(Math.max(1, (1.9+.75*high)/2))/Math.log(1.25)), far = Math.min(half*.80, ahead[1] < -.02 ? high*flat/-ahead[1] : 99);
  const middle = [eye[0]+ahead[0]/flat*far, .4, eye[2]+ahead[2]/flat*far], step = 2*half/side, places = axes.map(axis => dot(axis, middle));
  const snapped = places.map((v, i) => i < 2 ? Math.round(v/step)*step : v);
  return { middle:[0, 1, 2].map(k => axes.reduce((sum, axis, i) => sum+axis[k]*snapped[i], 0)), half:[half, half, deep], places:snapped };
}

export const shadowLook = `
uniform sampler2DShadow nearShadows;
uniform sampler2DShadow wideShadows;
uniform mat4 fromPlatesNear;
uniform mat4 fromPlatesWide;
uniform float nearPoint; // how wide a point of the fine picture is, in kilometres, or 0 if there is none
// WIDE says over how many points of the picture the border goes.
float softly(sampler2DShadow shadows,vec3 at,float wide) {
  vec2 texel=wide/vec2(textureSize(shadows,0));
  return .25*(texture(shadows,at+vec3(texel,0.))+texture(shadows,at-vec3(texel,0.))+texture(shadows,at+vec3(texel.x,-texel.y,0.))+texture(shadows,at+vec3(-texel.x,texel.y,0.)));
}
// How much light of the plates the monoliths leave at a place P whose surface looks to N, with borders that go over WIDE points of the picture.
float unshaded(vec3 p,vec3 n,float wide) {
  float fine=0., open=1.;
  if (nearPoint > 0.) {
    vec3 at=.5+.5*(fromPlatesNear*vec4(p+n*nearPoint*1.3,1.)).xyz; vec2 e=min(at.xy,1.-at.xy);
    fine=smoothstep(.004,.07,min(e.x,e.y));
    if (fine > 0.) open=softly(nearShadows,vec3(at.xy,min(at.z,1.)-nearPoint*.045),wide);
  }
  if (fine >= 1.) return open;
  vec3 at=.5+.5*(fromPlatesWide*vec4(p+n*.016,1.)).xyz;
  return mix(softly(wideShadows,vec3(at.xy,min(at.z,1.)-.00016),wide),open,fine);
}
float unshaded(vec3 p,vec3 n) { return unshaded(p,n,.7); }`;

/** CAST draws whatever throws shadows with a program: cast(pass) all of the valley, and cast(pass, reaches) what lies in a box. `tell` hands the shadows to a program. */
export function createShadows(gl, store, tell, pass, cast, small) {
  const made = {};
  let around = '', wideFrom = 'plates';
  function prepare(name, format) {
    const side = small ? sizes[name]/2 : sizes[name], picture = store.texture(), framebuffer = store.framebuffer();
    gl.bindTexture(gl.TEXTURE_2D, picture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, side, side);
    for (const [key, value] of [['MIN_FILTER', gl.LINEAR], ['MAG_FILTER', gl.LINEAR], ['COMPARE_MODE', gl.COMPARE_REF_TO_TEXTURE], ['COMPARE_FUNC', gl.LEQUAL], ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_'+key], value);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, picture, 0);
    gl.drawBuffers([gl.NONE]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    made[name] = { picture, framebuffer, side, matrix:matrixOf(valley), point:0 };
  }
  function draw(name, matrix, reaches) {
    const { framebuffer, side } = made[name];
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.viewport(0, 0, side, side);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 2);
    cast(pass, matrix, reaches);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // While a coming shot is only gone through, nothing really gets drawn, and the picture that is there keeps its matrix.
    if (!isRehearsal(gl)) made[name].matrix = matrix;
  }
  return {
    jobs:[() => { prepare('wide', gl.DEPTH_COMPONENT16); prepare('near', gl.DEPTH_COMPONENT24); }, () => draw('wide', matrixOf(valley))],
    /** Draws what has changed: the large picture if the light comes from somewhere else, from the plates or from a FLOOD of lamps, which are drawn as the camera SEEN looks at them, and the fine one around the place at which CAMERA looks. High over the valley nobody sees that one. */
    follow(camera, wanted, flood, seen = camera) {
      const { near } = made, from = flood[3] > 0 ? [...flood.slice(0, 3), ...seen.eye, ...seen.look].join() : wanted ? 'plates' : wideFrom;
      if (from !== wideFrom) draw('wide', from === 'plates' ? matrixOf(valley) : matrixFrom(flood, seen));
      if (!isRehearsal(gl)) wideFrom = from;
      if (!wanted || camera.eye[1] > 11) {
        near.point = 0;
        if (!isRehearsal(gl)) around = '';
        return;
      }
      const box = boxFor(camera, near.side), key = [...box.places, ...box.half].map(v => v.toFixed(4)).join();
      near.point = 2*box.half[0]/near.side;
      if (key === around) return;
      if (!isRehearsal(gl)) around = key;
      const [aside, up] = box.places, [half] = box.half;
      draw('near', matrixOf(box), ([x, y, z], round) => Math.abs(dot(axes[0], [x, y, z])-aside) < half+round && Math.abs(dot(axes[1], [x, y, z])-up) < half+round);
    },
    pictures:() => ({ nearShadows:made.near.picture, wideShadows:made.wide.picture }),
    tell(to) {
      tell.lay(to, 'fromPlatesNear', made.near.matrix);
      tell.lay(to, 'fromPlatesWide', made.wide.matrix);
      tell.numbers(to, { nearPoint:made.near.point });
    },
  };
}
