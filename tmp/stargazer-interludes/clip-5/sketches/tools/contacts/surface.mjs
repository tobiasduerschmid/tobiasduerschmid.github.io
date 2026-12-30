// Narrow phase for posed, indexed triangle soups. All coordinates are world
// metres. The hierarchy is shared by all poses of the same topology. Refit
// only nodes visited by the search. Touching a surface is allowed.
import {sweptContact} from './sweep.mjs';

const epsilon = 1e-7;

export function bounds(xyz, vertices) {
  let x=Infinity, y=Infinity, z=Infinity, X=-Infinity, Y=-Infinity, Z=-Infinity;
  for (let i=0; i<vertices.length; i++) {
    const j=3*vertices[i], a=xyz[j], b=xyz[j+1], c=xyz[j+2];
    x=Math.min(x,a); y=Math.min(y,b); z=Math.min(z,c);
    X=Math.max(X,a); Y=Math.max(Y,b); Z=Math.max(Z,c);
  }
  if (!Number.isFinite(x+y+z+X+Y+Z)) throw Error('Empty or nonfinite contact geometry');
  return [x,y,z,X,Y,Z];
}

export function overlaps(a,b) {
  return a[3]>=b[0] && b[3]>=a[0] && a[4]>=b[1] && b[4]>=a[1] && a[5]>=b[2] && b[5]>=a[2];
}

export function union(a,b) {
  return [Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.min(a[2],b[2]),
          Math.max(a[3],b[3]),Math.max(a[4],b[4]),Math.max(a[5],b[5])];
}

// Partition by centroid once. Preserve original indices for diagnostic hits
// and so the two halves of a continuous skin can recognise their shared seam.
function partition(indices, xyz, lo, hi) {
  const ids=indices.subarray(lo,hi);
  // Refit each vertex only once in a large patch of connected skin.
  const node={lo,hi,vertices:hi-lo>48?Uint32Array.from(new Set(ids)):ids};
  if (hi-lo<=24) return node;
  const box=bounds(xyz,node.vertices);
  let axis=0;
  for(let j=1;j<3;j++) if(box[j+3]-box[j]>box[axis+3]-box[axis]) axis=j;
  const mid=1.5*(box[axis]+box[axis+3]);
  let cut=lo;
  for(let i=lo;i<hi;i+=3) {
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    if (xyz[3*a+axis]+xyz[3*b+axis]+xyz[3*c+axis]<mid) {
      indices[i]=indices[cut];indices[i+1]=indices[cut+1];indices[i+2]=indices[cut+2];
      indices[cut]=a;indices[cut+1]=b;indices[cut+2]=c;
      cut+=3;
    }
  }
  if (Math.min(cut-lo,hi-cut)<(hi-lo)/16) cut=lo+3*Math.floor((hi-lo)/6);
  node.left=partition(indices,xyz,lo,cut);
  node.right=partition(indices,xyz,cut,hi);
  return node;
}

export function topology(indices) {
  if (!indices.length || indices.length%3) throw Error('Expected complete triangles');
  const faces=new Uint32Array(indices), vertices=Uint32Array.from(new Set(indices));
  let tree;
  return {faces,vertices,tree(xyz){return tree??=partition(faces,xyz,0,faces.length);}};
}

export function surface(shape, xyz, previous=null) {
  if (previous && previous.length!==xyz.length) throw Error('Topology changed during a sweep');
  const box=bounds(xyz,shape.vertices);
  return {shape,xyz,previous,box,id:Symbol(),extent:previous?union(box,bounds(previous,shape.vertices)):box};
}

function fit(s, node) {
  if (node.stamp===s.id) return node.box;
  const root=node.lo===0&&node.hi===s.shape.faces.length;
  const now=root?s.box:bounds(s.xyz,node.vertices);
  const then=s.previous?((root&&s.previousBox)||bounds(s.previous,node.vertices)):now;
  node.stamp=s.id;
  return node.box={now,then};
}

// If two patches start and end in the same strict ordering along
// any axis, their linearly interpolated triangles stay disjoint.
function together(a,b){
  const p=a.now,q=b.now,r=a.then,s=b.then;
  for(let k=0;k<3;k++){
    if(p[k+3]<q[k]&&r[k+3]<s[k]||q[k+3]<p[k]&&s[k+3]<r[k])return false;
  }
  return true;
}

// Cut each triangle by the other triangle's plane. A genuine crossing
// has a positive-length common segment and vertices on both sides of
// both planes. Grazing a face or sharing a hinge is legal.
function cut(p,i,j,k,q,a,b,c,section) {
  const ax=q[a], ay=q[a+1], az=q[a+2];
  const bx=q[b]-ax, by=q[b+1]-ay, bz=q[b+2]-az;
  const cx=q[c]-ax, cy=q[c+1]-ay, cz=q[c+2]-az;
  const nx=by*cz-bz*cy, ny=bz*cx-bx*cz, nz=bx*cy-by*cx;
  const di=(p[i]-ax)*nx+(p[i+1]-ay)*ny+(p[i+2]-az)*nz;
  const dj=(p[j]-ax)*nx+(p[j+1]-ay)*ny+(p[j+2]-az)*nz;
  const dk=(p[k]-ax)*nx+(p[k+1]-ay)*ny+(p[k+2]-az)*nz;
  const low=Math.min(di,dj,dk), high=Math.max(di,dj,dk);
  if (low>=0||high<=0) return false;
  const limit=epsilon*Math.sqrt(nx*nx+ny*ny+nz*nz);
  if (low>=-limit||high<=limit) return false;
  let n=0;
  if ((di>0)!==(dj>0)) { interpolate(section,n,p,i,j,di/(di-dj)); n+=3; }
  if ((di>0)!==(dk>0)) { interpolate(section,n,p,i,k,di/(di-dk)); n+=3; }
  if ((dj>0)!==(dk>0)) interpolate(section,n,p,j,k,dj/(dj-dk));
  return true;
}

function interpolate(section,n,p,i,j,t) {
  for (let d=0;d<3;d++) section[n+d]=p[i+d]+t*(p[j+d]-p[i+d]);
}

function crossing(p,i,j,k,q,a,b,c,first,second) {
  if (!cut(p,i,j,k,q,a,b,c,first)||!cut(q,a,b,c,p,i,j,k,second)) return;
  let axis=0;
  for (let d=1;d<3;d++) if (Math.abs(first[d+3]-first[d])>Math.abs(first[axis+3]-first[axis])) axis=d;
  const x=first[axis], y=first[axis+3], u=second[axis], v=second[axis+3];
  const start=Math.max(Math.min(x,y),Math.min(u,v)), end=Math.min(Math.max(x,y),Math.max(u,v));
  if (end-start<=epsilon) return;
  const t=((start+end)*.5-x)/(y-x);
  return [0,1,2].map(d=>first[d]+t*(first[d+3]-first[d]));
}

// Bounds in relative motion. If every vertex of A is left of every
// vertex of B at both ends, it stays so through linear interpolation.
// In particular a translating hand cannot reach its own knuckles merely
// because their *world-space* paths occupy the same strip of water.
function possible(a,i,j,k,b,x,y,z) {
  const p=a.xyz,q=b.xyz,r=a.previous??p,s=b.previous??q;
  for(let axis=0;axis<3;axis++,i++,j++,k++,x++,y++,z++){
    if(Math.max(p[i],p[j],p[k])<Math.min(q[x],q[y],q[z]) &&
       Math.max(r[i],r[j],r[k])<Math.min(s[x],s[y],s[z]))return false;
    if(Math.max(q[x],q[y],q[z])<Math.min(p[i],p[j],p[k]) &&
       Math.max(s[x],s[y],s[z])<Math.min(r[i],r[j],r[k]))return false;
  }
  return true;
}

// The callback receives the crossing in world space and the two offsets
// into the (reordered) triangle lists. Return true to stop at one witness.
export function visit(a,b,hit) {
  if (!overlaps(a.extent,b.extent)) return;
  const sweep=!a.entered&&!b.entered&&(a.previous||b.previous);
  const p=a.xyz, q=b.xyz, left=a.shape.faces, right=b.shape.faces;
  const first=new Float64Array(6), second=new Float64Array(6);
  function descend(m,n) {
    if (!together(fit(a,m),fit(b,n))) return false;
    if (m.left && (!n.left||m.hi-m.lo>=n.hi-n.lo)) return descend(m.left,n)||descend(m.right,n);
    if (n.left) return descend(m,n.left)||descend(m,n.right);
    for (let l=m.lo;l<m.hi;l+=3) {
      const i=3*left[l], j=3*left[l+1], k=3*left[l+2];
      for (let r=n.lo;r<n.hi;r+=3) {
        const x=3*right[r], y=3*right[r+1], z=3*right[r+2];
        if (p===q && (i===x||i===y||i===z||j===x||j===y||j===z||k===x||k===y||k===z)) continue;
        if (!possible(a,i,j,k,b,x,y,z)) continue;
        const where=crossing(p,i,j,k,q,x,y,z,first,second);
        if (where) {
          if(hit(where,l,r,1))return true;
        } else if(sweep){
          const event=sweptContact(a,i,j,k,b,x,y,z);
          if(event&&hit(event.point,l,r,event.fraction))return true;
        }
      }
    }
    return false;
  }
  return descend(a.shape.tree(p),b.shape.tree(q));
}
