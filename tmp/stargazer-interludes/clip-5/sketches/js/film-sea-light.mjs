// The light of the star in deep water. The star itself is never seen from here.
//
// The garden lies sixty metres under the surface, the old window thirty-eight. Everything here follows from that depth:
// the sky is squeezed into a circle 49 degrees round the zenith, and beyond it the surface mirrors the sea. On the long way
// down the light of the star is bent by every wave and scattered by the water, until only a wide glow is left, high up,
// without an edge. That glow counts, and its shafts and the light on sand and towers go with it.
// Red is gone after a few metres, then green goes slowly, and blue goes last.
import * as T from '/three/three.module.js';
import {optics,water} from '/js/water.mjs';

const bedDepth=60.2;
const colour=rgb=>new T.Color(...rgb);
const metres=rgb=>new T.Vector3(...rgb);

// OPEN WATER is what one sees along the sand where nothing stands. SUNK is how far the most distant towers stand in the
// water of the reef, HOMES how many of their windows are lit. What a mood leaves out stays as the reef has it.
// GLOW is the light in the middle of the blurred place where the star stands, SPREAD what the water carries far round it.
// CLEAR takes light on the way to the eye, SUNWAY on the way down from the star, both for each metre.
// By day the reef keeps the water and the colours it always had. Only the far towers sink a little into the blue,
// and where one looks up there is the blurred light instead of the star.
export const dayGarden={sunk:.4,homes:1.7};
export const lookingUp={sunk:.4,homes:1.7,glow:colour([.215,.275,.255]),spread:colour([.018,.045,.068])};
export const lastEvening={
  open:colour([.0024,.0155,.050]), round:colour([.0085,.0125,.0075]), sky:colour([.05,.24,.38]), glow:colour([.088,.106,.080]), spread:colour([.004,.018,.054]),
  clear:metres([.062,.030,.026]), down:metres([.047,.024,.019]), sunway:metres([.024,.0172,.0112]),
  key:colour([1,.83,.52]), power:.42, soft:9, sunk:1, homes:1
};

/** Where the star stands on the last evening: 42 degrees high, low over the horizon in the air above. */
export const eveningStar=new T.Vector3(-.3054,.674,-.6723).normalize();

// What is left of the sky, of the water's own glow and of the ground's light when the star is at its darkest.
const afterglow=.5;

// From so far below, the waves are no more than a faint shimmer, and the edge of the bright circle is a soft one.
const blurredStar=`
    if(blurred.y>.5&&v.y>.012&&depth>0.){
      // Broader than high, and never quite round: the long swell far above bends it a little to one side and the other.
      vec3 aside=normalize(cross(vec3(0.,1.,0.),water.toSun)), above=cross(water.toSun,aside);
      vec2 off=vec2(dot(v,aside),dot(v,above));
      off*=vec2(.62,1.)*(1.+.13*sin(7.*off.x+3.*off.y+.31*water.clock)+.10*sin(5.*off.y-8.*off.x-.23*water.clock));
      float away=dot(v,water.toSun)>0. ? length(off) : 1.5;
      float circle=smoothstep(.36,.90,v.y);
      vec3 calm=sky*.62*circle*exp(-water.clear*depth/max(v.y,.3))+between(depth,v,min(depth/v.y,900.));
      light=mix(calm,light,.16);
      // No step and no plateau anywhere: it only gets less and less.
      float close=1.+away*away/.058, wide=1.+away*away/.24;
      light+=(glowing/(close*sqrt(close))+spreading/wide)*blurred.x*smoothstep(-.05,.4,v.y);
    }
`;
function blurTheStar(material,blurred){
  Object.assign(material.uniforms,{blurred:{value:blurred},glowing:{value:new T.Color()},spreading:{value:new T.Color()}});
  material.fragmentShader=material.fragmentShader
    .replace('vec3 overhead(vec3 t,vec3 sun,float rough) {',`
      uniform vec2 blurred;      // how much of its light comes through, 1 where this light is used
      uniform vec3 glowing,spreading;
      vec3 overhead(vec3 t,vec3 sun,float rough) {
        if(blurred.y>.5)return sky*mix(.72,1.12,t.y);`)
    .replace('gl_FragColor=vec4(light,1.);',blurredStar+'    gl_FragColor=vec4(light,1.);');
  if(!material.fragmentShader.includes('if(blurred.y>.5)return')||!material.fragmentShader.includes('light=mix(calm,light'))throw Error('The surface of the sea has changed');
  material.needsUpdate=true;
}

// The farthest towers were painted for a dark sea. In daylight they stand in the same water as everything else.
function sinkIslands(material,sunk,homes){
  material.uniforms.homes=homes;
  material.uniforms.water={value:water};
  material.uniforms.sunk=sunk;
  material.vertexShader=material.vertexShader.replace('void main(){','varying vec3 stands;\nvoid main(){')
    .replace('island=instanceMatrix[3].x;','island=instanceMatrix[3].x; stands=world;');
  material.fragmentShader=`${optics}\nuniform float sunk,homes; varying vec3 stands;\n`+material.fragmentShader
    .replace('float lit=step(.61,','float lit=homes*step(.61,')
    .replace('gl_FragColor=vec4(blue*daylight,1.);',`
      vec3 way=stands-cameraPosition; float far=length(way);
      vec3 wet=blue*exp(-water.clear*far)+between(water.surface-cameraPosition.y,way/far,far);
      gl_FragColor=vec4(mix(blue*daylight,wet,sunk),1.);`);
  if(!material.fragmentShader.includes('mix(blue*daylight,wet,sunk)'))throw Error('The far towers have changed');
  material.needsUpdate=true;
}

/**
 * Lights a reef with the star above the surface. Call shine(mood,open) after reef.update() in every frame; OPEN is
 * how much of the star's light comes through, from 0 to 1. shine(null) gives the reef its own light back.
 */
export function seaLight(scene){
  const ceiling=scene.children.find(ob=>ob.material?.uniforms?.lowSun).material;
  const islands=[];
  scene.traverse(ob=>{if(ob.isInstancedMesh&&ob.material?.uniforms?.daylight)islands.push(ob.material);});
  const blurred=new T.Vector2(1,0), sunk={value:0}, homes={value:1}, key=scene.userData.sun;
  const fromTheSand=scene.children.find(ob=>ob.isHemisphereLight);
  const reefShafts=[];
  scene.traverse(ob=>{const u=ob.material?.uniforms; if(u?.power&&u.loss&&u.seconds)reefShafts.push(u);});
  blurTheStar(ceiling,blurred);
  for(const material of new Set(islands))sinkIslands(material,sunk,homes);
  const rest={softness:key.shadow?.radius ?? 1,loss:reefShafts.map(u=>u.loss.value.clone())};
  let mood=null,day=1;
  const prepareWater=scene.onBeforeRender;
  scene.onBeforeRender=(...args)=>{
    prepareWater(...args);
    if(!mood)return;
    if(!mood.open){
      water.veil.multiplyScalar(day);
      water.halo.multiplyScalar(blurred.x);
      return;
    }
    water.clear.copy(mood.clear);
    water.down.copy(mood.down);
    water.sunDown.copy(mood.sunway);
    // between() darkens the veil with the depth of the eye. Undo that for the sand, where the open water is given.
    for(const [c,axis] of [['r','x'],['g','y'],['b','z']]){
      const way=Math.exp(mood.down[axis]*bedDepth);
      water.veil[c]=mood.open[c]*day*way/.87;
      water.halo[c]=mood.round[c]*blurred.x*Math.exp(bedDepth*(.3*mood.down[axis]+.7*mood.down.y))*.22;
    }
  };
  return {
    shine(next,open=1){
      mood=next;
      day=afterglow+(1-afterglow)*open;
      blurred.set(open,mood?.glow ? 1 : 0);
      sunk.value=mood?.sunk ?? 0;
      homes.value=mood?.homes ?? 1;
      if(key.shadow)key.shadow.radius=mood?.soft ?? rest.softness;
      for(const [i,u] of reefShafts.entries()){
        u.loss.value.copy(mood?.clear ?? rest.loss[i]);
        if(mood)u.power.value*=open;
      }
      if(!mood)return;
      key.intensity*=(mood.power ?? 1)*open;
      fromTheSand.intensity*=day;
      const {lowSun,sky,glowing,spreading}=ceiling.uniforms;
      if(mood.glow){
        lowSun.value=0;
        glowing.value.copy(mood.glow);
        spreading.value.copy(mood.spread);
      }
      if(mood.key)key.color.copy(mood.key);
      if(mood.sky)sky.value.copy(mood.sky);
      sky.value.multiplyScalar(day);
    }
  };
}
