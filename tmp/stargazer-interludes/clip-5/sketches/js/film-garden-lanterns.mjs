// Practical pearl light stays low over the table. Only the three high white
// sources turn and wander. Their visible cones follow their shadow directions.
import * as T from '/three/three.module.js';
import { lightInWater } from './film-garden.mjs';
import { ease, world } from './film-garden-camera.mjs';
import { moteField } from './film-forms.mjs';

// The current moves the silt through the beams. Evaluate attenuation in
// world space so each fleck leaves the light when the lamp looks away.
export function scatterLight(motes,spots,ambient=0){
  const material=motes.material;
  const cone=spots.map(()=>new T.Vector3());
  const axis=spots.map(()=>new T.Vector3());
  Object.assign(material.uniforms,{
    origin:{value:spots.map(spot=>spot.position)},axis:{value:axis},cone:{value:cone},
    ambientSilt:{value:ambient}
  });
  material.vertexShader=`
    const int sources=${spots.length};
    uniform vec3 origin[sources],axis[sources],cone[sources];
    uniform float ambientSilt;
  `+material.vertexShader.replace('gl_Position=projectionMatrix*q;',`
    vec3 here=(modelMatrix*vec4(position,1.)).xyz;
    float strength=ambientSilt;
    for(int i=0;i<sources;i++){
      vec3 delta=here-origin[i];
      float d2=max(.0001,dot(delta,delta));
      float cosAngle=dot(axis[i],delta)*inversesqrt(d2);
      float edge=smoothstep(cone[i].x,cone[i].y,cosAngle);
      strength+=edge*cone[i].z/(2.+d2);
    }
    lit*=strength;
    gl_Position=projectionMatrix*q;
  `);
  const sizeToLens=motes.onBeforeRender;
  motes.onBeforeRender=(...args)=>{
    sizeToLens.call(motes,...args);
    // Use the actual intensity and penumbra after the active cut has
    // finished balancing the practicals and the probe for this exposure.
    for(const [i,lamp] of spots.entries()){
      axis[i].subVectors(lamp.target.position,lamp.position).normalize();
      const soft=Math.max(.01,lamp.penumbra);
      cone[i].set(Math.cos(lamp.angle),Math.cos(lamp.angle*(1-soft)),lamp.intensity*.028);
    }
  };
}

function fixtures(set){
  const shafts=lightInWater(set.root,set.lights);
  const {from,to}=shafts.mesh.geometry.attributes;
  const source=from.array.slice(), sink=to.array.slice();
  const practical=[], incoming=[];
  for(const lamp of set.lamps){
    const origin=lamp.position.clone(),power=lamp.intensity;
    if(!lamp.isSpotLight||lamp.name.includes('Amber')){
      practical.push({lamp,power});
    }else{
      incoming.push({lamp,origin,power,target:lamp.target.position.clone()});
    }
  }
  // The first shaft scatters a little warm light outside its narrow core.
  // Let the raised hands catch it even as he passes the edge of the beam.
  const spill=new T.PointLight(0xffdfab,0,23);
  spill.position.copy(incoming[0].origin);
  spill.userData.noHaze=true;
  set.root.add(spill);
  const petalLight=new T.Vector3(...world([3.12,3.23,-3.12]));
  const silt=moteField({parent:set.root,centre:[9,-18.6,56],extent:[24,11,24],
    seed:871,count:22600,grain:.0051,light:()=>[.79,.89,1.03]});
  scatterLight(silt,incoming.map(({lamp})=>lamp),.015);
  // Sparse suspended grains above the lamps give parallax to the ascent.
  const high=moteField({parent:set.root,centre:world([.87,11.4,-7.21]),
    extent:[10,12,9.5],count:1430,seed:114,grain:.0023,light:(x,y,z)=>{
      const p=spill.position, d2=(x-p.x)**2+(y-p.y)**2+(z-p.z)**2;
      const value=21/(22+d2);
      return [value,.89*value,.68*value];
    }});
  return (t,cue,evening,ascent)=>{
    const strength=evening?ease(cue-.96,cue+1.51,t):0;
    spill.visible=evening;
    // The open flowers reflect onto the hands above them. This light
    // goes dark before it serves as the spill at the top of the ascent.
    const bounce=evening ? ease(cue-3.9,cue-2.42,t)*(1-ease(cue+.13,cue+1.92,t)) : 0;
    spill.position.copy(bounce ? petalLight : incoming[0].origin);
    spill.distance=bounce ? 3.11 : 23;
    spill.intensity=bounce ? 7.2*bounce : ascent*incoming[0].power*.126;
    high.visible=evening;
    high.position.set(.19*Math.sin(.32*t),.088*Math.cos(.65*t),.153*Math.cos(.25*t));
    shafts.mesh.visible=strength>0;
    shafts.power.value=strength*2.56;
    shafts.seconds.value=t+8.32;
    for(const {lamp,power} of practical){
      lamp.visible=evening;
      lamp.intensity=power*(.969+.021*Math.sin(t*1.71+lamp.position.x));
    }
    for(const [i,{lamp,target,power}] of incoming.entries()){
      const reach=evening?ease(cue-.98+.51*i,cue+.94+.39*i,t):0;
      const phase=t*.52+i*2.46;
      const dx=1.11*Math.sin(phase)+.29*Math.cos(phase*1.82);
      const dz=.72*Math.cos(phase*.86);
      lamp.visible=evening;
      lamp.intensity=power*reach*(1.+.068*Math.sin(phase));
      lamp.target.position.copy(target);
      // The target exported from Blender lies one metre along the spot axis.
      const metres=(lamp.position.y+22.8)/(lamp.position.y-target.y);
      lamp.target.position.x+=dx/metres;
      lamp.target.position.z+=dz/metres;
      lamp.shadow.needsUpdate=true;
      for(let j=i*7;j<(i+1)*7;j++){
        const sinkHeight=source[j*4+1]-sink[j*4+1];
        const gain=sinkHeight/(lamp.position.y+22.8);
        to.setX(j,sink[j*4]+gain*dx);
        to.setZ(j,sink[j*4+2]+gain*dz);
        to.setW(j,sink[j*4+3]*reach);
        // The rising camera can see the top seam of the garden's short
        // light volumes. Continue each ray along its axis to the surface.
        const k=j*4, extra=ascent*(4.2-source[k+1])/sinkHeight;
        from.setXYZ(j,source[k]+extra*(source[k]-to.getX(j)),source[k+1]+extra*sinkHeight,
          source[k+2]+extra*(source[k+2]-to.getZ(j)));
      }
    }
    from.needsUpdate=to.needsUpdate=true;
    silt.visible=evening;
    if(evening){
      silt.position.set(.21*Math.sin(.34*t),.19*Math.cos(.41*t),.17*Math.sin(.19*t));
    }
  };
}

export function lanterns(set){
  const shine=fixtures(set);
  const bulbs=set.root.getObjectByName('Garden | Glow');
  const dishes=set.root.children.filter(m=>m.name.includes('Taste ')||m.name.endsWith('Scallop'));
  return frame=>{
    const evening=frame.number===44;
    const {seconds:t}=frame;
    bulbs.material.emissiveIntensity=evening?1:.037;
    for(const item of dishes)item.visible=evening;
    const ascent=evening?ease(frame.cues.up+2,frame.cues.leaves-.2,frame.time):0;
    shine(t,evening?frame.cues.lights-frame.from:0,evening,ascent);
  };
}
