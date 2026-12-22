import { meshBuilder } from './optical-instruments.mjs';
import { uploadMesh } from './night-camera.mjs';
import { yardSpace } from './yard-space.mjs';

// The workers stand on the near inspection gantry. Keep the
// helmets, boots and railing in one local space before the yard dolly.
const shell=30, seal=31, stripe=32, lens=33, frame=34, rail=35, beacon=36;
function observer(mesh,offset,size,lead) {
  // Rear three-quarter view. Hands and all sleeve fittings take their
  // transform from the shoulder, the pack stays with the torso.
  const pose=([x,y,z])=>[offset+size*(.78*x+.625*z),size*y,size*(.78*z-.625*x)];
  const limb=(lo,hi,r,mat,end=r)=>mesh.tube(pose(lo),pose(hi),r*size,mat,16,end*size);
  function suit(x,y,z,r,h,m,end=r) {
    mesh.tube(pose([x,y,z]),pose([x,y+h,z]),r*size,m,20,end*size);
  }
  for(const side of [-1,1]) {
    const x=side*12;
    const z=side*4;
    suit(x,-82,z,13,32,shell,11);
    suit(x,-53,z,12,12,seal,10);
    suit(x,-51,z,12,6,shell,12);
    suit(x,-43,z,10,23,shell,11);
    suit(x,-21,z,11,7,seal);
    suit(x,-16,z,11,12,shell);
    mesh.tube(pose([x,-8,z+4]),pose([x,-8,z-16]),9,seal,10);
    mesh.tube(pose([x,-9,z+4]),pose([x,-9,z-17]),8,shell,12);
  }
  suit(0,-137,0,24,44,shell,21);
  suit(0,-94,0,22,12,seal,21);
  suit(0,-84,0,22,10,shell,19);
  // Domed helmet, sun visor and neck lock.
  suit(0,-147,0,16,12,seal,20);
  suit(0,-141,0,21,4,shell);
  for (let j=-8;j<8;j++) {
    const radius=i=>19*Math.sqrt(Math.max(.001,1-i*i/64));
    suit(0,-157+2.16*j,-2,radius(j),2.16,shell,radius(j+1));
  }
  limb([0,-157,-6],[0,-159,-20],19,seal,16);
  limb([0,-159,-16],[0,-160,-25],17,lens,12);
  limb([0,-162,-22],[0,-161,-27],14,lens,8);
  for (const side of [-1,1]){
    // Materials 40 and above belong to the gesturing arm.
    const m=lead && side<0 ? 10:0;
    const shoulder=pose([side*24,-124,0]);
    const elbow=pose([side*(m?52:32),m?-109:-97,-10]);
    const glove=pose([side*(m?78:32),m?-113:-85,m?-27:-35]);
    const forearm=(from,to,r,mat,end=r)=>{
      const at=t=>elbow.map((v,i)=>v+t*(glove[i]-v));
      mesh.tube(at(from),at(to),size*r,m+mat,14,size*end);
    };
    mesh.tube(shoulder,elbow,13*size,m+shell,16,10*size);
    mesh.tube(shoulder,shoulder.map((v,i)=>v+.19*(elbow[i]-v)),13.4*size,m+stripe,16);
    forearm(-.14,.16,11,seal);
    forearm(.12,.7,10,shell,9);
    forearm(.65,.78,9.6,stripe);
    forearm(.78,.89,9,seal);
    forearm(.89,1.16,8,shell,7);
    forearm(1.14,1.22,7,seal,5);
    if(m)forearm(1.16,1.42,3,shell,2);
    mesh.tube(pose([side*16,-157,-3]),pose([side*21,-157,-3]),6,seal,14);
    mesh.tube(pose([side*20,-157,-3]),pose([side*22,-157,-3]),3,frame,14);
  }
  for (const x of [-14,14]) {
    suit(x,-135,23,8,43,shell,8);
    suit(x,-99,23,8.4,6,seal);
    suit(x,-127,23,8.4,4,stripe);
  }
  function pack(x,y,z,w,h,d,mat) {
    const origin=pose([x,y,z]);
    mesh.box(origin,[w,h,d].map(a=>size*a),mat);
  }
  pack(-1,-114,26,25,46,18,seal);
  pack(2,-114,30,25,38,17,shell);
  pack(0,-111,34,19,24,14,frame);
  pack(0,-104,34,18,5,15,seal);
  pack(0,-114,41,12,2,2,beacon);
  pack(0,-122,40,19,4,2,stripe);
  mesh.tube(pose([9,-132,24]),pose([10,-166,24]),1,frame,7);
}

function lookout() {
  const mesh=meshBuilder();
  observer(mesh,0,1,true);
  observer(mesh,106,.94,false);
  mesh.box([463,10,5],[1073,20,133],frame);
  for(let j=0;j<13;j++){
    const x=-69+j*87;
    mesh.box([x,43,63],[18,98,16],frame);
    mesh.box([x+43,12,73],[76,12,4],rail);
    mesh.box([x+43,12,76],[32,4,2],beacon);
    mesh.tube([x,21,55],[x+86,91,55],6,frame,10);
    mesh.tube([x,91,55],[x+86,21,55],6,frame,10);
    mesh.box([x+42,92,56],[90,9,19],frame);
    if(j%4===2){
      mesh.box([x,525,48],[33,875,36],frame);
      for(const dx of [-142,142])mesh.tube([x,308,48],[x+dx,93,48],10,frame,10);
      for(const y of [135,283,396,512])mesh.box([x,y,48],[42,14,44],frame);
    }
    mesh.tube([x,-92,-52],[x,0,-52],3.4,frame,10);
    mesh.tube([x,-93,-52],[x,-73,-52],3.9,rail,10);
  }
  for(const y of [-90,-51]) {
    mesh.tube([-70,y,-52],[998,y,-52],3,rail,14);
    mesh.tube([-70,y,-52],[-70,y,64],3,rail,14);
  }
  mesh.tube([-70,-90,64],[-70,0,64],3.5,frame,14);
  return mesh.finish();
}

const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 surface;
uniform float time;
out vec3 facing;
out vec3 local;
flat out float kind;
${yardSpace}
void main() {
  vec3 p=position;
  facing=normal;
  local=p;
  kind=surface.x;
  if(kind>=40.) {
    // A single deliberate gesture at the passing tug. All components
    // rotate about the shoulder joint together.
    kind-=10.;
    float a=-.76+1.18*(smoothstep(6.2,7.19,time)-smoothstep(7.72,8.95,time));
    mat2 lift=mat2(cos(a),sin(a),-sin(a),cos(a));
    vec2 joint=vec2(-18.72,-124.);
    p.xy=joint+lift*(p.xy-joint);
    facing.xy=lift*facing.xy;
  }
  // This platform is much nearer than the first crane. Use a separate
  // near clip plane while retaining the same lens and camera position.
  float scale=.187;
  vec3 stage=vec3(74.,17.36,dockFocal)+scale*vec3(440.,109.,-dockFocal);
  vec3 rel=stage+scale*.69*p-stationEye(time);
  float w=-rel.z/dockFocal;
  gl_Position=vec4(rel.xy/vec2(836.,-470.5),w-.19,w);
}`;

const fragment=`#version 300 es
precision highp float;
uniform sampler2D alloy;
uniform sampler2D plate;
in vec3 facing;
in vec3 local;
flat in float kind;
out vec4 color;
void main() {
  vec3 n=normalize(facing);
  vec3 sun=normalize(vec3(-.71,-.34,-.61));
  vec3 gold=vec3(1.,.62,.265);
  vec3 cold=vec3(.42,.66,1.);
  vec3 surface=texture(plate,local.xy*.006).rgb;
  float grain=texture(alloy,local.xy*.021).g;
  float rim=pow(1.-abs(n.z),2.2);
  float light=max(0.,dot(n,sun));
  float sky=max(0.,dot(n,normalize(vec3(.21,-.55,.74))));
  float spec=pow(max(0.,dot(n,normalize(sun+vec3(0.,0.,1.)))),16.);
  vec3 base=vec3(.9,.917,.954);
  if(kind==31.)base*=.113;
  if(kind==32.)base=vec3(.92,.19,.049);
  if(kind==33.)base=vec3(.69,.26,.026);
  if(kind==34.)base=vec3(.12,.135,.15)+surface*.52;
  if(kind==35.)base=gold*.83;
  if(kind==30.)base*=.77+.43*grain+.069*sin(local.y*.88+grain*3.);
  vec3 rgb=base*(.087+sky*.33*cold+light*gold*1.63);
  rgb+=gold*(.77*spec+.84*rim*light)+.075*rim*cold;
  if(kind==30.)rgb*=.88+.15*grain+.15*sin(.75*local.y+.12*local.x+grain*5.);
  if(kind==36.)rgb=vec3(.31,.97,1.);
  color=vec4(rgb,1.);
}`;

export function inspectionDeck(gl,compile) {
  const pass=compile(gl,fragment,vertex);
  const mesh=lookout(), vao=uploadMesh(gl,mesh);
  const count=mesh.indices.length;
  return (seconds,bind)=>{
    gl.useProgram(pass.program);
    gl.uniform1f(pass.uniforms.time,seconds);
    bind('alloy',0,pass.uniforms.alloy);
    bind('machinery',1,pass.uniforms.plate);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.bindVertexArray(vao);
    gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,0);
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
  };
}
