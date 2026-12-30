import { clipping, head } from './library-valley-light.mjs';
import { focal as paintedFor, sharedHeavens, skyShader, wholeSkyShader } from '../two-skies-heavens.mjs';
import { compile } from '../shader-program.mjs';

// The Milky Way over the library. It is the sky of "Two Skies" and of "The Other Astronomers", painted by the same module out of more than a million stars, so students find it again. Over the crater it is
// turned around the vertical until it stands over the glowing library and beside the ship when she lights the crater. There is no air, so nothing twinkles, and it stands still while the camera moves.

const degrees = Math.PI/180;
/** In the painting the Milky Way leaves the horizon at this bearing. Here it does so at that HEADING of the crater, see `towards` in library-cameras.mjs. */
const rises = { painted:Math.atan((992-800)/paintedFor), heading:335*degrees }, turn = rises.painted-rises.heading;
/** Behind us the painting is its own mirror image under the horizon. It is tilted so far that the crest of the crater covers that. */
const tilt = 6*degrees;
/** From a way in the crater to a way in the painting, as the three ways of the crater, one after the other. */
const intoPainting = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(([x, y, z]) => {
  const way = [z*Math.cos(turn)+x*Math.sin(turn), y, x*Math.cos(turn)-z*Math.sin(turn)], ahead = [Math.sin(rises.painted), 0, Math.cos(rises.painted)];
  const along = way[0]*ahead[0]+way[2]*ahead[2], tilted = [along*Math.cos(tilt)+y*Math.sin(tilt), y*Math.cos(tilt)-along*Math.sin(tilt)];
  return [0, 1, 2].map(i => way[i]*(i === 1 ? 0 : 1)+(tilted[0]-along)*ahead[i]+(i === 1 ? tilted[1] : 0));
});
/** From where most of the light of the night comes: the way to the middle of the bright arch that stands over the crater, from one side of the horizon to the other. */
const highest = 50*degrees, aside = rises.heading-90*degrees;
export const nightWay = [Math.cos(aside)*Math.cos(highest), Math.sin(highest), Math.sin(aside)*Math.cos(highest)];

const vertex = `${head}
${clipping}
out vec3 way;
void main() {
  vec2 corner=vec2(gl_VertexID == 1 ? 3. : -1.,gl_VertexID == 2 ? 3. : -1.);
  way=look*vec3(corner/lens.xy,-1.);
  gl_Position=vec4(corner,.999999,1.);
}`;
const fragment = `${head}
in vec3 way;
out vec4 color;
uniform vec2 rich; // X how much of the sky a camera shows that is set for the light of this picture, and Y how much of its colour
${skyShader}
${wholeSkyShader}
// The two worlds that one sees from the plain of clip 2 do not stand over this moon.
vec3 onlyStars(vec3 way) { return skyAll(way,-.4)-worldsAt(vec2(atan(way.x,way.z),asin(clamp(way.y,-1.,1.)))); }
void main() {
  vec3 screen=1.-exp(-rich.x*onlyStars(mat3(${intoPainting.flat().map(v => v.toFixed(6)).join(',')})*normalize(way)));
  screen=mix(screen,screen*screen*(3.-2.*screen),.35);
  color=vec4(mix(dot(screen,vec3(.3,.5,.2))*vec3(.72,.86,1.25),screen,rich.y),1.);
}`;

/** What a camera shows of the sky at a moment. It is set for what the picture is about, so the more gold, white or blue light fills the crater, the paler the stars. Beside the shining page, whose numbers one has to
 * read, they are palest. */
const richness = ({ stars, returned, flood, glow, kept, cornersGlow }) => { const pale = 1/(1+.45*returned+.95*flood[3]+.12*glow[0]+1.6*Math.min(1, kept[0]+kept[1])+2.4*cornersGlow); return [.56*stars*pale, .25+.75*pale]; };

export function createHeavens(gl, programs, small) {
  const pass = programs.ask(fragment, vertex), floats = Boolean(gl.getExtension('EXT_color_buffer_float'));
  let shared, steps, given;
  /** Paints for some thousandths of a second. The card has to be done with each step before the next one counts. */
  function paint() {
    shared ??= sharedHeavens(gl, compile, floats ? gl.R11F_G11F_B10F : gl.RGBA8, { smaller:small });
    steps ??= shared.paint();
    const one = floats ? new Float32Array(4) : new Uint8Array(4);
    let done = false;
    for (const until = performance.now()+2; !done && performance.now() < until;) {
      done = steps.next().done;
      if (!done && gl.getParameter(gl.FRAMEBUFFER_BINDING)) gl.readPixels(0, 0, 1, 1, gl.RGBA, floats ? gl.FLOAT : gl.UNSIGNED_BYTE, one);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return done ? undefined : 'again';
  }
  return {
    pass,
    jobs:[paint],
    /** Paints it wherever nothing else stands, as a CAMERA sees it in a picture so many points WIDE. The camera has been told. */
    draw(width, now) {
      const { program } = pass;
      given ??= { program, uniforms:{} };
      shared.give(given, width, 1);
      gl.uniform1f(gl.getUniformLocation(program, 'behind'), 3.34);
      gl.uniform2f(gl.getUniformLocation(program, 'rich'), ...richness(now));
      gl.uniform1f(gl.getUniformLocation(program, 'detail'), Math.log2(4096/1.64*(small ? .5 : 1)*1600/width/now.camera.focal));
      gl.depthMask(false);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.depthMask(true);
    },
    release:() => shared?.release(),
  };
}
