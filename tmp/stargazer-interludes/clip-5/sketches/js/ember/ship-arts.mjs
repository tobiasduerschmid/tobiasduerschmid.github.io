// On the reef they play stretched glass, and draw with motes that light
// when disturbed. The same instruments travel with them, smaller now.
import * as T from '/three/three.module.js';
import {lots,stands} from '../draft-kit.mjs';
import {moteField,vec,tau} from '../film-forms.mjs';
import {touchControl} from '../film-swimmers.mjs';
import {fade,pulse} from '../film-architect-camera.mjs';

function motes(room,name,n,grain) {
  const cloud = moteField({parent:room,centre:[0,0,0],extent:[3,3,3],
    count:n,grain,light:()=>[1,1,1]});
  cloud.name=name;
  cloud.geometry.boundingSphere=new T.Sphere(vec(),3.4);
  const {position,tint}=cloud.geometry.attributes;
  return sample=>{
    for(let i=0;i<n;i++) sample(i,position,tint);
    position.needsUpdate=tint.needsUpdate=true;
  };
}

export async function glassMusic(room,make,{filaments}) {
  const player=await make(room,188,{braced:true});
  const ringing=motes(room,'Harmonics',420,.031);
  const strings=Array.from({length:filaments.length/6},(_,i)=>{
    const start=vec().fromArray(filaments,i*6), end=vec().fromArray(filaments,i*6+3);
    return u=>vec().lerpVectors(start,end,u);
  });
  const notes=[344.04,344.82,345.58,346.43,347.41];
  const palm=new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().lookAt(vec(.55,.04,-1),vec(),vec(.17,.16,1)));
  return t=>{
    const drift=Math.sin((t-345.3)*2.12);
    const centre=.325+.014*drift;
    // Give the free hand space above the strings. The playing fingertip
    // remains constrained to the actual filament during each stroke.
    stands(player,[-1.105,.21+.056*drift,.509],[.80,-.06,-.68],[.34,-.18,1],.773);
    const finger=strings[3](centre);
    let planted=0;
    for(const [i,when] of notes.entries()){
      const strike=pulse(when-.30,when-.031,when+.042,when+.28,t);
      if(i) finger.lerp(strings[i+3](centre),fade(notes[i-1]+.101,when-.127,t));
      planted=Math.max(planted,strike);
    }
    const lift=1-planted;
    finger.z+=.027+.185*lift;
    const right=touchControl(player,1,finger,palm,planted);
    player.swim(t-312,{faceSeconds:t,energy:.34,bank:.09*drift,held:{right},left:.3+.26*lift});
    player.face({lookAt:room.localToWorld(finger.clone()),joy:.43,love:.29});
    ringing((i,position,tint)=>{
      const string=i%notes.length, u=(i+.5)/420;
      const dt=t-notes[string]-.24*Math.abs(u-.325);
      const amplitude=fade(-.04,.019,dt)*(1-fade(.073,.59,dt));
      const point=strings[3+string](u);
      point.y+=.037*Math.sin(52*dt+tau*3*u)*amplitude;
      point.z+=.042;
      position.setXYZ(i,point.x,point.y,point.z);
      tint.setXYZ(i,3.18*amplitude,2.37*amplitude,.94*amplitude);
    });
  };
}

export async function sculpture(room,make) {
  const weavers=await Promise.all([189,190].map(number=>make(room,number)));
  const draw=motes(room,'The woven bloom',2050,.022);
  const rnd=lots(6695);
  const threads=Array.from({length:2050},(_,i)=>{
    const outer=i<1350;
    const a=rnd()*tau;
    const lobe=(.648+.44*Math.cos((outer?7:5)*a))*(outer?1. : .525);
    return {a,outer,lobe,fluff:.095*(rnd()+rnd()-1),glow:.22+1.8*rnd()**3};
  });
  return t=>{
    const clock=t-345.25;
    const unfurl=.78+.18*Math.cos(2.38*clock);
    const core=room.localToWorld(vec(0,0,.4));
    weavers.forEach((one,i)=>{
      const s=2*i-1, bank=Math.sin(2.38*clock+i*.69);
      stands(one,[s*(1.71+.18*unfurl),s*(.138+.22*bank),.779+.07*bank],
        [-s,-s*.13,-.27],[0,.32,1],.653);
      one.swim(t-331+8*i,{faceSeconds:t,bank:.24*bank,energy:.46,spread:.43+.4*unfurl,
        right:.65+.29*bank,left:.72-.23*bank,palm:.72,look:.24});
      one.face({lookAt:core,love:.27,joy:.55,wonder:.31});
    });
    draw((i,position,tint)=>{
      const {a,lobe,outer,fluff,glow}=threads[i];
      const r=unfurl*lobe+fluff, phase=a+clock*(outer?.42:-.64);
      const z=.45+.23*Math.sin(2*phase+.88*clock)+fluff;
      position.setXYZ(i,r*Math.cos(phase),r*Math.sin(phase),z);
      const energy=glow*(.76+.24*Math.sin(3*phase-3*clock));
      if(outer)tint.setXYZ(i,.41*energy,1.24*energy,1.97*energy);
      else tint.setXYZ(i,2.7*energy,1.04*energy,.19*energy);
    });
  };
}
