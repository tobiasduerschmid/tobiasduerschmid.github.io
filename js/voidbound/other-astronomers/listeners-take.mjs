// The Listeners. The receiver unfolds under the morning sea, rises into
// the night and joins hundreds of others waiting for an answer.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import {play} from './builder-acting.mjs';
import {signal} from './swimmer.mjs';
import {createListener} from './builder-signs.mjs';
import {ease} from './sea.mjs';
import {picture} from './assets.mjs';
import {patched} from './reef-surface.mjs';
import {conditions,listenerSwell,openSea,surfaceAtActor,waterlineAt} from './listeners-sea.mjs';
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
// Swim past the lower-left edge before the camera breaks the surface.
const passing=track([0,14.5,-17.6,8.5],[2.2,10,-15.8,6.6],[4.6,3.6,-12.2,6.4],
  [7,-4.6,-7.4,5],[9.6,-13,-3.4,0],[11.9,-20,-2.7,-4.4]);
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

// Keep the two sides of the waterline together through every wing stroke.
// The mirror mesh is upside down about y=0. Lift its image to the local wave.
const waterContact=`
  vec3 bodyPoint=(modelMatrix*vec4(transformed,1.)).xyz;
  float sideOfSea=sign(determinant(mat3(modelMatrix)));
  vec2 slope;
  float waterHeight=surfaceAt(bodyPoint.xz,slope);
  float freeboard=sideOfSea*bodyPoint.y-waterHeight;
  vWaterContact=vec3(freeboard,sideOfSea,1.);
  if(sideOfSea<0.){
    mvPosition+=viewMatrix[1]*(2.*waterHeight);
  }else if(freeboard<.02){
    // The wrist dips through the surface while the palm stays in air.
    // Project its refracted ray back to the local tangent of the wave.
    vec3 incoming=normalize(bodyPoint-cameraPosition);
    vec3 up=vec3(-slope.x,1.,-slope.y);
    vec3 down=refract(incoming,normalize(up),.75);
    float path=max(-freeboard,0.)/max(.2,-dot(down,up));
    vec3 exitPoint=bodyPoint-path*down;
    // A small depth bias puts the transmitted skin over the water mesh.
    exitPoint-=incoming*.026*(1.-smoothstep(0.,.02,freeboard));
    mvPosition=viewMatrix*vec4(exitPoint,1.);
    float incidence=clamp(-dot(incoming,normalize(up)),0.,1.);
    vWaterContact.z=mix(1.,1.-pow(1.-incidence,5.),smoothstep(0.,.015,path));
  }
  gl_Position=projectionMatrix*mvPosition;`;

function wetBack(material,fan,ocean){
  Object.assign(material.defines,ocean.defines);
  material.transparent=true;
  patched(material,'wet back',{
    uniforms:{...ocean.uniforms,mirrorHub:fan.uniforms.hub,mirrorLight:fan.uniforms.watching},
    declare:'varying vec3 vWaterContact;\n',
    vertexDeclare:surfaceAtActor,
    vertex:{project_vertex:waterContact},
    fragmentDeclare:'uniform vec3 mirrorHub; uniform float mirrorLight;\n',
    fragment:{opaque_fragment:`
      float exposed=smoothstep(-.008,.032,vWaterContact.x);
      if(vWaterContact.y<0.){
        // Only the exposed skin can return its light through the mirror.
        if(vWaterContact.x<=0.) discard;
        gl_FragColor.rgb=(skin.glow+.065*skin.colour)*exposed;
      }else{
        float depth=max(0.,-vWaterContact.x);
        gl_FragColor.a=vWaterContact.z*exp(-3.6*depth)*(1.-smoothstep(.075,.36,depth));
        if(gl_FragColor.a<.005) discard;
        vec3 place=cameraPosition-vViewPosition*mat3(viewMatrix);
        vec3 toFan=normalize(mirrorHub+vec3(0.,4.,0.)-place);
        vec3 toSky=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
        float shore=pow(max(dot(toSky,toFan),0.),4.)*mirrorLight;
        vec3 sheen=vec3(.090,.27,.49)*(.46+.54*smoothstep(-.66,.78,toSky.y))+vec3(.98,.41,.118)*shore;
        float angle=1.-saturate(dot(normal,normalize(vViewPosition)));
        float edge=.255+.735*angle*angle;
        gl_FragColor.rgb*=mix(vec3(.62,.79,.87),vec3(1.),exposed);
        // Just beneath the surface the same sky lights the wrist diffusely.
        // Only the part in air catches a strong grazing reflection.
        gl_FragColor.rgb+=sheen*mix(.09,edge,exposed);
      }`},
  });
}

// The reflection uses the same pose, luminous markings and detail level
// as the animal. It shares the fan's mirror pass and its Fresnel weighting.
function swimmerMirror({root,mesh},below){
  const image=new T.Mesh(mesh.geometry,mesh.material);
  image.matrixAutoUpdate=false;
  below.add(image);
  return ()=>{
    image.visible=root.visible;
    if(!image.visible) return;
    mesh.updateWorldMatrix(true,false);
    image.geometry=mesh.geometry;
    image.matrix.makeScale(1,-1,1).multiply(mesh.matrixWorld);
    image.matrixWorldNeedsUpdate=true;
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
  const guide=createListener({seed:5}), visitor=createListener({seed:9,lamps:false}), lamp=new T.PointLight(0xff9a45,90,60,2);
  wetBack(visitor.mesh.material,fan,ocean);
  const reflectVisitor=swimmerMirror(visitor,below);
  lamp.userData.noHaze=true;
  scene.add(guide.root,visitor.root,lamp);
  scene.userData.look={exposure:1,shade:0,haze:0,lampHaze:0,bloom:1.2};

  // What the two look at: a ray of the fan and the light above it, and by night the hub and the band of stars.
  const rayTip=new T.Vector3(), above=new T.Vector3(-9,12,0), hubAt=new T.Vector3(), stars=new T.Vector3(9,30,-40);

  function update(frame){
    const {name,seconds,time,innerCuts=[],fineness=2}=frame;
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
    guide.root.visible=s<surfacing;
    if(guide.root.visible){along(guide,passing,ocean,s,1.25);guide.swim(time,{energy:.8,glide:.45*ease(1,2.5,s),look:.6*ease(2.5,4.5,s),
      ...signal(s,2.3,2,1.08,4.1)});
      play('listen','guide',guide,s-starts.listen,{tip:rayTip.set(-4.6,hub+9.4,0),above});}
    visitor.root.visible=s>16;
    state.skimming.value.set(0,0,0,0);
    if(visitor.root.visible){
      const heightAboveWater=along(visitor,breathing,ocean,s,1.32,.08);
      const reach=ease(17.32,18.53,s)*(1-ease(20.25,21.54,s));
      visitor.swim(time,{energy:.37,glide:.78*reach,reach:.86*reach,palm:.68*reach,
        ...signal(s,17.17,2,1.42,4.54)});
      play('silent','visitor',visitor,s-starts.silent,{hub:hubAt.set(0,hub,.5),stars});
      const {position,rotation}=visitor.root;
      // Carry a little of the close shot's turquoise wake into the wide view.
      const acrossCut=time-(innerCuts[1]??Infinity);
      const crest=ease(-.25,-.04,acrossCut)*(1-ease(.47,1.08,acrossCut));
      state.skimming.value.set(position.x,position.z,ease(-.50,.04,heightAboveWater),crest);
      state.course.value.set(-Math.sin(rotation.y),-Math.cos(rotation.y));
    }
    reflectVisitor();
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
