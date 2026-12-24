import { paintedSide } from './painted-side.mjs';
import { roundForm } from './round-form.mjs';

// A turning head looks round because its parts lie at different depths. The far
// eye travels less than the near one, and the outline hardly moves while the face
// moves inside it. So every place of the painting takes the depth that it has on
// the skull. The hair lies on the skull too, and beyond its outline the hair
// keeps the depth of the outline.
//
// The bridge of a nose hides skin at the corner of the eye. Left where it is, that
// skin would show the bridge a second time as soon as the head turns. So the depth
// does not leap there but runs down a ramp, and one sheet covers every place of the
// painting once. Further down the nose stands out so far that a sheet would take its
// far wing away. There it keeps the form of the skull and gets paint of its own.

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

const between=([from,to],value)=>{ const u=Math.max(0,Math.min(1,(value-from)/(to-from))); return u*u*(3-2*u); };

// The side of the nose that the painting hides. `bare` marks its skin and the cheek
// behind it. The inside of a nostril is hidden too, but it looks down or towards the
// middle and stays as dark as it is painted. `edge` lists the visible skin next to
// it, and `front` says which of that belongs to the nose: there the depth drops.
const drop=4;
// Above the wing of a nose the lids fold as well, and the tear duct lies in a fold of its own.
// What a fold hides lies just behind the skin in front, and a bridge stands out much farther,
// in millimetres. Skin in a fold is painted right beside it. Taken for skin behind the nose, it
// would spread plain skin over the lashes in every turn of the head.
const folds={above:-8,deep:7};
function hiddenSide({positions,axes},skull,triangles,loose,visible,map) {
  const count=visible.length, facing=roundForm(positions,triangles,axes), unit=Math.hypot(...axes.slice(0,3)), outwards=-Math.sign(axes[2]);
  const along=(i,k)=>(facing[3*i]*axes[k]+facing[3*i+1]*axes[k+1]+facing[3*i+2]*axes[k+2])/unit;
  const inFold=i=>positions[3*i+1]<folds.above
    && map.depth[Math.round(skull[3*i+1]-map.top)*map.width+Math.round(skull[3*i]-map.left)]-skull[3*i+2]<folds.deep*unit;
  const down=Float32Array.from({length:count},(_,i)=>along(i,3)), bare=new Uint8Array(count), next=new Uint8Array(count);
  for (let i=0;i<count;i++) if (loose[i] && !visible[i] && !inFold(i) && outwards*positions[3*i]>0 && outwards*along(i,0)>-.25 && down[i]<.6) bare[i]=1;
  for (let t=0;t<triangles.length;t+=3) {
    const c=[triangles[t],triangles[t+1],triangles[t+2]];
    if (c.some(i=>bare[i])) for (const i of c) if (visible[i] && down[i]<.6) next[i]=1;
  }
  const edge=[], front=new Uint8Array(count);
  for (let i=0;i<count;i++) {
    if (!next[i]) continue;
    edge.push(i);
    const x=Math.round(skull[3*i]-map.left), y=Math.round(skull[3*i+1]-map.top);
    let nearest=-Infinity, deepest=Infinity;
    for (let v=-drop;v<=drop;v++) for (let u=-drop;u<=drop;u++) {
      const depth=map.depth[(y+v)*map.width+x+u];
      if (depth>-1e3) { nearest=Math.max(nearest,depth); deepest=Math.min(deepest,depth); }
    }
    // Both sides of the edge see the drop. The nose is the nearer one of them.
    front[i]=nearest-deepest>drop && skull[3*i+2]>(nearest+deepest)/2 ? 1 : 0;
  }
  return {bare,edge,front,down};
}

// For how much of the skin at a vertex the painting has no fitting paint, 0 to 1. That
// is so where a nose hides skin, and along the edge of the nose, whose light belongs to
// the edge alone. Distances are units of the picture: from full to none on the nose,
// and on the cheek beside it. What looks down is painted well, and so is the lip.
const onNose=[3,8.5], onCheek=[4,17], lined=8, foot=[23,31], fromBelow=[.3,.6], nostrils=[-8,2];
function unpainted({positions,camera,margins},loose,visible,{bare,edge,front,down}) {
  const count=positions.length/3, share=new Float32Array(count);
  if (!edge.length) return share;
  const lines=margins.flat();
  const nearest=(places,i)=>{
    let least=Infinity, at=-1;
    for (const j of places) {
      const far=(camera[3*j]-camera[3*i])**2+(camera[3*j+1]-camera[3*i+1])**2+.1*(camera[3*j+2]-camera[3*i+2])**2;
      if (far<least) { least=far; at=j; }
    }
    return [Math.sqrt(least),at];
  };
  for (let i=0;i<count;i++) {
    const Y=positions[3*i+1];
    if (bare[i]) { share[i]=1; continue; }
    if (Math.abs(positions[3*i])>besideNose || Y<above || Y>below || positions[3*i+2]<behind || (loose[i] && !visible[i])) continue;
    const [far,at]=nearest(edge,i);
    share[i]=(1-between(front[at] ? onNose : onCheek,far))*(1-between(fromBelow,down[i])*between(nostrils,Y))*(1-between(foot,Y));
    // The lids and the lips keep the lines that are painted around them.
    if (share[i]) share[i]*=Math.min(1,nearest(lines,i)[0]/lined)**2;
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

// A nose keeps the form of its skull, also on the side that the painting hides. That
// is where it stands out from the face, in millimetres. Farther out the sheet takes
// over little by little.
const nose={beside:[34,42],above:[-16,-8],below:[36,50],front:[30,40]};
function standsOut([x,y,z]) {
  const {beside:side,above:top,below:foot,front}=nose;
  return (1-between(side,Math.abs(x)))*between(top,y)*(1-between(foot,y))*between(front,z);
}

// The edge of a nose is painted in its own light, often as a bright line. So the skin
// around it and behind it takes its colour from beside the edge: from the side of the
// nose, from the cheek, or in between from both. `clear` is how far away from the
// edge that is, and from `calm` on every place has its own colour. The underside of a
// nose is dark and lends none.
const clear=[6,9], calm=[13,17], rounds=90;
// The cheek beside a nose between the corner of the eye and the fold at the wing, in
// millimetres of the head, and how far from the edge its skin is plain.
const plain={from:-4,to:12,away:14};
// How strongly that colour holds against the skin next to it. It ends at the corner of
// the eye and above the lip. The edge of the nose keeps it firmly.
const hold=.3, corner=[-18,0], lip=[12,20];
function toneSources({positions,axes,narrow},skull,triangles,visible,{edge,front,down,bare}) {
  const count=visible.length, near=[], gap=(i,j)=>Math.hypot(skull[3*i]-skull[3*j],skull[3*i+1]-skull[3*j+1]);
  for (let i=0;i<count;i++) if (narrow[i] || bare[i] || (visible[i] && standsOut(positions.subarray(3*i,3*i+3))>0)) near.push(i);
  const far=new Float32Array(count).fill(Infinity), isFront=new Uint8Array(count), lends=[[],[]];
  for (const i of near) {
    if (!visible[i]) continue;
    let least=Infinity, at=-1;
    for (const j of edge) { const d=gap(i,j)+.3*Math.abs(skull[3*i+2]-skull[3*j+2]); if (d<least) { least=d; at=j; } }
    if (at<0) continue;
    far[i]=gap(i,at); isFront[i]=front[at];
    if (down[i]<.35 && far[i]>=clear[isFront[i] ? 0 : 1]-1) lends[isFront[i] ? 0 : 1].push(i);
  }
  const source=[new Float32Array(2*count),new Float32Array(2*count)], cheek=new Float32Array(count), fixed=[new Uint8Array(count),new Uint8Array(count),new Uint8Array(count)];
  for (const i of near) {
    if (!visible[i]) continue;
    const s=isFront[i] ? 0 : 1, wanted=far[i]>=calm[s] ? far[i] : clear[s]+far[i]*(1-clear[s]/calm[s]);
    let x=skull[3*i], y=skull[3*i+1];
    if (far[i]<calm[s]) {
      let sx=0, sy=0, whole=0;
      for (const j of lends[s]) {
        const d=gap(i,j), share=Math.exp(-((far[j]-wanted)**2)/5-d*d/70);
        sx+=share*skull[3*j]; sy+=share*skull[3*j+1]; whole+=share;
      }
      if (whole>1e-6) { x=sx/whole; y=sy/whole; }
    }
    source[s].set([x,y],2*i); fixed[s][i]=1; fixed[2][i]=1;
    // The hidden side of a nose faces the light that falls on the cheek beside it, not
    // the light on its tip. So the colour goes over to that of the cheek at the edge.
    cheek[i]=s || 1-between([0,calm[0]],far[i]);
  }
  // Hidden skin, and the edge of the nose, borrow from plain cheek on their own side of
  // the head and at their own height.
  const pull=new Float32Array(count);
  const beyond=lends[1].filter(j=>-Math.sign(axes[2])*positions[3*j]>5);
  for (const i of near) {
    if (visible[i] ? !isFront[i] : !bare[i]) continue;
    const height=Math.max(plain.from,Math.min(plain.to,positions[3*i+1]));
    let x=0, y=0, whole=0;
    for (const j of beyond) {
      const share=Math.exp(-((positions[3*j+1]-height)**2)/12-((far[j]-plain.away)**2)/12);
      x+=share*skull[3*j]; y+=share*skull[3*j+1]; whole+=share;
    }
    if (whole<1e-6) continue;
    source[1].set([x/whole,y/whole],2*i);
    const held=between(corner,positions[3*i+1]);
    pull[i]=hold*held*(visible[i] ? 1/(1.02-held) : 1-between(lip,positions[3*i+1]));
    if (bare[i]) cheek[i]=fixed[2][i]=1;
  }
  // From the edges the sources spread over the hidden skin.
  const beside=new Map(near.map(i=>[i,new Set()]));
  for (let t=0;t<triangles.length;t++) { const a=triangles[t], b=triangles[t%3===2 ? t-2 : t+1]; if (beside.has(a) && beside.has(b)) { beside.get(a).add(b); beside.get(b).add(a); } }
  const wanted=source[1].slice();
  for (const [values,wide,held] of [[source[0],2,fixed[0]],[source[1],2,fixed[1]],[cheek,1,fixed[2]]]) {
    const known=held.slice(), pulled=values===source[1];
    for (let round=0;round<rounds;round++) for (const i of near) {
      if (held[i]) continue;
      let n=pulled ? pull[i] : 0; const sum=[n*wanted[2*i],n*wanted[2*i+1]];
      for (const j of beside.get(i)) if (known[j]) { n++; for (let k=0;k<wide;k++) sum[k]+=values[wide*j+k]; }
      if (n) { known[i]=1; for (let k=0;k<wide;k++) values[wide*i+k]=sum[k]/n; }
    }
    if (wide===2) for (const i of near) if (!known[i]) values.set(skull.subarray(3*i,3*i+2),2*i);
  }
  return { source, cheek };
}

/**
 * Lays the visible skin of a head out as one sheet over the painting. Changes
 * `camera`, and notes in `narrow` where the painting has too little skin. A nose keeps
 * its own form. The skin behind it takes its paint from beside it: `borrowed` says how
 * far away in the picture. Returns the depth at a place of the picture, on the skull
 * and around it.
 */
export function evenSlopes(head,triangles) {
  const {camera}=head, {face,visible,rear,map}=paintedSide(camera,triangles);
  const depthAt=gentle(map,head,triangles), skull=camera.slice();
  head.borrowed=new Float32Array(2*visible.length);
  head.softer=new Float32Array(visible.length);
  const {loose,lists}=looseSkin(head,triangles,face);
  const side=hiddenSide(head,skull,triangles,loose,visible,map);
  head.narrow=unpainted(head,loose,visible,side);
  head.tones=toneSources(head,skull,triangles,visible,side);
  settle(camera,lists);
  // Folds inside the face stay right behind the skin that covers them.
  for (let i=0;i<visible.length;i++) {
    if (!rear[i]) camera[3*i+2]=depthAt(camera[3*i],camera[3*i+1])-(visible[i] || loose[i] ? 0 : 1);
  }
  const {source,cheek}=head.tones, {bare}=side;
  for (let i=0;i<visible.length;i++) {
    const own=standsOut(head.positions.subarray(3*i,3*i+3));
    if (!own) continue;
    const even=camera[3*i+2];
    for (let j=0;j<3;j++) {
      const place=camera[3*i+j]+own*(skull[3*i+j]-camera[3*i+j]);
      if (j<2 && !visible[i]) head.borrowed[2*i+j]=(bare[i] ? source[cheek[i]<.5 ? 0 : 1][2*i+j] : camera[3*i+j])-place;
      camera[3*i+j]=place;
    }
    head.softer[i]=even-camera[3*i+2];
  }
  return depthAt;
}
