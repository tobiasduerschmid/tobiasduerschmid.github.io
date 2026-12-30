// The gas that has stood in the lock. As soon as the pane has gone far enough aside it bursts up through the opening, at the two who bow over it: clouds that shoot up, swell, tear and get thin, white where the light from below or her lamp meets them, and dark on the
// side away from it. Outside there is nothing that could hold it, so it is gone as fast as it has come.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { untouched } from './archive-dust-traces.mjs';

/** The same numbers in every showing, 0 to 1. */
const chance = n => { const x = Math.sin(n*83.7+6.1)*43758.5453; return x-Math.floor(x); };
/** So many clouds, and for so many seconds the lock blows. */
const many = 44, blows = .52;

/**
 * The gas as a mesh with `live(seconds, lights)`, where LIGHTS are the lamp over the opening and the light below it. BEGINS is the second of the first cloud, ENDS that in which we are in the lock, EDGEAT(second) the right end of the pane then, RIGHT that of the opening, and BACK and FRONT are its two other ends, in the axes of
 * three.js.
 */
export function createLockGas({ begins, ends, edgeAt, right, back, front }) {
  const shape = new T.InstancedBufferGeometry(), from = [], way = [], about = [];
  for (let i = 0; i < many; i++) {
    const leaves = begins+blows*(i/many)**.85, edge = edgeAt(leaves), across = chance(i+.2), deep = chance(i+.5);
    from.push(edge+(right-edge)*(.20+.62*across), -.62-.10*chance(i+.7), back+(front-back)*(.12+.76*deep));
    // It goes up in one jet and spreads once it is out.
    way.push((across-.5)*1.3-.25*chance(i+.33), 2.7+1.5*chance(i+.9), (deep-.5)*1.1);
    about.push(leaves, .75+.6*chance(i+.4), 40*chance(i+.6), .55+.45*chance(i+.8));
  }
  shape.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  shape.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, list, size] of [['from', from, 3], ['way', way, 3], ['about', about, 4]]) shape.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(list), size));
  shape.instanceCount = many;
  const uniforms = { clock:{ value:0 }, left:{ value:1 }, lampAt:{ value:new T.Vector3() }, lamp:{ value:0 }, belowAt:{ value:new T.Vector3() }, below:{ value:0 } }, material = new T.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, premultipliedAlpha:true, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    vertexShader:`attribute vec3 from, way; attribute vec4 about; uniform float clock; varying vec2 on; varying vec3 middle; varying vec4 is; varying float wide;
      void main() {
        float t=max(0.,clock-about.x), slows=(1.-exp(-2.1*t))/2.1; on=position.xy; middle=from+way*slows; wide=about.y*(.075+.36*(1.-exp(-2.6*t)));
        // Older clouds are thinner: the same gas fills more and more room.
        is=vec4(t,about.z,about.w*smoothstep(0.,.05,t)*exp(-3.2*t),1.); vec4 at=viewMatrix*vec4(middle,1.); at.xy+=on*wide*vec2(1.,1.12); gl_Position=projectionMatrix*at;
        // A cloud is as deep as it is wide. So it lies over whatever is in it, and it rolls over the edge of the pane and over the beam, which would cut it off straight.
        vec4 before=projectionMatrix*vec4(at.xy,at.z+1.25*wide,1.); gl_Position.z=before.z/before.w*gl_Position.w; if (t <= 0.) gl_Position=vec4(9.,9.,9.,1.);
      }`,
    fragmentShader:`varying vec2 on; varying vec3 middle; varying vec4 is; varying float wide; uniform vec3 lampAt, belowAt; uniform float lamp, below, left; ${untouched}
      // How far out the cloud reaches here. It is torn, and its rags drift down along it, because its middle goes faster.
      float torn(vec2 q) { q=q*1.7+vec2(is.y,is.y*.7+is.x*1.6); return .52*cloudy(q)+.28*cloudy(q*2.3+4.)+.14*cloudy(q*5.1+9.)+.06*cloudy(q*11.); }
      void main() {
        float r=length(on);
        float here=torn(on), body=1.-r+(here-.5)*1.5, thick=smoothstep(.12,.85,body)*is.z*(1.-smoothstep(.80,1.,r));
        // Its form: a ball with the bumps of the rags, in the axes of our picture and then in those of the world.
        vec2 bumps=vec2(torn(on+vec2(.05,0.))-here,torn(on+vec2(0.,.05))-here)*9.; vec3 n=normalize(vec3(on*.9-bumps,sqrt(max(.05,1.-r*r)))); n=normalize((vec4(n,0.)*viewMatrix).xyz);
        vec3 there=middle+n*wide*.6, toLamp=lampAt-there, toBelow=belowAt-there; float far1=dot(toLamp,toLamp), far2=dot(toBelow,toBelow);
        // Gas is no wall: some of the light goes round it, and through its thin border.
        float one=.10+.90*smoothstep(-.10,.95,dot(n,normalize(toLamp))), two=.05+.95*smoothstep(-.10,1.,dot(n,normalize(toBelow))), hides=1.-exp(-1.18*thick*left);
        gl_FragColor=vec4((vec3(1.,.965,.90)*below*two/(.3+far2)*.025+vec3(.80,.91,1.)*lamp*one/(.10+far1)*.0023+vec3(.006,.012,.034))*hides,hides);
      }`,
  });
  return Object.assign(new T.Mesh(shape, material), {
    frustumCulled:false, renderOrder:20,
    live(seconds, [over, under]) {
      uniforms.clock.value = seconds;
      this.visible = seconds > begins;
      // The lock is soon empty, and it is dark in there when we go in.
      uniforms.left.value = 1-.68*Math.min(1, Math.max(0, (seconds-ends+.30)/.30));
      uniforms.lampAt.value.copy(over.position);
      uniforms.lamp.value = over.intensity;
      uniforms.belowAt.value.copy(under.position);
      uniforms.below.value = under.intensity;
    },
  });
}
