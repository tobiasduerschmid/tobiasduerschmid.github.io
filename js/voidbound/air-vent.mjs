import { soundCaptions } from './foley.mjs';
import { meshBuilder } from './optical-instruments.mjs';
import { uploadMesh } from './night-camera.mjs';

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

const tau=2*Math.PI;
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
  ring(1,-114,322,-114,dark);
  ring(295,-107,296,33,dark);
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
  ring(485,6,2300,6,dark);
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
  tube([0,0,46],[0,0,65],64,dark,80,59);
  ring(49,66,56,66,steel);
  ring(32,66,39,66,light);
  for(let i=0;i<3;i++) {
    const a=i*tau/3;
    const p=[10*Math.cos(a),10*Math.sin(a)];
    tube([...p,67],[p[0]+9*Math.sin(a),p[1]-9*Math.cos(a),67],4,steel,10);
  }
  // Flexible flow indicator with a spring return, riveted to the rim.
  box([-317,44,81],[59,66,21],dark);
  box([-316,44,94],[43,52,7],gold);
  for(const y of [30,58])tube([-316,y,97],[-316,y,102],6,steel,8);
  for(let j=0;j<=56;j++) {
    for(const side of [-1,1]) {
      const u=point([-303,44,91],[0,0,1],tab,j/56,side);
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
uniform float amount;
out vec3 facing;
out vec3 local;
out vec2 st;
flat out float kind;
mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
void main() {
  kind=attrs.x;
  st=attrs.yz;
  local=position;
  vec3 n=normalize(normal), p=position;
  if(kind==23. || kind==24.) {
    p.xy=turn(phase)*p.xy;
    n.xy=turn(phase)*n.xy;
  } else if(kind==28.) {
    // Fixed arc length in both states. Air bends the strip out towards
    // the camera. The relaxed strip lies along the grille in zero g.
    float s=st.x;
    // Integrate the unit tangent so flutter cannot stretch the strip.
    float a=.12, b=0.;
    for(int i=0;i<12;i++){
      float t=s*(.5+float(i))/12.;
      a=.12+amount*(.36+.95*sin(2.*t)+.19*t*sin(23.*time-8.*t));
      b=t*amount*(.39*sin(21.*time-7.*t)-.36);
      p+=15.5*s*vec3(cos(a)*cos(b),sin(b),sin(a)*cos(b));
    }
    p+=16.*st.y*vec3(-cos(a)*sin(b),cos(b),-sin(a)*sin(b));
    n=vec3(-sin(a),0.,cos(a));
    local=p;
  }
  float move=smoothstep(-1.65,4.88,time);
  mat2 pan=turn(-.41+.26*move);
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
uniform float time;
uniform float amount;
flat in float kind;
in vec3 facing;
in vec3 local;
in vec2 st;
out vec4 color;
void main() {
  vec3 n=normalize(facing);
  vec2 p=local.xy;
  vec3 panel=texture(plate,p*.00091+.46).rgb;
  float grain=texture(alloy,p*.004).g;
  float r=length(p);
  float a=atan(p.y,p.x+.0001);
  vec3 cool=vec3(.38,.72,1.);
  vec3 warm=vec3(1.,.39,.086);
  float fail=smoothstep(-1.21,.25,time);
  vec3 led=mix(vec3(.08,.88,1.),vec3(1.5,.43,.026),fail);
  vec3 base=vec3(.088,.116,.147)+.43*panel;
  float gloss=.36;
  if(kind==21. || kind==27.) {
    base=vec3(.32,.38,.43);
    gloss=1.;
    if(kind==27.)base*=.47;
  } else if(kind==23.) {
    base=vec3(.36,.47,.56)*(.38+.55*st.y);
    base+=.22*smoothstep(.942,.96,st.y);
    base=mix(base,warm,(local.x>0. && local.y>0.?.82:.32)*smoothstep(.82,.836,st.x)*(1.-smoothstep(.906,.92,st.x)));
    base*=.54+.46*smoothstep(.0,.07,min(st.y,1.-st.y));
    gloss=.74;
  } else if(kind==24.) base*=1.4;
  else if(kind==25.) {
    base=vec3(.34,.42,.47)+.19*panel;
    if(r<404.) {
      float hazard=smoothstep(.04,.21,sin(48.*a+.078*r));
      base=mix(base,mix(vec3(.03),warm*.81,hazard),smoothstep(.62,.69,abs(cos(a))));
    }
  } else if(kind==26.) base=warm;
  else if(kind==28.) {
    base=mix(vec3(.98,.89,.75),warm,smoothstep(.0,.09,sin(st.x*21.-st.y*.9)));
    base+=.14;
  }
  float left=exp(-length(p-vec2(-319.,-273.))*.0029);
  float right=exp(-length(p-vec2(380.,-140.))*.0033);
  vec3 l=normalize(vec3(-.58,-.63,.52));
  vec3 h=normalize(vec3(.85,-.25,.36));
  vec3 lamp=cool*left*2.4*max(0.,dot(n,l))+warm*right*3.5*max(0.,dot(n,h));
  vec3 spec=cool*left*pow(max(dot(n,normalize(l+vec3(0.,0.,1.))),0.),17.);
  spec+=warm*right*pow(max(dot(n,normalize(h+vec3(0.,0.,1.))),0.),15.);
  vec3 rgb=(.34+lamp)*base+gloss*spec;
  rgb*=.72+.63*grain;
  rgb+=warm*fail*exp(-length(p-vec2(163.,-272.))*.0045)*.32;
  if(kind==22.)rgb=led;
  if(r>485.)rgb*=.51+.4*smoothstep(490.,730.,r);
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
  rgb+=led*(.19*exp(-abs(r-402.)*.042)*smoothstep(.69,.79,abs(sin(a)))+.43*exp(-r*.022));
  color=vec4(rgb,1.);
}`;

export function createVent(gl,compile) {
  const pass=compile(gl,metal,vertex);
  const mesh=outlet();
  const vao=uploadMesh(gl,mesh);
  const count=mesh.indices.length;
  return (time,bind)=>{
    const {speed,angle}=impeller(time);
    gl.useProgram(pass.program);
    gl.uniform1f(pass.uniforms.time,time);
    gl.uniform1f(pass.uniforms.amount,speed);
    gl.uniform1f(pass.uniforms.phase,angle);
    bind('alloy',0,pass.uniforms.alloy);
    bind('machinery',1,pass.uniforms.plate);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.bindVertexArray(vao);
    gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,0);
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
  };
}
