// The chin fringe and the very fine cheek hairs can subtend much less
// than a pixel. Project their real centre curves and integrate the width
// across a pixel. Keep the original depth and the colour behind the fibre.
import * as T from '/three/three.module.js';
import {lampOcclusion} from './film-crew-shadow.mjs';
import {emitters,sourceCount} from './film-crew-light.mjs';

export function fineCoat(uniforms,down){
  const viewport=new T.Vector4();
  const coat=new T.ShaderMaterial({
    defines:down?{VELLUS:1}:{},
    transparent:true,side:T.DoubleSide,depthWrite:false,
    // Preserve the destination alpha. It can encode the material beneath
    // the hairs for the mirror pass of the film camera.
    blending:T.CustomBlending,
    blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
    uniforms:{...uniforms,viewport:{value:viewport}},
    vertexShader:`
      attribute vec3 fibre,dye;
      attribute vec4 lustre;
      attribute float signedRadius;
      uniform vec4 viewport;
      varying vec3 P,N,F,ink;
      varying vec4 coverage;
      void main(){
        P=(modelMatrix*vec4(position,1.)).xyz;
        N=mat3(modelMatrix)*normal;
        F=mat3(modelMatrix)*fibre;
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

      void main(){
        float x=coverage.x,r=coverage.y;
        float area=clamp(min(x+.5,r)-max(x-.5,-r),0.,1.);
        if(area<.002)discard;
        vec3 n=normalize(N),f=normalize(F);
        vec3 v=normalize(cameraPosition-P);
        float side=1.-abs(dot(n,v));
        float edge=side*side;
        float rim=edge*edge;
        float depth=smoothstep(.01,.35,coverage.w);
        vec3 colour=ink;
        #ifdef VELLUS
          colour=vec3(.181,.128,.091)*(.68+.49*coverage.z);
          // Down is almost invisible from the front. The exposed ends
          // catch a sidelight without whitening the face inside the rim.
          // A visible highlight requires a silhouette of bare fibre.
          // Away from grazing view the same hair is seen against lit
          // skin and returns almost all of the underlying diffuse colour.
          float silhouette=1.-smoothstep(.014,.254,abs(dot(n,v)));
          area*=mix(.013,.31,silhouette*silhouette);
        #endif
        vec3 light=ambient*colour*vec3(.43,.39,.34);
        for(int i=0;i<=${sourceCount};i++){
          Ray ray=illuminate(i,P);
          if(dot(ray.energy,ray.energy)<1.e-10)continue;
          vec3 L=ray.direction;
          float front=dot(n,L);
          float enter=smoothstep(-.47,.37,front);
          if(enter<.0001)continue;
          float elevation=dot(f,L);
          float sine=sqrt(max(.0,1.-elevation*elevation));
          float phase=dot(f,v)+elevation-.067;
          float shine=exp(-21.*phase*phase/(1.+ray.span));
          float back=smoothstep(.08,.91,-dot(v,L));
          float occlusion=strandVisibility(i,P,n,L,ray.span);
          float path=mix(.066,1.,occlusion);
          vec3 bounce=.64*colour*sine*(.23+.77*max(.0,front));
          float spec=shine*(.007+.068*pow(coverage.z,3.));
          float peak=.39+.88*coverage.z;
          float transmit=edge*depth*back*(.023+.123*coverage.z)*peak;
          #ifdef VELLUS
            transmit*=.41+1.31*rim;
            spec*=.26+.74*silhouette;
            transmit*=.13+.87*silhouette;
          #else
            // The same fibres show a smaller warm lobe on the far side
            // of the jaw, coloured by the stubble and individual greys.
            float grey=smoothstep(.025,.15,colour.g);
            transmit*=.35+.64*grey;
            spec*=.73+.41*grey;
          #endif
          light+=ray.energy*(path*enter)*(bounce+spec+transmit);
        }
        gl_FragColor=vec4(light,area);
      }
    `
  });
  coat.forceSinglePass=true;
  coat.userData.filament=true;
  coat.onBeforeRender=renderer=>renderer.getCurrentViewport(viewport);
  return coat;
}

export function coatFor(lock,materials,uniforms){
  if(lock.name==='Vellus')return materials.down??=fineCoat(uniforms,true);
  if(lock.name==='Lower beard'||lock.name==='Fine stubble'){
    return materials.clipped??=fineCoat(uniforms,false);
  }
  if(lock.surface===undefined)return lock.thin&&materials.wisp?materials.wisp:materials.hair;
  return materials.beard;
}
