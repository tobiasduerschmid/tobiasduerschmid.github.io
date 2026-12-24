import { paintedSide } from './painted-side.mjs';

// A turning head looks round because its parts lie at different depths. The far
// eye travels less than the near one, and the outline hardly moves while the face
// moves inside it. So every place of the painting takes the depth that it has on
// the skull. The hair lies on the skull too, and beyond its outline the hair
// keeps the depth of the outline.
//
// A nose hides skin behind it. Left where it is, that skin would show the nose a
// second time as soon as the head turns. So the depth does not leap behind the
// edge of a nose but runs down a ramp, and one sheet covers every place of the
// painting once.

// How much deeper the ramp gets within one unit of the picture. A flat one draws
// the far eye forward, and the face slides like a card. On a steep one the last
// pixels before the edge smear in a turn.
const ramp=4;
// How much deeper the hair gets within one unit beyond the outline of the skull.
const beyond=.35;
// The sheet is evened out over this many units: a little on the face, and more
// where a skull turns away from us, because nobody combs their hair as close as
// that. The skull counts as turned away behind these millimetres.
const onFace=2, onHair=12, turned=[45,20];
// Skin around the nose in millimetres of the skull. Hidden skin elsewhere stays
// where it is.
const besideNose=42, above=-50, below=60, behind=30;
// The lids move on their own and keep the skin this close to them.
const lidRoom=3;
const steps=120, eager=1.75;

// The sheet at every unit of the picture. Returns a reading at any place. What is
// far from the face changes slowly, so half as many places in each direction do.
function gentle({left,top,width,height,depth:front,owner},{positions},triangles) {
  const depth=front.slice(), last=depth.length-2*width-2, slanted=ramp*Math.SQRT2, knight=ramp*Math.sqrt(5);
  // One sweep down and one back up reach the whole picture. Moves of a knight keep
  // the slope round.
  for (const step of [1,-1]) {
    const row=step*width;
    for (let k=step>0 ? 2*width+2 : last-1;k>=2*width+2 && k<last;k+=step) {
      if (owner[k]<0) continue;
      const beside=Math.max(depth[k-step],depth[k-row])-ramp;
      const aslant=Math.max(depth[k-row-1],depth[k-row+1])-slanted;
      const leap=Math.max(depth[k-row-2],depth[k-row+2],depth[k-2*row-1],depth[k-2*row+1])-knight;
      const most=Math.max(beside,aslant,leap);
      if (most>depth[k]) depth[k]=most;
    }
  }
  const columns=(width>>1)+1, rows=(height>>1)+1, even=new Float32Array(columns*rows);
  const away=new Float32Array(columns*rows), far=new Float32Array(columns*rows);
  for (let y=0;y<rows;y++) for (let x=0;x<columns;x++) {
    const k=y*columns+x, full=Math.min(height-1,2*y)*width+Math.min(width-1,2*x), t=owner[full];
    if (t<0) { away[k]=1e6; far[k]=1; continue; }
    even[k]=depth[full];
    const back=(positions[3*triangles[3*t]+2]+positions[3*triangles[3*t+1]+2]+positions[3*triangles[3*t+2]+2])/3;
    const u=Math.max(0,Math.min(1,(back-turned[0])/(turned[1]-turned[0])));
    far[k]=u*u*(3-2*u);
  }
  surround(even,away,columns);
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    if (owner[y*width+x]<0) depth[y*width+x]=even[(y>>1)*columns+(x>>1)];
  }
  soften(depth,width,height,onFace);
  soften(even,columns,rows,onHair/2);
  soften(far,columns,rows,onHair/4);
  const near=reading(depth,width,height), behind=reading(even,columns,rows), share=reading(far,columns,rows);
  return (x,y)=>{
    const u=x-left, v=y-top, a=near(u,v);
    return a+share(u/2,v/2)*(behind(u/2,v/2)-a);
  };
}

// Reads between the places of a grid. Beyond its border the border counts.
function reading(values,width,height) {
  return (x,y)=>{
    const u=Math.max(0,Math.min(width-1.001,x)), v=Math.max(0,Math.min(height-1.001,y)), i=Math.floor(u), j=Math.floor(v), k=j*width+i, s=u-i, t=v-j;
    return (values[k]*(1-s)+values[k+1]*s)*(1-t)+(values[k+width]*(1-s)+values[k+width+1]*s)*t;
  };
}

// Gives every place outside the skull the depth of the nearest place on its
// outline, a little deeper with the distance. `away` is 0 inside.
function surround(depth,away,width) {
  const count=depth.length;
  for (const step of [1,-1]) {
    const row=step*width;
    for (let k=step>0 ? width+1 : count-width-2;k>width && k<count-width-1;k+=step) {
      if (!away[k]) continue;
      let least=away[k], from=-1;
      if (away[k-step]+1<least) { least=away[k-step]+1; from=k-step; }
      if (away[k-row]+1<least) { least=away[k-row]+1; from=k-row; }
      if (away[k-row-1]+Math.SQRT2<least) { least=away[k-row-1]+Math.SQRT2; from=k-row-1; }
      if (away[k-row+1]+Math.SQRT2<least) { least=away[k-row+1]+Math.SQRT2; from=k-row+1; }
      if (from>=0) { away[k]=least; depth[k]=depth[from]; }
    }
  }
  const height=count/width;
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    // The border of the grid has no neighbours of its own.
    const near=Math.max(1,Math.min(height-2,y))*width+Math.max(1,Math.min(width-2,x)), k=y*width+x;
    if (away[near]) depth[k]=depth[near]-(near===k ? 2*beyond*Math.min(away[near],100) : 0);
  }
}

// Two running averages in each direction, which come close to a soft brush.
function soften(values,width,height,reach) {
  const line=new Float32Array(Math.max(width,height)), share=1/(2*reach+1);
  function pass(start,step,count) {
    for (let i=0;i<count;i++) line[i]=values[start+i*step];
    let sum=0;
    for (let i=-reach;i<=reach;i++) sum+=line[Math.max(0,Math.min(count-1,i))];
    for (let i=0;i<count;i++) {
      values[start+i*step]=sum*share;
      sum+=line[Math.min(count-1,i+reach+1)]-line[Math.max(0,i-reach)];
    }
  }
  for (let round=0;round<2;round++) {
    for (let y=0;y<height;y++) pass(y*width,1,width);
    for (let x=0;x<width;x++) pass(x,width,height);
  }
}

// Skin beside the nose that the painting hides, and the ring around it. Lists
// every loose vertex with the vertices beside it, each run ended by -1.
function looseSkin({positions,camera,margins},triangles,face) {
  const count=positions.length/3, near=new Uint8Array(count), hidden=new Uint8Array(count);
  for (let i=0;i<count;i++) {
    const y=positions[3*i+1];
    near[i]=Math.abs(positions[3*i])<besideNose && y>above && y<below && positions[3*i+2]>behind ? 1 : 0;
  }
  const patch=[];
  for (let t=0;t<triangles.length;t+=3) {
    const a=triangles[t], b=triangles[t+1], c=triangles[t+2];
    if (!(near[a] && near[b] && near[c])) continue;
    patch.push(t);
    if (!face[t/3]) hidden[a]=hidden[b]=hidden[c]=1;
  }
  const loose=hidden.slice();
  for (const t of patch) {
    const a=triangles[t], b=triangles[t+1], c=triangles[t+2];
    if (hidden[a] || hidden[b] || hidden[c]) loose[a]=loose[b]=loose[c]=1;
  }
  // Hidden skin has no lids, so only the ring keeps clear of them.
  const ring=[];
  for (let i=0;i<count;i++) if (loose[i] && !hidden[i]) ring.push(i);
  for (const loop of margins) for (const vertex of loop) for (const i of ring) {
    if (Math.abs(camera[3*i]-camera[3*vertex])<lidRoom && Math.abs(camera[3*i+1]-camera[3*vertex+1])<lidRoom) loose[i]=0;
  }
  const around=new Map();
  for (const t of patch) for (let j=0;j<3;j++) {
    const i=triangles[t+j];
    if (!loose[i]) continue;
    if (!around.has(i)) around.set(i,new Set());
    around.get(i).add(triangles[t+(j+1)%3]).add(triangles[t+(j+2)%3]);
  }
  const lists=[];
  for (const [i,others] of around) lists.push(i,...others,-1);
  return {loose,lists:Int32Array.from(lists)};
}

// How far the painting stands for the skin at a vertex only with a strip that is too
// narrow, 0 to 1. That is so where a nose hides skin, where the ramp raises it, and
// along the edge of the nose, whose light belongs to the edge alone. Distances are
// units of the picture: from full to none on the nose, and on the cheek beside it.
const raised=[3,11], onNose=[3,8.5], onCheek=[4,17], lined=8;
const between=([from,to],value)=>{ const u=Math.max(0,Math.min(1,(value-from)/(to-from))); return u*u*(3-2*u); };
function narrowed({positions,camera,margins},depthAt,loose,visible) {
  const count=positions.length/3, share=new Float32Array(count), edge=[];
  for (let i=0;i<count;i++) if (loose[i] && visible[i]) edge.push(3*i);
  if (!edge.length) return share;
  const lines=margins.flat().map(vertex=>3*vertex);
  const nearest=(places,x,y)=>{
    let least=Infinity, at=-1;
    for (const k of places) {
      const far=(camera[k]-x)**2+(camera[k+1]-y)**2;
      if (far<least) { least=far; at=k; }
    }
    return [Math.sqrt(least),at];
  };
  for (let i=0;i<count;i++) {
    const Y=positions[3*i+1];
    if (Math.abs(positions[3*i])>besideNose || Y<above || Y>below || positions[3*i+2]<behind) continue;
    const [x,y,z]=camera.subarray(3*i,3*i+3), [far,at]=nearest(edge,x,y);
    if (loose[i]) share[i]=1;
    else if (z>camera[at+2]+1) share[i]=1-between(onNose,far);
    else share[i]=Math.max(1-between(onCheek,far),visible[i] ? between(raised,depthAt(x,y)-z) : 0);
    // The lids and the lips keep the lines that are painted around them.
    if (share[i]) share[i]*=Math.min(1,nearest(lines,x,y)[0]/lined)**2;
  }
  return share;
}

// Every loose vertex settles halfway between its neighbours. The patch ends where
// the skin is painted, so everything around it holds still.
function settle(camera,lists) {
  for (let step=0;step<steps;step++) for (let k=0;k<lists.length;k++) {
    const i=3*lists[k++];
    let x=0, y=0, n=0;
    for (;lists[k]>=0;k++,n++) { x+=camera[3*lists[k]]; y+=camera[3*lists[k]+1]; }
    camera[i]+=eager*(x/n-camera[i]); camera[i+1]+=eager*(y/n-camera[i+1]);
  }
}

/**
 * Lays the visible skin of a head out as one sheet over the painting. Changes
 * `camera`, and notes in `narrow` where the painting has too little skin. Returns the depth at a place of the picture, on the skull and around it.
 */
export function evenSlopes(head,triangles) {
  const {camera}=head, {face,visible,rear,map}=paintedSide(camera,triangles);
  const depthAt=gentle(map,head,triangles);
  const {loose,lists}=looseSkin(head,triangles,face);
  head.narrow=narrowed(head,depthAt,loose,visible);
  settle(camera,lists);
  // Folds inside the face stay right behind the skin that covers them.
  for (let i=0;i<visible.length;i++) {
    if (!rear[i]) camera[3*i+2]=depthAt(camera[3*i],camera[3*i+1])-(visible[i] || loose[i] ? 0 : 1);
  }
  return depthAt;
}
