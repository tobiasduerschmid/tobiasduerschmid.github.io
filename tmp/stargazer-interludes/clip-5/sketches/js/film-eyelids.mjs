// Each cilium is rooted along the actual curved span between canthi and
// drawn as a ribbon that turns to the lens. A lash is a tenth of a
// millimetre thick: in most shots that is a fraction of a pixel, so the
// ribbon is widened by one pixel and its true width is integrated over
// the pixel as coverage. It shades with the face's fixtures and shadow atlas.
import * as T from '/three/three.module.js';
import {lampOcclusion} from './film-crew-shadow.mjs';
import {emitters,sourceCount} from './film-crew-light.mjs';

import {pivotingLashes} from './crew/sophia-lashes.mjs';
import {follicles,strandShape} from './crew/cilia.mjs';

const grownSegments=10;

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
          open*=smoothstep(.02,.42,dot(outward,ray.direction));
          vec3 L=ray.direction;
          float si=dot(f,L);
          float ci=sqrt(max(0.,1.-si*si));
          // Pigmented cortex: what little comes back keeps the dye's hue.
          // Cuticle: a narrow cone of the lamp's own colour (n = 1.55),
          // widened by the lamp's disk and by the pixel's share of the curl.
          float variance=.0081+.0625*ray.span*ray.span;
          float cuticle=.0465*lobe(si+sv+.05,variance)*.25;
          light+=ray.energy*open*ci*(.548*ink*(1.-.35*flank*flank)+1.05*cuticle*(1.-flank*flank));
        }
        gl_FragColor=vec4(light,area);
      }`
  });
  coat.forceSinglePass=true;
  coat.onBeforeRender=renderer=>renderer.getCurrentViewport(viewport);
  return coat;
}

function geometry(strands){
  const segments=strands[0].knots.length-1;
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
  strands.forEach(({thickness,radii,tone=1},n)=>{
    for(let q=0;q<=segments;q++){
      const u=q/segments;
      // A lash is strongest near its root and thins all the way to a fine point.
      const radius=radii?radii[q]:thickness*(.03+.97*Math.pow(Math.max(0,1-Math.pow(u,1.7)),.9));
      for(const side of [-1,1]){
        const pale=tone*(1+1.6*u*u); // thinner and browner towards the tip
        dye.setXYZ(index,.0042*pale,.0029*pale,.0023*pale);
        strand.setXYZW(index,side,radius,u,(n*.6180339)%1);
        if(q&&side>0)indices.push(index-3,index-2,index-1,index-1,index-2,index);
        index++;
      }
    }
  });
  geo.setIndex(indices);
  return geo;
}

// Epic's own lashes of this person's MetaHuman (tools/sets/eyes/epic_lashes.py says what the numbers are); null: the grown ones.
// Epic's row holds twice the lashes counted on people (318 on an upper lid; 147 on young Asian women, .41 as many below: Na 2006, Kikuchi 2015),
// all nearly as long, and keeps its full width to the last quarter: made-up lashes. KEEP: the share that stays (upper, lower), picked by a
// hash, so clumps and gaps stay uneven. STRETCH: length against Epic's, shortest and longest. A shaft thins from its lower third to a point.
const natural={keep:[.50,.95],stretch:[[.85,1.40],[.65,1.30]]};
const chance=(n,k)=>{const x=Math.sin(127.1*n+311.7*k)*43758.5453;return x-Math.floor(x);};
// Neighbours lean together towards their tips and end as one point, as her lashes do in the flat-lit picture (sources/scan, front-detail): twelve to
// fourteen tufts stand on the outer two thirds of each lid. TUFTS: how many along a whole lid, gather: how far at the tip.
const TUFTS=19,gather=.93;
function tufted(strands,rest){
  const groups=new Map(),A=new T.Vector3(),B=new T.Vector3();
  for(const s of strands){
    s.root=A.fromBufferAttribute(rest,s.a).lerp(B.fromBufferAttribute(rest,s.b),s.t).clone();
    const cell=Math.floor(s.out*TUFTS+.9*(chance(Math.floor(s.out*TUFTS*2),7)-.5)),key=[s.side,s.row,cell].join();
    (groups.get(key)??groups.set(key,[]).get(key)).push(s);
  }
  for(const group of groups.values()){
    const lead=group.reduce((a,b)=>a.radii[0]>b.radii[0]?a:b),centre=lead.root;
    group.forEach(s=>{
      const last=s.knots.length-1,pull=Math.min(1,gather*(.72+.4*chance(Math.round(1e6*s.out),4)));
      s.knots.forEach((k,q)=>{const u=Math.pow(q/last,1.4)*pull;k.x+=u*(centre.x-s.root.x);k.y+=.8*u*(centre.y-s.root.y);k.z+=.8*u*(centre.z-s.root.z);});
      s.knots.forEach((k,q)=>{const from=s.knots[Math.max(0,q-1)],to=s.knots[Math.min(last,q+1)];k.dx=to.x-from.x;k.dy=to.y-from.y;k.dz=to.z-from.z;});
    });
  }
  return strands;
}
function groomed(packet,rest){
  if(!packet)return null;
  const [count,points]=packet,size=9+4*points,strands=[];
  for(let n=0;n<count;n++){
    const d=packet.subarray(2+n*size,2+(n+1)*size),[a,b,t,upper,side,out]=d,knots=[],radii=[],row=upper?0:1;
    // Above, the rest of the row stays as short growing hairs: with the roots they make the dark line that the long ones stand in.
    const full=chance(n,1)<=natural.keep[row];
    if(!full&&!upper)continue;
    const root=upper?.5:.35; // the lids were moved after Epic's groom was fitted: its roots stood on the lid's face, up to 1.5 mm above the rim
    const [short,long]=natural.stretch[row],grown=full?short+(long-short)*Math.pow(chance(n,2),.8):.22+.24*chance(n,2);
    // The first lashes beside the nose are the smallest: the row begins with them, not with a step.
    const size_=grown*(.45+.55*T.MathUtils.smoothstep(out,.30,.56));
    const at=q=>[size_*d[9+4*q],size_*d[10+4*q],size_*d[11+4*q]];
    for(let q=0;q<points;q++){
      const here=at(q),from=at(Math.max(0,q-1)),to=at(Math.min(points-1,q+1));
      // Lower lashes stand at the front edge of the lid's rim, not under it on the cheek's side.
      knots.push({x:root*d[6]+here[0],y:root*d[7]+here[1],z:root*d[8]+here[2],dx:to[0]-from[0],dy:to[1]-from[1],dz:to[2]-from[2]});
      radii.push(.5*(upper?1.08:.84)*d[12+4*q]*(.82+.3*chance(n,3))*Math.pow(1-Math.pow(q/(points-1),1.6),.8));
    }
    strands.push({a,b,t,side,row,out,knots,radii,tone:.85+.3*((n*.7548777)%1),hinge:upper?1.26+.15*Math.pow(Math.sin(Math.PI*out),.49)-.16*out:0});
  }
  return tufted(strands,rest);
}

export function eyelashes(meta,master,headMesh,key,packet=null){
  const rest=headMesh.geometry.attributes.rest;
  const points={};
  for(const loop of meta.rings.slice(0,2)){
    for(const index of loop)points[index]=new T.Vector3().fromBufferAttribute(rest,index).toArray();
  }
  let strands=groomed(packet,rest);
  if(!strands){
    strands=follicles(key,meta.rings,points);
    for(const strand of strands)strand.knots=strandShape(strand,grownSegments);
  }
  const segments=strands[0].knots.length-1;
  if(key==='sophia'&&packet){
    // Shaft diameter is fixed at the follicle. Keep it attached to
    // each hair through all poses, including the tapered tip.
    for(const hair of strands){
      const width=hair.row?0.89:1.07;
      for(let i=0;i<hair.radii.length;i++)hair.radii[i]*=width;
    }
  }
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
  const turns=new Map();
  const roll=key==='sophia'&&packet?pivotingLashes(meta.eyes,strands,chance):null;
  const skull=new T.Matrix3(),anchor=new T.Vector3();
  for(const {a} of strands)if(!turns.has(a))turns.set(a,new T.Matrix3());
  /** TURNOF(point, matrix3): how the lid's rim has turned there against rest, in the skull's axes (rig/face.mjs). Without it the blink's own hinge. */
  function follow(face,head,blink,turnOf,controls){
    if(turnOf){
      for(const [id,m] of turns)turnOf(id,m);
      roll?.prepare(turns,blink,controls);
    }
    rotation.setFromMatrix4(head);
    if(roll){skull.copy(rotation).transpose();anchor.setFromMatrixPosition(head);}
    center.copy(origin).applyMatrix4(head);
    let i=0;
    for(const strand of strands){
      const {a,b,t,knots,hinge}=strand;
      const turned=turnOf&&turns.get(a);
      point.fromBufferAttribute(face,a).lerp(other.fromBufferAttribute(face,b),t);
      // Pivot the entire cilium about the root as the lid rolls down.
      // A vertical bend alone changes its length halfway through a blink.
      const tilt=roll&&turned?roll.rotate(strand,turned,blink,point,anchor,skull):null;
      const c=Math.cos(hinge*blink),s=Math.sin(hinge*blink);
      for(let q=0;q<=segments;q++){
        const {x,y,z,dx,dy,dz}=knots[q];
        if(tilt){
          base.set(x,y,z).applyMatrix3(tilt.swing).add(tilt.offset);
          dir.set(dx,dy,dz).applyMatrix3(tilt.swing);
        }else if(turned){
          base.set(x,y,z).applyMatrix3(turned);
          dir.set(dx,dy,dz).applyMatrix3(turned);
        }else{
          base.set(x,y*c-z*s,z*c+y*s);
          dir.set(dx,dy*c-dz*s,dz*c+dy*s);
        }
        base.applyMatrix3(rotation).add(point);
        dir.normalize().applyMatrix3(rotation);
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
