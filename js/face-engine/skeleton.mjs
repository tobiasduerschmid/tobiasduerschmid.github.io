import { roundForm } from './round-form.mjs';

// The skin, oral cavity, teeth and globes in the export are separate
// anatomical regions. Walk the outer skin up to the actual wet margins.
// The occluded mouth bag and inner lids terminate at these edge loops.
const topology = new WeakMap();
export function outerSkin({ positions, indices, margins }) {
  if (topology.has(indices)) return topology.get(indices);
  const neighbors = Array.from({length:positions.length/3},()=>[]);
  const boundary = new Set(margins.flat());
  for (let i=0;i<indices.length;i+=3) {
    const a=indices[i], b=indices[i+1], c=indices[i+2];
    neighbors[a].push(b,c);
    neighbors[b].push(c,a);
    neighbors[c].push(a,b);
  }
  // Crown is outside all three apertures and belongs to the skull.
  let top=0;
  for (let i=0;i<neighbors.length;i++) if (positions[3*i+1]<positions[3*top+1]) top=i;
  const outer=new Set([top]);
  for (const i of outer) {
    for (const j of neighbors[i]) if (!boundary.has(j)) outer.add(j);
  }
  if (!margins.every(loop=>loop.every((v,i)=>neighbors[v]?.includes(loop[(i+1)%loop.length])))) {
    throw new Error('Face margins do not match this topology');
  }
  const triangles=[];
  for (let i=0;i<indices.length;i+=3) {
    const a=indices[i], b=indices[i+1], c=indices[i+2];
    if (outer.has(a)||outer.has(b)||outer.has(c)) triangles.push(a,b,c);
  }
  // Only vertices near the rims need fitting. Keep a sparse graph in
  // outward order, shared by all actors using this topology.
  const order=[...boundary], seen=new Set(order);
  let start=0;
  for (let step=0;step<15;step++) {
    const end=order.length;
    for (;start<end;start++) for (const j of neighbors[order[start]]) {
      if (outer.has(j) && !seen.has(j)) { seen.add(j); order.push(j); }
    }
  }
  const stencil=order.slice(boundary.size).map(i=>[i,...new Set(neighbors[i])]);
  const result={triangles,stencil};
  topology.set(indices,result);
  return result;
}

// Bind the projected texture landmarks to the model's actual vertex IDs.
// Diffuse the correction along mesh edges, never across an opening. This
// is a one-time neutral fit, independent of speech, gaze or playback time.
export function fitMargins(head,measure) {
  const {camera, margins}=head;
  const {triangles,stencil}=outerSkin(head);
  const delta=new Float32Array(camera.length);
  const rim=new Map();
  for (const [feature,loop] of margins.entries()) {
    const half=loop.length/2;
    for (let i=0;i<=half;i++) {
      const bottom=loop[i], top=loop[(loop.length-i)%loop.length];
      const t=.5-.5*Math.cos(Math.PI*i/half);
      const [x,above,below]=measure(feature,t);
      const arch=feature===2 ? Math.sin(Math.PI*i/half)*Math.hypot(...head.axes.slice(0,3)) : 0;
      const a=above-7.6*arch, b=below+9.2*arch;
      const z=.5*(camera[3*bottom+2]+camera[3*top+2]);
      for (const id of [top,bottom]) {
        const y=id===top?a:b;
        delta[3*id]=x-camera[3*id];
        delta[3*id+1]=y-camera[3*id+1];
        delta[3*id+2]=z-camera[3*id+2];
        rim.set(id,feature===2 ? (id===top?2:4) : (id===top?0:2));
      }
    }
  }
  for (let pass=0;pass<24;pass++) {
    for (const row of stencil) {
      let x=0,y=0,z=0;
      for (let j=1;j<row.length;j++) {
        const k=row[j]*3;
        x+=delta[k]; y+=delta[k+1]; z+=delta[k+2];
      }
      const n=row.length-1, k=3*row[0];
      delta[k]=x/n; delta[k+1]=y/n; delta[k+2]=z/n;
    }
  }
  const bind=camera.map((v,i)=>v+delta[i]);
  return {bind,rim,triangles};
}

// Lips are separate rounded rolls stitched to the outer vermilion
// loop. Keep their wet margins coincident in a seal. Eye margins bind
// directly to the two native lid loops.
function apertures(head,bind,compact,measure,facing,put,indices) {
  const {positions:p}=head;
  const scale=Math.hypot(...head.axes.slice(0,3));
  for (const [feature,loop] of head.margins.entries()) {
    const half=loop.length/2, steps=compact?6:12;
    const mouth=feature===2;
    const rolls=mouth?steps:0;
    let previous;
    for (let i=0;i<=half;i++) {
      const bottom=loop[i], top=loop[(loop.length-i)%loop.length];
      const t=.5-.5*Math.cos(Math.PI*i/half);
      const [x,a,b]=measure(feature,t);
      const width=Math.sin(Math.PI*i/half);
      const column=[];
      function section(v,y,depth,band,coordinate) {
        // The globe has its own material. Reuse the fitted lid positions
        // verbatim so rounding cannot open a crack on the lash line.
        if (!mouth && (v===0 || v===1)) {
          const k=3*(v===0?top:bottom);
          const X=p[k], Y=p[k+1], Z=p[k+2];
          column.push(put(bind[k],bind[k+1],bind[k+2],band,coordinate,
            X,Y,Z,...boneWeights(X,Y,Z),...facing.subarray(k,k+3)));
          return;
        }
        const between=(values,k)=>values[3*top+k]*(1-v)+values[3*bottom+k]*v, mix=k=>between(p,k);
        const X=mix(0), Y=mix(1), Z=mix(2)+depth;
        const index=put(x,y,bind[3*top+2]+depth*scale,band,coordinate,
          X,Y,Z,...boneWeights(X,Y,Z),between(facing,0),between(facing,1),between(facing,2));
        column.push(index);
      }
      // The rolls terminate on the exported skin vertices themselves.
      // Two coincident rims with different hinge weights crack on speech.
      if (mouth) {
        column.push(top);
        for (let j=1;j<=rolls;j++) {
          const f=j/rolls;
          section(.42*f,bind[3*top+1]*(1-f)+a*f,
            width*(2.5*Math.sin(Math.PI*f)-3.4*f*f),2,0);
        }
      }
      for (let j=0;j<=steps;j++) {
        const v=j/steps;
        section(mouth?.42+.16*v:v,a+(b-a)*v,mouth?-3.4*width:0,mouth?3:1,v);
      }
      if (mouth) {
        for (let j=0;j<rolls;j++) {
          const f=j/rolls;
          section(.58+.42*f,b*(1-f)+bind[3*bottom+1]*f,
            width*(2.7*Math.sin(Math.PI*f)-3.4*(1-f)*(1-f)),4,0);
        }
        column.push(bottom);
      }
      if (previous) {
        for (let j=1;j<column.length;j++) {
          // Coincident copies at the change of material carry different
          // varyings, but share exactly the same position and weights.
          // Do not make a sliver of enamel between the two copies.
          if (mouth && (j===rolls+1 || j===rolls+steps+2)) continue;
          indices.push(previous[j-1],column[j-1],column[j],
            previous[j-1],column[j],previous[j]);
        }
      }
      previous=column;
    }
  }
}

// Local dimensions are millimetres, +Y down, +Z anterior. The throat
// is behind the mandibular body. No audio control is bound to it.
function ramp(t) {
  t=Math.min(1,Math.max(0,t));
  return t*t*(3-2*t);
}
export function boneWeights(x,y,z) {
  const skull=1-ramp((y-88)/41)*ramp((62-z)/29);
  const front=ramp((z-24)/34);
  const jaw=front*ramp((y-26)/43)*ramp((115-y)/14);
  return [skull,front,jaw];
}

// Rotate each point about the transverse condylar axis in head space.
// The displacement is transformed as a vector, without camera translation.
export const mandibleShader = `
uniform mat3 anatomy;
vec3 hingeTravel(vec3 local,float angle,float protrusion,float lateral) {
  vec2 lever=local.yz-vec2(7.,-6.);
  float c=cos(angle), s=sin(angle);
  vec2 arc=mat2(c,-s,s,c)*lever-lever;
  return anatomy*vec3(lateral,arc.x,arc.y+protrusion);
}
`;

// The exported bust continues down the throat. That part of the capture
// already belongs to the torso. Split in neutral millimetres, before any
// camera or expression can turn the front of the neck into a second chin.
// The seam slopes from below the ramus to the underside of the mandible.
// Keep the crossing triangles for an underlap behind the visible jawline.
// The skin ends with the hem along the far edge too, see far-side.mjs. The last
// corner of a triangle names its surface, so the hem comes last.
export const belowJaw=(positions,i)=>positions[3*i+1]>79+.54*Math.max(0,positions[3*i+2]);
function headIndices(positions,triangles,edging) {
  const below=i=>belowJaw(positions,i);
  const indices=[];
  for (let k=0;k<triangles.length;k+=3) {
    const a=triangles[k], b=triangles[k+1], c=triangles[k+2];
    const neck=below(a)+below(b)+below(c), [u,v,w]=edging ? [edging[a],edging[b],edging[c]] : [1,1,1];
    const face=u===1 && v===1 && w===1;
    // The hem never reaches over to the neck.
    if (neck===3 || !(u && v && w) || u+v+w===9 || (neck && !face)) continue;
    if (w>1 || face) indices.push(a,b,c);
    else if (v>1) indices.push(c,a,b);
    else indices.push(b,c,a);
  }
  return indices;
}

// The hem along the far edge of a face, see far-side.mjs. It belongs to the skin.
export const hemSurface=4.5;

// Keep native vertex IDs for the cranium, jaw and their attachments.
export function assembleHead(head,measure,compact,put) {
  const {bind,rim,triangles}=fitMargins(head,measure);
  const p=head.carried ?? head.positions;
  const indices=headIndices(p,triangles,head.edging), facing=roundForm(head.positions,triangles,head.axes);
  for (let k=0;k<p.length;k+=3) {
    const i=k/3;
    const [skull,front,jaw]=boneWeights(p[k],p[k+1],p[k+2]);
    put(bind[k],bind[k+1],bind[k+2],head.edging?.[i]>1 ? hemSurface : rim.get(i),0,
      p[k],p[k+1],p[k+2],skull,front,jaw,facing[k],facing[k+1],facing[k+2],head.narrow?.[i] ?? 0,
      head.borrowed?.[2*i] ?? 0,head.borrowed?.[2*i+1] ?? 0,
      ...head.tones && head.narrow[i] ? [head.tones.source[0][2*i],head.tones.source[0][2*i+1],
        head.tones.source[1][2*i],head.tones.source[1][2*i+1],head.tones.cheek[i]] : [undefined,undefined,undefined,undefined,undefined],
      head.softer?.[i] ?? 0);
  }
  apertures(head,bind,compact,measure,facing,put,indices);
  for (const layer of head.layers) {
    const {vertices}=layer;
    let start;
    for(let i=0;i<vertices.length;i+=4) {
      const id=put(vertices[i],vertices[i+1],vertices[i+2],8,vertices[i+3],0,0,0,1,0,0);
      if(!i) start=id;
    }
    for (const i of layer.indices) indices.push(start+i);
  }
  return indices;
}
