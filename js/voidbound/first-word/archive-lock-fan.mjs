import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { lock, ring } from './glass-lock-measures.mjs';
import { real } from './glass-measures.mjs';

// The light that falls out of the lock into the gas under it. The room is lit from its middle, and the petals of its floor stand in the way of this light. So while the flower opens, a star of rays goes down from the gaps between them, gets wider, and at last becomes one round shaft.
// The shadow of the petals is worked out for each place: the lamp of the room hangs on the axis, so only that petal can stand before a place which hangs on its own side.

/** From where the room is lit, how far down one still sees the light, how wide its shaft may get, and how many places of it a look asks. */
const from = 1.15, deep = 6.2, wide = 3.4, places = 14;

/** The shaft as a part of the lock: a mesh that takes TURNS from SHARED, how far each petal hangs down, and `shines(share)`. */
export function createFan(shared) {
  const strong = { value:0 }, shape = new T.CylinderGeometry(wide, wide, deep, 48, 1).translate(0, -deep/2-.02, 0);
  const mesh = new T.Mesh(shape, new T.ShaderMaterial({ uniforms:{ turns:shared.turns, strong }, side:T.BackSide, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:'varying vec3 at, eye; void main(){ at=position; eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader:`varying vec3 at, eye; uniform float turns[${lock.stems}], strong;
      const float inner=${real(ring.inner)}, sector=${real(2*Math.PI/lock.stems)}, slope=${real(Math.tan(Math.PI/lock.stems))};
      // How much of the light of the room gets to a place under it.
      float reaches(vec3 p) {
        float r=length(p.xz), around=atan(-p.z,p.x)/sector, off=(fract(around)-.5)*sector, turn=turns[int(mod(floor(around)+${real(lock.stems)},${real(lock.stems)})+.5)%${lock.stems}], falls=p.y-${real(from)}, soft_=.03+.05*max(-p.y,0.);
        // Through the opening of the floor, and past the lower edge of the ring.
        float atFloor=r*${real(from)}/-falls, atEdge=r*(${real(from)}+.50)/-falls, through=(1.-smoothstep(inner-soft_,inner+soft_,atFloor))*(1.-smoothstep(1.20-soft_,1.20+soft_,atEdge));
        // Where the way from the lamp to here crosses the plane of its petal, and whether it hits it there: BACK from the hinge, and ASIDE of its middle line.
        vec2 n=vec2(-sin(turn),cos(turn)), d=vec2(r*cos(off),falls); float t=dot(n,vec2(inner,-${real(from)}))/dot(n,d), back=dot(vec2(inner,-${real(from)})-t*d,vec2(cos(turn),sin(turn))), aside=abs(t*r*sin(off)), half_=(inner-back)*slope;
        float hits=step(0.,t)*step(t,1.)*step(-.02,back)*(1.-smoothstep(half_,half_+soft_,aside))*step(back,inner);
        // While it is shut there is no gap, however soft its edge is.
        return through*(1.-hits)*smoothstep(.01,.20,turn);
      }
      void main(){
        vec3 way=normalize(at-eye); float a=dot(way.xz,way.xz), b=dot(eye.xz,way.xz), c=dot(eye.xz,eye.xz)-${real(wide**2)}, e=max(b*b-a*c,0.); vec2 t=a > 1e-6 ? vec2(-b-sqrt(e),-b+sqrt(e))/a : vec2(0.,99.), h=(vec2(-${real(deep)},-.03)-eye.y)/(abs(way.y) < 1e-4 ? 1e-4 : way.y);
        t=vec2(max(max(t.x,min(h.x,h.y)),0.),min(t.y,max(h.x,h.y))); if (t.y <= t.x) discard;
        // Each pixel begins a little elsewhere, so that one does not see the steps.
        float begin=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), long_=(t.y-t.x)/${real(places)}, sum=0.;
        for (int i=0;i<${places};i++) {
          vec3 p=eye+way*(t.x+(float(i)+begin)*long_), to=p-vec3(0.,${real(from)},0.); float far2=dot(to,to), ahead=dot(-way,to)*inversesqrt(far2);
          // Gas throws most of the light on ahead, so it is brightest where we look up into it. Down in the deep it loses itself. Before the opening itself there is only a breath of it, or one would not see into the room.
          sum+=reaches(p)*(.16+.84*pow(max(.5+.5*ahead,0.),4.))/far2*smoothstep(-${real(deep)},-${real(deep*.45)},p.y)*mix(.10,1.,smoothstep(.45,1.45,length(p.xz)));
        }
        // Gas is never even: thicker veils and thinner ones lie round the shaft, and one sees the metal behind it here more and there less.
        float round_=atan(way.z,way.x), veils=.62+.22*sin(round_*3.+1.1)+.16*sin(round_*7.-.6+4.*way.y)+.12*sin(round_*13.+2.3);
        gl_FragColor=vec4(vec3(.72,.87,1.)*strong*sum*long_*veils,1.);
      }` }));
  Object.assign(mesh, { renderOrder:6, frustumCulled:false });
  return { mesh, shines(share) { strong.value = share; mesh.visible = share > 0; } };
}
