import { fitMargins } from './skeleton.mjs';

// Transfer the neutral shape and joint coordinates to a new topology in
// the calibrated lens. Sample the exterior only. A cubic spline keeps the
// binding continuous even where several native triangles project onto
// the same point (the far nostril and the folds of the lids).
function spline(t) {
  const r = 1 - t;
  return [r*r*r/6, (4-6*t*t+3*t*t*t)/6, (4-6*r*r+3*r*r*r)/6, t*t*t/6];
}

// Vertex density changes sharply at the mouth opening and at the
// temples. Normalise the samples before interpolation. Extend them into
// the gaps with a screened Laplacian, keeping measured sites anchored.
// This runs once at bind time, independently of display resolution.
function relax(samples,width) {
  const stride=4*width;
  const grid=new Float32Array(samples.length);
  for (let n=0; n<grid.length; n+=4) {
    const weight=samples[n+3];
    if (weight===0) continue;
    for (let i=0; i<3; i++) grid[n+i]=samples[n+i]/weight;
    grid[n+3]=1;
  }
  for (let pass=0; pass<16; pass++) {
    for (let n=stride+4; n<grid.length-stride-4; n+=4) {
      if (n%stride===0 || (n+4)%stride===0) continue;
      const weight=1/(samples[n+3]+1);
      for (let j=n; j<n+4; j++) {
        const mean=(grid[j-stride]+grid[j+stride]+grid[j-4]+grid[j+4])*.25;
        grid[j]=weight*(samples[j]+mean);
      }
    }
  }
  return grid;
}

export function skinBinding(head, measure, bounds) {
  const { bind, triangles } = fitMargins(head, measure);
  const { positions, axes } = head;
  const [left, top, right, bottom] = bounds;
  const pitch = 2.5 * Math.hypot(...axes.slice(0,3));
  const width = Math.ceil((right-left)/pitch) + 4;
  const height = Math.ceil((bottom-top)/pitch) + 4;
  const nodes = new Float32Array(width*height*4);

  // The same kernel deposits and samples the control points. Each stores
  // homogeneous (camera Z, local Y, local Z, weight). The jaw hinges
  // around local X, so its two lever arms are sufficient.
  function stencil(x,y,apply) {
    const u = (x-left)/pitch, v = (y-top)/pitch;
    const col = Math.floor(u), row = Math.floor(v);
    const a = spline(u-col), b = spline(v-row);
    for (let j=0; j<4; j++) {
      const start = ((row+j)*width+col)*4;
      for (let i=0; i<4; i++) apply(start+4*i, a[i]*b[j]);
    }
  }
  const used = new Uint8Array(positions.length/3);
  for (let i=0; i<triangles.length; i+=3) {
    const a=3*triangles[i], b=3*triangles[i+1], c=3*triangles[i+2];
    const area=(bind[b]-bind[a])*(bind[c+1]-bind[a+1])-(bind[c]-bind[a])*(bind[b+1]-bind[a+1]);
    if (area<=0) continue;
    for (let j=i; j<i+3; j++) {
      const id=triangles[j], k=3*id;
      if (used[id] || positions[k+2]<32) continue;
      used[id]=1;
      const x=bind[k], y=bind[k+1];
      if (x<left || y<top || x>right || y>bottom) continue;
      stencil(x,y,(n,w)=>{
        nodes[n]+=w*bind[k+2];
        nodes[n+1]+=w*positions[k+1];
        nodes[n+2]+=w*positions[k+2];
        nodes[n+3]+=w;
      });
    }
  }
  const grid=relax(nodes,width);
  return (x,y) => {
    if (x<left || y<top || x>right || y>bottom) return;
    let depth=0, Y=0, Z=0, total=0;
    stencil(x,y,(n,w)=>{
      depth+=w*grid[n];
      Y+=w*grid[n+1];
      Z+=w*grid[n+2];
      total+=w*grid[n+3];
    });
    if (total>0) return [depth/total, Y/total, Z/total, total];
  };
}
