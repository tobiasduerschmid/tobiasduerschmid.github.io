// Which skin of a head a painting shows. `camera` holds a place in the picture
// and a depth for every vertex, nearer places have a larger depth.

// Skin counts as covered if everything around it lies this far in front.
const clearance=3;

/**
 * Tells the visible skin around the tip of the nose from the rest of a head:
 * `face` marks its triangles, `visible` its vertices, and `edges` lists the pairs
 * of vertices around it. `rear` marks the vertices behind the outline of the head,
 * but not those that a fold hides inside the face. `map` is the picture's front.
 */
export function paintedSide(camera,triangles) {
  const count=triangles.length/3, area=new Float32Array(count);
  let foremost=0, rearmost=0, nearest=-Infinity, farthest=Infinity;
  for (let t=0;t<count;t++) {
    const a=3*triangles[3*t], b=3*triangles[3*t+1], c=3*triangles[3*t+2];
    area[t]=(camera[b]-camera[a])*(camera[c+1]-camera[a+1])-(camera[b+1]-camera[a+1])*(camera[c]-camera[a]);
    const depth=camera[a+2]+camera[b+2]+camera[c+2];
    if (depth>nearest) { nearest=depth; foremost=t; }
    if (depth<farthest) { farthest=depth; rearmost=t; }
  }
  // The foremost skin, on the tip of the nose, shows its outside.
  const outside=Math.sign(area[foremost]), front=area.map(value=>value*outside>0 ? 1 : 0);
  const map=frontMap(camera,triangles,front), covered=map.covered(camera);
  const seen=t=>front[t] && !(covered[triangles[3*t]] && covered[triangles[3*t+1]] && covered[triangles[3*t+2]]);
  const beside=neighbours(triangles,camera.length/3);
  function piece(start,belongs) {
    const found=new Uint8Array(count), queue=[start];
    found[start]=1;
    for (const t of queue) for (let j=0;j<3;j++) {
      const next=beside[3*t+j];
      if (next>=0 && !found[next] && belongs(next)) { found[next]=1; queue.push(next); }
    }
    return [found,queue];
  }
  // An ear or a fold elsewhere may face us too, but is no part of this piece.
  const [face,shown]=piece(foremost,seen), [,hidden]=piece(rearmost,t=>!face[t]);
  const edges=[];
  for (const t of shown) for (let j=0;j<3;j++) {
    const next=beside[3*t+j];
    if (next>=0 && !face[next]) edges.push([triangles[3*t+j],triangles[3*t+(j+1)%3]]);
  }
  const corners=(list,except)=>{
    const at=new Uint8Array(camera.length/3);
    for (const t of list) for (let j=0;j<3;j++) if (!except?.[triangles[3*t+j]]) at[triangles[3*t+j]]=1;
    return at;
  };
  const visible=corners(shown,covered);
  return {face,edges,visible,rear:corners(hidden,visible),map};
}

// The depth of the foremost skin at every unit of the picture and the triangle
// that lies there, -1 where there is none.
const surroundings=70;
function frontMap(camera,triangles,front) {
  let left=Infinity, top=Infinity, right=-Infinity, bottom=-Infinity;
  for (let i=0;i<camera.length;i+=3) {
    left=Math.min(left,camera[i]); right=Math.max(right,camera[i]);
    top=Math.min(top,camera[i+1]); bottom=Math.max(bottom,camera[i+1]);
  }
  left=Math.floor(left)-surroundings; top=Math.floor(top)-surroundings;
  const width=Math.ceil(right-left)+surroundings, height=Math.ceil(bottom-top)+surroundings;
  const depth=new Float32Array(width*height).fill(-1e4), owner=new Int32Array(width*height).fill(-1);
  for (let t=0;t<front.length;t++) {
    if (!front[t]) continue;
    const a=3*triangles[3*t], b=3*triangles[3*t+1], c=3*triangles[3*t+2];
    const ax=camera[a]-left, ay=camera[a+1]-top, bx=camera[b]-left-ax, by=camera[b+1]-top-ay, cx=camera[c]-left-ax, cy=camera[c+1]-top-ay;
    const whole=bx*cy-cx*by, z=camera[a+2], zb=camera[b+2]-z, zc=camera[c+2]-z;
    const lastX=ax+Math.max(0,bx,cx), lastY=ay+Math.max(0,by,cy), firstX=Math.ceil(ax+Math.min(0,bx,cx));
    for (let y=Math.ceil(ay+Math.min(0,by,cy));y<=lastY;y++) for (let x=firstX;x<=lastX;x++) {
      const u=((x-ax)*cy-(y-ay)*cx)/whole, v=((y-ay)*bx-(x-ax)*by)/whole;
      if (u<0 || v<0 || u+v>1) continue;
      const k=y*width+x, here=z+u*zb+v*zc;
      if (here>depth[k]) { depth[k]=here; owner[k]=t; }
    }
  }
  function covered(points) {
    const under=new Uint8Array(points.length/3);
    for (let i=0;i<under.length;i++) {
      const k=Math.floor(points[3*i+1]-top)*width+Math.floor(points[3*i]-left);
      under[i]=Math.min(depth[k],depth[k+1],depth[k+width],depth[k+width+1])>points[3*i+2]+clearance ? 1 : 0;
    }
    return under;
  }
  return {left,top,width,height,depth,owner,covered};
}

// The triangle on the other side of every edge, -1 at a border of the mesh. A
// whole cast shares one topology.
const known=new WeakMap();
function neighbours(triangles,vertices) {
  if (known.has(triangles)) return known.get(triangles);
  const beside=new Int32Array(triangles.length).fill(-1), open=new Map();
  for (let k=0;k<triangles.length;k++) {
    const next=k%3===2 ? k-2 : k+1, a=triangles[k], b=triangles[next];
    const id=Math.min(a,b)*vertices+Math.max(a,b), other=open.get(id);
    if (other===undefined) { open.set(id,k); continue; }
    beside[k]=(other/3)|0; beside[other]=(k/3)|0;
  }
  known.set(triangles,beside);
  return beside;
}
