// The most a hair stands in front of the skin it grows from.
const lift=22;

// How deep the skin lies under every node of the hair grid. Beyond the
// outline this is the depth of the nearest edge, where the skull turns away.
function skinDepth({camera,indices},{left,top,dx,dy,columns,rows}) {
  const stride=columns+1;
  const depth=new Float32Array(stride*(rows+1)).fill(-Infinity);
  // Which way the faces around a vertex look: 1 one way, 2 the other.
  const facing=new Uint8Array(camera.length/3);
  for (let t=0;t<indices.length;t+=3) {
    const a=3*indices[t],b=3*indices[t+1],c=3*indices[t+2];
    const ax=(camera[a]-left)/dx,ay=(camera[a+1]-top)/dy;
    const bx=(camera[b]-left)/dx-ax,by=(camera[b+1]-top)/dy-ay;
    const cx=(camera[c]-left)/dx-ax,cy=(camera[c+1]-top)/dy-ay;
    const area=bx*cy-cx*by;
    if (area===0) continue;
    const side=area>0?1:2;
    facing[a/3]|=side; facing[b/3]|=side; facing[c/3]|=side;
    const near=Math.max(0,Math.ceil(ax+Math.min(0,bx,cx))),far=Math.min(columns,ax+Math.max(0,bx,cx));
    const start=Math.max(0,Math.ceil(ay+Math.min(0,by,cy))),end=Math.min(rows,ay+Math.max(0,by,cy));
    for (let j=start;j<=end;j++) for (let i=near;i<=far;i++) {
      const u=((i-ax)*cy-(j-ay)*cx)/area,v=((j-ay)*bx-(i-ax)*by)/area;
      if (u<0 || v<0 || u+v>1) continue;
      const k=j*stride+i;
      const z=camera[a+2]+u*(camera[b+2]-camera[a+2])+v*(camera[c+2]-camera[a+2]);
      depth[k]=Math.max(depth[k],z);
    }
  }
  // A vertex between a front and a back face lies on an edge. Spread its
  // depth outwards ring by ring, over the nodes that no skin covers.
  const ring=[];
  for (let n=0;n<facing.length;n++) {
    if (facing[n]!==3) continue;
    const i=Math.round((camera[3*n]-left)/dx),j=Math.round((camera[3*n+1]-top)/dy);
    if (i>=0 && i<=columns && j>=0 && j<=rows) ring.push([i,j,camera[3*n+2]]);
  }
  // The list grows while it is read.
  for (const [i,j,z] of ring) {
    for (const [x,y] of [[i,j],[i-1,j],[i+1,j],[i,j-1],[i,j+1]]) {
      const k=y*stride+x;
      if (x<0 || x>columns || y<0 || y>rows || depth[k]>-Infinity) continue;
      depth[k]=z;
      ring.push([x,y,z]);
    }
  }
  return depth;
}

// Partition the photographed hairstyle in the capture lens. The three
// grids meet on the same curves, but have no shared vertices or triangles.
// Coordinates on either side of a join must agree even on the compact mesh.
export function hairLayers(head,fit,compact) {
  const {bounds:[left,top,right,bottom],part,ear,reverse=false}=fit;
  const step=compact?16:8;
  const columns=Math.ceil((right-left)/step);
  const rows=Math.ceil((bottom-top)/step);
  const dx=(right-left)/columns,dy=(bottom-top)/rows;
  const {start=ear,length=120,flex=1,gathered=false}=fit.tips??{};
  const split=left+Math.round((part-left)/dx)*dx;
  const stride=columns+1;
  // Fit the curved cap to the registered skull. Each landmark supports a
  // small neighbourhood. Outside the skull, roll towards the occiput, as
  // far as the middle of this skull. Each camera sees it at its own depth.
  const {camera,origin}=head;
  const z=new Float32Array(stride*(rows+1)).fill(origin[2]);
  const radius=38;
  for(let k=0;k<camera.length;k+=3) {
    const x=camera[k]-left,y=camera[k+1]-top;
    const near=Math.max(0,Math.ceil((x-radius)/dx)),far=Math.min(columns,(x+radius)/dx);
    const start=Math.max(0,Math.ceil((y-radius)/dy)),end=Math.min(rows,(y+radius)/dy);
    for(let j=start;j<=end;j++) for(let i=near;i<=far;i++) {
      const distance=((i*dx-x)**2+(j*dy-y)**2)/(radius*radius);
      const h=j*stride+i;
      z[h]=Math.max(z[h],camera[k+2]+lift-138*distance);
    }
  }
  // A landmark also lifts the hair around it. Where the skull curves
  // away, that hair would float in front of its roots and slide off them
  // in a turn. Hair at the back still rolls no farther than the middle of
  // the skull, so that it follows the ear and the headset beside it. Limit
  // the depth before the smoothing, or the hair creases there.
  const skin=skinDepth(head,{left,top,dx,dy,columns,rows});
  for(let k=0;k<z.length;k++) z[k]=Math.min(z[k],Math.max(origin[2],skin[k]+lift));
  // Relax the support between landmarks without introducing a vertical
  // step in the join between the rear locks and the hair over the ear.
  for(let pass=0;pass<(compact?2:5);pass++) {
    const prev=z.slice();
    for(let j=0;j<=rows;j++) for(let i=0;i<=columns;i++) {
      const k=j*stride+i;
      // A node on the rim stands in for the neighbour it lacks.
      const above=prev[j?k-stride:k],below=prev[j<rows?k+stride:k];
      const before=prev[i?k-1:k],after=prev[i<columns?k+1:k];
      z[k]=.5*prev[k]+.125*(above+below+before+after);
    }
  }
  const meshes=['nape','crown','fringe'].map(name=>({name,vertices:[],indices:[],ids:new Map()}));
  for(let j=0;j<rows;j++) for(let i=0;i<columns;i++) {
    const x=left+(i+.5)*dx,y=top+(j+.5)*dy;
    const behind=reverse?x>part:x<part;
    const mesh=meshes[y<ear?1:behind?0:2];
    function point(u,v) {
      const k=v*stride+u;
      if(mesh.ids.has(k)) return mesh.ids.get(k);
      const index=mesh.vertices.length/4;
      const px=left+u*dx,py=top+v*dy;
      // Only unpinned tips have compliance. No motion on a shared edge.
      const free=Math.min(1,Math.max(0,(py-start)/length),Math.abs(px-split)/55);
      const tied=gathered && (reverse?px>split:px<split);
      mesh.vertices.push(px,py,z[k]+8,tied?0:flex*free*free);
      mesh.ids.set(k,index);
      return index;
    }
    const a=point(i,j),b=point(i+1,j),c=point(i+1,j+1),d=point(i,j+1);
    mesh.indices.push(a,b,c,a,c,d);
  }
  return meshes.map(({name,vertices,indices})=>({name,vertices:new Float32Array(vertices),indices:new Uint16Array(indices)}));
}

/** Draws the triangles of the index buffer from one place to another. */
export function drawRange(gl,type,from,to) {
  gl.drawElements(gl.TRIANGLES,to-from,type,from*(type===gl.UNSIGNED_INT?4:2));
}

// Hair is the last draw. Premultiplied, filtered edges composite over the
// complete head. Test against nearer fingers and hardware without letting
// a transparent texel erase the geometry behind it. DRAWBODY may draw what
// comes before the hair in parts of its own and prepare the hair's program.
export function drawLayers(gl,count,hairCount,type,drawBody=end=>drawRange(gl,type,0,end)) {
  const base=count-hairCount;
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  drawBody(base);
  if (hairCount) {
    gl.depthMask(false);
    drawRange(gl,type,base,count);
    gl.depthMask(true);
  }
  gl.disable(gl.BLEND);
}
