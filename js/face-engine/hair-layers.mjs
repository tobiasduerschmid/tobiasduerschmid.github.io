// Partition the photographed hairstyle in the capture lens. The three
// grids meet on the same curves, but have no shared vertices or triangles.
// Coordinates on either side of a join must agree even on the compact mesh.
//
// Hair, ears and what somebody wears on them lie exactly as deep as the skin
// beside them, `depthAt` a place of the picture. A depth of its own would let the
// hair slide over its roots in a turn and open gaps that nobody painted. The
// shaders draw it over the skin all the same.
export function hairLayers(depthAt,fit,compact) {
  const {bounds:[left,top,right,bottom],part,ear,worn,reverse=false}=fit;
  const step=compact?16:8;
  const columns=Math.ceil((right-left)/step);
  const rows=Math.ceil((bottom-top)/step);
  const dx=(right-left)/columns,dy=(bottom-top)/rows;
  const {start=ear,length=120,flex=1,gathered=false}=fit.tips??{};
  const split=left+Math.round((part-left)/dx)*dx;
  const stride=columns+1;
  const z=Float32Array.from({length:stride*(rows+1)},(_,k)=>{
    const x=left+k%stride*dx, y=top+Math.floor(k/stride)*dy;
    return depthAt(x,y)+(worn ? onTheEar(worn,x,y) : 0);
  });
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
      mesh.vertices.push(px,py,z[k],tied?0:flex*free*free);
      mesh.ids.set(k,index);
      return index;
    }
    const a=point(i,j),b=point(i+1,j),c=point(i+1,j+1),d=point(i,j+1);
    mesh.indices.push(a,b,c,a,c,d);
  }
  return meshes.map(({name,vertices,indices})=>({name,vertices:new Float32Array(vertices),indices:new Uint16Array(indices)}));
}

// The cup of a headset sits on the outside of an ear, not in the skull. It stands
// out by `height` over an ellipse and runs out softly at its rim.
function onTheEar({at,radii,height},x,y) {
  const rim=Math.max(0,Math.min(1,(1.05-Math.hypot((x-at[0])/radii[0],(y-at[1])/radii[1]))/.5));
  return height*rim*rim*(3-2*rim);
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
