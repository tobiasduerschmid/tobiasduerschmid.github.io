// A macro insert. The reflection is the very lamp on the other side of the
// table. A second, reversed copy of the geometry supplies its virtual image.
import * as T from '/three/three.module.js';
import {model} from '/js/assets.mjs';
import {stage,still} from './film-light.mjs';
import {practicals,dress} from './film-portrait.mjs';
import {plateSize,readingGlass,laserDots} from './film-glass-entry.mjs';
import {vec,put} from './film-forms.mjs';
import {look} from './draft-kit.mjs';

function optic(plate,image){
  const [w,h,d]=plateSize;
  const body=plate.material=new T.ShaderMaterial({
    uniforms:{reflection:{value:image},span:{value:vec(w/2,h/2,d/2)}},
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec3 N,P,mark;
      varying vec4 clip;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        P=world.xyz;
        N=mat3(modelMatrix)*normal;
        mark=position;
        gl_Position=projectionMatrix*viewMatrix*world;
        clip=gl_Position;
      }`,
    fragmentShader:`
      varying vec3 N,P,mark;
      varying vec4 clip;
      uniform sampler2D reflection;
      uniform vec3 span;
      void main(){
        vec3 n=normalize(N),v=normalize(cameraPosition-P);
        vec2 uv=clip.xy/clip.w*.5+.5;
        vec3 rim=span-abs(mark);
        float edge=min(rim.x,rim.y);
        float line=1.-smoothstep(.00035,.0032,edge);
        float seam=1.-smoothstep(.00013,.00053,abs(edge-.0039));
        vec3 l=normalize(vec3(.186,1.227,.195)-P);
        float hot=.17+.83*pow(max(0.,dot(l,n)),2.);
        float facing=clamp(dot(n,v),.0,1.);
        float fresnel=.041+.959*pow(1.-facing,5.);
        vec2 ray=uv+.003*vec2(sin(mark.x*41.+mark.z),cos(mark.y*23.));
        vec3 ghost=textureLod(reflection,ray,2.43).rgb;
        ghost+=.28*textureLod(reflection,ray+vec2(-.008,.006),3.54).rgb;
        ghost+=.19*textureLod(reflection,ray,5.76).rgb;
        vec3 gold=vec3(1.53,.709,.21);
        vec3 blue=vec3(.108,.48,.88);
        float scuff=.89+.052*sin(370.*mark.x+351.*mark.y)+.05*sin(628.*mark.x-767.*mark.y);
        vec3 gleam=mix(gold,blue,smoothstep(-.11,.03,mark.x));
        vec3 fringe=gleam*(.14+.81*hot)*scuff;
        vec3 tint=vec3(.005,.024,.061)*(.67+.092*hot)+.035*fringe;
        tint+=fringe*(line*.88+.34*seam+fresnel*.23);
        tint+=ghost*(fresnel+.030)*smoothstep(-.028,.027,mark.x);
        gl_FragColor=vec4(tint,.91+.08*line);
      }`
  });
  body.name='Lead glass • two surfaces';
}

function mirroredLamp(renderer,scene,pane,holder){
  const room=new T.Scene();
  room.environment=scene.environment;
  room.environmentIntensity=.2;
  const dim=scene.getObjectByName('03 • Portable lamp').clone();
  const flipped=put(room,new T.Group());
  const scale=new T.Matrix4().makeScale(1,1,-1);
  pane.updateMatrixWorld(true);
  flipped.matrixAutoUpdate=false;
  const origin=pane.matrixWorld;
  flipped.matrix.copy(origin).multiply(scale).multiply(origin.clone().invert());
  flipped.add(dim);
  const target=new T.WebGLRenderTarget(1024,576,{
    type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  });
  optic(holder,target.texture);
  return {render(camera){
    const next=renderer.getRenderTarget();
    try{
      renderer.setRenderTarget(target);
      renderer.render(room,camera);
    }finally{renderer.setRenderTarget(next);}
  },dispose(){target.dispose();}};
}

export const plateYaw=-1.197;
export function macro(camera,pane,{number,progress}){
  const s=number===42?progress:1+progress;
  const eye=pane.localToWorld(vec(.371-.019*s,.071-.014*s,.465-.013*s));
  const aim=pane.localToWorld(vec(.032+.011*s,.001,.0015));
  const focus=pane.localToWorld(vec(-.047+.037*s,.002,.0015));
  look(camera,eye.toArray(),aim.toArray(),{fov:29.71,roll:-.038+.011*s,
    focus:eye.distanceTo(focus),aperture:.19});
}
export async function archive({renderer}){
  const {scene,camera}=stage({density:0,near:.009,far:85,grade:{
    exposure:1.31,shade:.48,reach:.093,lampHaze:0,bloom:1.19,warmth:.84,
    clarity:.66,vibrance:.24,vignette:.99,grain:.58
  }});
  const [shapes,annex]=await Promise.all([model('film-lounge'),model('film-annex')]);
  dress(scene,shapes);
  dress(scene,annex);
  practicals(scene,shapes.about.lamps);
  practicals(scene,annex.about.lamps,{ambient:false});
  for(const name of ['06 • Seat','11 • Foot support','12 • Seat pan'])scene.getObjectByName(name).visible=false;
  const coat=still({scene,camera},renderer,{eye:[.479,1.38,.62],aim:[.69,1.31,.246],
    lens:{fov:32},probe:[.74,1.48,.32],reflections:.21});
  const {pane,holder}=await readingGlass(scene);
  pane.rotation.y=plateYaw;
  const light=laserDots(pane);
  // Write the glass depth *after* its illuminated core has photographed.
  // The outer lens must focus on the engraving, not the wall behind it.
  const surface=new T.Mesh(holder.geometry,new T.MeshBasicMaterial({colorWrite:false,transparent:true,depthWrite:true}));
  surface.renderOrder=9;
  pane.add(surface);
  const mirror=mirroredLamp(renderer,scene,pane,holder);
  return {scene,camera,update(frame){
    macro(camera,pane,frame);
    light(frame.time,.93);
    mirror.render(camera);
  },dispose(){mirror.dispose();coat.dispose();}};
}
