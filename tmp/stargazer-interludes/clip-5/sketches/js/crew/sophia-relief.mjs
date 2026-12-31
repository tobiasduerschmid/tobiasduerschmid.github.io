// Millimetres in Sophia's head frame. Build a field fixed to her rest
// surface once, and add it to the actual moving volume before computing
// normals, shadow maps, eyelashes or any subdivision.
const bell=x=>Math.exp(-x*x);
function ease(a,b,x){
  const t=Math.min(1,Math.max(0,(x-a)/(b-a)));
  return t*t*(3-2*t);
}

// At the bottom of the orbit the fibres of the orbicularis gather
// the thin skin into a roll. The groove under it tapers off at both
// tendons. Distinguish the front from the far wall behind the globe.
function lowerLid(meta,rest,side){
  const loop=meta.rings[side];
  const line=loop.slice(0,loop.length/2+1).map(i=>({
    x:rest.getX(i)*1000,y:rest.getY(i)*1000,z:rest.getZ(i)*1000
  })).sort((a,b)=>a.x-b.x);
  const samples=[];
  for(let i=0;i<meta.teeth[0];i++){
    const x=1000*rest.getX(i),y=1000*rest.getY(i),z=1000*rest.getZ(i);
    const u=(x-meta.eyes[side][0]*1000)*(side?-1:1);
    if(u< -11.8||u>13.1||x<=line[0].x||x>=line.at(-1).x)continue;
    const j=line.findIndex(v=>v.x>=x);
    const a=line[j-1],b=line[j],t=(x-a.x)/Math.max(.00001,b.x-a.x);
    const d=a.y+t*(b.y-a.y)-y,back=a.z+t*(b.z-a.z)-z;
    if(d< -1.75||d>15||back>6.4||back< -5.8)continue;
    const breadth=ease(-11.8,-4.,u)*ease(13.1,6.1,u);
    const front=ease(1.45+.42*d,.12+.33*d,back)*ease(.01,.97,d);
    const bed=breadth*front;
    const scale=1.-.0026*(u-.3)*(u-.3);
    const crest=bed*bell((d-2.16*scale)/(1.69*scale));
    const furrow=bed*bell((d-4.91*scale)/(1.15*scale));
    const cheek=bed*bell((d-8.)/3.45)*ease(15,12,d);
    // Round the top of the wet ledge where the cornea pushes forward.
    // The lash roots themselves stay on the traced lower arch.
    const lip=ease(.015,1.09,back)*ease(2.86,1.4,back)*ease(-1.72,-.84,d)*ease(1.6,.2,d);
    const edge=lip*bell((u-.4)/5.4);
    const contact=ease(.003,.48,back)*ease(3.18,1.28,back)*ease(-1.9,-1.12,d)*ease(1.2,.065,d)*breadth;
    // Allow the mobile rim to roll down around the convex cornea.
    // Fade on both sides of the wet ledge, not just the tarsal edge.
    const release=ease(-12.,-4.,u)*ease(13.4,8.4,u);
    const roll=ease(-2.6,-.3,d)*ease(8.1,1.4,d)*ease(5.4,2.0,back)*ease(-5.1,-2.0,back)*release;
    const margin=roll*ease(3.9,1.05,d);
    if(Math.max(crest,furrow,cheek,edge,contact)>=.0001){
      samples.push({k:3*i,crest,furrow,cheek,edge,contact,u,roll,margin});
    }else if(roll>=.0001){
      samples.push({k:3*i,crest:0,furrow:0,cheek:0,edge:0,contact:0,u,roll,margin});
    }
  }
  return samples;
}

function effort(pose,side){
  const c=pose.controls??{};
  const cheek=Math.max(pose['cheek'+side]??0,c['eyeCheekRaise'+side]??0);
  const smile=Math.max(pose['lift'+side]??0,c['mouthCornerPull'+side]??0);
  const tighten=Math.max(0,pose.squint??0,c['eyeSquintInner'+side]??0);
  return Math.tanh(2.85*cheek+1.7*smile+1.2*tighten);
}

export function sophiaRelief(meta,{rest,position}){
  if(meta.name!=='SophiaKo'||!meta.sinceHair)return null;
  const sets=[0,1].map(i=>lowerLid(meta,rest,i));
  const p=position.array;
  return (pose,head,compression)=>{
    const m=head.elements;
    const roll=.94,cut=.24,bank=.095,fullness=.69;
    const open=1.-ease(.0,.97,pose.blink??0);
    for(let s=0;s<2;s++){
      const gather=effort(pose,s?'L':'R');
      const depth=(.42*ease(0,.44,pose.wide??0)+.86*gather)*(.59+.41*open);
      const turn=((s?-1:1)*(pose.eyeYaw??0)+(pose.convergence??1.32))*Math.PI/180;
      // The most forward part of the globe travels sideways under
      // the wet margin. Pressure follows it and fades on closure.
      const peak=12.502*Math.sin(turn);
      const pressure=open*ease(0,.33,gather+(pose.wide??0));
      // When she looks up the cornea is farther from the lower lid.
      const pitch=((pose.eyeNod??0)+(s?-1:1)*(pose.slant??0))*Math.PI/180;
      const down=ease(-.94,.48,13.3*Math.sin(pitch));
      // The mobile lid bows around the cornea as the cheek rises.
      // At full closure the native blink takes over from this pull.
      const engaged=compression?.[s]??0;
      for(const {k,crest,furrow,cheek,edge,contact,u,roll:lid,margin} of sets[s]){
        const press=bell((u-peak)/4.46)-.57*bell((u-peak)/10.3);
        const tuck=.58*contact*press;
        const rim=.415*edge+down*((bank-.415)*edge+tuck);
        const arc=engaged?bell((u-0.77*peak-0.98)/6.94):0;
        const bow=engaged?engaged*(0.93*arc-0.22*bell((u+6.)/4.2)+0.22*bell((u-8.)/3.6)):0;
        const sink=engaged*.39;
        const tie=engaged?engaged*0.21*lid*bell((u-7.4)/3.6):0;
        const y=(-bow*lid+gather*(.38*cheek-.08*furrow)-rim*pressure)*.001;
        const rolling=-.27*bow*margin;
        const z=(-tie+rolling+depth*((roll-sink)*crest-(cut+.028*sink)*furrow)+(fullness+.07*sink)*gather*cheek)*.001;
        p[k]+=m[4]*y+m[8]*z;
        p[k+1]+=m[5]*y+m[9]*z;
        p[k+2]+=m[6]*y+m[10]*z;
      }
    }
  };
}
