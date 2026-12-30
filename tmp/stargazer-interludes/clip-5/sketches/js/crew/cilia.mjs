// One growth pattern for the editable curves (Blender) and the player.
// Arc lengths are measured on each fitted rim in metres.
//
// What is known of lashes and written down here as numbers: the upper lid
// carries 90 to 150 in two or three rows, the lower 50 to 75; they are
// longest a little outside the middle (upper 8 to 12 mm, lower 5 to 7 mm)
// and shortest towards the nose, where the last sixth of the lid has none;
// a shaft is about a tenth of a millimetre thick and runs out into a point;
// about one in seven is a short one that is still growing. An upper lash
// leaves the rim forwards and a little down, then curls up; towards the
// temple it sweeps outwards more than up. Lower lashes point down and out.
// Neighbours are not parallel, so some cross. And lashes that touch stay
// together (skin oil, tears): two to five lean into one point, which is
// why a lash line seen from a metre away is a row of fine spikes and not
// an even fringe.
function margin(points,loop,upper){
  const edges=[],half=loop.length/2;
  let length=0;
  for(let j=0;j<half;j++){
    const k=upper?loop.length-j:j;
    const a=loop[k%loop.length],b=loop[upper?k-1:k+1];
    const span=Math.hypot(...points[a].map((x,i)=>x-points[b][i]));
    edges.push({a,b,from:length,span});
    length+=span;
  }
  return fraction=>{
    const point=length*fraction;
    const {a,b,from,span}=edges.find(x=>point<x.from+x.span)??edges.at(-1);
    return {a,b,t:Math.min(1,(point-from)/span)};
  };
}

// The person's own lashes: count, length (m) at the longest place, the
// pitch at which a lash leaves the rim and the pitch its tip reaches
// (degrees above the horizontal), and the radius of a shaft at its root (m).
export const lashes={
  sophia: {upper:{count:104,length:.0084,leave:-10,reach:46,radius:.000058},lower:{count:52,length:.0050,leave:-30,reach:-52,radius:.000040}},
  mara:   {upper:{count:128,length:.0106,leave:-5, reach:68,radius:.000066},lower:{count:66,length:.0064,leave:-28,reach:-58,radius:.000046}},
  malik:  {upper:{count:102,length:.0080,leave:-8, reach:50,radius:.000060},lower:{count:54,length:.0054,leave:-28,reach:-55,radius:.000042}},
  captain:{upper:{count:90, length:.0074,leave:-12,reach:36,radius:.000054},lower:{count:48,length:.0048,leave:-30,reach:-50,radius:.000038}}
};

const rad=Math.PI/180;

// Lashes per point: women's longer lashes meet more often.
const gathering={sophia:3.4,mara:3.8,malik:2.6,captain:2.4};

export function follicles(key,rings,points){
  let seed=143;
  const random=()=>((seed=Math.imul(48271,seed)>>>0)/4294967296);
  const noise=()=>random()+random()+random()-1.5; // about ±1, bell shaped
  const style=lashes[key]??lashes.captain;
  const strands=[];
  for(let side=0;side<2;side++){
    const sign=side?1:-1;
    for(const upper of [true,false]){
      const root=margin(points,rings[side],upper);
      const {count,length:longest,leave,reach,radius}=upper?style.upper:style.lower;
      for(let j=0;j<count;j++){
        // Fraction of the way from the nasal to the temporal corner.
        const out=(upper?.15:.2)+(upper?.82:.75)*(j+random())/count;
        const t=side?out:1-out;
        const middle=Math.exp(-(((out-.6)/.33)**2));
        const short=random()<.14;
        const length=longest*(.45+.55*middle)*(.8+.28*random())*(short?.36+.26*random():1);
        const outer=out*out;
        // Yaw towards the temple (degrees): the row fans out from the nose.
        const fan=upper?-18+56*out:-10+42*out;
        const yaw=fan+7*noise();
        const yawTip=yaw+(upper?14:8)*(out-.3)+9*noise();
        const pitch=leave+6*noise();
        const pitchTip=reach+(upper?-14*outer:6*outer)+(upper?11:9)*noise();
        // Two or three rows across a millimetre of rim.
        const row=random();
        const thickness=radius*(.8+.4*random())*(short?.72:1);
        const hinge=upper?1.26+.15*Math.pow(Math.sin(Math.PI*t),.49)-.16*out:0;
        strands.push({...root(.02+.96*t),length,upper,hinge,sign,yaw,yawTip,pitch,pitchTip,
          row:upper?[0,.0007*row,-.0002*row]:[0,-.0005*row,-.0001*row],
          thickness,tone:.85+.3*random(),bend:(pitchTip-pitch)/90});
      }
      // Gather neighbours along the rim into points. The longest of a
      // group leads; the others lean to it, the more the nearer their tip.
      const row=strands.slice(-count);
      const mean=(gathering[key]??2.5)*(upper?1:.75);
      for(let from=0;from<count;){
        const size=Math.max(1,Math.min(count-from,Math.round(mean+1.6*noise())));
        const group=row.slice(from,from+size);
        const leader=group.reduce((a,b)=>b.length>a.length?b:a);
        const at=place(points,leader);
        for(const strand of group){
          if(strand===leader)continue;
          const own=place(points,strand);
          strand.gather={leader,offset:at.map((x,i)=>x-own[i]),pull:.62+.3*random()};
        }
        from+=size;
      }
    }
  }
  return strands;
}

function place(points,{a,b,t}){
  return points[a].map((x,i)=>x+(points[b][i]-x)*t);
}

// Centre line of one lash in the head's frame at rest (x to the person's
// left, y up, z forwards), from its root on the rim. The curl is taken up
// mostly in the outer two thirds, as on a real lash.
export function strandShape(strand,segments){
  const knots=freeShape(strand,segments);
  const {gather,length}=strand;
  if(!gather)return knots;
  // Lean to the leader's line at the same distance from the root.
  const fine=24,lead=freeShape(gather.leader,fine);
  const reach=length/gather.leader.length;
  return knots.map((knot,j)=>{
    const u=j/segments,along=Math.min(fine-1e-6,u*reach*fine);
    const k=Math.floor(along),f=along-k;
    const weight=gather.pull*u*Math.sqrt(u);
    const slope=1.5*gather.pull*Math.sqrt(u)*segments/length;
    const mix=name=>lead[k][name]+(lead[k+1][name]-lead[k][name])*f;
    const target={x:mix('x')+gather.offset[0],y:mix('y')+gather.offset[1],z:mix('z')+gather.offset[2]};
    const out={};
    for(const [name,d] of [['x','dx'],['y','dy'],['z','dz']]){
      out[name]=knot[name]+(target[name]-knot[name])*weight;
      // Tangent of the blended line: both tangents, and the growing lean.
      out[d]=knot[d]+(mix(d)*reach-knot[d])*weight+(target[name]-knot[name])*slope/segments;
    }
    return out;
  });
}

function freeShape({length,sign,yaw,yawTip,pitch,pitchTip,row=[0,0,0]},segments){
  const knots=[];
  let [x,y,z]=row;
  const direction=u=>{
    const curl=.35*u+.65*u*u*(3-2*u);
    const a=(yaw+(yawTip-yaw)*u)*rad,b=(pitch+(pitchTip-pitch)*curl)*rad;
    return [sign*Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b)];
  };
  const step=length/segments;
  for(let j=0;j<=segments;j++){
    const [dx,dy,dz]=direction(j/segments);
    knots.push({x,y,z,dx,dy,dz});
    const [mx,my,mz]=direction((j+.5)/segments);
    x+=mx*step;y+=my*step;z+=mz*step;
  }
  return knots;
}
