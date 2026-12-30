// Each cilium is rooted along the actual curved span between canthi and
// drawn as a ribbon that turns to the lens. A lash is a tenth of a
// millimetre thick: in most shots that is a fraction of a pixel, so the
// ribbon is widened by one pixel and its true width is integrated over
// the pixel as coverage. It shades with the face's fixtures and shadow atlas.
import * as T from '/three/three.module.js';
import {lampOcclusion} from './film-crew-shadow.mjs';
import {emitters,sourceCount} from './film-crew-light.mjs';

import {follicles,strandShape} from './crew/cilia.mjs';

const segments=7;

function lashCoat(uniforms){
  const viewport=new T.Vector4();
  const coat=new T.ShaderMaterial({
    transparent:true,side:T.DoubleSide,depthWrite:false,
    // Keep the destination alpha: it tells the mirror pass which material
    // lies under the hairs.
    blending:T.CustomBlending,
    blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
    uniforms:{...uniforms,viewport:{value:viewport}},
    vertexShader:`
      attribute vec3 fibre,dye;
      attribute vec4 strand; // side, radius in metres, place along, seed
      uniform vec4 viewport;
      uniform vec3 center;
      varying vec3 P,F,R,ink;
      varying vec4 coverage;
      void main(){
        P=(modelMatrix*vec4(position,1.)).xyz;
        F=mat3(modelMatrix)*fibre;
        R=P-center;
        ink=dye;
        vec4 plane=viewMatrix*vec4(P,1.);
        vec3 across=cross(mat3(viewMatrix)*F,plane.xyz);
        across*=inversesqrt(max(1.e-14,dot(across,across)));
        float pixel=max(1.e-7,-2.*plane.z/(projectionMatrix[1][1]*viewport.w));
        float radius=strand.y/pixel;
        float spread=strand.x*(radius+.75);
        plane.xyz+=across*(pixel*spread);
        gl_Position=projectionMatrix*plane;
        coverage=vec4(spread,radius,strand.z,strand.w);
      }`,
    fragmentShader:`
      varying vec3 P,F,R,ink;
      varying vec4 coverage;
      uniform vec3 lamp;
      uniform float warmth;
      const vec3 warm=vec3(1.,.578,.326);
      ${emitters}
      ${lampOcclusion}
      float lobe(float x,float variance){
        return exp(-.5*x*x/variance)*inversesqrt(6.2831853*variance);
      }
      void main(){
        // The part of this pixel's width that the shaft covers.
        float x=coverage.x,r=coverage.y;
        float area=clamp(min(x+.5,r)-max(x-.5,-r),0.,1.);
        if(area<.004)discard;
        vec3 f=normalize(F),V=normalize(cameraPosition-P);
        vec3 outward=normalize(R);
        // A round shaft: across a resolved lash the flanks turn away.
        float flank=r>.75?clamp(x/r,-1.,1.):0.;
        float sv=dot(f,V);
        vec3 light=ambient*ink*vec3(.48,.44,.39);
        for(int i=0;i<=${sourceCount};i++){
          Ray ray=illuminate(i,P);
          if(dot(ray.energy,ray.energy)<1.e-10)continue;
          // Lashes are few: every one reads the face's shadow atlas, also in
          // the quick quality, or a rim lamp behind the head lights them.
          float open=mix(.084,1.,emitterPath(i,P,outward,ray.direction,ray.span,true).x);
          // The lashes stand on the front of the skull. A lamp behind the
          // plane of the face is hidden by the orbit and the temple,
          // which the atlas is too coarse to resolve at this scale.
          open*=smoothstep(-.22,.24,dot(outward,ray.direction));
          vec3 L=ray.direction;
          float si=dot(f,L);
          float ci=sqrt(max(0.,1.-si*si));
          // Pigmented cortex: what little comes back keeps the dye's hue.
          // Cuticle: a narrow cone of the lamp's own colour (n = 1.55),
          // widened by the lamp's disk and by the pixel's share of the curl.
          float variance=.0081+.0625*ray.span*ray.span;
          float cuticle=.0465*lobe(si+sv+.05,variance)*.25;
          light+=ray.energy*open*ci*(.548*ink*(1.-.35*flank*flank)+1.72*cuticle*(1.-flank*flank));
        }
        gl_FragColor=vec4(light,area);
      }`
  });
  coat.forceSinglePass=true;
  coat.onBeforeRender=renderer=>renderer.getCurrentViewport(viewport);
  return coat;
}

function geometry(strands){
  const count=strands.length*(segments+1)*2;
  const geo=new T.BufferGeometry(),indices=[];
  function attribute(name,size,dynamic=true){
    const a=new T.BufferAttribute(new Float32Array(count*size),size);
    if(dynamic)a.setUsage(T.DynamicDrawUsage);
    geo.setAttribute(name,a);
    return a;
  }
  attribute('position',3);
  attribute('fibre',3);
  const dye=attribute('dye',3,false),strand=attribute('strand',4,false);
  let index=0;
  strands.forEach(({thickness,tone=1},n)=>{
    for(let q=0;q<=segments;q++){
      const u=q/segments;
      // The shaft keeps its width over two thirds of its length and then
      // runs out into a fine point.
      const radius=thickness*(u<.6?1-.12*u/.6:.88*Math.pow(Math.max(0,1-(u-.6)/.4),.85)+.02);
      for(const side of [-1,1]){
        dye.setXYZ(index,.011*tone,.0062*tone,.0044*tone);
        strand.setXYZW(index,side,radius,u,(n*.6180339)%1);
        if(q&&side>0)indices.push(index-3,index-2,index-1,index-1,index-2,index);
        index++;
      }
    }
  });
  geo.setIndex(indices);
  return geo;
}

export function eyelashes(meta,master,headMesh,key){
  const rest=headMesh.geometry.attributes.rest;
  const points={};
  for(const loop of meta.rings.slice(0,2)){
    for(const index of loop)points[index]=new T.Vector3().fromBufferAttribute(rest,index).toArray();
  }
  const strands=follicles(key,meta.rings,points);
  for(const strand of strands)strand.knots=strandShape(strand,segments);
  const geo=geometry(strands);
  const {position,fibre}=geo.attributes;
  const origin=new T.Vector3(...meta.eyes[0]).lerp(new T.Vector3(...meta.eyes[1]),.5);
  origin.z-=.046;
  const center=new T.Vector3();
  const skin=headMesh.material[0].uniforms;
  const mesh=new T.Mesh(geo,lashCoat({...skin,center:{value:center}}));
  mesh.name='Cilia';
  mesh.frustumCulled=false;
  mesh.renderOrder=2;
  const point=new T.Vector3(),other=new T.Vector3(),base=new T.Vector3();
  const dir=new T.Vector3(),rotation=new T.Matrix3();
  function follow(face,head,blink){
    rotation.setFromMatrix4(head);
    center.copy(origin).applyMatrix4(head);
    let i=0;
    for(const {a,b,t,knots,hinge} of strands){
      point.fromBufferAttribute(face,a).lerp(other.fromBufferAttribute(face,b),t);
      // Pivot the entire cilium about the root as the lid rolls down.
      // A vertical bend alone changes its length halfway through a blink.
      const c=Math.cos(hinge*blink),s=Math.sin(hinge*blink);
      for(let q=0;q<=segments;q++){
        const {x,y,z,dx,dy,dz}=knots[q];
        base.set(x,y*c-z*s,z*c+y*s).applyMatrix3(rotation).add(point);
        dir.set(dx,dy*c-dz*s,dz*c+dy*s).normalize().applyMatrix3(rotation);
        for(let k=0;k<2;k++){
          position.setXYZ(i,base.x,base.y,base.z);
          fibre.setXYZ(i++,dir.x,dir.y,dir.z);
        }
      }
    }
    position.needsUpdate=fibre.needsUpdate=true;
  }
  return {mesh,follow};
}
