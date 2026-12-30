// The oblique camera faces a repeater station in the pressure cabin.
// Mounting points are measured in cabin metres. Keep the same pressure wall,
// fit the carriage and switchboard to each seat, and leave the camera alone.
import * as T from '/three/three.module.js';
import {model} from '/js/assets.mjs';
import {canvas} from '/js/light-pass.mjs';
import {corners} from '/js/light-corners.mjs';
import {blur} from '/js/light-blur.mjs';
import {form,grow,hoop,oval,pose,put,scatter,tau,turn,vec} from './film-forms.mjs';

const stations={
  sophia:{
    compass:[-.527,1.273,-1.546],scale:1,outer:.036,carrier:[-.618,1.814,-1.846],
    rail:[.402,1.889,-1.736],roll:-.16,bank:[.397,1.53,-1.336],switches:'single'
  },
  malik:{
    compass:[-.515,1.178,-1.598],scale:1.07,outer:.031,carrier:[-.584,1.765,-1.848],
    rail:[.459,1.826,-1.738],roll:-.19,bank:[.415,1.465,-1.338],switches:'single',standby:true
  },
  mara:{
    compass:[-.426,1.43,-.797],scale:1.12,outer:.066,carrier:[-.665,1.901,-1.857],
    rail:[.515,1.844,-1.747],roll:-.22,bank:[.453,1.551,-1.347],switches:'paired'
  },
  captain:{
    compass:[-.396,1.283,-1.139],scale:1.1,outer:.055,carrier:[-.721,1.813,-1.889],
    rail:[.228,2.03,-1.779],roll:-.325,bank:[.403,1.592,-1.379],switches:'stacked'
  }
};

function mount(parent,name,at,roll=0,yaw=0,pitch=0){
  const item=put(parent,new T.Group(),at);
  item.rotation.set(pitch,yaw,roll,'ZYX');
  item.name=name;
  return item;
}

// Milled corners, with a narrow bevel to pick up either of the two work lights.
function billet(width,height,depth,radius=.007){
  const x=width/2,y=height/2;
  const r=Math.min(radius,.96*x,.96*y);
  const face=new T.Shape();
  face.moveTo(x-r,-y);
  for(const [cx,cy,angle] of [[x-r,r-y,-1],[x-r,y-r,0],[r-x,y-r,1],[r-x,r-y,2]]){
    face.absarc(cx,cy,r,angle*tau/4,(angle+1)*tau/4,false);
  }
  face.closePath();
  const cut=Math.min(.0018,r*.33,depth*.23);
  const geometry=new T.ExtrudeGeometry(face,{
    depth:depth-2*cut,curveSegments:3,bevelSegments:2,bevelSize:cut,bevelThickness:cut
  });
  return geometry.translate(0,0,cut-depth*.5);
}

function panel(parent,material,at,size,radius){
  return form(parent,billet(...size,radius),material,at);
}

function finishes(annex){
  function metal(color,roughness,metalness){
    return new T.MeshStandardMaterial({color,roughness,metalness});
  }
  function luminous(r,g,b){
    return new T.MeshBasicMaterial({color:new T.Color(r,g,b)});
  }
  const stock={};
  for(const name of ['Night alloy','Clear steel','Blue alloy','Rubber','Satin brass',
    'Sapphire','Cord • supply','Cord • earth']){
    const {color,rough,metal:amount}=annex.about.finishes[name];
    stock[name]=metal(color,rough,amount);
  }
  stock['Cabin amber']=luminous(.226,.084,.021);
  stock['Panel ice']=luminous(.003,.327,.399);
  return {stock,bronze:stock['Satin brass'],rim:stock['Clear steel'],seal:stock.Rubber,
    case:stock['Night alloy'],glass:stock.Sapphire,liner:metal(0x484e52,.53,.31),
    graphite:metal(0x40484b,.56,.23),rail:metal(0x66594f,.38,.56),
    cyan:luminous(.003,1.35,1.57),ice:luminous(.002,.49,.59),sleep:luminous(.001,.093,.103),
    teal:luminous(.001,.257,.301),signal:luminous(.008,.327,.302),seaGreen:luminous(.03,.61,.474),
    gold:luminous(2.02,.47,.086),amber:luminous(.54,.153,.039),warm:luminous(3.47,.548,.018),
    filament:luminous(7.17,1.39,.104),tungsten:luminous(9.12,2.48,.389),
    mica:luminous(.52,.094,.017)};
}

// Retain the real mezzanine cable looms and the pickup's concentric brass,
// sapphire and perforated metal parts. The originals keep their source pivots.
function hardware(parent,annex,m,name,pivot,angles){
  const socket=mount(parent,name,[0,0,0]);
  socket.rotation.set(...angles);
  for(const [part,finish] of Object.entries(annex.about.groups[name])){
    form(socket,annex[part],m.stock[finish],pivot.map(v=>-v));
  }
}

function shell(scene,annex,m){
  const wall=mount(scene,'Aft pressure skins',[0,1.445,-2.816],-.12,.08,-.06);
  panel(wall,m.seal,[0,0,-.082],[4.44,2.72,.09]);
  for(let i=-3;i<=3;i++){
    const bay=mount(wall,'Inspection hatch',[i*.589,0,0]);
    panel(bay,i%2?m.graphite:m.liner,[0,0,0],[.566,2.37,.091],.052);
    panel(bay,m.case,[.262,0,.049],[.035,2.44,.045]);
    for(const y of [-.89,.89]){
      panel(bay,m.seal,[0,y,.061],[.439,.302,.03],.026);
      panel(bay,m.liner,[0,y,.072],[.418,.278,.03],.024);
      const vents=Array.from({length:6},(_,k)=>pose([0,y+(k-2.5)*.033,.089],[.31,0,0]));
      scatter(bay,billet(.303,.014,.012),m.case,vents);
    }
  }
  const rack=mount(scene,'Umbilical trays',[-.49,1.245,-2.47],-.106,.066,-.04);
  hardware(rack,annex,m,'14 • Cable bay',[-1.29,1.48,.457],[0,-tau/4,0]);
  for(const side of [-1,1]){
    const spar=mount(scene,'Coved pillars',[side*.812,1.37,-1.832],-.122,-side*.39,-.14);
    panel(spar,m.graphite,[0,0,0],[.22,2.21,.18],.036);
    for(const x of [-.069,.069]){
      panel(spar,m.case,[x,0,.1],[.074,2.11,.046],.022);
      panel(spar,m.rim,[x,0,.125],[.008,2.11,.008]);
    }
    const pull=[[0,-.4,.12],[0,-.33,.184],[0,-.19,.185],[0,.16,.185],[0,.29,.17],[0,.334,.122]];
    grow(spar,m.rail,pull,.016);
    grow(spar,m.seal,pull.slice(1,5),.019);
    for(const y of [-.66,.634]){
      panel(spar,m.case,[0,y,.11],[.16,.061,.055]);
      panel(spar,side<0?m.sleep:m.amber,[0,y,.141],[.065,.007,.005]);
    }
  }
}

// Articulated sockets carry power and data from the wall into the movable
// instruments. The flexible loom hangs below the rigid upper arm.
function carriage(scene,rack,m,wall){
  const socket=rack.localToWorld(vec(0,0,-.086));
  const elbow=socket.clone().lerp(vec(...wall),.61);
  elbow.y+=.135;
  const line=[wall,elbow.toArray(),socket.toArray()];
  grow(scene,m.graphite,line,.037);
  for(const p of line)oval(scene,m.rail,p,[.046,.046,.046],16);
  for(const side of [-1,1]){
    const sag=socket.clone().lerp(vec(...wall),.44);
    sag.x+=side*.024;
    sag.y-=.21;
    grow(scene,side<0?m.stock['Cord • supply']:m.stock['Cord • earth'],
      [wall,sag.toArray(),socket.toArray()],.009);
  }
}

// The observed sector is brighter. At the navigator's station the outer
// ring has all but its northern sector enabled.
function azimuth(rack,m,{outer,standby,switches}){
  hoop(rack,m.ice,{radius:.021,gauge:.0018,at:[0,0,.022],segments:64,sides:8});
  hoop(rack,m.rim,{radius:.077,gauge:.002,at:[0,0,.017],segments:64,sides:8});
  const arcs=standby?[[0,.42,m.cyan],[.42,1,m.teal]]:
    switches==='paired'?[[0,.18,m.cyan],[.18,.42,m.teal],[.42,1,m.cyan]]:[[0,1,m.cyan]];
  for(const [start,end,material] of arcs){
    const shape=new T.TorusGeometry(outer,.0033,8,Math.ceil(80*(end-start)),tau*(end-start));
    form(rack,shape,material,[0,0,.021]).rotation.z=start*tau;
  }
  // The cover is retained by short, overlapping tabs. A full luminous circle
  // otherwise hides the markings as soon as the instrument goes out of focus.
  const tabs=Array.from({length:12},(_,i)=>{
    const angle=(i+.31)*tau/12;
    return pose([outer*Math.cos(angle),outer*Math.sin(angle),.026],
      [0,0,angle],[1,i%3===0?2.55:1,1]);
  });
  scatter(rack,billet(.013,.005,.002),m.seal,tabs);
  const points=Array.from({length:8},(_,i)=>{
    const angle=(i+.45)*tau/8;
    return pose([outer*Math.cos(angle),outer*Math.sin(angle),.028],[0,0,angle]);
  });
  scatter(rack,billet(.013,.006,.001),m.cyan,points);
  const marks=Array.from({length:72},(_,i)=>{
    const a=tau*i/72;
    const radius=outer+.005;
    return pose([radius*Math.cos(a),radius*Math.sin(a),.021],
      [0,0,a],[i%6===0?2:1,i%3===0?1.4:1,1]);
  });
  scatter(rack,billet(.005,.002,.0012),m.ice,marks);
  const cursor=mount(rack,'Bearing',[0,0,.025],standby?1.12:.76);
  panel(cursor,m.ice,[outer*.56,0,0],[outer*.71,.002,.002]);
  oval(cursor,m.cyan,[outer*.77,0,.003],[.004,.004,.002],14);
  if(standby||switches==='stacked')oval(cursor,m.cyan,[.002,0,.003],
    standby?[.01,.008,.003]:[.007,.005,.002],20);
}

function repeater(scene,annex,m,station){
  const {compass,scale,carrier,switches,standby}=station;
  const rack=mount(scene,'Azimuth repeater',compass,-.096,.16,-.127);
  rack.scale.setScalar(scale);
  carriage(scene,rack,m,[-.608,1.475,-2.738]);
  panel(rack,m.graphite,[0,.028,-.067],[.362,.423,.114],.028);
  panel(rack,m.rim,[0,.025,-.023],[.332,.337,.024],.027);
  panel(rack,m.seal,[0,.025,-.016],[.321,.327,.025],.023);
  panel(rack,m.glass,[0,.007,-.008],[.293,.246,.013],.016);
  hardware(rack,annex,m,'13 • Kite',[.824,.983,.12],[tau/4,0,0]);
  azimuth(rack,m,station);
  const large=switches!=='single';
  const status=large?
    [[.014,.101,.129,m.teal],[-.063,.13,.024,m.sleep],[.019,.131,.037,m.sleep],
     [-.079,.051,.041,m.teal],[.084,.011,.024,m.teal],[.023,.184,.088,m.sleep]]:
    [[.013,.077,.122,m.teal],[-.033,.13,.033,m.teal],[.019,.131,.054,m.sleep],
     [-.079,.049,.076,m.teal],[.071,.054,.031,m.ice],[.04,.184,.052,standby?m.seaGreen:m.sleep]];
  for(const [x,y,w,paint] of status){
    panel(rack,m.seal,[x,y,.001],[w+.015,.026,.011]);
    panel(rack,paint,[x,y,.008],[w,.012,.004]);
  }
  for(let i=-4;i<=4;i++){
    panel(rack,i%2?m.case:m.graphite,[i*.024,-.091,.009],[.021,.031,.021]);
    const light=large?m.teal:i%3===0?m.sleep:m.ice;
    panel(rack,light,[i*.024,-.084,.021],[i%3===0 ? .008 : .017,.017,.004]);
  }
  for(const side of [-1,1]){
    for(const y of [-.044,.016,.061]){
      pilot(rack,m,[side*.108,y,.009],.0082,y<0&&side>0&&!large?m.gold:m.teal);
    }
  }
  const hood=mount(rack,'Recessed task strip',[0,large ? .214 : .284,-.017]);
  panel(hood,m.graphite,[0,-.039,-.052],[.34,.121,.102],.023);
  panel(hood,m.case,[0,0,.009],[.354,.042,.042],.012);
  panel(hood,m.sleep,[0,0,.031],[.282,.005,.005]);
  const bracket=mount(scene,'Overhead instrument brace',carrier,-.43,.19,.04);
  panel(bracket,m.graphite,[0,.098,-.05],[.125,.477,.114],.02);
  panel(bracket,m.case,[0,.056,.009],[.079,.331,.032],.012);
  panel(bracket,m.sleep,[0,.041,.024],[.031,.212,.006]);
  const pulse=standby?m.signal:switches==='paired'?m.sleep:m.teal;
  panel(bracket,pulse,[0,0,.027],[.023,.103,.008]);
  for(const x of [-.031,.031])panel(bracket,m.rail,[x,.037,.027],[.004,.3,.005]);
}

function pilot(parent,m,at,r,paint){
  const holder=mount(parent,'Countersunk lens',at);
  const ferrule=turn(holder,m.bronze,[[1.67,0],[1.61,.29],[1.22,.56],[1.13,.73],[.94,.73],[.91,0]]
    .map(([x,y])=>[r*x,r*y]),24);
  ferrule.rotation.x=tau/4;
  oval(holder,paint,[0,0,r*.57],[r,r,r*.59],20);
}

function gallery(scene,m,{rail,roll,switches}){
  const beam=mount(scene,'Louvred reading lights',rail,roll,-.13,-.15);
  panel(beam,m.graphite,[.21,.021,-.116],[.813,.303,.172],.047);
  panel(beam,m.seal,[.215,.02,-.023],[.741,.226,.031],.022);
  panel(beam,m.rail,[.216,-.102,-.017],[.795,.046,.077],.02);
  for(let i=0;i<2;i++){
    const blade=mount(beam,'Lamp cassette',[i*.095,i*.101,0]);
    panel(blade,m.case,[.201,0,-.007],[.488,.078,.032],.015);
    panel(blade,m.bronze,[.2,-.026,.013],[.43,.007,.011]);
    panel(blade,m.mica,[.201,0,.009],[.424,.035,.011],.013);
    const long=switches==='single';
    const strip=long?m.filament:switches==='paired'?m.gold:m.warm;
    panel(blade,strip,[.201,0,.016],[.406,.024,.013],.01);
    if(long)panel(blade,m.tungsten,[.176,0,.024],[.342,.008,.005]);
    if(switches==='stacked')panel(blade,m.filament,[.208,0,.024],[.331,.007,.005]);
    for(let j=0;j<3;j++){
      const x=.139+j*.13;
      const width=switches==='stacked'&&j===1 ? .038 : .006;
      panel(blade,m.rail,[x,0,.028],[width,.063,.014]).rotation.z=-.29;
    }
    for(const side of [-.032,.438])pilot(blade,m,[side,0,.006],.006,m.rail);
  }
  for(const y of [0,.1])pilot(beam,m,[-.081,y,0],.009,m.stock['Cabin amber']);
  put(beam,new T.PointLight(0xffb569,.042,.75),[.108,.017,.153]);
}

function relayBank(scene,m,{bank,switches,standby}){
  const bay=mount(scene,'Relay diagnostics',bank,-.151,-.163,-.117);
  const paired=switches!=='single',stacked=switches==='stacked';
  carriage(scene,bay,m,[.633,1.54,-2.815]);
  panel(bay,m.liner,[.073,-.174,-.098],[.312,.729,.151],.039);
  panel(bay,m.seal,[.079,-.182,-.031],[.252,.635,.03],.017);
  panel(bay,m.graphite,[.073,-.187,-.021],[.227,.606,.022],.016);
  panel(bay,m.rail,[-.062,-.165,-.044],[.035,.711,.109],.016);
  panel(bay,m.bronze,[-.071,-.184,.011],[.008,.391,.013]);
  // A small jewel in a single socket reads as an isolated circle. The
  // paired relays resolve as overlapping discs under the same aperture.
  if(paired){
    const bezel=stacked ? .139 : .091;
    panel(bay,m.mica,[0,0,-.003],[bezel,.036,.01],.01);
    for(const x of [-.021,.021])panel(bay,m.gold,[x,0,.006],[.022,.033,.014],.006);
    for(const y of stacked?[-.137]:[-.085,.107]){
      for(let i=0;i<3;i++)panel(bay,stacked?m.amber:m.signal,[i*.041-.014,y,.004],[.023,.015,.01]);
    }
  }else{
    pilot(bay,m,[0,0,0],.0095,standby?m.amber:m.gold);
    panel(bay,m.amber,[.059,.117,.002],[.067,.013,.014]);
  }
  const terminal=mount(bay,'Fuse indicators',stacked?[.031,-.421,0]:
    paired?[.054,-.228,0]:standby?[.112,-.156,0]:[.12,-.146,0]);
  for(let i=0;i<(paired?2:1);i++){
    const y=-(stacked ? .066 : .049)*i;
    panel(terminal,m.case,[0,y,.002],[.108,.047,.021]);
    if(stacked)panel(terminal,m.stock['Cabin amber'],[0,y,.015],[.058,.038,.007]);
    const light=standby?m.gold:paired&&(!stacked||!i)?m.filament:m.warm;
    panel(terminal,light,[0,y,.018],[paired ? .041 : .083,.017,.014]);
  }
  const panelY=stacked?-.543:standby?-.385:-.396;
  for(let i=0;i<5;i++){
    const at=[stacked ? .117 : .104,panelY+i*.032,.004];
    const material=stacked?m.teal:standby&&i===2?m.seaGreen:i%2?m.sleep:m.stock['Panel ice'];
    panel(bay,material,at,[.026,.01,.007]);
  }
  for(const y of [-.196,-.095,.027]){
    panel(bay,m.rail,[.165,y,-.001],[.089,.011,.011]).rotation.z=.09;
  }
  if(!stacked){
    const trim=mount(bay,'Indicator guard',paired?[-.062,-.236,.016]:[.002,-.337,.016],-.076);
    panel(trim,m.bronze,[0,0,0],[.026,.224,.033]);
    panel(trim,m.stock['Cabin amber'],[0,0,.017],[.005,.104,.004]);
  }
  put(bay,new T.PointLight(0xff984a,.012,.41),[.08,-.32,.107]);
}

// The cabin has its own lights and depth buffer. Nothing changes the actor's
// exposure or shadow atlas. Use the existing cinema lens passes in linear light,
// so every lamp has its own circle of confusion even on a camera move.
function background({scene,camera},room,renderer){
  const original=scene.background;
  const image=canvas({depthBuffer:true});
  image.depthTexture=new T.DepthTexture(16,9,T.FloatType);
  const open=corners(),aperture=blur(true);
  const last=new T.Matrix4(),view=new T.Matrix4();
  const lens=vec(0,.0265,.036);
  // Even the closest instrument spreads across a dozen pixels on the
  // half-size target. Reuse the projection while the camera stays put.
  const width=1536,height=864;
  image.setSize(width,height);
  open.resize(width,height);
  aperture.resize(width,height);

  function project(){
    camera.updateWorldMatrix(true,false);
    view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    if(view.equals(last)&&lens.x===camera.userData.focus)return;
    const previous=renderer.getRenderTarget();
    const face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel();
    try{
      renderer.setRenderTarget(image);
      renderer.render(room,camera);
      open.measure(renderer,image.depthTexture,camera);
      const p=camera.projectionMatrix.elements;
      open.draw(renderer,new T.Vector2(1/p[0],1/p[5]),.14,2);
      lens.x=camera.userData.focus;
      aperture.halve(renderer,{picture:image.texture,distances:open.distances,corners_:open.texture,
        air_:null,shade:.52,haze:0,watery:0,exposure:1,lens});
      aperture.draw(renderer,2);
      scene.background=aperture.far;
      last.copy(view);
    }finally{
      renderer.setRenderTarget(previous,face,level);
    }
  }

  return {project,dispose(){
    scene.background=original;
    image.dispose();
    open.dispose();
    aperture.dispose();
  }};
}

export async function portraitSet(rig,renderer,key){
  const annex=await model('film-annex');
  const room=new T.Scene();
  room.name='Aft instrument bay';
  room.background=new T.Color(0x081014);
  const station=stations[key],m=finishes(annex);
  shell(room,annex,m);
  repeater(room,annex,m,station);
  gallery(room,m,station);
  relayBank(room,m,station);
  room.add(new T.HemisphereLight(0xb5c1c0,0xa09380,1.45));
  put(room,new T.PointLight(0x4ad3e3,.53,2.48),[-.814,1.46,-.453]);
  put(room,new T.PointLight(0x6eebf3,.039,1.65),[-.473,1.933,-1.147]);
  put(room,new T.PointLight(0xffc999,.315,2.4),[.742,1.533,-.515]);
  const bay=background(rig,room,renderer);
  return {...rig,inner:[room,...(rig.inner??[])],
    update(frame){
      bay.project();
      rig.update(frame);
    },
    dispose(){
      bay.dispose();
      rig.dispose?.();
    }
  };
}
