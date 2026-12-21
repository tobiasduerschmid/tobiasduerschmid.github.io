import { workshop, steel, paint, chrome, hose, stripes, amber, blue, tile, black, lantern } from './yard-beams.mjs';

// The service road runs toward the doors in world space. Project each
// survey mark back into the same drawing as the portal and the hoist.
function approaches({beam,light},door,near) {
  const at = (t,side,height=0) => {
    const d = 1744-460*t;
    const x = (door-836)*1744/1480+near*t+side;
    return [836+x*1480/d,470.5+(195-height)*1480/d,1480-d];
  };
  for (let i=0;i<18;i++) {
    const a = i/18, b = (i+1)/18;
    // The horizontal road's first cross-section axis is vertical.
    beam(at(a,0),at(b,0),2.7,56,steel);
    for (const side of [-1,1]) {
      const edge = side*49;
      beam(at(a,edge,4),at(b,edge,4),1.5,2.2,chrome);
      beam(at(a,side*7,3),at(a+.028,side*7,3),.88,1.2,paint);
      const [x,y,z] = at(a,edge,6);
      light(x,y,z,1.72,i%4 ? amber : lantern);
      if (i%3===0) {
        beam(at(a,edge,2),at(a,edge,14),1.2,1.24,black);
        light(...at(a,edge,15),1.44,lantern);
      }
    }
  }
}

function tunnel(kit,x,w) {
  const {beam,box,light} = kit;
  // Recessed pressure doors. The ribs are in front of the door so that
  // the reveal and the length of the tunnel change with the viewpoint.
  box(x,615,-367,w+3,35,6,black);
  box(x,599,-309,w+4,20,9,steel);
  for (const side of [-1,1]) {
    box(x+side*(w-7),621,-321,12,29,35,steel);
    box(x+side*17,628,-347,17,16,9,tile);
    for (let j=0;j<7;j++) box(x+side*17,614+4*j,-334,16,1.46,2,j===1?lantern:steel);
    for (let j=0;j<3;j++) {
      const px=x+side*(w-8-j*13);
      const z=-240-27*j;
      box(px,625,z,1.41,10,1,amber);
      beam([px,611,z],[px-side*9,603,z],1.37,1.26,lantern);
      light(px-side*4,636,z,2.12,lantern);
    }
  }
  for (const side of [-1,1]) {
    light(x+side*17,628,-313,4.41,lantern);
    light(x+side*(w+5),614,-203,2.82,lantern);
  }
  box(x,631,-325,3.4,12,1.2,amber);
  box(x,640,-287,w*.62,1.31,16,lantern);
  for (let j=-3;j<=3;j++) box(x+7*j,611,-296,2.86,1.1,2,lantern);
}

function bulkhead(kit) {
  const {beam,box,light} = kit;
  for (const [start,end] of [[-60,652],[781,1069],[1217,1730]]) {
    const width = (end-start)/2;
    const mid = start+width;
    box(mid,605,-342,width,48,31,black);
    box(mid,642,-298,width,6,17,steel);
    for (let x=start;x<end-9;x+=43) {
      const span = Math.min(end-x,43);
      const height = 8+4*Math.cos(.31*x);
      box(x+span*.5,604,-296,span*.49,33,6,steel);
      box(x+span*.5,591,-288,span*.41,height,4,tile);
      box(x+span*.5,591,-281,span*.36,height*.72,2.6,black);
      box(x+span*.39,591,-277,span*.18,1.3,1.6,amber);
      box(x+3,614,-274,4.1,25,11,black);
      box(x+4,611,-260,2.2,13,3,steel);
      beam([x,611,-278],[x+11,637,-227],3.2,4.8,steel);
      box(x+11,637,-226,7.1,4.3,6.5,stripes);
      light(x+3,608,-257,1.3,blue);
      light(x+10,634,-218,1.4,lantern);
    }
  }
  for (const y of [559,569,578]) {
    box(835,y,-281,900,3.21,7,black);
    box(835,y-2,-274,900,.86,1.43,chrome);
  }
  for (let x=-10;x<1730;x+=21) {
    box(x,570,-270,8.2,3,1.62,steel);
    box(x,569,-267,5.72,1,1.45,x%3 ? amber : black);
    beam([x,558,-286],[x+11,546,-302],1.75,2.11,steel);
    beam([x+11,546,-302],[x+21,558,-286],1.75,2.11,black);
    light(x+10,555,-277,2.09,lantern);
  }
  tunnel(kit,717,61);
  tunnel(kit,1143,70);
  approaches(kit,717,-297);
  approaches(kit,1143,-527);
}

// Layered utility stacks with radiator fins, inspection galleries and
// pressurised vertical conduits. Every level sits on the same foundation.
function stacks({beam,box,light}) {
  for (let i=0;i<48;i++) {
    const x = -52+38*i;
    const z = -570-149*(.5+.5*Math.sin(i*1.37));
    const height = 8+25*Math.sin(13.48*i)**2+
      (x<376 || x>1341 ? 63*Math.sin(.174*x)**4 : 0);
    const y = 543-height;
    box(x,551,z,23,16,18,black);
    box(x,543-height/2,z,12,height/2,11,i%3 ? steel : black);
    box(x,537-height/2,z+14,8,height/2,3,steel);
    box(x,y+4,z+4,13,3,9,tile);
    for (let j=-1;j<=1;j++) {
      const px = x+5*j;
      beam([px,y+6,z+13],[px,545,z+13],1.4,1.7,j===0?paint:chrome,false);
      light(px,y+6,z+17,1.71,lantern);
    }
    for (let level=0;level<height-5;level+=18) {
      box(x,539-level,z+10,14,2.4,7,black);
      box(x+3,540-level,z+20,6,.83,2.14,amber);
    }
    if (height>30) {
      beam([x,y,z],[x,y-21,z],3.48,3.48,steel,false,.36);
      beam([x,y-20,z],[x,y-31,z],.96,.95,chrome,false);
      light(x,y-32,z,1.48,i%2 ? blue : lantern);
      for (let j=0;j<4;j++) box(x,y-4*j,z,6.2-j,.83,6-j,steel);
    }
  }
}

function pylon({beam,box,light},x,top,bottom,z,w) {
  const span = (bottom-top)/Math.ceil((bottom-top)/(w*2.46));
  for (const sign of [-1,1]) {
    const u = x+sign*w;
    box(u,(top+bottom)/2,z,4.1,(bottom-top)/2,7.9,black);
    box(u,(top+bottom)/2,z+9,1.32,(bottom-top)/2,1.91,steel);
    for (let y=top;y<bottom-1;y+=span) {
      beam([u,y,z],[x-sign*w,y+span,z-4*sign],2.64,2.82,steel);
      box(u,y,z+5,6.8,4,6,steel);
      box(u,y,z+12,4.3,2.52,1.41,black);
      light(u,y,z+14,1.14);
    }
    box(u,bottom,z,12,4,11,stripes);
  }
  box(x,top,z,w+12,7,13,steel);
  box(x,top-3,z+14,w+10,1.7,1.1,paint);
}

function craneSpine({beam,box,light}) {
  const rear = (x,y,d=0) => {
    const t = x-836;
    return [x,171+.278*t-.000075*t*t+y,-38-.214*(x-350)+d];
  };
  for (let x=106;x<1290;x+=40) {
    const r=29-.014*(x-255);
    for (const sign of [-1,1]) {
      beam(rear(x,sign*r),rear(x+40,sign*(r-.56)),3.1,5,black);
      beam(rear(x,sign*r),rear(x+40,sign*(.56-r)),2.06,4.1,steel);
      beam(rear(x,sign*r),rear(x,sign*r,106),1.6,2.79,steel);
    }
    beam(rear(x,r+5),rear(x+40,r+4.44),3.61,4.51,steel);
    beam(rear(x,r+11),rear(x+40,r+10.44),1.41,1.6,chrome,false);
    const [u,v,z] = rear(x,r+5,8);
    box(u,v,z,7,4.27,3.98,black);
    box(u,v,z+7,4.86,1.21,1.38,amber);
    light(u+9,v,z+6,1.42,lantern);
    if ((x-106)%120===0) {
      box(u,v-r*2-11,z+10,9,10,11,steel);
      box(u,v-r*2-11,z+22,7.2,3.2,2,stripes);
      light(u,v-r*2-22,z+14,1.6,blue);
    }
  }
  // Braking struts and hydraulic lines on the near end of the frame.
  for (const [x,y,z] of [[158,291,92],[98,262,188],[24,313,213]]) {
    beam([x,y,z],[x+233,-72,z-43],11.7,13.4,black);
    beam([x+3,y,z+15],[x+236,-72,z-28],2.42,3.2,steel);
    beam([x+16,y,z+19],[x+249,-72,z-24],2,2,chrome,false);
    box(x,y,z,17,14,16,steel);
    box(x,y,z+17,9,4.17,2.4,stripes);
  }
}

function apron(kit) {
  const {box,beam,light} = kit;
  pylon(kit,80,556,682,77,33);
  pylon(kit,239,511,639,-106,22);
  pylon(kit,1348,508,640,-163,20);
  pylon(kit,1546,523,642,-196,14);
  pylon(kit,456,644,734,340,21);
  pylon(kit,299,644,732,340,21);
  box(212,651,344,314,9.42,18,black);
  box(212,642,365,314,1.34,1.6,chrome);
  for (let x=0;x<514;x+=24) {
    box(x,630,344,1.52,12.68,2.2,steel);
    box(x,621,344,12.2,1.2,1.76,steel);
    beam([x,654,342],[x+25,669,337],2,2,steel);
    beam([x,669,338],[x+25,654,337],2,2,black);
    box(x,649,366,6.8,2.42,1.61,steel);
    light(x,649,369,1.55);
    if (x%72===0) light(x,618,343,1.77,lantern);
  }
  for (const x of [110,146,283,307,335]) {
    box(x,629,326,12,11,10,steel);
    box(x,629,338,9,7,1.84,black);
    box(x,631,341,7,1.63,1.2,stripes);
  }
}

export function buildColony(parts) {
  const kit = workshop(parts);
  bulkhead(kit);
  stacks(kit);
  craneSpine(kit);
  apron(kit);
}
