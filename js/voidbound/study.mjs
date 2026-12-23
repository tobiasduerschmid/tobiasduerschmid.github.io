import { boardView } from './desk-camera.mjs';
import { thatStar } from './telescope-flight.mjs';

export const brassPin = `
float coverage(float sdf) {
  float aa=max(fwidth(sdf)*.72,.13);
  return 1.-smoothstep(-aa,aa,sdf);
}
vec3 pin(vec3 rgb,vec2 q) {
  rgb*=.35+.65*smoothstep(4.,14.,length(q-vec2(-5.,4.)));
  vec2 v=q/7.5;
  vec3 normal=vec3(v,sqrt(max(0.,1.-dot(v,v))));
  float lambert=clamp(dot(normal,vec3(.68,-.4,.60)),0.,1.);
  vec3 brass=vec3(.28,.11,.035)+lambert*vec3(.74,.53,.24)+pow(lambert,39.);
  return mix(rgb,brass,coverage(length(q)-7.5));
}
`;

// Paper fibres follow the sheet through the camera move. Interpolate
// neighbouring fibres and fade them out below the display's sampling limit.
export const stock = `
float fibre(vec2 p) {
  vec2 q=p*1.38;
  vec2 span=fwidth(q);
  vec2 k=vec2(.06711056,.00583715);
  vec4 n=dot(floor(q),k)+vec4(0.,k,k.x+k.y);
  vec4 seed=fract(n);
  vec4 grain=fract(52.982*seed*(.73+seed));
  vec2 row=mix(grain.xz,grain.yw,fract(q.x));
  float contrast=1.-smoothstep(.7,1.65,max(span.x,span.y));
  return .062*contrast*(mix(row.x,row.y,fract(q.y))-.5);
}
`;

export const studyShot = `
flat in vec4 view;
uniform sampler2D study;
uniform sampler2D childPrint;
uniform sampler2D graduation;
uniform sampler2D clouds;
uniform sampler2D telescopePrint;
${boardView}
${brassPin}
${stock}
const vec2 imageSize=printScale*gate;
${thatStar}
// A five-tap cubic reconstruction keeps the fine brass and wood edges
// continuous when the camera is closer than one source pixel per pixel.
vec3 room(vec2 p) {
  vec2 uv=at(p);
  vec2 size=vec2(textureSize(study,0));
  vec2 sampleAt=uv*size-.5;
  vec2 f=fract(sampleAt);
  vec2 base=floor(sampleAt)+.5;
  vec2 left=-.5*f*(1.-f)*(1.-f), right=-.5*f*f*(1.-f);
  vec2 centre=(base+f*(.5+f*(2.-1.5*f))/(1.-left-right))/size;
  vec2 lo=(base-1.)/size, hi=(base+2.)/size;
  vec3 baseColor=texture(study,uv).rgb;
  float magnified=1.-smoothstep(.6,1.,max(fwidth(p.x),fwidth(p.y)));
  if(magnified>0.) {
    vec3 c=textureLod(study,centre,0.).rgb;
    vec3 value=c+left.x*(textureLod(study,vec2(lo.x,centre.y),0.).rgb-c)
                +right.x*(textureLod(study,vec2(hi.x,centre.y),0.).rgb-c)
                +left.y*(textureLod(study,vec2(centre.x,lo.y),0.).rgb-c)
                +right.y*(textureLod(study,vec2(centre.x,hi.y),0.).rgb-c);
    baseColor+=magnified*clamp(value-baseColor,-.045,.045);
  }
  float cork=smoothstep(377.,459.,p.x)*(1.-smoothstep(1280.,1374.,p.x))*(1.-smoothstep(578.,634.,p.y));
  return baseColor*(1.+1.85*cork*fibre(p));
}

float rect(vec2 q,vec2 halfSize) {
  vec2 d=abs(q)-halfSize;
  return length(max(d,0.))+min(0.,max(d.x,d.y));
}
vec3 shadow(vec3 rgb,vec2 p,vec2 size) {
  float penumbra=rect(p-vec2(-8.,9.),size);
  float contact=rect(p-vec2(-1.,3.),size);
  return rgb*(.59+.41*smoothstep(-9.,13.,penumbra))*(.46+.54*smoothstep(-2.,4.,contact));
}
vec3 paper(vec3 rgb,vec2 p,vec2 centre,float angle,float width,vec4 crop) {
  vec2 local=rotate(-angle)*(p-centre);
  vec2 size=.5*width*crop.zw/crop.z;
  float d=rect(local,size);
  vec2 coord=crop.xy+clamp(local/(size*2.)+.5,.005,.995)*crop.zw;
  vec3 item=ink(coord)*(1.+fibre(coord));
  float curl=smoothstep(.66,1.,abs(local.x)/size.x);
  item*=1.+.074*curl*sin(.05*local.y);
  rgb=mix(shadow(rgb,local,size),item,coverage(d));
  return pin(rgb,local-vec2(0.,6.-size.y));
}
// Both prints are pinned to the board from the first frame.
vec3 keepsakes(vec3 rgb,vec2 p) {
  vec2 origin=vec2(274.,436.);
  vec2 q=rotate(.122)*(p-origin);
  vec2 size=vec2(125.,114.);
  vec2 box=vec2(116.,91.);
  vec2 image=q+vec2(0.,17.);
  vec2 source=vec2(.584,.5)-image/vec2(325.,183.);
  vec3 child=texture(childPrint,source).rgb;
  child=mix(child,vec3(.95,.67,.42),.092)+vec3(.035,.028,.028);
  vec2 label=vec2(1262.,1432.)+q*1.897;
  vec3 stock=mix(vec3(.99,.955,.894),ink(label),smoothstep(70.,76.,q.y));
  vec3 card=mix(stock,child,coverage(rect(image,box)));
  rgb=mix(shadow(rgb,q,size),card*(1.+fibre(q)),coverage(rect(q,size)));
  rgb=pin(rgb,q-vec2(0.,-105.));
  vec2 portrait=rotate(-.104)*(p-vec2(728.,437.));
  vec2 extent=vec2(124.,152.);
  vec2 uv=vec2(.5)+portrait/vec2(224.,-280.);
  vec3 photo=texture(graduation,uv).rgb;
  float gloss=.14*exp(-abs(uv.x+.62*uv.y-1.10)*8.);
  photo=photo*vec3(.93,1.01,1.08)+vec3(.016,.012,.013)+gloss;
  vec3 mount=mix(vec3(.97,.93,.86),photo,coverage(rect(portrait,extent-12.)));
  vec3 adult=mix(shadow(rgb,portrait,extent),mount*(1.+fibre(portrait)),coverage(rect(portrait,extent)));
  return pin(adult,portrait-vec2(-41.,-144.));
}
vec3 photograph(vec3 rgb,vec2 p) {
  vec2 q=rotate(-roll)*(p-target);
  vec2 mount=imageSize*.5+vec2(13.);
  rgb=mix(shadow(rgb,q,mount),vec3(1.,.968,.898),coverage(rect(q,mount)));
  vec2 sampleUV=vec2(.5)+q/vec2(imageSize.x,-imageSize.y);
  vec3 shot=withStar(texture(telescopePrint,sampleUV).rgb,(q-starAt*printScale)/view.z);
  rgb=mix(rgb,onPaper(shot,sampleUV),coverage(rect(q,.5*imageSize)));
  return pin(rgb,q-vec2(0.,7.-mount.y));
}
vec3 desk(vec2 p) {
  vec3 rgb=room(p);
  vec2 cup=(p-vec2(483.,613.))/vec2(47.,89.);
  float steam=texture(clouds,p*.012+vec2(.016,.24)*story).r;
  rgb+=.20*steam*exp(-1.61*dot(cup,cup))*smoothstep(695.,765.,1300.-p.y);
  vec3 board=paper(rgb,p,vec2(503.,446.),-.066,197.,vec4(1500.,1216.,548.,432.));
  return keepsakes(board,p);
}
float mote(vec2 p,float size) {
  vec2 field=(p+vec2(17.,26.)*story)/size;
  vec2 id=floor(field);
  vec2 d=fract(field)-.5+.32*sin(vec2(23.,92.)*hash(id)+story*.52);
  return exp(-dot(d,d)*3100.)*hash(id+281.);
}
void main() {
  vec2 p=view.xy+rotate(view.w)*(pixel()-gate*.5)*view.z;
  vec3 board=vec3(0.);
  // The photograph hides the wall behind it. Leave a margin, so that no
  // pixel at the edge takes its neighbours' texture scale from this branch.
  if(rect(rotate(-roll)*(p-target),.5*imageSize-6.)>0.) board=desk(p);
  board=photograph(board,p);
  float lamp=lampAt(p);
  float dust=mote(p,88.)+.29*mote(p*1.29,184.);
  board=board*warmth(lamp)+vec3(.98,.72,.36)*dust*lamp*.39*(1.-smoothstep(.85,1.1,grown));
  color=vec4(board,1.);
}`;
