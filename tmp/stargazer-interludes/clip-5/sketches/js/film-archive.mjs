// A macro insert. The reflection is the very lamp on the other side of the
// table. A second, reversed copy of the geometry supplies its virtual image.
import * as T from '/three/three.module.js';
import {shipGrain,finishCabin,trimWindow} from './film-ship-finish.mjs';
import {model,picture} from '/js/assets.mjs';
import {stage,still} from './film-light.mjs';
import {practicals,dress} from './film-portrait.mjs';
import {plateSize,readingGlass,laserDots} from './film-glass-entry.mjs';
import {vec,put} from './film-forms.mjs';
import {look} from './draft-kit.mjs';

function optic(plate,image,{smears,polish}){
  const [w,h,d]=plateSize;
  const body=plate.material=new T.ShaderMaterial({
    uniforms:{reflection:{value:image},handled:{value:smears},lapped:{value:polish},span:{value:vec(w/2,h/2,d/2)}},
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec3 N,P,mark;
      varying vec4 clip;
      varying vec2 imageScale;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        P=world.xyz;
        N=mat3(modelMatrix)*normal;
        mark=position;
        gl_Position=projectionMatrix*viewMatrix*world;
        clip=gl_Position;
        imageScale=.5*vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
      }`,
    fragmentShader:`
      varying vec3 N,P,mark;
      varying vec4 clip;
      varying vec2 imageScale;
      uniform sampler2D reflection,handled,lapped;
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
        vec4 wearMap=texture2D(handled,.5+.493*mark.xy/span.xy);
        vec3 abrasions=texture2D(lapped,2.81*mark.xy+.5).rgb;
        float oxide=abrasions.r-.5;
        float finger=clamp(wearMap.g+wearMap.r*.31,0.,1.);
        float grazingPath=1.-facing;
        float wheel=length(mark.xy+vec2(.312,.093))*5711.+2.2*oxide;
        float sweep=cos(wheel)*(1.-smoothstep(.8,3.1,fwidth(wheel)));
        float haze=max(0.,abrasions.b-.037)*(.34+finger);
        float flutter=abrasions.g-.5+.072*sweep;
        vec2 ray=uv+.0009*vec2(oxide,flutter)+.00174*(wearMap.ga-.5);
        ray+=.00182*vec2(sin(mark.x*41.+mark.z),cos(mark.y*23.));
        // The faint return from the inner face shifts as the viewing angle changes.
        vec3 inGlass=refract(-v,n,1./1.513);
        float cosine=abs(dot(inGlass,n));
        vec3 displacement=(inGlass+cosine*n)*(4.*span.z/max(.2,cosine));
        vec3 inner=(viewMatrix*vec4(displacement,0.)).xyz;
        vec2 shift=(imageScale*inner.xy+(uv-.5)*inner.z)/max(.04,clip.w-inner.z);
        float blur=1.17+1.14*finger+.38*haze;
        vec3 ghost=textureLod(reflection,ray,blur).rgb;
        ghost+=.187*textureLod(reflection,ray+shift,blur+.78).rgb;
        ghost+=.15*textureLod(reflection,ray,5.74).rgb;
        vec3 gold=vec3(1.53,.709,.21);
        vec3 blue=vec3(.108,.48,.88);
        float scuff=.89+.27*oxide+.154*flutter+.032*sweep+.31*haze;
        vec3 gleam=mix(gold,blue,smoothstep(-.11,.03,mark.x));
        vec3 fringe=gleam*(.14+.81*hot)*scuff;
        vec3 tint=vec3(.004,.019,.051)*(.65+.092*hot)+.027*fringe;
        vec2 shoulder=rim.xy-abs(vec2(dFdx(edge),dFdy(edge)));
        float side=min(shoulder.x,shoulder.y);
        float ledge=1.-smoothstep(.00019,.0007,abs(side-.00166));
        float roll=1.-smoothstep(.0,.011,edge);
        float fleck=(.042*oxide+.012*flutter+.217*haze)*(.62+grazingPath);
        tint+=fringe*(line*.58+.29*seam+fresnel*.23+.7*ledge+fleck);
        tint+=gleam*(.021+.154*hot)*roll*(.34+finger+.08*sweep);
        tint+=vec3(.048,.108,.224)*(.13*finger+.18*oxide+.47*haze);
        // Absorption through the rolled cut edge. Resolve a cool green
        // core between two narrow specular returns at grazing incidence.
        float bevel=1.-smoothstep(.0004,.0045,edge);
        float bevelLight=pow(clamp(dot(reflect(-v,n),l),0.,1.),24.);
        float bevelMark=1.-smoothstep(.00013,.00054,abs(edge-.00251));
        vec3 reflected=mix(gleam,vec3(.28,1.,.843),.34);
        tint*=1.-.21*bevelMark;
        tint+=bevel*scuff*reflected*(.129+.52*grazingPath+1.9*bevelLight);
        tint+=fringe*smoothstep(.06,.69,haze)*.159;
        ghost*=1.-.136*finger-.38*haze;
        tint=max(vec3(0.),tint);
        tint+=ghost*(fresnel+.030)*smoothstep(-.028,.027,mark.x);
        gl_FragColor=vec4(tint,.91+.08*line);
      }`
  });
  body.name='Lead glass • two surfaces';
}

function mirroredLamp(renderer,scene,pane,holder,textures){
  const room=new T.Scene();
  room.environment=scene.environment;
  room.environmentIntensity=.313;
  const dim=scene.getObjectByName('03 • Portable lamp').clone();
  const flipped=put(room,new T.Group());
  const scale=new T.Matrix4().makeScale(1,1,-1);
  pane.updateMatrixWorld(true);
  flipped.matrixAutoUpdate=false;
  const origin=pane.matrixWorld;
  flipped.matrix.copy(origin).multiply(scale).multiply(origin.clone().invert());
  flipped.add(dim);
  const pixels=renderer.getDrawingBufferSize(new T.Vector2());
  const width=Math.max(1024,Math.min(pixels.x,2048));
  const target=new T.WebGLRenderTarget(width,Math.round(width*9/16),{
    type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  });
  optic(holder,target.texture,textures);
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
export async function archive({renderer},trajectory=macro){
  const {scene,camera}=stage({density:0,near:.009,far:85,grade:{
    exposure:1.31,shade:.48,reach:.093,lampHaze:0,bloom:1.19,warmth:.84,
    clarity:.66,vibrance:.24,vignette:.99,grain:.58
  }});
  const [shapes,annex,smears,polish]=await Promise.all([
    model('film-lounge'),model('film-annex'),picture('glass-touched'),shipGrain()
  ]);
  dress(scene,shapes);
  dress(scene,annex);
  await trimWindow(scene);
  finishCabin(scene,polish);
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
  const mirror=mirroredLamp(renderer,scene,pane,holder,{smears,polish});
  return {scene,camera,update(frame){
    trajectory(camera,pane,frame);
    light(frame.time,.93);
    mirror.render(camera);
  },dispose(){mirror.dispose();coat.dispose();}};
}
