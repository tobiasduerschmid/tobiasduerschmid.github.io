// One growth pattern for the editable curves and the two player densities.
// Arc lengths are measured on each fitted rim in metres.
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
    const {a,b,from,span}=edges.find(x=>point<x.from+x.span);
    return {a,b,t:(point-from)/span};
  };
}

export function follicles(key,rings,points,master){
  let seed=143;
  const random=()=>((seed=Math.imul(48271,seed)>>>0)/4294967296);
  const long=['sophia','mara'].includes(key);
  const strands=[];
  for(let side=0;side<2;side++){
    const sign=side?1:-1;
    for(const upper of [true,false]){
      const root=margin(points,rings[side],upper);
      const n=upper?(master?115:73):(master?51:29);
      const extension=upper?(long?.00743:.00541):.00484;
      // Wet fibres gather in small fans. The two rows have different
      // curl and taper, but roots remain distributed over the entire lid.
      const fans=upper?(long?19:24):15;
      const offset=side?.61:.14;
      const arch=t=>Math.pow(Math.sin(Math.PI*t),.49);
      for(let j=0;j<n;j++){
        const raw=(j+random())/n;
        const t=.03+.893*raw;
        const out=side?t:1-t;
        const travel=fans*raw+offset+.232*Math.sin(21*raw+1.28*side);
        const tuft=Math.floor(travel);
        const center=travel-tuft-.5;
        const curve=.713*Math.sin(6.2721*tuft+.401*tuft*tuft)+.287*Math.sin(5.57*tuft);
        const comb=.677*Math.sin(4.14*tuft+.912)+.323*Math.sin(3.7*tuft);
        const broad=Math.exp(-center*center/.086);
        const fall=arch(t);
        const fan=upper?.174:.341;
        const shade=upper?(.418+.378*random()+.359*broad):(.183+.762*random()+.412*broad);
        const growth=upper?(.46+.791*out+.053*out*out):(.443+.733*out);
        const length=extension*shade*growth*fall*(1.+fan*curve);
        // Near the outer corner the upper tips sweep towards the temple
        // before curling up. A few longer fibres cross shorter neighbours.
        const outer=out*out*out;
        const tangent=upper?(-.221+.501*out+.721*outer):(-.539+1.396*out);
        const spread=sign*(tangent+.158*curve+.238*(random()-.5))-(upper?.45:.825)*center;
        const thickness=(.558+.299*random()+.503*broad)*(upper?(long?.000075:.000053):.000047)*(master?1.:1.36);
        const bend=upper?.696-.153*outer+.253*comb+.112*broad:-.503-.326*comb;
        const hinge=upper?1.259+.149*fall-.159*out:0;
        const sweep=(upper?.171:.142)*sign*(.364+out+.423*curve);
        const incline=(upper?-.052-.365*outer:-.275)+(upper?.26:.414)*comb;
        strands.push({...root(t),length,spread,thickness,bend,upper,hinge,sweep,incline});
      }
    }
  }
  return strands;
}


export function strandShape({length,spread,bend,upper,sweep=0,incline=0},segments){
  const knots=[];
  for(let j=0;j<=segments;j++){
    const u=j/segments;
    const x=length*(spread+sweep*u)*u;
    const y=j===0?0:(upper?.000214:-.000312)+length*(bend*u+incline)*u;
    const z=j===0?0:.00034+length*(.991-.244*u)*u;
    knots.push({x,y,z,dx:spread+2.*sweep*u,dy:2*bend*u+incline,dz:.991-.488*u});
  }
  return knots;
}
