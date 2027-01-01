// Four visits to one real window. The untouched study still opens via
// film-friends. Film 2 drives this room, its lamps and actors from the script.
import * as T from '/three/three.module.js';
import {ease,mix} from './draft-kit.mjs';
import {beam} from './film-light.mjs';
import {put,moteField,vec} from './film-forms.mjs';
import {friends} from './film-friends.mjs';
import {homecoming} from './film-window-actors.mjs';
import {conversation} from './film-window-conversation.mjs';
import {bearing,dolly,radial} from './film-window-dolly.mjs';
import {lampAt,sill} from './film-window-sill.mjs';
import {markGlass} from './film-window-age.mjs';

export const gaps=async tools=>(await import('./film-window-star.mjs')).gaps(tools);
export const oldStar=async tools=>(await import('./film-window-star.mjs')).oldStar(tools);
export const listening=async tools=>(await import('./film-window-night.mjs')).listening(tools);

function visit(parent,name){
  const group=put(parent,new T.Group());
  group.name=name;
  return group;
}

function point(parent,at,colour,power,range=8,size=.24){
  const l=put(parent,new T.PointLight(colour,power,range),at);
  l.userData.size=size;
  l.userData.noHaze=true;
  return l;
}

function drifting(parent,colour){
  moteField({parent,centre:[.08,.02,8.63],extent:[8,5,3],count:1906,grain:.0026,
    light:(x,y,z)=>colour.map(a=>a*(.18+.77/(1.28+(x+.12)**2+(y+.72)**2+(z-8.23)**2)))});
}

const afternoon={hour:.854,sun:.014,light:1.05,bed:.96,lantern:.95,clear:.05,near:.04};
const late={hour:.88,sun:.012,light:.723,bed:1.07,lantern:.127,clear:.06,near:.016};
const night={hour:.928,sun:.092,light:1.65,bed:1.15,lantern:0,clear:.62,near:0};
const abandoned={hour:0,sun:0,light:.018,bed:1.19,lantern:0,clear:0,near:0};

// A lamp inside the lower bay stains the uneven shell. Use the distance
// through the material, so the warm patch follows the glass in both views.
// Years later only the probe reflects in salt on the same surface.
function weatheredPane(occupied){
  const surface=new T.MeshStandardMaterial({
    color:occupied?0x18253b:0x102331,
    roughness:occupied?.48:.63,metalness:.31,side:T.DoubleSide,
    transparent:occupied,depthWrite:!occupied,opacity:occupied?.49:1
  });
  surface.customProgramCacheKey=()=>occupied?'vigils':'abandoned';
  surface.onBeforeCompile=program=>{
    program.uniforms.homeLight={value:vec(...radial(lampAt))};
    program.vertexShader='varying vec3 across;\n'+program.vertexShader.replace('#include <project_vertex>',`
      across=(modelMatrix*vec4(transformed,1.)).xyz;
      #include <project_vertex>`);
    program.fragmentShader='varying vec3 across;uniform vec3 homeLight;\n'+program.fragmentShader.replace(
      '#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      vec3 p=across-homeLight;
      vec2 drift=vec2(.866*p.z-.5*p.x,p.y);
      float grain=.5+.5*sin(11.*drift.x+3.*drift.y+1.3*cos(dot(drift,vec2(2.,14.))));
      float vein=.5+.5*sin(47.*drift.y+7.*grain+18.*sin(4.*drift.x+1.8*drift.y));
      diffuseColor.rgb*=.65+.29*vein+.33*grain;
      ${occupied?`
      vec3 dist=p*vec3(.71,.48,.57);
      float energy=exp(-dot(dist,dist));
      totalEmissiveRadiance+=vec3(1.73,.424,.049)*energy*(.96+.13*grain+.034*vein);
      `:''}`);
    if(!occupied)markGlass(program);
  };
  return surface;
}

function lighting(scene){
  const dark=[],lamps=new Map(),sun=scene.userData.sun;
  const orrery=scene.getObjectByName('rings-stand').parent.children[0];
  // The orrery normally has its own picture of a sun. In the abandoned
  // observatory even that small globe, the sky chart and its lamps are out.
  const quiet=new T.MeshStandardMaterial({color:0x1b2432,metalness:.65,roughness:.73});
  const dims=new Map();
  const opaque=weatheredPane(false),lit=weatheredPane(true);
  const panes=new Map(),homes=new Map();
  let eclipsed=false;
  // The travelling lights on the reef use the same home-life attribute as
  // the windows. Give this visit a second, unpowered buffer so seeking back
  // across the cut never changes the original town.
  function sleep(geometry){
    const attr=geometry.attributes.habits;
    if(!attr)return;
    homes.set(geometry,{lit:attr,quiet:attr.clone()});
  }
  orrery.traverse(ob=>{if(ob.isMesh)dims.set(ob,ob.material);});
  scene.traverse(ob=>{
    if(ob.name==='panes-clear'||ob.name==='panes-nacre')panes.set(ob,ob.material);
    if(ob.material?.isMeshBasicMaterial&&ob.isInstancedMesh&&ob.material.color.r>6) {
      for(const part of ob.parent.children)if(part.isMesh)dims.set(part,part.material);
    }
    if(ob.isInstancedMesh)sleep(ob.geometry);
    // The old city path also brings a travelling shoal with it. No swimmers
    // should cut across the abandoned residential quarter in the long view.
    const shape=ob.geometry?.attributes;
    if((shape?.bones&&shape.held)||['globes','slits'].includes(ob.name)||ob.isPointLight||
       ob.isSpotLight||ob.isPoints||ob.isSprite||ob.material?.uniforms?.extent||
       ob.material?.uniforms?.daylight||ob.geometry?.attributes.roundIn)dark.push(ob);
  });
  return {
    restore(){
      if(!eclipsed)return;
      eclipsed=false;
      scene.userData.sun=sun;
      for(const [ob,value] of lamps)ob.visible=value;
      lamps.clear();
      for(const [ob,mat] of dims)ob.material=mat;
      for(const [ob,mat] of panes)ob.material=mat;
      for(const [form,{lit}] of homes)form.setAttribute('habits',lit);
    },
    eclipse(moonlight){
      eclipsed=true;
      for(const ob of dims.keys())ob.material=quiet;
      for(const ob of panes.keys())ob.material=moonlight?lit:opaque;
      if(moonlight)for(const [form,{lit:powered,quiet}] of homes){
        for(let i=0;i<quiet.count;i++)quiet.setXYZ(i,0,powered.getY(i),powered.getZ(i));
        quiet.needsUpdate=true;
        form.setAttribute('habits',quiet);
      }
      for(const ob of dark){
        lamps.set(ob,ob.visible);
        ob.visible=false;
      }
      sun.intensity=moonlight?2.1:0;
      if(moonlight)sun.color.set(0x8fc4ff);
    }
  };
}

function exploration(root) {
  const torch=beam(root,{from:[1.24,.06,11.81],to:[-.29,-1.35,7.29],tint:0xe5f4ff,
    power:58,wide:.295,edge:.74,far:10,shadow:1024});
  torch.userData.size=.136;
  point(root,[-.86,-2,7.8],0x82a8bf,.24,2);
  return ({seconds:s})=>{
    const u=ease(.08,6.94,s);
    torch.position.set(mix(1.97,.65,u),mix(.46,-.31,u),mix(12.79,10.37,u));
    torch.target.position.set(mix(-1.86,.11,ease(.12,4.1,s))-.193*ease(5.,8.7,s),-1.293-.11*u,7.27);
    torch.intensity=mix(142.,37.,u);
    torch.angle=mix(.287,.392,u);
  };
}

// The children grow up in one continuous dolly. Sample the room at the
// handoff, when the lamp has reached the window, for both parts of the move.
function reflectionShot(frame,shots){
  if(frame.name!=='three children')return;
  return shots.find((shot,i)=>shot.name==='grown up'&&shot.scene===frame.scene&&shots[i-1]?.from===frame.from);
}

export async function windowStory(tools) {
  const old=await friends(tools);
  const {scene,camera,reef,players}=old;
  players.home.name='The three friends';
  const friendsAtWindow=conversation({...players,camera});
  const stage=lighting(scene);
  const room=visit(scene,'Observatory windows');
  room.rotation.y=bearing;
  const fine=!!tools.capture||tools.fineness===2;
  point(players.home,[-2.86,.98,10.24],0xa9e1ff,9,6);
  point(players.home,[1.91,.26,6.67],0xffad58,4.9,4);
  await tools.rest();
  const cut=sill(room,{fine});
  point(cut,[-1.25,-.94,7.91],0xffcb78,3.25,3,.26);
  point(cut,[.49,-1.87,7.62],0xffcc86,1.73,2.7,.17);
  point(cut,[.09,-1.01,8.5],0x84c6f9,2.1,4,.54);
  drifting(cut,[.11,.061,.046]);
  const lit=sill(room,{fine,lamp:true,lit:true});
  const fixture=lit.getObjectByName('The crooked lamp');
  const held=visit(room,'The last one');
  const returns=await homecoming(held,fixture,camera);
  point(held,[1.35,.74,9.48],0x79d2ee,6.4,5.8);
  point(held,[-1.61,-.92,10.91],0x6a9ede,3.2,7);
  const beacon=visit(room,'Single window');
  put(beacon,new T.HemisphereLight(0x79aede,0x253575,.65));
  put(beacon,new T.DirectionalLight(0x7cb8ff,2.45),[-.55,.68,-.79]);
  // Let the crooked lamp be the only bright point in the whole city.
  // Its return is on the inside of the sill. A light on the water side
  // would appear as another flame in the curved pane on the wide lens.
  point(beacon,[lampAt[0]-.29,lampAt[1]+.18,lampAt[2]-1.06],0xff9d41,79,6,.63);
  await tools.rest();
  const empty=sill(room,{fine,lamp:true,worn:true});
  const probe=exploration(empty);
  const alternate=new URLSearchParams(location.search).get('angle')==='B';
  const pane=players.home;
  const cues={
    'three children':{show:[pane],act:friendsAtWindow,day:afternoon},
    'grown up':{show:[pane],act:friendsAtWindow,day:afternoon},
    'signs':{show:[cut],day:{...afternoon,lantern:.54}},
    'lamp':{show:[lit,held],act:returns,day:late},
    'lit window':{show:[lit,beacon],day:night,blackout:true},
    'old window':{show:[empty],act:probe,day:abandoned,blackout:true}
  };
  room.updateMatrixWorld();
  const parts=[pane,...room.children];
  const rest=fixture.position.clone();
  return {scene,camera,players,reflectionShot,dispose:old.dispose,update(frame){
    const cue=cues[frame.name];
    if(!cue)throw Error('Unexpected visit to the window '+frame.name);
    stage.restore();
    for(const part of parts)part.visible=cue.show.includes(part);
    if(frame.name==='lit window'){
      fixture.position.copy(rest);
      fixture.rotation.set(0,.29,0);
      for(const part of fixture.children){
        if(part.isPointLight)part.intensity=22;
        if(part.isSprite){part.scale.setScalar(7.4);part.material.opacity=.7;}
        if(part.material?.emissive?.r>.9)part.material.emissiveIntensity=14;
      }
    }
    if(frame.name==='lamp')fixture.children.find(ob=>ob.isSprite).scale.setScalar(1.05);
    // The camera first: the faces turn towards it.
    dolly(camera,frame,alternate);
    cue.act?.(frame);
    const far=frame.name==='lit window';
    const time=31.5+(frame.time-37)*.19;
    if(!frame.studio)reef.update({...frame,name:far?'draft':'friends',time,beats:[]},{day:cue.day});
    if(cue.blackout&&!frame.studio)stage.eclipse(far);
    room.updateMatrixWorld();
    const age=frame.name==='old window';
    Object.assign(scene.userData.look,{
      exposure:far?1.34:age?1.19:1.07,lampHaze:far?.24:age?.005:.108,
      haze:far?.016:age?.02:.1,bloom:.79,clarity:.88,
      vibrance:age?.13:.44,warmth:age?.11:.68
    });
  }};
}
