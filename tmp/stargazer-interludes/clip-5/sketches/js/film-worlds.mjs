// Small universes have a real depth below a meniscus. Distant trials can share
// a shell of points. The closest one uses the stellar population and dust of clip 4.
import * as T from '/three/three.module.js';
import { createGalaxy } from '/js/cosmos-galaxy.mjs';
import { picture } from '/js/assets.mjs';
import { brine, bendStarlight, wetEdge } from './film-trial-brine.mjs';
import { lots } from './draft-kit.mjs';
import { put, pose, scatter, tau } from './film-forms.mjs';

// Keep the spiral just below the meniscus. Both discs start in local XY,
// so the controls can spin the stars about local Z without tipping the disc.
const poolTilt=-Math.PI/2, spiralLevel=-.118;

const colors=[
  [1.18,.26,.063],[.32,.69,1.52],[.037,.023,.091],[.13,1.09,1.16],
  [1.28,.66,.20],[.86,.43,1.56],[.35,.28,.82],[.035,.143,.29]
];

function lightSeeds(parent,worlds,clock) {
  const random=lots(15);
  const places=[],lights=[],radii=[],trials=[];
  for(const {x,z,id,odd} of worlds) {
    const color=colors[id], style=odd??'mature';
    const power=style==='dark'? .025 : style==='point'?7.6:style==='close'?.33:.69;
    const angle=random()*tau, spread=.36+.73*random();
    const integral=style==='close'?580:style==='point'?250:style==='dark'?34:205;
    for(let i=0;i<integral;i++) {
      const radius=Math.pow(random(),.78)*(style==='point'?.009:1.27);
      const a=angle+(i%2)*Math.PI+Math.log(.01+radius)*2.37+(random()-.5)*2.2;
      const star=random()**4, q=power*(.22+5.8*star);
      const u=radius*Math.cos(a),v=spread*radius*Math.sin(a);
      const level=style==='close'?spiralLevel:-.18-.071*u;
      places.push(x+u,level+(style==='point'?.012:.17)*(random()-.5),z+v);
      lights.push(...color.map(c=>c*q*(.5+random())+.088*q));
      radii.push(.0025+.009*star);
      trials.push(style==='point'?1:style==='dark'?2:style==='close'?3:0);
    }
  }
  const geometry=new T.BufferGeometry();
  for(const [name,values,width] of [['position',places,3],['spectrum',lights,3],['diameter',radii,1],['trial',trials,1]]) {
    geometry.setAttribute(name,new T.Float32BufferAttribute(values,width));
  }
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{height:{value:1080},...clock},
    vertexShader:brine+`
      attribute float trial; uniform float collapse, night, ocean;
      attribute vec3 spectrum; attribute float diameter; varying vec3 intensity; uniform float height;
      void main(){
        vec3 star=position;
        vec3 hue=spectrum;
        if(trial==1.) {
          vec2 offset=star.xz-vec2(-2.17,-3.81);
          float a=4.68*collapse*(1.-min(1.,62.*length(offset)));
          star.xz+=mat2(cos(a),-sin(a),sin(a),cos(a))*offset*145.*(1.-collapse);
          hue*=.073+.927*pow(collapse,4.);
        } else if(trial==2.) {
          hue=mix(vec3(.41,.47,.86),hue,night);
        } else if(trial==3.) {
          hue*=1.-ocean;
        }
        vec4 p=viewMatrix*vec4(apparentPosition(star),1.);
        float size=diameter*height*projectionMatrix[1][1]/max(.1,-p.z);
        gl_PointSize=clamp(size*3.,2.3,36.);
        intensity=hue*min(1.,size*3./gl_PointSize);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 intensity;
      void main(){
        vec2 p=2.*gl_PointCoord-1.;
        float r=dot(p,p);
        gl_FragColor=vec4(intensity*(exp(-32.*r)+.096*exp(-4.7*r)),1.);
      }`
  });
  const seeds=put(parent,new T.Points(geometry,material));
  seeds.name='Test stars';
  seeds.renderOrder=8;
  seeds.onBeforeRender=(renderer)=>{material.uniforms.height.value=renderer.getCurrentViewport(new T.Vector4()).w;};
}

async function surfaces(parent,worlds,clock) {
  const waves=await picture('listeners-ripples');
  const film=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{waves:{value:waves},...clock},
    vertexShader:brine+`
      uniform float collapse, night;
      attribute vec3 scaleOf; varying vec3 power,here; varying vec2 at;
      void main() {
        power=scaleOf;
        at=position.xy;
        vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);
        vec2 centre=(modelMatrix*instanceMatrix)[3].xz;
        p.y+=currents(p.xz).x*(1.-smoothstep(.87,1.,length(at)));
        float neighbour=length(centre-vec2(2.17,-3.81));
        if(neighbour<.01)power*=1.54;
        if(length(centre-vec2(-2.17,-3.81))<.01)power*=mix(4.4,1.,collapse);
        if(length(centre-vec2(-4.34,0.))<.01)power=mix(vec3(.087,.17,.28),power,night);
        here=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:brine+`varying vec3 power,here; varying vec2 at; uniform sampler2D waves;
      void main(){
        vec3 eye=normalize(cameraPosition-here);
        vec3 roll=currents(here.xz);
        vec2 film=here.xz+roll.yz*1.3;
        vec2 slope=-roll.yz+.15*(texture2D(waves,film*.43+brineTime*.009).xy-.5)
                   +.09*(texture2D(waves,film.yx*1.4-brineTime*.004).xy-.5);
        float r=length(at);
        vec3 n=normalize(vec3(slope.x,1.,slope.y)+vec3(at.x,0.,-at.y)*pow(r,23.)*.48);
        vec3 sky=reflect(-eye,n);
        float low=pow(1.-max(0.,dot(eye,n)),2.);
        float slit=pow(max(0.,1.-abs(sky.x+.38)),22.);
        float crest=pow(max(0.,dot(sky,normalize(vec3(-.64,.49,-1.)))),90.);
        float curve=atan(at.y,at.x)+2.28*log(.017+r)+roll.x*9.;
        float tint=texture2D(waves,at*.4+here.xz*.019).r;
        float light=pow(max(0.,1.-r),2.)*(.21+.79*tint*pow(.5+.5*cos(curve*2.+here.x+.5*tint),3.))+.008+.084*pow(r,26.);
        float drift=texture2D(waves,film*.83-brineTime*.008).y;
        float plume=smoothstep(.873,1.,r+.04*(tint-.5)+.015*drift);
        float streak=.5+.5*sin(155.*r+6.9*drift+50.*roll.x);
        vec3 edge=vec3(.37,.51,.69)*plume*(.022+.14*pow(streak,4.)*drift);
        gl_FragColor=vec4(edge+light*power+vec3(.37,.41,.76)*(.024+low)*(.23*slit+crest*.76+.066),1.);
      }`
  });
  const geometry=wetEdge();
  const flux=worlds.flatMap(({id,odd})=>colors[id].map(c=>c*(odd==='dark'?.035:odd==='point'?.16:odd==='close'?.37:.72)));
  geometry.setAttribute('scaleOf',new T.InstancedBufferAttribute(new Float32Array(flux),3));
  const views=worlds.map(({x,z})=>pose([x,.018,z],[poolTilt,0,0],[1.566,1.566,1]));
  const meniscus=scatter(parent,geometry,film,views);
  meniscus.name='Small ponds';
  meniscus.renderOrder=14;
}

export async function worlds(parent,locations,fineness) {
  const clock={brineTime:{value:0},collapse:{value:1},night:{value:1},ocean:{value:0}};
  lightSeeds(parent,locations,clock);
  await surfaces(parent,locations,clock);
  const galaxy=await createGalaxy({order:3,kind:'grand',dusty:.89});
  galaxy.setFineness(fineness);
  bendStarlight(galaxy,clock.brineTime);
  galaxy.name='Spiral';
  galaxy.children[0].name='Luminous gas';
  galaxy.children[1].name='Spiral stars';
  galaxy.brightness.value=1.11;
  const {x,z}=locations.find(well=>well.odd==='close');
  galaxy.rotation.set(poolTilt,0,-.5);
  galaxy.scale.setScalar(1.30);
  put(parent,galaxy,[x,spiralLevel,z]);
  return {galaxy,clock};
}
