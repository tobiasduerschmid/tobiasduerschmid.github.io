import { workshop, normal, steel, paint, chrome, hose, stripes, amber, blue, tile, black, lantern } from './yard-beams.mjs';
import { buildColony } from './yard-colony.mjs';

// A flanged overhead rail carrying lights, hollow triangular bays and a
// moving inspection cradle. Distances foreshorten down the receding rail.
function rail(x) {
  const u = x-836;
  return 171 + .278*u - .000075*u*u;
}

function overhead(parts, detailed) {
  const { beam, box, light } = workshop(parts);
  const depth = x => 75-.214*(x-350);
  const point = (x,y,z=0) => [x,rail(x)+y*(1.057-.00054*(x-350)),depth(x)+z];
  for (let x=174; x<1280;) {
    const next = x + 49 - (x-285)*.019;
    const scale = .85-(x-285)*.00041;
    for (const edge of [-26,24]) {
      beam(point(x,edge),point(next,edge),2.9*scale,6,black);
      beam(point(x,edge-3.4),point(next,edge-3.4),.87*scale,7,steel);
      beam(point(x,edge+2.8,5),point(next,edge+2.8,5),.8*scale,1,chrome);
    }
    beam(point(x,-24),point(x,25),2.1*scale,4.7);
    beam(point(x,22),point(next,-23),1.7*scale,3.5);
    beam(point(x,-22,-6),point(next,23,-6),1.24*scale,2,black);
    beam(point(x,-35),point(next,-35),.6,1.4,steel);
    beam(point(x,-26),point(x,-35),.62,1.2,steel);
    if (detailed) {
      // A sheaf of cables hangs from alternate saddles of the sloping crane.
      const mid = (x+next)*.5, sag = 3.4+2.1*Math.sin(.012*x);
      const node = point(mid,15+sag,7);
      beam(point(x,15,7),node,1.24,1.24,hose,false);
      beam(node,point(next,15,7),1.24,1.24,hose,false);
      beam(point(x,8,7),point(x,20,7),2.3,2.6,steel);
      beam(point(x,7,10),point(next,7,10),.73,.73,chrome,false);
      beam(point(x,-24,6),point(x,-13,6),3.2,2.1,paint);
    }
    beam(point(x,34),point(next,34),1.2,6,steel);
    for (const y of [-24,24]) {
      const [u,v,z] = point(x,y,5);
      box(u,v,z,3.2*scale,3.4*scale,1.4,tile);
      light(u,v,z+1.6,.91*scale);
    }
    if (x>320 && x<1120) {
      const [px,py,pz] = point(x,-30,4);
      box(px,py,pz,4.34,4.13,4,steel);
      light(px,py-5,pz+3,1.48,lantern);
    }
    const [u,v,z] = point(x+11,31,5);
    box(u,v,z,5,2,1,black);
    light(u,v,z+1.7,1.23*scale,lantern);
    x=next;
  }
}

// A rail-mounted hoist for loading the central service rack. The four
// suspension cables stay attached to the moving trolley throughout its lift.
function trolley(parts) {
  const { beam, box, light } = workshop(parts,1);
  const x = 648, y = rail(x)+33, z = 26;
  const slope = .306;
  beam([x-37,y-slope*37,z],[x+37,y+slope*37,z],5.4,7,black);
  beam([x-37,y-slope*37+1,z+7.9],[x+37,y+slope*37+1,z+7.9],1.24,.83,tile);
  for (const end of [-1,1]) {
    const top = y + slope*end*29;
    box(x+end*29,top-3,z+3,6,8,8,paint);
    box(x+end*26,top+7,z+5,7,3,7,steel);
    light(x+end*31,top+4,z+12,1.32,blue);
    for (const side of [-1,1]) {
      const cable = z+side*7;
      beam([x+end*26,top+9,cable],[x+end*21,y+55,cable],.76,.71,chrome,false);
    }
  }
  box(x,y+55,z,30,3.6,11,steel);
  box(x,y+61,z,28,2.2,11,stripes);
  for (const d of [-1,1]) {
    box(x,y+40+d*4,z+11,29,.79,1,chrome);
    box(x+d*26,y+46,z+11,1,8.6,1.24,paint);
    light(x+d*25,y+34,z+11,1.33,lantern);
  }
  for (let i=-2; i<=2; i++) {
    box(x+11*i,y+45,z,5.3,7.7,8.4,i%2 ? tile : black);
    box(x+11*i,y+45,z+8.4,4.4,4,1.1,steel);
    light(x+11*i,y+56,z+11.8,.95);
  }
}

function arch(parts,path,radius,z,scale = 1,detailed = false) {
  const { beam, box, light } = workshop(parts);
  const count = Math.ceil(36*scale);
  let previous;
  for (let i=0; i<=count; i++) {
    const u = i/count, v = 1-u;
    const at = axis => path[0][axis]*v**3 + 3*path[1][axis]*u*v*v + 3*path[2][axis]*u*u*v + path[3][axis]*u**3;
    const tangent = axis => v*v*(path[1][axis]-path[0][axis]) + 2*v*u*(path[2][axis]-path[1][axis]) + u*u*(path[3][axis]-path[2][axis]);
    const [nx,ny] = normal([-tangent(1),tangent(0)]);
    const frame = (r,offset=0) => [at(0)+r*nx,at(1)+r*ny,z+offset];
    if (previous) {
      for (const side of [-1,1]) {
        const d = side*radius;
        beam(previous(d),frame(d),2.8*scale,4.4,black);
        beam(previous(d+side*2.8*scale,4),frame(d+side*2.8*scale,4),.91*scale,1.4,tile);
        beam(previous(d-side*3.6*scale,4),frame(d-side*3.6*scale,4),.91*scale,1.4,chrome,false);
      }
      if (i%4===1 || scale>1.) {
        beam(previous(-radius,-8),frame(-radius,-8),4.5*scale,5.1,steel);
        beam(previous(radius,-11),frame(radius,-11),3.6*scale,4.2,steel);
        beam(previous(0,-12),frame(0,-12),1.1*scale,1.8,paint,false);
      }
      beam(previous(-radius,-6),frame(radius,-6),1.3*scale,2.1,steel);
      if (detailed) {
        // Polished round supply pipes follow the common survey curve.
        // Leave the sunward web open between the bolted shields.
        beam(previous(radius-7,5),frame(radius-7,5),1.25,1.25,chrome,false);
        beam(previous(-radius+6,5),frame(-radius+6,5),1.85,1.85,hose,false);
        if (i%4===0) {
          beam(frame(-radius,5),frame(radius,5),2.35,2,steel);
          beam(frame(radius-10,7),frame(radius+3,7),3.3,1.71,paint);
          beam(frame(-radius-1,7),frame(-radius+9,7),2.41,1.54,chrome);
        }
        if (i%7<2) {
          beam(previous(1,-2),frame(1,-2),radius*.41,1.8,tile);
          beam(previous(1,1),frame(1,1),radius*.25,1.3,steel);
          beam(previous(1,3),frame(1,3),.74,.72,amber);
        }
      }
      if (i%3===0) {
        beam(frame(-radius,1),frame(radius,1),2.05*scale,2.2,steel);
        const [x,y,h] = frame(-radius+2,7);
        box(x,y,h,3.1*scale,2.2*scale,1,black);
        light(x,y,h+1.6,i%9===0 ? 2.61 : 1.38*scale,i%9===0?blue:lantern);
      }
    }
    previous = frame;
  }
}

// The next three berths share a suspended service rail. Each truss sits
// behind the arch in front of it, with progressively narrower flanges.
function outerBerths(parts) {
  arch(parts,[[1330,288],[1415,253],[1540,370],[1515,543]],9,-256,.8);
  arch(parts,[[1475,346],[1542,333],[1621,436],[1596,542]],6.7,-318,.65);
  arch(parts,[[1556,389],[1605,382],[1660,471],[1644,539]],5.2,-389,.5);
  const { beam, box, light } = workshop(parts);
  const track = (x,h) => [x,304+.377*(x-1300)+h,-277-.55*(x-1300)];
  for (let x=1300; x<1672; x+=21) {
    const r = 11-.018*(x-1300);
    for (const y of [-r,r]) beam(track(x,y),track(x+21,Math.sign(y)*(r-.378)),1.54,3,black);
    beam(track(x,-r),track(x+21,r-.38),1.17,2,steel);
    beam(track(x,r),track(x,-r),.89,2,steel);
    const [u,v,z] = track(x,r);
    box(u,v,z+3,4.1,1.9,1.1,steel);
    light(u,v,z+5,1,lantern);
  }
  // Carry the three end shoes into a stepped foundation on the far wall.
  beam([1382,557,-432],[1688,550,-432],5,9,steel);
  beam([1382,553,-419],[1688,546,-419],1.2,2,chrome);
  for (let x=1394; x<1672; x+=19) {
    const top = 557-(x-1382)*.023;
    box(x,top,-418,4.8,3.8,3,black);
    light(x,top,-413,1.21);
    beam([x,top+2,-436],[x+12,top+14,-480],1.7,3,steel);
  }
  for (const [x,z] of [[1515,-256],[1596,-318],[1644,-389]]) {
    box(x,541,z,19,5,11,black);
    box(x,523,z+6,12,3.6,6,tile);
    const base = 557-(x-1382)*.023;
    box(x,base,z,23,3.3,12,steel);
    for (const side of [-1,1]) {
      beam([x+side*7,517,z],[x+side*18,541,z],2.3,3);
      box(x+side*12,(541+base)/2,z,4.7,(base-541)/2,8,tile);
      box(x+side*13,542,z+12,3.7,1,1,amber);
      light(x+side*8,523,z+14,1.2);
    }
  }
}

// A bundled riser at the near end of the crane, and the inspection cage
// slung under its back rail. Leave open space between the cables for sun.
function craneHouse(parts) {
  const { box, beam, light } = workshop(parts);
  beam([488,124,-189],[516,96,-167],10,5,black);
  beam([488,124,-183],[516,96,-161],4,2,steel);
  box(488,124,-175,13,10,4,black);
  box(488,124,-170,10,3,1.5,stripes);
  light(488,117,-168,1.3);
  beam([296,496,-188],[325,546,-191],13,6,black);
  beam([296,496,-179],[325,546,-182],5,3,tile);
  box(296,496,-174,17,6,4,steel);
  for (const x of [44,115,163]) {
    beam([x+7,0,36],[x,565,36],7,8,black);
    beam([x+11,0,46],[x+4,565,46],1.4,2,steel,false);
    for (let y=68; y<=563; y+=82) {
      const u = x+7*(1-y/565);
      box(u,y,47,10,4,4,steel);
      box(u,y,52,6,2.7,1.8,black);
      light(u+2,y,55,1.1);
    }
  }
  for (let y=79; y<511; y+=98) {
    beam([47,y,22],[112,y+96,22],4.4,5,black);
    beam([47,y+96,14],[112,y,14],3.1,3,steel);
    box(80,y,29,37,3.2,4,steel);
  }
  box(87,572,21,90,7,8,steel);
  for (let x=7; x<178; x+=18) light(x,566,31,1.85,lantern);
  for (const [x,y] of [[531,229],[582,214],[624,227]]) {
    const top = rail(x)+31;
    beam([x,top,-98],[x,y+8,-98],.63,1.2,chrome,false);
    box(x,top,-98,4,8,4,black);
    box(x,y,-96,2,10,3,steel);
    light(x,y-6,-92,1.14,lantern);
  }
  for (const dh of [-8,8]) {
    beam([530,229+dh,-96],[582,214+dh,-96],1.61,3,tile);
    beam([582,214+dh,-96],[625,227+dh,-96],1.6,3,steel);
  }
  box(578,232,-104,46,3.14,12,steel);
  box(578,235,-94,46,1.27,8,paint);
  for (let i=1; i<8; i++) {
    const x = 530+i*12, y = 214+.29*Math.abs(x-582);
    box(x,y,-95,.9,7,1,steel);
    light(x,y+7,-90,1.04);
  }
}

// Insulated lines connect the three storage spheres to the right of the
// road. Hoop bands taper toward the poles and sit in front of the cradle.
function tankFarm(parts) {
  const { box, beam, light } = workshop(parts);
  for (const x of [1545,1601,1658]) {
    // Latitude bands meet on a pressure vessel with a pair of steel seams.
    for (let i=0;i<16;i++) {
      const a = (i-8)*Math.PI/16, b = a+Math.PI/16;
      const r = Math.max(.12,Math.cos(a)*25.7);
      const pt = theta => [x,618+22*Math.sin(theta),-260];
      beam(pt(a),pt(b),r,r,i===7 || i===12 ? steel : tile,false,Math.cos(b)*25.7/r);
    }
    for (const side of [-1,1]) {
      const leg = x+side*15;
      beam([leg,633,-249],[leg+side*4,658,-249],2.3,3,steel);
      beam([leg,640,-253],[x-side*14,658,-253],1.1,2,black);
      box(leg+side*4,657,-244,5,3,3,black);
      light(leg+side*4,657,-240,1.27);
    }
    box(x,619,-234,24,1.3,1.8,steel);
    box(x,620.7,-232,23,.53,1,chrome);
    box(x,636,-239,18,1.1,1.6,black);
    box(x,597,-236,6.7,3,3,black);
    box(x,592,-236,3.9,2,2,steel);
    beam([x,596,-247],[x+14,601,-247],1,1.6,chrome,false);
    beam([x+14,601,-247],[x+23,612,-247],1,1.6,steel,false);
    light(x,595,-231,1.2,blue);
  }
  for (const y of [646,650]) beam([1505,y,-257],[1680,y,-257],1.7,2,steel,false);
}

// The two illuminated tunnels have successive pressure frames, a lit
// inspection gallery and articulated locks on each side of the opening.
function hangar(parts,x,y,width) {
  const { beam, box } = workshop(parts);
  for (let i=0;i<3;i++) {
    const z = -221-i*19;
    const w = width-i*14;
    const top = y-47+i*8;
    box(x,top,z,w-14,2.65,3.1,black);
    box(x,top+2.4,z+3,w-15,1,1.3,steel);
    for (let j=-1; j<=1; j++) box(x+j*14,top+5,z+1,4.3,.84,1,lantern);
    for (const side of [-1,1]) {
      const a = x+side*w;
      beam([a,top+15,z],[a-side*14,top,z],3,3.1,steel);
      box(a,(y+top+15)/2,z,3,(y-top-15)/2,3,black);
      box(a+side*3,top+20,z+4,4.3,3.7,1.6,steel);
      box(a,top+23,z+6,1,3.3,1,amber);
      box(a,y-2,z,6,2.8,4.4,stripes);
    }
  }
  box(x,y-55,-218,width+12,4.6,4.5,black);
  for (let j=-5;j<=5;j++) {
    box(x+j*11,y-55,-211,4.6,2.65,2,steel);
    box(x+j*11,y-55,-208,3.1,.75,1,j%3 ? amber : lantern);
  }
}

function serviceLane(parts,detailed) {
  const { beam, box, light } = workshop(parts);
  const aisle = (x,y,z=0) => [x,555-.02*x+y,z];
  for (let i=0; i<30; i++) {
    const x = 288 + i*34;
    const a = (y,z=0) => aisle(x,y,z);
    const b = (y,z=0) => aisle(x+34,y,z);
    beam(a(3),b(3),3.6,16,steel);
    beam(a(13),b(13),5.6,12,black);
    beam(a(10,13),b(10,13),.81,1.6,chrome,false);
    beam(a(16,13),b(16,13),1.2,1.6,hose,false);
    beam(a(-14,-9),b(-14,-9),.78,1.2);
    beam(a(-14,-9),a(1,-9),.83,1.2);
    const [u,v] = a(2);
    box(u,v,17,5.6,3.2,1.1,i%4 ? steel : stripes);
    light(u+9,v+1,17,1.12);
    if (detailed) {
      // Raised guards along the high walk. The flood lamps, their
      // housings and the glow they throw are all at the same depth.
      beam(a(-7,14),b(-7,14),.65,.78,chrome);
      beam(a(-7,14),a(2,14),.81,.81,steel);
      if (i%3===0) {
        box(u+4,v-8,15,5.7,2.36,1.67,black);
        light(u+4,v-8,17,1.27,lantern);
      }
    }
    if (i%4 === 1) {
      box(u+16,v-9,-12,13,8,8,tile);
      box(u+16,v-9,-3,11.9,5,1.6,black);
      for (let j=-2; j<=2; j++) box(u+16+j*4,v-9,-1,1.1,3.9,1,steel);
      light(u+8,v-18,-3,1.25,blue);
    }
  }
}

// A cargo lift running in the open rack beneath the keel. The receding
// members remain behind its guides and the ship's existing depth buffer.
function serviceTower(parts) {
  const { box, beam, light } = workshop(parts);
  for (const x of [819,888]) {
    for (const dx of [-5,5]) {
      beam([x+dx,417,-32],[x+dx,636,-32],2.7,7,steel);
      beam([x+dx,417,-24],[x+dx,636,-24],.96,1.11,chrome,false);
    }
    for (let y=436; y<=624; y+=27) {
      box(x,y,-21,7.6,3,1.5,y%2 ? paint : black);
      light(x,y,-19,1.08);
    }
  }
  box(853,636,-39,51,8.1,12,black);
  box(853,646,-39,57,3.4,17,steel);
  for (const side of [-1,1]) {
    const foot = 853+side*52;
    beam([853+side*37,605,-46],[foot,648,-13],4,7,steel);
    box(foot,649,-12,13,2.7,8,black);
    light(foot,646,-5,1.2);
    for (let i=1;i<=3;i++) light(foot-side*12*i,643,-14,1.18,lantern);
  }
  for (const x of [819,888]) {
    box(x,628,-27,14,10,8,steel);
    box(x,632,-13,12,2.7,2,stripes);
    light(x,623,-14,1.25,lantern);
  }
  for (let y=434; y<600; y+=39) {
    beam([819,y,-62],[888,y+39,-62],2.7,4,steel);
    beam([888,y,-66],[819,y+39,-66],1.7,3,tile);
    box(854,y,-59,37,2.1,6,black);
  }
  const lift = workshop(parts,2);
  lift.box(853,562,29,28,12,8,steel);
  lift.box(853,560,38,26,7,1.5,black);
  for (let j=-2;j<=2;j++) {
    lift.box(853+10*j,560,40,4.25,4.85,.61,tile);
    lift.light(853+10*j,558,41,1.21,lantern);
  }
  lift.box(853,571,38,26,1.47,1.7,stripes);
  for (const x of [826,880]) lift.box(x,562,39,2.37,11.78,3,paint);
}

// Bearings carry the two arch feet into the crane platform, which rests
// on diagonal braces instead of cantilevering across the open lift well.
function foundations(parts) {
  const { box, beam, light } = workshop(parts);
  for (const [x,y,side] of [[260,515,1],[1333,506,-1]]) {
    const toe = x + side*35;
    const floor = 566-.02*toe;
    beam([x,y-19,-42],[toe,floor,-36],18,24,steel);
    beam([x,y-11,-15],[toe,floor,-8],10.2,1.8,tile);
    beam([x,y-9,-13],[toe,floor,-6],3,1.6,black);
    box(x,y-14,-21,21,12,15,steel);
    box(x,y-16,-4,17,3.2,2.2,stripes);
    box(toe,floor,-8,38,6.1,17,black);
    for (const shift of [-16,16]) light(x+shift,y-10,-2,1.07);
    for (const shift of [-28,28]) {
      box(toe+shift,floor+11,-6,3.8,12,7,steel);
      light(toe+shift,floor-2,12,1.36,lantern);
    }
  }
  // Ribbed support frames run back to the illuminated service spine.
  for (let x=304;x<1296;x+=137) {
    const top = 568-.02*x;
    box(x,top+9,-29,7,13,7,steel);
    for (const j of [-1,1]) beam([x,top+19,-29],[x+27*j,top,-29],2.5,5,steel);
    box(x,top+22,-28,11,3.1,7,black);
    beam([x,top+17,-37],[x+17,top+30,-59],4.3,6,black);
    beam([x+17,top+30,-59],[x+34,top+24,-65],2.29,1.13,chrome);
    box(x+17,top+31,-59,14,2.9,4.9,steel);
    light(x,top+12,-18,1);
  }
  for (let x=345; x<1290; x+=68) {
    const top = 571-.02*x;
    beam([x,top+15,-49],[x+35,top+3,-47],1.53,4,steel);
    beam([x+35,top+3,-47],[x+68,top+14,-48],1.31,4,black);
    beam([x,top+15,-52],[x+68,top+14,-52],1.23,4,black);
    box(x+43,top+11,-41,8,1.43,1,steel);
    light(x+41,top+11,-38,1.01,lantern);
    light(x+46,top+11,-38,1.01);
  }
  // Risers tie the crossover to the loading apron. The far legs meet
  // the recessed wall behind the rail and disappear into the deck haze.
  for (const [x,ground] of [[292,621],[490,584],[712,586],[1135,578],[1332,643]]) {
    const sill = 560-.02*x;
    const w = x === 292 || x === 1332 ? 17 : 10;
    for (const side of [-1,1]) {
      const p = x+side*w;
      beam([p,sill,-68],[p,ground,-68],3.4,7,steel);
      beam([p,sill,-74],[x-side*w,ground,-74],1.64,4,black);
      beam([p,sill,-68],[p+side*12,sill+21,-68],2,3,steel);
      box(p,ground-6,-65,6.1,4,8,black);
      light(p,ground-6,-55,1.22,lantern);
    }
    box(x,ground,-65,w+9,3.41,7,black);
    box(x,sill+15,-61,w+4,2.8,7,steel);
  }
  for (const side of [-1,1]) {
    const toe = 853 + side*44;
    beam([toe,641,-22],[toe+side*15,662,-45],5.4,11,steel);
    box(toe+side*15,662,-41,13,3.9,13,black);
    light(toe+side*15,656,-35,1.26,lantern);
  }
  box(853,657,-43,59,7,13,black);
  for (const x of [807,826,842,867,896]) box(x,656,-27,6,4,1.8,steel);
  for (let x=302;x<1290;x+=34) {
    const y = 574-.02*x;
    beam([x,y-5,-34],[x,y+12,-42],1.83,3,steel);
    light(x,y+3,-27,.92);
  }
  // End shoes and the fasteners retaining each rail.
  for (const [x,y] of [[414,87],[1049,198],[1309,292]]) {
    box(x,y,-21,17,10,4.6,black);
    box(x,y,-14,15,6,1.5,steel);
    for (const side of [-1,1]) light(x+side*10,y,-12,.97,lantern);
  }
}

export function stationMembers(detailed = false) {
  const parts = [];
  parts.lamps = [];
  buildColony(parts);
  overhead(parts,detailed);
  trolley(parts);
  arch(parts,[[222,517],[113,271],[269,124],[421,57]],19,-75,1.2,detailed);
  arch(parts,[[262,510],[165,318],[282,158],[449,76]],15,-136,1,detailed);
  arch(parts,[[296,496],[231,304],[320,186],[487,124]],10,-188,.85);
  arch(parts,[[1018,226],[1220,113],[1433,349],[1330,522]],14,-173,1,detailed);
  craneHouse(parts);
  outerBerths(parts);
  hangar(parts,717,641,61);
  hangar(parts,1143,644,70);
  tankFarm(parts);
  serviceTower(parts);
  serviceLane(parts,detailed);
  foundations(parts);
  return { members:new Float32Array(parts), lamps:new Float32Array(parts.lamps) };
}
