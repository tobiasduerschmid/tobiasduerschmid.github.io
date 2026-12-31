// A small tuck at each commissure with volume carried into the raised cheek.
// Rest coordinates follow the same tissue through a stretch, purse or turn.
const bell=(x,y,z)=>Math.max(0,1.-x*x-y*y-z*z)**3;
const clamp=x=>Math.max(0,Math.min(1,x));
export function corners(meta,{rest,position}){
  const ring=meta.rings[2];
  const side=(at,sign)=>{
    const indices=[],valley=[],cushion=[],bank=[];
    let crest=at,peak=0;
    for(let i=0;i<meta.teeth[0];i++){
      const x=sign*1000*(rest.getX(i)-rest.getX(at));
      const y=1000*(rest.getY(i)-rest.getY(at));
      const z=1000*(rest.getZ(i)-rest.getZ(at));
      if(x< -11||x>22||Math.abs(y)>24||Math.abs(z)>22)continue;
      // Tucked seam and the round change of plane above the modiolus.
      const crease=bell((x-.8+.14*y)/6.8,(y+.05*x)/3.5,z/8.6);
      const pad=bell((x-5.1)/13.,(y-5.85-.18*x)/13.4,(z-5.)/15.);
      const lower=bell((x-1.8)/7.4,(y+3.9)/7.2,(z-1.)/9.);
      if(crease+pad+lower<1e-5)continue;
      if(pad>peak){peak=pad;crest=i;}
      indices.push(3*i);valley.push(crease);cushion.push(pad);bank.push(lower);
    }
    return (b,strength,parted,tension,activity)=>{
      const fold=activity*1.10*(.20+.93*strength+.19*tension)*(1.-.46*parted);
      const cover=activity*.95*(.07+.91*strength+.30*tension);
      const p=position.array;
      for(let k=0;k<indices.length;k++){
        const i=indices[k],h=cover*cushion[k],g=fold*valley[k],low=cover*bank[k];
        const x=.001*sign*(.39*h+.10*low-.06*g);
        const y=.001*(.46*h+.035*low+.11*g);
        const z=.001*(h+.36*low-g);
        p[i]+=x*b[0]+y*b[4]+z*b[8];
        p[i+1]+=x*b[1]+y*b[5]+z*b[9];
        p[i+2]+=x*b[2]+y*b[6]+z*b[10];
      }
      // Relief in millimetres, from the tucked valley to the cushion.
      return {crest,relief:fold+cover};
    };
  };
  const paths={R:side(ring[0],-1),L:side(ring[ring.length>>1],1)};
  // Use the values the rig actually accepted, after combining the
  // voice with the marks and limiting each muscle to its range.
  return (b,control,activity)=>{
    // The two ends of the lip loop run from her right to her left.
    return ['R','L'].map(side=>{
      const muscle=name=>control(name+side);
      const up=clamp(.71*muscle('mouthCornerPull')+.47*muscle('eyeCheekRaise')+.38*muscle('mouthDimple'));
      const opening=clamp(2.8*control('jawOpen'));
      const tension=clamp(muscle('mouthStretch')+.65*muscle('mouthCornerDepress'));
      return paths[side](b,up,opening,tension,activity);
    });
  };
}
