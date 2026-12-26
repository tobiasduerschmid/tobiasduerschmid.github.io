import { inShot, phrase } from './clip-clock.mjs';
import { createCathedral } from './cathedral.mjs';

// Low over the star's shell in clip 1. The frame is that of cathedral-shape.mjs: the star in the middle, the shell with
// the radius 1, and we glide over the pole, from where the open mirrors are seen from their edges and the star shines through.

/** When this picture is on the screen, by the clock of the shot. */
export const closeFrom = inShot('plates', phrase(3)), closeTo = inShot('plates', phrase(4));

// Nobody knows yet that the plates are mirrors. So the night behind the shell has its stars and its gas, but what the plates
// show of it is only a breath of colour. BLUR is below 0 for whoever looks at the sky itself.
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
// How the way of the camera lies over the shell: tilted away from the pole and then turned around it. So a rose window passes
// below us on the left, the great arches that meet in it sweep over the star, and at last the round horizon of the shell rises.
const lies = { heading:.42, tilt:-.35 };
const [c, s, d, t] = [Math.cos(lies.heading), Math.sin(lies.heading), Math.cos(lies.tilt), Math.sin(lies.tilt)];
const overShell = ([x, y, z]) => { const high = y*d-z*t, along = z*d+y*t; return [x*c+along*s, high, along*c-x*s]; };
/** Here the lens of the film adds its glare too, so the picture is a little darker. No plate throws a clear piece of the star to us, see above. */
const look = { starGain:.5, exposure:.7, seams:.8, flash:.2, vague:true, calm:1 };

/** Draws the shell from close by. Its parts are built step by step. */
export function createFlyby(gl, compile, { small = false } = {}) {
  let space;
  const place = ({ program, uniforms }, name) => uniforms[name] ??= gl.getUniformLocation(program, name);
  const painter = createCathedral(gl, compile, { small, sky:{ shader:heavens, *prepare() {}, release() {}, give(pass, _, eyes) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, space);
    gl.uniform1i(place(pass, 'nebula'), 0);
    gl.uniform1f(place(pass, 'eyes'), eyes);
  } } });
  /** The whole picture at SECONDS of the shot. SHUT is the count, 1 when a dim is deepest. */
  function draw(seconds, { from, look:axes, focal }, shut, textures) {
    space = textures.get('space');
    painter.draw(seconds, textures, { ...look, eye:overShell(from), look:[0, 3, 6].map(i => overShell(axes.slice(i, i+3))), focal, shut });
    // Others clear their sheets without a word about the colour.
    gl.clearColor(0, 0, 0, 0);
  }
  let met = false;
  /** Builds the next part while the far view is on. Once all is there, the card meets the programs in a corner that the far view then covers. */
  function meet(view, textures) {
    if (met || !painter.advance()) return;
    met = true;
    gl.viewport(0, 0, 16, 9);
    draw(closeFrom, view, 1, textures);
  }
  return { advance:() => painter.advance(), draw, meet, release:painter.release };
}
