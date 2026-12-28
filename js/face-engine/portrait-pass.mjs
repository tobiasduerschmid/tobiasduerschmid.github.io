import { completion } from './card.mjs';
import { actorVertex, actorFragment } from './shaders.mjs';
import { profileUniforms } from './profile.mjs';
import { noseUniforms } from './nose-paint.mjs';
import { partsUniforms } from './face-parts.mjs';
import { chestRise } from './pose-units.mjs';

// The torso, the eyes and the hair have a program each, by their number in the
// mesh. The skin's program paints everything else. In one program for all of
// it every pixel would reserve room for the most complicated part, and a
// portrait would take twice as long. All of them share one vertex shader, so
// that they agree on the edges between the parts.
const surfaces = { skin:undefined, torso:10, eyes:1, hair:8 };

// What only a film or only its lifelike portraits have.
const wantedBy = lifelike => (lifelike ? '#define LIFELIKE\n' : '')+(lifelike === undefined ? '' : '#define FILMED\n');
const having = (source, wanted) => source.replace('\n','\n'+wanted);
const fragmentFor = (surface, lifelike) => having(actorFragment,wantedBy(lifelike)+(surface===undefined ? '' : '#define ONLY_SURFACE '+surface.toFixed(1)+'\n'));

function link(gl, vertex, fragment) {
  const program = gl.createProgram();
  for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  return program;
}

// Whatever is made once for a context, for the plain and for the lifelike portrait of a film, and for the game. It goes with the context.
function perContext(make) {
  const kept = [new WeakMap(),new WeakMap(),new WeakMap()];
  return (gl, lifelike) => {
    const made = kept[lifelike === undefined ? 2 : Number(lifelike)];
    if (!made.has(gl)) {
      made.set(gl,make(gl,lifelike));
      gl.canvas.addEventListener('webglcontextlost', () => made.delete(gl), { once:true });
    }
    return made.get(gl);
  };
}

// Starts all of them before anybody asks for the first, so that a driver can
// work on them side by side.
const start = perContext((gl, lifelike) => {
  const programs = Object.entries(surfaces).map(([part,surface]) => [part,link(gl,having(actorVertex,wantedBy(lifelike)),fragmentFor(surface,lifelike))]);
  return { programs, complete:programs.map(([,program]) => completion(gl,program)) };
});

/** Compiles the programs. The page goes on meanwhile, with a `pause` between two questions. */
export async function preparePrograms(gl, pause, lifelike) {
  const { complete } = start(gl,lifelike);
  for (const done of complete) while (!gl.isContextLost() && !done()) await pause();
}

// Compile once for all portraits and atlases in the same context.
const portraitPrograms = perContext((gl, lifelike) => {
  const { programs } = start(gl,lifelike);
  const failed = programs.filter(([,program]) => !gl.getProgramParameter(program,gl.LINK_STATUS));
  if (!failed.length) return Object.fromEntries(programs);
  console.error(gl.getProgramInfoLog(failed[0][1]));
  for (const [,program] of programs) gl.deleteProgram(program);
  return null;
});

// Texture units of a portrait. The material binds 3 and 4, the nose 6, the teeth and lids 7.
export const units = { plate:0, silhouette:1, fields:2, eyeLayers:5 };

/**
 * What a lifelike eye mirrors if a light says nothing about it: the lamp itself, a small soft disc. AT is its place and half its width and height in
 * radii of the iris, LOOK the softness of its edge, how much brighter its middle is, girders across it, and how much it slants. WORLD is a
 * surface under it, and at what height its edge lies.
 */
function lampIn(light) {
  const [x,y] = light?.direction ?? [0,-1], key = light?.key ?? [0,0,0], far = .43/Math.max(.01,Math.hypot(x,y)), bright = Math.max(...key,.05);
  return { at:[x*far,y*far,.14,.14], look:[.4,1,0,0], colour:key.map(v => .8*Math.min(1,bright)*(.6*v/bright+.4)), world:[0,0,0,.2] };
}

function portraitPass(gl, program, columns, material) {
  const profile = profileUniforms(gl,program,columns), nose = noseUniforms(gl,program,6), parts = partsUniforms(gl,program,7);
  const names = ['headroom','isolate','anatomy','inspection','silhouetteLod','lean','chest','radioFeed',
    'sourceDirection','sourceColor','cabinFill','behind','modelled','dental','tongue','shaping','lips','look','posture','pivot',
    'neckBase','neckTop','neckTurn','skullTurn','mandible','tissue','orbit','headTurn','jawJoint','mood','mouthFrame','nose','overLid','hairLag','trunk','swallow','awake','knit','eyeLight','mirrorAt','mirrorLook','mirrorColour','mirrorWorld'];
  const at = Object.fromEntries(names.map(name => [name,gl.getUniformLocation(program,name)]));
  const eyeFrames = gl.getUniformLocation(program,'eyeFrames[0]');
  gl.useProgram(program);
  for (const [name,unit] of Object.entries(units)) gl.uniform1i(gl.getUniformLocation(program,name),unit);
  /** Selects this program and hands it the face, its pose and its light. */
  function begin({ face, mesh, pose, gaze, view, light }) {
    gl.useProgram(program);
    material(program,face.model.view);
    profile(face);
    nose(face);
    parts(face.parts);
    gl.uniform4fv(eyeFrames,mesh.eyes.frames);
    gl.uniform2fv(at.overLid,mesh.eyes.overLid);
    gl.uniform1f(at.headroom,view.headroom);
    gl.uniform1f(at.silhouetteLod,view.silhouetteLod);
    gl.uniform1i(at.isolate,view.isolate);
    gl.uniformMatrix3fv(at.anatomy,false,mesh.axes);
    gl.uniform2f(at.inspection,view.inspect ? 1 : 0,view.inspect?.yaw ?? 0);
    if (view.isolate) {
      gl.uniform1f(at.radioFeed,view.radio ? 1 : 0);
      gl.uniform2fv(at.sourceDirection,light?.direction ?? [0,-1]);
      gl.uniform3fv(at.sourceColor,light?.key ?? [0,0,0]);
      gl.uniform3fv(at.cabinFill,light?.fill ?? [1,1,1]);
      gl.uniform3fv(at.behind,light?.rim ?? [.36,.48,.6]);
      gl.uniform1f(at.modelled,light?.modelled ?? 0);
      gl.uniform3fv(at.eyeLight,light?.eyes ?? [0,0,0]);
      const mirrors = light?.mirrors ?? lampIn(light);
      gl.uniform4fv(at.mirrorAt,mirrors.at);
      gl.uniform4fv(at.mirrorLook,mirrors.look);
      gl.uniform3fv(at.mirrorColour,mirrors.colour);
      gl.uniform4fv(at.mirrorWorld,mirrors.world);
    }
    gl.uniform1f(at.lean,pose.lean ?? 0);
    gl.uniform2f(at.chest,chestRise*(pose.breath-.5),pose.lean ?? 0);
    gl.uniform2fv(at.pivot,face.temple);
    gl.uniform3fv(at.neckBase,mesh.joints.base);
    gl.uniform3fv(at.neckTop,mesh.joints.atlas);
    gl.uniformMatrix3fv(at.neckTurn,false,gaze.head.neck);
    gl.uniformMatrix3fv(at.skullTurn,false,gaze.head.skull);
    gl.uniform4fv(at.jawJoint,face.joint);
    gl.uniform4fv(at.nose,face.nose);
    gl.uniform2fv(at.mouthFrame,mesh.mouthFrame);
    gl.uniform1f(at.dental,pose.dental ?? 0);
    gl.uniform1f(at.tongue,pose.tongue ?? 0);
    gl.uniform4f(at.shaping,pose.pucker ?? pose.round,pose.funnel ?? 0,pose.dimple ?? 0,pose.compression ?? 0);
    // A gesture can land on top of an already smiling performance.
    // Once the cheek is high, the corner has little travel left or the
    // skin buckles under the nose. Keep its small movements unscaled.
    const pull = view.isolate ? Math.max(0,pose.smile-.27) : 0;
    const room = face.sideLit ? .37 : .53;
    const smile = pose.smile-pull+room*Math.tanh(pull/room);
    const asymmetry = (pose.asymmetry ?? 0)/(1+.86*pull);
    gl.uniform4f(at.lips,pose.jaw,pose.wide,pose.round,smile);
    gl.uniform3f(at.mandible,pose.mandible ?? pose.jaw,pose.lateral ?? 0,pose.forward ?? 0);
    gl.uniform4f(at.tissue,pose.raise ?? 0,pose.depress ?? 0,asymmetry,pose.cheekPull ?? pose.wide);
    gl.uniform4f(at.orbit,pose.squint ?? 0,pose.arch ?? 0,pose.tilt ?? 0,gaze.lid);
    gl.uniform3f(at.mood,pose.inner ?? 0,pose.press ?? 0,pose.incline ?? 0);
    gl.uniform4f(at.look,...gaze.look,pose.blink,pose.brow);
    gl.uniform2fv(at.headTurn,gaze.counter);
    gl.uniform2fv(at.hairLag,pose.hairLag ?? [0,0]);
    gl.uniform1f(at.trunk,pose.trunk ?? 0);
    gl.uniform1f(at.awake,pose.awake ?? 0);
    gl.uniform3fv(at.knit,pose.knit ?? [0,0,0]);
    gl.uniform2fv(at.swallow,pose.swallow ?? [0,0]);
    gl.uniform3f(at.posture,pose.nod,pose.turn,pose.breath);
  }
  /** Selects the program again for more of the same face. */
  begin.resume = () => gl.useProgram(program);
  return begin;
}

/** The passes of a portrait by the part they paint: torso, eyes, hair, and skin for all the rest. */
export function portraitPasses(gl, columns, material, lifelike) {
  const programs = portraitPrograms(gl,lifelike);
  return programs && Object.fromEntries(Object.entries(programs)
    .map(([part,program]) => [part,portraitPass(gl,program,columns,material)]));
}
