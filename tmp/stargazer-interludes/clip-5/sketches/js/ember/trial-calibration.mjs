// On the small wells a light three-string bow takes the tension. The
// working desk has a heavier indexed bow so the next experiment can
// start from the same settings. All the new metal is fixed to that rig.
import * as T from '/three/three.module.js';
import {pose,put,scatter,tau,vec} from '../film-forms.mjs';

// Polar braces join adjacent vessels below the raised lip. They carry
// the load of the filled wells without making a floor across the channel.
function couplings(parent,vessels,dark,bright) {
  const joints=[],pots=[];
  const matrix=new T.Matrix4();
  for(let i=0;i<vessels.count;i++){
    vessels.getMatrixAt(i,matrix);
    const p=vec().setFromMatrixPosition(matrix);
    if(p.length()>12)continue;
    for(const previous of pots){
      const span=p.distanceTo(previous);
      if(span>4.45)continue;
      const mid=previous.clone().lerp(p,.5);
      const yaw=Math.atan2(previous.z-p.z,p.x-previous.x);
      joints.push(pose([mid.x,-.25,mid.z],[0,yaw,0],[span/4.34,1,1]));
    }
    pots.push(p);
  }
  for(const side of [-1,1]){
    const spine=new T.CatmullRomCurve3([[-.41,.095,.26],[-.19,.033,.159],
      [0,0,.036],[.19,.033,.159],[.41,.095,.26]].map(([x,y,z])=>vec(x,y,side*z)));
    scatter(parent,new T.TubeGeometry(spine,20,.037,7),dark,joints);
  }
  scatter(parent,new T.SphereGeometry(1,16,8).scale(.102,.064,.091),dark,joints);
  scatter(parent,new T.TorusGeometry(.079,.008,8,24).rotateX(Math.PI/2).translate(0,.038,0),bright,joints);
}

function bow(parent,strings,dark,bright) {
  const mounts=[],stops=[],matrix=new T.Matrix4();
  const height=strings.geometry.parameters.height;
  const point=i=>{
    strings.getMatrixAt(i,matrix);
    return vec().setFromMatrixPosition(matrix);
  };
  // Use each actual triplet of threads. Its middle thread stands proud
  // of the other two by the curvature of the vessel.
  for(let i=0;i<strings.count;i+=3){
    const left=point(i),middle=point(i+1),right=point(i+2);
    const normal=middle.clone().multiplyScalar(2).sub(left).sub(right);
    const angle=Math.atan2(normal.x,normal.z);
    mounts.push(pose([middle.x,middle.y-height/2,middle.z],[0,angle,0]));
    for(const p of [left,middle,right])stops.push(pose([p.x,p.y+height/2,p.z],[0,angle,0]));
  }
  const half=point(0).distanceTo(point(2))/2;
  const foot=1.78*half;
  const points=[[-foot,0,.01],[-foot,.67*height,.014],[-1.52*half,.91*height,.019],
    [-half,height,-.022],[0,height+.007,0],[half,height,-.022],
    [1.52*half,.91*height,.019],[foot,.67*height,.014],[foot,0,.01]];
  const arch=new T.CatmullRomCurve3(points.map(p=>vec(...p)));
  scatter(parent,new T.TubeGeometry(arch,30,.014,7),bright,mounts);
  scatter(parent,new T.SphereGeometry(1,10,6).scale(.036,.041,.036),dark,stops);
  scatter(parent,new T.TorusGeometry(.034,.005,5,14).rotateX(Math.PI/2),bright,stops);
  const socket=new T.LatheGeometry([[.082,0],[.079,.06],[.044,.092],[.027,.135],[.02,.145],[.012,.138]]
    .map(p=>new T.Vector2(...p)),12);
  for(const side of [-1,1])scatter(parent,socket.clone().translate(side*foot,0,.01),dark,mounts);
}

// Trace the existing support, including its taper. The graduations are at
// equal heights in the water even where the bow starts to curve inward.
function scales(parent,posts,dark,bright) {
  const major=[],graduations=[],stops=[];
  const up=vec(0,0,1);
  for(const {geometry} of posts){
    const {path,radialSegments,tubularSegments}=geometry.parameters;
    for(let i=0;i<=36;i++){
      const height=.216+1.044*i/36;
      let low=0,high=.82;
      for(let step=0;step<13;step++){
        const u=.5*(low+high);
        if(path.getPointAt(u).y<height)low=u;else high=u;
      }
      const u=.5*(low+high),centre=path.getPointAt(u);
      const j=Math.round(u*tubularSegments);
      const edge=vec().fromBufferAttribute(geometry.attributes.position,j*(radialSegments+1));
      const radius=edge.distanceTo(path.getPointAt(j/tubularSegments));
      const normal=path.getTangentAt(u);
      const index=i%3===0;
      const size=radius+(index?.002:.0006);
      const frame=new T.Matrix4().compose(centre,new T.Quaternion().setFromUnitVectors(up,normal),
        vec(size,size,index?.027:.014));
      // Only the quarters are polished around the full circumference.
      // The shorter ticks need to catch the light only at their ends.
      (i%9===0?major:graduations).push(frame);
      if(index){
        const yaw=Math.atan2(centre.x,centre.z);
        const at=centre.clone().addScaledVector(vec(Math.sin(yaw),0,Math.cos(yaw)),size);
        stops.push(pose(at.toArray(),[0,yaw,0],[.007,.006,i%9?.009:.018]));
      }
    }
  }
  const ridge=new T.TorusGeometry(1,.115,6,24);
  scatter(parent,ridge,dark,graduations);
  scatter(parent,ridge,bright,major);
  scatter(parent,new T.SphereGeometry(1,12,6),bright,stops);
}

function bearings(parent,threads,dark,bright) {
  const sockets=[],braces=[];
  for(const {geometry} of threads){
    const top=geometry.parameters.path.getPointAt(1);
    sockets.push(pose(top.toArray()));
    for(let i=0;i<6;i++){
      braces.push(pose(top.toArray(),[0,tau*i/6,0]));
    }
  }
  const setting=new T.LatheGeometry([[.004,-.045],[.018,-.04],[.027,-.022],
    [.031,.004],[.016,.031],[0,.032]].map(p=>new T.Vector2(...p)),18);
  scatter(parent,setting,dark,sockets);
  const path=new T.CatmullRomCurve3([vec(0,.012,.02),vec(.011,0,.032),vec(.008,-.025,.028),vec(0,-.043,.011)]);
  scatter(parent,new T.TubeGeometry(path,8,.003,5),bright,braces);
}

// Place the collars on the actual moving carriers. The equatorial band
// and the contact patch touched by a fingertip remain unobstructed.
function sliders(carriers,dark,bright) {
  const rims=[],pins=[];
  for(const d of [-1,1]){
    rims.push(pose([0,d*.082,0]));
    for(let i=0;i<6;i++)pins.push(pose([0,d*.083,0],[d>0?0:Math.PI,tau*i/6,0,'YXZ']));
  }
  const claw=new T.CatmullRomCurve3([vec(0,.025,.009),vec(.008,.014,.021),vec(.012,0,.038),vec(0,-.015,.053)]);
  const trace=new T.TubeGeometry(claw,9,.003,5);
  const crown=new T.TorusGeometry(.038,.0039,7,32).rotateX(Math.PI/2);
  const contact=new T.LatheGeometry([[0,-.005],[.022,.003],[.018,.013],[.013,.024],[.006,.03],[0,.03]]
    .map(p=>new T.Vector2(...p)),18);
  const sockets=[pose([0,.083,0]),pose([0,-.083,0],[Math.PI,0,0])];
  for(const bead of carriers){
    const mounting=put(bead,new T.Group());
    mounting.name='Riding cups';
    scatter(mounting,trace,bright,pins);
    scatter(mounting,crown,bright,rims);
    scatter(mounting,contact,dark,sockets);
  }
}

export function calibratedWells(scene) {
  const measure=scene.getObjectByName('Three measures');
  const vessels=scene.getObjectByName('Fluted vessel');
  const strings=scene.children.find(o=>o.isInstancedMesh&&o.geometry.type==='CylinderGeometry'
    &&o.count===3*(vessels.count-1));
  const tubes=measure.children.filter(o=>o.geometry?.type==='TubeGeometry');
  const posts=tubes.filter(o=>o.geometry.parameters.path.points[0].y===0);
  const threads=tubes.filter(o=>!posts.includes(o));
  const controls=measure.children.filter(o=>o.isPointLight);
  const bright=posts[0].material,dark=vessels.material;
  const mount=put(scene,new T.Group());
  mount.name='Gauge graduations';
  couplings(mount,vessels,dark,bright);
  bow(mount,strings,dark,bright);
  scales(mount,posts,dark,bright);
  bearings(mount,threads,dark,bright);
  sliders(controls,dark,bright);
}
