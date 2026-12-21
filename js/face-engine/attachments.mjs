// Closed cross sections in calibrated camera units. The bevel, housing,
// cushion and speaker are part of the same rigid skull attachment.
export function earpiece(add,{center:[x,y,z],radii:[rx,ry,rz],angle}) {
  const ring=40, c=Math.cos(angle), s=Math.sin(angle);
  const profile=[[0,-1],[.83,-.97],[.97,-.69],[1,-.24],[.98,.09],[.93,.19],
    [.86,.22],[.9,.31],[.89,.52],[.8,.75],[.68,.94],[.52,1],[0,1.02]];
  for (const [i,[r,d]] of profile.entries()) {
    for (let j=0;j<=ring;j++) {
      const a=j*2*Math.PI/ring;
      const u=rx*r*Math.cos(a), v=ry*r*Math.sin(a);
      add([x+c*u-s*v,y+s*u+c*v,z+d*rz,9],ring+1,i && j);
    }
  }
}
