// A groom patch runs across the fibres in U and from root to tip in V.
// Split the UV seam only. Copy its position exactly, including on bent
// locks, so filtering never interpolates across the whole strand map.
export function meshBuilder() {
  const vertices=[], faces=[], wisps=[], radii=[], bend=[], fibre=[];
  function patch(cols, rows, point, loop=true, compliance, strand=false) {
    const elements=strand?wisps:faces;
    const start=vertices.length/3, stride=cols+1;
    for (let row=0;row<=rows;row++) {
      const first=vertices.length;
      for (let col=0;col<=cols;col++) {
        bend.push(compliance?.(row/rows) ?? 0);
        if (loop && col===cols) vertices.push(vertices[first],vertices[first+1],vertices[first+2]);
        else vertices.push(...point(col/cols,row/rows));
        if (!row || !col) continue;
        const i=start+row*stride+col;
        elements.push(i-1-stride,i,i-1,i,i-1-stride,i-stride);
      }
    }
    // At a fine fibre vertex preserve the offset from the physical
    // centre line. It is needed to integrate subpixel coverage in either lens.
    if (strand) for (let row=0;row<=rows;row++) {
      const j=3*(start+row*stride);
      for (let k=0;k<3;k++) {
        const mid=(vertices[j+k]+vertices[j+k+3]+vertices[j+k+6])/3;
        for (let i=j+k;i<j+3*stride;i+=3) radii[i]=vertices[i]-mid;
      }
    }
    // A common texel density per millimetre prevents coarse stripes
    // on thin curls. Derive tangents along each swept path, independent
    // of tessellation, camera foreshortening and UV discontinuities.
    let width=0;
    const mid=start+Math.floor(rows*.57)*stride;
    for (let k=mid*3;k<(mid+cols)*3;k+=3) {
      width+=Math.hypot(vertices[k+3]-vertices[k],vertices[k+4]-vertices[k+1],vertices[k+5]-vertices[k+2]);
    }
    const offset=(start*.61803398875)%1;
    for (let row=0;row<=rows;row++) for (let col=0;col<=cols;col++) {
      const i=start+row*stride+col;
      const a=3*(row?i-stride:i), b=3*(row<rows?i+stride:i);
      const dx=vertices[b]-vertices[a],dy=vertices[b+1]-vertices[a+1],dz=vertices[b+2]-vertices[a+2];
      const length=Math.hypot(dx,dy,dz)||1;
      fibre.push(offset+width*col/(cols*214),row/rows,dx/length,dy/length,dz/length);
    }
  }
  function mesh() {
    const Index=vertices.length>65535*3 ? Uint32Array : Uint16Array;
    const indices=new Index(faces.length+wisps.length);
    indices.set(faces);
    indices.set(wisps,faces.length);
    const radius=new Float32Array(vertices.length);
    for (let i=0;i<radii.length;i++) radius[i]=radii[i]??0;
    return {radius, fineCount:wisps.length,bend:Float32Array.from(bend),positions:Float32Array.from(vertices),
      fibre:Float32Array.from(fibre), indices};
  }
  return {patch,mesh};
}
