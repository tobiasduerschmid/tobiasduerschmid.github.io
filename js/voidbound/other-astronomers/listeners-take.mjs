// The Listeners. The receiver unfolds under the morning sea, rises into
// the night and joins hundreds of others waiting for an answer.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import {createSwimmer,signal} from './swimmer.mjs';
import {ease} from './sea.mjs';
import {picture} from './assets.mjs';
import {conditions,listenerSwell,openSea,waterlineAt} from './listeners-sea.mjs';
import {createFan,emergingSpan,opening} from './listeners-fan.mjs';
import {createField} from './listeners-field.mjs';
import {createShafts} from './listeners-shafts.mjs';
import {createBurst} from './listeners-burst.mjs';
import {wetLens} from './listeners-glass.mjs';
import {recordingMirror} from './recording-mirror.mjs';
import {createListenerCamera,crossing,surfacing,track} from './listeners-path.mjs';

// Seconds since the beginning of the take at which each shot starts.
const starts={listen:0,everywhere:7.11,silent:17.32};
const beats=[17.9,18.42,19.6,20.12];

const hubHeight=track([0,-14.5],[6.9,-14.2],[12.5,1.7],[30,1.7]);

// Two of the builders: one passes the closed wing and follows a ray to its tip, one comes up beside it in the night.
const passing=track([0,14.5,-17.6,8.5],[2.2,10,-15.8,6.6],[4.6,3.6,-12.2,6.4],[7,-4.6,-7.4,5],[9.6,-13,-3.4,0]);
const risen=17.74;
const breathing=track([16,7.66,-2.74,9.34],[risen,5.66,.06,7.17],[19.18,4.65,.155,5.5],
  [20.56,3.65,.09,4.31],[21.47,3.04,-.56,3.6],[24.8,.45,-4.6,.7]);
const [wakeX,,wakeZ]=breathing(risen);

/** Follow the swimmer's course in the moving water. Return its height relative to that water for the wake. */
function along(swimmer,way,ocean,s,scale,lean=0){
  const [a,b,c]=[-.25,0,.25].map(d=>new T.Vector3(...way(s+d))), ahead=c.clone().sub(a), turn=(c.x-b.x)*(b.z-a.z)-(c.z-b.z)*(b.x-a.x);
  const {root}=swimmer;
  const [dx,dy,dz]=ocean.offsetAt(b.x,b.z,Math.max(0,-b.y),s);
  root.position.set(b.x+dx,b.y+dy,b.z+dz);
  root.rotation.set(Math.atan2(ahead.y,Math.hypot(ahead.x,ahead.z)),Math.atan2(-ahead.x,-ahead.z),T.MathUtils.clamp(turn*6,-.6,.6)+lean,'YXZ');
  root.scale.setScalar(scale);
  return b.y;
}
const unfolds=opening(.9,7.2), folds=opening(21.3,25.1);

// Only the exposed film of water on the back mirrors the sky and the
// open fan. The pigment and the moving wave of light show through it.
function wetBack(material,fan){
  const before=material.onBeforeCompile, key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+' wet back';
  material.onBeforeCompile=(shader,renderer)=>{
    before.call(material,shader,renderer);
    shader.uniforms.mirrorHub=fan.uniforms.hub;
    shader.uniforms.mirrorLight=fan.uniforms.watching;
    shader.fragmentShader='uniform vec3 mirrorHub; uniform float mirrorLight;\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>',`
        vec3 place=cameraPosition-vViewPosition*mat3(viewMatrix);
        vec3 toFan=normalize(mirrorHub+vec3(0.,4.,0.)-place);
        vec3 toSky=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
        float shore=pow(max(dot(toSky,toFan),0.),4.)*mirrorLight;
        vec3 sheen=vec3(.090,.27,.49)*(.46+.54*smoothstep(-.66,.78,toSky.y))+vec3(.98,.41,.118)*shore;
        float angle=1.-saturate(dot(normal,normalize(vViewPosition)));
        float edge=.255+.735*angle*angle;
        outgoingLight+=sheen*edge*smoothstep(-.017,.021,place.y);
        #include <opaque_fragment>`);
  };
}

export async function createListeners({renderer}={}){
  const scene=new T.Scene(), below=new T.Scene(), state=conditions();
  const {camera,aim}=createListenerCamera();
  const operator=await recordingMirror(renderer);
  const fan=await createFan({state,operator});
  const ocean=listenerSwell();
  const field=createField({state,fan,ocean}), shafts=createShafts({state,fan});
  scene.add(fan.upright,field.upright,shafts.mesh);
  below.add(fan.mirrored,field.mirrored);
  const sea=await openSea(scene,{state,ocean,cast:below,renderer,sunWay:new T.Vector3(-.40,.745,-.53)});
  scene.userData.water.apply();
  field.portrait(renderer);
  scene.userData.water.leave();
  await sea.ready;
  const lens=wetLens({state,heavensBelow:sea.heavensBelow});
  scene.add(lens.group);
  const [x,,z]=crossing, burst=createBurst({state,heavensBelow:sea.heavensBelow,ripples:await picture('listeners-ripples'),out:[x,z],
    fan:(i,share)=>{const angle=(i*2-1)*1.44, r=1.6+9*share;return [Math.sin(angle)*r,1.5+Math.cos(angle)*r,.9*share*share];}});
  scene.add(burst.group);
  const guide=createSwimmer({seed:5}), visitor=createSwimmer({seed:9}), lamp=new T.PointLight(0xff9a45,90,60,2);
  visitor.mesh.material.defines.COUNCIL=1;
  wetBack(visitor.mesh.material,fan);
  lamp.userData.noHaze=true;
  scene.add(guide.root,visitor.root,lamp);
  scene.userData.look={exposure:1,shade:0,haze:0,lampHaze:0,bloom:1.2};

  function update(frame){
    const {name,seconds,time,fineness=2}=frame;
    const s=starts[name]+seconds, height=hubHeight(s)[0];
    const hub=height+ocean.offsetAt(0,0,Math.max(1.5,-height),s)[1];
    aim(frame,s,hub);
    const {x:cx,y:cy,z:cz}=camera.position;
    const lensHeight=cy-ocean.offsetAt(cx,cz,0,s)[1];
    const evening=ease(6.2,surfacing+.2,s), emerged=ease(.02,1.15,cy), out=s-surfacing;
    const wake=emergingSpan(hub)*(1-ease(11.8,13.5,s));
    operator.update(camera,time,ease(0,2,-cy),camera.userData.focus);
    waterlineAt(lensHeight,s,state.waterline.value);
    // Two and two, a long wait, and no answer.
    const pulse=from=>ease(from,from+.07,s)*(1-ease(from+.22,from+.5,s)), sent=beats.map(pulse).reduce((a,b)=>a+b);
    // Each beat of the marks runs out along the rays as a wave of light in the glass.
    // The next call starts while the previous one is still travelling to the tips.
    const beat=beats.findLastIndex(from=>s>=from);
    const front=i=>i<0?-9:(s-beats[i])*19-1;
    const last=i=>21.15+1.5*((i*7)%26)/26;
    fan.unfold({at:[0,hub,0],time,open:(i,ago)=>unfolds(s-ago,i)*(1-.985*folds(s-ago,i)),
      lamps:i=>ease(8.2+.05*i,9+.05*i,s)*(1-ease(last(i),last(i)+.35,s)),
      rose:(.38+.62*ease(7.6,9,s))*(1-.72*ease(17.2,18,s))*(1-ease(22.9,24,s)),marks:sent*2.1+.13*(1-ease(22.9,24,s)),
      watching:ease(8,9.5,s)*(1-ease(21.4,23.4,s)),call:front(beat),previousCall:front(beat-1),wet:1-ease(0,6,out)});
    field.update({clock:s,waking:[surfacing-.4,15.2],sleeping:[21.9,24.2]});
    shafts.update({visible:cy<-.3,fineness,half:Math.max(.12,84*Math.PI/180*unfolds(s,3))});
    guide.root.visible=s<9.4;
    if(guide.root.visible){along(guide,passing,ocean,s,1.25);guide.swim(time,{energy:.8,glide:.45*ease(1,2.5,s),look:.6*ease(2.5,4.5,s),
      ...signal(s,2.3,2,1.08,4.1)});}
    visitor.root.visible=s>16;
    state.skimming.value.set(0,0,0);
    if(visitor.root.visible){
      const heightAboveWater=along(visitor,breathing,ocean,s,1.32,.08);
      const reach=ease(17.32,18.53,s)*(1-ease(20.25,21.54,s));
      visitor.swim(time,{energy:.37,glide:.78*reach,reach:.86*reach,palm:.68*reach,
        ...signal(s,17.17,2,1.42,4.54)});
      const {position,rotation}=visitor.root;
      state.skimming.value.set(position.x,position.z,ease(-.50,.04,heightAboveWater));
      state.course.value.set(-Math.sin(rotation.y),-Math.cos(rotation.y));
    }
    lamp.position.set(0,hub+2.5,3);
    lamp.intensity=24+94*evening+35*sent;
    scene.userData.look.clarity=1-.45*evening;
    scene.userData.look.vibrance=.41*evening;
    scene.userData.look.exposure=.96+.16*evening;
    lens.update(lensHeight,s-surfacing-.55);
    burst.update(s-surfacing,fineness);
    fan.fineness(fineness);
    field.upright.visible=field.mirrored.visible=cy>-1;
    sea.update({time,waveTime:s,camera,sun:T.MathUtils.lerp(T.MathUtils.lerp(.87,.42,evening),.03,emerged),gold:.13+.67*evening,sky:evening,air:0,fineness,
      foam:[.75*ease(6.5,8.5,s)*(1-ease(surfacing,surfacing+1.4,s)),wake,out,hub],burst:[x,z],
      swell:T.MathUtils.lerp(.045+.018*ease(6.5,9,s),.0035,ease(surfacing,surfacing+1.3,s)),fine:T.MathUtils.lerp(.032,.0032,ease(surfacing-.3,surfacing+1.5,s)),glow:1,
      turn:new T.Quaternion(),starlight:1.08,lastLight:(1.68-.92*ease(11.5,17,s))*(1-ease(17.6,21.4,s)),broken:s<17?[x,z,out]:[wakeX,wakeZ,s-risen]});
  }
  return {scene,camera,update,dispose(){for(const part of [fan,field,shafts,sea,lens,burst,operator]) part.dispose();}};
}
