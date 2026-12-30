// A closed, filled prop can already contain a complete finger on the
// first visible frame. Measure its oriented solid angle about one point
// of the enclosed surface. Rooms, bowls and panes are shells by default.
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const triple=(a,b,c)=>a[0]*(b[1]*c[2]-b[2]*c[1])+
  a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]);

export function inside(part,solid){
  if(!solid.filled)return;
  for(let axis=0;axis<3;axis++){
    if(part.box[axis]<=solid.box[axis]||part.box[axis+3]>=solid.box[axis+3])return;
  }
  const v=3*part.shape.vertices[0], point=Array.from(part.xyz.slice(v,v+3));
  const {xyz,shape:{faces}}=solid;
  function relative(index){
    const i=3*index;
    return [xyz[i]-point[0],xyz[i+1]-point[1],xyz[i+2]-point[2]];
  }
  let angle=0;
  for(let i=0;i<faces.length;i+=3){
    const a=relative(faces[i]),b=relative(faces[i+1]),c=relative(faces[i+2]);
    const la=Math.hypot(...a),lb=Math.hypot(...b),lc=Math.hypot(...c);
    const side=triple(a,b,c);
    if(side===0)continue;
    angle+=2*Math.atan2(side,la*lb*lc+dot(a,b)*lc+dot(b,c)*la+dot(c,a)*lb);
  }
  if(Math.abs(angle)>3*Math.PI)return point;
}
