// In the quiet hours the portable reading lamp is the key. It is the same
// physical socket for every seat. The rail and the archive lamp give the
// shadow side a return. Light intensity is linear throughout the set.
import * as T from '/three/three.module.js';

// `&rig={"ambient":.2,"directors":[…]}` in a lab page's address tries another rig: listed fields replace the ones below.
function tried(rig){
  const asked=new URLSearchParams(globalThis.location?.search??'').getAll('rig').find(value=>value.startsWith('{'));
  return asked?Object.assign(rig,JSON.parse(asked)):rig;
}

export function portraitLamp(){
  return {
    lamp:new T.Vector3(.353,1.069,-.324),ambient:.207,practical:3.26,power:1,
    directors:[
      {at:[-.487,1.684,-.453],tint:0x448cdb,power:.114,radius:.205},
      {at:[.472,1.417,-.278],tint:0xffad56,power:.377,radius:.167},
      {at:[-.15,1.644,.809],tint:0xe1f4ff,power:.114,radius:.45},
      {at:[.313,1.588,.691],tint:0xffdfd1,power:.25,radius:.311,filament:7.43},
      {at:[.471,1.257,.059],tint:0xffbf7a,power:1.687,radius:.14,
        focus:[.061,1.248,.16],angle:12.13}
    ]
  };
}

// The painted side views stand in the same room: the key moves to the side the nose points to, teal stays left, gold right.
function sideStudio(view){
  const left=view==='left';
  return tried({
    lamp:new T.Vector3(.18,1.83,.614),ambient:.23,practical:.01,power:1,
    directors:[
      {at:left?[-.496,1.945,.709]:[.496,1.945,.709],tint:0xfff0d4,power:1.5,radius:.46,filament:1.462}, // Key
      {at:left?[.498,1.529,.937]:[-.498,1.529,.937],tint:0xffeedb,power:.14,radius:.45,filament:1.5}, // Low fill
      {at:left?[-.394,1.76,-.609]:[-.441,1.76,-.579],tint:0x33d7e9,power:left?1.3:6.2,radius:.13,focus:[0,1.47,.02],angle:30}, // Teal strip behind
      {at:left?[.412,1.867,-.536]:[.58,1.867,-.379],tint:0xffb863,power:left?5.2:1.6,radius:.13,focus:[0,1.47,.02],angle:30}, // Gold strip behind
      {at:left?[.112,1.25,.581]:[-.112,1.25,.581],tint:0xffefdf,power:.12,radius:.477} // Return from the collar
    ]
  });
}

// The rig of the paintings' cameras. Fitted by measurement (film/crew-check/light/, notes/light.md): brightness of the painted
// skin by the direction it faces says one large soft key from 45 degrees picture right (turned view: 62, where the lit cheekbone faces) and 32 above eye level, a
// shadow side one stop under the middle of the face, not two, and a teal strip behind the left side. Front and turned painting.
export function portraitStudio(view='turn'){
  if(view==='left'||view==='right')return sideStudio(view);
  const front=view==='front';
  return tried({
    lamp:new T.Vector3(.18,1.83,.614),ambient:front?.285:.22,practical:.01,power:1,
    directors:[
      // Key: warm-white, soft (.46 m), about 45 degrees to the side and 32 above the eyes.
      {at:front?[.53,1.919,.623]:[0.635,1.984,0.411],tint:front?0xfff0de:0xfff0d4,power:front?2.0:2.05,radius:front?.46:.36,filament:1.462},
      // Low fill from the shadow side, which is also the second catch-light. Slightly green: skin turns red where light runs out, painted skin does not.
      {at:front?[-.558,1.512,.901]:[-0.104,1.547,1.063],tint:0xe6f6ee,power:front?.3:.32,radius:.45,filament:1.5},
      // Teal strip behind the head.
      {at:[-.364,1.716,-.583],tint:0x33d7e9,power:4.6,radius:.13,focus:[-.11,1.49,-.05],angle:26},
      // Gold strip behind the head.
      {at:[.487,1.749,-.519],tint:0xffb863,power:1.75,radius:.131,focus:[.083,1.491,-.04],angle:32.5},
      // Return from the collar.
      {at:[-.112,1.25,.581],tint:0xffefdf,power:.05,radius:.477},
      // Neck: painted necks are as bright as the face.
      {at:[.4,1.24,.42],tint:0xffd9a0,power:front?.5:.36,radius:.16,focus:[.01,1.285,.03],angle:11},
      // Teal on jaw and nape.
      {at:[-.33,1.319,-.397],tint:0x46d8f3,power:.75,radius:.072,focus:[-.079,1.26,-.01],angle:13},
      // Small gold light at the temple.
      {at:[.274,1.538,-.233],tint:0xffb864,power:.2,radius:.038,focus:[.073,1.431,.056],angle:9.34}
    ]
  });
}

export function cabinLighting(fixtures){
  const stops={
    'Blue window return':.51,'Archive light':.24,'Status':1,
    'Bench light':.56,'Service return':.46,'Cabin return':.21,
    'Sprout light':1,'Lamplight':1
  };
  return fixtures.map(source=>({...source,power:source.power*(stops[source.name]??1)}));
}

// The closeness of the strip lighting changes its apparent area. Integrate
// each broad return as one disk, at the illuminated edge instead of inside
// the housing. Their origins stay fixed across reverses and the lamp carry.
export function readingHour(light){
  light.directors=[
    {name:'Blue window return',at:[-.187,1.763,-.819],tint:0x5195ed,power:1.16,radius:.42,filament:.329},
    {name:'Archive light',at:[.732,1.675,.281],tint:0xd7e6ff,power:.558,radius:.538,filament:1.77},
    {name:'Bench light',at:[1.922,1.672,1.076],tint:0x48bbde,power:3.187,radius:.172,reach:1.34,
      focus:[1.454,1.521,.482],angle:32.},
    {name:'Service return',at:[-.528,1.666,1.131],tint:0x4ac0dd,power:4.251,radius:.162,reach:1.396,
      focus:[-.073,1.49,.47],angle:32.},
    {name:'Cabin return',at:[1.446,1.893,-.769],tint:0xffdfb7,power:.701,radius:.34},
    {name:'Window sill',at:[.562,1.298,-.698],tint:0xffc070,power:.609,radius:.148,filament:1.42},
    {name:'Service rail',at:[-.324,1.24,.12],tint:0xffc575,power:.435,radius:.134,filament:1.48},
    {name:'Library rail',at:[1.545,1.239,.007],tint:0xffc782,power:.606,radius:.161,filament:1.48}
  ];
  light.ambient=.175;
  light.practical=.359;
}

// Each person at the table has an own set of lamps, as on a film set, all told as one story. Sophia's key is the warm lamp over the far
// half of the table, the one that also makes the pool on the table top: it comes from beyond her nose, so the far cheekbone is the
// brightest skin and the side turned to us is modelled by falling light, in the ratio her paintings have (film/crew-check/notes/light.md,
// round 3). The other three still have the lamps of round 2; the numbers tried for them stand in the notes.
// Angles are seen from a camera in front of the seat: + = picture right, elevation from the eyes.
// `turn`, `key`, `size` (m), `tint`: the key when the face looks straight over the table; it leans on by `follow` of what the face turns.
// `pool`: how fully the key follows the lamp over the table when that sinks and rises. `fill`: share of the room's scattered light.
// `practical`: the lantern's share, `lantern`: what is added when the face turns to it, away from the key. `rim`: the cabin's cool
// strips on the side away from the key, `rimTurn` and `low` their place, `rimWide` their cone; `warm`: the warm strip behind;
// `spot`: instead of that strip the lamp over the table itself, from its true place; `below`: what the table sends back up.
// `eyes`: the small lamp the eyes mirror; `glint`: the share of it that stays where the key is mirrored as well.
// `group` holds what differs in shots of several people, `two` in shot 5: she and the Captain face each other.
const sittings={
  sophia:{side:1,turn:62,rise:42,key:1.35,size:.13,tint:0xffcfa8,follow:.45,pool:1,fill:.75,practical:.05,lantern:.35,eyes:.13,glint:.75,
    spot:1.4,below:.08,rim:1.6,rimTurn:20,low:18,rimWide:30,
    group:{turn:54,key:1.4,spot:2,below:.1,fill:1.1,practical:.25,glow:.12},two:{turn:80,key:1.7,spot:2,below:.1,fill:1.1,practical:.25,glow:.15}},
  mara:{side:1,profile:true,turn:52,key:1.2,rim:1.3,low:10,cheek:.3,group:{rim:2.6,cheek:.4,practical:.12}},
  malik:{side:-1,profile:true,turn:56,key:2.05,rim:1.6,low:12,cheek:.3,group:{rim:3.2,cheek:.55}},
  captain:{side:-1,turn:40,key:1.35,rim:1.4,tint:0xffecd2}
};
// Where the lamp over the table hangs (ember/lounge.mjs, `bounce`).
const spotPlace=[.62,1.89,-.49];
const eyePower=.16,degrees=Math.PI/180;
function around(eye,seat,azimuth,elevation,distance){
  const a=(seat+azimuth)*degrees,e=elevation*degrees;
  return [eye.x+distance*Math.sin(a)*Math.cos(e),eye.y+distance*Math.sin(e),eye.z+distance*Math.cos(a)*Math.cos(e)];
}
/** A light for one person: everything the scene changes (lamp, star, ambient, page) is read through to the shared light. */
export function ownLight(shared){return Object.create(shared);}
/** Hangs that person's lamps around the place of the eyes. `seat` is the direction the chair faces, in degrees. */
export function sitFor(own,key,eye,seat){
  const {side,profile,turn,key:power,rim,tint=0xffe5c6,eyes=eyePower}=sittings[key];
  const at=(azimuth,elevation,distance)=>around(eye,seat,side*azimuth,elevation,distance);
  const head=[eye.x-.05*Math.sin(seat*degrees),eye.y+.02,eye.z-.05*Math.cos(seat*degrees)];
  own.directors=[
    // Its cone ends above the table: hands stay darker than faces.
    {name:'Key',at:at(turn,36,.86),tint,power,radius:.4,filament:3.,focus:head,angle:44},
    // Eye light and cool strip follow the lens, see arrange().
    {name:'Eye light',at:at(22,9,.95),tint:0xffe8d2,power:eyes,radius:.32,filament:16.},
    {name:'Cool strip',at:at(-154,30,.8),tint:0x86c0e8,power:rim,radius:.13,focus:head,angle:26},
    {name:'Warm strip',at:at(146,34,.8),tint:0xffc58c,power:1.1,radius:.13,focus:head,angle:26},
    {name:'Table return',at:at(8,-42,.72),tint:0xffc489,power:.1,radius:.3},
    // The lit plate shines down on the hands. Its cone ends below the faces.
    {name:'Plate',at:[.689,1.42,.2],tint:0xd9e6ff,power:.16,radius:.17,focus:[.689,.98,.2],angle:58}
  ];
  own.carries=key==='sophia';
  if(own.carries)own.directors.push(
    {name:'Starlight',at:[0,0,0],tint:0x9cc4f2,power:0,radius:.2},
    {name:'Cabin line',at:[0,0,0],tint:0x6fb0e0,power:0,radius:.1});
  // Mara and Malik are seen in profile when all four are in the picture: starlight from the window draws the line of forehead
  // and nose, and a weak cool light from above models the cheek that is turned to the camera.
  if(profile)own.directors.push(
    {name:'Window line',at:at(76,10,.9),tint:0xa9cfff,power:1.6,radius:.11,focus:[eye.x,eye.y-.03,eye.z],angle:17},
    {name:'Cheek',at:at(-62,30,.95),tint:0xd5e2ff,power:.3,radius:.3});
  own.seated=own.directors.map(lamp=>({power:lamp.power,at:[...lamp.at],focus:lamp.focus&&[...lamp.focus],tint:lamp.tint}));
  own.eye=eye.toArray();
  own.seat={key,direction:seat,head};
  // The lamp on the table still warms chin, hands and sleeves; the lamp above leads.
  own.practical=own.table=.18;
}
/** How far the lamp over the table is up, 0…1: the same clock as its pool on the table top (ember/reading.mjs, `bounce`). In the last
    shot the hand-over to the lamp Sophia carries is told by carryAway(), so its share is given back here. */
function tableLamp(levels){
  return levels?(levels.bounce+.279*levels.hand*levels.open)/.391:1;
}
/** Sets the lamps for one shot. As on a film set the lamp for the eyes hangs beside the lens, wherever that is, and the cool strip
    of the cabin opposite to it, so that it draws a thin line along the hair and never lights the back of a head like a wall. */
export function arrange(own,{view,number,levels},eye,lens,face){
  const {key,direction}=own.seat;
  const several=view!=='single',wide=several&&view!=='window'&&view!=='table',base=sittings[key];
  // The last shot begins as a picture of all and becomes one of her alone: the key of the singles, and the lamp she reaches for.
  const shot=several&&view!=='window'&&((number===5?base.two:null)??base.group)||{},plan={...base,...shot};
  const {side,turn,rise=36,key:power,size=.4,follow=0,pool=0,rim,rimTurn=28,low=30,rimWide=26,eyes=eyePower,glint=.12,fill=1,warm=1.1}=plan;
  const lamp=name=>own.directors.find(one=>one.name===name),set=name=>own.seated[own.directors.indexOf(lamp(name))];
  const from=new T.Vector3(...own.eye),dx=lens.x-eye.x,dy=lens.y-eye.y,dz=lens.z-eye.z;
  const azimuth=Math.atan2(dx,dz)/degrees,height=Math.atan2(dy,Math.hypot(dx,dz))/degrees;
  const lead=set('Key');
  // The key is the lamp over the far half of the table, the one whose pool lies on the table top: it opens, sinks and rises with it.
  // In a single shot it hangs a little farther round when the face turns to it, as a lamp is hung for each shot, so that it stays
  // beyond the nose; turned the other way it is not left behind the ear.
  const faces=T.MathUtils.euclideanModulo(Math.atan2(face.x,face.z)/degrees-direction+180,360)-180;
  lead.at=around(from,direction,side*turn+(several?0:follow*faces),rise,.86);
  lead.power=power*(1-pool+pool*tableLamp(levels));
  own.ambient=Object.getPrototypeOf(own).ambient*fill;
  // Where the eyes can mirror it towards us: the bend of the cornea that does so must lie within a few degrees of where the head points.
  const seen=new T.Vector3(dx,dy,dz).normalize(),apart=seen.angleTo(face)/degrees,mid=face.clone().lerp(seen,Math.min(1,10/Math.max(10,apart))).normalize();
  const mirror=mid.multiplyScalar(2*mid.dot(seen)).sub(seen);
  set('Eye light').at=around(eye,Math.atan2(mirror.x,mirror.z)/degrees,side*10,Math.asin(mirror.y)/degrees+(key==='captain'?4:10),.95);
  // On Malik's oilier skin the line of starlight, made for profiles, leaves pale blue blotches when his face is turned to us.
  if(key==='malik')set('Window line').power=several?1.6:0;
  // The lit plate shines blue and violet. On a face beside the warm key that made violet lids and violet shadows, so little of it
  // arrives there and half of its colour stays behind. In the pictures of the table it lights the hands as it is.
  const plate=Object.getPrototypeOf(own).page,grey=.27*plate.r+.59*plate.g+.14*plate.b;
  own.page=(own.pale??=new T.Color()).copy(plate);
  // When something bright passes over it (the sea of shot 18, the garden, the three signs) more of it arrives: the faces must see that.
  const news=T.MathUtils.smoothstep(grey,.10,.45);
  if(view!=='table')own.page.lerp(pale.setRGB(grey,grey,grey),.5-.25*news*pool).multiplyScalar(several?.6:.35+.45*news*pool);
  // One light in an eye, not two: where the key itself is mirrored (never past the Captain's low lids) the small lamp goes down.
  if(key!=='captain'){
    const bend=new T.Vector3(...lead.at).sub(eye).normalize().add(seen).normalize().angleTo(face)/degrees;
    set('Eye light').power=eyes*(glint+(1-glint)*T.MathUtils.smoothstep(bend,22,32));
  }
  // Whoever turns to the lantern has it for a key: its light then models the side of the face that the lamp over the table has left.
  own.table=(plan.practical??.18)+(plan.lantern??0)*T.MathUtils.smoothstep(-side*faces,16,40);
  // Seen from across the table hands and forearms lie nearer to the lamps than faces. The eye should find the faces first.
  set('Plate').power=wide?.08:.16;
  // `glow`: the orange of the lamp itself. Without it the cheek beside the lamp is grey-pink, not golden.
  Object.assign(set('Table return'),wide&&shot.glow?{at:own.lamp.toArray(),tint:0xff9a50,power:shot.glow}:
    {at:around(from,direction,side*8,-42,.72),tint:0xffc489,power:plan.below??(wide?.06:.1)});
  if(plan.profile)set('Cheek').power=plan.cheek;
  const strip=set('Cool strip');
  strip.power=rim;
  lamp('Key').radius=size;
  lamp('Cool strip').angle=rimWide;
  set('Warm strip').power=warm;
  // The spot over the table hangs behind her far shoulder: from its true place it draws the golden line on cheekbone, hair and collar.
  if(plan.spot)Object.assign(set('Warm strip'),{at:spotPlace,tint:0xffb863,power:plan.spot*tableLamp(levels)});
  strip.at=around(eye,azimuth,180+side*rimTurn,low,.8);
  strip.focus=[eye.x,eye.y+.03,eye.z];
}
const heart=new T.Color(0xff9148),pale=new T.Color();
/** The last shot: Sophia carries the lamp to the window. `away` 0…1: the lamps over the table give way to the one in her hand.
    `eye` is where her eyes are now, `lens` the camera: her lamps go with her, so she never walks through one of them. */
export function carryAway(own,away,eye,lens){
  // The lamps over the table stay a little longer than a straight hand-over: lit from below alone, a face looking at us ages.
  const along=away;
  away*=away;
  own.directors.forEach((lamp,i)=>{
    // Whoever stays at the table keeps the cool light on the cheek we see; without it skin that the lamp only shines past goes red.
    lamp.at=own.seated[i].at;
    lamp.tint=own.seated[i].tint;
    if(own.seated[i].focus)lamp.focus=own.seated[i].focus;
    lamp.power=own.seated[i].power*(own.carries?1-away:lamp.name==='Cheek'?1+2.5*away:1-.3*away);
  });
  own.practical=own.table+(own.carries?1.15-own.table:.25)*(own.carries?along:away);
  if(!own.carries)return;
  // The glass of the lamp is a hand's breadth wide; what it lights loses light with the square of the distance.
  own.lampFloor=.13-.11*along;
  const [x,y,z]=eye.toArray(),flame=own.lamp,moved=[x-own.eye[0],y-own.eye[1],z-own.eye[2]].map(v=>v*Math.min(1,2*along));
  const lamps=Object.fromEntries(own.directors.map((lamp,i)=>{
    lamp.at=own.seated[i].at.map((v,k)=>v+moved[k]);
    if(own.seated[i].focus)lamp.focus=own.seated[i].focus.map((v,k)=>v+moved[k]);
    return [lamp.name,lamp];
  }));
  const flat=(dx,dz)=>{const d=Math.hypot(dx,dz)||1;return [dx/d,dz/d];};
  const seen=flat(lens.x-x,lens.z-z),lit=flat(flame.x-x,flame.z-z);
  // The orange heart of the flame, in the same place as the lamp's glass: skin beside a flame is golden, hair brown.
  const glow=lamps['Table return'];
  glow.at=glow.at.map((v,k)=>v+(flame.getComponent(k)-v)*away);
  glow.tint=new T.Color(own.seated[own.directors.indexOf(glow)].tint).lerp(heart,away);
  glow.power+=.26*away;
  // What walls and seats give back of it, from behind her on our side: hair, collar and sleeve do not sink into black.
  const back=Math.max(0,2*away-1),wall=lamps.Plate;
  if(back>0){
    Object.assign(wall,{at:[x+.7*seen[0]-.75*lit[0],y+.12,z+.7*seen[1]-.75*lit[1]],tint:0xffb47c,power:.75*back,radius:.45,focus:null});
  }else Object.assign(wall,{tint:0xd9e6ff,power:wall.power*(1-2*away)/(1-away),radius:.17});
  // Starlight comes from the window, wherever she stands.
  Object.assign(lamps.Starlight,{at:[x+.1,y+.45,z-.85],power:.22*away});
  // The cabin's strips draw the edge of hair and shoulder that is turned away from lamp and lens.
  Object.assign(lamps['Cabin line'],{at:[x-.7*seen[0]-.35*lit[0],y+.4,z-.7*seen[1]-.35*lit[1]],power:2.4*away});
}
