// A polyp is only a few pixels across in the near pass. Keep the rim,
// central pit and serrated silhouette even when the interior falls out of focus.
import * as T from '/three/three.module.js';
import {lots} from './draft-kit.mjs';
import {scatter,skin,tau,vec} from './film-forms.mjs';

function calyx(){
  const profile=[[.38,-.62,.61],[.61,.24,.72],[.89,.74,.86],
    [.98,.99,1],[.54,.71,.91],[.11,.4,.63],[.016,.27,.49]];
  const columns=24;
  const bud=skin(profile.length-1,columns,(t,u)=>{
    const [radius,h,light]=profile[Math.round(t*(profile.length-1))];
    const a=u*tau;
    const rib=(.52+.48*Math.cos(8*a))*light;
    const open=1-Math.abs(2*t-1);
    const r=radius*(.83+.32*rib);
    return [r*Math.cos(a),h+rib*open*open*.72,r*Math.sin(a)];
  });
  const colours=[];
  for(const [,,f] of profile){
    for(let j=0;j<=columns;j++)colours.push(f*f,f*f*f,f**4);
  }
  bud.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  return bud;
}

// Use the light and growth baked onto each sculpt. Grow only on the
// exposed side of the near branches and leave dark, shaded hollows bare.
export function colony(scene){
  const random=lots(873),matrices=[],tones=[];
  const up=vec(0,1,0), tilt=new T.Quaternion();
  const p=vec(),n=vec(),size=vec();
  function onBranch(kind,geometry,places){
    if(!['branch','fan','plate','mound'].includes(kind))return;
    const {position,normal,light}=geometry.attributes;
    const coral=kind==='branch'||kind==='fan';
    for(const matrix of places){
      const anchor=p.setFromMatrixPosition(matrix);
      if(Math.abs(anchor.x)>3.44||anchor.z<-.22||anchor.z>3.7)continue;
      const count=coral?46:29;
      for(let j=0;j<count;j++){
        const i=Math.floor(random()*position.count);
        const exposed=light.getX(i), tip=light.getW(i);
        if(exposed<.41||tip+.36*random()<.37)continue;
        p.fromBufferAttribute(position,i);
        n.fromBufferAttribute(normal,i);
        if(n.lengthSq()<.3)continue;
        const vein=Math.sin(64*p.y+17*p.x)*Math.sin(25*p.z+3*p.x);
        p.addScaledVector(n,.0032*vein).applyMatrix4(matrix);
        n.transformDirection(matrix);
        if(n.y<-.57||p.y<.041||p.z<-.26)continue;
        const r=(.0034+.0064*random()**2)*(coral?1:1.22);
        tilt.setFromUnitVectors(up,n);
        size.set(r,r*(.61+.92*random()),r);
        matrices.push(new T.Matrix4().compose(p,tilt,size));
        const tone=coral?new T.Color(0xff8749):new T.Color(0xe6ae72);
        tone.lerp(new T.Color(coral?0xffeed4:0xa3f2d2),.76*random()).multiplyScalar(.67+.37*exposed);
        tones.push(tone);
      }
    }
  }
  function finish(){
    if(!matrices.length)return;
    const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.59,side:T.DoubleSide});
    const bed=scatter(scene,calyx(),material,matrices);
    bed.name='Feeding polyps along the sunlit side';
    bed.castShadow=false;
    tones.forEach((tone,i)=>bed.setColorAt(i,tone));
    bed.computeBoundingSphere();
  }
  return {onBranch,finish};
}
