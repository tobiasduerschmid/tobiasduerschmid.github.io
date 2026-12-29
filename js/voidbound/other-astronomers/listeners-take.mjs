// The Listeners, shots 'listen', 'everywhere' and 'silent': one long take. Their receiver unfolds under the morning sea, rises through the
// surface into the night, and is one of hundreds that wait for an answer.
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
import {view} from './set.mjs';

// Seconds since the beginning of the take at which each shot starts.
const starts={listen:0,everywhere:7.11,silent:17.32};
const surfacing=10.9, beats=[17.9,18.42,19.6,20.12];

/** A smooth way through [second, value …], which starts and ends at rest. */
function track(...keys){
  const size=keys[0].length-1;
  const slope=(i,k)=>{
    if(i===0||i===keys.length-1) return 0;
    const [a,b,c]=[keys[i-1],keys[i],keys[i+1]], left=(b[k]-a[k])/(b[0]-a[0]), right=(c[k]-b[k])/(c[0]-b[0]);
    // A value that turns round rests there; between two others it never overshoots.
    return left*right<=0?0:2*left*right/(left+right);
  };
  return t=>{
    let i=0;
    while(i<keys.length-2&&t>keys[i+1][0]) i++;
    const a=keys[i], b=keys[i+1], h=b[0]-a[0], p=T.MathUtils.clamp((t-a[0])/h,0,1), q=p*p*(3-2*p), r=p*(1-p);
    return Array.from({length:size},(_,k)=>a[k+1]+(b[k+1]-a[k+1])*q+h*r*(slope(i,k+1)*(1-p)-slope(i+1,k+1)*p));
  };
}

const hubHeight=track([0,-14.5],[6.9,-14.2],[12.5,1.7],[30,1.7]);
const eye=track([0,9.6,-26,12.6],[3.9,7.2,-24.7,13.9],[7.4,5,-19.6,18.6],[9.2,4.6,-13,19.6],[surfacing,4.2,0,22.4],[11.75,4.4,3.5,23.8],[12.6,4.9,4.5,25.4],[15.5,13,21.5,56],[17.4,13.5,22,57],[22.6,8,6.4,37],[25,7.4,6.1,36.4]);
const target=track([0,.5,-11,0],[3.6,.3,-9.5,0],[7.4,.6,-7.6,0],[9.3,.8,-1.6,2],[surfacing,1.8,6.8,0],[12,2.8,6.2,0],[12.7,3.1,6,0],[15.5,11.5,12.2,0],[17.4,11.5,12.4,0],[22.6,6,6.8,0],[25,6,7,0]);
// Two of the builders: one passes the closed wing and follows a ray to its tip, one comes up beside it in the night.
const passing=track([0,14.5,-17.6,8.5],[2.2,10,-15.8,6.6],[4.6,3.6,-12.2,6.4],[7,-4.6,-7.4,5],[9.6,-13,-3.4,0]);
const breathing=track([18.6,16.5,-3.4,15.5],[20.6,13.2,-.35,14.4],[21.5,11.4,.10,13.8],[22.4,9.4,-.60,13.1],[24.8,4.8,-4.6,11]);
const risen=21.35;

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
  const scene=new T.Scene(), below=new T.Scene(), camera=new T.PerspectiveCamera(39,16/9,.08,3200), state=conditions();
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
  const [x,,z]=eye(surfacing), burst=createBurst({state,heavensBelow:sea.heavensBelow,ripples:await picture('listeners-ripples'),out:[x,z],
    fan:(i,share)=>{const angle=(i*2-1)*1.44, r=1.6+9*share;return [Math.sin(angle)*r,1.5+Math.cos(angle)*r,.9*share*share];}});
  scene.add(burst.group);
  const guide=createSwimmer({seed:5}), visitor=createSwimmer({seed:9}), lamp=new T.PointLight(0xff9a45,90,60,2);
  wetBack(visitor.mesh.material,fan);
  lamp.userData.noHaze=true;
  scene.add(guide.root,visitor.root,lamp);
  scene.userData.look={exposure:1,shade:0,haze:0,lampHaze:0,bloom:1.2};

  function update({name,seconds,time,fineness=2}){
    const s=starts[name]+seconds, at=eye(s), height=hubHeight(s)[0];
    const hub=height+ocean.offsetAt(0,0,Math.max(1.5,-height),s)[1];
    const lensHeight=at[1]-ocean.offsetAt(at[0],at[2],0,s)[1];
    const evening=ease(6.2,surfacing+.2,s), emerged=ease(.02,1.15,at[1]), out=s-surfacing;
    const wake=emergingSpan(hub)*(1-ease(11.8,13.5,s));
    view(camera,at,target(s),.03*Math.sin(s*.31)*ease(0,2,s));
    camera.updateMatrixWorld();
    camera.userData.focus=Math.hypot(at[0],at[1]-hub,at[2]);
    operator.update(camera,time,ease(0,2,-at[1]),camera.userData.focus);
    // Keep the relay legible on the wide view, then let the distant
    // shoreline soften as the lens comes back to the breaking wave.
    const wide=ease(12.4,15.5,s)*(1-ease(17.55,21.3,s));
    camera.userData.aperture=.5-.18*wide;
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
    shafts.update({visible:at[1]<-.3,fineness,half:Math.max(.12,84*Math.PI/180*unfolds(s,3))});
    guide.root.visible=s<9.4;
    if(guide.root.visible){along(guide,passing,ocean,s,1.25);guide.swim(time,{energy:.8,glide:.45*ease(1,2.5,s),look:.6*ease(2.5,4.5,s),
      ...signal(s,2.3,2,1.08,4.1)});}
    visitor.root.visible=s>18.7;
    state.skimming.value.set(0,0,0);
    if(visitor.root.visible){
      const heightAboveWater=along(visitor,breathing,ocean,s,1.25,.5);
      visitor.swim(time,{energy:.35,glide:.5,
      ...signal(s,19.8,0,.82,3.4)});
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
    field.upright.visible=field.mirrored.visible=at[1]>-1;
    sea.update({time,waveTime:s,camera,sun:T.MathUtils.lerp(T.MathUtils.lerp(.87,.42,evening),.03,emerged),gold:.13+.67*evening,sky:evening,air:0,fineness,
      foam:[.75*ease(6.5,8.5,s)*(1-ease(surfacing,surfacing+1.4,s)),wake,out,hub],burst:[x,z],
      swell:T.MathUtils.lerp(.045+.018*ease(6.5,9,s),.0035,ease(surfacing,surfacing+1.3,s)),fine:T.MathUtils.lerp(.032,.0032,ease(surfacing-.3,surfacing+1.5,s)),glow:1,
      turn:new T.Quaternion(),starlight:1.08,lastLight:(1.68-.92*ease(11.5,17,s))*(1-ease(17.6,21.4,s)),broken:s<17?[x,z,out]:[11.6,13.9,s-risen]});
  }
  return {scene,camera,update,dispose(){for(const part of [fan,field,shafts,sea,lens,burst,operator]) part.dispose();}};
}
