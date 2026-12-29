// From underwater, the stars fit into a bright circle over the swimmers.
// Refract the actual catalogue and the red stellar dust through the moving
// capillary waves. The starlight outside that cone is internally reflected.
import * as T from '/three/three.module.js';
import {underWater,water} from '/js/water.mjs';
import {lightWater} from '/js/lighting.mjs';
import {milkyWay} from './film-sky.mjs';
import {starWaterData} from './film-ocean-worlds.mjs';
import {picture} from '/js/assets.mjs';
import {shafts} from '/js/detector-water.mjs';
import {put,vec,moteField} from './film-forms.mjs';
import {lots,halo} from './draft-kit.mjs';

async function overWater({renderer,capture,fineness}){
  const stars=milkyWay(...await starWaterData());
  const night=new T.Scene();
  night.add(stars);
  const size=capture?1024:[384,512,768][fineness];
  const globe=new T.WebGLCubeRenderTarget(size,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
  const lens=new T.CubeCamera(.1,9750,globe);
  lens.update(renderer,night);
  stars.children[0].material.uniforms.grains.value.dispose();
  for(const o of stars.children){o.geometry.dispose();o.material.dispose();}
  return globe;
}

function scatterLight(scene){
  const beams=[],random=lots(657);
  for(let i=0;i<35;i++){
    const x=-8+random()*22,z=-21+random()*27;
    const core=random()>.3;
    beams.push({at:[x,5.21,z],to:[x-9.81,-17,z+4.12],wide:core?.17+.34*random():.91,
      strength:core?.084+.073*random():.047,colour:[.143,.521,1.21]});
  }
  const cone=shafts(beams,{loss:[.072,.044,.038]});
  cone.power.value=.48;
  scene.add(cone.mesh);
  return cone.seconds;
}

export async function openNight(scene,tools) {
  const waterline=underWater(scene,{density:.041,surface:4.14,snow:.37});
  const [globe,film]=await Promise.all([overWater(tools),picture('listeners-ripples')]);
  const sky=scene.children.find(o=>o.material?.uniforms?.lowSun).material;
  sky.uniforms.overheadStars={value:globe.texture};
  sky.uniforms.films={value:film};
  sky.fragmentShader='uniform samplerCube overheadStars; uniform sampler2D films;\n'+sky.fragmentShader
    .replace('vec3 n=normalize(vec3(slope.x,-1.,slope.y));',`
      vec2 lace=texture2D(films,p*.064+.003*water.clock).rg-.5;
      slope=.52*slope+.159*lace;
      vec3 n=normalize(vec3(slope.x,-1.,slope.y));
    `)
    .replace('return dome+sunlight*',`
       vec3 stars=textureCube(overheadStars,t,-1.02).rgb;
       return .58*dome+stars*vec3(1.53,1.91,2.16)+.049*sunlight*`);
  const sun=scene.userData.sun;
  sun.position.set(6.21,12,-4.15);
  lightWater(scene,sun,18);
  put(scene,new T.HemisphereLight(0x6989dc,0x10194a,.48));
  const suspended=moteField({parent:scene,centre:[0,-1.1,-4.1],extent:[42,9.7,37],
    count:20800,grain:.0054,light:(x,y,z)=>{
      const bright=.051+.29*Math.abs(Math.cos(1.14*x+Math.sin(.9*z)+.15*y))**16;
      return [.23*bright,.95*bright,1.29*bright];
    }});
  const rays=scatterLight(scene);
  const enter=scene.onBeforeRender;
  scene.onBeforeRender=(...args)=>{
    enter(...args);
    water.clear.y*=.83;
    water.clear.z*=.73;
    water.veil.g*=.87;
    water.veil.b*=1.31;
    water.halo.multiplyScalar(.19);
  };
  return {update(t){
    waterline(t,{sun:.082,dusk:.021,lagoon:.74});
    rays.value=t;
    suspended.position.set(.11*Math.sin(t),.056*Math.sin(.47*t),.094*t);
  },dispose(){globe.dispose();}};
}

// A view up through the layer to the real rail. At this distance the tilted
// rim and the one warm point left on it are easier to see than the ceiling.
export async function lookingBack({renderer,capture},bankSet){
  const {scene,bank:{lamp,cast,pool}}=bankSet;
  const bent=await picture('listeners-ripples');
  const width=capture?1024:640;
  const glimpse=new T.WebGLRenderTarget(width,width,{type:T.HalfFloatType});
  const angle=new T.PerspectiveCamera(70,1,.04,125);
  angle.position.set(.68,1.72,1.27);
  angle.lookAt(-.83,5.3,10.19);angle.updateMatrixWorld();
  const previous=renderer.getRenderTarget();
  const visible=pool.visible;
  try {
    pool.visible=cast.figure.root.visible=false;
    renderer.setRenderTarget(glimpse);
    renderer.clear();renderer.render(scene,angle);
  } finally {
    renderer.setRenderTarget(previous);
    pool.visible=visible;
  }
  const at=lamp.getWorldPosition(vec()).project(angle);
  const time={value:0};
  const opening=new T.Group();
  opening.name='The last sight of the landing';
  const film=new T.ShaderMaterial({
    uniforms:{through:{value:glimpse.texture},glass:{value:bent},time},
    vertexShader:'varying vec2 coord; void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    transparent:true,depthWrite:false,side:T.DoubleSide,
    fragmentShader:`uniform sampler2D through,glass; varying vec2 coord; uniform float time;
    void main(){
      vec2 p=coord-.5;
      float d=length(p);
      vec3 v=texture2D(glass,p*1.2+.012*time).rgb-.5;
      vec3 w=texture2D(glass,p*.54-.009*time+.35).rgb-.5;
      vec2 bend=.046*v.xy+.058*w.xy;
      float r=d+.034*v.x+.043*w.y+.061*w.x*v.z;
      vec3 paint=texture2D(through,clamp(coord+bend,0.,1.)).rgb;
      float seam=abs(r-.424);
      float lustre=1.34+.73*sin(32.*p.x+v.z*9.+.9*time)+1.04*w.x+1.21*v.y;
      vec3 edge=vec3(.078,.37,.72)*lustre*(exp(-197.*seam)+.13*exp(-39.*seam));
      vec3 colour=paint*4.1+vec3(.009,.017,.057)*(.77+.76*w.y+v.x)+edge;
      gl_FragColor=vec4(colour,1.-smoothstep(.423,.47,r));
    }`
  });
  const view=put(opening,new T.Mesh(new T.PlaneGeometry(9.7,9.7,72,72),film));
  view.renderOrder=4;
  const beacon=put(opening,halo(new T.Color(4.6,1.72,.28),1.57),[4.85*at.x,4.85*at.y,.27]);
  beacon.renderOrder=6;
  const heart=put(opening,new T.Mesh(new T.SphereGeometry(.139,24,12),new T.MeshBasicMaterial({color:new T.Color(7.6,3.14,.48)})),beacon.position.toArray());
  opening.position.set(.65,.65,14.13);
  opening.rotation.set(1.894,0,.11);
  return {opening,update(t){
    time.value=t;beacon.material.opacity=.91+.087*Math.sin(6.43*t);
    heart.scale.setScalar(.94+.058*Math.sin(4.33*t));
    opening.rotation.z=.11+.012*Math.cos(.61*t);
  },dispose(){glimpse.dispose();}};
}
