// The falling web, before it can be described as a continuous disc.
// A row of the texture follows one gas parcel and then the stars born
// there. All cameras, shutter samples and backwards seeks use that table.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { collapse } from './cosmos-orbits.mjs';
import { turbulence } from './cosmos-fog.mjs';
import { opticsSize } from './light-fineness.mjs';

const vertexShader = `
  uniform highp sampler2D tracks;
  uniform vec2 dates;
  uniform float epoch, trackTime, pixels, weight;
  out vec3 light;
  out float sharp;
  out vec3 grain;
  out vec2 axis;
  // Cubic interpolation gives a common tangent either side of each time step.
  vec4 path(int row,float sampleAt){
    int last=textureSize(tracks,0).x-1;
    int i=clamp(int(floor(sampleAt)),0,last-1);
    vec4 a=texelFetch(tracks,ivec2(max(i-1,0),row),0);
    vec4 b=texelFetch(tracks,ivec2(i,row),0);
    vec4 c=texelFetch(tracks,ivec2(i+1,row),0);
    vec4 d=texelFetch(tracks,ivec2(min(i+2,last),row),0);
    float u=clamp(sampleAt-float(i),0.,1.);
    return b+.5*u*(c-a+u*(2.*a-5.*b+4.*c-d+u*(3.*(b-c)+d-a)));
  }
  vec3 random3(uint seed){
    uvec3 h=seed*uvec3(747796405u,1597334677u,3812015801u)+uvec3(1291u,17329u,27277u);
    h=(h^(h>>16u))*2246822519u;
    return vec3(h^(h>>13u))/4294967296.;
  }
  void main(){
    int row=gl_InstanceID, i=gl_VertexID;
    uint seed=uint(row*128+i);
    vec3 sample1=random3(seed),sample2=random3(seed+122413u);
    float t=(trackTime-dates.x)*dates.y;
    vec4 centre=path(row,t);
    float r=length(centre.xyz);
    // Exposure and stellar evolution continue on film time after the
    // orbits settle. A parcel without a birth date stays diffuse.
    int last=textureSize(tracks,0).x-1;
    bool ignites=texelFetch(tracks,ivec2(last,row),0).w>=0.;
    float age=ignites?centre.w+(epoch-trackTime):-1.;
    float born=smoothstep(-.065,.10,age);
    float dense=1.-smoothstep(.08,1.65,r);
    float forming=exp(-abs(age)*3.3);
    // Substructure within the moving parcel. Diffuse emission extends up
    // and downstream. Young associations disperse after formation.
    vec3 tangent=path(row,t+1.).xyz-path(row,t-1.).xyz;
    vec3 cloud=sample1+sample2-1.;
    vec3 p=centre.xyz+cloud*(mix(.093,.033,dense)+.020*max(0.,centre.w));
    p+=tangent*(sample2.z-.5)*(3.9+1.5*max(centre.w,0.));
    vec4 eye=modelViewMatrix*vec4(p,1.);
    float size=length(modelMatrix[0].xyz), depth=-eye.z/size;
    float emission=smoothstep(dates.x,dates.x+1.15,epoch)*smoothstep(.18,.66,depth);
    emission*=1.-smoothstep(10.,14.65,epoch);
    float scale=pixels/max(depth,.18);
    float diameter;
    grain=sample2;
    axis=vec2(1.,0.);
    if(i<11){
      // Diffuse, cooling gas around the knots and ionised regions during
      // their first burst of star formation.
      vec3 along=mat3(modelViewMatrix)*tangent;
      vec2 velocity=along.xy-eye.xy*(along.z/min(-.001,eye.z));
      if(length(velocity)>.00001) axis=normalize(velocity);
      sharp=0.;
      diameter=mix(.18,.073,dense)*(.58+.68*sample1.y)*scale;
      light=mix(vec3(.018,.054,.16),vec3(.13,.20,.32),dense);
      light*=.26*(1.-.98*born);
      light+=vec3(.74,.104,.18)*forming*.24;
      light*=1.-.84*smoothstep(4.1,8.65,epoch);
    }else{
      sharp=1.;
      diameter=scale*(.0036+.008*sample1.z);
      float massive=pow(sample2.x,9.);
      // Short-lived blue stars light each knot first. The long-lived
      // population retains its three-dimensional distribution.
      vec3 stars=mix(vec3(.42,.73,1.53),vec3(1.1,.66,.30),smoothstep(.22,2.,age));
      light=stars*born*(.13+4.3*massive)*(.067+.933*exp(-max(age,0.)*1.14));
      light+=mix(vec3(.024,.08,.25),vec3(.29,.23,.19),dense)*(.44+.56*massive)*(1.-born);
      light+=vec3(1.1,.42,.34)*forming*(.09+massive);
    }
    float width=clamp(diameter,2.,mix(152.,16.,sharp));
    // Keep integrated flux when a point is smaller than one display pixel.
    float fraction=min(1.8,diameter/width);
    light*=weight*emission*fraction*fraction;
    gl_Position=emission>0.?projectionMatrix*eye:vec4(2.,2.,2.,1.);
    gl_PointSize=width;
  }`;

const fragmentShader = `
  in vec3 light;
  in float sharp;
  in vec3 grain;
  in vec2 axis;
  uniform highp sampler3D fog;
  out vec4 color;
  void main(){
    vec2 d=2.*gl_PointCoord-1.;
    float r2=dot(d,d);
    float flux;
    if(sharp<.5){
      // Stretch each parcel in the direction of the flow. Its density
      // variations move with it and resolve through trilinear mipmaps.
      vec2 q=mat2(axis.x,axis.y,-axis.y,axis.x)*d;
      vec3 uv=vec3(q*vec2(.23,.49),0.)+grain;
      vec2 filaments=texture(fog,uv).rg;
      float edge=filaments.r+.41*(texture(fog,uv*3.35).r-.5);
      q.y+=(filaments.g-.5)*.42;
      flux=max(0.,exp(-3.6*q.x*q.x-18.*q.y*q.y)-.018);
      flux*=smoothstep(0.,.26,1.-r2)*(.06+3.9*edge*edge);
    }else{
      flux=.36*max(0.,exp(-4.8*r2)-.00823)+1.7*exp(-16.*r2);
    }
    color=vec4(light*flux,0.);
  }`;

/** Cloud and galaxy transforms must describe the instant of hand-off. */
export async function infall(web,galaxy,epoch) {
  const source = web.clouds[0], trackTime = {value:0};
  source.updateMatrix();
  galaxy.updateMatrix();
  const toDisc = galaxy.matrix.clone().invert().multiply(source.matrix);
  const { growth,seeds } = web.parcels(1,toDisc,768);
  const { data,width,height,start,end } = collapse(seeds);
  const tracks = new T.DataTexture(data,width,height,T.RGBAFormat,T.FloatType);
  tracks.needsUpdate = true;
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(3*72),3));
  const pixels = {value:1}, weight = {value:1}, size = new T.Vector4();
  const material = new T.ShaderMaterial({
    glslVersion:T.GLSL3, vertexShader, fragmentShader,
    uniforms:{ tracks:{value:tracks}, fog:{value:await turbulence()}, dates:{value:new T.Vector2(start,(width-1)/(end-start))}, epoch,trackTime,pixels,weight },
    transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,
  });
  const points = new T.Points(geometry,material);
  points.frustumCulled = false;
  points.renderOrder = galaxy.children[0].renderOrder+.25;
  points.onBeforeRender = (renderer,_,camera) => {
    pixels.value = renderer.getCurrentViewport(size).w*camera.projectionMatrix.elements[5]*.5;
    material.uniformsNeedUpdate = true;
  };
  galaxy.add(points);
  return {
    start,growth,
    update({ sample, infallAngle }) {
      trackTime.value = sample;
      // Cancel only the part already in the simulated paths.
      points.rotation.z = infallAngle;
    },
    setFineness(level) {
      geometry.instanceCount = Math.min(height,opticsSize([256,384,512][level],768));
      weight.value = 512/geometry.instanceCount;
    },
    dispose() { tracks.dispose(); geometry.dispose(); material.dispose(); },
  };
}
