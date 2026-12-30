// Where the Architects hang round the ring on two evenings with years between
// them. For the first light they stand in rows, as Architects do: at arm's
// length, some hand in hand, with gaps. For the green world they have come as
// friends, in knots of two to five round whoever tells the news.
import * as T from '/three/three.module.js';
import {lots} from './film-lots.mjs';
import {shore} from './film-shore.mjs';
import {vec} from './film-optics.mjs';
import {standing,towards} from './film-attitude.mjs';

const middle=vec(.4,1.4,.3);
/** Points of a body that must not lie in somebody else's: shoulders, root and end of the tail. */
const behind=[1.35,2.25];
function reaches({place,turn,size}) {
  return behind.map(z=>vec(0,0,z*size).applyQuaternion(turn).add(place));
}

/** Tells whether there is room for ONE among those who are here already. KEEP: [{at,radius}], places that stay free. */
function roomFor(one,others,keep) {
  if(keep.some(({at,radius})=>one.place.distanceTo(at)<radius+.6*one.size||one.tail.some(p=>p.distanceTo(at)<radius)))return false;
  return others.every(other=>{
    if(other===one.partner)return true;
    const near=one.size+other.size;
    if(one.place.distanceTo(other.place)>4*near)return true;
    return one.place.distanceTo(other.place)>.90*near&&one.tail.every(p=>p.distanceTo(other.place)>.82*other.size)
      &&other.tail.every(p=>p.distanceTo(one.place)>.82*one.size);
  });
}

function someone(rnd,a,d,h,{size,yaw=0,climb,roll}) {
  const place=vec(...shore(a,d,h));
  const one={place,size,yaw:towards(place,middle)+yaw,climb,roll,lot:rnd(),second:rnd(),number:400+Math.floor(rnd()*4000)};
  one.turn=standing(one.yaw,climb,roll);
  one.tail=reaches(one);
  return one;
}
// The bank is an oval and the galleries are a circle. At the long ends the rows close up.
const stepAt=a=>2.5-.95*Math.cos(a)**4;

// On the far bank they lean lower over the ring: from the landing one sees their backs with the lamps, not only the edge of a wing.
const leaning=(a,lot)=>-.30-.26*lot-.24*Math.max(0,Math.sin(a));

function inRows(rnd,add) {
  for(const [row,count] of [[0,27],[1,29],[2,33],[3,36]]) {
    let gap=0;
    for(let i=0;i<count;i++){
      const a=Math.PI*2*(i+.5*(row%2))/count+.05*(rnd()-.5);
      if(gap-->0)continue;
      if(rnd()<.13)gap=rnd()<.4?1:0;
      const high=row===0&&rnd()<.22;
      const one=someone(rnd,a,.15+stepAt(a)*row+.35*(rnd()-.5),1.42+.30*row+(high?1.35:0)+.42*rnd(),{
        size:.78+.34*rnd(),yaw:.34*(rnd()-.5),climb:leaning(a,rnd()),roll:.24*(rnd()-.5)});
      if(rnd()<.30){
        // Two who came together. The second hangs at the wing of the first.
        const size=.72+.3*rnd(), wide=.86*(one.size+size), r=Math.hypot(one.place.x,one.place.z);
        const other=someone(rnd,a+wide/r,.15+stepAt(a)*row,0,{size,yaw:-.18,climb:one.climb+.1*(rnd()-.5),roll:0});
        other.place.y=one.place.y+.3*(rnd()-.5);
        other.tail=reaches(other);
        other.partner=one;
        if(add(one)&&add(other))one.partner=other;
        continue;
      }
      add(one);
    }
  }
}
/** KNOTS of friends. LIFT: how much higher each row hangs than the one before. */
function inKnots(rnd,add,{knots=46,rows=[0,1,1,2,0,2],lift=.42}={}) {
  for(let knot=0;knot<knots;knot++){
    const a=Math.PI*2*((knot*.618)%1), row=rows[knot%rows.length], many=2+Math.floor(3.4*rnd());
    const heart=vec(...shore(a,.35+stepAt(a)*row+.8*(rnd()-.5),1.5+lift*row+1.25*rnd()*rnd()));
    let first;
    for(let i=0;i<many*3&&(first?.friends??0)<many;i++){
      const size=i&&rnd()<.24?.5+.12*rnd():.76+.36*rnd(), side=(rnd()-.5)*3.6, deep=(rnd()-.3)*2.2;
      const one=someone(rnd,a+side/(heart.length()+1),0,0,{size,yaw:0,climb:leaning(a,rnd()),roll:.3*(rnd()-.5)});
      one.place.copy(heart).multiplyScalar(1+deep/heart.length()).add(vec(-side*Math.sin(a),.85*(rnd()-.4),-side*Math.cos(a)));
      one.place.y=Math.max(2.85+.7*lift*row,one.place.y);
      // Half turned to the ring, half to the friends.
      const ring=towards(one.place,middle), friends=towards(one.place,heart);
      one.yaw=ring+(first?.42*Math.tanh(Math.atan2(Math.sin(friends-ring),Math.cos(friends-ring))):0);
      one.turn=standing(one.yaw,one.climb,one.roll);
      one.tail=reaches(one);
      if(!add(one))continue;
      if(first){one.partner=first;first.partner??=one;first.friends++;}
      else {first=one;first.friends=1;}
    }
  }
}

// Five friends have come out over the ring itself. When the green is there,
// they are the first to turn to the one who asked.
const closest=[[-4.7,3.5,4.1,.95],[-5.9,4.0,1.0,.84],[-3.1,3.2,-1.7,.78],[4.6,3.3,1.2,.92],[2.5,3.3,-2.2,.80]];
function overTheRing(rnd,all) {
  for(const [x,y,z,size] of closest){
    const one=someone(rnd,0,0,0,{size,climb:-.34-.2*rnd(),roll:.2*(rnd()-.5)});
    one.place.set(x,y,z);
    one.yaw=towards(one.place,middle)+.5*(rnd()-.5);
    one.turn=standing(one.yaw,one.climb,one.roll);
    one.tail=reaches(one);
    all.push(one);
  }
}

/** OCCASION is 'light' or 'green'. KEEP: places where nobody may be, [{at,radius}]. */
export function witnessesAt(occasion,keep) {
  const rnd=lots(occasion==='light'?733:2861), all=[];
  // The holders of the ring at its far left stay free, and so does the air over it.
  const free=[...keep,...[-1.2,0,1.2].flatMap(z=>[{at:vec(-11.6,3.2,z),radius:1.5}])];
  const add=one=>roomFor(one,all,free)&&all.push(one);
  if(occasion==='green')overTheRing(rnd,all);
  (occasion==='light'?inRows:inKnots)(rnd,add);
  return all;
}
/** The people of the last evening behind the ones who stand at the ring: knots of friends, higher and higher up to the galleries. */
export function peopleAt(keep) {
  const all=[];
  inKnots(lots(6121),one=>roomFor(one,all,keep)&&all.push(one),{knots:112,rows:[0,1,2,1,3,2,3,2],lift:1.05});
  return all;
}

/** Who looks at what in the hall, for heads now and for eyes later: [from, until, what], in seconds of the film.
 * 'source' is the bronze ball in which a light arrives, 'ring' the open water, 'lamp' the crooked lamp, 'neighbour'
 * whoever hangs beside one, 'camera path' and 'open sea' nobody. The players: maker (our Architect), skeptic, crowd, family (parent and child). */
export const looks={
  maker:[[119.2,127.9,'ring'],[127.9,132.2,'source'],[132.2,137.5,'source'],[137.5,140,'source'],[140,148.6,'ring'],
    [202.6,211.1,'skeptic'],[211.1,223.8,'ring'],[223.8,224.8,'source'],[224.8,229.2,'skeptic'],
    [229.2,238.4,'lamp'],[238.4,242.3,'ring'],[242.3,246.4,'family'],[246.4,254.4,'ring'],
    [254.4,261.9,'open sea'],[261.9,267.6,'lamp'],[267.6,270.7,'open sea']],
  crowd:[[119.2,127.9,'ring'],[127.9,133.9,'source'],[133.9,137.5,'neighbour'],[137.5,140,'source'],[140,148.6,'ring'],
    [202.6,216.5,'skeptic'],[216.5,223.8,'ring'],[223.8,225.6,'source'],[225.6,229.2,'skeptic']],
  skeptic:[[202,203.3,'maker'],[203.3,204.6,'ring'],[204.6,205.6,'crowd'],[205.6,206.8,'maker'],[206.8,208.2,'ring'],[208.2,209.4,'crowd'],
    [209.4,214.6,'seagrass'],[214.6,216.2,'ring'],[216.2,217.4,'crowd'],[217.4,219.6,'ring'],[219.6,221,'maker'],[221,226.2,'ring'],[226.2,228,'maker'],[228,229.2,'ring'],[279.5,284.9,'lamp'],[284.9,286.9,'ring'],[286.9,295.3,'lamp'],[295.3,299.5,'camera path']],
  // The last evening: how the staged groups look at one another stands with them in film-goodbyes.mjs.
  family:[[229.2,242.2,'neighbour'],[242.2,252,'ring']]
};
