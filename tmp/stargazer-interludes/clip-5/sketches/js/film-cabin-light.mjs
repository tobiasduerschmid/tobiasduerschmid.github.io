// In the quiet hours the portable reading lamp is the key. It is the same
// physical socket for every seat. The rail and the archive lamp give the
// shadow side a return. Light intensity is linear throughout the set.
import * as T from '/three/three.module.js';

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

// Source portrait bench. Two grazing strips behind the temples, a warm
// return across the collar, and two panel marks for the portrait lenses.
export function portraitStudio(view='turn'){
  const front=view==='front';
  return {
    lamp:new T.Vector3(.18,1.83,.614),ambient:front?.286:.356,practical:.01,power:1,
    directors:[
      {at:front?[.462,1.764,.803]:[.714,1.771,.641],tint:0xfff0e3,power:front?1.239:1.108,radius:.402,filament:1.462},
      {at:front?[-.341,1.627,.862]:[-.125,1.581,.823],tint:0xfdf6ef,power:front?.261:.218,radius:.243,filament:2.149},
      {at:front?[-.424,1.679,-.527]:[-.472,1.639,-.422],tint:0x33d7e9,power:3.283,radius:.168,
        focus:[-.129,1.489,-.055],angle:23.7},
      {at:[.487,1.749,-.519],tint:0xffb863,power:front?1.62:1.542,radius:.131,
        focus:[.083,1.491,-.04],angle:32.5},
      {at:[-.112,1.25,.581],tint:0xffefdf,power:front?.14:.158,radius:.477},
      {at:[.371,1.338,-.073],tint:0xffc47e,power:.446,radius:.132,
        focus:[.062,1.264,.042],angle:15.11},
      {at:[-.33,1.319,-.397],tint:0x46d8f3,power:.367,radius:.072,
        focus:[-.079,1.26,-.01],angle:11.2},
      {at:[.274,1.538,-.233],tint:0xffb864,power:.137,radius:.038,
        focus:[.073,1.431,.056],angle:9.34}
    ]
  };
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
