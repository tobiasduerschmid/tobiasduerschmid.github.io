import { inShot, phrase } from './clip-clock.mjs';
import { createCathedral } from './cathedral.mjs';
import { cross, scaled, unit } from './cathedral-shape.mjs';

// The star's shell in clip 1 as the telescope of the ship shows it. The ship stays where she is, so the camera does too: it
// looks along the same line as in the window, and only the picture is larger. The frame is that of cathedral-shape.mjs: the
// star in the middle, the shell with the radius 1.

/** When this picture is on the screen, by the clock of the shot. */
export const closeFrom = inShot('plates', phrase(3)), closeTo = inShot('plates', phrase(4));

// The ship looks down one of the corners where five frames meet, see cathedral-sheet.mjs. From so far away no line runs
// together towards the depth any more: that is how one knows a long lens.
const distance = 16, out = unit([0, .5, 1]), ahead = scaled(out, -1);
const right = unit(cross([.9538, -.2847, .0963], ahead)), up = cross(ahead, right);
const mix = (a, b, t) => a+(b-a)*t, soft = t => { const u = Math.min(1, Math.max(0, t)); return u*u*u*(u*(6*u-15)+10); };

/**
 * Where the telescope looks at SECONDS of the shot. It moves slowly along the edge of the
 * star and comes a little closer.
 */
export function telescopeAt(seconds) {
  const way = soft((seconds-closeFrom)/(closeTo-closeFrom)*.86+.07);
  const x = mix(-.34, .20, way), y = mix(.30, .16, way), wide = mix(1.16, .92, way);
  return { from:[0, 1, 2].map(i => distance*out[i]+x*right[i]+y*up[i]), look:[...right, ...up, ...ahead], focal:1600*(distance-1)/wide };
}

// Nobody knows yet that the plates are mirrors, so they show nothing of what is around them. The sky itself has its stars and its gas. BLUR is below 0 for whoever looks at that.
const heavens = `
uniform sampler2D nebula;
uniform float eyes, behind;
float points(vec2 at, float cells, float share, float wide) {
  vec2 cell = floor(at*cells); vec3 own = fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973)); own += dot(own,own.yxz+33.33); own = fract((own.xxy+own.yzz)*own.zyx);
  float d = length((fract(at*cells)-.2-.6*own.xy)/cells)/wide;
  return step(1.-share,own.z)*(.35+.65*own.x)*exp(-d*d);
}
vec3 skyAll(vec3 way, float blur) {
  bool itself = blur < 0.;
  vec2 at = way.xy/(1.+abs(way.z)); if (way.z < 0.) at = at.yx*1.1+.13;
  vec3 gas = textureLod(nebula,.5+vec2(.46,.42)*at,itself ? 0. : 5.5).rgb; float dense = dot(gas,vec3(.5,.3,.2));
  vec3 sky = vec3(.0010,.0022,.0070)+(itself ? .30 : .22)*gas*smoothstep(.03,.55,dense);
  if (itself) sky += vec3(.72,.86,1.10)*(.30*points(at,46.,.14,.0011)+.22*points(at+3.1,90.,.2,.0009));
  return sky*eyes;
}`;
const looks = { starGain:.50, exposure:.78, grain:1.10, matte:1, seams:.6, shimmer:0, flash:0, vignette:0, lamps:.7, glows:.9, vague:true, calm:1 };

/** So many milliseconds of a picture go to the parts of the next one, and so many of them at the most. */
const share = 3, partsAtOnce = 12;

/** Draws the shell through the telescope. Its parts are built step by step. */
export function createTelescopeView(gl, compile, { small = false } = {}) {
  let space;
  const place = ({ program, uniforms }, name) => uniforms[name] ??= gl.getUniformLocation(program, name);
  const painter = createCathedral(gl, compile, { small, sky:{ shader:heavens, *prepare() {}, release() {}, give(pass, _, eyes) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, space);
    gl.uniform1i(place(pass, 'nebula'), 0);
    gl.uniform1f(place(pass, 'eyes'), eyes);
  } } });
  /** The whole picture at SECONDS of the shot, for a view of `telescopeAt`. SHUT is the count, 1 when a dim is deepest. */
  function draw(seconds, { from, look, focal }, shut, textures) {
    space = textures.get('space');
    painter.draw(seconds, textures, { ...looks, eye:from, look:[0, 3, 6].map(i => look.slice(i, i+3)), focal, shut });
    // Others clear their sheets without a word about the colour.
    gl.clearColor(0, 0, 0, 0);
  }
  let met = false;
  /** Builds the next parts while the far view is on, for a few milliseconds of each picture. Once all is there, the card meets the programs in a corner that the far view then covers. */
  function meet(view, textures) {
    if (met) return;
    const until = performance.now()+share;
    // As long as the programs are being translated it has nothing to do.
    for (let k=1; !painter.advance(); k++) if (k === partsAtOnce || performance.now() > until) return;
    met = true;
    gl.viewport(0, 0, 16, 9);
    draw(closeFrom, view, 1, textures);
  }
  return { advance:() => painter.advance(), draw, meet, release:painter.release };
}
