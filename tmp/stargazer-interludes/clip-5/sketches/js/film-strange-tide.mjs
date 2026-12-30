// From underwater, the stars fit into a bright circle over the swimmers.
// Refract the actual catalogue and the red stellar dust through the moving
// capillary waves. The starlight outside that cone is internally reflected.
import * as T from '/three/three.module.js';
import {underWater,water} from '/js/water.mjs';
import {lightWater} from '/js/lighting.mjs';
import {milkyWay} from './film-sky.mjs';
import {starWaterData} from './film-ocean-worlds.mjs';
import {picture} from '/js/assets.mjs';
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

// Each patch drifts with the current. A few loose eddies break away
// from the bright core. The same disturbance drives its light on the skin.
function planktonPatch(seed) {
  const random=lots(seed), xyz=[], cells=[];
  const spread=()=>random()+random()+random()-1.5;
  const slant=spread()*.7;
  for(let i=0;i<1330;i++){
    const along=spread()*(i%4===0 ? 1.97 : 1.11);
    const width=.16+.33*random()+.21*Math.abs(along);
    const curl=along*4.3+slant;
    const x=along+.32*spread();
    const y=slant*along+.20*Math.sin(curl)+width*spread();
    const z=.45*Math.cos(curl)+width*spread()*1.48;
    xyz.push(x,y,z);
    cells.push(random()*6.28,.0018+.011*random()**6,.32+2.9*random()**4);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('cell',new T.Float32BufferAttribute(cells,3));
  // Include the vertex shader's current and eddy offsets at the frustum edge.
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius+=.27;
  const material=new T.ShaderMaterial({
    uniforms:{height:{value:1080},seconds:{value:0},power:{value:0}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec3 cell;
      uniform float height, seconds, power;
      varying vec3 glow;
      void main(){
        vec3 p=position;
        float phase=cell.x+seconds*.86;
        p.xy+=.053*vec2(sin(phase),cos(phase))+vec2(.12,.17)*sin(3.8*p.z+seconds*.52);
        vec4 q=modelViewMatrix*vec4(p,1.);
        float span=cell.y*height*projectionMatrix[1][1]/max(.1,-q.z);
        gl_PointSize=clamp(span*4.,6.,100.);
        float pulse=.64+.36*sin(phase+2.8*p.x);
        pulse*=.78+.22*sin(p.z*8.+p.x*3.-1.67*seconds);
        float bright=cell.z*pulse*power*smoothstep(.32,1.7,-q.z);
        glow=vec3(1.,.29+.31*pulse,.078+.042*pulse)*bright*exp(-vec3(.113,.097,.083)*length(q.xyz));
        glow*=min(1.,span*4./gl_PointSize);
        gl_Position=projectionMatrix*q;
      }`,
    fragmentShader:`
      varying vec3 glow;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float r=dot(p,p);
        gl_FragColor=vec4(glow*(exp(-218.*r)+.07*exp(-23.*r)),1.);
      }`
  });
  const patch=new T.Points(geometry,material);
  patch.name='Bioluminescent plankton';
  patch.onBeforeRender=renderer=>{material.uniforms.height.value=renderer.getRenderTarget()?.height ?? 1080;};
  return patch;
}

// Each cluster has a centre in metres, a peak time on the crossing clock
// and a peak light intensity. One light per cluster shades the moving skin.
function plankton(scene){
  const pockets=[
    // Alternate banks along the dive, ending just beyond the raised hands.
    [[-3.69,-.56,-.59],3.19,39],
    [[2.66,-1.26,-3.67],4.82,20],
    [[-3.53,1.77,-6.51],6.06,57],
    [[2.21,-.18,-9.83],8.15,60],
    [[-3.09,.29,-14.11],13.62,51],
    // Beyond the first pair of swimmers, the school catches the same current.
    [[7.21,1.67,-4.2],3.84,64],
    [[-7.61,-2.4,-17.7],8.49,61],
    [[4.78,3.17,-18.1],8.66,59]
  ].map(([centre,crest,power],i)=>{
    const patch=planktonPatch(657+91*i);
    const lamp=new T.PointLight(0xffbc4e,0,10,1.63);
    lamp.userData.size=.52;
    patch.add(lamp);
    scene.add(patch);
    return t=>{
      const phase=t-crest;
      const strength=.015+.985*Math.exp(-phase*phase*(phase<0 ? .51 : .25));
      patch.position.set(centre[0]+.17*Math.sin(.58*t+i),centre[1]+.11*Math.sin(.87*t),centre[2]+.063*phase);
      patch.rotation.y=.57*i+.08*phase;
      patch.material.uniforms.seconds.value=t;
      patch.material.uniforms.power.value=strength*Math.sqrt(power*.115);
      lamp.intensity=power*strength;
    };
  });
  return t=>pockets.forEach(drift=>drift(t));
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
  const drift=plankton(scene);
  scene.userData.look.lampHaze=.34;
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
    drift(t);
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
      // The live beacon supplies the bright core. Let its refracted image
      // read as a dimmer glint when a ripple separates the two.
      float peak=max(max(paint.r,paint.g),paint.b);
      paint/=1.+max(0.,peak-.05)*7.;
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
