// Atlas coordinates along the outer seam. The top ends at the lid so
// the valley can be seen through the separately modelled carrying loop.
const seams = [
  [698,1278,1302,8],[701,1271,1339,18],[711,1251,1354,32],
  [722,1238,1362,45],[730,1238,1366,49],[743,1231,1370,54],
  [759,1222,1369,58],[778,1213,1368,62],[791,1212,1366,60],
  [804,1222,1362,53],[817,1260,1351,40],[830,1289,1340,26],
];
const canvas=17, leather=19, buckle=20;

function section(y) {
  let i=1;
  while (y>seams[i][0]) i++;
  const a=seams[i-1], b=seams[i];
  const t=(y-a[0])/(b[0]-a[0]);
  return a.map((v,j)=>v+t*(b[j]-v));
}

// Fetch a surface point for both the waxed canvas and its hardware.
// The thick flap overhangs the two softer pockets below it.
function panel(x,y,lift=0) {
  const [,left,right,radius]=section(y);
  const k=(2*x-right-left)/(right-left);
  const flap=736-3*Math.cos(.07*(x-1250));
  const fold=4/(1+Math.exp((y-flap)*1.16));
  const pocket=9*Math.exp(-(((y-777)/26)**2+((x-1283)/29)**2));
  const z=(radius+fold+pocket)*Math.sqrt(Math.max(0,1-k*k))-8;
  return [x-805,y-504,z+lift];
}

export function fieldPack({point,quad,tube}) {
  let last;
  for (let v=698;v<=830;v+=2) {
    const [,left,right]=section(v);
    const row=[];
    for (let i=0;i<=48;i++) {
      const u=left+(right-left)*(.5-.5*Math.cos(Math.PI*i/48));
      const id=point(panel(u,v),[0,0,1],canvas,u,v);
      row.push(id);
      if (last && i) quad(last[i-1],last[i],id,row[i-1]);
    }
    last=row;
  }
  const handle=t=>[502-22*Math.cos(t),201-19*Math.sin(t),9+3*Math.sin(t)];
  for (let i=0;i<16;i++) tube(handle(i*Math.PI/16),handle((i+1)*Math.PI/16),2.7,leather,10);
  // Curved buckles are stitched to the flap and move with its depth.
  for (const [x,y] of [[1246,734],[1293,746]]) {
    const corners=[[0,0],[11,1],[5,11],[-6,10]];
    const rim=corners.map(([u,v])=>panel(x+u,y+v,1.5));
    for (let i=0;i<4;i++) tube(rim[i],rim[(i+1)%4],.83,buckle,8);
    tube(panel(x+2,y+3,2),panel(x,y+10,2),.64,buckle,8);
  }
}

export const packShader = `
vec3 pack() {
  vec3 sky=vec3(.48,.67,.92);
  if (kind!=${canvas}.) {
    vec3 n=normalize(facing);
    float top=max(0.,-n.y);
    float left=max(0.,-n.x);
    if (kind==${leather}.) return vec3(.075,.049,.035)+sky*.21*top+.19*tungsten*left;
    return vec3(.17,.105,.058)+.38*top*sky+.34*left*tungsten;
  }
  vec3 texel=atlas(st);
  vec3 mean=textureLod(ridge,vec2(st.x,gate.y-st.y)/gate,1.45).rgb;
  vec3 grain=clamp(texel-mean,-.063,.062);
  // Keep the relief of the stitching, with a cool return from the sky
  // and light grazing the buckles on the side facing the lantern.
  vec3 n=normalize(cross(dFdy(local),dFdx(local)));
  if (n.z<0.) n=-n;
  float worn=texture(basalt,st*.007).g;
  vec3 dusk=mix(texel+.63*grain,vec3(dot(texel,vec3(.25,.6,.15))),.38);
  vec3 rim=sky*(.06+.22*max(0.,-n.y))+.18*tungsten*max(0.,-n.x);
  vec3 fabric=dusk*vec3(.45,.51,.65)+tungsten*illuminance(local)*texel*4.7;
  return fabric*(.79+.65*worn)+rim*(.29+.55*worn);
}`;
