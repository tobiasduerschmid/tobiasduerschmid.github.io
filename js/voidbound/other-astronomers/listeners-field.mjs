// Hundreds of open fans that stand in the night sea in all directions, to the horizon. Each is a picture of the great fan, taken
// once from its real model, and has its own lamps in front of it. A fan is flat, so that its picture turns in space as it would.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import {sequence} from './sea.mjs';
import {createRelay} from './listeners-tower.mjs';
import {medium} from './listeners-sea.mjs';
import {lampGold,rayCount} from './listeners-fan.mjs';

const frame={left:-12.6,right:12.6,bottom:-2.6,top:13.4}, hubHeight=1.7;

/** Places on the sea, nearer ones last, so that they are painted over those behind them. Beyond the nearest they stand in groups, with dark sea between. */
function places(){
  const random=sequence(61), all=[], spacing=74;
  const groups=Array.from({length:52},()=>{
    const a=random()*2*Math.PI, r=260+1200*random()**.8;
    return {x:r*Math.sin(a),z:-Math.abs(r*Math.cos(a)),wide:45+70*random()+r*.05};
  });
  for(let i=-20;i<=20;i++) for(let j=-24;j<=3;j++){
    const x=spacing*(i+(j&1)*.5+.62*(random()-.5)), z=spacing*(j*.87+.62*(random()-.5));
    const heading=(random()-.5)*2.1, size=.80+.34*random(), late=random(), far=Math.hypot(x,z), lot=random();
    // The great fan stands alone in the foreground.
    if(far<66||far>1500||z>-30&&Math.abs(x)<75) continue;
    const company=Math.max(...groups.map(group=>Math.exp(-(((x-group.x)**2+(z-group.z)**2)/group.wide**2))));
    if(far>215&&lot>company*1.15+.035) continue;
    all.push({x,z,heading,size,late,far});
  }
  return all.sort((a,b)=>b.far-a.far);
}

const onWater=`
  attribute vec4 stand;     // x, z, heading, size
  attribute vec2 habit;     // when it starts and stops, how far away it is, both 0 to 1
  uniform float flip, clock;
  uniform vec2 waking, sleeping;
  vec3 placed(vec3 p,out float height){
    vec2 c=vec2(cos(stand.z),sin(stand.z));
    p*=stand.w;
    height=p.y+${hubHeight.toFixed(2)}*stand.w;
    float level=-dot(stand.xy,stand.xy)/84000.;
    return vec3(stand.x+p.x*c.x+p.z*c.y,level+height*(1.-2.*flip),stand.y-p.x*c.y+p.z*c.x);
  }
  // Ripples break the image of a far thing: only what stands close over the water still reaches the eye from there.
  float image(float height,float metres){return flip<.5?1.:exp(-max(height,0.)*mix(.03,.62,smoothstep(70.,520.,metres)));}
  float awake(){
    float on=mix(waking.x,waking.y,habit.y*.82+habit.x*.18), off=mix(sleeping.x,sleeping.y,habit.y*.45+habit.x*.55);
    return smoothstep(on,on+.7,clock)*(1.-smoothstep(off,off+.42,clock));
  }`;

const cardVertex=`${onWater}
  varying vec2 on; varying float height, shining, metres; varying vec3 at;
  void main(){
    on=uv; shining=awake();
    at=placed(position,height); metres=distance(at,cameraPosition);
    gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
  }`;
const cardFragment=`${medium}
  uniform sampler2D lit, dark;
  uniform float flip;
  varying vec2 on; varying float height, shining, metres; varying vec3 at;
  // Moist air lies on the water: far things lose themselves in the blue above it.
  void main(){
    vec4 a=texture2D(lit,on), b=texture2D(dark,on);
    float above=smoothstep(-.02,.05,height), far=exp(-metres/820.);
    if(flip>.5) above*=exp(-max(height,0.)*mix(.03,.62,smoothstep(70.,520.,metres)));
    vec3 light=mix(b.rgb,a.rgb,shining);
    // The lens sees none of them while it is under water.
    if(flip<.5&&underWater()) above=0.;
    gl_FragColor=vec4(light*far+skyLight(vec3(0.,.05,-1.))*(1.-far)*a.a,a.a)*above;
  }`;

const lampVertex=`${onWater}
  uniform float tall;
  varying float bright;
  attribute float own;
  void main(){
    float height;
    vec3 at=placed(position,height);
    vec4 seen=viewMatrix*vec4(at,1.);
    gl_Position=projectionMatrix*seen;
    float metres=length(seen.xyz), size=.20*stand.w*tall*projectionMatrix[1][1]*.5/metres*2.6, drawn=max(size,2.6);
    gl_PointSize=min(drawn,60.);
    // A lamp smaller than a point of the picture spreads the same light over that point.
    bright=awake()*own*size*size/(drawn*drawn)*exp(-metres/820.)*step(0.,height)*image(height,metres);
    if(bright<.0005) gl_Position=vec4(2.,2.,2.,1.);
  }`;
const lampFragment=`${medium}
  uniform vec3 lampLight;
  uniform float flip;
  varying float bright;
  void main(){
    float r=length(gl_PointCoord-.5)*2.;
    gl_FragColor=vec4((flip<.5&&underWater()?0.:1.)*lampLight*bright*(18.*(1.-smoothstep(.16,.42,r))+.9*pow(max(0.,1.-r),3.)),1.);
  }`;

export function createField({state,fan}){
  const target=()=>new T.WebGLRenderTarget(2048,1300,{type:T.HalfFloatType,samples:4,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,anisotropy:8});
  const lit=target(), dark=target(), stands=places(), relay=createRelay(state);
  const uniforms={...state,lit:{value:lit.texture},dark:{value:dark.texture},clock:{value:0},waking:{value:new T.Vector2()},sleeping:{value:new T.Vector2()},
    lampLight:{value:lampGold.clone()},tall:{value:1080}};
  const stand=new T.InstancedBufferAttribute(new Float32Array(stands.flatMap(({x,z,heading,size})=>[x,z,heading,size])),4);
  const habit=new T.InstancedBufferAttribute(new Float32Array(stands.flatMap(({late,far})=>[late,far/1500])),2);
  const card=new T.InstancedBufferGeometry(), plane=new T.PlaneGeometry(frame.right-frame.left,frame.top-frame.bottom).translate(0,(frame.top+frame.bottom)/2,0);
  card.setIndex(plane.index);
  for(const name of ['position','uv']) card.setAttribute(name,plane.attributes[name]);
  card.setAttribute('stand',stand);card.setAttribute('habit',habit);
  card.instanceCount=stands.length;

  // The lamps are single points: every fan has one for each ray and a broad one for its rose.
  const points=new T.BufferGeometry(), at=[], places4=[], habits=[], own=[];
  for(const {x,z,heading,size,late,far} of stands) for(let i=0;i<=rayCount;i++){
    const rose=i===rayCount, share=i/(rayCount-1)-.5, angle=share*168*Math.PI/180, r=1.36+11*(.735+.265*Math.cos(Math.PI*share)**.8);
    at.push(...rose?[0,0,.5]:[r*Math.sin(angle),r*Math.cos(angle),0]);
    places4.push(x,z,heading,size);habits.push(late,far/1500);own.push(rose?2.4:far>330&&(i*7+Math.floor(late*26))%26>9?0:1);
  }
  points.setAttribute('position',new T.Float32BufferAttribute(at,3));
  points.setAttribute('stand',new T.Float32BufferAttribute(places4,4));
  points.setAttribute('habit',new T.Float32BufferAttribute(habits,2));
  points.setAttribute('own',new T.Float32BufferAttribute(own,1));

  function standing(flip){
    const group=new T.Group(), mine={...uniforms,flip:{value:flip}};
    const cards=new T.Mesh(card,new T.ShaderMaterial({uniforms:mine,vertexShader:cardVertex,fragmentShader:cardFragment,
      side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor}));
    const lamps=new T.Points(points,new T.ShaderMaterial({uniforms:mine,vertexShader:lampVertex,fragmentShader:lampFragment,
      transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor}));
    cards.renderOrder=3;lamps.renderOrder=4;
    cards.frustumCulled=lamps.frustumCulled=false;
    group.add(cards,lamps,flip ? relay.mirrored : relay.upright);
    return group;
  }

  /** Takes the two pictures of the open fan, with its lamps on and off. */
  function portrait(renderer){
    const camera=new T.OrthographicCamera(frame.left,frame.right,frame.top,frame.bottom,1,60), stage=new T.Scene(), home=fan.upright.parent;
    camera.position.set(0,50,30);
    const kept=[null,state.waterline.value.x,renderer.getRenderTarget(),renderer.getClearAlpha(),renderer.getClearColor(new T.Color())];
    const visible=fan.upright.visible;
    state.waterline.value.x=-9;fan.upright.visible=true;
    renderer.setClearColor(0,0);
    stage.add(fan.upright);
    for(const [picture,on] of [[lit,1],[dark,0]]){
      fan.unfold({at:[0,50,0],open:()=>1,time:0,lamps:()=>on,rose:on,marks:on*.25,watching:on});
      renderer.setRenderTarget(picture);
      renderer.clear();
      renderer.render(stage,camera);
    }
    home?.add(fan.upright);
    fan.upright.visible=visible;
    state.waterline.value.x=kept[1];
    renderer.setRenderTarget(kept[2]);
    renderer.setClearColor(kept[4],kept[3]);
  }
  return {upright:standing(0),mirrored:standing(1),portrait,
    update({clock,waking,sleeping,tall}){
      relay.update(clock);
      uniforms.clock.value=clock;uniforms.waking.value.set(...waking);uniforms.sleeping.value.set(...sleeping);uniforms.tall.value=tall;
    },
    dispose(){for(const thing of [lit,dark,card,points,relay]) thing.dispose();}};
}
