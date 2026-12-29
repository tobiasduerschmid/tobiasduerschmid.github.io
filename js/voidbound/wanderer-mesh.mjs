import { deckNormal, instrumentStep } from './wanderer-frame.mjs';

export const tau = Math.PI * 2;
export const [hull, iron, silver, brass, turbine, windows, lamp, beacon, conductor, copper] = [0,1,2,3,4,5,6,7,8,9];
// 10–13 are the additive lights. Each other material writes depth.
export const [armor, cavity, steel, carbon, weathered, amber, plasma, flux] = [14,15,16,17,18,19,20,21];
// These carry a shade from 0 to just below 1 behind the point, see `shaded`.
export const [ceramic, marking, hazard, foil, tempered] = [22,23,24,25,26];
export const [portLight, starboardLight, strobe] = [27,28,29];
// The current in the lines along the flank, and the walls it shines on, see energy-lines.mjs.
export const [energy, energyWall, warmth, warmthWall] = [30,31,32,33];
/** One piece of a finish, a little darker (0) or lighter (1) than its neighbours. */
export const shaded = (finish, shade) => finish + .02 + .96*shade;

export const mix = (a, b, t) => a + (b - a) * t;
const cross = (a, b) => [a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0]];
export function unit(vector) {
  const length = Math.hypot(...vector);
  return vector.map(x => x / length);
}

// Longitudinal frames give the upper pressure hull and lower hangar
// different tapers. The last frame is the tip of the navigation boom.
export const frames = [
  [501,318,431,48], [520,305,446,77], [566,304,457,86], [614,308,460,93],
  [690,315,459,89], [743,320,453,84], [817,331,439,73], [880,338,430,66],
  [956,345,423,62], [1023,352,419,53], [1087,355,412,46], [1152,363,402,37],
  [1210,369,391,24], [1286,377,379,1],
];

export function section([x,top,bottom,width],angle,offset = 0) {
  const y = (bottom + top)/2 - (.5*(bottom-top) + offset)*Math.cos(angle);
  const step = Math.sin(angle);
  return [x,y,(width + offset)*step,x/5,angle];
}

// Sample any location between the frames. Angles measure from the spine
// around the near side. Positive lift moves a casting out from the skin.
export function skin(x, angle, lift = 0) {
  let i = 1;
  while (i < frames.length-1 && frames[i][0] < x) i++;
  const a = frames[i-1], b = frames[i];
  const t = (x-a[0])/(b[0]-a[0]);
  const top = mix(a[1],b[1],t);
  const bottom = mix(a[2],b[2],t);
  return [x, (top+bottom)*.5 - ((bottom-top)*.5+lift)*Math.cos(angle),
    (mix(a[3],b[3],t)+lift)*Math.sin(angle)];
}

/** Both edges of a line of the given width, mitred where it bends. */
export function strokeEdges(path, width) {
  const normal = (a,b) => {
    const [x,y] = [b[0]-a[0],b[1]-a[1]], length = Math.hypot(x,y);
    return [-y/length,x/length];
  };
  return path.map((p,i) => {
    const before = i ? normal(path[i-1],p) : normal(p,path[1]);
    const after = i < path.length-1 ? normal(p,path[i+1]) : before;
    const reach = .5*width/(1+before[0]*after[0]+before[1]*after[1]);
    const offset = [(before[0]+after[0])*reach,(before[1]+after[1])*reach];
    return [[p[0]-offset[0],p[1]-offset[1]],[p[0]+offset[0],p[1]+offset[1]]];
  });
}

// The two camera views share one vertex format. Keep the opaque and additive
// ranges contiguous so each frame needs just two draw calls.
export function geometry(triangles = 2048, reservedCorners = 0) {
  let data = new Float32Array((triangles*3+reservedCorners)*6);
  let used = reservedCorners*6;
  let instrument = 0;
  function vertex(id, point, u, v) {
    data[used++] = point[0];
    data[used++] = point[1];
    data[used++] = point[2];
    data[used++] = id+instrumentStep*instrument;
    data[used++] = point[3] ?? u;
    data[used++] = point[4] ?? v;
  }
  function quad(id, a, b, c, d) {
    if (used+36 > data.length) {
      const next = new Float32Array(data.length * 2);
      next.set(data);
      data = next;
    }
    vertex(id,a,0,0);
    vertex(id,b,1,0);
    vertex(id,c,1,1);
    vertex(id,a,0,0);
    vertex(id,c,1,1);
    vertex(id,d,0,1);
  }
  function sweep(id, count, section, start = 0, end = tau, join = quad) {
    let [a,b] = section(start);
    for (let i = 1; i <= count; i++) {
      const [d,c] = section(start + (end-start)*i/count);
      join(id,a,b,c,d);
      a = d;
      b = c;
    }
  }
  // The visible face is trimmed back from the lower footprint. Four sloping
  // walls catch the light independently of the painted top of the casting.
  function casting(id, point, rise, bevel = .06, rim = iron) {
    const corners = [[0,0],[1,0],[1,1],[0,1]];
    const foot = corners.map(([u,v]) => point(u,v,0));
    const cap = corners.map(([u,v]) => point(mix(bevel,1-bevel,u),mix(bevel,1-bevel,v),rise));
    quad(id,...cap);
    for (let i = 0; i < 4; i++) {
      const j = (i+1)%4;
      quad(i === 3 ? steel : rim, foot[i],foot[j],cap[j],cap[i]);
    }
  }
  // Cross sections normal to the pipe tangents keep the bends watertight.
  function pipe(id, radius, path, sides = 5) {
    let previous;
    let up = Math.abs(path.at(-1)[1]-path[0][1]) > 5 ? [0,0,1] : [0,1,0];
    for (let i = 0; i < path.length; i++) {
      const left = path[i-1] ?? path[i];
      const right = path[i+1] ?? path[i];
      const tangent = unit([right[0]-left[0],right[1]-left[1],right[2]-left[2]]);
      const offset = cross(tangent,up);
      const across = unit(Math.hypot(...offset) > .001 ? offset : cross(tangent,[1,0,0]));
      up = cross(across,tangent);
      const ring = [];
      for (let j = 0; j < sides; j++) {
        const t = j*tau/sides, c = radius*Math.cos(t), s = radius*Math.sin(t);
        ring.push([0,1,2].map(k => path[i][k] + c*up[k] + s*across[k]));
      }
      if (previous) {
        for (let j = 0; j < sides; j++) {
          const next = (j+1)%sides;
          quad(id,previous[j],ring[j],ring[next],previous[next]);
        }
      }
      previous = ring;
    }
  }
  function tower(x, y, z, profile) {
    const point = ([dy,r],a,v) => [x + r*Math.cos(a), y + dy, z + .58*r*Math.sin(a),a*r*.225,v];
    profile.slice(1).forEach((ring,i) => {
      sweep(ring[2],ring[1] < 4 ? 8 : 48,a => [point(profile[i],a,1),point(ring,a,0)]);
    });
  }
  function plate(id, x, end, low, high, level, rise, rake = 0, rim = iron) {
    const patch = (u,v,h) => skin(mix(x,end,u)+rake*v, mix(low,high,v), level+h);
    casting(id,patch,rise,.035,rim);
  }
  function conduit(id,radius,path) {
    pipe(id,radius,path.map(([x,a,r]) => skin(x,a,r)));
  }
  // A curved armor plate of real thickness: a wall, a bevel that catches the
  // light, and a calm face that follows the skin over any length. `fore` and
  // `aft` cut the corners of an end, as shares of its length and height.
  function panel(id, {from, to, low, high, level = 0, rise = 4, rake = 0, fore, aft, rim = iron, bevel = 1.1}) {
    const place = (u,v,h) => skin(mix(from,to,u)+rake*v,mix(low,high,v),level+h);
    const cuts = frames.map(([x]) => (x-from-.5*rake)/(to-from));
    const columns = [0,...aft ? [aft[0]] : [],...cuts.filter(u => u > .04 && u < .96),
      ...fore ? [1-fore[0]] : [],1].sort((a,b) => a-b);
    const trim = u => Math.max(aft ? aft[1]*(1-u/aft[0]) : 0,fore ? fore[1]*(1-(1-u)/fore[0]) : 0,0);
    const rows = Math.max(1,Math.ceil(Math.abs(high-low)/.16));
    const line = v => columns.map(u => [u,mix(trim(u),1-trim(u),v)]);
    const outline = [...line(0),...Array.from({length:rows-1},(_,i) => line((i+1)/rows).at(-1)),
      ...line(1).reverse(),...Array.from({length:rows-1},(_,i) => line(1-(i+1)/rows)[0])];
    const [a,b,c] = [place(0,.5,0),place(1,.5,0),place(.5,0,0)];
    const d = place(.5,1,0);
    const du = bevel/Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const dv = bevel/Math.hypot(d[0]-c[0],d[1]-c[1],d[2]-c[2]);
    const inset = ([u,v]) => [mix(du,1-du,u),mix(dv,1-dv,v)];
    const face = point => { const [u,v] = inset(point); return [...place(u,v,rise),u,v]; };
    outline.forEach((p,i) => {
      const q = outline[(i+1)%outline.length];
      const shoulder = Math.max(.3*rise,rise-bevel);
      quad(rim,place(...p,0),place(...q,0),place(...q,shoulder),place(...p,shoulder));
      quad(id,[...place(...p,shoulder),0,0],[...place(...q,shoulder),0,0],face(q),face(p));
    });
    for (let j=0; j<rows; j++) {
      const near = line(j/rows), far = line((j+1)/rows);
      for (let i=1; i<columns.length; i++) quad(id,face(near[i-1]),face(near[i]),face(far[i]),face(far[i-1]));
    }
  }
  /** Everything that `draw` adds turns with the given instrument, see `followSky`. */
  function turning(number, draw) {
    instrument = number;
    draw();
    instrument = 0;
  }
  // A surface of revolution about any axis. Each ring gives its way along the
  // axis, its radius and the finish of the band that ends there.
  function lathe(center, axis, profile, sides = 24, start = 0, end = tau, join = quad) {
    const ahead = unit(axis);
    const across = unit(cross(ahead,Math.abs(ahead[1]) > .8 ? [1,0,0] : [0,1,0]));
    const up = cross(ahead,across);
    const at = ([way,radius],a) => center.map((c,k) =>
      c + way*ahead[k] + radius*(Math.cos(a)*across[k]+Math.sin(a)*up[k]));
    profile.slice(1).forEach((ring,i) => {
      sweep(ring[2],sides,a => [at(profile[i],a),at(ring,a)],start,end,join);
    });
  }
  // Round lamps and tanks have no texture coordinates of their own. Use
  // those two slots for a stereographic projection of their normals. All
  // four corners share the same pole, chosen on the far side of the globe.
  function globe(center, axis, profile, sides) {
    lathe(center,axis,profile,sides,0,tau,(id,...corners) => {
      const normals = corners.map(p => deckNormal(p,p.map((v,i) => v-center[i])));
      const pole = normals.reduce((sum,n) => sum+n[0],0) > 0 ? 1 : -1;
      quad(id,...corners.map((p,i) => {
        const [x,y,z] = normals[i], denominator = 1+pole*x;
        return [...p,pole*4+y/denominator,16+z/denominator];
      }));
    });
  }
  function finish(nozzles, port) {
    const opaque = used/6;
    // Additive light cards sit at the nozzles and the starboard docking port.
    function light(id,x,y,z) {
      quad(id,[x,y,z,-284,-64],[x,y,z,104,-64],[x,y,z,104,64],[x,y,z,-284,64]);
    }
    nozzles?.forEach(([x,y,z],i) => light(10+i,x+1,y,z));
    if (port) light(13,...port);
    return {points: data.subarray(0,used), opaque};
  }
  return { quad, sweep, pipe, casting, tower, plate, conduit, panel, lathe, globe, turning, corners:() => used/6, finish };
}
