// Small things kept by the night watch. Distances and bearings follow lantern_room.py.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { sequence } from './sea.mjs';
import { archives } from './reef-archive.mjs';
import { halos } from './detector-water.mjs';

const turn = 2*Math.PI;
const wick = new T.MeshBasicMaterial({ color:new T.Color(10,4.1,.66) });
const honey = new T.MeshBasicMaterial({ color:new T.Color(2,.57,.092) });
const bead = new T.SphereGeometry(1,18,12);

function put(group, shape, surface, x=0, y=0, z=0) {
  const part = new T.Mesh(shape,surface);
  part.position.set(x,y,z);
  group.add(part);
  return part;
}

function pearl(group, x,y,z, r, surface=wick) {
  const part = put(group,bead,surface,x,y,z);
  part.scale.setScalar(r);
  return part;
}

// A shell enclosing a warm pearl, like a bell opening into the water.
function bell({brass,wire}, parent, x,y,z, size) {
  const group = new T.Group();
  group.position.set(x,y,z);
  group.scale.setScalar(size);
  parent.add(group);
  pearl(group,0,0,0,.106).scale.y=.16;
  for (const [level, r] of [[.19,.061],[.155,.087],[-.128,.115]]) {
    put(group,new T.TorusGeometry(r,.012,6,32),brass,0,level).rotation.x=Math.PI/2;
  }
  for (let k=0;k<8;k++) {
    const a=turn*k/8;
    const rib=wire(group,[[.035,.22,0],[.157,.082,.025],[.164,-.04,.02],[.06,-.185,0]],.011);
    rib.rotation.y=a;
  }
  pearl(group,0,.231,0,.046,brass);
  pearl(group,0,-.19,0,.054,brass);
  pearl(group,0,-.257,0,.024,honey);
}

// A pair of swimmers cut from blue shell. The leading one bears the three
// little spots of the swimmer on the child's drawing.
function charm({wire,shell}, parent, x, y, size, roll, marked) {
  const body = new T.Group();
  parent.add(body);
  body.position.set(x,y,0);
  body.scale.setScalar(size);
  body.rotation.z=roll;
  wire(parent,[[x,0,0],[x,y,0]],.005);
  for (const side of [1,-1]) {
    const wing = new T.Shape();
    wing.moveTo(0,.45);
    wing.bezierCurveTo(.18*side,.04,.54*side,.14,.83*side,-.32);
    wing.bezierCurveTo(.38*side,-.14,.2*side,-.20,0,-.46);
    wing.closePath();
    put(body,new T.ExtrudeGeometry(wing,{depth:.03,bevelSegments:2,bevelThickness:.016,bevelSize:.012}),shell);
    wire(body,[[0,.45,.051],[side*.22,.22,.051],[side*.56,.0,.051],[side*.83,-.32,.051]],.023,honey);
    wire(body,[[0,-.46,.012],[side*.32,-.22,.012],[side*.54,-.23,.012],[side*.83,-.32,.051]],.017);
  }
  wire(body,[[0,.42,.055],[0,-.35,.07],[.15,-.8,0],[.09,-1,0]],.023);
  for (const side of [-1,1]) for (let k=0;k<3;k++) {
    wire(body,[[0,.24-.19*k,.05],[.24*side,.08-.13*k,.06],[.68*side,-.19-.023*k,.05]],.009);
  }
  if (marked) for (const [u,v] of [[-.26,0],[-.33,-.115],[-.19,-.105]]) pearl(body,u,v,.068,.046);
}

function hangingLamp(room, kit) {
  const { wire } = kit;
  const mobile = new T.Group();
  room.add(mobile);
  mobile.position.set(-4.28,1.64,-5.215);
  mobile.rotation.y=-1.19;
  mobile.scale.setScalar(.785);
  wire(mobile,[[0,3.45,0],[0,.22,0]],.011);
  kit.bell(mobile,0,0,0,1.25);
  wire(mobile,[[-.28,0,0],[-.21,.12,0],[0,.18,0],[.204,.12,0],[.247,0,0]],.012);
  charm(kit,mobile,-.28,-.66,.302,-.69,true);
  charm(kit,mobile,.247,-1.13,.235,-.53,false);
  return mobile;
}

// Each rigid assembly moves as one. Batch the filigree once, in its local space.
function joinParts(parent) {
  const sets = new Map();
  parent.updateMatrixWorld(true);
  const local = parent.matrixWorld.clone().invert();
  parent.traverse(part => {
    if (!part.isMesh) return;
    if (!sets.has(part.material)) sets.set(part.material,[]);
    sets.get(part.material).push(part);
  });
  parent.clear();
  for (const [material, parts] of sets) {
    const shapes = [...new Set(parts.map(part => part.geometry))];
    const vertices = shapes.reduce((total,g) => total+g.attributes.position.count,0);
    const indices = shapes.reduce((total,g) => total+(g.index?.count ?? 0),0);
    const batch = new T.BatchedMesh(parts.length,vertices,indices,material);
    const ids = new Map(shapes.map(g => [g,batch.addGeometry(g)]));
    for (const part of parts) {
      const id = batch.addInstance(ids.get(part.geometry));
      batch.setMatrixAt(id,part.matrixWorld.premultiply(local));
    }
    batch.perObjectFrustumCulled = false;
    batch.sortObjects = false;
    parent.add(batch);
  }
}

// A colony of sea pens held in a shell collar on the inner wall.
// It has grown to meet the swimmers on the mobile by the second visit.
function seaPens(room, {brass,shell,wire}) {
  const holder = new T.Group(), plume = new T.Group();
  holder.position.set(-3.72,-1.72,-5.16);
  holder.rotation.y = -2.25;
  room.add(holder);
  pearl(holder,0,-.09,.586,.055,brass);
  const bowl = put(holder,new T.SphereGeometry(.21,26,14),shell,0,-.048);
  bowl.scale.set(1,.66,1);
  wire(holder,[[0,-.09,.604],[0,-.22,.23],[0,-.19,.024],[0,0,0]],.031);
  for (const y of [0,-.062]) put(holder,new T.TorusGeometry(.206,.012,8,32),brass,0,y).rotation.x=Math.PI/2;
  const frond = new T.MeshStandardMaterial({
    vertexColors:true,side:T.DoubleSide,roughness:.35,metalness:.17,emissive:0x013e47,emissiveIntensity:.68,
  });
  const stem = new T.MeshStandardMaterial({color:0x084249,roughness:.49,emissive:0x012732,emissiveIntensity:.52});
  const light = new T.MeshBasicMaterial({color:new T.Color(.21,1.51,1.45)});
  // Each hollow blade curls around a spine. It catches the light on the fold.
  for (const [index, [reach, height, depth]] of [[-.58,.81,.04],[-.27,1.25,-.05],[.08,1.43,.11],[.37,1.08,-.08],[.53,.62,.13]].entries()) {
    const at = q => [q*reach+.083*Math.sin(5*q+index)*q, height*q, depth*q+.055*Math.sin(q*7+index)];
    wire(plume,Array.from({length:16},(_,i)=>at(i/15)),.011,stem);
    const count = Math.round(10*height);
    for (let i=0; i<count; i++) for (const side of [-1,1]) {
      const along=(i+.5+.33*side)/count, q=.25+.7*along;
      const [x,y,z]=at(q), fin=new T.PlaneGeometry(1,1,2,10);
      const colors=[], length=(.106+.158*Math.sin(Math.PI*along))*(.8+.15*height);
      const bend=side*(.33+.65*Math.sin(3.2*i+index));
      for (let j=0;j<=10;j++) for (let k=-1;k<=1;k++) {
        const t=j/10, edge=Math.sin(Math.PI*t)**.75, fold=1-Math.abs(k);
        const dx=side*length*(.53*t+.15*Math.sin(Math.PI*t))+.034*k*edge;
        const dy=length*t*(.59+.39*t)+.016*edge*k;
        const dz=length*bend*t+.018*fold*edge;
        fin.attributes.position.setXYZ(j*3+k+1,x+dx,y+dy,z+dz);
        const v=(.18+.82*t)*(.42+.46*fold);
        colors.push(.016*v,.52*v,.63*v);
      }
      fin.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      fin.computeVertexNormals();
      put(plume,fin,frond);
      if ((i+index+(side>0?1:0))%3===1) {
        const p=fin.attributes.position;
        pearl(plume,p.getX(31),p.getY(31),p.getZ(31),.009,i%3===0?honey:light);
      }
    }
    pearl(plume,...at(1),.016,honey);
  }
  joinParts(plume);
  holder.add(plume);
  return (seconds,old) => {
    plume.scale.setScalar(old ? 1.07 : .78);
    plume.rotation.z = .032*Math.sin(seconds*.71);
    plume.rotation.y = .079*Math.sin(seconds*.59);
  };
}

// Tiny motes suspended in the shafts beside the two lamps. The flow is
// smooth at any playback rate. Nothing is respawned as the camera moves.
function motes(room) {
  const random = sequence(2505), points=[], seeds=[];
  for (let i=0;i<196;i++) {
    const left = i<77;
    points.push(left ? -3.9+random()*1.6 : -5.2+random()*2.6,
      -2.25+random()*5.24, left ? -5.2+random()*1.45 : -4.32+random()*5.33);
    seeds.push(random()*turn,.31+.69*random(),random());
  }
  const field=new T.BufferGeometry();
  field.setAttribute('position',new T.Float32BufferAttribute(points,3));
  field.setAttribute('seed',new T.Float32BufferAttribute(seeds,3));
  const clock={value:0}, lift={value:0}, height={value:1080};
  const material=new T.ShaderMaterial({
    uniforms:{clock,lift,height},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec3 seed;
      uniform float clock,lift,height;
      varying vec3 light;
      void main(){
        float t=.39*clock+seed.x;
        vec3 p=position+.19*vec3(sin(t),.66*sin(.8*t+seed.x),.5*cos(.56*t));
        vec4 v=modelViewMatrix*vec4(p,1.);
        float d=min(distance(p,vec3(-4.28,1.64,-5.215)),distance(p,vec3(-4.6,-.9,-2.)));
        float size=height*.044*seed.y/max(1.,-v.z);
        gl_PointSize=max(4.,size);
        gl_Position=projectionMatrix*v;
        vec3 tint=seed.z>.76 ? vec3(.12,.7,1.) : vec3(1.,.52,.126);
        light=tint*lift*(.38+2.8/(.64+d*d))*min(1.,size*size/16.);
      }`,
    fragmentShader:`
      varying vec3 light;
      void main(){
        vec2 xy=gl_PointCoord*2.-1.;
        float r=dot(xy,xy);
        gl_FragColor=vec4(light*(exp(-11.*r)+.06*exp(-3.*r)),1.);
      }`,
  });
  const dust=new T.Points(field,material);
  dust.onBeforeRender=renderer=>{height.value=renderer.getRenderTarget()?.height ?? renderer.domElement.height;};
  room.add(dust);
  return (seconds,strength) => {clock.value=seconds;lift.value=strength;};
}

// Reef lighting patches standard materials on scene creation. A replay
// needs its own pair so it only samples the current reef's light field.
function ornaments(relief) {
  const brass = new T.MeshStandardMaterial({ color:0xad692d, metalness:.81, roughness:.31, emissive:0x502204, emissiveIntensity:.35 });
  const shell = new T.MeshStandardMaterial({ color:0x257e90, side:T.DoubleSide, roughness:.31, metalness:.31, emissive:0x021e26 });
  function wire(group, points, width, material=brass) {
    const curve = new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    return put(group,new T.TubeGeometry(curve,points.length*3,width,6),material);
  }
  brass.normalMap=relief;
  brass.normalScale.setScalar(.32);
  const kit = { brass, shell, wire, pearl, honey, put };
  return { ...kit, bell:bell.bind(null,kit) };
}

export function keepsakes(room,relief) {
  const kit = ornaments(relief);
  const grow = seaPens(room,kit), drift = motes(room);
  const mobile = hangingLamp(room,kit);
  const shelf = new T.Group(), lamps = archives(shelf,kit);
  joinParts(shelf);
  joinParts(mobile);
  room.add(shelf);
  lamps.push({at:mobile.position.toArray(),size:1.12,strength:1.56},{at:[-4.6,-.9,-2],size:1.74,strength:2.5});
  const group = halos(lamps,{ colour:[1,.45,.086] });
  room.add(group);
  const glow = new T.PointLight(new T.Color(1,.46,.13),0,3.6,2);
  glow.position.copy(mobile.position);
  glow.userData.noHaze=true;
  const reading = new T.PointLight(new T.Color(1,.54,.2),0,3.25,2);
  reading.position.set(-5.75,.46,.84);
  reading.userData.noHaze=true;
  room.add(glow,reading);
  const garden = new T.PointLight(new T.Color(.22,.91,1),0,2.1,2);
  garden.position.set(-4.48,-.28,-5.26);
  garden.userData.noHaze = true;
  room.add(garden);
  const starlight = new T.PointLight(new T.Color(1,.47,.113),0,2.58,2);
  starlight.position.set(-4.6,-.78,-2);
  starlight.userData.noHaze=true;
  room.add(starlight);
  return (time, light, old, close) => {
    starlight.intensity = 1.46*close*light;
    garden.intensity = 1.45*close*light;
    grow(time,old);
    drift(time,light*close);
    mobile.rotation.y = -1.16+.095*Math.sin(time*.86);
    glow.intensity=4.4*light;
    reading.intensity=2.85*light;
  };
}
