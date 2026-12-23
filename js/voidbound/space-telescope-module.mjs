import { polygon, facing, plus, minus, between, unit, length } from './model-kit.mjs';
import { earth } from './telescope-pose.mjs';
import { finishes as f } from './space-telescope-finishes.mjs';
import { labelArea, labelAspect } from './space-telescope-labels.mjs';

// The service half of the space telescope, behind the mirrors: the round
// instrument module with its radiators, antenna and thrusters, and the two
// solar wings. We look at it from the side of -Y and +X.
const tau=Math.PI*2, degree=Math.PI/180;
const straight=[[1,0,0],[0,1,0],[0,0,1]];
/** Radius of the instrument module. */
export const hull=.86;
// On the hull at an angle: X runs around it, Y towards the mirrors, Z out.
const around=(angle,z,r=hull)=>{
  const c=Math.cos(angle), s=Math.sin(angle);
  return [[-s,c,0],[0,0,1],[c,s,0],[r*c,r*s,z]];
};
const ring=(kit,profile,finish,options)=>kit.lathe(profile,finish,{sides:144,...options});

// Sheets of foil hang loosely between their seams and never lie flat.
const folds=Array.from({length:7},(_,i)=>{
  const a=2.4*i+.7, k=5.5*1.42**i;
  return [k*Math.cos(a),k*Math.sin(a),1.9*i*i,.0085/1.36**i];
});
function crumple(s,t) {
  let h=0, bend=0;
  for (const [x,y,phase,depth] of folds) {
    const w=x*s+y*t+phase+bend;
    h+=depth*Math.abs(Math.sin(w));
    bend+=.8*Math.sin(.63*w);
  }
  return h;
}
const cushion=v=>(4*v*(1-v))**.32;

function foilHull(kit,z0,z1,panels,finish) {
  const step=tau/panels;
  for (let i=0;i<panels;i++) {
    kit.sheet(26,24,finish,(u,v)=>{
      const a=(i+u)*step, z=z0+(z1-z0)*v;
      const full=cushion(u)*cushion(v);
      const r=hull-.012+full*(.020+crumple(a*hull+i,z));
      return [r*Math.cos(a),r*Math.sin(a),z,a*hull,z];
    });
    kit.within(around(i*step,(z0+z1)/2,hull-.010),()=>{
      kit.block([0,0,.004],[.036,z1-z0+.02,.005],f.tape,.002);
    });
    // Grounding studs hold the foil along each seam.
    for (let k=0;k<4;k++) kit.within(around(i*step,z0+(z1-z0)*(k+.5)/4,hull-.004),()=>kit.cylinder(.010,0,.006,f.steel,12));
  }
}

// One curved door of the equipment bay, with a bevel all around.
function door(kit,a0,a1,z0,z1,finish) {
  const n=14, r0=hull-.012, r1=hull+.016, k=.004;
  const row=(r,da,dz)=>Array.from({length:n+1},(_,i)=>[a0+da+(a1-a0-2*da)*i/n,r,dz]);
  const skin=(lower,upper,slope)=>kit.sheet(n,1,finish,(u,v)=>{
    const [a,r,z]=(v ? upper : lower)[Math.round(u*n)];
    return [r*Math.cos(a),r*Math.sin(a),z,a*hull,z+slope*r];
  });
  const d=k/hull;
  skin(row(r1,d,z0+k),row(r1,d,z1-k),0);
  skin(row(r0,0,z0),row(r1-k,0,z0),1);
  skin(row(r1-k,0,z0),row(r1,d,z0+k),1);
  skin(row(r1,d,z1-k),row(r1-k,0,z1),1);
  skin(row(r1-k,0,z1),row(r0,0,z1),1);
  for (const [a,b] of [[a0,a0+d],[a1,a1-d]]) {
    const p=(angle,r,z)=>[r*Math.cos(angle),r*Math.sin(angle),z];
    kit.face([p(a,r0,z0),p(a,r1-k,z0),p(a,r1-k,z1),p(a,r0,z1)],finish);
    kit.face([p(a,r1-k,z0),p(b,r1,z0+k),p(b,r1,z1-k),p(a,r1-k,z1)],finish);
  }
}
function handrail(kit,x0,y0,x1,y1,z=0) {
  const a=[x0,y0,z+.062], b=[x1,y1,z+.062], axis=unit(minus(b,a));
  kit.rod(plus(a,axis,-.02),plus(b,axis,.02),.0105,f.handrail,16);
  for (const p of [a,b]) {
    kit.block([p[0],p[1],z+.032],[.022,.022,.066],f.aluminium,.003);
    kit.block([p[0],p[1],z+.004],[.046,.046,.008],f.aluminium,.002);
    for (const s of [-1,1]) kit.bolt(p[0]+.015*s,p[1]+.015*s,z+.008,.0045,f.steel);
  }
}
function tag(kit,name,x,y,z,height) {
  const w=height*labelAspect(name);
  kit.block([x,y,z],[w+.006,height+.006,.002],f.aluminium,.0008);
  kit.picture(x,y,z+.0016,w,height,f.label,labelArea(name));
}
function louvres(kit,x,y,w,h,count) {
  kit.block([x,y,.003],[w+.03,h+.03,.008],f.aluminium,.003);
  kit.block([x,y,.0045],[w,h,.007],f.blackBox,.001);
  for (let i=0;i<count;i++) {
    const v=y-h/2+h*(i+.5)/count;
    kit.within([[1,0,0],[0,.82,.57],[0,-.57,.82],[x,v,.012]],()=>kit.block([0,0,0],[w-.006,.72*h/count*1.3,.003],f.aluminium,.001));
  }
}
function connector(kit,x,y,z,r,wire,to) {
  kit.within([...straight,[x,y,z]],()=>{
    kit.cylinder(1.35*r,0,.006,f.aluminium,16);
    kit.cylinder(r,.004,.030,f.brass,18);
    kit.cylinder(1.12*r,.012,.022,f.steel,18);
  });
  if (to) kit.cable([[x,y,z+.028],[x,y,z+.055],...to],.62*r,wire,{sides:8});
}

function equipmentBay(kit) {
  const [z0,z1]=[-1.90,-1.42], bays=8, step=tau/bays;
  for (let i=0;i<bays;i++) {
    const middle=-tau/8+i*step;
    door(kit,middle-step/2+.012,middle+step/2-.012,z0,z1,i%4===2 ? f.whitePaint : f.aluminium);
    kit.within(around(middle,(z0+z1)/2,hull+.016),()=>{
      const w=hull*step/2-.035, h=(z1-z0)/2-.022;
      const drop=x=>-x*x/(2*hull);
      for (const x of [-1,-.5,0,.5,1]) for (const s of [-1,1]) kit.bolt(x*w,s*h,drop(x*w)-.001,.0062,f.steel);
      for (const y of [-.4,.4]) for (const s of [-1,1]) kit.bolt(s*w,y*h,drop(w)-.001,.0062,f.steel);
      if (i===0) {
        tag(kit,'name',.03,.035,.003,.125);
        handrail(kit,-.17,-.13,.19,-.13,-.012);
      } else if (i%2) {
        louvres(kit,0,.05,.26,.20,9);
        tag(kit,'voltage',.0,-.135,.002,.06);
      } else {
        handrail(kit,-.2,-.12,-.2,.12,-.020);
        tag(kit,'optics',.06,.10,.002,.07);
        kit.cylinder(.075,-.004,.010,f.anodized,36);
        kit.boltRing(8,.062,.010,.005,f.steel);
      }
    });
  }
}

function radiator(kit,side) {
  // White paint on the face that looks into the dark. Heat pipes run
  // below it, and shutters control how much of it is open.
  const w=1.06, h=1.02, columns=3;
  kit.within([[1,0,0],[0,0,1],[0,side,0],[0,side*1.13,-1.955]],()=>{
    kit.block([0,0,-.004],[w,h,.018],f.aluminium,.004);
    for (const s of [-1,1]) {
      kit.block([s*(w/2),0,.008],[.030,h+.03,.052],f.aluminium,.005);
      kit.block([0,s*(h/2),.008],[w+.03,.030,.052],f.aluminium,.005);
      for (const t of [-1,1]) kit.block([s*w/2,t*h/2,.012],[.075,.075,.056],f.titanium,.006);
      for (const t of [-1,1]) kit.within([...straight,[s*w/2,t*h/2,.040]],()=>kit.bolt(0,0,0,.013,f.steel));
    }
    const column=(w-.03)/columns, blades=26;
    for (let i=1;i<columns;i++) kit.block([-w/2+.015+i*column,0,.014],[.020,h,.040],f.aluminium,.004);
    for (let c=0;c<columns;c++) for (let i=0;i<blades;i++) {
      // One group stands wide open, as the thermostats would leave it.
      const x=-w/2+.015+(c+.5)*column, y=-h/2+.028+(h-.056)*(i+.5)/blades;
      const tilt=c===1 && i>16 ? 1.12 : .62+.03*Math.sin(5*i+c);
      kit.within([[1,0,0],[0,Math.cos(tilt),Math.sin(tilt)],[0,-Math.sin(tilt),Math.cos(tilt)],[x,y,.024]],()=>{
        kit.block([0,0,0],[column-.030,.033,.0034],f.whitePaint,.001);
      });
      kit.rod([x-column/2+.006,y,.024],[x+column/2-.006,y,.024],.0042,f.steel,8);
    }
    for (let i=0;i<7;i++) {
      const x=-w/2+.09+i*(w-.18)/6;
      kit.rod([x,-h/2+.03,-.022],[x,h/2-.03,-.022],.011,f.aluminium,10);
    }
    for (const x of [-.36,.36]) for (const y of [-.36,.36]) {
      const foot=[x*.86,y,-(1.13-Math.sqrt(hull**2-(x*.86)**2))];
      kit.rod([x,y,-.01],foot,.017,f.carbon,12);
      kit.rod([x,y,-.012],between([x,y,-.012],foot,.22),.024,f.titanium,14);
      kit.rod(between([x,y,-.012],foot,.8),foot,.024,f.titanium,14);
      kit.rod([x*.3,y,-(1.13-hull)],between([x,y,-.012],foot,.15),.011,f.carbon,10);
    }
  });
}

function thrusters(kit,angle) {
  const c=Math.cos(angle), s=Math.sin(angle);
  kit.within([[-s,c,0],[c,s,0],[0,0,-1],[.77*c,.77*s,-2.565]],()=>{
    kit.block([0,0,.035],[.19,.12,.075],f.whitePaint,.008);
    kit.block([0,0,.004],[.23,.16,.012],f.titanium,.004);
    for (const x of [-1,1]) for (const y of [-1,1]) kit.bolt(x*.10,y*.066,.010,.007,f.steel);
    for (const x of [-1,1]) {
      const axis=unit([.75*x,.15,.75]);
      nozzle(kit,facing([.055*x,0,.065],axis),.013,.042,.10);
    }
    tag(kit,'stripes',0,-.035,.073,.016);
  });
}
function nozzle(kit,frame,throat,mouth,depth) {
  const bell=Array.from({length:13},(_,i)=>{ const t=i/12; return [throat+(mouth-throat)*Math.sin(t*1.35)/Math.sin(1.35),.25*depth+depth*t]; });
  kit.within(frame,()=>{
    kit.cylinder(1.9*throat,0,.20*depth,f.steel,24);
    kit.lathe([[1.5*throat,.2*depth],[throat*1.02,.28*depth]],f.steel,{sides:24});
    kit.lathe(bell,f.heatTint,{sides:48,soft:true});
    const rim=bell.at(-1);
    kit.lathe([rim,[rim[0]+.05*mouth,rim[1]],[rim[0]+.05*mouth,rim[1]-.06*depth],[rim[0]-.02*mouth,rim[1]-.08*depth]],f.steel,{sides:48});
    kit.cylinder(.96*throat,.27*depth,.29*depth,f.blackBox,20);
  });
}
function tracker(kit,angle,z) {
  kit.within(around(angle,z,hull+.02),()=>{
    kit.block([0,0,.02],[.20,.17,.05],f.anodized,.006);
    kit.within(facing([0,0,.045],unit([.30,-.42,.86])),()=>{
      kit.lathe([[.062,0],[.062,.12],[.055,.125],[.055,.14],[.070,.15],[.105,.33],[.108,.33],[.108,.336],[.100,.336]],f.whitePaint,{sides:48});
      kit.lathe([[.100,.336],[.060,.16],[0,.158]],f.blackFoil,{sides:48});
      for (const h of [.20,.25,.30]) kit.lathe([[.074+.18*(h-.2),h],[.060+.18*(h-.2),h+.002]],f.anodized,{sides:48});
      kit.cylinder(.05,.15,.165,f.glass,32);
      kit.lathe([[.064,.05],[.067,.052],[.067,.066],[.064,.068]],f.steel,{sides:36});
      kit.within([[0,1,0],[0,0,1],[1,0,0],[.062,0,.085]],()=>kit.block([0,0,.012],[.05,.05,.03],f.blackBox,.003));
    });
    kit.cable([[.07,-.02,.03],[.13,-.03,.05],[.16,.06,.012],[.15,.20,.004]],.008,f.blackWire);
  });
}

function aftDeck(kit) {
  // A machined shoulder closes the hull. The deck behind it carries foil
  // cushions around the main engine.
  ring(kit,[[hull-.02,-2.44],[hull+.012,-2.45],[hull+.012,-2.50],[hull-.004,-2.52],[.785,-2.585],[.765,-2.585],[.755,-2.575],[.72,-2.570]],f.aluminium);
  for (let i=0;i<48;i++) kit.within(around(tau*i/48,-2.475,hull+.012),()=>kit.bolt(0,0,0,.0075,f.steel));
  const parts=8, step=tau/parts, inner=.315, outer=.735;
  for (let i=0;i<parts;i++) {
    kit.sheet(20,18,f.amberFoil,(u,v)=>{
      const a=(i+u)*step+.2, r=inner+(outer-inner)*v;
      const full=cushion(u)*cushion(v);
      return [r*Math.cos(a),r*Math.sin(a),-2.565-full*(.018+1.1*crumple(a*r+3*i,r*1.3)),r*Math.cos(a),r*Math.sin(a)];
    });
    const a=i*step+.2, c=Math.cos(a), s=Math.sin(a), mid=(inner+outer)/2;
    kit.within([[c,s,0],[-s,c,0],[0,0,-1],[mid*c,mid*s,-2.568]],()=>{
      kit.block([0,0,.002],[outer-inner,.030,.006],f.tape,.002);
      for (const x of [-.14,0,.14]) kit.within([...straight,[x,0,.004]],()=>kit.cylinder(.009,0,.006,f.steel,12));
    });
  }
  ring(kit,[[.335,-2.565],[.335,-2.612],[.325,-2.622],[.262,-2.622],[.252,-2.612],[.252,-2.56]],f.titanium);
  kit.within([[1,0,0],[0,-1,0],[0,0,-1],[0,0,0]],()=>{
    kit.boltRing(24,.293,2.622,.0095,f.steel);
    kit.lathe([[.252,2.60],[.21,2.565],[0,2.56]],f.blackFoil,{sides:64});
    nozzle(kit,[...straight,[0,0,2.555]],.052,.175,.27);
    // Fuel lines go around the engine and into the deck.
    for (let i=0;i<4;i++) {
      const a=tau*i/4+.5, p=(r,b,z)=>[r*Math.cos(a+b),r*Math.sin(a+b),z];
      kit.cable([p(.225,0,2.56),p(.215,.02,2.63),p(.15,.25,2.655),p(.10,.5,2.60)],.0085,f.steel,{sides:8});
      kit.within([...straight,p(.225,0,0)],()=>kit.cylinder(.017,2.56,2.585,f.brass,6));
    }
  });
  for (const a of [-115,-25,65,155]) thrusters(kit,a*degree);
  kit.within([[1,0,0],[0,-1,0],[0,0,-1],[0,0,-2.60]],()=>{
    const at=(angle,r)=>[r*Math.cos(angle*degree),-r*Math.sin(angle*degree)];
    // Umbilical panel, purge valves, and a small patch antenna.
    const [x,y]=at(-70,.55);
    kit.within([[.94,.34,0],[-.34,.94,0],[0,0,1],[x,y,0]],()=>{
      kit.block([0,0,.004],[.27,.17,.024],f.anodized,.004);
      for (const i of [0,1,2,3]) connector(kit,-.09+.06*i,.028,.016,.018,i%2 ? f.amberWire : f.whiteWire,
        [[-.10+.06*i,-.06,.07],[-.07+.035*i,-.13,.03],[-.05+.02*i,-.20,.008]]);
      tag(kit,'connectors',0,-.045,.0175,.030);
    });
    for (const [angle,r] of [[20,.60],[32,.60],[110,.56]]) {
      const [u,v]=at(angle,r);
      kit.within([...straight,[u,v,-.02]],()=>{
        kit.cylinder(.030,0,.05,f.aluminium,24);
        kit.cylinder(.020,.045,.085,f.brass,6);
        kit.cylinder(.013,.08,.105,f.steel,16);
      });
    }
    const [u,v]=at(-5,.60);
    kit.within([...straight,[u,v,-.02]],()=>{
      kit.cylinder(.055,0,.03,f.anodized,32);
      kit.lathe([[.045,.03],[.045,.08],[.034,.105],[.012,.118],[0,.12]],f.whitePaint,{sides:36,soft:true});
    });
    const [p,q]=at(135,.55);
    kit.within([[.7,-.7,0],[.7,.7,0],[0,0,1],[p,q,-.01]],()=>handrail(kit,-.13,0,.13,0,0));
    const [l,m]=at(-160,.55);
    kit.within([...straight,[l,m,.0]],()=>tag(kit,'valve',0,0,.012,.04));
  });
}

function antenna(kit) {
  const angle=-128*degree, base=[hull*Math.cos(angle),hull*Math.sin(angle),-2.28];
  const elbow=[1.30*Math.cos(angle),1.30*Math.sin(angle),-2.36], head=[1.62*Math.cos(angle)-.02,1.62*Math.sin(angle),-2.10];
  kit.within(around(angle,-2.28,hull-.01),()=>{
    kit.block([0,0,.03],[.18,.18,.06],f.titanium,.008);
    for (const x of [-1,1]) for (const y of [-1,1]) kit.bolt(x*.068,y*.068,.06,.010,f.steel);
  });
  kit.rod(base,elbow,.030,f.carbon,20);
  kit.rod(between(base,elbow,.05),between(base,elbow,.24),.040,f.titanium,20);
  kit.rod(between(base,elbow,.86),elbow,.040,f.titanium,20);
  kit.rod(plus(elbow,[-.07,.05,0]),plus(elbow,[.07,-.05,0]),.052,f.anodized,28);
  kit.rod(plus(elbow,[-.085,.0607,0]),plus(elbow,[-.068,.0486,0]),.040,f.steel,24);
  kit.rod(elbow,head,.026,f.carbon,20);
  kit.cable([plus(base,[.04,0,.02]),plus(between(base,elbow,.4),[.05,.02,.035]),plus(elbow,[.05,.02,.06]),plus(between(elbow,head,.6),[.04,.02,.02]),head],.008,f.blackWire);
  // It points at Earth.
  kit.within(facing(head,earth),()=>{
    kit.cylinder(.055,-.06,.05,f.anodized,28);
    kit.cylinder(.085,.03,.055,f.titanium,32);
    kit.boltRing(8,.070,.030-.012,.007,f.steel);
    const r=.33, z=x=>.055+.62*x*x;
    const bowl=Array.from({length:19},(_,i)=>[r*i/18,z(r*i/18)]);
    kit.lathe(bowl,f.whitePaint,{sides:96,soft:true});
    kit.lathe(bowl.map(([a,b])=>[a,b-.012]),f.aluminium,{sides:96,soft:true});
    kit.lathe([[r,z(r)-.012],[r+.008,z(r)-.008],[r+.008,z(r)+.002],[r,z(r)+.004]],f.aluminium,{sides:96});
    for (let i=0;i<12;i++) {
      const a=tau*i/12, c=Math.cos(a), s=Math.sin(a), rib=[];
      for (let k=0;k<6;k++) rib.push([.07+(r-.075)*k/5,z(.07+(r-.075)*k/5)-.012]);
      for (let k=0;k<5;k++) {
        const [p,q]=[rib[k],rib[k+1]], h=n=>.034*(1-n/6);
        for (const w of [-.003,.003]) kit.face([[p[0]*c-w*s,p[0]*s+w*c,p[1]],[q[0]*c-w*s,q[0]*s+w*c,q[1]],
          [q[0]*c-w*s,q[0]*s+w*c,q[1]-h(k+1)],[p[0]*c-w*s,p[0]*s+w*c,p[1]-h(k)]],f.aluminium);
        kit.face([[p[0]*c+.003*s,p[0]*s-.003*c,p[1]-h(k)],[q[0]*c+.003*s,q[0]*s-.003*c,q[1]-h(k+1)],
          [q[0]*c-.003*s,q[0]*s+.003*c,q[1]-h(k+1)],[p[0]*c-.003*s,p[0]*s+.003*c,p[1]-h(k)]],f.aluminium);
      }
    }
    for (let i=0;i<3;i++) {
      const a=tau*i/3;
      kit.rod([.28*Math.cos(a),.28*Math.sin(a),z(.28)],[.03*Math.cos(a),.03*Math.sin(a),.34],.006,f.carbon,8);
    }
    kit.lathe([[.05,.33],[.052,.35],[.03,.375],[0,.38]],f.anodized,{sides:32});
  });
}

// The mirror frame stands on the module with twelve struts.
function adapter(kit) {
  ring(kit,[[.80,-1.42],[.905,-1.42],[.912,-1.413],[.912,-1.365],[.905,-1.358],[.875,-1.352],[.865,-1.30],[.835,-1.292],[.80,-1.292]],f.titanium);
  for (let i=0;i<40;i++) kit.within(around(tau*i/40,-1.388,.912),()=>kit.bolt(0,0,0,.009,f.steel));
  kit.lathe([[.80,-1.32],[.62,-1.26],[.60,-.95],[.60,-.30],[.56,-.14],[0,-.12]],f.goldFoil,{sides:72});
  for (const z of [-1.18,-.92,-.60]) kit.lathe([[.605,z-.02],[.632,z-.016],[.632,z+.016],[.605,z+.02]],f.aluminium,{sides:72});
  polygon(6,.68).forEach(([x,y],i)=>{
    const node=[x,y,-.80];
    for (const s of [-1,1]) {
      const a=tau*i/6+s*.36, foot=[.835*Math.cos(a),.835*Math.sin(a),-1.30];
      kit.rod(node,foot,.026,f.carbon,18);
      kit.rod(foot,between(foot,node,.2),.034,f.titanium,18);
      kit.rod(node,between(node,foot,.2),.034,f.titanium,18);
      kit.rod(between(foot,node,.2),between(foot,node,.225),.038,f.steel,18);
    }
  });
  // Cable harnesses climb from the bay to the mirror frame.
  for (const [k,angle] of [-60,0,60,180,-120].entries()) {
    const a=angle*degree, p=(r,z,b=0)=>[r*Math.cos(a)-b*Math.sin(a),r*Math.sin(a)+b*Math.cos(a),z];
    const wires=[f.whiteWire,f.amberWire,f.blackWire,f.whiteWire,f.amberWire];
    for (let w=0;w<5;w++) {
      const d=(w-2)*.018+.045;
      kit.cable([p(.905,-1.485,d),p(.935,-1.455,d),p(.940,-1.39,d),p(.915,-1.28,d),p(.80,-1.06,d),p(.745,-.92,d),p(.80,-.862,d),
        p(1.02,-.835,d),p(1.27,-.81,d),p(1.33,-.70,.6*d)],.0068,wires[(w+k)%5],{sides:7});
      kit.rod(p(.896,-1.515,d),p(.905,-1.475,d),.0088,f.brass,10);
    }
    kit.within(around(a,-1.515,.90),()=>{
      kit.block([.045,0,-.006],[.13,.050,.040],f.anodized,.004);
      for (const s of [-1,1]) kit.bolt(.045+s*.053,0,.014,.006,f.steel);
    });
    for (const [r,z] of [[.945,-1.40],[1.06,-.832]]) {
      const frame=z<-1 ? around(a,z,r) : [[-Math.sin(a),Math.cos(a),0],[Math.cos(a),Math.sin(a),0],[0,0,-1],p(r,z)];
      kit.within(frame,()=>{
        kit.block([.045,0,.002],[.108,.020,.024],f.aluminium,.003);
        for (const s of [-1,1]) kit.bolt(.045+s*.046,0,.014,.005,f.steel);
      });
    }
  }
}

const panel={first:3.42,step:1.60,w:1.52,h:1.12,count:3};
function wing(kit,side,tilt) {
  const c=Math.cos(tilt), s=Math.sin(tilt);
  // X runs out along the boom, Z is the side with the cells.
  kit.within([[side,0,0],[0,c*side,-s*side],[0,-s,-c],[0,0,-2.05]],()=>{
    kit.within([[0,1,0],[0,0,1],[1,0,0],[0,0,0]],()=>{
      kit.lathe([[.235,.84],[.235,.885],[.225,.895],[.18,.90],[.165,.93],[.165,1.02],[.185,1.03],[.185,1.10],[.165,1.11],[.150,1.13],
        [.150,1.52],[.170,1.535],[.170,1.60],[.155,1.615],[.09,1.66],[.075,1.72]],f.anodized,{sides:72});
      for (const [r,a,b,finish] of [[.189,1.035,1.095,f.aluminium],[.174,1.54,1.595,f.aluminium],[.154,1.17,1.18,f.steel],[.154,1.46,1.47,f.steel]]) {
        kit.lathe([[r-.006,a-.002],[r,a+.002],[r,b-.002],[r-.006,b+.002]],finish,{sides:72});
      }
      kit.boltRing(12,.208,.895,.0095,f.steel);
      for (let i=0;i<16;i++) kit.within(around(tau*i/16,1.065,.189),()=>kit.bolt(0,0,0,.0065,f.steel));
      kit.lathe([[.236,.84],[.262,.85],[.262,.872],[.236,.88]],f.titanium,{sides:72});
    });
    kit.within([[1,0,0],[0,1,0],[0,0,1],[1.31,0,.150]],()=>{
      kit.block([0,0,.02],[.20,.10,.05],f.blackBox,.004);
      tag(kit,'voltage',0,0,.046,.055);
    });
    const end=panel.first+panel.count*panel.step;
    kit.rod([1.66,0,0],[end,0,0],.048,f.aluminium,28);
    for (const y of [-1,1]) {
      kit.rod([1.74,.03*y,0],[panel.first-.02,.98*y,0],.022,f.carbon,14);
      kit.rod([1.74,.03*y,0],[1.95,.03*y+.95*y*.127,0],.029,f.titanium,14);
      kit.cable([[1.38,.03*y,.185],[1.50,.05*y,.198],[1.60,.05*y,.190],[1.74,.05*y,.10],[1.95,.045*y,.056],[2.3,.045*y,.050],[2.8,.045*y,.050],[3.5,.045*y,.050],[5,.045*y,.050],[end-.3,.045*y,.050]],.010,y>0 ? f.whiteWire : f.amberWire);
    }
    kit.within([[1,0,0],[0,1,0],[0,0,1],[1.72,0,0]],()=>kit.block([0,0,0],[.12,.17,.10],f.titanium,.01));
    for (let x=2.0;x<end;x+=.4) kit.within([[1,0,0],[0,1,0],[0,0,1],[x,0,.047]],()=>kit.block([0,0,0],[.020,.115,.018],f.steel,.002));
    for (let i=0;i<panel.count;i++) for (const y of [-1,1]) solarPanel(kit,panel.first+i*panel.step,y,i);
  });
}
function solarPanel(kit,x,y,i) {
  const {w,h}=panel, middle=[x+w/2+.02,y*(.065+h/2),0];
  kit.within([[1,0,0],[0,1,0],[0,0,1],middle],()=>{
    kit.block([0,0,-.004],[w,h,.020],f.kapton,.002);
    const first=[[-w/2+.02,-h/2+.02],[w/2-.02,-h/2+.02],[w/2-.02,h/2-.02],[-w/2+.02,h/2-.02]];
    kit.face(first.map(p=>[...p,.0068]),f.cells);
    for (const s of [-1,1]) {
      kit.block([0,s*h/2,0],[w+.012,.016,.032],f.aluminium,.003);
      kit.block([s*w/2,0,0],[.016,h+.012,.032],f.aluminium,.003);
      for (const t of [-1,1]) {
        kit.block([s*(w/2-.035),t*(h/2-.035),.008],[.075,.075,.012],f.titanium,.002);
        kit.within([[1,0,0],[0,1,0],[0,0,1],[s*(w/2-.03),t*(h/2-.03),.014]],()=>kit.bolt(0,0,0,.008,f.steel));
      }
    }
    // Hinges to the boom and to the next panel, and a cable across the gap.
    for (const u of [-.5,.5]) {
      kit.block([u,-y*(h/2+.028),0],[.09,.06,.045],f.titanium,.004);
      kit.rod([u-.06,-y*(h/2+.012),.024],[u+.06,-y*(h/2+.012),.024],.012,f.steel,12);
    }
    if (i<panel.count-1) for (const v of [-.36,.36]) {
      kit.block([w/2+.04,v,0],[.085,.07,.036],f.titanium,.004);
      kit.rod([w/2+.04,v-.05,.02],[w/2+.04,v+.05,.02],.012,f.steel,12);
      kit.cable([[w/2-.05,v*.6,.016],[w/2+.02,v*.6+.01,.045],[w/2+.06,v*.6-.01,.045],[w/2+.13,v*.6,.016]],.007,f.whiteWire);
    }
  });
}

export function serviceModule(kit) {
  adapter(kit);
  equipmentBay(kit);
  ring(kit,[[hull-.012,-1.96],[hull+.020,-1.955],[hull+.020,-1.915],[hull-.012,-1.91]],f.titanium);
  for (let i=0;i<48;i++) kit.within(around(tau*(i+.5)/48,-1.935,hull+.020),()=>kit.bolt(0,0,0,.0065,f.steel));
  ring(kit,[[hull-.02,-1.3],[hull-.02,-2.5]],f.blackFoil,{sides:72});
  foilHull(kit,-2.44,-1.96,8,f.silverFoil);
  aftDeck(kit);
  for (const side of [-1,1]) radiator(kit,side);
  for (const angle of [-26,-42]) tracker(kit,angle*degree,-2.27);
  kit.within(around(-58*degree,-2.2,hull+.012),()=>handrail(kit,0,-.16,0,.16,-.006));
  antenna(kit);
  for (const side of [-1,1]) wing(kit,side,.62);
}
