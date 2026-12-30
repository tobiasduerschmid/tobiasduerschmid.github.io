// The outline of the ring in the floor of the hall, as numbers only. A: angle
// round it, 0 towards +x and a quarter turn towards -z. D: metres outward from its edge.
export const surface=1.58;
export const depth=3.6;
export const radius=a=>10.9+.31*Math.sin(3*a+2)+.19*Math.cos(5*a)+.47*Math.sin(2*a)-.21*Math.cos(8*a-.49);
export const shore=(a,d=0,h=0)=>{
  const r=radius(a)+d;
  return [r*Math.cos(a)*1.12,surface+h,-r*Math.sin(a)*.89];
};
