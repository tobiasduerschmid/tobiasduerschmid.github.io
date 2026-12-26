import { fineBuoy, fineFragment } from './buoy-fine.mjs';
import { buoyAt } from './buoy-motion.mjs';
import { isRehearsal } from './first-draws.mjs';
import { createLaunchStage } from './launch-stage.mjs';

// The probe over the mirrors. She comes from the stage of clip 1, once as we see her and once as the plate under her does.
// Each time she is photographed from near and put into the picture as small as she is.
//
// A FLIGHT says, in the coordinates of the plate, where the camera is (eye), its axes to the right, up and ahead (look) and its lens (focal, middle), and for the probe where she is (at), which
// way right, up and ahead are for her (axes), how far she has turned her side to us (turned), what the stage of clip 1 lets her do (pose) and how her engines burn.

const scale = 1/343; // one of her lengths in heights of the camera
// How much larger than in the picture her photograph is taken at most.
const closest = 40;
// So many of her lengths away the photographer stands at most.
const farthest = 3000;
// Her wings are 612 of her lengths wide. All of her has to be on the photograph.
const wingspan = 612*scale*1.9;
const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const unit = v => { const long = Math.hypot(...v); return v.map(x => x/long); };
// Where the star is for her when the lens comes to her: behind her and a little below.
const star = [.18, -.24, -.95];
// And when the net under her opens and all its mirrors throw their light up to her.
const below = [.10, -.93, -.36];

// The stage's picture of the probe holds what the screen shows. Among the light it has to be light again.
const lightShader = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D shot;
uniform vec2 used; // how much of the sheet the photograph fills
uniform float flipped;
uniform vec3 tone; // how much of the light of the net she gets
uniform vec3 hair; // how wide a pixel of the screen is here, and which way the star lies from her
uniform float before; // how much of the star is behind her
void main() {
  vec4 seen = texture(shot,used*vec2(uv.x,mix(uv.y,1.-uv.y,flipped)));
  color = vec4(-log(1.-clamp(seen.rgb,0.,.985))/1.32*mix(tone,vec3(1.),smoothstep(.02,.35,seen.b-seen.r)),min(seen.a,1.));
  if (before > 0.) {
    // The light of the star bends around her outline: a line one pixel of the screen wide, strongest where the edge looks towards the middle of the star.
    vec2 at = used*vec2(uv.x,mix(uv.y,1.-uv.y,flipped)), x = vec2(hair.x,0.), y = vec2(0.,hair.x*16./9.*used.x/used.y);
    vec2 out_ = vec2(texture(shot,at-x).a-texture(shot,at+x).a,texture(shot,at-y).a-texture(shot,at+y).a); float edge = min(1.,length(out_)), to = dot(out_/max(edge,1e-4),hair.yz);
    color.rgb += before*color.a*edge*vec3(6.5,3.3,.95)*(.22+.78*smoothstep(-.35,.8,to));
  }
}`;

/** For a shader: her photograph, at a place of the picture. NEARNESS says how much larger it is, and its mip level. As long as she is tiny one sees the gleam of her engines rather than herself. */
export const herShader = `
vec4 herAt(sampler2D shot, vec2 at, vec2 middle, vec2 nearness) {
  vec2 st = (at-middle)*nearness.x+.5, rim = smoothstep(vec2(0.),vec2(.06),st)*smoothstep(vec2(1.),vec2(.94),st);
  float away = length((at-middle)*vec2(1600.,900.)), gleam = smoothstep(9.,34.,nearness.x);
  return textureLod(shot,st,nearness.y)*rim.x*rim.y+gleam*vec4(vec3(.55,.80,1.25)*(3.4*exp(-away*away/9.)+.60*exp(-away/6.)+.10*exp(-away/20.)),0.);
}`;

/** Where she is in the picture, from 0 to 1 and from below: SIDE 1 for herself, and -1 for her image, which is as far under the plate as she is over it. */
export function spot({ eye, look, focal, middle, probe:{ at } }, side) {
  const to = [at[0], side*at[1], at[2]].map((v, i) => v-eye[i]), [x, y, z] = look.map(axis => dot(axis, to));
  return z < 1 ? [-9, -9] : [.5+(middle[0]+focal*x/z)/1600, .5+(middle[1]+focal*y/z)/900];
}
/** SHARES: how wide her photograph and that of her mirror image are, for a picture one wide. */
export function createPortraits(gl, compile, { shares }) {
  // Her lamps come first in the stage's list of lights. All after them belong to her engines, which go out here.
  let shine;
  const stage = createLaunchStage(gl, (gl_, fragment, vertex) => {
    const said = 'lamp = vec4(tint*shape.y,shape.z);';
    if (!vertex?.includes(said)) return compile(gl_, fragment, vertex);
    return shine = compile(gl_, fragment, vertex.replace(said, 'lamp = vec4(tint*shape.y*(gl_InstanceID > 2 ? engines : 1.),shape.z);').replace('void main(){', 'uniform float engines;\nvoid main(){'));
  }, { pieces:fineBuoy, fragment:fineFragment });
  const light = compile(gl, lightShader), place = ({ program, uniforms }, name) => uniforms[name] ??= gl.getUniformLocation(program, name);
  // What the shadows and the photographs were last made of.
  let room, shaded = '', taken = '';

  function sheet(width, height, format, mips) {
    const image = gl.createTexture(), frame = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, image);
    gl.texStorage2D(gl.TEXTURE_2D, mips, format, width, height);
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, mips > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0);
    return { image, frame, width, height };
  }

  /** Makes the sheets for a picture so many pixels wide. DENSE, with several samples a pixel and with depth, and SPARE
      are larger ones that nobody needs while she is photographed. */
  function furnish(picture, dense, spare) {
    const [own, mirrored] = shares.map(share => [Math.round(picture*share), Math.round(picture*share*9/16)]);
    room = { shot:spare, own:sheet(...own, gl.RGBA16F, 7), mirrored:sheet(...mirrored, gl.RGBA16F, 7), dense };
    taken = '';
  }

  // She flies ahead of us and a little to the left: her back with the dish turns to us.
  function posture({ probe:{ axes, pose, turned, fromBelow = 0 } }) {
    const c = Math.cos(turned), s = Math.sin(turned), onPlate = ([x, y, z]) => [0, 1, 2].map(i => x*axes[0][i]+y*axes[1][i]+z*axes[2][i]), spun = ([x, y, z]) => onPlate([c*x-s*z, y, s*x+c*z]);
    const aft = spun(unit([.60, .10, -.80])), wings = unit(cross(spun([.20, 1, 0]), aft)), top = cross(aft, wings), hub = buoyAt('rings', pose).parts.hub;
    const toHers = v => { const own = [wings, top, aft].map(axis => dot(axis, v)); return [0, 1, 2].map(i => own[0]*hub.basis[i]+own[1]*hub.basis[3+i]+own[2]*hub.basis[6+i]); };
    const onStar = onPlate(unit(star.map((v, i) => v+(below[i]-v)*fromBelow)));
    return { hub, toHers, onStar, star:toHers(onStar) };
  }

  function shoot(target, textures, { eye:ours, look, focal, probe:{ at, pose, engines, size = 1, lit = 1, fromBelow = 0, before = 0 } }, { hub, toHers, star, onStar }, closer, mirrored) {
    gl.useProgram(shine.program);
    gl.uniform1f(place(shine, 'engines'), engines);
    // In the mirror one sees what an eye under the plate would see, upside down.
    const [x, y, z] = ours, eye = mirrored ? [x, -y, z] : ours, above = mirrored ? look[1].map((v, i) => i === 1 ? v : -v) : look[1];
    const ahead = unit(at.map((v, i) => v-eye[i])), right = unit(cross(above, ahead)), up = cross(ahead, right);
    // Her stage tells depths apart only near by. So she is photographed from no farther than that, with a shorter lens. From there on she looks the same from everywhere.
    const way = at.map((v, i) => v-eye[i]), stands = Math.min(1, farthest*scale*size/Math.hypot(...way));
    const from = toHers(way.map(v => -v*stands/scale/size)).map((v, i) => v+hub.origin[i]), { width, height:high } = target, { shot, dense } = room;
    gl.bindFramebuffer(gl.FRAMEBUFFER, dense);
    gl.viewport(0, 0, width, high);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // The fire lies under her.
    stage.draw('rings', pose, textures, { from, look:[right, up, ahead].flatMap(toHers), focal:focal*closer*stands, star, free:.55, away:1, fallen:0, more:{ before, under:Math.max(before, fromBelow) } });
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, dense);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, shot.frame);
    gl.blitFramebuffer(0, 0, width, high, 0, 0, width, high, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.frame);
    gl.useProgram(light.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, shot.image);
    gl.uniform1i(place(light, 'shot'), 0);
    gl.uniform2f(place(light, 'used'), width/shot.width, high/shot.height);
    gl.uniform3f(place(light, 'tone'), ...[.46, .52, .70].map((v, i) => (v+(1-v)*lit)*(1+[.6, .42, .16][i]*fromBelow)));
    const toStar = [right, up].map(axis => dot(axis, onStar)), long = Math.hypot(...toStar) || 1;
    gl.uniform3f(place(light, 'hair'), closer/gl.drawingBufferWidth*width/shot.width, ...toStar.map(v => v/long));
    gl.uniform1f(place(light, 'before'), before);
    gl.uniform1f(place(light, 'flipped'), mirrored ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, target.image);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  return {
    /** Makes a piece of the stage. True once all is there. */
    advance:() => stage.advance(),
    furnish,
    /** What her photographs and her shadows show counts no more. The next picture takes them anew. */
    forget() { shaded = taken = ''; },
    /** Takes the photographs for a moment of the flight, that of her image only if it is IN_MIRROR. Each comes with its nearness for `herAt`. */
    take(flight, textures, inMirror = true) {
      const { eye, look, focal, probe } = flight, far = dot(probe.at.map((v, i) => v-eye[i]), look[2]), closer = Math.max(1, Math.min(closest, 1600/(wingspan*(probe.size ?? 1)*focal/Math.max(1, far)))), stands = posture(flight);
      // Until we fly up to her she holds still, and so do her photographs.
      const holds = [probe.pose, probe.turned, (probe.fromBelow ?? 0).toFixed(3)].join(), near = v => v.toFixed(4), shows = [holds, inMirror, near(eye[1]), ...probe.at.map((v, i) => near(v-eye[i])), ...look.flat().map(near), focal, probe.engines, probe.size, (probe.lit ?? 1).toFixed(3), (probe.before ?? 0).toFixed(3)].join();
      if (shaded !== holds) stage.expose('rings', probe.pose, { star:stands.star });
      if (taken !== shows) {
        shoot(room.own, textures, flight, stands, closer, false);
        if (inMirror) shoot(room.mirrored, textures, flight, stands, closer, true);
      }
      // In a rehearsal most is left out, and nothing of it may stay.
      if (isRehearsal(gl)) shaded = taken = ''; else { shaded = holds; taken = shows; }
      const [own, mirrored] = shares.map(share => [closer, Math.max(0, Math.log2(closer*share)-.2)]);
      return { own:{ image:room.own.image, nearness:own }, mirrored:{ image:room.mirrored.image, nearness:mirrored } };
    },
  };
}
