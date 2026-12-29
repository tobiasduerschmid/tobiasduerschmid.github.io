// Sea ice grows into a flared collar where a stream of brine leaves it.
// The Blender models supply the cross sections, including their wandering
// centres. Join them to the actual ice grid and close the narrow ends here.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { film, opticsSize } from './light-fineness.mjs';
import { ease, sequence } from './sea.mjs';

const tau = Math.PI*2, { sin, cos } = Math, mix = T.MathUtils.lerp;

function interval(stops, x, step) {
  let a = 0, b = stops.length-1;
  while (b-a > 1) {
    const mid = (a+b) >> 1;
    if (x >= stops[mid]) a = mid;
    else b = mid;
  }
  a -= a%step;
  b = Math.min(a+step,stops.length-1);
  return [a,b,(x-stops[a])/(stops[b]-stops[a])];
}

/** The control points come first on the recording meshes too. Use the
 * same diagonals as ground(), including its half-resolution index. */
export function underIce({ shape, about }) {
  const xs = about.columns.places, zs = about.rows.places;
  const { position, normal, surface } = shape.attributes;
  return (x,z,step=1) => {
    const [i,j,u] = interval(xs,x,step), [p,q,v] = interval(zs,z,step);
    const a = p*xs.length+i, b = p*xs.length+j, c = q*xs.length+i, d = q*xs.length+j;
    const sample = (attribute,k) => {
      const get = h => attribute.getComponent(h,k);
      return u+v <= 1 ? get(a)*(1-u-v)+get(b)*u+get(c)*v :
        get(d)*(u+v-1)+get(b)*(1-v)+get(c)*(1-u);
    };
    return {
      y:sample(position,1), normal:new T.Vector3(...[0,1,2].map(i=>sample(normal,i))).normalize(),
      light:[0,1,2,3].map(i=>sample(surface,i)),
    };
  };
}

// Pools collect at low points of the upturned sheet. Pin their centres
// to vertices shared by both playback meshes, or to the actual sculpted
// vertex in the recording. Pools at the same site coalesce.
export function airPockets(air, { shape, about }) {
  const { position,normal,surface } = shape.attributes;
  const xs = about.columns.places, zs = about.rows.places;
  const nearest = (grid,x) => {
    const [a,b,t] = interval(grid,x,film.ultra ? 1 : 2);
    return t<.5 ? a : b;
  };
  const pockets = new Map();
  for (const [x,,z,r] of air) {
    const i = nearest(zs,z)*xs.length+nearest(xs,x);
    if (normal.getY(i)>-.65 || (pockets.get(i)?.r ?? 0)>=r) continue;
    const at = new T.Vector3().fromBufferAttribute(position,i);
    const out = new T.Vector3().fromBufferAttribute(normal,i).normalize();
    pockets.set(i,{ at,out,r,sun:surface.getY(i) });
  }
  return [...pockets.values()];
}

// A vertex split for shading can occur more than once at the same angle.
// Interpolate the radius on the circle so there is no longitudinal seam.
function section(points, sides) {
  const x = points.reduce((s,p)=>s+p[0],0)/points.length;
  const z = points.reduce((s,p)=>s+p[1],0)/points.length;
  const ring = points.map(([a,b])=>[Math.atan2(b-z,a-x),Math.hypot(a-x,b-z)]).sort((a,b)=>a[0]-b[0]);
  const mean = ring.reduce((s,p)=>s+p[1],0)/ring.length;
  ring.push([ring[0][0]+tau,ring[0][1]]);
  let next = 1;
  const radii = Array.from({length:sides},(_,i)=>{
    const theta = tau*i/sides-Math.PI;
    while (ring[next][0]<=theta) next++;
    const wrap = theta < ring[0][0];
    const at = wrap ? theta+tau : theta;
    const j = wrap ? ring.length-1 : next;
    const [a,r] = ring[j-1], [b,s] = ring[j];
    return mix(mean,mix(r,s,(at-a)/(b-a)),.74);
  });
  return { x,z,radii };
}

async function profile(shape, long, rest) {
  // deep-ice.py sweeps 84 sections for a column and 40 for a smaller stream.
  const sides = long ? opticsSize(40,88) : opticsSize(10,20);
  const steps = (long ? 83 : 39)*opticsSize(1,2);
  const rows = Array.from({length:steps+1},()=>[]), p = shape.attributes.position;
  for (let i=0;i<p.count;i++) {
    const row = T.MathUtils.clamp(Math.round(-p.getY(i)*steps),0,steps);
    rows[row].push([p.getX(i),p.getZ(i)]);
  }
  const rings = [];
  for (const row of rows) {
    if (row.length>=3) rings.push(section(row,sides));
    if (rings.length%32===0) await rest();
  }
  const collar = long ? opticsSize(8,16) : opticsSize(5,9);
  const start = Math.round((long ? .12 : .09)*rings.length);
  const count = rings.length-start+collar-1;
  return { long, sides, rings, start, collar, count };
}

async function growths(ice, rest) {
  const parts = [], random = sequence(417), columns = [], threads = [];
  for (let i=0;i<3;i++) {
    columns.push(await profile(ice['pillar'+i],true,rest));
    threads.push(await profile(ice['spear'+i],false,rest));
    await rest();
  }
  function add(shape,x,z,width,length) {
    parts.push({ ...shape, x,z,width,length, phase:tau*random(), salt:random() });
  }
  ice.about.pillars.forEach(([x,,z,width,length],i)=>{
    add(columns[i%3],x,z,width,1.11*length);
    // Small channels share a point of origin. They run out of salt much
    // sooner than the main plume, in uneven clusters along the shoulder.
    const bearing = tau*random(), number = 2+Math.floor(4*random());
    for (let j=0;j<number;j++) {
      const angle = bearing+.37*j, spread = width*(1.19+.76*random());
      add(threads[(i+j)%3],x+spread*cos(angle),z+spread*sin(angle),
        .41+.58*random(),(.056+.32*random()**2)*length);
    }
  });
  ice.about.spears.forEach(([x,,z,length],i)=>add(threads[i%3],x,z,.75,length));
  return parts;
}

/** Build only once per scene. The crest of every collar starts inside the
 * sheet even where the runtime changes the ceiling's level of detail. */
export async function brinicles(ice, sample, rest) {
  const parts = await growths(ice,rest);
  await rest();
  const vertices = parts.reduce((sum,p)=>sum+p.count*p.sides+1,0);
  const triangles = parts.reduce((sum,p)=>sum+(2*p.count-1)*p.sides,0);
  const geometry = new T.BufferGeometry(), indices = new Uint32Array(triangles*3);
  const position = new T.BufferAttribute(new Float32Array(vertices*3),3);
  const surface = new T.BufferAttribute(new Uint8Array(vertices*4),4,true);
  const stream = new T.BufferAttribute(new Float32Array(vertices*4),4);
  const normal = new T.BufferAttribute(new Float32Array(vertices*3),3);
  const along = new T.Vector3(), across = new T.Vector3(), v = new T.Vector3();
  const bounds = new T.Box3();
  let k = 0, f = 0;
  async function grow({ x,z,width,length,phase,salt,sides,rings,start,collar,count,long }) {
    const bed = sample(x,z), first = k;
    // A steep, displaced pressure ridge can lie above the surrounding
    // control points. Hide the entire open rim inside the solid ice.
    const flare = width*(long ? .75 : .31), rise = long ? .53 : .42;
    const throat = long ? .08*length : Math.min(.34,.19*length);
    for (let row=0;row<=count;row++) {
      const u = Math.min(row/collar,1), t = Math.max(0,(row-collar)/(count-collar));
      const section = rings[start+Math.max(0,row-collar)];
      const { x:phaseX,z:phaseZ } = section;
      const lean = long ? .81 : .68;
      const cx = x+width*lean*(phaseX*cos(phase)-phaseZ*sin(phase));
      const cz = z+width*lean*(phaseZ*cos(phase)+phaseX*sin(phase));
      const melt = ease(.36,.98,u);
      const end = row===count;
      for (let j=0;j<(end ? 1 : sides);j++) {
        const a = tau*j/sides-Math.PI, angle = a+phase;
        const furrow = sin(9*a+phase+3*t)+.72*cos(5*a-7*t)+.27*sin(15*a+11*t);
        const shelf = sin(28*t+phase+1.1*sin(9*t)+1.5*cos(2*a+t));
        const rib = 1+.049*furrow+.061*shelf+.026*sin(87*t+3*a+phase);
        const taper = Math.sqrt(Math.min(1,(1-t)/.095));
        const r = width*section.radii[j]*rib*taper+flare*(1-u)**2*(1+.11*furrow);
        const px = cx+r*cos(angle), pz = cz+r*sin(angle);
        const skin = u<1 ? sample(px,pz) : bed;
        let py = bed.y-throat-(length-throat)*t;
        if (u<1) {
          const roof = film.ultra ? skin.y : Math.max(skin.y,sample(px,pz,2).y);
          const inset = (roof-skin.y+rise)*(1-u)**4;
          py = mix(skin.y,bed.y,u**4)+inset-throat*u*u;
          normal.setXYZ(k,skin.normal.x,skin.normal.y,skin.normal.z);
        } else {
          py += length*.0026*sin(2*a+phase+t*16)*sin(Math.PI*t);
        }
        position.setXYZ(k,px,py,pz);
        bounds.expandByPoint(v.set(px,py,pz));
        const [o,l,c,d] = skin.light;
        const glacial = (.12+.26*salt+bed.light[1]*.84)*Math.exp(-1.8*t);
        surface.setXYZW(k,mix(o,.98,melt),mix(l,Math.min(1,glacial),melt),c*(1-melt),
          mix(d,(.26+.82*r+.41*t)/12,melt));
        // Carry the direction of each channel below the collar. Both
        // ends of a ring have the same slope, even on the bent tubes.
        const flutes = Math.min(1,r*7)*width;
        stream.setXYZW(k,melt,r,flutes*cos(angle),flutes*sin(angle));
        if (row<count) {
          const a = first+row*sides+j, b = first+row*sides+(j+1)%sides;
          indices[f++]=a; indices[f++]=b;
          indices[f++]=row===count-1 ? first+count*sides : a+sides;
          if (row<count-1) { indices[f++]=b; indices[f++]=b+sides; indices[f++]=a+sides; }
        }
        k++;
      }
      if (row%12===0) await rest();
    }
    // Differentiate the actual rings on either side of the point. This
    // keeps the light continuous over each diagonal and round the seam.
    const tip = first+count*sides;
    normal.setXYZ(tip,0,-1,0);
    for (let row=1;row<count;row++) {
      const head = first+row*sides;
      for (let j=0;j<sides;j++) {
        const h = head+j;
        across.fromBufferAttribute(position,head+(j+1)%sides)
          .sub(v.fromBufferAttribute(position,head+(j+sides-1)%sides));
        along.fromBufferAttribute(position,Math.min(tip,h+sides))
          .sub(v.fromBufferAttribute(position,h-sides));
        across.cross(along).normalize();
        v.fromBufferAttribute(normal,h).lerp(across,stream.getX(h)).normalize();
        normal.setXYZ(h,v.x,v.y,v.z);
      }
      if (row%24===0) await rest();
    }
  }
  for (const part of parts) await grow(part);
  geometry.setAttribute('position',position);
  geometry.setAttribute('normal',normal);
  geometry.setAttribute('surface',surface);
  geometry.setAttribute('stream',stream);
  geometry.setIndex(new T.BufferAttribute(indices,1));
  await rest();
  geometry.boundingSphere = bounds.getBoundingSphere(new T.Sphere());
  return geometry;
}
