import { soundCaptions } from './foley.mjs';
import { openingAudio } from './opening-cues.mjs';
import { meshBuilder } from './optical-instruments.mjs';
import { railCut } from './rail-cut.mjs';
import { uploadMesh } from './night-camera.mjs';
import { filmDetail } from './film-detail.mjs';
import { ventMetal } from './vent-metal.mjs';
import { across, clasp, stripPoints, ventStrip } from './vent-strip.mjs';

// The foley, the rotor and the change in back pressure share a clock.
// A smooth braking curve, integrated to rest. Seeking, pausing or
// dropping a frame cannot move a stopped fan or reverse the blades.
const [[start,stop]] = soundCaptions.charter;
export function impeller(time) {
  const duration = stop-start;
  const left = Math.min(1,Math.max(0,(stop-time)/duration));
  const speed = left*(.55+.45*left);
  const remaining = Math.max(0,start-time) + duration*(.275*left**2+.15*left**3);
  return { speed, angle:-2*Math.PI*1.58*remaining };
}

// After the repair Mara cuts one of the two rails. The fan stumbles, the other rail
// takes over, and it runs on.
const stumble = .42, deepest = .6; // how much speed it loses, and after how many seconds
export function runsOn(time) {
  const since = Math.max(0,time-railCut)/deepest, fading = Math.exp(1-since);
  const missed = deepest*(Math.E-fading*(1+since));
  return { speed:1-stumble*since*fading, angle:2*Math.PI*1.58*(time-stumble*missed) };
}

// Who reads the shot without its recording sees the fan as Mara's call leaves it.
export const afterCall = openingAudio.charter.duration;

const tau=2*Math.PI;
const hub=18, duct=19, wall=29;
const dark=20, steel=21, light=22, blade=23, rotor=24, paint=25, gold=26, grille=27, tab=28;
function outlet() {
  const mesh=meshBuilder();
  const {point,quad,tube,box}=mesh;
  // Lathe a single profile. Z points out of the duct towards the lens.
  function ring(r0,z0,r1,z1,kind) {
    const h=Math.hypot(r1-r0,z1-z0);
    for(let i=0;i<=144;i++) {
      const c=Math.cos(i*tau/144),s=Math.sin(i*tau/144);
      const n=[(z0-z1)*c/h,(z0-z1)*s/h,(r1-r0)/h];
      const a=point([r0*c,r0*s,z0],n,kind,i/144,0);
      point([r1*c,r1*s,z1],n,kind,i/144,1);
      if(i)quad(a-2,a-1,a+1,a);
    }
  }
  // The shaft is longer than it is wide. Its ribs shrink with distance,
  // so the opening reads as a duct and the far end is lost in the dark.
  ring(1,-900,296,-900,duct);
  ring(296,-900,296,33,duct);
  for(let z=-88;z>-900;z-=96) {
    ring(278,z-15,278,z,duct);
    ring(278,z,296,z,duct);
  }
  // Motor housing behind the rotor, held by struts out of its wake.
  tube([0,0,-430],[0,0,-96],52,duct,48,76);
  for(let i=0;i<5;i++) {
    const a=tau*(i+.3)/5;
    tube([50*Math.cos(a),50*Math.sin(a),-230],[294*Math.cos(a),294*Math.sin(a),-230],11,duct,14);
  }
  ring(296,33,304,49,steel);
  ring(304,49,322,49,dark);
  ring(322,49,329,55,steel);
  ring(329,55,384,55,paint);
  ring(384,55,393,42,steel);
  ring(393,42,410,42,dark);
  ring(410,42,415,49,steel);
  ring(415,49,425,49,steel);
  ring(425,49,439,29,dark);
  ring(439,29,465,6,paint);
  ring(465,6,485,6,steel);
  ring(485,6,2300,6,wall);
  // Recessed banks of pressure slots flanking the circular diffuser.
  for (const sign of [-1,1]) {
    const x=sign*629;
    box([x,0,13],[228,990,8],steel);
    box([x,0,21],[213,980,9],dark);
    for(let i=-10;i<=10;i++){
      const y=i*44;
      box([x,y,32],[179,30,23],dark);
      box([x,y-10,43],[178,5,8],steel);
      box([x,y-3,49],[178,11,6],grille);
    }
    for(const y of [-471,471])for(const dx of [-91,91])tube([x+dx,y,26],[x+dx,y,37],10,steel,6);
  }
  for(let i=0;i<16;i++){
    const a=tau*(i+.5)/16;
    const at=(r,z)=>[r*Math.cos(a),r*Math.sin(a),z];
    tube(at(361,55),at(361,58),17,dark,28);
    tube(at(361,58),at(361,65),12,steel,6,11);
    tube(at(361,65),at(361,66),5,dark,6);
    tube(at(309,46),at(310,60),10,steel,20,8);

    if(i%2)tube(at(55,58),at(311,56),6,grille,12);
  }
  for(let r=102;r<298;r+=46) {
    ring(r-4,57,r-2,62,steel);
    ring(r-2,62,r+2,62,grille);
    ring(r+2,62,r+4,57,dark);
  }
  // Radial pitch and twist are authored in the rotor's frame. Keep the
  // fast edges away from the safety cage even at maximum blade height.
  for(let i=0;i<7;i++) {
    const bladePoint=(s,t)=>{
      const r=64+s*223;
      const a=tau*i/7+.42*s*s-.11*s+(.77-.25*s)*(t-.5);
      return [r*Math.cos(a),r*Math.sin(a),-34+(t-.5)*(72-24*s)+18*Math.sin(t*Math.PI)];
    };
    for(let j=0;j<=32;j++) for(let k=0;k<=18;k++) {
      const s=j/32,t=k/18;
      const p=bladePoint(s,t);
      const delta=(u,v)=>bladePoint(s+u,t+v).map((x,i)=>x-p[i]);
      const [a,b,c]=delta(.001,0),[x,y,z]=delta(0,.001);
      const n=[b*z-c*y,c*x-a*z,a*y-b*x];
      const u=point(p,n,blade,s,t);
      if(j && k)quad(u-20,u-1,u,u-19);
    }
  }
  tube([0,0,-90],[0,0,20],85,rotor,72,73);
  tube([0,0,20],[0,0,23],73,steel,72,68);
  tube([0,0,23],[0,0,36],68,rotor,72,50);
  tube([0,0,46],[0,0,65],64,hub,80,59);
  ring(49,66,56,66,steel);
  ring(32,66,39,66,light);
  for(let i=0;i<3;i++) {
    const a=i*tau/3;
    const p=[10*Math.cos(a),10*Math.sin(a)];
    tube([...p,67],[p[0]+9*Math.sin(a),p[1]-9*Math.cos(a),67],4,steel,10);
  }
  // Flow indicator: a clasp riveted to the rim, and a strip of tape.
  const [x,y]=[clasp[0],clasp[1]-30];
  box([x,y,81],[66,59,21],dark);
  box([x,y,94],[52,43,7],gold);
  for(const dx of [-14,14])tube([x+dx,y,97],[x+dx,y,102],6,steel,8);
  for(let j=0;j<=56;j++) {
    for(const side of [-1,1]) {
      const u=point(clasp,[0,0,1],tab,j/56,side);
      if(j&&side===1)quad(u-3,u-2,u,u-1);
    }
  }
  return mesh.finish();
}

const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 attrs;
uniform float time;
uniform float phase;
uniform vec3 tape[${stripPoints}];
out vec3 facing;
out vec3 local;
out vec2 st;
flat out float kind;
#ifdef FILM_DETAIL
out vec3 mounted;
out vec3 cabinetNormal;
out vec3 toEye;
#endif
mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
// Beyond its ends the tape goes straight on.
vec3 onTape(float i) {
  if(i<0.) return 2.*tape[0]-tape[1];
  const int last=${stripPoints-1};
  return i>float(last) ? 2.*tape[last]-tape[last-1] : tape[int(i)];
}
void main() {
  kind=attrs.x;
  st=attrs.yz;
  local=position;
  vec3 n=normalize(normal), p=position;
  if(kind==23. || kind==24.) {
    p.xy=turn(phase)*p.xy;
    n.xy=turn(phase)*n.xy;
  } else if(kind==28.) {
    // A smooth curve through the points of the tape.
    float s=st.x*${stripPoints-1}., i=min(floor(s),${stripPoints-2}.), f=s-i;
    vec3 a=onTape(i-1.), b=onTape(i), c=onTape(i+1.), d=onTape(i+2.);
    p=b+.5*f*(c-a+f*(2.*a-5.*b+4.*c-d+f*(3.*(b-c)+d-a)));
    vec3 along=normalize(.5*(c-a)+f*(2.*a-5.*b+4.*c-d+1.5*f*(3.*(b-c)+d-a)));
    const vec3 across=vec3(${across.map(v => v.toFixed(3)).join(',')});
    p+=16.*st.y*across;
    n=normalize(cross(across,along));
    local=p;
  }
  float move=smoothstep(-1.65,4.88,time);
  mat2 pan=turn(-.41+.26*move);
#ifdef FILM_DETAIL
  mounted=p;
  cabinetNormal=n;
  toEye=vec3(0.,0.,(1.2-.24*move)*1600.);
  toEye.xz=toEye.xz*pan;
  toEye-=p;
#endif
  p.xz=pan*p.xz;
  n.xz=pan*n.xz;
  facing=n;
  float w=1.2-.24*move-p.z/1600.;
  vec2 screen=p.xy+vec2(736.-80.*move,396.-40.*move)*w;
  gl_Position=vec4(screen/vec2(836.,-470.5)+vec2(-w,w),w-1.,w);
}`;

const metal=`#version 300 es
precision highp float;
uniform sampler2D alloy;
uniform sampler2D plate;
uniform vec2 failing; // from when to when the lamps change to amber
uniform float time;
flat in float kind;
in vec3 facing;
in vec3 local;
in vec2 st;
out vec4 color;
${filmDetail}
${ventMetal}
// Fine tool marks along one direction. They average out before they get
// narrower than a pixel, so the moving camera cannot make them crawl.
float marks(float x) {
  float width=fwidth(x), i=floor(x), f=fract(x);
  vec2 h=fract(sin(vec2(i,i+1.)*12.9898)*43758.5453);
  return mix(.5,mix(h.x,h.y,f*f*(3.-2.*f)),1.-smoothstep(.35,.8,width));
}
void main() {
  vec3 n=normalize(facing);
  vec2 p=local.xy;
  float r=length(p);
  float a=atan(p.y,p.x+.0001);
  vec3 cool=vec3(.38,.72,1.);
  vec3 warm=vec3(1.,.39,.086);
  float fail=smoothstep(failing.x,failing.y,time);
  vec3 led=mix(vec3(.08,.88,1.),vec3(1.5,.43,.026),fail);
  // Parts turned on a lathe carry rings around the axis, the blades are
  // brushed along their length. A picture projected over all of them
  // would run on from one depth to the next and make them look like glass.
  float brush=kind==23. ? .25+.5*marks(st.y*64.) : .62*marks(r*.52)+.38*marks(r*.13);
  if(kind==26. || kind==28. || r>486.)brush=.5;
  vec3 base=vec3(.17,.2,.23);
  float gloss=.36, turned=0.;
  if(kind==29.) {
    // The pipework belongs to the bulkhead. Every other part is solid metal.
    base=vec3(.088,.116,.147)+.43*texture(plate,p*.00091+.46).rgb;
  } else if(kind==21. || kind==27.) {
    base=vec3(.32,.38,.43);
    gloss=1.;
    if(kind==27.)base*=.47;
  } else if(kind==23.) {
    base=vec3(.36,.47,.56)*(.38+.55*st.y);
    base+=.22*smoothstep(.942,.96,st.y);
    base=mix(base,warm,(local.x>0. && local.y>0.?.82:.32)*smoothstep(.82,.836,st.x)*(1.-smoothstep(.906,.92,st.x)));
    base*=.54+.46*smoothstep(.0,.07,min(st.y,1.-st.y));
    gloss=.74;
  } else if(kind==24. || kind==18.) {
    base=vec3(.27,.31,.34)*(.78+.44*brush);
    turned=.9;
  }
  else if(kind==25.) {
    base=vec3(.4,.46,.5)*(.8+.4*brush);
    turned=1.;
    if(r<404.) {
      float hazard=smoothstep(.04,.21,sin(48.*a+.078*r));
      base=mix(base,mix(vec3(.03),warm*.81,hazard),smoothstep(.62,.69,abs(cos(a))));
      turned=.25;
    }
  } else if(kind==26.) base=warm;
  else if(kind==28.) {
    base=mix(vec3(.98,.89,.75),warm,smoothstep(.0,.09,sin(st.x*21.-st.y*.9)));
    base+=.14;
  }
#ifdef FILM_DETAIL
  if (filmDetail()>0.) {
    color=vec4(finishedVent(base,brush,gloss,turned,led,fail),1.);
    return;
  }
#endif
  float left=exp(-length(p-vec2(-319.,-273.))*.0029);
  float right=exp(-length(p-vec2(380.,-140.))*.0033);
  vec3 l=normalize(vec3(-.58,-.63,.52));
  vec3 h=normalize(vec3(.85,-.25,.36));
  vec3 lamp=cool*left*2.4*max(0.,dot(n,l))+warm*right*3.5*max(0.,dot(n,h));
  vec3 spec=cool*left*pow(max(dot(n,normalize(l+vec3(0.,0.,1.))),0.),17.);
  spec+=warm*right*pow(max(dot(n,normalize(h+vec3(0.,0.,1.))),0.),15.);
  if(turned>0.) {
    // Turned metal reflects a lamp as two bright fans across the grooves.
    vec3 groove=vec3(-sin(a),cos(a),0.);
    float fan=pow(1.-pow(dot(groove,normalize(l+vec3(0.,0.,1.))),2.),24.);
    float far=pow(1.-pow(dot(groove,normalize(h+vec3(0.,0.,1.))),2.),24.);
    spec+=turned*max(0.,n.z)*(.55+.45*brush)*(cool*left*fan+warm*right*far)*.55;
  }
  vec3 rgb=(.34+lamp)*base+gloss*spec;
  rgb*=kind==29. ? .72+.63*texture(alloy,p*.004).g : .9+.2*brush;
  rgb+=warm*fail*exp(-length(p-vec2(163.,-272.))*.0045)*.32;
  if(kind==19.) {
    // Only the mouth of the shaft sees the cabinet lamps. The ribs catch
    // what is left of them, one after the other.
    float lip=smoothstep(279.,290.,r)*max(0.,n.z);
    rgb=(rgb*1.2+(cool*left*.75+warm*right*.55)*(max(0.,n.z)*(1.-lip*.6)+.13))*exp(min(0.,local.z)*.0052);
  }
  if(kind==22.)rgb=led;
  if(r>485.)rgb*=.56+.58*smoothstep(490.,860.,r);
  if(kind==23.) {
    // The bars occlude the cabinet lights on the rotor plane.
    float shadow=abs(sin((r-110.+local.z*.17)*.0683));
    rgb*=.66+.34*smoothstep(.05,.7,shadow);
    rgb+=.12*cool*(1.-st.x);
  }
  if(kind==20. && r>=393. && r<=411.) {
    float segment=smoothstep(.17,.3,abs(cos(a*48.)));
    rgb+=led*segment*smoothstep(.72,.76,abs(sin(a)))*smoothstep(.25,.4,st.y)*(1.-smoothstep(.61,.76,st.y));
  }
  rgb+=led*(.19*exp(-abs(r-402.)*.042)*smoothstep(.69,.79,abs(sin(a)))+.43*exp(-r*.022)*(kind==19. ? 0. : kind==18. ? .32 : 1.));
  color=vec4(rgb,1.);
}`;

// One cannot see fresh air, but the fine dust in it, where the two lamps strike it. The running fan carries it out of the duct towards us, turning a little with the
// blades. It goes exactly as far as the air does, so it falters with the fan.
const motes = 460;
const dustVertex = `#version 300 es
precision highp float;
uniform float time, air, wide;
out vec3 light;
out float soft;
mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
float chance(float n) { return fract(sin(n*12.9898)*43758.5453); }
void main() {
  float own=float(gl_VertexID), lasts=2.6+2.2*chance(own+.3), gone=air/lasts+chance(own+7.1), u=fract(gone), next=own+61.7*floor(gone);
  // It leaves the duct between the blades and spreads, each speck with a small way of its own.
  float a=6.2831853*chance(next+1.7)+1.2*(1.-exp(-2.*u))+.25*u*sin(3.*air+own), r=mix(55.,285.,sqrt(chance(next+3.9)))*(1.+1.9*u*u)+18.*u*sin(1.7*air+own*2.);
  vec3 p=vec3(r*cos(a),r*sin(a)-26.*u*u,mix(-120.,820.,u*(.55+.45*u)));
  float left=exp(-length(p.xy-vec2(-319.,-273.))*.0029), right=exp(-length(p.xy-vec2(380.,-140.))*.0033);
  float move=smoothstep(-1.65,4.88,time);
  p.xz=turn(-.41+.26*move)*p.xz;
  float w=1.2-.24*move-p.z/1600.;
  vec2 screen=p.xy+vec2(736.-80.*move,396.-40.*move)*w;
  gl_Position=vec4(screen/vec2(836.,-470.5)+vec2(-w,w),w-1.,w);
  // What is near to us is out of focus: larger and fainter.
  float blurred=smoothstep(.82,.48,w), size=(2.1+2.*chance(own+5.3))/w*(1.+3.4*blurred);
  gl_PointSize=max(2.,size*wide/1600.);
  soft=mix(.25,1.,blurred);
  float shows=smoothstep(0.,.10,u)*smoothstep(1.,.72,u)*(.35+.65*chance(own+2.2))/(1.+5.*blurred);
  light=(vec3(.38,.72,1.)*left*2.3+vec3(1.,.47,.15)*right*4.2+vec3(.13,.11,.10))*shows;
}`;
const dust = `#version 300 es
precision highp float;
in vec3 light;
in float soft;
out vec4 color;
void main() {
  float d=2.*length(gl_PointCoord-.5);
  color=vec4(light*mix(exp(-3.2*d*d),smoothstep(1.,.62,d),soft)*step(d,1.),0.);
}`;

// The lamps change to amber while the fan fails. After the repair Mara cuts the rail, and they
// change right then.
const fanLamps = [-1.21, .25], railLamps = [railCut, railCut+.4];
export function createVent(gl,compile) {
  const pass=compile(gl,metal,vertex);
  const mesh=outlet();
  const vao=uploadMesh(gl,mesh);
  const count=mesh.indices.length;
  const specks=compile(gl,dust,dustVertex), nothing=gl.createVertexArray(), at={};
  const place=name => at[name] ??= gl.getUniformLocation(specks.program,name);
  const strips={};
  let tape, failing;
  // REPAIRED is the shot after the repair, in which the fan runs on.
  return (time,bind,repaired=false)=>{
    const turns=repaired ? runsOn : impeller, {angle}=turns(time);
    const strip=strips[repaired] ??= ventStrip(at => turns(at).speed,repaired ? railCut+2.4 : stop);
    gl.useProgram(pass.program);
    gl.uniform1f(pass.uniforms.time,time);
    gl.uniform2fv(failing ??= gl.getUniformLocation(pass.program,'failing'),repaired ? railLamps : fanLamps);
    gl.uniform3fv(tape ??= gl.getUniformLocation(pass.program,'tape'),strip(time));
    gl.uniform1f(pass.uniforms.phase,angle);
    bind('alloy',0,pass.uniforms.alloy);
    bind('machinery',1,pass.uniforms.plate);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.bindVertexArray(vao);
    gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,0);
    if (repaired) {
      gl.useProgram(specks.program);
      gl.uniform1f(place('time'),time);
      gl.uniform1f(place('air'),angle/(2*Math.PI*1.58)+20);
      gl.uniform1f(place('wide'),gl.drawingBufferWidth);
      gl.bindVertexArray(nothing);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE,gl.ONE);
      gl.drawArrays(gl.POINTS,0,motes);
      gl.disable(gl.BLEND);
      gl.blendFunc(gl.ONE,gl.ZERO);
      gl.depthMask(true);
    }
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
  };
}
