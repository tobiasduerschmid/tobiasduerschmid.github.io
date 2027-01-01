// Tapered, opaque geometry in the rest frame. A lock keeps its cross section
// through a camera move and shares the scene depth buffer with the face and ears.
import * as T from '/three/three.module.js';
import {RADIUS_SCALE} from './film-groom-light.mjs';
import {looseness} from './crew/follow.mjs';
import {melaninColour,pigments} from './film-groom-fibre.mjs';

const fine=new Set(['Wisps','Crown wisps','Flyaways','Feather','Halo','Brows','Fringe','Tendrils','Face tendrils','Stubble']);
const facial=new Set(['Vellus','Lower beard','Fine stubble','Beard','Under lip','Brows','Stubble','Jaw','Chin','Sideburns','Moustache']);
const seated=new Set(['Forelock','Behind ears','Ringlets','Ear curls','Ear sweep','Nape','Hairline','Waves','Crest','Sweep','Parting','Fine hair','Temples','Fringe']);
const silver={'Lower beard':.273,Beard:.254,Moustache:.178,'Under lip':.194,Jaw:.127,Sideburns:.16,Brows:.065,
              Feather:.174,Crest:.196,'Ear sweep':.163,Nape:.17};

// Share of a person's scalp hairs that have lost their pigment. The packets'
// grey maps leave the Captain's main waves black (mean .02); his silver used
// to be added by the old light model instead. Until the packets carry it
// (see notes/requests.md), a strand is at least this grey, give or take.
const greying={captain:0};  // hair shape, 29 Dec: the new packets carry his real grey mix (notes/requests.md)

function ink(live,name){
  // The wisps use the same count at both densities.
  if(name==='Wisps')return 1.41;
  if(name==='Crown wisps')return 1.32;
  if(name==='Ear curls')return live?1.86:1.17;
  if(name==='Vellus')return live?2.27:1.02;
  if(name==='Lower beard')return live?1.68:1.12;
  if(name==='Fine stubble')return live?1.98:1.04;
  if(name==='Brows')return live?1.36:1.19;
  if(name==='Beard')return live?1.76:1.45;
  if(name==='Stubble')return live?1.63:1.32;
  if(name==='Sideburns')return live?1.82:1.31;
  if(facial.has(name))return live?1.17:.89;
  if(name==='Forelock')return live?1.72:1.04;
  if(name==='Fringe')return live?1.3:1.12;
  if(name==='Ear sweep')return live?2.77:1.53;
  if(name==='Behind ears')return live?2.04:1.03;
  if(name==='Nape')return live?2.69:1.74;
  if(name==='Halo')return live?2.38:1.76;
  if(name==='Silk')return live?2.75:1.56;
  if(name==='Fine hair')return live?1.62:1.24;
  if(name==='Temples')return live?2.52:1.54;
  if(name==='Loose curls')return live?3.24:1.87;
  if(name==='Crown')return live?3.62:1.92;
  if(name==='Hairline')return live?2.87:1.96;
  if(name==='Face tendrils')return live?1.58:1.29;
  if(fine.has(name))return live?2.5:1.56;
  if(name==='Temple fade')return live?3.4:2.58;
  if(name==='Coils')return live?4.91:2.98;
  if(name==='Fade'||name==='Twists')return live?5.4:3.75;
  return live?4.6:2.32;
}

// &melanin=.95 and &painted=0 on a page: another pigment for everybody, to lay the picture beside a path-traced one.
const query=new URLSearchParams(globalThis.location?.search),asked=Object.fromEntries(['melanin','vary','redness','painted'].filter(n=>query.has(n)).map(n=>[n,+query.get(n)]));

function strandState(i){
  // A strand keeps its own pigment and glints across all its vertices.
  const noise=j=>((Math.imul(j^0x738c9b21,0x5851f42d)>>>4)%3457)/3457;
  return {colour:.4+1.22*noise(i),width:.74+.53*noise(i+901),
          tilt:1.78*noise(i+398)-.89,gloss:noise(i+2513),angle:noise(i+9577)};
}

function connections(n,m,sides){
  const segments=sides===3?3:1;
  const Index=n*m*sides<65536?Uint16Array:Uint32Array;
  const indices=new Index(n*(m-1)*6*segments);
  let offset=0;
  for(let k=0;k<n;k++){
    for(let j=1;j<m;j++){
      const start=(k*m+j-1)*sides;
      for(let edge=0;edge<segments;edge++){
        const a=start+edge, b=start+(edge+1)%sides;
        indices[offset++]=a;
        indices[offset++]=a+sides;
        indices[offset++]=b;
        indices[offset++]=b;
        indices[offset++]=a+sides;
        indices[offset++]=b+sides;
      }
    }
  }
  return new T.BufferAttribute(indices,1);
}

// A small number of polished outer fibres catch the rim. The body of the
// sweep, the brow and the beard absorb more light as the hair gets shorter.
const shine = {
  'Crown wisps':1.25, 'Ear curls':.46, 'Forelock':.59, 'Fringe':.46, 'Fine hair':.5, 'Hairline':.53, 'Behind ears':.32,
  'Sweep':.67, 'Parting':.51, 'Silk':.81, 'Twist':.41, 'Temples':.58,
  'Ear sweep':.54, 'Nape':1.33, 'Wisps':1.36, 'Flyaways':1.43, 'Feather':1.05, 'Halo':1.58, 'Face tendrils':.62,'Tendrils':.72,
  'Fade':.49,'Temple fade':.53, 'Coils':.72, 'Twists':.72, 'Underlayer':.6,
  'Loops':.78, 'Chignon':.81, 'Crown':.64, 'Waves':.73, 'Crest':.94
};

export function strands(meta,lock,buffer,material){
  const n=Math.max(1,Math.round(lock.n*lock.share)),m=lock.m;
  // Free hair is drawn as a ribbon that turns to the lens, so two edges
  // are enough. Hairs carried by the skin keep their baked cross section.
  const ribbon=!!material.userData.ribbon;
  const facing=ribbon&&lock.surface===undefined;
  const sides=fine.has(lock.name)&&!facing&&!material.userData.filament?3:2;
  const xyz=new Uint16Array(buffer,lock.xyz,n*m*3);
  const grey=lock.grey!==undefined?new Uint8Array(buffer,lock.grey,n*m):null;
  const exposure=lock.exposure!==undefined?new Uint8Array(buffer,lock.exposure,n):null;
  const width=lock.width!==undefined?new Uint8Array(buffer,lock.width,n):null;
  // The thickness of every hair from root to tip, 128 = its own (capture/detail.py). Then nothing is thinned or varied here.
  const girth=lock.girth!==undefined?new Uint8Array(buffer,lock.girth,n*m):null;
  const tone=lock.tone!==undefined?new Uint8Array(buffer,lock.tone,n*m):null;
  const tint=lock.tint!==undefined?new Uint8Array(buffer,lock.tint,n*2):null;
  const windows=lock.window!==undefined?new Uint16Array(buffer,lock.window,n*m):null;
  // Lone hairs are kept whole in both packets and drawn at their own width.
  const thickness=lock.ink??(lock.thin?1.15:ink(meta.live,lock.name));
  // Captured hair (tools/sets/groom/capture): `dye` is the colour at tone 1 and
  // `tone` the pigment painted at each point, in stops of 32 steps. Nothing
  // random is laid over it: the differences between hairs are the painted ones.
  const measured=lock.dye?new T.Color(...lock.dye):null;
  // Dark hair has the colour of its melanin. Only hair the packet calls grey (the Captain's) keeps the painted colour.
  const pigmented=measured&&measured.g<.04?{...pigments[meta.key],...asked}:null,own=new T.Color();
  const greyed=lock.surface===undefined&&!facial.has(lock.name)?greying[meta.key]??0:0;
  // A reduced sampling represents several hairs with a single ribbon.
  // Bring that ribbon down to a fine root where it enters the skin.
  const behind=lock.name==='Behind ears'||lock.name==='Ringlets';
  const rootSpan=seated.has(lock.name)?Math.max(2,(m-1)*(behind?.156:.087)):0;
  const vertexCount=n*m*sides;
  const positions=new Float32Array(vertexCount*3);
  const cuticle=material.userData.filament?new Float32Array(vertexCount):null;
  const halfWidth=ribbon?new Int16Array(vertexCount):null;
  const normals=new Int16Array(vertexCount*3);
  const flow=new Int16Array(vertexCount*3);
  const dye=new Uint16Array(vertexCount*3);
  const response=facial.has(lock.name)?.21:shine[lock.name]??1;
  const lustre=new Uint8Array(vertexCount*4);
  const aperture=lock.surface!==undefined?null:new Uint16Array(vertexCount);
  const [x0,y0,z0]=meta.origin,step=meta.step;
  // Lone hairs come after a turn of the head (crew/follow.mjs): how far, at each point.
  const loose=facing&&material.defines.FILAMENT&&windows?new Uint8Array(vertexCount):null,gives=loose&&new Uint8Array(m);
  const center=new T.Vector3(x0+.25,z0+.274,-y0-.25);
  const base=new T.Color(...meta.keyColor);
  // What a mass of unpigmented hair returns. Scalp hair without an entry in
  // the table: .15 and nearly neutral (it was .21 and warm, set when the
  // old light model lit the hair less from the front; with every lamp
  // counted it read as blond in the lounge).
  const white=silver[lock.name]??.15;
  const pewter=silver[lock.name]?new T.Color(white,white*.917,white*.862):new T.Color(white,white*.97,white*.95);
  const pigment=new T.Color();
  const point=new T.Vector3(),last=new T.Vector3(),next=new T.Vector3();
  const tangent=new T.Vector3(),side=new T.Vector3(),normal=new T.Vector3();
  const before=new T.Vector3(),q=new T.Vector3(),vertex=new T.Vector3(),N=new T.Vector3();
  const scale=32767;
  function read(p,k){
    return p.set(x0+step*xyz[k],z0+step*xyz[k+2],-y0-step*xyz[k+1]);
  }
  function write(axis,array,at){
    array[at]=axis.x*scale;
    array[at+1]=axis.y*scale;
    array[at+2]=axis.z*scale;
  }

  for(let i=0;i<n;i++){
    const style=strandState(i);
    if(girth)style.width=1;
    const faded=greyed?Math.min(1,Math.max(0,greyed+(meta.live?.5:.8)*(style.angle-.5))):0;
    const incident=exposure?exposure[i]/127:1;
    const cheekCurl=lock.name==='Loose curls'&&x0+step*xyz[i*m*3]>0;
    if(width)style.width*=width[i]/128;
    // Measured colour belongs to the whole strand, fine contrast to each
    // point along it. Neither value depends on the active camera.
    const red=tint?1+(tint[i*2]-128)/392:1;
    const blue=tint?1+(tint[i*2+1]-128)/392:1;
    before.set(0,0,0);
    if(pigmented)melaninColour(pigmented.melanin+pigmented.vary*(2*style.gloss-1),pigmented.redness,own);
    if(loose){
      looseness(m,j=>read(point,(i*m+j)*3),j=>(windows[i*m+j]>>10)/63,gives,0);
      for(let v=0;v<m*sides;v++)loose[i*m*sides+v]=gives[v/sides|0]*(.75+.25*style.angle);
    }
    for(let j=0;j<m;j++){
      const sample=i*m+j,k=sample*3;
      read(point,k);
      read(last,j?k-3:k);
      read(next,j===m-1?k:k+3);
      tangent.subVectors(next,last);
      if(tangent.lengthSq()<1e-14)tangent.set(0,1,0);
      tangent.normalize();
      normal.subVectors(point,center);
      side.crossVectors(normal,tangent);
      if(side.lengthSq()<1e-12)side.set(1,0,0);
      side.normalize();
      if(before.dot(side)<0)side.negate();
      before.copy(side);
      side.applyAxisAngle(tangent,style.tilt);
      normal.crossVectors(tangent,side).normalize();
      const spread=girth?girth[sample]/128:j<rootSpan ? .13+.87*j/rootSpan : 1;
      const radius=thickness*style.width*lock.radius[j]*spread;
      const salt=Math.max(faded,grey?grey[sample]/255:0);
      const relief=tone?2**((tone[sample]-128)/(measured?32:122)):1;
      const value=incident*style.colour*relief*(.72+.28*Math.min(1,j*4/m));
      if(pigmented)pigment.copy(own).multiplyScalar(2**((tone?tone[sample]-128:0)/32*pigmented.painted));
      else if(measured)pigment.copy(measured).multiplyScalar(relief*(.9+.2*style.gloss));
      else pigment.copy(base).lerp(pewter,salt).multiplyScalar(value);
      let catchLight=(response+.19*salt)*incident*(.65+.35*Math.min(2,relief));
      let gloss=style.gloss;
      if(lock.name==='Loose curls'){
        // Only the exposed ends and the occasional free filament transmit
        // the full rim. Most of the nape lies in the shadow of the knot.
        if(cheekCurl){
          const along=j/(m-1),fall=T.MathUtils.smoothstep(along,.34,.68);
          if(incident>1.44){
            // Each exposed group catches a different section of the
            // turn. The strongest edge sits below the cheekbone.
            const bend=Math.sin(14*along+37*incident);
            catchLight*=.72+.25*fall;
            catchLight+=.23*bend+.26*(style.angle-.5);
            gloss+=.34*fall*(1.-gloss);
          }else if(incident<.51){
            catchLight*=.56+.32*fall;
            gloss*=.61;
          }else{
            catchLight*=.76+.33*fall;
            if(style.angle<.13)catchLight+=.89*fall;
          }
        }else{
          const free=T.MathUtils.smoothstep(j/(m-1),.75,.97);
          catchLight*=.089+.36*free;
          if(incident>1.44)catchLight+=1.83*free;
          else if(style.angle<.089&&incident>.95)catchLight+=1.46*free;
        }
      }

      for(let a=0;a<sides;a++){
        const at=(sample*sides+a)*3;
        if(sides===2){
          q.copy(side).multiplyScalar(a?1:-1);
          N.copy(normal).addScaledVector(q,.6).normalize();
        }else{
          const angle=2*Math.PI*a/3;
          q.copy(side).multiplyScalar(Math.cos(angle)).addScaledVector(normal,-Math.sin(angle));
          N.copy(q);
        }
        if(cuticle){
          cuticle[at/3]=a?radius:-radius;
          point.toArray(positions,at);
        }else vertex.copy(point).addScaledVector(q,radius).toArray(positions,at);
        // The shader of free hair finds the strand's axis again from the
        // side it was baked along. Light no longer needs a ribbon normal.
        write(facing?side:N,normals,at);
        if(halfWidth){
          const sign=sides===2?(a?1:-1):(a?-1:1);
          halfWidth[at/3]=sign*Math.max(1,Math.min(32767,Math.round(32767*radius/RADIUS_SCALE)));
        }
        write(tangent,flow,at);
        dye[at]=Math.min(1,pigment.r*red)*65535;
        dye[at+1]=Math.min(1,pigment.g)*65535;
        dye[at+2]=Math.min(1,pigment.b*blue)*65535;
        const offset=(sample*sides+a)*4;
        if(aperture)aperture[sample*sides+a]=windows?windows[sample]:65535;
        lustre[offset]=gloss*255;
        lustre[offset+1]=style.angle*255;
        lustre[offset+2]=Math.min(255,catchLight*127);
        lustre[offset+3]=255*j/(m-1);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(positions,3));
  geometry.setAttribute('normal',new T.BufferAttribute(normals,3,true));
  geometry.setAttribute('fibre',new T.BufferAttribute(flow,3,true));
  geometry.setAttribute('dye',new T.BufferAttribute(dye,3,true));
  geometry.setAttribute('lustre',new T.BufferAttribute(lustre,4,true));
  if(aperture)geometry.setAttribute('aperture',new T.BufferAttribute(aperture,1));
  if(loose)geometry.setAttribute('loose',new T.BufferAttribute(loose,1,true));
  if(cuticle)geometry.setAttribute('signedRadius',new T.BufferAttribute(cuticle,1));
  if(halfWidth)geometry.setAttribute('signedRadius',new T.BufferAttribute(halfWidth,1,true));
  geometry.setIndex(connections(n,m,sides));
  const obj=new T.Mesh(geometry,material);
  obj.name=lock.name;
  obj.userData.samples=m;
  return obj;
}
