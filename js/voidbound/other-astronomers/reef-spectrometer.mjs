// The astronomer's return. The old arch still carries the star chart.
// Fibre bundles now take the measurements out to this bay of the window.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { peakGroups } from './peak-groups.mjs';

const turn = 2*Math.PI;

// The same five groups the astronomer found in the great glass, now kept
// on a polar plate. Mipmaps integrate the fine divisions as the eye passes.
function plateTexture(size) {
  const paper = document.createElement('canvas');
  paper.width = paper.height = size;
  const pen = paper.getContext('2d');
  const cyan = '#72e8ff', teal = '#267e9f', gold = '#ffbf72';
  pen.translate(size/2,size/2);
  pen.scale(size/2,size/2);
  pen.fillStyle = '#010712';
  pen.fillRect(-1,-1,2,2);
  const stroke = (colour,width) => {
    pen.lineWidth = width;
    pen.strokeStyle = colour;
    pen.stroke();
  };
  const polar = (a,r) => [Math.cos(a)*r,Math.sin(a)*r];
  const arc = (r,colour,width,start=0,end=turn) => {
    pen.beginPath();
    pen.arc(0,0,r,start,end);
    stroke(colour,width);
  };
  for (let i=0; i<=12; i++) arc(.19+.056*i,i%3 ? '#14324a' : teal,.004);
  for (let i=0; i<144; i++) {
    const a = turn*i/144;
    pen.beginPath();
    pen.moveTo(...polar(a,.987));
    pen.lineTo(...polar(a,i%12===0 ? .807 : i%3===0 ? .888 : .926));
    stroke(i%12===0 ? gold : teal,i%3 ? .005 : .01);
  }
  let edge = turn*.24;
  const step = turn/(peakGroups.reduce((a,b)=>a+b,0)+peakGroups.length*2);
  for (const [group,peaks] of peakGroups.entries()) {
    const start = edge+step, stop = start+peaks*step;
    const tint = group<3 ? gold : cyan;
    arc(.848,tint,.017,start,stop);
    arc(.335,tint,.012,start,stop);
    for (let k=0; k<peaks; k++) {
      const a = start+step*(k+.5);
      pen.beginPath();
      for (let n=-16; n<=16; n++) {
        const t=n/32, r=.383+.379*Math.exp(-39*t*t);
        pen.lineTo(...polar(a+step*t,r));
      }
      stroke(tint,.012);
      pen.lineTo(...polar(a,.38));
      pen.fillStyle = group<3 ? '#4c2514' : '#134660';
      pen.fill();
    }
    edge=stop+step;
  }
  const glass = new T.CanvasTexture(paper);
  glass.colorSpace = T.SRGBColorSpace;
  glass.anisotropy = 4;
  return glass;
}

// The same mullions on the outside now carry the fibre feeds inside.
function windowBow(group,kit,light) {
  const { brass, wire, pearl }=kit;
  const radius=6.80;
  const at = (u,h,depth=0) => {
    const a=(30-15*u)*turn/360;
    return [-(radius+depth)*Math.cos(a),h,-(radius+depth)*Math.sin(a)];
  };
  const profile = (s,rise,z) => at(s,1.21+rise*Math.sqrt(Math.max(0,1-s*s)),z);
  for (const side of [-1,1]) {
    // The child answers against the right jamb. Shade the fibre and the
    // one pearl behind its wing without changing the other instruments.
    const fibre = side > 0 ? light.clone() : light;
    if (side > 0) fibre.color.multiplyScalar(.76);
    for (const [inset,rise,r,material] of [[0,1.23,.049,brass],[.052,1.14,.013,fibre],[.095,1.05,.024,brass]]) {
      const track = [at(side*(1-inset),-3.72),at(side*(1-inset),-.72),at(side*(1-inset),.64)];
      for (let j=0;j<=16;j++) {
        const a=j*Math.PI/32;
        track.push(at(side*(1-inset)*Math.cos(a),1.21+rise*Math.sin(a),.01));
      }
      wire(group,track,r,material);
    }
    for (const y of [-1.3,-.29,.87,1.18]) {
      wire(group,[at(side*.89,y-.12),at(side*.942,y,.04),at(side,y,.15)],.04);
      const bulb = pearl(group,...at(side*.94,y,.062),.039);
      if (side > 0 && y === -.29) {
        bulb.material = bulb.material.clone();
        bulb.material.color.multiplyScalar(.54);
      }
    }
    for (let j=1;j<15;j++) {
      const a=j*Math.PI/30, u=side*Math.cos(a);
      const anchor=profile(u,1.23,.028);
      const to=at(.905*u,1.21+1.05*Math.sin(a),.027);
      const bridge=at(.952*u,1.21+1.14*Math.sin(a),.049);
      wire(group,[anchor,bridge,to],j%3 ? .012 : .021);
      if (j%3===0) pearl(group,...bridge,.032);
    }
  }
}

// The receiver replaces the top dial at the side of the window. The
// observer sees its two bearings, the bevel of the case and a glass scale.
function receiver(fixed,kit,light) {
  const { brass, shell, wire, pearl, put }=kit;
  const head = new T.Group();
  head.position.set(-6.82,1.48,-.25);
  head.rotation.y = -.66*Math.PI;
  fixed.add(head);
  const turned = (profile,material) => put(head,
    new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),96).rotateX(Math.PI/2),material);
  turned([[0,-.19],[.41,-.19],[.52,-.13],[.61,-.07],[.61,.058],[.53,.07],[0,.07]],shell);
  turned([[.485,.046],[.619,.047],[.632,.063],[.632,.089],[.615,.106],[.593,.101],
    [.577,.119],[.53,.119],[.524,.129],[.505,.129],[.485,.082],[.485,.046]],brass);
  const rim = (r,tube,depth,material) => put(head,new T.TorusGeometry(r,tube,8,104),material,0,0,depth);
  rim(.63,.022,-.028,brass);
  rim(.588,.008,.108,light);
  rim(.491,.009,.102,kit.honey);
  rim(.145,.013,.094,brass);
  const tooth = new T.BoxGeometry(.033,.072,.041);
  for (let k=0;k<60;k++) {
    const t=turn*k/60, x=Math.cos(t), y=Math.sin(t);
    put(head,tooth,brass,.65*x,.65*y,.058).rotation.z=t;
    if (k%5) continue;
    pearl(head,.555*x,.555*y,.112,.025,brass);
    pearl(head,.555*x,.555*y,.128,.011,k%15 ? kit.honey : light);
  }
  // Seat both trunnions on a yoke fixed to the two neighbouring ribs.
  // End each glowing strand in a ferrule on that yoke.
  head.updateMatrix();
  const local = head.matrix.clone().invert();
  for (const s of [-1,1]) {
    const a = s*turn/24;
    const socket = new T.Vector3(-6.87*Math.cos(a),1.09,6.87*Math.sin(a)).applyMatrix4(local);
    const root = [s*.702,0,-.038];
    const ferrule = [s*.354,-.64,-.125];
    const knuckle = [s*.942,-.376,-.278];
    wire(head,[[s*.545,0,-.038],root,knuckle,socket.toArray()],.041);
    wire(head,[root,[s*.673,-.326,-.1],ferrule,
      [s*.630,-.561,-.192],knuckle],.024);
    wire(head,[[s*.485,-.335,-.055],[s*.525,-.463,-.076],ferrule],.011,light);
    pearl(head,...root,.073,brass);
    pearl(head,s*.702,0,.017,.034,light);
    pearl(head,...ferrule,.047,brass);
    pearl(head,...knuckle,.064,brass);
    pearl(head,...socket.toArray(),.112,brass);
  }
  turned([[0,.083],[.113,.083],[.111,.102],[.074,.121],[.054,.153],[0,.153]],brass);
  pearl(head,0,0,.156,.041,light);
  return head;
}

function readout(mount,kit,batches,size) {
  const { put, wire, brass, honey, pearl }=kit;
  const scale = new T.MeshStandardMaterial({
    color:0x04152b, roughness:.28, metalness:.35,
    emissive:0xffffff, emissiveMap:plateTexture(size), emissiveIntensity:2.28,
  });
  put(mount,new T.CircleGeometry(.497,96),scale,0,0,.079);
  const pointer = new T.Group();
  mount.add(pointer);
  for (const s of [-1,1]) {
    wire(pointer,[[0,0,.132],[s*.063,.147,.143],[s*.028,.25,.141],[0,.464,.14]],.009,brass);
  }
  wire(pointer,[[0,.104,.145],[0,.422,.143]],.005,honey);
  pearl(pointer,0,.459,.14,.017);
  batches.join(pointer);
  return time => { pointer.rotation.z = .31*time+.1*Math.sin(.64*time); };
}

export function spectrometer(room,kit,batches,format) {
  const assembly = new T.Group(), fixed = new T.Group();
  room.add(assembly);
  assembly.add(fixed);
  const light = new T.MeshBasicMaterial({ color:new T.Color(.053,.83,1.18) });
  windowBow(fixed,kit,light);
  const head=receiver(fixed,kit,light);
  const mount=new T.Group();
  mount.position.copy(head.position);
  mount.quaternion.copy(head.quaternion);
  assembly.add(mount);
  batches.join(fixed);
  const read = readout(mount,kit,batches,format.capture ? 1024 : 512);
  return (time,old) => {
    assembly.visible = old;
    if (old) read(time);
  };
}
