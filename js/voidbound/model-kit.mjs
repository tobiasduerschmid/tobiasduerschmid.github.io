// Machined shapes for a model that is seen from close by. Every edge has a
// small bevel, because that is where a real part catches the light.
// Surface coordinates are in metres, so that a finish has one scale on
// every part. Faces have no front or back; the shader turns the normals.
const tau=Math.PI*2;
const straight=[[1,0,0],[0,1,0],[0,0,1],[0,0,0]];
export const plus=(a,b,k=1)=>[a[0]+k*b[0],a[1]+k*b[1],a[2]+k*b[2]];
export const minus=(a,b)=>plus(a,b,-1);
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const length=a=>Math.hypot(a[0],a[1],a[2]);
export const unit=a=>{ const n=length(a); return [a[0]/n,a[1]/n,a[2]/n]; };
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const between=(a,b,t)=>plus(a,minus(b,a),t);

/** A frame at `origin` whose third axis is `axis`. Its first axis stays near `hint`. */
export function facing(origin,axis,hint=Math.abs(unit(axis)[1])>.9 ? [1,0,0] : [0,1,0]) {
  const z=unit(axis), y=unit(cross(z,hint)), x=cross(y,z);
  return [x,y,z,origin];
}
/** The corners of a regular polygon, in the plane of the current frame. */
export function polygon(sides,radius,turn=0) {
  return Array.from({length:sides},(_,i)=>[radius*Math.cos(tau*i/sides+turn),radius*Math.sin(tau*i/sides+turn)]);
}
/** The same numbers on every visit, so that the picture never changes. */
export function sequence(seed) {
  return ()=>{
    seed=seed+0x6D2B79F5|0;
    let t=Math.imul(seed^seed>>>15,1|seed);
    t=t+Math.imul(t^t>>>7,61|t)^t;
    return ((t^t>>>14)>>>0)/4294967296;
  };
}

export function modelKit() {
  let vertices=new Float32Array(9*2**18), indices=new Uint32Array(3*2**19);
  let count=0, used=0;
  let [X,Y,Z,O]=straight;

  const world=p=>[X[0]*p[0]+Y[0]*p[1]+Z[0]*p[2],X[1]*p[0]+Y[1]*p[1]+Z[1]*p[2],X[2]*p[0]+Y[2]*p[1]+Z[2]*p[2]];
  /** Draw in a frame that is given in the coordinates of the current one. */
  function within([x,y,z,origin],draw) {
    const outer=[X,Y,Z,O];
    [X,Y,Z,O]=[world(x),world(y),world(z),plus(world(origin),O)];
    draw();
    [X,Y,Z,O]=outer;
  }
  function vertex(x,y,z,nx,ny,nz,finish,s,t) {
    if (count*9+9>vertices.length) {
      const larger=new Float32Array(vertices.length*2);
      larger.set(vertices);
      vertices=larger;
    }
    let i=count*9;
    vertices[i++]=O[0]+X[0]*x+Y[0]*y+Z[0]*z;
    vertices[i++]=O[1]+X[1]*x+Y[1]*y+Z[1]*z;
    vertices[i++]=O[2]+X[2]*x+Y[2]*y+Z[2]*z;
    vertices[i++]=X[0]*nx+Y[0]*ny+Z[0]*nz;
    vertices[i++]=X[1]*nx+Y[1]*ny+Z[1]*nz;
    vertices[i++]=X[2]*nx+Y[2]*ny+Z[2]*nz;
    vertices[i++]=finish;
    vertices[i++]=s;
    vertices[i]=t;
    return count++;
  }
  function triangle(a,b,c) {
    if (used+3>indices.length) {
      const larger=new Uint32Array(indices.length*2);
      larger.set(indices);
      indices=larger;
    }
    indices[used++]=a;
    indices[used++]=b;
    indices[used++]=c;
  }
  /** Draw something once and keep it, to be placed many times with `stamp`. */
  function record(draw) {
    const outer=[X,Y,Z,O], from=count, begin=used;
    [X,Y,Z,O]=straight;
    draw();
    [X,Y,Z,O]=outer;
    const part={vertices:vertices.slice(from*9,count*9),indices:indices.slice(begin,used).map(i=>i-from)};
    count=from;
    used=begin;
    return part;
  }
  /** Place a recorded part in the current frame. */
  function stamp({vertices:source,indices:order},size=1) {
    const first=count;
    for (let i=0;i<source.length;i+=9) {
      vertex(source[i]*size,source[i+1]*size,source[i+2]*size,source[i+3],source[i+4],source[i+5],source[i+6],source[i+7]*size,source[i+8]*size);
    }
    for (let i=0;i<order.length;i+=3) triangle(first+order[i],first+order[i+1],first+order[i+2]);
  }
  /** One flat convex face. */
  function face(points,finish) {
    const [ax,ay,az]=points[0];
    let ux=points[1][0]-ax, uy=points[1][1]-ay, uz=points[1][2]-az;
    let n=1/Math.sqrt(ux*ux+uy*uy+uz*uz);
    ux*=n; uy*=n; uz*=n;
    const bx=points[2][0]-ax, by=points[2][1]-ay, bz=points[2][2]-az;
    let nx=uy*bz-uz*by, ny=uz*bx-ux*bz, nz=ux*by-uy*bx;
    n=1/Math.sqrt(nx*nx+ny*ny+nz*nz);
    nx*=n; ny*=n; nz*=n;
    const vx=ny*uz-nz*uy, vy=nz*ux-nx*uz, vz=nx*uy-ny*ux;
    const first=count;
    for (const [x,y,z] of points) {
      const dx=x-ax, dy=y-ay, dz=z-az;
      vertex(x,y,z,nx,ny,nz,finish,dx*ux+dy*uy+dz*uz,dx*vx+dy*vy+dz*vz);
    }
    for (let i=2;i<points.length;i++) triangle(first,first+i-1,first+i);
  }
  /** A closed strip of flat faces between two outlines with the same number of corners. */
  function band(lower,z0,upper,z1,finish) {
    const n=lower.length;
    for (let i=0;i<n;i++) {
      const j=(i+1)%n;
      face([[...lower[i],z0],[...lower[j],z0],[...upper[j],z1],[...upper[i],z1]],finish);
    }
  }
  /** A convex plate with beveled rims, from z0 to z1. */
  function plate(outline,z0,z1,finish,bevel=.004) {
    const middle=outline.reduce((m,p)=>[m[0]+p[0]/outline.length,m[1]+p[1]/outline.length],[0,0]);
    const inner=outline.map(([x,y])=>{
      const d=Math.hypot(x-middle[0],y-middle[1]), k=1-1.3*bevel/d;
      return [middle[0]+(x-middle[0])*k,middle[1]+(y-middle[1])*k];
    });
    face(inner.map(p=>[...p,z0]),finish);
    band(inner,z0,outline,z0+bevel,finish);
    band(outline,z0+bevel,outline,z1-bevel,finish);
    band(outline,z1-bevel,inner,z1,finish);
    face(inner.map(p=>[...p,z1]),finish);
  }
  /** A box around `middle` with beveled edges and corners. */
  function block(middle,size,finish,bevel=.004) {
    const h=size.map(v=>v/2), k=Math.min(bevel,.45*Math.min(...size));
    const corner=(axis,signs)=>{
      const p=[...middle];
      for (let i=0;i<3;i++) p[i]+=signs[i]*(h[i]-(i===axis ? 0 : k));
      return p;
    };
    for (let axis=0;axis<3;axis++) {
      const i=(axis+1)%3, j=(axis+2)%3;
      const at=(near,a,b)=>{ const s=[0,0,0]; s[axis]=near; s[i]=a; s[j]=b; return s; };
      for (const near of [-1,1]) {
        face([[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>corner(axis,at(near,a,b))),finish);
        // The edge that this face shares with the face of the next axis.
        for (const a of [-1,1]) {
          const p=at(near,a,-1), q=at(near,a,1);
          face([corner(axis,p),corner(axis,q),corner(i,q),corner(i,p)],finish);
        }
      }
    }
    for (const a of [-1,1]) for (const b of [-1,1]) for (const c of [-1,1]) {
      face([0,1,2].map(axis=>corner(axis,[a,b,c])),finish);
    }
  }
  /** Turn a profile of [radius, z] around the third axis. `soft` profiles have no edges. */
  function lathe(profile,finish,{sides=24,soft=false,from=0,to=tau}={}) {
    const slopes=profile.slice(1).map(([r,z],i)=>{
      const dr=r-profile[i][0], dz=z-profile[i][1], n=Math.hypot(dr,dz)||1;
      return [dz/n,-dr/n];
    });
    let along=0;
    const ring=([r,z],[nr,nz],t)=>{
      const first=count;
      for (let i=0;i<=sides;i++) {
        const a=from+(to-from)*i/sides, c=Math.cos(a), s=Math.sin(a);
        vertex(r*c,r*s,z,nr*c,nr*s,nz,finish,a*Math.max(r,.004),t);
      }
      return first;
    };
    slopes.forEach((slope,i)=>{
      const mean=j=>{
        const o=soft && slopes[j];
        if (!o) return slope;
        const n=Math.hypot(slope[0]+o[0],slope[1]+o[1])||1;
        return [(slope[0]+o[0])/n,(slope[1]+o[1])/n];
      };
      const run=Math.hypot(profile[i+1][0]-profile[i][0],profile[i+1][1]-profile[i][1]);
      const a=ring(profile[i],mean(i-1),along), b=ring(profile[i+1],mean(i+1),along+=run);
      for (let k=0;k<sides;k++) {
        triangle(a+k,a+k+1,b+k+1);
        triangle(a+k,b+k+1,b+k);
      }
    });
  }
  function cylinder(r,z0,z1,finish,sides=24,bevel=Math.min(.006,.25*r,.25*Math.abs(z1-z0))) {
    const k=Math.sign(z1-z0)*bevel;
    lathe([[0,z0],[r-bevel,z0],[r,z0+k],[r,z1-k],[r-bevel,z1],[0,z1]],finish,{sides});
  }
  const along=(a,b,draw)=>within(facing(a,minus(b,a)),()=>draw(length(minus(b,a))));
  function rod(a,b,r,finish,sides=12) { along(a,b,n=>cylinder(r,0,n,finish,sides)); }
  /** A square tube from a to b, whose sides `h` stay parallel to `hint`. */
  function beam(a,b,w,h,finish,hint) {
    const n=length(minus(b,a));
    within(facing(between(a,b,.5),minus(b,a),hint),()=>block([0,0,0],[h,w,n],finish,.16*Math.min(w,h)));
  }
  const bolts=new Map();
  function drawBolt(finish) {
    lathe([[1.55,0],[1.55,.25],[1,.25]],finish,{sides:8});
    const head=polygon(6,1), top=polygon(6,.84);
    band(head,.2,head,.75,finish);
    band(head,.75,top,.95,finish);
    face(top.map(p=>[...p,.95]),finish);
  }
  /** A hexagon bolt on its washer, standing on the current frame. */
  function bolt(x,y,z,r,finish) {
    if (!bolts.has(finish)) bolts.set(finish,record(()=>drawBolt(finish)));
    // No two bolts stop at the same angle.
    const a=97*(x+O[0])+61*(y+O[1])+z, c=Math.cos(a), s=Math.sin(a);
    within([[c,s,0],[-s,c,0],[0,0,1],[x,y,z]],()=>stamp(bolts.get(finish),r));
  }
  function boltRing(n,radius,z,r,finish,turn=0) {
    for (const [x,y] of polygon(n,radius,turn)) bolt(x,y,z,r,finish);
  }
  /** A round cable that runs smoothly through all points. */
  function cable(points,r,finish,{sides=6,steps=6}={}) {
    const path=[];
    for (let i=0;i<points.length-1;i++) {
      const [a,b,c,d]=[points[i-1]??points[i],points[i],points[i+1],points[i+2]??points[i+1]];
      for (let k=0;k<steps;k++) {
        const t=k/steps, t2=t*t, t3=t2*t;
        path.push([0,1,2].map(j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t2+(3*b[j]-a[j]-3*c[j]+d[j])*t3)));
      }
    }
    path.push(points.at(-1));
    let side, before, t=0;
    path.forEach((p,i)=>{
      const axis=unit(minus(path[i+1]??p,path[i-1]??p));
      side=unit(side ? plus(side,axis,-dot(side,axis)) : facing(p,axis)[0]);
      const other=cross(axis,side), first=count;
      if (i) t+=length(minus(p,path[i-1]));
      for (let k=0;k<=sides;k++) {
        const a=tau*k/sides, c=Math.cos(a), s=Math.sin(a);
        const n=[0,1,2].map(j=>side[j]*c+other[j]*s);
        vertex(p[0]+r*n[0],p[1]+r*n[1],p[2]+r*n[2],n[0],n[1],n[2],finish,a*r,t);
      }
      if (i) for (let k=0;k<sides;k++) {
        triangle(before+k,before+k+1,first+k+1);
        triangle(before+k,first+k+1,first+k);
      }
      before=first;
    });
  }
  /** A soft sheet. `shape(u,v)` returns its point and surface coordinates. */
  function sheet(columns,rows,finish,shape) {
    const grid=Array.from({length:(columns+1)*(rows+1)},(_,i)=>shape(i%(columns+1)/columns,Math.floor(i/(columns+1))/rows));
    const at=(i,j)=>grid[Math.min(rows,Math.max(0,j))*(columns+1)+Math.min(columns,Math.max(0,i))];
    const first=count;
    for (let j=0;j<=rows;j++) for (let i=0;i<=columns;i++) {
      const p=at(i,j), n=unit(cross(minus(at(i+1,j),at(i-1,j)),minus(at(i,j+1),at(i,j-1))));
      vertex(p[0],p[1],p[2],n[0],n[1],n[2],finish,p[3],p[4]);
    }
    for (let j=0;j<rows;j++) for (let i=0;i<columns;i++) {
      const a=first+j*(columns+1)+i, b=a+columns+1;
      triangle(a,a+1,b+1);
      triangle(a,b+1,b);
    }
  }
  /**
   * A flat rectangle with its own part [s0,t0,s1,t1] of a picture. The
   * camera measures y down, which mirrors a model. Lettering runs against
   * the first axis, so that it reads correctly on the screen.
   */
  function picture(x,y,z,w,h,finish,[s0,t0,s1,t1]) {
    const corners=[[-1,-1,s1,t1],[1,-1,s0,t1],[1,1,s0,t0],[-1,1,s1,t0]];
    const first=count;
    for (const [a,b,s,t] of corners) vertex(x+a*w/2,y+b*h/2,z,0,0,1,finish,s,t);
    triangle(first,first+1,first+2);
    triangle(first,first+2,first+3);
  }
  function finish() { return {vertices:vertices.slice(0,count*9),indices:indices.slice(0,used)}; }
  return {within,record,stamp,face,band,plate,block,lathe,cylinder,rod,beam,bolt,boltRing,cable,sheet,picture,finish};
}
