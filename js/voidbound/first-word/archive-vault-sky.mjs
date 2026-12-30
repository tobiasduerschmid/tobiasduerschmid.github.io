// The nacre is in the blue glass, behind the ribs. The same inclined
// spiral puts individual points on the curved fields and lights up the
// enamel between them. Nothing is attached to the camera.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { eye, real, well } from './hall-measures.mjs';
import { onField } from './archive-hall-plan.mjs';

const nucleus = [-10.15, -6.63], axis = [.6, .8], inclination = .44;
const round = 2*Math.PI, winding = 3.8, offset = -.69;
const two = v => 'vec2('+v.map(real).join(',')+')';

export const inTheFields = `
uniform float skyLight;
float starHash(vec2 p) {
  vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));
  h+=dot(h,h.yzx+19.19);
  return fract((h.x+h.y)*h.z);
}
float starNoise(vec2 p) {
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(starHash(i),starHash(i+vec2(1,0)),f.x),
             mix(starHash(i+vec2(0,1)),starHash(i+1.),f.x),f.y);
}
// Filter the dust at its apparent size. Fine detail fades to its local
// average before a step between frames can turn it into crawling specks.
float starCloud(vec2 p,float foot) {
  float sum=0., w=.51;
  for(int i=0;i<5;i++){
    sum+=w*mix(starNoise(p),.5,smoothstep(.28,.9,foot));
    p=mat2(1.76,1.21,-1.21,1.76)*p+vec2(3.,16.);
    foot*=2.14; w*=.5;
  }
  return sum;
}
vec3 galaxy(vec3 place,float foot) {
  vec2 v=place.xz-${two(nucleus)}, dir=${two(axis)};
  vec2 p=vec2(dot(v,dir),dot(v,vec2(-dir.y,dir.x))/${real(inclination)});
  float r=length(p);
  if (r>18.) return vec3(0.);
  float fine=starCloud(v*2.1,foot*2.1), wide=starCloud(p*.47,foot*.88);
  float radial=r+.86*(wide-.5)+.37*(fine-.5);
  float phase=atan(p.y,p.x+.00001)-${real(winding)}*log(1.+max(radial,.0)*.52)-(${real(offset)});
  float arms=.5+.5*cos(2.*phase+.62*(wide-.45));
  float obscured=.34+.66*smoothstep(.16,.68,wide+.54*(fine-.45));
  float broken=.56+1.08*smoothstep(.27,.79,fine);
  float lane=pow(.5+.5*cos(2.*phase-.59),12.)*smoothstep(1.,3.,r);
  vec3 cream=vec3(1.,.71,.39), hot=vec3(1.,.89,.66);
  vec3 blue=mix(vec3(.13,.34,1.16),vec3(.49,.82,1.42),smoothstep(.37,.63,wide));
  vec3 core=hot*(.65*exp(-1.5*r*r)) + cream*(.74*exp(-.43*r));
  vec3 band=blue*(.057+.87*pow(arms,3.))*exp(-.19*r)*broken;
  vec3 dust=mix(cream,blue,.61)*.044*exp(-.19*r)*wide;
  return skyLight*(core+band+dust)*obscured*(1.-.78*lane)*(1.-smoothstep(11.,18.,r));
}`;

function randomStar() {
  let a = 157;
  return () => {
    a = a+0x6D2B79F5 >>> 0;
    let t = Math.imul(a^a >>> 15, a|1);
    t ^= t+Math.imul(t^t >>> 7, t|61);
    return ((t^t >>> 14) >>> 0)/4294967296;
  };
}

export function starShape() {
  const next = randomStar(), places = [], looks = [], made = [];
  function insert(x, z, r) {
    if (Math.hypot(x, z) < eye.ring+.44 || Math.hypot(x, z) > well.radius-.52) return;
    const star = onField([x, -z]);
    if (!star) return;
    // Inlays stand just proud of the approximate panel surface. This
    // keeps the centre above the flat chords joining the curved ribs.
    places.push(...star.place.addScaledVector(star.look, .026));
    looks.push(...star.look);
    const white = next(), size = next(), small = r < 13;
    // Stars range from pinpricks to a handful of conspicuous guide lights.
    const diameter = (.012+next()*.016+.070*size**10+.067*white**90)*(small ? .54 : 1);
    const hue = r < 2.1 ? .08+.3*next() : next();
    made.push(diameter, next(), white, hue);
  }
  for (let i = 0; i < 36500; i++) {
    const far = well.radius*Math.sqrt(next()), turn = round*next();
    insert(far*Math.cos(turn), far*Math.sin(turn), Infinity);
  }
  for (let i = 0; i < 26500; i++) {
    const r = 14*next()**1.31, drift = () => next()+next()+next()-1.5;
    const a = (i%2)*Math.PI + winding*Math.log(1+r*.52) + offset + drift()*.50;
    const x = r*Math.cos(a)+.67*drift(), z = r*Math.sin(a)*inclination+.59*drift();
    insert(nucleus[0]+axis[0]*x-axis[1]*z, nucleus[1]+axis[1]*x+axis[0]*z, r);
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(places, 3));
  shape.setAttribute('look', new T.Float32BufferAttribute(looks, 3));
  shape.setAttribute('made', new T.Float32BufferAttribute(made, 4));
  return shape;
}

// A small luminous centre and a much softer circle. Conserve the flux of
// sub-pixel stars as the lens pulls back. The specular glints travel with
// the view, but a star never blinks on and off.
export const starVertex = `
  attribute vec3 look; attribute vec4 made;
  uniform float pixels, skyLight;
  varying vec3 vLight;
  varying float vSize;
  void main() {
    vec4 seen=viewMatrix*vec4(position,1.);
    gl_Position=projectionMatrix*seen;
    float size=made.x*pixels/max(-seen.z,.02);
    float core=max(size,1.67);
    gl_PointSize=core*4.8; vSize=core;
    vec3 way=normalize(cameraPosition-position);
    float turns=.81+.19*sin(dot(way,vec3(9.,13.,11.))*(1.+made.y)+made.z*40.);
    vec3 tint=mix(vec3(1.,.68,.32),vec3(1.,.97,.86),smoothstep(.25,.57,made.w));
    tint=mix(tint,vec3(.46,.68,1.),smoothstep(.61,.82,made.w));
    float shine=.62+1.68*made.y+11.*pow(made.z,11.);
    float area=min(size*size/(core*core),1.);
    vLight=tint*skyLight*shine*turns*area*smoothstep(.0,.27,dot(way,look));
  }`;

export const starFragment = `
  varying vec3 vLight;
  varying float vSize;
  void main() {
    float r=4.8*length(gl_PointCoord-.5), soft=1./vSize;
    float core=1.-smoothstep(.35-.46*soft,.52+.46*soft,r);
    float aura=.077*exp(-r*r*1.20);
    gl_FragColor=vec4(vLight*(core+aura),0.);
  }`;

// The environment map was photographed before the vault lights came up.
// Trace the reflected ray to an approximation of the curved enamel. The
// spiral, axis and colours are those of the actual inlays above the ribs.
// Prefilter the points to their footprint on this much smaller image.
export const mirroredSky = `
  ${inTheFields}
  vec3 skyInGlass(vec3 p,vec3 ray,float spread) {
    if(skyLight<=0.||ray.y<=.06) return vec3(0.);
    float height=-1.68;
    for(int i=0;i<2;i++) {
      float r=clamp((length(p.xz+ray.xz*max(0.,height-p.y)/ray.y)-5.)/15.45,0.,1.);
      height=-10.+8.3*pow(max(0.,1.-pow(r,2.5)),.46);
    }
    float step_=(height-p.y)/ray.y;
    vec3 point=p+ray*step_;
    float radius=length(point.xz);
    if(step_<=0.||radius<5.||radius>21.) return vec3(0.);
    float visible=smoothstep(5.,5.7,radius)*(1.-smoothstep(19.,21.,radius))*smoothstep(.06,.29,ray.y);
    float f=max(.045,spread*step_);
    vec2 cell=floor(point.xz);
    vec2 centre=.24+.52*vec2(starHash(cell),starHash(cell+7.21));
    vec2 diff=fract(point.xz)-centre;
    float d=length(diff);
    float width=min(.16,.04+.41*f);
    float pin=exp(-d*d/(width*width))*.008/(width*width);
    float gold=starHash(cell+11.6);
    vec3 tint=mix(vec3(.42,.69,1.),vec3(1.,.73,.34),gold);
    vec3 stars=tint*pin*gold*gold*(1.-smoothstep(.15,.57,f));
    return visible*(galaxy(point,f)*1.85+skyLight*stars);
  }`;
