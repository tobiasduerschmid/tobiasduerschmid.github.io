import { noiseShader } from './night-noise.mjs';

// The small shapes of the weather, one square that repeats without a seam:
//   red    fields of small round clouds, the light ones as height
//   green  the same clouds lined up in streets, along x with the wind
//   blue   fibres of thin ice cloud, along x
//   alpha  the chop of the sea
// planet.mjs lays them over the large pictures of the weather, whose texels
// are far larger than a pixel in the windows of the bridge.
const formsShader = `#version 300 es
precision highp float;
precision highp int;
out vec4 color;
uniform vec2 unit;
${noiseShader}
ivec2 around(ivec2 cell,ivec2 period) { return (cell%period+period)%period; }
float push(ivec2 cell,ivec2 period,vec2 d) { return slope(around(cell,period),d); }
// Like ripple, but the same again after PERIOD.
float swell(vec2 p,ivec2 period) {
  ivec2 i=ivec2(floor(p));
  vec2 f=fract(p), u=f*f*f*(f*(f*6.-15.)+10.);
  return 1.45*mix(mix(push(i,period,f),push(i+ivec2(1,0),period,f-vec2(1.,0.)),u.x),
    mix(push(i+ivec2(0,1),period,f-vec2(0.,1.)),push(i+ivec2(1),period,f-1.),u.x),u.y);
}
float swells(vec2 at,ivec2 period,int octaves) {
  float sum=0., weight=.5;
  for (int i=0;i<octaves;i++) {
    sum+=weight*swell(at*vec2(period)+17.*float(i),period);
    period*=2;
    weight*=.55;
  }
  return sum;
}
// Domes on a jittered grid. UNEVEN is how far a dome may leave its cell.
float domes(vec2 at,ivec2 period,vec2 uneven,float seats) {
  vec2 p=at*vec2(period);
  ivec2 cell=ivec2(floor(p));
  float top=0.;
  for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) {
    ivec2 c=cell+ivec2(x,y), k=around(c,period)+period.yx*3;
    vec2 place=chance(k), kind=chance(k+7919);
    // Where the seats run out a cloud shrinks before it is gone.
    float there=clamp(6.*(seats-kind.y),0.,1.);
    if (there==0.) continue;
    vec2 d=p-vec2(c)-.5-(place-.5)*uneven;
    float size=mix(.42,.86,kind.x)*mix(.6,1.,there);
    float dome=max(0.,1.-dot(d,d)/(size*size));
    top=max(top,dome*there*(.55+.45*kind.x));
  }
  return top;
}
// Large clouds first. A smaller one stands alone or as a tower on them.
float heap(float below,float dome,float height) {
  return max(below,height*dome)+.55*height*dome*smoothstep(0.,.12,below);
}
void main() {
  vec2 at=gl_FragCoord.xy*unit;
  vec2 stir=vec2(swells(at,ivec2(9),6),swells(at+.37,ivec2(9),6));
  // Large eddies bend a cloud, small ones fray its edge.
  vec2 fray=vec2(swells(at+.19,ivec2(97),4),swells(at+.53,ivec2(97),4));
  vec2 torn=at+.007*stir+.0036*fray;
  float crowd=smoothstep(-.32,.3,swells(at,ivec2(5),5));
  float field=0., height=.62;
  ivec2 many=ivec2(23);
  for (int i=0;i<6;i++) {
    field=heap(field,domes(torn+.013*float(i),many,vec2(.9),mix(.16,.8,crowd)),height);
    many=many*2+3;
    height*=.75;
  }
  vec2 lane=at+.004*stir+.002*fray+vec2(0.,.016)*swells(at+.71,ivec2(3,2),3);
  float street=heap(0.,domes(lane,ivec2(23,34),vec2(.9,.2),.8),.6);
  street=heap(street,domes(lane+.003*stir,ivec2(61,68),vec2(.9,.5),mix(.3,.75,crowd)),.42);
  street=heap(street,domes(torn,ivec2(139),vec2(.9),.6),.33);
  street=heap(street,domes(torn,ivec2(283),vec2(.9),.6),.25);
  street=heap(street,domes(torn,ivec2(571),vec2(.9),.5),.18);
  float strand=swells(at+vec2(.06,.05)*stir,ivec2(4,29),6);
  float fibre=clamp(.5+.9*strand+.4*swells(at,ivec2(5),3),0.,1.);
  float chop=clamp(.5+.8*swells(at+.004*stir,ivec2(41,83),5),0.,1.);
  color=vec4(field,street,fibre,chop);
}`;

export function formsPlate(gl,compile,compact) {
  const texels=compact ? 1024 : 2048;
  return { name:'forms', painter:{ background:compile(gl,formsShader) }, size:[texels,texels], corner:[0,0],
    unit:[1/texels,1/texels], repeat:true };
}
