// A shaft is measured in metres. The clearance limits use millimetres.
import * as T from '/three/three.module.js';

// The hair emerges towards the front of the socket before bending
// into its tuft. Short shafts cannot reach as far sideways as full ones.
function guideRoot(knots,C,S,weight,near){
  if(weight<=0)return;
  const last=knots.length-1;
  let {x,y,z}=knots[0];
  for(let k=1;k<=last;k++){
    const p=knots[k],a=knots[k-1];
    const dx=p.x-x,dy=p.y-y,dz=p.z-z;
    x=p.x;y=p.y;z=p.z;
    const length=Math.hypot(dx,dy,dz);
    const forward=dx*S+dz*C;
    const bend=weight*(1.-T.MathUtils.smoothstep((k-.5)/last,.17+.36*near,.70+.23*near));
    const lean=(.87+.51*near)*bend*(length-.47*forward);
    const bx=(1.-.37*bend)*dx+lean*S;
    const by=(1.-.12*bend)*dy;
    const bz=(1.-.37*bend)*dz+lean*C;
    const ratio=length/Math.max(1.e-10,Math.hypot(bx,by,bz));
    p.x=a.x+ratio*bx;
    p.y=a.y+ratio*by;
    p.z=a.z+ratio*bz;
  }
  knots.forEach((p,i)=>{
    const a=knots[Math.max(0,i-1)],b=knots[Math.min(last,i+1)];
    p.dx=b.x-a.x;p.dy=b.y-a.y;p.dz=b.z-a.z;
  });
}

// The fitted skin stretches over the original groom in a wide look.
// Constrain each shaft in its own vertical plane as the upper lid turns.
// Swing at the actual root and keep every original segment length.
export function pivotingLashes(eyes,strands,chance){
  const origin=new T.Vector3(),shift=new T.Vector3(),tip=new T.Vector3();
  const fan=new T.Matrix3(),bearing=new T.Matrix3(),frame=new T.Matrix3(),inSkull=new T.Vector3();
  const state={swing:frame,offset:shift};
  const smooth=T.MathUtils.smoothstep;
  function bind(){
    for(const strand of strands){
      const {out,side,knots}=strand;
      const yaw=(side?1:-1)*1.68*(out-.49);
      const C=Math.cos(yaw),S=Math.sin(yaw);
      let length=0;
      for(let j=1;j<knots.length;j++){
        const p=knots[j],q=knots[j-1];
        length+=Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);
      }
      const rim=1.-smooth(Math.abs(out-.62),.025,.38);
      const fall=.67+.38*rim+.18*(chance(Math.round(out*20000),18)-.5);
      const near=1.-smooth(out,.38,.52);
      const soft=1.-smooth(length,.0029,.006);
      const pinch=smooth(out,.71,.93);
      const lead=yaw+(side?1:-1)*(strand.row ? .41 : .47)*near;
      const weight=Math.min(1.,near+.44*pinch+.56*soft);
      const rest=weight?knots.map(k=>({...k})):null;
      strand.bind={C,S,fall,length:length*1000,guideC:Math.cos(lead),guideS:Math.sin(lead),
        curl:0.6832*(1.+0.28*(2.*chance(Math.floor(out*19),72)-1.)),
        near,weight,rest,previous:0,scatter:.124*(chance(Math.round(out*32000),51)-.5)};
    }
  }
  // The fitted roots and shafts are calibrated together at rest.
  // The two rows on one lid share the motion of its leading card.
  bind();
  const pressure=[0,0];
  const cards=new Map(strands.map(({a,side})=>[a,side]));
  function prepare(turns,blink,controls){
    pressure.fill(0);
    for(const [a,side] of cards){
      const m=turns.get(a).elements;
      // Squared chord of the rotation. Rigid motion of the skull cancels.
      pressure[side]=Math.max(pressure[side],3.-m[0]-m[4]-m[8]);
    }
    for(let i=0;i<2;i++){
      // Widening and a blink can turn the same card in opposite
      // directions. Keep the roots clear while those rotations cancel.
      const side=i?'L':'R';
      const open=controls?.['eyeWiden'+side]??0;
      const raised=controls?.['eyeCheekRaise'+side]??0;
      const load=smooth(Math.max(open,raised),.002,.105);
      const swing=smooth(Math.sqrt(pressure[i]),.001,.138);
      pressure[i]=Math.max(load,swing,smooth(blink,.004,.19));
    }
  }
  function rotate(strand,turned,blink,at,head,skull){
    const {knots,out,side,row,bind:{C,S,fall,length}}=strand;
    const amount=row?pressure[side]:Math.max(0.96,pressure[side]);
    const bind=strand.bind;
    if(bind.rest&&bind.previous!==amount){
      for(let i=0;i<knots.length;i++)Object.assign(knots[i],bind.rest[i]);
      guideRoot(knots,bind.guideC,bind.guideS,bind.weight*amount,bind.near);
      bind.previous=amount;
    }
    if(!amount)return null;
    origin.copy(knots[0]).applyMatrix3(turned);
    tip.copy(knots.at(-1)).applyMatrix3(turned).sub(origin);
    const radial=S*tip.x+C*tip.z;
    const reach=Math.hypot(tip.y,radial);
    const pitch=Math.atan2(tip.y,radial);
    const small=1.-smooth(length,2.45,5.2);
    let turn,fanOut=0;
    if(row){
      const inner=1.-smooth(out,.38,.56);
      // As the upper lid rolls over them the inner lower hairs lie
      // against the cheek, away from the advancing lid.
      const press=inner*smooth(blink,.45,.92);
      const limit=.96-.44*small-.27*inner+.38*press;
      turn=Math.min(.19*press,pitch+limit);
    }else{
      const roll=smooth(blink,.025,.99);
      inSkull.copy(at).sub(head).applyMatrix3(skull).add(origin);
      const height=1000*(inSkull.y-eyes[side][1]);
      const pushed=smooth(height,1.6,5.9);
      const tuck=smooth(out,.19,.33)*(1.-smooth(out,.83,.98));
      const turnOut=.82*(pitch+fall)*smooth(reach,.0006,.0034);
      const risk=smooth(height,3.,5.4)*(1.-smooth(length,4.95,8.4));
      const open=Math.max(small*pushed,risk)*tuck*Math.max(0,pitch+pushed*(.145+.49*(1.-smooth(length,3.6,5.2))));
      turn=.91*open+roll*(turnOut-.91*open);
      turn=Math.min(turn,pitch+(.51-.28*small+.53*smooth(out,.4,.56)));
      // Long hairs arch clear of the tarsal plate. They move in
      // tufts and give way as the lid rolls over the cornea.
      const free=smooth(length,3.9,6.7)*smooth(reach,.002,.0055);
      const tuft=smooth(out,.27,.46)*(1.-smooth(out,.84,.97));
      const aim=0.35+.42*smooth(length,4.75,7.55)+.33*bind.scatter;
      const slack=Math.max(0.,aim-pitch+turn);
      turn-=bind.curl*free*tuft*(1.-roll)*Math.min(slack,0.6);
    }
    turn=amount*T.MathUtils.clamp(turn,-.85,1.21);
    if(!row){
      // Steer the tip around the curved tarsus after the lid rolls.
      // The existing tuft still sets the curl and local variation.
      const ahead=Math.cos(turn)*radial+Math.sin(turn)*tip.y;
      const sideways=C*tip.x-S*tip.z;
      const tuck=smooth(out,.32,.51)*(1.-smooth(out,.82,.98));
      const sweep=amount*(.14+.45*smooth(blink,.08,.91));
      const angle=Math.atan2(sideways,ahead);
      const correction=(side?1:-1)*.045+bind.scatter-angle;
      fanOut=T.MathUtils.clamp(correction,-1.4,1.4)*sweep*tuck*smooth(length,2.3,4.9);
    }
    if(Math.abs(turn)+Math.abs(fanOut)<1.e-5)return null;
    const c=Math.cos(turn),s=Math.sin(turn),t=1.-c;
    // Rotate around the local horizontal axis (C,0,-S).
    bearing.set(c+C*C*t,S*s,-C*S*t,  -S*s,c,-C*s,  -C*S*t,C*s,c+S*S*t);
    if(fanOut){
      const cs=Math.cos(fanOut),sn=Math.sin(fanOut);
      bearing.premultiply(fan.set(cs,0,sn,0,1,0,-sn,0,cs));
    }
    frame.multiplyMatrices(bearing,turned);
    shift.copy(knots[0]).applyMatrix3(frame);
    shift.subVectors(origin,shift);
    return state;
  }
  return {prepare,rotate};
}
