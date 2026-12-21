// Structural members are surveyed in the dock camera's image plane. Lift
// their two endpoints onto the appropriate depth planes before extrusion.
export const steel = 0, paint = 1, chrome = 2, hose = 3, stripes = 4, amber = 5, blue = 6;
export const tile = 7, black = 8, lantern = 9;
const gap = (a,b) => b.map((p,i) => p-a[i]);
export const normal = p => {
  const length = Math.hypot(...p);
  return p.map(v => v/length);
};
const multiply = (v,k) => v.map(x => x*k);

function lift([x,y,z]) {
  return [(x-836)*(1-z/1480), (y-470.5)*(1-z/1480), z];
}

export function workshop(parts, motion = 0) {
  function beam(a,b,width,depth,material = steel,box = true, taper = 1) {
    const origin = lift(a);
    const section = gap(origin,lift(b));
    const [x,y,z] = normal(section);
    const u = Math.abs(z)>.999999 ? [0,1,0] : normal([-y,x,0]);
    const v = [-z*u[1],z*u[0],x*u[1]-y*u[0]];
    const finish = .78 + .21*Math.sin(a[0]*6.1+a[1]*3.3);
    parts.push(...origin,...section,...multiply(u,width),...multiply(v,depth),
      material,+box,taper,finish,a[0],a[1],-1-motion);
  }
  function box(x,y,z,w,h,d,material) {
    beam([x-w,y,z],[x+w,y,z],h,d,material);
  }
  function light(x,y,z,size,material = amber) {
    box(x,y,z,1.45*size,size,.52*size,material);
    parts.lamps.push(...lift([x,y,z]),size,material,-1-motion);
  }
  return { beam, box, light };
}
