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
import { waterGrain } from './film-bay-grain.mjs';
import { transmitted } from './film-bay-optics.mjs';
import { localSun } from './film-solar-disc.mjs';
import { reefBearing, reefLevel } from './film-paradise-path.mjs';
import { amberPath,copperPath } from './film-channel-paths.mjs';
import { reefLight } from './film-reef-grain.mjs';
import { gardens } from './film-flora.mjs';
import { put, vec } from './film-forms.mjs';

// The air and sea use separate local frames. The only bend at their
// junction is refraction from the atmosphere into the denser brine.
function sunlightAtPort(sun){
  const air=vec(),wet=vec(),limb=new T.Vector2();
  const reach=sun.position.distanceTo(sun.target.position);
  function aim(){
    sun.position.copy(sun.target.position).addScaledVector(wet,reach);
  }
  function pose(t){
    localSun(t,air,limb);
    reefBearing(air);
    transmitted(air,wet);
    aim();
  }
  return {air,wet,pose,aim};
}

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
  const mesh=cast.mesh;
  mesh.matrixAutoUpdate=false;
  // Shear the whole bundle about the point where each ray enters the
  // bay. Its footprint travels across the sand with the sun.
  return (clock,wet)=>{
    cast.seconds.value=clock;
    const dx=wet.x/wet.y-v.x/v.y,dz=wet.z/wet.y-v.z/v.y;
    mesh.matrix.set(1,dx,0,-reefLevel*dx, 0,1,0,0, 0,dz,1,-reefLevel*dz, 0,0,0,1);
    mesh.matrixWorldNeedsUpdate=true;
  };
}

async function skyWindow(scene) {
  const dome=scene.children.find(c=>c.material?.uniforms?.lowSun);
  const ceiling=dome.material;
  ceiling.uniforms.skin={value:await picture('listeners-ripples')};
  const evening=ceiling.uniforms.evening={value:0};
  ceiling.fragmentShader=waterGrain+'uniform sampler2D skin;uniform float evening;\n'+ceiling.fragmentShader.replace(
    'vec3 n=normalize(vec3(slope.x,-1.,slope.y));',`
      vec2 carry=vec2(.0162,-.0095)*water.clock;
      vec3 wavelet=surfaceGrain(skin,p*.148+carry);
      vec3 wake=surfaceGrain(skin,p.yx*.67+vec2(.311,.222)-1.7*carry.yx);
      vec3 curl=surfaceGrain(skin,p*.046-.47*carry);
      slope+=.58*wavelet.xy+.18*wake.xy+.42*curl.xy;
      vec3 n=normalize(vec3(slope.x,-1.,slope.y));
    `).replace('vec3 broken=lowSun*', 'vec3 broken=.29*lowSun*')
    .replace('return dome+sunlight*',`
      float layer=smoothstep(.16,.82,t.y);
      // The low sky is honey coloured, with a deeper blue overhead.
      // Allow a small, bright region right at the sun.
      dome*=mix(vec3(.253,.294,.22),vec3(.181,.379,.571),layer);
      return dome+sunlight*`)
    .replace('light=mix(overhead(up,sun,lost),',`
      float spread=.018+min(.049,foot*2.1);
      float openSky=smoothstep(.665,.665+spread,inside);
      f=1.-openSky*(1.-f);
      vec3 through=overhead(up,sun,lost);
      through*=mix(vec3(.54,.79,.93),vec3(1.),smoothstep(.13,.82,up.y));
      // Roll off the hard white patches next to the refracted cone as
      // the camera nears the surface. Keep the solar core much brighter.
      vec3 peak=max(vec3(0.),through-.38);
      through=min(through,vec3(.38))+peak/(1.+.69*peak)+.143*peak;
      light=mix(through,`).replace(
    'gl_FragColor=vec4(light,1.);',`
      float upward=smoothstep(.05,.58,v.y);
      light*=mix(vec3(.79,1.07,1.32),vec3(.96,1.14,1.22),upward);
      // Long wavelengths catch the underside of the waves before the
      // camera reaches the air. The light follows the same solar bearing.
      float cone=pow(max(.0,dot(v,water.toSun)),5.);
      float hot=evening*upward*(.25+.75*cone);
      light*=mix(vec3(1.),vec3(1.36,.87,.6),hot);
      light+=vec3(.38,.119,.028)*hot;
      gl_FragColor=vec4(light,1.);
    `);
  return evening;
}

async function fish(scene) {
  const random=lots(125), golden=[], silver=[];
  // Lane offsets in metres, indexed within each seeded shoal. Keep the
  // faster swimmers clear of the moving fins and tails they overtake.
  const amberLanes={3:-.05,14:.05,16:-.115,21:.15,23:-.15,39:-.05,44:-.1,47:.17,50:.25};
  const silverLanes={
    10:-.15,12:-.005,19:-.015,21:.45,22:.2,23:-.05,25:-.1,43:.05,45:.15,49:-.1,50:.05,
    67:.05,86:-.15,92:-.05,93:.1,94:-.05,99:-.1,100:-.065,103:-.1,106:-.105,
    107:.1,113:.3,115:.22,120:.2,126:.45,128:.385,139:.075,143:.15,147:-.05,
    148:-.16,149:.14,150:.1,152:.565,153:.05,159:-.1,160:.05,161:.1,162:.1,
    164:-.05
  };
  function swimmer(out,p,dir,up,size){
    const base=vec(...p), travel=vec(...dir), distance=travel.clone().normalize().multiplyScalar(size*1.47);
    const matrix=facing(p,dir,up,size);
    const phi=p[0]*4+p[1]*2, rate=1.23+.18*Math.sin(phi*4);
    const drift=size*(.77+.29*Math.cos(phi*.39));
    const pos=vec(),nose=vec(),back=vec(...up);
    out.push({matrix,swim(t){
      const phase=phi+t*rate;
      pos.copy(base).addScaledVector(distance,t);
      pos.y+=drift*.215*(Math.sin(phase)-Math.sin(phi));
      pos.z+=drift*.41*(Math.cos(phase)-Math.cos(phi));
      nose.copy(distance);
      nose.y+=drift*.215*rate*Math.cos(phase);
      nose.z-=drift*.41*rate*Math.sin(phase);
      if(out===silver){
        // The shoal turns beneath the wave troughs. Reserve room for
        // the tail and upper fin, and carry the diversion into its tangent.
        const gap=3.666-.47*size-pos.y;
        const arc=Math.hypot(gap,.284);
        const bend=.5*(1-gap/arc);
        const shift=.5*(arc-gap);
        const side=.68*Math.sin(phi);
        pos.z+=side*shift;
        pos.y-=shift;
        nose.z+=side*bend*nose.y;
        nose.y*=1-bend;
      }
      if(out===golden){
        // The copper fish passes in front of the leaders on the descent.
        // Their noses follow the same curved path as their bodies.
        const u=T.MathUtils.clamp((t+3.02)/1.79,0,1);
        pos.z-=.52*(1-u*u*(3-2*u));
        nose.z+=.52*(6*u*(1-u))/1.79;
      }
      back.z=up[2]+.21*Math.cos(phase);
      return facing(pos.toArray(),nose.toArray(),back.toArray(),size,matrix);
    }});
  }
  for(let i=0;i<51;i++) {
    const u=(i+random())/51;
    const wide=Math.sin(Math.PI*u);
    const x=-1.96+5.12*u, y=1.47+.53*Math.sin(u*5.4+.09)+.68*(random()-.5)*wide;
    const z=-1.05-2.84*u+.95*Math.cos(6.73*u)+1.85*(random()-.5);
    const dir=[1,.55*Math.cos(5.4*u)-.09,-.3-.57*Math.sin(7.63*u)];
    swimmer(golden,[x,y,z+(amberLanes[i]??0)],dir,[-.1,1,.43*Math.sin(i)],.173+.18*random());
  }
  for(let i=0;i<165;i++){
    const u=random(), x=-8.32+14.71*u, z=-6.4-2.9*Math.cos(u*5.56)+random()*2.56;
    swimmer(silver,[x,2.22+1.29*u+Math.sin(u*9)*.43+.62*(random()-.5),z+(silverLanes[i]??0)],
      [-1,-.13,.62*Math.sin(5.56*u)],[0,1,random()-.5],.18+.26*random());
  }
  const [amber,copper,shoal,flock]=await Promise.all([
    glider(scene,{bronze:.71}),glider(scene),
    glider(scene,{school:golden.map(s=>s.matrix)}),
    glider(scene,{bronze:.03,school:silver.map(s=>s.matrix)})
  ]);
  const eye=vec();
  function swim(t){
    amber.setPose(amberPath(t));
    copper.setPose(copperPath(t));
    shoal.setPose({phase:12.64*t});flock.setPose({phase:11.18*t});
    shoal.arrange(golden.map(s=>s.swim(t)));
    flock.arrange(silver.map(s=>s.swim(t)));
    // Cornea on the camera side, in the Blender mesh's local frame.
    copper.root.localToWorld(eye.set(.064,.022,-.388));
  }
  return {swim,eye};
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
  const arrive=underWater(scene,{density:.067,surface:reefLevel,snow:.28});
  const {sun}=scene.userData;
  const evening=await skyWindow(scene);
  sun.position.set(-6.6,9.5,-10.59);
  const light=sunlightAtPort(sun);
  const stones=[[-2,1.4,.52],[2.5,.71,.62],[-3.68,-2.1,.97]];
  const bed=await createBed(renderer,{rest,stones});
  const slide=await createSand(scene,bed,{middle:[.08,1.8],rest});
  for(const part of scene.children)if(part.geometry?.attributes.wide)part.rotation.y=-.57;
  const seconds=14.37;
  // Set up the receiver on the sand before adding the live casters.
  // lightWater sets every opaque mesh to cast by default.
  lightWater(scene,sun,7.5);
  const reef=await gardens(scene,rest);
  const pass=await fish(scene);
  reefLight(scene);
  put(scene,new T.HemisphereLight(new T.Color(.093,.65,1.72),new T.Color(.74,.53,.42),1.14));
  const day={hour:.654,light:1.27,lagoon:.53};
  arrive(seconds,day);
  slide(swingAt(seconds),fineness);
  const edits=placements(scene,marks);
  if(edits)place(scene,edits);
  const relight=edits?.changes.some(edit=>edit.target==='s.'+scene.children.indexOf(sun));
  light.pose(181.5);
  bed.show(.94*bed.last,light.wet,fineness);
  const beams=rays(scene,sun);
  const early=scene.onBeforeRender;
  scene.onBeforeRender=(...args)=>{
    early(...args);
    if(!relight)water.toSun.copy(light.wet);
    water.veil.g*=1.31;
    water.veil.b*=1.38;
    water.clear.y*=.88;
    water.halo.multiplyScalar(.31);
  };
  return {scene,camera,eye:pass.eye,light,dispose(){bed.dispose();reef.dispose();},update({time}){
    const t=T.MathUtils.clamp(time-181.5,-5,2.2);
    reef.time.value=t;
    pass.swim(t);
    slide(swingAt(seconds+t),fineness);
    look(camera,[.79,1.092,4.31],[-.64,1.97,-2.6],{fov:61.5,aperture:.115,focus:3.52});
    evening.value=T.MathUtils.smoothstep(time,181.85,183.42);
    day.hour=.654+.039*evening.value;
    // The daylight model reads the key's bearing and adjusts its elevation.
    // Supply the bearing for this frame, then restore the refracted ray.
    light.pose(time);
    arrive(seconds+t,day);
    light.aim();
    if(relight)place(scene,edits);
    beams(seconds+t,light.wet);
  }};
}
