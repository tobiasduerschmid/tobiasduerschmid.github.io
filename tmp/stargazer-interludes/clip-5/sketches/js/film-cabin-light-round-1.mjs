// The lounge's light of round 1 (30 December 2026, morning), kept to compare: the film page with `&light=1` uses it.
// In the quiet hours the portable reading lamp is the key. It is the same
// physical socket for every seat. The rail and the archive lamp give the
// shadow side a return. Light intensity is linear throughout the set.
import * as T from '/three/three.module.js';

// `&rig={"ambient":.2,"directors":[…]}` in a lab page's address tries another rig: listed fields replace the ones below.
function tried(rig){
  const asked=new URLSearchParams(globalThis.location?.search??'').get('rig');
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

// Each person at the table has an own set of lamps, as on a film set, all told as one: a warm lamp hanging over the far half of the
// table, the cabin's cool strips behind everybody. Angles are seen from a camera in front of the seat: + = picture right, elevation
// from the eyes. The key stands on the side the person mostly looks to, so the camera sees the shadow side of the face.
const sittings={
  sophia:{side:1,turn:42,key:1.2,rim:1.8},mara:{side:1,profile:true,turn:52,key:1.2,rim:2.3},
  malik:{side:-1,profile:true,turn:50,key:1.7,rim:1.9},captain:{side:-1,turn:40,key:1.35,rim:1.4,white:true}
};
const degrees=Math.PI/180;
function around(eye,seat,azimuth,elevation,distance){
  const a=(seat+azimuth)*degrees,e=elevation*degrees;
  return [eye.x+distance*Math.sin(a)*Math.cos(e),eye.y+distance*Math.sin(e),eye.z+distance*Math.cos(a)*Math.cos(e)];
}
/** A light for one person: everything the scene changes (lamp, star, ambient, page) is read through to the shared light. */
export function ownLight(shared){return Object.create(shared);}
/** Hangs that person's lamps around the place of the eyes. `seat` is the direction the chair faces, in degrees. */
export function sitFor(own,key,eye,seat){
  const {side,profile,turn,key:power,rim,white}=sittings[key];
  const at=(azimuth,elevation,distance)=>around(eye,seat,side*azimuth,elevation,distance);
  const head=[eye.x-.05*Math.sin(seat*degrees),eye.y+.02,eye.z-.05*Math.cos(seat*degrees)];
  own.directors=[
    {name:'Key',at:at(turn,36,.86),tint:white?0xffecd2:0xffe5c6,power,radius:.4,filament:3.},
    // Low and on the side of the key: only there do lids and gaze let the cornea mirror it towards the cameras.
    {name:'Eye light',at:at(key==='captain'?14:22,key==='captain'?-4:9,.95),tint:0xffe8d2,power:.16,radius:.32,filament:16.},
    {name:'Cool strip',at:at(-154,22,.8),tint:0x58b6e4,power:rim,radius:.13,focus:head,angle:26},
    {name:'Warm strip',at:at(146,34,.8),tint:0xffc58c,power:1.1,radius:.13,focus:head,angle:26},
    {name:'Table return',at:at(8,-42,.72),tint:0xffc489,power:.1,radius:.3},
    // The lit plate shines down on the hands. Its cone ends below the faces.
    {name:'Plate',at:[.689,1.42,.2],tint:0xd9e6ff,power:.16,radius:.17,focus:[.689,.98,.2],angle:58}
  ];
  own.carries=key==='sophia';
  if(own.carries)own.directors.push(
    {name:'Blue window return',at:[-.187,1.763,-.819],tint:0x5195ed,power:0,radius:.42,filament:.329},
    {name:'Window sill',at:[.562,1.298,-.698],tint:0xffc070,power:0,radius:.148,filament:1.42});
  // Mara and Malik are seen in profile when all four are in the picture: starlight from the window draws the line of forehead
  // and nose, and a weak cool light from above models the cheek that is turned to the camera.
  if(profile)own.directors.push(
    {name:'Window line',at:at(76,10,.9),tint:0xa9cfff,power:1.6,radius:.11,focus:[eye.x,eye.y-.03,eye.z],angle:17},
    {name:'Cheek',at:at(-62,30,.95),tint:0xd5e2ff,power:.3,radius:.3});
  own.seated=own.directors.map(lamp=>lamp.power);
  // The lamp on the table still warms chin, hands and sleeves; the lamp above leads.
  own.practical=.18;
}
/** The last shot: Sophia carries the lamp to the window. `away` 0…1: the lamps over the table give way to the one in her hand. */
export function carryAway(own,away){
  own.practical=.18+(own.carries?.37:.1)*away;
  own.directors.forEach((lamp,i)=>{
    const window=lamp.name==='Blue window return'?1.3:lamp.name==='Window sill'?.62:null;
    lamp.power=window===null?own.seated[i]*(1-.85*away):window*away;
  });
}
