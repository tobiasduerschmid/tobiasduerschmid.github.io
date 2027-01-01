// One growth pattern for the editable curves (Blender) and the player.
// Arc lengths are measured on each fitted rim in metres.
//
// What is known of lashes and written down here as numbers: the upper lid
// carries 90 to 150 in two or three rows, the lower 50 to 75; they are
// longest a little outside the middle (upper 8 to 12 mm, lower 5 to 7 mm)
// and shortest towards the nose, where the last sixth of the lid has none;
// a shaft is about a tenth of a millimetre thick and runs out into a point;
// about one in seven is a short one that is still growing. An upper lash
// leaves the rim forwards and down, then curls up; towards the
// temple it sweeps outwards more than up. Lower lashes start down along the lid and bend forwards.
// Neighbours are not parallel, so some cross. And lashes that touch stay
// together (skin oil, tears): two to five lean into one point, which is
// why a lash line seen from a metre away is a row of fine spikes and not
// an even fringe.
//
// Sophia, measured: 147 upper lashes a lid in Asian women of 20 to 29, thicker, lying lower and curling less than Caucasian ones (Na 2006,
// Br J Dermatol 155:1170); mean length 7.5 mm above, 5.6 mm below, four tenths as dense below as above, three of four curled, all lower ones
// curled (Kikuchi 2015, Global Dermatology, Japanese women); 79 to 99 µm thick in Epic's scanned lashes. Longest about a third of the eye's width.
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
// `outer` is the pitch of the tips at the temple: there a lash sweeps outwards rather than up.
export const lashes={
  sophia: {upper:{count:150,length:.0104,leave:-22,reach:80,outer:2,radius:.000043,fan:[-16,80],wild:1},lower:{count:62,length:.0076,leave:-66,reach:-30,radius:.000030,fan:[-26,62],wild:1}},
  mara:   {upper:{count:128,length:.0102,leave:-22,reach:76,outer:34,radius:.000078},lower:{count:46,length:.0056,leave:-54,reach:-16,radius:.000050}},
  malik:  {upper:{count:108,length:.0080,leave:-24,reach:62,outer:20,radius:.000072},lower:{count:36,length:.0045,leave:-52,reach:-14,radius:.000040}},
  captain:{upper:{count:66, length:.0064,leave:-32,reach:34,outer:4,radius:.000058},lower:{count:28,length:.0036,leave:-50,reach:-16,radius:.000036}}
};

const rad=Math.PI/180;

// A slow uneven wave along the lid, about -1 to 1: its three channels change density, length and direction of whole tufts.
function wave(random){
  const terms=[0,1,2].map(()=>[5,9,14].map(f=>[f*(.8+.5*random()),6.283*random()]));
  return (x,channel)=>terms[channel].reduce((sum,[f,phase])=>sum+Math.sin(6.283*f*x+phase),0)/2;
}

// Lashes per point: women's longer lashes meet more often.
const gathering={sophia:3.8,mara:3.2,malik:2.8,captain:2.2};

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
      const {count,length:longest,leave,reach,outer:atTemple=reach,radius,fan:span=upper?[-18,38]:[-10,32],wild=0}=upper?style.upper:style.lower;
      const sway=wild?wave(random):()=>0;
      for(let j=0;j<count;j++){
        // Fraction of the way from the nasal to the temporal corner.
        // WILD: they stand thicker here and thinner there, and whole tufts lean another way or stay short.
        const even=(j+random())/count;
        const out=(upper?.15:.2)+(upper?.82:.75)*(even+wild*.035*sway(even,0)*Math.sin(Math.PI*even));
        const t=side?out:1-out;
        const middle=Math.exp(-(((out-(wild?.70:.6))/(wild?.36:.33))**2));
        const short=random()<.14;
        const length=longest*(.45+.55*middle)*(wild?.62+.48*random():.42+.75*random())*(short?.36+.26*random():1)*(1+wild*.24*sway(even,1));
        const outer=out*out;
        // Yaw towards the temple (degrees): the row fans out from the nose.
        const fan=span[0]+span[1]*out+wild*(upper?9:16)*sway(even,2);
        const yaw=fan+(upper?7:12)*noise();
        const yawTip=yaw+(upper?14:8+wild*34)*(out-.3)+(upper?9:15+wild*14)*noise();
        const pitch=leave+9*noise();
        const pitchTip=reach+(upper?(atTemple-reach)*outer*outer:6*outer)+(upper?19:20)*noise();
        // Two or three rows across a millimetre of rim.
        const seat=random();
        const thickness=radius*(.8+.4*random())*(short?.72:1)*(wild?.6+.4*Math.min(1,Math.max(0,(out-.15)/.3)):1);
        const hinge=upper?1.26+.15*Math.pow(Math.sin(Math.PI*t),.49)-.16*out:0;
        strands.push({...root(.02+.96*t),length,upper,hinge,sign,yaw,yawTip,pitch,pitchTip,
          row:upper?[0,(wild?.0013:.0008)*seat-(wild?.0002:0),-.0002*seat]:[0,-.0005*seat,-.0001*seat],
          thickness,tone:.85+.3*random(),bend:(pitchTip-pitch)/90});
      }
      // Gather neighbours along the rim into points. The longest of a
      // group leads; the others lean to it, the more the nearer their tip.
      const row=strands.slice(-count);
      const mean=(gathering[key]??2.5)*(upper?1:.55);
      for(let from=0;from<count;){
        const size=Math.max(1,Math.min(count-from,Math.round(mean+2.2*noise())));
        const group=row.slice(from,from+size);
        const leader=group.reduce((a,b)=>b.length>a.length?b:a);
        const at=place(points,leader);
        for(const strand of group){
          if(strand===leader)continue;
          const own=place(points,strand);
          // Lashes standing more than a millimetre apart do not meet: pulled together they bent sideways at their roots.
          const offset=at.map((x,i)=>x-own[i]),near=wild?Math.max(0,1-Math.hypot(...offset)/.0016):1;
          strand.gather={leader,offset,pull:((wild?.3:.7)+(wild?.66:.28)*random())*near};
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
