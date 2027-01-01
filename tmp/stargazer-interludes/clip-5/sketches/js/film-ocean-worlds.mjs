// The same three spheres fill the final experiment and the first seconds
// after the camera crosses the meniscus. Weather is evaluated on each sphere.
import * as T from '/three/three.module.js';
import {createPlanet} from '/js/cosmos-planet.mjs';
import {curve} from '/js/cosmos-path.mjs';
import {orbitalWater} from './film-orbital-water.mjs';
import {milkyWay} from './film-sky.mjs';
import {stage} from './film-light.mjs';
import {look} from './draft-kit.mjs';

const worlds=[
  {name:'Pale moon',centre:[.46,1.14,-10.76],r:.49,axis:[.36,2.22,1.1],water:[.045,.251,.329],light:1.48},
  {name:'The neighbouring ocean',centre:[2.74,.052,-6.63],r:.84,axis:[1.22,1.41,-.39],water:[.014,.09,.31],light:1.26},
  {name:'Channel gliders',centre:[-1.025,-.39,-3.61],r:1,axis:[.56,3.86,.41],water:[.012,.158,.243],light:1.45}
];
const near=worlds.at(-1);
const track=[0,1.9,3.55,4.77,5.59,6.19,6.86,7.35];
const distance=curve(track,[Math.hypot(...near.centre),3.45,2.81,2.134,1.48,1.143,1.019,1.002]);
const bank=curve(track,[0,-.019,-.064,-.089,-.062,-.036,-.021,0]);
const dive=curve(track,[0,.055,.29,.57,.78,.91,1,1]);
const gaze=curve(track,[0,.049,.28,.61,.91,.99,1,1]);
const sun=new T.Vector3(.889,.446,.251).normalize();

export async function starWaterData(){
  const files=await Promise.all(['json','bin'].map(async ext=>{
    const reply=await fetch('/assets/clip5/sets/starwater.'+ext);
    if(!reply.ok)throw Error('Missing Paradise catalogue '+ext);
    return ext==='bin'?reply.arrayBuffer():reply.json();
  }));
  return files;
}
export function plunge(camera,t) {
  const centre=new T.Vector3(...near.centre);
  const q=dive(t);
  const eye=centre.clone().negate().normalize().lerp(new T.Vector3(.144,.018,.993),q).normalize()
    .multiplyScalar(distance(t)).add(centre);
  const subject=new T.Vector3(0,0,-3.61).lerp(centre,gaze(t));
  look(camera,eye.toArray(),subject.toArray(),{fov:49.6+4.23*q,roll:bank(t),focus:distance(t)});
}

async function globe(spec) {
  const model=await createPlanet();
  model.name=spec.name;
  // The model is a true ray/sphere intersection. Adapt only its pigmentation
  // and the altitude of the cloud deck in units of this planet's radius.
  const gas=model.material;
  gas.fragmentShader=orbitalWater(gas.fragmentShader)
    .replace('const vec3 jade=vec3(.0085,.072,.056);','uniform vec3 jade; uniform float descent;')
    .replace('smoothstep(-3.6,1.16,log','smoothstep(-4.3,-.53,log')
    // The last few kilometres move the remaining cloud wisps out of frame.
    // Once the bay opens, the light reaches the clear shallows below them.
    .replace('vec3 air=vec3(d.xy*mix(.45,.18,entry),.61+.063*entry);',`
      float proximity=smoothstep(.0,.46,descent);
      vec2 wind=vec2(.06,.04)*entry+vec2(-.015,.072)*proximity;
      vec3 air=vec3(d.xy*mix(.63,.11,entry)*(1.-.88*proximity)+wind,.61+.063*entry);`)
    .replace('rgb=mix(rgb,scattered,inside*(.71+.23*cloudPath));',`
      float breakThrough=smoothstep(.24,.85,entry);
      vec3 shallows=mix(vec3(.015,.167,.238),vec3(.089,.387,.437),detail);
      float veilEdge=smoothstep(.29,.78,cloudPath+.24-.45*breakThrough);
      vec3 column=mix(shallows,scattered,.31+.65*veilEdge);
      rgb=mix(rgb,column,inside*(.69+.29*cloudPath));`)
    // The orbital cloud itself occludes the moving reef. Thin gaps open
    // first, with the edges of the bank flowing past the lens last.
    .replace('color=vec4(rgb*brightness',`
      float vapour=.68*cloudPath+.32*detail;
      float gap=.29*(vapour-.37)+.11*length(d.xy);
      opacity*=1.-smoothstep(.0,.29,descent-gap*sin(6.283185*min(.5,descent)));
      color=vec4(rgb*brightness`);
  if(!gas.fragmentShader.includes('float vapour=')||!gas.fragmentShader.includes('float proximity=')){
    throw Error('Paradise cloud projection is missing from the planet shader');
  }
  gas.uniforms.jade={value:new T.Vector3(...spec.water)};
  gas.uniforms.descent={value:0};
  function update(camera,time,fineness){
    model.setFineness(fineness);
    const {centre,toPlanet,sun:light,brightness}=model.uniforms;
    centre.value.fromArray(spec.centre).applyMatrix4(camera.matrixWorldInverse).divideScalar(spec.r);
    light.value.copy(sun).transformDirection(camera.matrixWorldInverse);
    const [x,y,z]=spec.axis;
    const turn=new T.Matrix4().makeRotationFromEuler(new T.Euler(x,y+.027*time,z));
    toPlanet.value.setFromMatrix4(turn.multiply(camera.matrixWorld));
    brightness.value=spec.light;
  }
  return {model,update};
}

export async function oceanWorlds({fineness=2,catalogue}) {
  const {scene,camera}=stage({density:0,near:.002,far:9860,grade:{
    exposure:1.17,warmth:.31,shade:0,bloom:.84,haze:0,grain:.48,vignette:.79,vibrance:.25
  }});
  const [catalog,planets]=await Promise.all([catalogue??starWaterData(),Promise.all(worlds.map(globe))]);
  const sky=milkyWay(...catalog,true);
  const veil=sky.children[0].material;
  veil.fragmentShader=veil.fragmentShader.replace('float haze=exp(-abs(look.y)*22.);','float haze=0.;')
    .replace('(.51+1.31*dust)','(.23+.72*dust)');
  // The galaxy will be overhead when we reach night on this world.
  sky.rotation.set(-.18,-.06,.12);
  scene.add(sky);
  planets.forEach(({model},i)=>{model.renderOrder=i+1;scene.add(model);});
  const foreground=planets.at(-1).model;
  function belowClouds(water,phase){
    foreground.uniforms.descent.value=phase;
    water.renderOrder=foreground.renderOrder-.5;
    scene.add(water);
  }
  function update(frame) {
    foreground.uniforms.descent.value=0;
    const t=T.MathUtils.clamp(frame.time-172,0,7.35);
    plunge(camera,t);
    for(const planet of planets)planet.update(camera,t,fineness);
  }
  update({time:172});
  return {scene,camera,update,belowClouds,dispose(){veil.uniforms.grains.value.dispose();}};
}
