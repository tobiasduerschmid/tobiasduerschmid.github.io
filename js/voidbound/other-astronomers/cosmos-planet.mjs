// The builders' planet from space: one ocean without land, jade, under white weather, with a thin blue edge of air.
// It is drawn for every point of the picture, so it stays sharp from a dot in the sky to the last kilometres above the water.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { opticsSize } from './light-fineness.mjs';
import { orbitalWeather } from './orbital-weather.mjs';
import { engrave } from './surface-detail.mjs';
import { turbulence, wholeScreen } from './cosmos-fog.mjs';

const fragmentShader = `
  precision highp sampler3D;
  in vec2 at;
  out vec4 color;
  uniform sampler3D gas;
  uniform vec2 lens;
  uniform vec3 centre, sun; // both as the camera sees them; the planet has a radius of 1
  uniform mat3 toPlanet;
  uniform float brightness, reveal, haze, cloudy;
  uniform int layers;
  #ifdef ABOVE_OCEAN
    ${orbitalWeather}
  #endif
  const vec3 jade=vec3(.0085,.072,.056);
  float wisps(vec3 q,float share){return share<=0.?0.:(textureLod(gas,q,0.).r-.5)*share;}
  // Storms wind the weather up around their eyes.
  vec3 wound(vec3 p){
    const vec3 eyes[5]=vec3[](vec3(.52,.36,.775),vec3(-.60,-.30,.742),vec3(.10,-.52,.848),vec3(-.30,.62,.725),vec3(.82,-.42,.388));
    for(int i=0;i<5;i++){
      vec3 e=normalize(eyes[i]);
      float r=length(p-e), a=(i%2==0?1.:-1.)*4.6*exp(-r*r*(26.+9.*float(i)));
      p=mix(e*dot(e,p),p,cos(a))+cross(e,p)*sin(a);
    }
    return p;
  }
  float weather(vec3 p,float grain){
    vec3 q=wound(p);
    vec2 bend=textureLod(gas,q*.42+.3,0.).rg-.5;
    q+=.10*vec3(bend.x,bend.y*.6,-bend.x);
    float f=.95, w=.78, sum=0.;
    // Streams of air run around the planet, so its weather is drawn out along them.
    vec3 s=vec3(1.,1.75,1.);
    for(int i=0;i<layers;i++){
      sum+=wisps(q*s*f*.36+float(i)*.137,w*(1.-smoothstep(.10,.45,f*grain)));
      f*=2.3; w*=.60;
    }
    return sum;
  }
  void main(){
    vec3 d=normalize(vec3((at*2.-1.)*lens,-1.));
    float b=dot(d,centre), c2=dot(centre,centre), off=sqrt(max(0.,c2-b*b));
    float high=sqrt(c2)-1.;
    vec3 up=normalize(d*b-centre);
    // The air above the edge: thin, blue, and lit only where the sun reaches it.
    if(b<=0.){color=vec4(0.);return;}
    float edgeLight=smoothstep(-.22,.35,dot(up,sun));
    float above=(off-1.)/.0105;
    vec3 rim=(vec3(.10,.42,1.05)*exp(-max(0.,above)*1.15)+vec3(.55,.80,1.)*.55*exp(-max(0.,above)*3.6))*edgeLight*smoothstep(0.,.02,high);
    float px=length(vec2(dFdx(at.x),dFdy(at.y))*lens)*1.4, soft=px*b;
    float solid=1.-smoothstep(1.-soft,1.+soft,off);
    if(solid<=0.){color=vec4(rim*brightness*reveal,0.);return;}
    float t=b-sqrt(max(0.,1.-off*off));
    vec3 n=normalize(d*t-centre), p=toPlanet*n;
    float facing=clamp(-dot(n,d),0.,1.), grain=px*t/max(.25,facing);
    float day=dot(n,sun), light=smoothstep(-.10,.45,day)*max(.0,day*.9+.1);
    #ifdef ABOVE_OCEAN
      vec3 ocean = oceanFromOrbit(p,n,d,light,grain,facing,rim);
      color = vec4(mix(rim,ocean,solid)*brightness,solid);
    #else
    float w=weather(p,grain), cover=smoothstep(-.06,.30,w), thick=smoothstep(.08,.62,w);
    // Clouds stand above the sea and throw shadows on it and on each other.
    vec3 toSun=toPlanet*normalize(sun-n*day+1e-4);
    float before=weather(normalize(p+toSun*(.006+.02*(1.-max(0.,day)))),max(grain,.004));
    float shade=1.-.62*smoothstep(.0,.40,before)*(1.-.5*cover), relief=clamp(.86+.85*(w-before),.5,1.2);
    ${engrave(`
    // Trace the solar path through the bank at several altitudes. High
    // cloud casts a longer shadow towards the terminator. Convection
    // above dense cores keeps a bright crest on the sunward side.
    float path=.012+.023*(1.-max(0.,day)), extinction=0.;
    for(int layer=1;layer<=6;layer++){
      float h=float(layer)/6.;
      float amount=weather(normalize(p+toSun*(h*path)),max(grain,h*.002));
      extinction+=smoothstep(.0,.31,amount-.36*h);
    }
    shade=mix(shade,exp(-.266*extinction*(1.-.47*cover)),.52);
    relief*=1.+.21*(.35-extinction/6.)*thick;
    `)}
    vec3 warm=mix(vec3(1.,.42,.16),vec3(1.,.95,.86),smoothstep(-.05,.42,day));
    vec3 halfWay=normalize(sun-d);
    float gleam=pow(max(0.,dot(n,halfWay)),120.)*(.16+.14*textureLod(gas,p*9.,0.).r)+pow(max(0.,dot(n,halfWay)),18.)*.022;
    vec3 sea=jade*(1.0+1.5*pow(1.-facing,3.))*light*shade*1.5+warm*gleam*shade*light*.8;
    sea+=jade*.35*light*(wisps(p*3.1,1.)+wisps(p*9.,.7));
    vec3 cloud=vec3(.80,.86,.88)*light*relief*(.55+.45*thick);
    ${engrave(`
    float highCloud=weather(normalize(p+.0045*(toPlanet*d)),grain);
    float veil=smoothstep(.16,.27,highCloud-w)*.19;
    sea=mix(sea,vec3(.75,.78,.81)*light,veil);
    cloud+=vec3(.43,.34,.25)*veil*light;
    `)}
    vec3 rgb=mix(sea,cloud,cover*(.55+.42*thick))*mix(vec3(1.),warm,.75);
    // Looking through more air towards the edge.
    rgb=mix(rgb,vec3(.022,.135,.170)*light,pow(1.-facing,3.2)*.72);
    rgb+=rim*.45*pow(1.-facing,6.);
    // The cloud we enter provides its own matte. The existing light under
    // the water appears first through thin patches, then through the bank.
    // Cross one coherent bank. Advancing through a repeating noise cube
    // by the full orbital distance would replace whole clouds every frame.
    // As the air thickens the same eddies expand around the flight path.
    float entry=1.-smoothstep(-3.6,1.16,log(max(high,.0001)));
    vec3 air=vec3(d.xy*mix(.45,.18,entry),.61+.063*entry);
    float bank=textureLod(gas,air,.42).r;
    float detail=textureLod(gas,2.37*air+vec3(.32,.15,.27),.7).r;
    float cloudPath=smoothstep(.16,.86,.74*bank+.26*detail);
    // Diffuse light in the mist lifts dark gaps and softens the sunlit
    // crests before they reach us. Cooler shadows lead into the water.
    vec3 scattered=mix(vec3(.059,.133,.149),vec3(.315,.40,.402),cloudPath);
    float inside=smoothstep(.0,.62,entry);
    rgb=mix(rgb,scattered,inside*(.71+.23*cloudPath));
    rgb=mix(rgb,vec3(.15,.27,.25),cloudy*.75);
    // Fade the premultiplied light and its sky coverage together.
    float opacity=reveal*(1.-haze)*(1.+(cloudPath-.5)*.83*haze);
    color=vec4(rgb*brightness*solid+rim*brightness*(1.-solid),solid)*opacity;
    #endif
  }`;

/** PLACE it with `centre` in front of the camera and `sun`, the way to the sun, both in the camera's own frame. */
export async function createPlanet({ orbital = false } = {}) {
  const uniforms = { gas:{value:await turbulence()}, lens:{value:new T.Vector2()}, centre:{value:new T.Vector3(0,0,-4)}, sun:{value:new T.Vector3(1,0,0)}, toPlanet:{value:new T.Matrix3()}, brightness:{value:1}, reveal:{value:1}, haze:{value:0}, cloudy:{value:0}, layers:{value:8} };
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    defines:orbital ? { ABOVE_OCEAN:1 } : {},
    glslVersion:T.GLSL3, uniforms, vertexShader:wholeScreen, fragmentShader, transparent:true, depthTest:false, depthWrite:false,
    blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
  }));
  mesh.frustumCulled = false;
  mesh.onBeforeRender = (_, __, camera) => {
    uniforms.lens.value.set(1/camera.projectionMatrix.elements[0], 1/camera.projectionMatrix.elements[5]);
    mesh.material.uniformsNeedUpdate = true;
  };
  /** How finely the weather is drawn: 2, 1 or 0. */
  const setFineness = fineness => { uniforms.layers.value = opticsSize([4, 6, 8][fineness],10); };
  return Object.assign(mesh, { uniforms, setFineness });
}
