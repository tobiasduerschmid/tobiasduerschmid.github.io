import * as T from '/three/three.module.js';
import {shafts} from '/js/detector-water.mjs';
import {patched} from '/js/reef-surface.mjs';
import {lampAt} from '../film-window-sill.mjs';
import {pulse,fade,track} from '../film-architect-camera.mjs';
import {put,moteField} from '../film-forms.mjs';
import {beam} from '../film-light.mjs';
import {lots} from '../draft-kit.mjs';
import {scatter} from './scatter.mjs';
import {lanternDust,probeDust,deepWater} from '../film-window-current.mjs';

// The three changes of colour reach halfway on the three accented notes.
// Both the hand and the lens take the same time off to watch the change.
const choices=track([
  [52.897,52.897],[57.9,58.08],[60.85,61.678],[64.16,64.36],[67.73,67.73],
  [70.86,71.374],[74.58,74.78],[78.26,79.225],[80.86,81.079],
  [85.86,85.88],[89.4,89.4],[94.9,94.9]
]);

function throughGlass(root,seed) {
  const random=lots(seed);
  const rays=[];
  for(let i=0;i<14;i++){
    const side=random()*3.6-1.8;
    const y=.34+random()*1.87;
    const lean=.107*side+.18;
    rays.push({at:[side,y,6.39],to:[side+lean*5,y-1.87,11.36],
      wide:.052+random()**2*.56,colour:[1,.51,.139],strength:.037+.14*random()});
  }
  const haze=shafts(rays,{loss:[.046,.055,.073]});
  root.add(haze.mesh);
  const grains=moteField({parent:root,centre:[.07,.57,8.86],extent:[6.43,3.9,3.73],
    count:2370,seed,grain:.00124,light:(x,y,z)=>{
      const f=.038+.53*Math.sin(6*x-.24*z+y)**6;
      return [f,f*.64+.063,f*.29+.118];
    }});
  return (t,strength)=>{
    haze.power.value=strength;
    haze.seconds.value=t;
    grains.position.set(.17*Math.sin(.46*t),.08*Math.sin(.19*t),.19*Math.cos(.38*t));
  };
}

function threeFriends({home:root,lamp,sea}) {
  const shafts=throughGlass(root,246);
  const near=beam(root,{from:[-1.66,2.06,6.43],to:[-1.46,.31,8.68],
    wide:1.022,edge:.76,far:5.45,tint:0xffbb6d,power:0});
  const far=beam(root,{from:[1.441,2.36,6.52],to:[1.426,.32,8.58],
    wide:1.029,edge:.72,far:5.51,tint:0xffc373,power:0});
  const seed=lamp.children.find(o=>o.isPointLight);
  const soft=scatter(lamp,1,'A first invention');
  const dust=lanternDust(root,lamp,307);
  sea.userData.noHaze=true;
  return t=>{
    const age=fade(52.97,57.94,t);
    const lift=pulse(38.23,40.68,43.21,45.72,t);
    const ignition=pulse(42.47,43.176,43.61,44.53,t);
    const listen=pulse(67.34,70.86,71.52,74.23,t);
    const welcome=pulse(44.33,45.81,47.2,49.46,t);
    sea.intensity=22-9*age;
    near.intensity=14.5-5.9*lift+8*age+12*pulse(57.22,60.85,62.47,67.15,t);
    far.intensity=9.6+7.91*welcome+7.4*age+16.14*pulse(74.99,78.26,81.17,84.89,t);
    shafts(t,.77+lift*.314+.47*listen+.51*fade(87.49,91.55,t));
    seed.intensity*=1.23+.66*ignition;
    soft.set(0,seed.position,.79,seed.color,.178*seed.intensity);
    soft.show();
    dust(t-41,.33*seed.intensity);
  };
}

function stillWaiting(room){
  const waiting=room.getObjectByName('The last one');
  const lit=room.getObjectByName('The crooked lamp');
  const broad=room.getObjectByName('Single window');
  const abandoned=room.getObjectByName('The last street');
  const spot=abandoned.children.find(o=>o.isSpotLight);
  const amber=new T.Color(1,.364,.051);
  const lamp=lit.children.find(o=>o.isPointLight);
  const rim=beam(waiting,{from:[.64,-.51,6.61],to:[-.69,-1.06,8.45],
    tint:0xffb257,power:7,wide:.87,edge:.74,far:4.51});
  // The curved pane returns a little of the lamp to the cheek as it
  // settles onto the hook. The reflection falls away before the last look.
  const bounce=beam(waiting,{from:[1.05,-1.46,8.84],to:[.30,-.565,8.01],
    tint:0xffb869,power:0,wide:.505,edge:.89,far:2.73});
  bounce.userData.noHaze=true;
  const halo=scatter(lit,1,'Last light through the wet glass');
  const suspended=lanternDust(waiting,lit,736);
  const inspect=probeDust(abandoned,spot);
  const middleDistance=deepWater(broad);
  const distant=scatter(broad,1,'Over the sill');
  const point=new T.Vector3(...lampAt);
  const fill=put(abandoned,new T.PointLight(0x7dbbec,1.3,6.31),[.51,-.35,8.764]);
  // In the last visit, the empty cage can only reflect the passing probe.
  const glass=abandoned.getObjectByName('Extinguished pearl').material;
  glass.metalness=.26;
  glass.roughness=.565;
  return ({number,time:t,seconds})=>{
    if(number===40){
      const release=pulse(458.36,460.94,461.12,463.51,t);
      lamp.intensity*=1.026+.227*release;
      rim.intensity=5.46+8.32*release;
      bounce.intensity=lamp.intensity*.68*pulse(458.31,459.84,461.22,462.5,t);
      halo.set(0,lamp.position,1.21,amber,.91+.343*release);
      halo.show();
      suspended(seconds,.263*lamp.intensity);
    }
    if(number===41){
      middleDistance(seconds);
      const hold=fade(464.48,467.26,t);
      distant.set(0,point,6.63,amber,.328-.083*hold);
      distant.show();
      halo.show(false);
    }
    if(number===68){
      const skim=pulse(648.91,650.69,652.08,654.46,t);
      // On “home” the probe turns away. The gold on the clasp narrows
      // to a glint and falls off. The lamp never lights again.
      const departing=fade(654.66,656.38,t);
      spot.intensity*=1.222-.711*departing;
      spot.angle+=.026*skim+.031*departing;
      spot.target.position.x+=.32*skim+.48*departing;
      spot.target.position.y+=.28*departing;
      fill.intensity=.279+.36*skim-.127*departing;
      inspect(seconds);
    }
  };
}

export function windows(set) {
  const {scene,update,camera}=set;
  // Let the ribs of the little lamp read against a low, translucent wall.
  // Change just the light coming through the shell, never the actors' exposure.
  const transmission={value:1};
  const shell=scene.getObjectByName('panes-nacre');
  if(shell)patched(shell.material,'Light behind the first lamp',{
    uniforms:{nacreLight:transmission},fragmentDeclare:'uniform float nacreLight;\n',
    fragment:{opaque_fragment:'gl_FragColor.rgb*=nacreLight;'}
  });
  const clear=scene.getObjectByName('panes-clear');
  if(clear){
    // Seen from underwater, only a small part of the blue sky comes back
    // from the convex pane. Keep a sheen between the uprights without
    // obscuring the suspended light or changing the colour of the actors.
    const glass=clear.material;
    glass.roughness=.149;
    patched(glass,'Submerged clear bay',{fragment:{fog_fragment:`
      vec3 returned=gl_FragColor.rgb*gl_FragColor.a;
      float sheen=dot(returned,vec3(.241,.644,.115));
      gl_FragColor.rgb*=.83/(1.+max(.0,sheen-.029)*9.45);
    `}});
  }
  const room=scene.getObjectByName('Observatory windows');
  const company=threeFriends(set.players);
  const old=stillWaiting(room);
  set.update=frame=>{
    const {time:t,number}=frame;
    // Reset the close focus framing before the dolly and reef build the frustum.
    camera.zoom=1+(number===40?.076*pulse(457.5,460.94,461.4,463.91,t):0);
    if(number===9){
      const [time]=choices(t),seconds=time-frame.from;
      update({...frame,time,seconds,progress:seconds/frame.duration});
    }else update(frame);
    const look=scene.userData.look;
    const together=number===8||number===9;
    transmission.value=1;
    if(together){
      const firstLight=pulse(35.56,41.58,43.92,49.52,t);
      const offer=pulse(46.55,48.98,50.29,52.84,t)+fade(87.22,91.76,t);
      transmission.value=.691-.531*firstLight-.31*offer;
      // Keep the lamp and the three crowns on the same focal plane. The
      // brass orrery behind them should fall away on the tighter lenses.
      camera.userData.aperture*=2.58+.677*offer;
      company(t);
    }else old(frame);
    if(together)Object.assign(look,{vibrance:.342,warmth:.762,grain:.73,
      exposure:1.071,clarity:.829,lampHaze:.078});
    if(number===40){
      Object.assign(look,{exposure:1.127,bloom:.841,warmth:.739});
    }
    if(number===41)Object.assign(look,{exposure:1.46,bloom:.87});
    if(number===68)Object.assign(look,{exposure:1.28,clarity:.811,bloom:.65,warmth:.193});
  };
  return set;
}
