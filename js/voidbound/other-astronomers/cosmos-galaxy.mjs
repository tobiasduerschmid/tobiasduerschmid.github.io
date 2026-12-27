// A spiral galaxy with real depth, out of the pictures of tools/models/cosmos_galaxy.py: old golden stars in a thick disc,
// young blue ones in a thin one, glowing hydrogen, and dust in a thinner layer still, which dims and reddens what lies behind it.
import { fileRoot } from './file-root.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { picture } from './assets.mjs';

const vertexShader = `
  out vec3 to, from;
  void main(){
    from=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
    to=position-from;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;

const fragmentShader = `
  in vec3 to, from;
  out vec4 color;
  uniform sampler2D lightMap2, dustMap;
  uniform float pixel, brightness, near, dusty;
  uniform int steps;
  const float rim=1.05, tall=.16;
  // How much of a layer with this half height lies under a height.
  float under(float z,float h){z/=h;return .5+.5*z*inversesqrt(1.+z*z);}
  void main(){
    vec3 d=normalize(to);
    float a=dot(d.xy,d.xy), b=dot(from.xy,d.xy), c=dot(from.xy,from.xy)-rim*rim, disc=b*b-a*c;
    if(disc<=0.){color=vec4(0.);return;}
    float root=sqrt(disc);
    vec2 inside=vec2(-b-root,-b+root)/a;
    float slope=abs(d.z)<1e-4?1e-4:d.z;
    vec2 slab=(vec2(-tall,tall)-from.z)/slope;
    if(slab.x>slab.y) slab=slab.yx;
    float t0=max(near,max(inside.x,slab.x)), t1=min(inside.y,slab.y);
    if(t1<=t0){color=vec4(0.);return;}
    // The steps are shortest where the ray meets the thin layer of dust.
    float middle=clamp(-from.z/slope,t0,t1);
    float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
    vec3 light=vec3(0.), through=vec3(1.);
    float last=t0;
    float half_=.5*float(steps);
    for(int i=1;i<=steps;i++){
      float u=(float(i)+(i<steps?.9*grain:0.))/half_-1.;
      float t=u<0.?mix(middle,t0,u*u):mix(middle,t1,u*u);
      float s=max(t-last,1e-6);
      vec3 p=from+d*(last+.5*s);
      float z0=from.z+d.z*last, z1=from.z+d.z*t, way=s/max(abs(z1-z0),1e-6);
      vec2 at=p.xy/2.12+.5;
      float lod=log2(max(1.,(last+.5*s)*pixel*966./max(.22,abs(d.z))));
      vec3 shines=textureLod(lightMap2,at,lod).rgb; shines*=shines;
      vec2 dims=textureLod(dustMap,at,lod).rg; dims.r*=dims.r; 
      float r=length(p.xy), high=(dims.g-.5)*.012;
      float oldHigh=.022+.055*exp(-r/.075);
      float old=shines.r*(.30+1.5*exp(-r/.11))*abs(under(z1,oldHigh)-under(z0,oldHigh));
      float young=shines.g*abs(under(z1-high,.0045)-under(z0-high,.0045));
      float gas=shines.b*abs(under(z1-high,.0035)-under(z0-high,.0035));
      float dust=dims.r*7.5*dusty*abs(under(z1-high,.0040*dusty)-under(z0-high,.0040*dusty));
      vec3 depth=dust*way*vec3(.60,1.,1.42), dimmed=exp(-min(depth,vec3(20.)));
      vec3 burns=(old*vec3(1.72,1.03,.40)+young*vec3(.42,.92,2.15)*1.15+gas*vec3(1.5,.46,.50)*1.1)*min(way,7.);
      light+=through*burns*.5*(1.+dimmed);
      through*=dimmed;
      last=t;
    }
    // While it is being born its dust does not hide anything yet.
    color=vec4(light*brightness,(1.-dot(through,vec3(.3,.5,.2)))*min(1.,brightness*brightness));
  }`;

const clusterVertex = `
  in vec4 place;
  in float bright;
  uniform float pixels, brightness;
  out vec3 light;
  void main(){
    vec4 eye=modelViewMatrix*vec4(place.xyz*vec3(1.1242,1.1242,1.1242),1.);
    float z=-eye.z, size=length(modelMatrix[0].xyz);
    gl_Position=projectionMatrix*eye;
    // The nearer we are, the more of its light one cluster shows as a point.
    float wide=clamp((.0011+.0022*bright)*size*pixels/z,0.,7.), shown=max(1.6,wide);
    gl_PointSize=shown*2.;
    vec3 tone=mix(vec3(.62,.82,1.35),vec3(1.3,.86,.52),smoothstep(-.1,.7,place.w));
    light=tone*(.10+3.2*bright)*brightness*pow(wide/shown,2.)*smoothstep(.0,.02,z/size);
  }`;
const clusterFragment = `
  in vec3 light;
  out vec4 color;
  void main(){
    vec2 p=gl_PointCoord*2.-1.;
    float r2=dot(p,p);
    color=vec4(light*max(0.,exp(-5.*r2)-.0067),0.);
  }`;

const parts = async kind => {
  const name = 'cosmos-galaxy'+(kind === 'grand' ? '' : '-'+kind);
  const [light, dust, bytes] = await Promise.all([picture(name+'-light'), picture(name+'-dust'),
    fetch((fileRoot + 'models/')+name+'.bin').then(answer => answer.arrayBuffer())]);
  const stars = new T.InterleavedBuffer(new Int16Array(bytes), 5), shape = new T.BufferGeometry();
  shape.setAttribute('place', new T.InterleavedBufferAttribute(stars, 4, 0, true));
  shape.setAttribute('bright', new T.InterleavedBufferAttribute(stars, 1, 4, true));
  shape.setAttribute('position', shape.getAttribute('place'));
  return { light, dust, shape };
};
const loading = new Map();

/** A galaxy whose disc lies in the xy plane with a radius of 1. Turn, move and scale the group. ORDER is when it is drawn, like renderOrder.
 * KIND is grand, loose or old, and DUSTY how much of its dust it still has: 1 is ordinary. */
export async function createGalaxy({ order = 0, kind = 'grand', dusty = 1 } = {}) {
  if (!loading.has(kind)) loading.set(kind, parts(kind));
  const { light, dust, shape } = await loading.get(kind);
  const brightness = { value:1 };
  const body = new T.Mesh(new T.CylinderGeometry(1.07, 1.07, .33, 48).rotateX(Math.PI/2), new T.ShaderMaterial({
    glslVersion:T.GLSL3, vertexShader, fragmentShader, side:T.BackSide, transparent:true, depthWrite:false,
    blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    uniforms:{ lightMap2:{value:light}, dustMap:{value:dust}, pixel:{value:.001}, near:{value:.001}, dusty:{value:dusty}, steps:{value:11}, brightness },
  }));
  const size = new T.Vector4(), group = new T.Group();
  const heightOf = renderer => renderer.getCurrentViewport(size).w;
  body.onBeforeRender = (renderer, _, camera) => {
    body.material.uniforms.pixel.value = 2/(heightOf(renderer)*camera.projectionMatrix.elements[5]);
    body.material.uniformsNeedUpdate = true;
  };
  body.renderOrder = order;
  group.add(body);
  const stars = new T.Points(shape, new T.ShaderMaterial({
    glslVersion:T.GLSL3, vertexShader:clusterVertex, fragmentShader:clusterFragment, transparent:true, depthWrite:false,
    blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneFactor, uniforms:{ pixels:{value:1}, brightness },
  }));
  stars.frustumCulled = false;
  stars.renderOrder = order+.5;
  stars.onBeforeRender = (renderer, _, camera) => {
    stars.material.uniforms.pixels.value = heightOf(renderer)*camera.projectionMatrix.elements[5]*.5;
    stars.material.uniformsNeedUpdate = true;
  };
  group.add(stars);
  /** How finely it is drawn: 2, 1 or 0. */
  function setFineness(fineness) {
    body.material.uniforms.steps.value = [6, 8, 11][fineness];
    shape.setDrawRange(0, [.3, .6, 1][fineness]*shape.getAttribute('place').count);
  }
  return Object.assign(group, { brightness, setFineness });
}
