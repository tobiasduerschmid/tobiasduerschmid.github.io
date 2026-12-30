// A double exposure made from the swimmers themselves. Start with light
// in the mist, make it move like their skin, then let it go again. Both
// the veil and the loose sparks follow the original animated skeleton.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { swimming } from '../other-astronomers/builder-stroke.mjs';
import { swimmingHeads } from './archive-echo-heads.mjs';
import { tailPose } from './archive-echo-tail.mjs';

// Put the motes uniformly on the skin by surface area. Take the weights
// of the nearest vertex so the bone indices are never interpolated.
export function sparkShape(body, count) {
  const { position, normal, held, bones, head } = body.attributes;
  const { index } = body, areas = new Float32Array(index.count/3);
  const tri = new T.Triangle();
  function face(n) {
    const i = 3*n;
    tri.a.fromBufferAttribute(position, index.getX(i));
    tri.b.fromBufferAttribute(position, index.getX(i+1));
    tri.c.fromBufferAttribute(position, index.getX(i+2));
  }
  let total = 0, number = 121;
  const next = () => (number = Math.imul(1664525, number)+1013904223 >>> 0)/4294967296;
  for (let i = 0; i < areas.length; i++) {
    face(i);
    areas[i] = total += tri.getArea();
  }
  const cloud = new T.BufferGeometry();
  const attribute = (name, size) => {
    const value = new T.BufferAttribute(new Float32Array(count*size), size);
    cloud.setAttribute(name, value);
    return value;
  };
  const places = attribute('position', 3), looks = attribute('normal', 3);
  const joints = attribute('bones', 4), weights = attribute('held', 4), sparks = attribute('spark', 4), heads = attribute('head', 3);
  const point = new T.Vector3();
  let n = 0;
  for (let i = 0; i < count; i++) {
    const area = (i+next())*total/count;
    while (n+1 < areas.length && areas[n] < area) n++;
    face(n);
    const r = Math.sqrt(next()), a = 1-r, b = next()*r, c = r-b;
    point.copy(tri.a).multiplyScalar(a).addScaledVector(tri.b, b).addScaledVector(tri.c, c);
    const near = index.getX(n*3+(a>b && a>c ? 0 : b>c ? 1 : 2));
    places.setXYZ(i, point.x, point.y, point.z);
    looks.setXYZ(i, normal.getX(near), normal.getY(near), normal.getZ(near));
    joints.setXYZW(i, bones.getX(near), bones.getY(near), bones.getZ(near), bones.getW(near));
    weights.setXYZW(i, held.getX(near), held.getY(near), held.getZ(near), held.getW(near));
    heads.setXYZ(i, head.getX(near), head.getY(near), head.getZ(near));
    sparks.setXYZW(i, next(), next(), next(), next());
  }
  return cloud;
}

const skin = `
  uniform float gathered, faded, passage;
  varying vec3 rest;
  varying float lit;
  // Light runs along the leading edge to the tips before the wing fills.
  float together(vec3 p) {
    float along=smoothstep(-1.,1.8,p.z+.38*abs(p.x)+.09*sin(14.*p.x));
    return smoothstep(.42*along,.56+.43*along,gathered)*
           (1.-smoothstep(.42*(1.-along),.56+.43*(1.-along),faded));
  }`;
const echoPose = `
  ${swimming}
  ${swimmingHeads}
  ${tailPose}
  void animate(out vec3 p, out vec3 n) {
    swimmerPose(position,normal,p,n);
    trail(position,p,n);
  }`;
const swimmerVertex = `
  ${echoPose}
  ${skin}
  varying vec3 view, surface;
  varying float away, glow;
  void main() {
    vec3 p,n;
    animate(p,n);
    vec4 seen=modelViewMatrix*vec4(p,1.);
    rest=position; away=head.y; glow=head.z; view=-seen.xyz; surface=normalMatrix*n;
    lit=together(position);
    gl_Position=projectionMatrix*seen;
  }`;
const swimmerFragment = `
  ${skin}
  varying vec3 view, surface;
  varying float away, glow;
  uniform vec3 hue;
  float thread(float v) {
    float d=max(fwidth(v),.016);
    return (1.-smoothstep(.0,d*.76+.036,abs(fract(v+.5)-.5)))*min(1.,.067/d);
  }
  void main() {
    float x=abs(rest.x), z=rest.z;
    float edge=pow(1.-clamp(abs(dot(normalize(view),normalize(surface))),0.,1.),3.);
    float flow=z-.57*x*x+.023*sin(15.*x+passage)+.017*sin(31.*z+7.*x-.48*passage);
    float vigour=.53+.47*sin(9.*flow-1.71*passage+1.6*sin(x*4.));
    float veins=thread(8.*flow+.32*sin(8.*x+10.*flow));
    float ribs=thread(14.*x+8.*z*z+sin(8.*flow));
    float lights=.03+.09*vigour+.23*veins+.12*ribs;
    // The eye: a plain dark opening with a line of light round it. It is a mark and has no gaze.
    float fine=fwidth(away), lids=1.-smoothstep(.035,.055+fine,abs(away-.5)), opening=1.-smoothstep(.45-fine,.5,away);
    // The other eye shines through the head only faintly. Two rings over each other would look like spectacles.
    lids*=mix(.2,1.,smoothstep(-.1,.2,dot(normalize(view),normalize(surface))));
    lights=mix(lights,.05,opening)+.42*lids;
    // A fin seen from its tip is all edge. Without this it would shine like a lamp.
    edge*=(1.-opening)*mix(.2,1.,smoothstep(.62,.98,glow));
    vec3 pearl=mix(hue,hue.r*vec3(1.,.93,.78),.79*edge);
    gl_FragColor=vec4(pearl*glow*lit*lit*(lights+.45*edge)*(.51+.49*vigour),1.);
  }`;
const glintVertex = `
  ${echoPose}
  ${skin}
  attribute vec4 spark;
  uniform float pixels, scaleOf;
  varying float size;
  void main() {
    vec3 p,n;
    animate(p,n);
    float bound=together(position), swirl=passage*.52+spark.z*6.283;
    rest=position;
    float loose=1.-bound+pow(spark.x,5.)*.67;
    vec3 drift=vec3((spark.y-.5)*2.3+.26*cos(swirl), (spark.z-.4)*1.6+.17*sin(swirl), (spark.w-.29)*1.61);
    p+=.017*n+loose*drift;
    vec4 seen=modelViewMatrix*vec4(p,1.);
    gl_Position=projectionMatrix*seen;
    float width=scaleOf*pixels*(.002+.008*pow(spark.w,7.))/max(.1,-seen.z);
    size=max(1.48,width);
    float play=sin(passage*(1.1+spark.x)+spark.y*18.+p.z*2.);
    float bright=(.37+2.3*pow(spark.y,4.))*(.69+.31*play);
    // No spark sits in an eye.
    lit=bright*head.z*smoothstep(.62,.8,head.y)*(.33+.65*bound)*min(1.,width*width/(size*size));
    gl_PointSize=size*3.6;
  }`;
const glintFragment = `
  varying float lit, size;
  uniform vec3 hue;
  void main(){
    vec2 d=(gl_PointCoord-.5)*3.6;
    float r=length(d), core=1.-smoothstep(.18,.52+.45/size,r);
    gl_FragColor=vec4(mix(hue,hue.r*vec3(1.,.93,.76),.28)*lit*(core+.107*exp(-2.1*r*r)),1.);
  }`;

export function echoForms(body, cloud, uniforms) {
  const options = { uniforms, depthTest:true, depthWrite:false, blending:T.AdditiveBlending, transparent:true };
  const film = new T.ShaderMaterial({ ...options, side:T.DoubleSide, forceSinglePass:true, vertexShader:swimmerVertex, fragmentShader:swimmerFragment });
  const glints = new T.ShaderMaterial({ ...options, vertexShader:glintVertex, fragmentShader:glintFragment });
  const root = new T.Group().add(new T.Mesh(body, film), new T.Points(cloud, glints));
  for (const shape of root.children) shape.frustumCulled = false;
  return { root, dispose() { film.dispose(); glints.dispose(); } };
}

// A very small knot of light. It subtends the same angle as the fingers
// beside it. Only the soft diffraction runs a little farther across the lens.
export function meetingLight() {
  const power = { value:0 };
  const material = new T.ShaderMaterial({
    uniforms:{ power }, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`
      varying vec2 metre;
      void main() {
        metre=position.xy;
        vec4 centre=modelViewMatrix*vec4(0.,0.,0.,1.);
        gl_Position=projectionMatrix*(centre+vec4(metre,0.,0.));
      }`,
    fragmentShader:`
      varying vec2 metre;
      uniform float power;
      void main() {
        float r=length(metre), width=max(fwidth(r),.0001);
        float centre=1.-smoothstep(.004,.019+width,r);
        float glow=exp(-24.*r)+.087*exp(-5.2*r);
        vec2 beam=vec2(metre.x,metre.y+.036*metre.x);
        float streak=exp(-abs(beam.y)*122.-abs(beam.x)*5.);
        vec3 colour=vec3(1.,.62,.21)*(glow*2.1+.43*streak)+vec3(1.,.90,.75)*centre*5.;
        gl_FragColor=vec4(colour*power*(1.-smoothstep(.51,.85,r)),1.);
      }`,
  });
  const light = new T.Mesh(new T.PlaneGeometry(1.72,1.72), material);
  return {
    light,
    shine(position, strength) {
      light.position.copy(position);
      light.visible = strength > 0;
      power.value = strength;
    },
    dispose() { light.geometry.dispose(); material.dispose(); },
  };
}
