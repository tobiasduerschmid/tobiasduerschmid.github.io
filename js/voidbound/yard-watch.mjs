import { meshBuilder } from './optical-instruments.mjs';
import { uploadMesh } from './night-camera.mjs';
import { yardSpace } from './yard-space.mjs';
import { launchBlock } from './launch-uniforms.mjs';
import { filmDetail } from './film-detail.mjs';
import { crewShadow, gantryCrew } from './yard-crew.mjs';
import { deckRail } from './yard-crew-pose.mjs';

// The two inspectors stand on the near gantry. Deck, railing and people
// share one local space before the yard dolly: about a centimetre a unit.
const deck=33, frame=34, rail=35, beacon=36, worn=37;

// A painted beam. Its edges are cut back, and the bevels have lost their
// paint, so each one draws a thin line of bare metal in the light.
function beam(mesh,mid,size,kind,cut=1.1) {
  const at=(axis,sign,u,v,inset)=>{
    const p=[...mid], i=(axis+1)%3, j=(axis+2)%3;
    p[axis]+=sign*(size[axis]/2-(inset ? 0 : cut));
    p[i]+=u*(size[i]/2-(inset ? cut : 0));
    p[j]+=v*(size[j]/2-(inset ? cut : 0));
    return p;
  };
  for(let axis=0;axis<3;axis++) for(const sign of [-1,1]) {
    const n=[0,0,0];
    n[axis]=sign;
    const corner=(u,v)=>mesh.point(at(axis,sign,u,v,true),n,kind,u,v);
    mesh.quad(corner(-1,-1),corner(1,-1),corner(1,1),corner(-1,1));
  }
  for(let axis=0;axis<3;axis++) for(const u of [-1,1]) for(const v of [-1,1]) {
    // One bevel along this axis between the two faces that meet there.
    const i=(axis+1)%3, j=(axis+2)%3, n=[0,0,0];
    n[i]=u*Math.SQRT1_2; n[j]=v*Math.SQRT1_2;
    const edge=(end,onI)=>{
      const p=[...mid];
      p[axis]+=end*(size[axis]/2-cut);
      p[i]+=u*(size[i]/2-(onI ? 0 : cut));
      p[j]+=v*(size[j]/2-(onI ? cut : 0));
      return mesh.point(p,n,worn,end,0);
    };
    mesh.quad(edge(-1,true),edge(1,true),edge(1,false),edge(-1,false));
  }
}

function bolt(mesh,[x,y,z]) {
  mesh.tube([x,y,z-.5],[x,y,z+.6],2.6,frame,12);
  mesh.tube([x,y,z],[x,y,z+2.1],1.8,worn,6);
}

function lookout() {
  const mesh=meshBuilder();
  beam(mesh,[463,10,5],[1073,20,133],deck,1.6);
  for(let j=0;j<13;j++){
    const x=-69+j*87;
    beam(mesh,[x,43,63],[18,98,16],frame);
    for(const y of [3.5,82.5])for(const dx of [-4.6,4.6])bolt(mesh,[x+dx,y,71]);
    mesh.box([x+43,12,73],[76,12,4],frame);
    mesh.box([x+43,12,76],[33,5.6,2],beacon);
    mesh.tube([x,21,55],[x+86,91,55],6,frame,10);
    mesh.tube([x,91,55],[x+86,21,55],6,frame,10);
    beam(mesh,[x+42,92,56],[90,9,19],frame);
    if(j%4===2){
      beam(mesh,[x,525,48],[33,875,36],frame,1.6);
      for(const dx of [-142,142])mesh.tube([x,308,48],[x+dx,93,48],10,frame,10);
      for(const y of [135,283,396,512]) {
        beam(mesh,[x,y,48],[42,14,44],frame,1.6);
        for(const dx of [-14.5,-5,5,14.5])bolt(mesh,[x+dx,y,70]);
      }
    }
    mesh.tube([x,-89,deckRail.z],[x,0,deckRail.z],2.6,frame,12);
    mesh.tube([x,-5,deckRail.z],[x,0,deckRail.z],5.2,frame,12);
  }
  for(const y of [deckRail.y,-51]) {
    mesh.tube([-70,y,deckRail.z],[998,y,deckRail.z],deckRail.radius,rail,16);
    mesh.tube([-70,y,deckRail.z],[-70,y,64],deckRail.radius,rail,16);
  }
  mesh.tube([-70,deckRail.y,64],[-70,0,64],2.6,frame,14);
  return mesh.finish();
}

// This platform is much nearer than the first crane. Use a separate
// near clip plane while retaining the same lens and camera position.
const gantry=`
${yardSpace}
vec4 gantryClip(vec3 p, float time) {
  float scale=.187;
  vec3 stage=vec3(74.,17.36,dockFocal)+scale*vec3(440.,109.,-dockFocal);
  vec3 rel=stage+scale*.69*p-stationEye(time);
  float w=-rel.z/dockFocal;
  return shiftLens(vec4(rel.xy/vec2(836.,-470.5),w-.19,w));
}`;

const light=`
// Towards the sun, low behind the far end of the yard.
const vec3 gantrySun=normalize(vec3(-.71,-.34,-.61));
// The camera stands behind the platform, up to its left.
vec3 gantryEye() { return vec3(-640.,-160.,2140.); }
${launchBlock}
// Her jets are far across the yard. They draw a cold edge that fades as she
// climbs away.
vec3 liftGlow(vec3 n) {
  float far = 1.+.004*(takeoff.climb+takeoff.gain);
  return vec3(.13,.2,.31)*takeoff.jets*max(0.,dot(n,normalize(vec3(-.55,-.22,-.8))))/(far*far);
}`;

const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 surface;
uniform float time;
out vec3 facing;
out vec3 local;
out vec2 face;
flat out float kind;
${gantry}
void main() {
  facing=normal;
  local=position;
  kind=surface.x;
  face=surface.yz;
  gl_Position=gantryClip(position,time);
}`;

const fragment=`#version 300 es
precision highp float;
in vec3 facing;
in vec3 local;
in vec2 face;
flat in float kind;
uniform sampler2D basalt;
out vec4 color;
${light}
${crewShadow}
${filmDetail}
// The deck stands between the sun and most of its own steelwork.
float underDeck(vec3 p) {
  if(p.y<19.) return 1.;
  float t=(p.y-19.)/.34;
  vec2 hit=(p+gantrySun*t).xz;
  float soft=2.+.03*t;
  float inside=smoothstep(-74.-soft,-74.+soft,hit.x)*smoothstep(-61.-soft,-61.+soft,hit.y)*(1.-smoothstep(71.-soft,71.+soft,hit.y));
  return 1.-inside;
}
void main() {
  vec3 n=normalize(facing);
  vec3 view=normalize(gantryEye()-local);
  // Grey-green yard paint, sprayed on in the dust and never washed. One stone
  // texture gives the grain, the faded patches and what ran down the steel.
  vec2 q=local.xy+local.z*vec2(.61,.37);
  vec3 fine=texture(basalt,q*.0023).rgb;
  float grit=fine.g, faded=smoothstep(.2,.46,texture(basalt,q*vec2(.00043,.00061)+.37,2.).g);
  float ran=smoothstep(.24,.48,texture(basalt,vec2(q.x*.0051,q.y*.00037)+.11,1.).g);
  // Tools and boots knock the edges first. Only the faces of a beam reach
  // from -1 to 1, so a tube keeps its paint.
  vec2 rim=smoothstep(vec2(.55),vec2(1.),abs(face));
  float edge=max(abs(n.x),max(abs(n.y),abs(n.z)))>.999 ? max(rim.x,rim.y) : 0.;
  float limit=.78-.24*edge, soft=.02+fwidth(grit);
  float chipped=smoothstep(limit-soft,limit+soft,grit);
  vec3 base=vec3(.33,.37,.38)*(.92+.16*faded);
  float gloss=.3, tight=20.;
  if(kind==33.) { base=vec3(.27,.285,.3)*(.82+.24*faded); gloss=.18; }
  if(kind==35.) { base=vec3(.72,.42,.07)*(.85+.2*faded); gloss=.5; tight=34.; }
  base*=(.9+.34*grit)*mix(vec3(1.),vec3(.86,.8,.74),.45*ran);
  base=mix(base,mix(vec3(.21,.125,.08),vec3(.42,.42,.41),smoothstep(limit,limit+.12,grit)),.85*chipped);
  gloss*=1.35-.6*ran-.5*faded;
  // Moon dust lies on every ledge and clings to the feet.
  float dust=smoothstep(.5,1.,-n.y)*.55+.5*smoothstep(330.,900.,local.y+260.*(grit-.35));
  base=mix(base,vec3(.31,.3,.29)*(.7+.9*grit),dust);
  if(kind==37.) { base=vec3(.6,.61,.62)*(.3+1.1*grit)*(1.-.4*ran); gloss=.75-.4*ran; tight=12.; }
  // The grain stands up from the steel and catches the low sun.
  n=normalize(n+.14*vec3(dFdx(grit),dFdy(grit),0.)/max(.25,length(fwidth(q))));
  float open=underDeck(local);
  if(local.y<24.) open*=crewLight(local+n*.4,gantrySun);
  float direct=max(0.,dot(n,gantrySun))*open;
  float earth=max(0.,.3+.7*dot(n,normalize(vec3(.21,-.62,.75))));
  float yard=max(0.,dot(n,normalize(vec3(-.52,.18,-.83))));
  float contact=local.y<4. ? crewContact(local+vec3(0.,-6.,0.)) : 1.;
  vec3 rgb=base*(vec3(2.05,1.5,.94)*direct+contact*(vec3(.105,.15,.215)*earth+vec3(.3,.165,.075)*yard+liftGlow(n)+.018));
  rgb+=gloss*vec3(1.,.76,.46)*pow(max(0.,dot(n,normalize(gantrySun+view))),tight)*open;
  rgb+=gloss*.12*vec3(.55,.76,1.)*pow(max(0.,dot(n,normalize(normalize(vec3(.21,-.62,.75))+view))),tight);
#ifdef FILM_DETAIL
  if (filmDetail()>0.) {
    // Watch lights set in the lip of the deck pick out the bolts and the
    // nearest braces. The chipped handrail catches the low gold sun.
    float span=abs(mod(local.x+69.5,87.)-43.5);
    vec3 offset=vec3(max(0.,span-14.),12.-local.y,67.-local.z);
    float led=1./(1.+dot(offset,offset)*.002);
    float fresnel=pow(1.-clamp(dot(n,view),0.,1.),3.);
    rgb+=vec3(.19,.48,.59)*led*(base+.13*gloss);
    rgb+=vec3(1.,.612,.24)*gloss*open*(edge+.6*fresnel)*(.08+.55*direct);
    rgb+=vec3(.35,.15,.05)*yard*base*contact*takeoff.dockLamps;
  }
#endif
  if(kind==36.){
    // A strip behind frosted glass: bright in the middle, soft at its rim.
    float along=abs(mod(local.x+69.5,87.)-43.5);
    rgb=mix(rgb,vec3(.26,.8,.84),(1.-smoothstep(.4,2.7,abs(local.y-12.)))*(1.-smoothstep(12.,16.,along)));
  }
  color=vec4(rgb,1.);
}`;

export function inspectionDeck(gl,compile) {
  const pass=compile(gl,fragment,vertex);
  const mesh=lookout(), vao=uploadMesh(gl,mesh);
  const count=mesh.indices.length;
  const crew=gantryCrew(gl,compile,{gantry,light});
  // The camera runs on the clock of the scene, the people on the voice.
  return (seconds,voiceTime,bind)=>{
    crew.pose(voiceTime);
    gl.useProgram(pass.program);
    gl.uniform1f(pass.uniforms.time,seconds);
    crew.shade(pass.program);
    bind('basalt',1,pass.uniforms.basalt);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.bindVertexArray(vao);
    gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,0);
    crew.draw(seconds,bind);
    gl.disable(gl.DEPTH_TEST);
  };
}
