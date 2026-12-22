import { guideStar, wideFocal } from './discovery.mjs';

// The two instruments share machined parts. Radius changes form a bevel
// between sections, with separate normals for end faces and flats.
const tau = Math.PI*2;
function add(a,b,k=1) { return a.map((c,i)=>c+k*b[i]); }
function normal(p) { const n=Math.hypot(...p); return p.map(v=>v/n); }
function cross(a,b) {
  return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
}

export function meshBuilder() {
  const vertices=[], indices=[];
  function point(pos,n,material,s=0,t=0) {
    vertices.push(...pos,...n,material,s,t);
    return vertices.length/9-1;
  }
  function quad(a,b,c,d) { indices.push(a,b,c,a,c,d); }
  function box(mid,size,material) {
    for (let axis=0;axis<3;axis++) for (const sign of [-1,1]) {
      const n=[0,0,0];
      n[axis]=sign;
      const corner=(u,v)=>{
        const pos=add(mid,n,.5*size[axis]);
        const i=(axis+1)%3, j=(axis+2)%3;
        pos[i]+=size[i]*(u-.5);
        pos[j]+=size[j]*(v-.5);
        return point(pos,n,material,u,v);
      };
      quad(corner(0,0),corner(1,0),corner(1,1),corner(0,1));
    }
  }
  function tube(a,b,r,material,sides=16,end=r) {
    const dir=add(b,a,-1);
    const axis=normal(dir);
    const x=normal(cross(Math.abs(axis[1])>.96 ? [0,0,1] : [0,1,0],axis));
    const y=cross(axis,x);
    const slope=(r-end)/Math.hypot(...dir);
    const back=axis.map(k=>-k);
    // A circumferential finish ends at the bevel. The two flat ends
    // need radial UVs and the bare substrate, without the engraved marks.
    const cap=substrate.get(material) ?? material;
    // Only the faces of the optical elements receive the coating.
    const side=material===glass ? graphite : material===mirror ? nickel : material;
    const start=point(a,back,cap,.5,.5), stop=point(b,axis,cap,.5,.5);
    let prev;
    for (let i=0;i<=sides;i++) {
      const u=i/sides, c=Math.cos(tau*u), s=Math.sin(tau*u);
      const radial=x.map((v,k)=>v*c+y[k]*s);
      const n=normal(add(radial,axis,slope));
      const p=add(a,radial,r), q=add(b,radial,end);
      const row=[point(p,n,side,u,0),point(q,n,side,u,1),
        point(p,back,cap,.5+.5*c,.5+.5*s),point(q,axis,cap,.5+.5*c,.5+.5*s)];
      if (prev) {
        quad(prev[0],prev[1],row[1],row[0]);
        indices.push(start,prev[2],row[2],stop,prev[3],row[3]);
      }
      prev=row;
    }
  }
  function finish() { return {vertices:new Float32Array(vertices),indices:new Uint32Array(indices)}; }
  return {tube,box,point,quad,indices,finish};
}

const graphite=0, nickel=1, brass=2, enamel=3, glass=4;
const mirror=6, cells=7, insulation=8, diode=9;
export const finishes = {
  grip:-1, drawtube:-2, carbon:-3, dial:-4, hood:-5,
  strut:-6, brace:-7, clamp:-8, ferrule:-9, barrel:-12, finder:-13,
};
const { grip, drawtube, carbon, dial, hood, strut, brace, clamp, ferrule }=finishes;
const substrate=new Map([[grip,graphite],[drawtube,nickel],[carbon,clamp],[dial,brass],[hood,enamel],
  [finishes.barrel,enamel],[finishes.finder,enamel]]);

// The mounting hardware and its shadows share axial measurements.
export const barrel={start:105,end:650,bands:[112,187,304,361,655,744]};
export const finder={start:76,end:266,bands:[77,116,204,262]};

// Measured along the tube from the eyepiece, with the fork at 281.
function at(d,offset=0) {
  const dz=(281-d)*1.79;
  return [-121+dz*(836-guideStar[0])/wideFocal,-81+dz*(470.5-guideStar[1])/wideFocal-offset,-195+dz];
}
export const eyepiece = at(0);

// Positive Y down. The optical axis points towards the distant star,
// independent of the position of the tracking camera. A smaller finder
// rides parallel to it. All three feet rest at the height of the ridge.
export function refractor(mesh) {
  const {tube}=mesh;
  const shaft=(a,b,r,m,n=28,end=r)=>tube(at(a),at(b),r,m,n,end);
  shaft(1,24,13,grip);
  shaft(18,21,13.4,brass);
  shaft(23,83,8,drawtube);
  // Rolled eyecup, black retaining ring and coated eye lens.
  shaft(-3,3,15,brass);
  shaft(-4.4,-2.8,13.8,graphite,32,15);
  shaft(-5,-4.2,10.8,nickel,32,11.5);
  shaft(-5.2,-4.8,9.6,glass,32);
  shaft(41,51,9,graphite);
  shaft(37,42,8.9,nickel,28,9.5);
  shaft(47,50,10,grip);
  shaft(51.5,54,8.7,brass);
  shaft(61,76,12,graphite);
  shaft(64,66,12.6,brass);
  // Rack, pinion and the knurled focus controls.
  for (const sign of [-1,1]) {
    const knob=d=>add(at(68),[.963*sign,0,-.269*sign],d);
    tube(knob(6),knob(25),3,nickel);
    tube(knob(18),knob(27),9,grip,22);
    tube(knob(26.8),knob(28.5),8,brass,22,7);
    tube(knob(28.2),knob(29.4),3,nickel,6);
  }
  shaft(78,108,10,graphite,28,24);
  shaft(barrel.start,barrel.end,23,finishes.barrel,48);
  shaft(649,751,25,hood,48);
  for (const d of barrel.bands) {
    // Bury the end caps inside both bevels. If a cap protrudes even
    // slightly it creates an intermittent black rim during the dolly.
    shaft(d-5,d+5,26,graphite,36);
    shaft(d-7,d-4,25,brass,36,26.8);
    shaft(d+4,d+7,26.8,nickel,36,25);
  }
  // A dovetail under the two support bands bears the instrument's
  // weight. Through-bolts on each side meet it below the barrel.
  tube(at(174,-27),at(319,-27),5,graphite);
  for (const d of [187,304]) {
    const stud=t=>add(at(d,-20),[-.963,0,.269],t);
    tube(stud(-18),stud(18),4.2,graphite);
    for (const sign of [-1,1]) {
      tube(stud(sign*16),stud(sign*20),4.6,brass,16,3.9);
      tube(stud(sign*19),stud(sign*21),2.4,nickel,6);
    }
  }
  shaft(751,757,27,brass);
  shaft(757,760,26,graphite);
  shaft(760,761,23,glass);
  tube(at(finder.start,53),at(finder.end,53),8.2,finishes.finder,24);
  for (const d of finder.bands) tube(at(d-4,53),at(d+5,53),9.8,brass);
  for (const d of [126,207]) {
    tube(at(d,16),at(d,48),4,graphite);
    tube(at(d-2,53),at(d+2,53),10.7,graphite);
    tube(at(d,61),at(d,69),1.3,nickel,8);
    tube(at(d,67),at(d,71),3.6,brass,12);
  }
  tube(at(70,53),at(76,53),7.1,grip);
  tube(at(69,53),at(70.1,53),5.9,glass);
  const post=[-121,78,-195];
  tube(at(281),post,16.5,graphite);
  // Cradle, altitude pivot, graduated azimuth circle and spreader hub.
  for (const [y,r,h,m] of [[-59,23,11,graphite],[-50,21,4,brass],[-45,17,34,nickel],
    [-16,19,9,grip],[-8,25,13,graphite],[15,17,7,brass],[34,21,17,nickel],
    [50,26,8,brass],[57,30,17,dial],[73,31,4,nickel],[228,9,13,clamp]]) {
    tube([-121,y,-195],[-121,y+h,-195],r,m,26);
  }
  const pivot=(a,b,r,m,n=24)=>tube([-121,18,a],[-121,18,b],r,m,n);
  // Tapered bearing and a separate slow-motion control on the head.
  tube([-121,-40,-195],[-121,-23,-195],18,graphite,32,21);
  tube([-121,-27,-195],[-121,-24,-195],21,brass,32);
  tube([-121,-5,-195],[-155,-5,-189],3,nickel);
  tube([-148,-5,-190],[-160,-5,-188],6.1,grip,24);
  tube([-159,-5,-188],[-161,-5,-187.7],5,brass,20,4.4);
  pivot(-195,-145,12,brass);
  pivot(-158,-150,18,nickel);
  pivot(-152,-139,17,grip);
  pivot(-140,-137,12,brass);
  pivot(-138,-136,9,graphite);
  pivot(-137,-134,4,nickel,6);
  tube([-121,2,-188],[-148,-27,58],3,nickel);
  tube([-147,-26,51],[-150,-28,67],4.6,brass,16,6.6);
  tube([-149,-28,63],[-159,-35,127],6.6,grip,24,7.2);
  tube([-158.4,-34.5,123],[-159.6,-35.4,130],7.5,graphite,20,5.3);
  for (const foot of [[-295,375,10],[54,375,-4],[-182,375,-442]]) tripodLeg(tube,post,foot);
}

function tripodLeg(tube,post,foot) {
  const leg=add(foot,post,-1);
  const at=t=>add(post,leg,t);
  const part=(a,b,r,m,end=r)=>tube(at(a),at(b),r,m,24,end);
  // Nest the barrel caps entirely inside the tapered ferrules. Both
  // faces of a washer sharing a plane flicker as depth is quantized.
  part(0,.071,12,clamp);
  part(.069,.087,12.5,ferrule,9.6);
  part(.066,.529,9,carbon);
  part(.495,.516,9.4,ferrule,12);
  part(.512,.568,11,clamp);
  part(.565,.585,12,ferrule,7.4);
  part(.559,.93,6,strut);
  part(.902,.924,7,ferrule,9.5);
  part(.919,1,8,clamp,5);
  const pad=dy=>add(foot,[0,dy,0]);
  tube(pad(-7),pad(0),7,clamp,18,12);
  tube(pad(-1),pad(4),12.5,clamp,18);
  // Project vertical onto the plane normal to the leg. Every lock then
  // faces outward, clear of the inward spreader and its pivot.
  const axis=normal(leg);
  const outward=normal(add([0,-1,0],axis,axis[1]));
  const lock=d=>add(at(.54),outward,d);
  tube(lock(8),lock(13),6.4,clamp,16,5.8);
  tube(lock(12),lock(13.6),3.8,strut,6);
  tube(at(.54),[-121,236,-195],3,brace,16);
}

export { lantern, lamp } from './lantern.mjs';

// The flight article is in metres. A central baffle and three booms
// keep the secondary centred on the primary, including during the slew.
export function observatory() {
  const mesh=meshBuilder();
  const {tube,box}=mesh;
  const axial=(a,b,r,m,n=32,s=r)=>tube([0,0,a],[0,0,b],r,m,n,s);
  axial(-3.53,-1.23,1.37,insulation,12);
  axial(-3.55,-3.42,1.41,nickel,12);
  axial(-2.29,-2.19,1.42,nickel,12);
  axial(-1.39,-.79,1.59,graphite,12);
  axial(-.87,-.64,1.93,brass,12);
  for (let i=0;i<12;i++) {
    const a=i*tau/12;
    const rim=(r,z)=>[r*Math.cos(a),r*Math.sin(a),z];
    tube(rim(1.39,-3.54),rim(1.39,-1.25),.046,nickel,8);
    tube(rim(1.52,-1.2),rim(2.3,-.15),.075,graphite,8);
    if (i%3===0) {
      tube(rim(1.42,-2.8),rim(1.66,-2.8),.14,graphite);
      tube(rim(1.66,-2.8),rim(1.69,-2.8),.081,diode);
    }
  }
  for (const sign of [-1,1]) {
    const beam=(x,y)=>[sign*x,y,-3.21];
    tube(beam(1.18,0),beam(9.28,0),.107,nickel);
    tube(beam(1.42,0),beam(2.29,0),.24,graphite);
    tube(beam(1.53,0),beam(1.65,0),.26,brass);
    tube(beam(2.14,0),beam(2.26,0),.26,nickel);
    for (let i=0;i<4;i++) {
      const x=2.45+i*1.71;
      tube(beam(x-.09,0),beam(x+.09,0),.14,graphite);
      for (const side of [-1,1]) {
        box(beam(x+.82,side*.603),[1.62,1.112,.074],cells);
        for (const y of [.037,1.17]) tube(beam(x,y*side),beam(x+1.68,y*side),.029,brass,8);
      }
      for (const k of [0,1.65]) tube(beam(x+k,-1.18),beam(x+k,1.18),.024,nickel,8);
    }
  }
  const pitch=.68;
  for (let q=-2;q<=2;q++) for (let r=-2;r<=2;r++) {
    if (Math.abs(q+r)>2 || !q && !r) continue;
    const x=1.5*pitch*q, y=Math.sqrt(3)*pitch*(r+.5*q);
    const z=(x*x+y*y)*.043;
    const facet=(a,b,size,m)=>tube([x,y,z+a],[x,y,z+b],pitch*size,m,6);
    tube([.64*x,.64*y,-.75],[x,y,z-.23],.084,nickel,8);
    facet(-.29,-.08,.996,graphite);
    facet(-.081,-.025,.989,nickel);
    facet(-.026,0,.969,mirror);
    tube([x,y,z-.28],[x,y,z-.47],.24,insulation,6);
  }
  axial(-.76,.1,.679,graphite,6);
  axial(.09,.69,.49,graphite,32,.31);
  axial(.44,.49,.4,nickel);
  axial(.68,.71,.32,nickel);
  axial(.70,.72,.285,graphite);
  axial(.71,.724,.21,glass);
  axial(3.17,3.43,.43,graphite,18);
  axial(3.36,3.44,.44,brass,18);
  axial(3.43,3.56,.33,insulation,12);
  axial(3.55,3.58,.13,nickel,12);
  axial(3.57,3.60,.087,graphite,6);
  for (let i=0;i<3;i++) {
    const a=tau*i/3+Math.PI/6;
    // Seat each clevis on the outer flat of the housing. The arm
    // clears the gold face even as it folds inward to the secondary.
    const rim=pitch*2.5*Math.sqrt(3);
    const arm=(r,z)=>[r*Math.cos(a),r*Math.sin(a),z];
    tube(arm(rim-.23,.07),arm(rim+.09,.07),.12,graphite,8);
    tube(arm(rim+.07,0),arm(rim+.07,.34),.123,nickel,8);
    const base=arm(rim+.07,.31);
    const mount=arm(.34,3.33);
    tube(base,mount,.045,graphite,10);
    const tip=t=>add(base,add(mount,base,-1),t);
    tube(base,tip(.13),.082,nickel,12);
    tube(tip(.10),tip(.115),.09,brass,12);
    tube(tip(.92),tip(.989),.065,nickel,12);
    tube(arm(.224,3.53),arm(.224,3.585),.035,graphite,8);
  }
  return mesh.finish();
}
