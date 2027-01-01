import {ease} from '../crew/acting.mjs';

function rise(lift,pull,opening){
  // Corner pull during speech can also mean a long vowel. Require
  // a cheek raise before the vowel recruits the orbital muscle.
  return ease(.23,.7,lift)*(.36+.64*ease(.16,.63,pull))*
    (.66+.34*ease(.1,.27,opening));
}

export function support(get,jaw,open,put,add){
  const amount=rise(get('eyeCheekRaise'),get('mouthCornerPull'),jaw)*open*.88;
  put('eyeWiden',get('eyeWiden')*(1.-.73*amount));
  add('eyeSquintInner',.095*amount);
  add('eyeLowerLidUp',.052*amount);
}

// Fall to zero at the margin. The eyelids are already moving over the globe.
export function cheeks(meta,{rest,position}){
  const points=[];
  for(let i=0;i<meta.teeth[0];i++){
    const sign=Math.sign(rest.getX(i));
    const x=Math.abs(1000*rest.getX(i));
    const y=rest.getY(i)*1000-1543;
    const z=rest.getZ(i)*1000-90;
    const region=ease(10,20,x)*ease(58,44,x)*ease(8,4,y)*ease(-28,-19,y)*ease(-18,-10,z)*ease(15,6,z);
    if(!region)continue;
    const mound=Math.exp(-.5*(((x-34)/10.8)**2+((y+3.8)/8)**2+(z/7.9)**2));
    const trough=Math.exp(-.5*(((x-30)/9.4)**2+((y-1.25-.096*(x-30))/3.15)**2+(z/5.7)**2));
    points.push([3*i,sign,region*mound,region*trough]);
  }
  return (b,control,activity)=>{
    const muscle=s=>activity*rise(control('eyeCheekRaise'+s),control('mouthCornerPull'+s),control('jawOpen'));
    const r=muscle('R'),l=muscle('L');
    const scale=.84;
    const p=position.array;
    for(const [i,side,curve,fold] of points){
      const lift=scale*(side<0?r:l);
      const h=lift*curve;
      const x=.001*side*.36*h;
      const y=.001*1.62*h;
      const z=.001*(.82*h+fold*.39*lift);
      p[i]+=x*b[0]+y*b[4]+z*b[8];
      p[i+1]+=x*b[1]+y*b[5]+z*b[9];
      p[i+2]+=x*b[2]+y*b[6]+z*b[10];
    }
  };
}
