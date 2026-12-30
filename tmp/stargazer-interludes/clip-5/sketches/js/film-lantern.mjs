// Only the last of the Lantern Room's three optical recordings plays here.
// Reuse the hand, plate, inscription, tank and recording camera from Clip 4.
// The desk and glass still need microscopic finish maps in an offline render
// when the separate texture archive on the other render machine is absent.
import * as T from '/three/three.module.js';
import {model,picture} from '/js/assets.mjs';
import {macroLens} from '/js/glass-lens.mjs';
import {worn} from '/js/glass-metal.mjs';
import {roomSeenInTime} from '/js/glass-mirror.mjs';
import {question} from '/js/glass-question.mjs';
import {rotunda} from '/js/rotunda.mjs';
import {createSwimmer} from '/js/swimmer.mjs';
import {inGlass} from '/js/recording-mirror.mjs';
import {operatorInGlass} from './film-operator.mjs';
import {lots} from './draft-kit.mjs';

function machining(glass){
  const n=512,bytes=new Uint8ClampedArray(n*n*4);
  const random=lots(glass?148:273);
  for(let y=0;y<n;y++){
    const furrow=random()-.5;
    let cut=0;
    for(let x=0;x<n;x++){
      const at=(y*n+x)*4;
      const fleck=random()-.5;
      cut=.915*cut+.085*fleck;
      if(glass){
        const radius=Math.hypot(x-n*.52,y+n*1.17);
        const wheel=Math.sin(radius*2.71+cut*2.51);
        bytes[at]=128+36*fleck;
        bytes[at+1]=128+14*wheel+23*cut;
        bytes[at+2]=128+28*fleck+16*wheel;
        bytes[at+3]=41+21*wheel+13*fleck;
      }else{
        bytes[at]=128+18*fleck;
        bytes[at+1]=128+34*furrow;
        bytes[at+2]=128+78*furrow+71*cut+47*fleck;
        bytes[at+3]=128+65*furrow+83*cut+19*fleck;
      }
    }
  }
  const map=new T.DataTexture(new Uint8Array(bytes.buffer),n,n);
  map.name=glass?'Polishing wheel':'Brushed brass';
  map.generateMipmaps=true;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}

function stand(marks,capture){
  const surface=worn(marks,{rails:true});
  if(!capture)return surface;
  const satin=machining(false);
  const fit=surface.onBeforeCompile;
  surface.onBeforeCompile=(shader,r)=>{
    fit(shader,r);
    shader.uniforms.satin??={value:satin};
  };
  surface.customProgramCacheKey=()=>'question • brushed stand';
  surface.addEventListener('dispose',()=>satin.dispose());
  return surface;
}

export async function lastPage({renderer,rest=async()=>{},capture}){
  const world=new T.Scene(),panes=new T.Scene(),sparks=new T.Scene();
  const camera=new T.PerspectiveCamera(34,16/9,.02,40);
  const ahead=[];
  const lens=macroLens({world,panes,sparks,camera,before:r=>ahead.forEach(draw=>draw(r))});
  const operator=await operatorInGlass(renderer);
  lens.medium=1.333;
  lens.operator={inGlass,uniforms:operator.uniforms};
  world.background=new T.Color(.0006,.0016,.0018);
  const [room,grown,glass,touched,metal]=await Promise.all([
    rotunda(world,{renderer,rest}),model('glass-grown'),model('glass-plate'),
    picture('glass-touched'),picture('glass-metal')
  ]);
  room.illuminate(new T.Color(.94,.4982,.1598),new T.Color(.004,.009,.010),new T.Color(.007,.102,.258));
  room.turn(0);
  room.shafts(0,.14);
  const backdrop=await roomSeenInTime(renderer,world,[-.8,-.8,2.4],1024,rest);
  room.shafts(0,0);
  world.background=backdrop.texture;
  room.root.visible=false;
  // Keep the free elbow away from the tail. Once the pads have
  // lifted off the plate, fold the reaching arm on the return stroke.
  const reader=createSwimmer({seed:5});
  let released=0;
  const swimmer={...reader,swim(seconds,pose){
    reader.swim(seconds,{...pose,left:.14,right:pose.right-.24*released});
  }};
  world.add(swimmer.root);
  const shot=await question({renderer,room,world,panes,sparks,camera,lens,grown,glass,
    touched,bronze:stand(metal,capture),swimmer,ahead});
  // The macro lens draws glass and solid matter in two passes, but the
  // hand and both faces of the plate occupy one physical space.
  swimmer.root.name='Archive reader';
  lens.scene.userData.contactLayers=()=>[world,panes];
  panes.traverse(o=>{
    const polish=o.material?.uniforms?.polish;
    if(!polish)return;
    o.name='Engraved plate';
    o.userData.solid=true;
    if(capture&&!polish.value)polish.value=machining(true);
  });
  shot.show(true);
  lens.scene.userData.look={shade:0,haze:0,lampHaze:0,exposure:1.24,clarity:.94,bloom:1.18};
  return {scene:lens.scene,inner:lens.inner,camera,swimmer,update(frame){
    lens.fineness(frame.fineness??2);
    released=T.MathUtils.smoothstep(frame.progress,.632,.68);
    world.backgroundIntensity=shot.update(frame);
    const {strength,span}=shot.reflection();
    operator.update(camera,frame.time,strength,camera.userData.focus,{span});
  },dispose(){
    operator.dispose();lens.dispose();room.dispose();backdrop.dispose();shot.dispose();
  }};
}
