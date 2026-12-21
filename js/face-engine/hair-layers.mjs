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
  const z=new Float32Array(stride*(rows+1));
  // Fit the curved cap to the registered skull. Each landmark supports a
  // small neighbourhood. Outside the skull, roll towards the occiput.
  const {camera}=head;
  const radius=38;
  for(let k=0;k<camera.length;k+=3) {
    const x=camera[k]-left,y=camera[k+1]-top;
    const near=Math.max(0,Math.ceil((x-radius)/dx)),far=Math.min(columns,(x+radius)/dx);
    const start=Math.max(0,Math.ceil((y-radius)/dy)),end=Math.min(rows,(y+radius)/dy);
    for(let j=start;j<=end;j++) for(let i=near;i<=far;i++) {
      const distance=((i*dx-x)**2+(j*dy-y)**2)/(radius*radius);
      const h=j*stride+i;
      z[h]=Math.max(z[h],camera[k+2]+22-138*distance);
    }
  }
  // Relax the support between landmarks without introducing a vertical
  // step in the join between the rear locks and the hair over the ear.
  for(let pass=0;pass<(compact?2:5);pass++) {
    const prev=z.slice();
    for(let j=1;j<rows;j++) for(let i=1;i<columns;i++) {
      const k=j*stride+i;
      z[k]=.5*prev[k]+.125*(prev[k-stride]+prev[k+stride]+prev[k-1]+prev[k+1]);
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

// Hair is the last draw. Premultiplied, filtered edges composite over the
// complete head. Test against nearer fingers and hardware without letting
// a transparent texel erase the geometry behind it.
export function drawLayers(gl,count,hairCount,type) {
  const base=count-hairCount;
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.drawElements(gl.TRIANGLES,base,type,0);
  if (hairCount) {
    gl.depthMask(false);
    gl.drawElements(gl.TRIANGLES,hairCount,type,base*(type===gl.UNSIGNED_INT?4:2));
    gl.depthMask(true);
  }
  gl.disable(gl.BLEND);
}
