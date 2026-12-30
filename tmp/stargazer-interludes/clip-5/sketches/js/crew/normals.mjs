// Indexed, contiguous float triples, in the same winding and accumulation
// order as BufferGeometry. This is on the path of every moving head.
export function vertexNormals(geometry){
  const {normal,position}=geometry.attributes;
  const p=position.array,n=normal.array,idx=geometry.index.array;
  n.fill(0);
  for(let f=0;f<idx.length;f+=3){
    const a=3*idx[f],b=3*idx[f+1],c=3*idx[f+2];
    const cx=p[c]-p[b],cy=p[c+1]-p[b+1],cz=p[c+2]-p[b+2];
    const ax=p[a]-p[b],ay=p[a+1]-p[b+1],az=p[a+2]-p[b+2];
    const x=cy*az-cz*ay,y=cz*ax-cx*az,z=cx*ay-cy*ax;
    n[a]+=x;n[a+1]+=y;n[a+2]+=z;
    n[b]+=x;n[b+1]+=y;n[b+2]+=z;
    n[c]+=x;n[c+1]+=y;n[c+2]+=z;
  }
  for(let i=0;i<n.length;i+=3){
    const x=n[i],y=n[i+1],z=n[i+2];
    const k=1/(Math.sqrt(x*x+y*y+z*z)||1);
    n[i]=x*k;n[i+1]=y*k;n[i+2]=z*k;
  }
  normal.needsUpdate=true;
}
