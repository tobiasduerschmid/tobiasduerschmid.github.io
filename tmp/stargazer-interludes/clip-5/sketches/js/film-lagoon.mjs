// Day in a warm, clear sea. Caustics and grains are the very same processes as at the tide of the Skeptics.
import * as T from '/three/three.module.js';
import { underWater, water } from '/js/water.mjs';
import { picture } from '/js/assets.mjs';
import { shafts } from '/js/detector-water.mjs';
import { lightWater } from '/js/lighting.mjs';
import { createBed } from '/js/tide-bed.mjs';
import { swingAt } from '/js/tide-drift.mjs';
import { createSand } from '/js/tide-sand.mjs';
import { onMarks, place } from './film-blocking.mjs';
import { stage } from './film-light.mjs';
import { facing, lots, look } from './draft-kit.mjs';
import { glider } from './film-glider.mjs';
import { gardens } from './film-flora.mjs';
import { put, vec } from './film-forms.mjs';

// Bright paths through a gap in the canopy. Parallel shafts diverge in perspective.
function rays(scene,sun) {
  const random=lots(144);
  const bundles=[];
  const v=sun.position.clone().sub(sun.target.position).normalize();
  for(const [x,z,wide,power] of [[-2.17,-.1,1.27,.19],[-1.58,-.16,.47,.28],[-.87,-1.13,.38,.16],
    [.26,-1.49,2.6,.23],[1.76,-3.2,.47,.095],[-5.16,-4.72,1.24,.21],[3.73,-4.1,.79,.15]]){
    const width=wide;
    for(let k=0;k<6;k++){
      const f=k?random()*.23+.08:1,dx=k?wide*(random()-.5):0;
      const from=vec(x+dx,1.22,z+dx*.3).addScaledVector(v,4.62/v.y);
      const to=from.clone().addScaledVector(v,-7.36/v.y);
      bundles.push({at:from.toArray(),to:to.toArray(),wide:width*f,strength:k?power*(.09+.5*random()):power,
        colour:wide>.86?[.23,.74,1.24]:[1.32,1.28,.91]});
    }
  }
  const cast=shafts(bundles,{loss:[.014,.02,.032]});
  cast.seconds.value=14.37;
  cast.mesh.material.fragmentShader=cast.mesh.material.fragmentShader.replace('smoothstep(0.,.05,q.y)','smoothstep(.05,.51,q.y)');
  cast.power.value=2.67;
  scene.add(cast.mesh);
  return cast.seconds;
}

async function skyWindow(scene) {
  const dome=scene.children.find(c=>c.material?.uniforms?.lowSun);
  const ceiling=dome.material;
  ceiling.uniforms.skin={value:await picture('listeners-ripples')};
  ceiling.fragmentShader='uniform sampler2D skin;\n'+ceiling.fragmentShader.replace(
    'vec3 n=normalize(vec3(slope.x,-1.,slope.y));',`
      vec3 wavelet=texture2D(skin,p*.148).rgb-.5;
      vec3 wake=texture2D(skin,p.yx*.67+vec2(.311,.222)).rgb-.5;
      vec3 curl=texture2D(skin,p*.046).rgb-.5;
      slope+=.58*wavelet.xy+.18*wake.xy+.42*curl.xy;
      vec3 n=normalize(vec3(slope.x,-1.,slope.y));
    `).replace('vec3 broken=lowSun*', 'vec3 broken=.29*lowSun*').replace(
    'gl_FragColor=vec4(light,1.);',`
      float upward=smoothstep(.05,.58,v.y);
      light*=mix(vec3(.79,1.07,1.32),vec3(.96,1.14,1.22),upward);
      gl_FragColor=vec4(light,1.);
    `);
}

async function fish(scene) {
  const random=lots(125), golden=[], silver=[];
  function swimmer(out,p,dir,up,size){
    const base=vec(...p), travel=vec(...dir), distance=travel.clone().normalize().multiplyScalar(size*1.47);
    const matrix=facing(p,dir,up,size);
    const phi=p[0]*4+p[1]*2;
    out.push({matrix,swim(t){
      const phase=phi+t*1.24;
      const pos=base.clone().addScaledVector(distance,t);
      pos.y+=size*.215*(Math.sin(phase)-Math.sin(phi));
      pos.z+=size*.41*(Math.cos(phase)-Math.cos(phi));
      const nose=travel.clone();
      nose.y+=.186*Math.cos(phase);nose.z-=.33*Math.sin(phase);
      return facing(pos.toArray(),nose.toArray(),up,size,matrix);
    }});
  }
  for(let i=0;i<51;i++) {
    const u=(i+random())/51;
    const wide=Math.sin(Math.PI*u);
    const x=-1.96+5.12*u, y=1.47+.53*Math.sin(u*5.4+.09)+.68*(random()-.5)*wide;
    const z=-1.05-2.84*u+.95*Math.cos(6.73*u)+1.85*(random()-.5);
    const dir=[1,.55*Math.cos(5.4*u)-.09,-.3-.57*Math.sin(7.63*u)];
    swimmer(golden,[x,y,z],dir,[-.1,1,.43*Math.sin(i)],.173+.18*random());
  }
  for(let i=0;i<165;i++){
    const u=random(), x=-8.32+14.71*u, z=-6.4-2.9*Math.cos(u*5.56)+random()*2.56;
    swimmer(silver,[x,2.22+1.29*u+Math.sin(u*9)*.43+.62*(random()-.5),z],
      [-1,-.13,.62*Math.sin(5.56*u)],[0,1,random()-.5],.18+.26*random());
  }
  const [amber,copper,shoal,flock]=await Promise.all([
    glider(scene,{bronze:.71}),glider(scene),
    glider(scene,{school:golden.map(s=>s.matrix)}),
    glider(scene,{bronze:.03,school:silver.map(s=>s.matrix)})
  ]);
  return t=>{
    const lift=Math.max(t,0);
    const flank=Math.sin(1.82*t);
    amber.setPose({
      position:[.837+.72*t,1.21-.078*flank+.14*lift*lift,1.08-.279*t],
      nose:[.91,-.16*Math.cos(1.82*t)+.36*lift,-.42],up:[0,1,.24+.11*flank],
      length:.51,fold:.94+.045*Math.sin(4*t),phase:1.27+10.6*t
    });
    copper.setPose({
      position:[-.152+.83*t,1.066+.112*flank+.24*lift*lift,1.576+.234*t-.116*lift*lift],
      nose:[1,.233*Math.cos(1.82*t)+.51*lift,.28-.26*lift],up:[-.15,1,-.13+.18*flank],
      length:.78,fold:.89+.079*Math.cos(3.53*t),phase:9.43*t-.82
    });
    shoal.setPose({phase:12.64*t});flock.setPose({phase:11.18*t});
    shoal.arrange(golden.map(s=>s.swim(t)));
    flock.arrange(silver.map(s=>s.swim(t)));
  };
}

// Blender captures one sand net. The player keeps spare levels of detail in
// the same scene. Resolve the authored positions once for this lens.
function placements(scene,marks) {
  if(!marks?.changes.length)return;
  const slots=scene.children.map((part,i)=>part.geometry?.attributes.wide&&!part.visible ? -1:i)
    .filter(i=>i>=0);
  const changes=marks.changes.map(edit=>{
    const path=edit.target.split('.');
    path[1]=slots[Number(path[1])];
    return {...edit,target:path.join('.')};
  });
  return {changes};
}

export const lagoon=tools=>onMarks('17-day',daylight,tools);

async function daylight({renderer,rest,fineness=2,marks}) {
  const {scene,camera}=stage({near:.024,far:160,grade:{exposure:.82,reach:.64,haze:.94,clarity:.84,vibrance:.46,grain:.67,shade:.85}});
  const arrive=underWater(scene,{density:.067,surface:3.83,snow:.28});
  const {sun}=scene.userData;
  await skyWindow(scene);
  sun.position.set(-6.6,9.5,-10.59);
  const stones=[[-2,1.4,.52],[2.5,.71,.62],[-3.68,-2.1,.97]];
  const bed=await createBed(renderer,{rest,stones});
  const slide=await createSand(scene,bed,{middle:[.08,1.8],rest});
  for(const part of scene.children)if(part.geometry?.attributes.wide)part.rotation.y=-.57;
  const seconds=14.37;
  const reef=await gardens(scene,rest);
  const pass=await fish(scene);
  lightWater(scene,sun,7.5);
  put(scene,new T.HemisphereLight(new T.Color(.093,.65,1.72),new T.Color(.74,.53,.42),1.14));
  const sunDirection=vec();
  const day={hour:.654,light:1.27,lagoon:.53};
  arrive(seconds,day);
  slide(swingAt(seconds),fineness);
  const edits=placements(scene,marks);
  if(edits)place(scene,edits);
  const relight=edits?.changes.some(edit=>edit.target==='s.'+scene.children.indexOf(sun));
  bed.show(.94*bed.last,sunDirection.copy(sun.position).sub(sun.target.position).normalize(),fineness);
  const beamTime=rays(scene,sun);
  const early=scene.onBeforeRender;
  scene.onBeforeRender=(...args)=>{
    early(...args);
    water.veil.g*=1.31;
    water.veil.b*=1.38;
    water.clear.y*=.88;
    water.halo.multiplyScalar(.31);
  };
  return {scene,camera,dispose(){bed.dispose();reef.dispose();},update({time}){
    const t=T.MathUtils.clamp(time-181.5,-5,2.2);
    reef.time.value=t;
    pass(t);
    beamTime.value=seconds+t;
    slide(swingAt(seconds+t),fineness);
    look(camera,[.79,1.092,4.31],[-.64,1.97,-2.6],{fov:61.5,aperture:.115,focus:3.52});
    arrive(seconds+t,day);
    if(relight)place(scene,edits);
  }};
}
