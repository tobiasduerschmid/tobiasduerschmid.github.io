// The chin fringe and the very fine cheek hairs can subtend much less
// than a pixel. Project their real centre curves and integrate the width
// across a pixel. Keep the original depth and the colour behind the fibre.
import * as T from '/three/three.module.js';
import {lampOcclusion} from './film-crew-shadow.mjs';
import {emitters,sourceCount} from './film-crew-light.mjs';
import {marksMatte} from './film-hair-matte.mjs';
import {carriedRoots} from './film-groom-roots.mjs';
import {fibreModel,scatterTexture} from './film-groom-fibre.mjs';

// Where a point of the hair is now, its skin's normal and its own direction: from the graphics card's own skin, or as the processor left them.
const grown=`
  #ifdef CARRIED
  ${carriedRoots}
  #endif
  void grown(out vec3 p,out vec3 n,out vec3 f){
    p=position;f=fibre;
    #ifdef CARRIED
    carried(p,n,f);
    #else
    n=normal;
    #endif
  }`;
const carriage=uniforms=>uniforms.skinNow?{CARRIED:1}:{};

// REAL: the hairs of the down have their real thickness and number (Epic's peach fuzz) instead of standing for many: more of each one is seen.
export function fineCoat(uniforms,down,real=false){
  const viewport=new T.Vector4();
  const coat=new T.ShaderMaterial({
    defines:{...down&&{VELLUS:1},...real&&{REAL:1},...carriage(uniforms)},
    transparent:true,side:T.DoubleSide,depthWrite:false,
    // Preserve the destination alpha. It can encode the material beneath
    // the hairs for the mirror pass of the film camera.
    blending:T.CustomBlending,
    blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
    uniforms:{...uniforms,viewport:{value:viewport},scatterTable:{value:scatterTexture()}},
    vertexShader:`
      attribute vec3 fibre,dye;
      attribute vec4 lustre;
      attribute float signedRadius;
      uniform vec4 viewport;
      varying vec3 P,N,F,ink;
      varying vec4 coverage;
      ${grown}
      void main(){
        vec3 place,facing,flow;
        grown(place,facing,flow);
        P=(modelMatrix*vec4(place,1.)).xyz;
        N=mat3(modelMatrix)*facing;
        F=mat3(modelMatrix)*flow;
        ink=dye;
        vec4 plane=viewMatrix*vec4(P,1.);
        vec3 normalToStrand=cross(mat3(viewMatrix)*F,plane.xyz);
        float inv=inversesqrt(max(1.e-12,dot(normalToStrand,normalToStrand)));
        float pixelSize=max(.000001,-2.*plane.z/(projectionMatrix[1][1]*viewport.w));
        float radius=abs(signedRadius)/pixelSize;
        float spread=sign(signedRadius)*(radius+.61);
        plane.xyz+=normalToStrand*(inv*pixelSize*spread);
        gl_Position=projectionMatrix*plane;
        coverage=vec4(spread,radius,lustre.x,lustre.w);
      }
    `,
    fragmentShader:`
      varying vec3 P,N,F,ink;
      varying vec4 coverage;
      uniform vec3 lamp;
      uniform float warmth;
      const vec3 warm=vec3(1.,.578,.326);
      ${emitters}
      ${lampOcclusion}
      ${fibreModel}

      void main(){
        float x=coverage.x,r=coverage.y;
        float area=clamp(min(x+.5,r)-max(x-.5,-r),0.,1.);
        if(area<.002)discard;
        vec3 n=normalize(N),f=normalize(F);
        vec3 v=normalize(cameraPosition-P);
        float side=1.-abs(dot(n,v));
        float edge=side*side;
        vec3 colour=ink;
        float rough=mix(.30,.50,coverage.z),shine=.5;
        #ifdef VELLUS
          // Epic's peach fuzz (MI_PeachFuzz: melanin .6, half its colour taken out, reflection .3 from the front and .2 at the edge).
          // Before lit skin it all but vanishes, along an edge with the light behind it, it glows.
          colour=vec3(.0125,.0085,.0061);
          rough=mix(.26,.54,coverage.z);
          shine=mix(.3,.2,edge);
          #ifndef REAL
          // One hair of the older packets stands for many.
          area*=mix(.013,.31,pow(1.-smoothstep(.014,.254,abs(dot(n,v))),2.));
          #endif
        #endif
        Hair hair=hairAt(colour,-f,v,rough,shine,0.);
        vec3 light=ambient*hairRoom(hair,1.)*vec3(.43,.42,.44);
        for(int i=0;i<=${sourceCount};i++){
          Ray ray=illuminate(i,P);
          if(dot(ray.energy,ray.energy)<1.e-10)continue;
          vec3 L=ray.direction;
          float front=dot(n,L),enter=smoothstep(.04,.45,front);
          if(enter<.0001)continue;
          if(i==${sourceCount})ray.energy*=vec3(.941,1.374,1.563);
          #ifdef VELLUS
          enter*=mix(1.,.5,smoothstep(.1,.6,-dot(v,L)));      // Epic's TT_Mult: half of what goes through
          #endif
          float path=emitterPath(i,P,n,L,ray.span,false).x;      // the same shadow as the skin's: no light through the nose into a nostril
          // The lamp on the hair, and the lit skin behind it seen through it.
          light+=ray.energy*(path*enter)*(1.72*hairLight(hair,L,ray.span,0.,0.,0.,0.)+hair.on*max(0.,front)*.548*vec3(.42,.24,.16));
        }
        gl_FragColor=vec4(light,area);
      }
    `
  });
  coat.forceSinglePass=true;
  coat.userData.filament=true;
  coat.onBeforeRender=renderer=>renderer.getCurrentViewport(viewport);
  return down?coat:marksMatte(coat);
}

// The shadow a lone hair throws on the skin close under it (lock "Contact shade" of the packets): short pieces of a soft
// line that lies on the skin. It multiplies what is behind it, so it is right in every light.
function contactShade(uniforms){
  const {skinNow,rootRest,skinToHead}=uniforms;
  const coat=new T.ShaderMaterial({
    defines:carriage(uniforms),uniforms:skinNow?{skinNow,rootRest,skinToHead}:{},
    transparent:true,side:T.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
    blending:T.CustomBlending,blendSrc:T.ZeroFactor,blendDst:T.SrcColorFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
    vertexShader:`
      attribute vec3 fibre,dye;
      attribute float signedRadius;
      varying float across,dark;
      ${grown}
      void main(){
        vec3 place,facing,flow;
        grown(place,facing,flow);
        vec3 side=normalize(cross(facing,flow));
        across=sign(signedRadius);
        dark=dye.r;
        // It lies on the tangent plane of one triangle; the skin beside it curves. Draw it four millimetres nearer the lens.
        vec4 view=modelViewMatrix*vec4(place+side*signedRadius,1.);
        gl_Position=projectionMatrix*view;
        view.xyz*=1.-.004/max(.1,length(view.xyz));
        vec4 near=projectionMatrix*view;
        gl_Position.z=near.z/near.w*gl_Position.w;
      }`,
    fragmentShader:`
      varying float across,dark;
      void main(){
        float soft=max(0.,exp(-3.2*across*across)-.041);
        gl_FragColor=vec4(1.-dark*soft*vec3(.80,.90,.94),1.);
      }`
  });
  coat.forceSinglePass=true;
  coat.userData.filament=true;
  return coat;
}

export function coatFor(lock,materials,uniforms){
  if(lock.name==='Contact shade'||lock.name==='Rooted shade')return materials.shade??=contactShade(uniforms);
  if(lock.name==='Vellus')return lock.girth===undefined?materials.down??=fineCoat(uniforms,true):materials.realDown??=fineCoat(uniforms,true,true);
  if(lock.name==='Lower beard'||lock.name==='Fine stubble'){
    return materials.clipped??=fineCoat(uniforms,false);
  }
  if(lock.surface===undefined)return lock.thin&&materials.wisp?materials.wisp:materials.hair;
  return lock.thin&&materials.whisker?materials.whisker:materials.beard;
}
