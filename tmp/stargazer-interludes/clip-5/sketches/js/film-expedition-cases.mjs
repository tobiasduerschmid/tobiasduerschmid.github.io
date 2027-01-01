// Watertight instrument cases. The low saddle clasps the spine behind
// the gills, leaving both wing hinges free. Distances are in half-spans.
import * as T from '/three/three.module.js';
import {finishes,saddleShade} from './film-expedition-finish.mjs';
import {ROUND,strokeTable} from './pair-stroke.mjs';
import {pose,put,scatter,tau,vec} from './film-forms.mjs';

// The same individuals carry their own instruments on both sides of the ring.
const surveyors=new Set([7260,2174,2482,2291,4158]);
const collectors=new Set([7334,3343,2410,831,2152,2580]);

// Project along the dial axis so the star and the tiny calibration marks
// have no meridian seam or pinched lettering at the top of the dome.
function crystal(){
  const dome=new T.SphereGeometry(1,48,32);
  const {position,uv}=dome.attributes;
  for(let i=0;i<position.count;i++)
    uv.setXY(i,.5+.5*position.getX(i),.5+.5*position.getZ(i));
  return dome;
}

function satchel(mat,survey){
  const casework=new T.Group();
  casework.name=survey?'Tide compass in its case':'Survey tubes in their case';
  const shell=new T.SphereGeometry(1,32,20), tube=new T.CylinderGeometry(1,1,1,24);
  const piping=new T.TorusGeometry(1,.036,8,56);
  const pieces=new Map();
  function add(shape,finish,at,dimensions,rotation=[0,0,0]){
    const key=shape.uuid+finish.uuid;
    if(!pieces.has(key))pieces.set(key,{shape,finish,parts:[]});
    // The pad meets the back at local y=0, even for a smaller case.
    pieces.get(key).parts.push(pose([at[0],at[1]-.1,at[2]],rotation,dimensions));
  }
  const rim=(finish,at,x,z,gauge)=>add(piping,finish,at,[x,z,gauge],[Math.PI/2,0,0]);
  // A padded foot, rolled copper seam and an overlapping two-piece shell.
  add(shell,mat.binding,[0,.152,0],[.113,.052,.233]);
  // Split saddle with the straps fastened just inside the wing roots.
  for(const side of [-1,1]){
    const x=.094*side;
    add(shell,mat.binding,[x,.160,.001],[.042,.042,.259],[0,.047*side,-.37*side]);
    for(const sign of [-1,1]){
      add(shell,mat.gold,[x,.167,.231*sign],[.030,.018,.027]);
      add(shell,mat.binding,[x,.198,.199*sign],[.029,.054,.031],[-.59*sign,0,0]);
    }
  }
  add(shell,mat.hide,[0,.201,0],[.216,.087,.305]);
  rim(mat.gold,[0,.201,0],.216,.305,.21);
  rim(mat.binding,[0,.227,0],.208,.294,.20);
  add(shell,mat.hide,[0,.246,-.043],[.198,.073,.251]);
  rim(mat.gold,[0,.246,-.043],.197,.25,.085);
  for(const side of [-1,1]){
    const x=.153*side;
    add(shell,mat.binding,[x,.262,-.026],[.034,.046,.206]);
    const strapHeight=(across,z)=>.262+.046*Math.sqrt(1-(across/.034)**2-((z+.026)/.206)**2);
    for(const z of [.088,-.120]){
      const y=strapHeight(0,z);
      add(shell,mat.gold,[x,y,z],[.032,.014,.024]);
      add(shell,mat.lens,[x,y+.012,z],[.015,.005,.013]);
      add(shell,mat.gold,[x,y+.016,z],[.007,.003,.006]);
    }
    // Tight brass thread along the raised edges of the two straps.
    for(let j=-3;j<=3;j++){
      const z=-.016+.020*j;
      add(shell,mat.gold,[x+.02*side,strapHeight(.02,z),z],[.0024,.0025,.0068]);
    }
  }
  add(shell,mat.binding,[0,.256,.193],[.063,.021,.082]);
  add(shell,mat.gold,[0,.275,.218],[.042,.012,.027]);
  add(shell,mat.warm,[0,.291,.218],[.016,.009,.014]);
  if(survey){
    // A nested bezel and two tilted orbits, like the laboratory aperture.
    const seat=[0,.312,-.044];
    add(shell,mat.binding,[0,.301,-.044],[.148,.042,.148]);
    add(crystal(),mat.dial,seat,[.134,.063,.134]);
    rim(mat.gold,seat,.137,.137,.29);
    rim(mat.gold,[0,.326,-.044],.133,.133,.087);
    rim(mat.gold,[0,.349,-.044],.109,.109,.093);
    for(const tilt of [-.68,.68])
      add(piping,mat.gold,seat,[.144,.144,.144],[Math.PI/2+tilt,.5,0]);
    rim(mat.gold,[0,.375,-.044],.032,.032,.081);
    add(shell,mat.pearl,[0,.374,-.044],[.029,.015,.029]);
    for(let i=0;i<12;i++){
      const a=tau*i/12;
      add(shell,i%3?mat.gold:mat.warm,[.126*Math.cos(a),.333,.126*Math.sin(a)-.044],[.011,.011,.011]);
    }
  }else{
    // Recessed crystal rods in a common cradle with locking caps.
    for(const i of [-1,0,1]){
      const x=i*.085, y=i?.305:.322;
      add(tube,mat.lens,[x,y,-.038],[.038,.285,.038],[Math.PI/2,0,0]);
      add(tube,i?mat.blue:mat.amber,[x,y+.026,-.038],[.019,.198,.019],[Math.PI/2,0,0]);
      for(const s of [-1,1]){
        // Two knurled ferrules and a finer band holding the graduated tube.
        add(tube,mat.gold,[x,y,-.038+s*.122],[.042,.052,.042],[Math.PI/2,0,0]);
        add(tube,mat.binding,[x,y,-.038+s*.122],[.043,.013,.043],[Math.PI/2,0,0]);
        for(const z of [.103,.141])
          add(piping,mat.gold,[x,y,-.038+s*z],[.0425,.0425,.084]);
        add(piping,mat.gold,[x,y+.026,-.038+s*.075],[.019,.019,.062]);
        add(shell,mat.binding,[x,y,-.038+s*.151],[.036,.035,.022]);
      }
    }
  }
  for(const {shape,finish,parts} of pieces.values()){
    const piece=scatter(casework,shape,finish,parts);
    piece.userData.instrument=true;
    piece.castShadow=shape===shell&&(finish===mat.hide||finish===mat.binding);
  }
  casework.scale.set(.84,.74,.91);
  return casework;
}

// Sample the two dorsal attachment points using the same stroke rows,
// bend and travel as flex() in pair-stroke. The rigid bezel must not flex.
const spine=vec(), rear=vec(), swim=new T.Vector4();
function seat(pack,motion){
  const {data,width}=strokeTable().image;
  const wave=(t,channel)=>{
    const row=T.MathUtils.euclideanModulo(t,ROUND)*width/ROUND;
    const a=Math.floor(row);
    return T.MathUtils.lerp(data[4*a+channel],data[4*((a+1)%width)+channel],row-a);
  };
  const {x:t,y:power,z:bank,w:look}=motion;
  const strength=power*(1-.8*look), advance=strength*wave(t,2);
  function anchor(z,out){
    const along=z+.2, bend=.30*bank, a=bend*along;
    const h=wave(t-.42*Math.max(0,z+.15),1)+.10*wave(t,3)*along;
    return out.set(.5*bend*along*along*(1-a*a/12),strength*h,z-advance-a*a*along/6);
  }
  anchor(-.22,spine);
  anchor(.22,rear);
  // Follow the crown of the back rather than the chord between the straps.
  // Across all four meshes the centre ridge rises .116–.119 half-spans.
  anchor(0,pack.position);
  pack.position.y+=.122;
  pack.quaternion.setFromUnitVectors(axis,rear.sub(spine).normalize());
}
const axis=vec(0,0,1);

export function expeditionCases({fleet,people,cast:{figure}}){
  const mat=finishes(), compass=satchel(mat,true), rods=satchel(mat,false);
  const lead=put(figure.root,compass.clone());
  // The lamp bearer's lighter day pack keeps the face clear on the return.
  lead.scale.set(.70,.63,.81);
  saddleShade(figure.skin.material,lead.scale);
  const others=[], carriers=[...surveyors,...collectors];
  people.root.traverse(cluster=>{
    if(!cluster.isInstancedMesh)return;
    const {bodyOf,swimOf}=cluster.geometry.attributes;
    let loaded=false;
    for(let i=0;i<cluster.count;i++){
      const id=bodyOf.getW(i);
      if(!surveyors.has(id)&&!collectors.has(id))continue;
      loaded=true;
      const mount=put(fleet,new T.Group());
      mount.name='Field case · '+id;
      mount.matrixAutoUpdate=false;
      const pack=put(mount,(surveyors.has(id)?compass:rods).clone());
      others.push({cluster,i,swimOf,mount,pack});
    }
    if(loaded)saddleShade(cluster.material,compass.scale,carriers);
  });
  return ()=>{
    seat(lead,figure.skin.moving.swim.value);
    for(const {cluster,i,swimOf,mount,pack} of others){
      cluster.getMatrixAt(i,mount.matrix);
      mount.matrixWorldNeedsUpdate=true;
      mount.visible=mount.matrix.getMaxScaleOnAxis()>.01;
      if(mount.visible)seat(pack,swim.fromBufferAttribute(swimOf,i));
    }
  };
}
