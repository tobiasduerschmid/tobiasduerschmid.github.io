// The well below the last storey that has walls of its own. It goes down for kilometres: gallery under gallery, each smaller than the one before, broken where a cleft opens, the clefts as dark lines that run together, and at last only a blue haze. All of
// it is worked out for each pixel of one disc that closes the hall below, from where the look through that pixel meets the wall of the well.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { hallLight } from './archive-hall-light.mjs';
import { cleft, hoop, pier, real, storeyAt, well } from './hall-measures.mjs';

const vertex = 'varying vec3 vPlace; void main() { vPlace=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vPlace,1.); }';
const fragment = `
varying vec3 vPlace; uniform float pixelWide;
${hallLight}
const float apart=${real(well.storey*hoop.storeys)}, bayWide=${real(2*Math.PI/well.bays)}, endsAt=${real(well.top)};
float chance(float n) { return fract(sin(n*12.9898)*43758.5453); }
// How much of a pixel lies in a line that is THICK metres wide and OFF metres away. FOOT is what the pixel covers.
float lineAt(float off,float thick,float foot) { float wide=max(thick,foot); return min(thick/foot,1.)*(1.-smoothstep(.35*wide,.75*wide,abs(off))); }
void main() {
  vec3 way=normalize(vPlace-cameraPosition); vec2 from=cameraPosition.xz; float level=max(length(way.xz),1e-4); vec2 to=way.xz/level;
  // Whoever looks through a cleft past the edge of the well sees only rock.
  if (length(vPlace.xz) > wellRadius) { gl_FragColor=vec4(inTheAir(vec3(.0004,.0009,.003),min(distance(vPlace,cameraPosition),105.)),1.); return; }
  float along=dot(from,to), out_=-along+sqrt(max(along*along+wellRadius*wellRadius-dot(from,from),0.)), steep=-way.y/level, down=out_*steep, far_=out_/level; vec3 at=vec3(from.x+to.x*out_,cameraPosition.y-down,from.y+to.y*out_);
  // A pixel covers more and more of the wall, the more it is seen from above.
  float wide=far_*pixelWide, foot=wide*sqrt(1.+steep*steep), angle=atan(-at.z,at.x), bay=angle/bayWide, aside=abs(fract(bay+.5)-.5)*bayWide*wellRadius;
  float dark=1.-smoothstep(${real(cleft.half)}-wide,${real(cleft.half)}+wide,aside), post=smoothstep(${real(Math.PI*well.radius/well.bays-pier.half)}-wide,${real(Math.PI*well.radius/well.bays-pier.half)}+wide,aside);
  float left=.55*exp(-max(${real(well.top-well.storey*18)}-at.y,0.)/420.);
  // The walls: blue, no storey and no bay like the other, and warmer on the side of the gold.
  float storey_=(endsAt-at.y)/${real(well.storey)}, tells=1.-smoothstep(.3,.9,foot/${real(well.storey)}), own=mix(.5,chance(floor(storey_)*7.+floor(bay+.5)*31.),tells); vec3 warm=goldLight*brightSide(at)*exp(at.y/52.);
  vec3 wall=(nightLight*mix(.0012,.0034,smoothstep(88.,150.,-at.y))*(.35+1.1*own)+warm*vec3(1.,.95,.9)*.000022)*(1.-.92*dark)*(1.-.55*post);
  // The galleries stand out of the wall by more than half a metre, so from above one sees their floor, and below them the shade they throw. No piece of one is as light as the next, and where a cleft opens they are gone.
  float nth=(${real(storeyAt(hoop.first))}-at.y)/apart, k=floor(nth+.5), off=(nth-k)*apart, broad=.60*steep, single=1.-smoothstep(.22,.55,foot/apart), piece=chance(k*5.+floor(angle*19.)*3.), stands=mix(1.,(1.-.85*dark)*(1.-.35*post),single);
  float shines=.5+.5*cos(angle-1.1-1.3*chance(k)), lit=.20+.55*shines*shines*shines, floor_=mix(min(broad/apart,1.),lineAt(off,broad,foot),single)*stands, shade=lineAt(off-.85*broad,broad,foot)*single;
  vec3 light=wall*(1.-.30*shade), ring=(nightLight.b*vec3(.40,.60,1.)*.0105+warm*vec3(1.,.72,.34)*.00009)*lit*mix(.70,1.15,mix(.5,piece,single));
  light=mix(light,ring,min(floor_,1.)*.32)*left;
  // The farther down, the more there is only the gas between. It holds the little light of the night, so the well gets no darker on its way down but bluer and paler, until nothing stands out any more.
  float haze=1.-exp(-max(far_-52.,0.)*max(far_-52.,0.)/(far_+200.)/95.); light=mix(light,(nightLight*.0068+moonLight*.0016+warm*vec3(1.,.62,.28)*.000020)*vec3(1.9,1.35,1.),haze);
  gl_FragColor=vec4(inTheAir(light,min(far_,105.)),1.);
}`;
/** What closes the hall below, at the height LOW, in the light of UNIFORMS, see archive-hall-light.mjs. It is WIDE metres from its middle to its edge. */
export function createDeep(uniforms, low, wide) {
  const deep = new T.Mesh(new T.CircleGeometry(wide, 48).rotateX(-Math.PI/2).translate(0, low, 0), new T.ShaderMaterial({ uniforms, vertexShader:vertex, fragmentShader:fragment, side:T.DoubleSide }));
  deep.name = 'the deep';
  return deep;
}
