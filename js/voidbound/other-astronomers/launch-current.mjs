// Beyond the last inhabited bank, two unmanned tidal generators feed the
// electrolysis combs. The moving rotors share their geometry and bearings.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { amber, blade, bronze, current, fibre, foil, foundry, grille, opal, radial, shell, turn } from './launch-yard-metal.mjs';

const drives = [
  { x:-114, z:-83, scale:1, rate:.151, yaw:.52 },
  { x:97, z:-112, scale:.79, rate:-.183, yaw:-.55 },
];
const hubHeight = 64, rim = 28;

function stator() {
  const kit = foundry(64);
  kit.cast(shell,[[-24,16],[0,16],[3,13],[6,9],[16,6],[27,2.4],[33,1.7]]);
  for (const [h,r] of [[3,13],[8,9],[22,4.6]]) kit.ring(foil,h,r,.49);
  // Low bulbs outline the largely submerged mount where the induction
  // cables meet each stator. Each rib ends on the pressure ring below it.
  for (const [h,r] of [[3.55,13],[10,8.74],[17,6.10]]) kit.ring(current,h,r,.31);
  for (let i=0;i<20;i++) {
    const a=turn*i/20;
    kit.lens(i%4===0?amber:current,radial(a,13,4.73),[.42,.62,.42]);
    kit.strand(foil,.35,7,6,t=>radial(a+.19*t,12.77-6.8*t,3.8+13*t));
  }
  for (const hand of [-1,1]) {
    // A fork supports the shroud at two points, leaving the tips clear.
    const bow = (t,edge=0) => [hand*(5 + 24*Math.sin(1.36*t*t) + edge),5+60*t,3-3*t];
    kit.strand(bronze,t=>2.4-1.55*t,28,8,t=>bow(t));
    kit.strand(current,.39,28,6,t=>bow(t,2.31-1.54*t));
    kit.lens(foil,bow(1),[2.11,3.2,2.82]);
    for (let j=0;j<4;j++) {
      kit.strand(bronze,.54,18,6,t=>[hand*(6-1.8*t+3*j*t),13+25*t,1.4+3.7*Math.sin(t*Math.PI)]);
    }
  }
  const round = (r,a,z) => [r*Math.cos(a),hubHeight+r*Math.sin(a),z];
  for (const [skin,r,z,w] of [[bronze,rim,-1,1.21],[bronze,rim,1.4,.85],
    [current,rim-.62,2,.43],[foil,rim+1.36,1.5,.33]]) {
    kit.hoop(skin,[0,hubHeight,z],r,w,100,7);
  }
  for (let j=0;j<36;j++) {
    const a = turn*j/36;
    kit.strand(bronze,.26,4,5,t=>round(rim+1.46*t,a+.08*t,2.5*t-1));
    if (j%3===0) kit.lens(amber,round(rim+1.35,a,2),[.55,.55,.63]);
  }
  for (let j=0;j<3;j++) {
    kit.strand(bronze,t=>1.62-.87*t,19,7,t=>round(3+25*t,turn*j/3+.44*t,-6+5*t*t));
  }
  return kit.geometry();
}

// A continuous, twisted foil. The two faces close along a bronze leading
// edge and taper into the same narrow tip with a thin line of enamel.
function rotor() {
  const kit = foundry(48);
  kit.lens(bronze,[0,0,-1.36],[4.7,4.7,5.6],22,14);
  kit.hoop(foil,[0,0,2.93],3.18,.56,40,8);
  kit.lens(opal,[0,0,3.1],[2.48,2.48,1.74],20,9);
  // The central jewel and five small studs turn with the blades. The
  // stay on the other side of the housing is bolted to the fixed fork.
  kit.hoop(bronze,[0,0,3.68],2.53,.38,40,7);
  kit.lens(current,[0,0,4.61],[1.38,1.38,.69],18,9);
  for (let j=0;j<5;j++) {
    const phase=turn*j/5;
    kit.lens(amber,[3.18*Math.cos(phase),3.18*Math.sin(phase),3.46],[.43,.43,.32]);
    const point = (t,v,z) => {
      const r = 3.1+22.8*t, width = 1.49+2.39*Math.sin(t*Math.PI)-1.18*t;
      const a = turn*j/5 + .72*t*t - .17*t + v*width/r;
      return [r*Math.cos(a), r*Math.sin(a), width*(.47*v*(1-t)+.26*z+.08)];
    };
    const base = kit.finish.length, slices = 24, sides = 10;
    for (let i=0;i<=slices;i++) for (let k=0;k<sides;k++) {
      const a = turn*k/sides, at=base+i*sides+k, next=base+i*sides+(k+1)%sides;
      kit.positions.push(...point(i/slices,Math.cos(a),Math.sin(a)));
      kit.finish.push(blade);
      if (i) kit.index.push(at-sides,next-sides,at,at,next-sides,next);
    }
    kit.strand(foil,t=>.56-.36*t,slices,6,t=>point(t,-1,0));
    kit.strand(current,.34,slices,5,t=>point(t,.8,.66));
    kit.lens(current,point(1,0,0),[.58,.58,.48]);
  }
  return kit.geometry();
}

// Cast the footings as one stepped pressure ring. Gaps in the brass let
// the moving caustics and reflections read against the darker metal.
function platform(kit) {
  kit.cast(shell,[[-29,39],[-6,33],[-2,33],[0,32],[1.1,29],[1.12,1],[.6,.02]]);
  for (const [skin,h,r,gauge] of [[foil,-1.6,33,.34],[bronze,.26,31.8,.59],
    [fibre,.92,30.2,.31],[bronze,1.14,28.4,.45],[foil,1.17,24.2,.24],
    [grille,1.16,17.2,1.14],[fibre,1.78,17.94,.3],[bronze,1.5,12,.47]]) {
    kit.ring(skin,h,r,gauge);
  }
  for (let i=0;i<48;i++) {
    const a=turn*i/48;
    kit.strand(bronze,.32,7,6,t=>radial(a+.09*t,24+8.3*t,1.3-t*t));
    kit.lens(i%4===0?amber:fibre,radial(a,28.8,1.47),[.42,.37,.42]);
    if (i%2) continue;
    kit.strand(grille,.66,8,6,t=>radial(a-.35*t,10+7.4*t,1.27));
    kit.strand(foil,.21,8,5,t=>radial(a-.35*t,10+7.4*t,1.92));
    kit.strand(bronze,t=>.38+1.12*t,8,6,t=>radial(a+.09,32+5*t,.01-14*t));
  }
}

// Each pair of cables terminates on the same socket as its moving glow.
function bus(kit,{x,z,scale}) {
  const a=Math.atan2(z,x), d=Math.hypot(x,z);
  const at=(t,h=0,v=0)=>radial(a+v/(d*(1-t)+31*t),d*(1-t)+31*t,
    12*scale*(1-t)+2*t+5.1*Math.sin(Math.PI*t)+h);
  for (const side of [-1,1]) {
    kit.strand(bronze,.79,48,6,t=>at(t,0,side));
    kit.strand(side<0?fibre:current,.35,48,6,t=>at(t,.72,side));
  }
  for (let j=1;j<=15;j++) {
    const u=j/16;
    kit.strand(foil,.31,4,5,t=>at(u,.91*Math.sin(t*Math.PI),1.72-3.44*t));
    if (j%2===0) kit.lens(amber,at(u,1.21),[.36,.41,.36]);
    if (j%4===0) kit.strand(grille,.69,8,6,t=>at(u+.05*t*t,-14*t));
  }
  kit.lens(bronze,at(1),[3.26,1.97,3.26]);
  kit.lens(amber,at(1,1.83),[.96,.73,.96]);
  return at;
}

export function tideWorks(root,material) {
  const foot=foundry(128), frame=stator(), wheel=rotor();
  platform(foot);
  const bead=new T.SphereGeometry(.79,12,8);
  const lamp=new T.MeshBasicMaterial({color:new T.Color(.47,4.2,5.6)});
  const vanes=drives.map((drive,i)=>{
    const {x,z,yaw,scale,rate}=drive;
    const plant=new T.Mesh(frame,material), fan=new T.Mesh(wheel,material);
    plant.position.set(x,0,z);
    plant.scale.setScalar(scale);
    plant.rotation.y=yaw;
    fan.position.y=hubHeight;
    plant.add(fan);
    root.add(plant);
    const line=bus(foot,drive);
    const pulse=Array.from({length:6},()=>{
      const point=new T.Mesh(bead,lamp);
      root.add(point);
      return point;
    });
    return t=>{
      fan.rotation.z=i+.3+t*rate;
      pulse.forEach((point,j)=>{
        const u=T.MathUtils.clamp((t-1.73-.27*i-j*.029)/2.56,0,1);
        point.position.set(...line(u,1.26));
        const size=(1-.14*j)*T.MathUtils.smoothstep(Math.min(u,1-u),0,.08);
        point.visible=size>0;
        point.scale.setScalar(size);
      });
    };
  });
  const base=new T.Mesh(foot.geometry(),material);
  base.receiveShadow=true;
  root.add(base);
  return seconds=>vanes.forEach(move=>move(seconds));
}
