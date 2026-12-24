/**
 * Which way the skin of a skull faces, at every vertex and in the space of the
 * camera. The light of a turning head follows this round form. The sheet under a
 * painting cannot tell: its triangles are flat, and behind a nose it is steep.
 * Narrow folds are left out. In one, the direction sweeps past the light within a
 * hair's breadth, and a bright line would stand there.
 */
export function roundForm(positions,triangles,axes) {
  const facing=new Float32Array(positions.length), middle=[0,1,2].map(j=>{
    let sum=0;
    for (let i=j;i<positions.length;i+=3) sum+=positions[i];
    return 3*sum/positions.length;
  });
  let outwards=0;
  for (let t=0;t<triangles.length;t+=3) {
    const corners=[3*triangles[t],3*triangles[t+1],3*triangles[t+2]], [a,b,c]=corners;
    const [ux,uy,uz]=[0,1,2].map(j=>positions[b+j]-positions[a+j]);
    const [vx,vy,vz]=[0,1,2].map(j=>positions[c+j]-positions[a+j]);
    // As long as twice the area, so that a large triangle counts for more.
    const normal=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx];
    normal.forEach((value,j)=>{
      outwards+=value*(positions[a+j]-middle[j]);
      for (const corner of corners) facing[corner+j]+=value;
    });
  }
  evenOut(facing,triangles);
  const side=Math.sign(outwards);
  for (let i=0;i<facing.length;i+=3) {
    const [x,y,z]=facing.subarray(i,i+3);
    const seen=[0,1,2].map(j=>side*(x*axes[j]+y*axes[3+j]+z*axes[6+j])), size=Math.hypot(...seen);
    if (size) facing.set(seen.map(value=>value/size),i);
  }
  return facing;
}

const passes=2;
/** Lets every vertex take over the direction of the vertices around it. */
function evenOut(facing,triangles) {
  for (let pass=0;pass<passes;pass++) {
    const own=facing.slice();
    for (let i=0;i<own.length;i+=3) {
      const size=Math.hypot(own[i],own[i+1],own[i+2]) || 1;
      for (let j=0;j<3;j++) facing[i+j]=own[i+j]/=size;
    }
    for (let t=0;t<triangles.length;t++) {
      const a=3*triangles[t], b=3*triangles[t%3===2 ? t-2 : t+1];
      for (let j=0;j<3;j++) facing[a+j]+=own[b+j];
    }
  }
}
