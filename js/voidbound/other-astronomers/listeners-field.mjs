// Hundreds of open fans that stand in the night sea in all directions, to the horizon. Each is a picture of the great fan, taken
// once from its real model, and has its own lamps in front of it. A fan is flat, so that its picture turns in space as it would.
import {seaMotion} from '../film-swell.mjs';
import { opticsSize } from './light-fineness.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import {sequence} from './sea.mjs';
import {createRelay} from './listeners-tower.mjs';
import {medium} from './listeners-sea.mjs';
import {lampGold,rayCount} from './listeners-fan.mjs';
import {moorings,spacing,row,signalAt} from './listeners-waterlight.mjs';

const frame={left:-12.6,right:12.6,bottom:-2.6,top:13.4}, hubHeight=1.7;

/** Places on the sea, nearer ones last, so that they are painted over those behind them. Beyond the nearest they stand in groups, with dark sea between. */
function places(){
  const random=sequence(61), all=[];
  const groups=Array.from({length:52},()=>{
    const a=random()*2*Math.PI, r=260+1200*random()**.8;
    return {x:r*Math.sin(a),z:-Math.abs(r*Math.cos(a)),wide:45+70*random()+r*.05};
  });
  for(let i=-20;i<=20;i++) for(let j=-24;j<=3;j++){
    let x=spacing*(i+(j&1)*.5+.62*(random()-.5)), z=spacing*(j*row+.62*(random()-.5));
    let heading=(random()-.5)*2.1, size=.80+.34*random();
    // Keep a sliver of water around the western fan as the camera clears the tower.
    if (i===-1 && j===-1) { x=-45.2; z=-72.5; heading=-.68; size=.74; }
    const late=random(), far=Math.hypot(x,z), lot=random();
    // The great fan stands alone in the foreground.
    if(far<66||far>1500||z>-30&&Math.abs(x)<75) continue;
    const company=Math.max(...groups.map(group=>Math.exp(-(((x-group.x)**2+(z-group.z)**2)/group.wide**2))));
    if(far>215&&lot>company*1.15+.035) continue;
    all.push({i,j,x,z,heading,size,late,far});
  }
  return all.sort((a,b)=>b.far-a.far);
}

const returnAt=`
  // Near the horizon ripples leave just the base of the reflected image.
  float returnAt(float height,float metres){
    return exp(-max(height,0.)*mix(.014,.34,smoothstep(90.,660.,metres)));
  }`;

const onWater=`
  ${seaMotion}
  ${signalAt}
  attribute vec4 stand;     // x, z, heading, size
  attribute vec2 habit;     // when it starts and stops, how far away it is, both 0 to 1
  uniform float flip, clock;
  uniform vec2 waking, sleeping;
  vec3 placed(vec3 p,out float height){
    vec2 c=vec2(cos(stand.z),sin(stand.z));
    p*=stand.w;
    // The mooring fixes each position horizontally. Heave is felt
    // at the float below the hub, by both the lamp and its reflection.
    vec2 slope;
    float crest;
    float lift=orbit(vec3(stand.x,0.,stand.y),1.5,slope,crest).y;
    height=p.y+${hubHeight.toFixed(2)}*stand.w+lift;
    float level=-dot(stand.xy,stand.xy)/84000.;
    return vec3(stand.x+p.x*c.x+p.z*c.y,level+height*(1.-2.*flip),stand.y-p.x*c.y+p.z*c.x);
  }
  float awake(){
    return litAt(clock,habit,waking,sleeping);
  }`;

const cardVertex=`${onWater}
  varying vec2 on; varying float height, shining, metres; varying vec3 at;
  void main(){
    on=uv; shining=awake();
    at=placed(position,height); metres=distance(at,cameraPosition);
    gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
  }`;
const cardFragment=`${medium}
  ${returnAt}
  uniform sampler2D lit, dark;
  uniform float flip;
  varying vec2 on; varying float height, shining, metres; varying vec3 at;
  // Moist air lies on the water: far things lose themselves in the blue above it.
  void main(){
    vec4 a=texture2D(lit,on), b=texture2D(dark,on);
    float above=smoothstep(-.02,.05,height), far=exp(-metres/820.);
    if(flip>.5) above*=returnAt(height,metres);
    vec3 light=mix(b.rgb,a.rgb,shining);
    vec3 skyward=normalize(vec3(at.x-cameraPosition.x,.008*metres,at.z-cameraPosition.z));
    vec3 veil=skyLight(skyward)*1.45+vec3(.010,.013,.043)+.107*duskLight(skyward);
    veil*=.45+.55*exp(-.19*max(0.,height));
    // The lens sees none of them while it is under water.
    if(flip<.5&&underWater()) above=0.;
    // Only the silk itself can hide lamps belonging to the next row.
    if(a.a*above<.003) discard;
    gl_FragColor=vec4(light*far+veil*(1.-far)*a.a,a.a)*above;
  }`;

const lampVertex=`${onWater}
  ${returnAt}
  uniform float tall;
  varying float flux, scale, diameter;
  attribute float own;
  void main(){
    float height;
    vec3 at=placed(position,height);
    vec4 seen=viewMatrix*vec4(at,1.);
    gl_Position=projectionMatrix*seen;
    // Keep the light in front of its own sloping portrait. Move it in
    // depth only, without displacing the glint from the glass in x or y.
    gl_Position.z-=.16/max(.1,-seen.z);
    float metres=length(seen.xyz), size=min(60.,.20*stand.w*tall*projectionMatrix[1][1]*.5/metres*2.6);
    // Preserve the integral and variance of the gold core and its aureole.
    // Convolve with a .45 px lens spot, then integrate over the pixel below.
    flux=1.307405*size*size*awake()*own*exp(-metres/820.)*step(0.,height);
    if(flip>.5) flux*=returnAt(height,metres);
    scale=2.*length(vec2(.45,.083154*size));
    diameter=ceil(1.+3.*scale);
    gl_PointSize=diameter;
    if(flux<=0.) gl_Position=vec4(2.,2.,2.,1.);
  }`;
const lampFragment=`${medium}
  uniform vec3 lampLight;
  uniform float flip;
  varying float flux, scale, diameter;
  // Cumulative quadratic B-spline. The differences across neighbouring
  // pixels always sum to one, even when the lamp falls between four centres.
  vec4 integral(vec4 x){
    vec4 a=max(1.5-abs(x),0.), b=max(.5-abs(x),0.);
    return .5+sign(x)*(.5-(a*a*a-3.*b*b*b)/6.);
  }
  void main(){
    vec2 p=(gl_PointCoord-.5)*diameter;
    vec4 edges=integral(vec4(p+.5,p-.5)/scale);
    vec2 weight=edges.xy-edges.zw;
    gl_FragColor=vec4((flip<.5&&underWater()?0.:1.)*lampLight*flux*weight.x*weight.y,1.);
  }`;

export function createField({state,fan,ocean}){
  const target=()=>new T.WebGLRenderTarget(opticsSize(2048,3072),opticsSize(1300,1950),{type:T.HalfFloatType,samples:4,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,anisotropy:8});
  const lit=target(), dark=target(), stands=places(), relay=createRelay(state);
  state.stations.value=moorings(stands);
  const uniforms={...state,...ocean.uniforms,lit:{value:lit.texture},dark:{value:dark.texture},clock:state.receiverTime,waking:state.firstSignal,sleeping:state.lastSignal,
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
    at.push(...rose?[0,0,0]:[r*Math.sin(angle),r*Math.cos(angle),0]);
    places4.push(x,z,heading,size);habits.push(late,far/1500);own.push(rose?2.4:far>330&&(i*7+Math.floor(late*26))%26>9?0:1);
  }
  points.setAttribute('position',new T.Float32BufferAttribute(at,3));
  points.setAttribute('stand',new T.Float32BufferAttribute(places4,4));
  points.setAttribute('habit',new T.Float32BufferAttribute(habits,2));
  points.setAttribute('own',new T.Float32BufferAttribute(own,1));

  function standing(flip){
    const group=new T.Group(), mine={...uniforms,flip:{value:flip}};
    const cards=new T.Mesh(card,new T.ShaderMaterial({defines:ocean.defines,uniforms:mine,vertexShader:cardVertex,fragmentShader:cardFragment,
      side:T.DoubleSide,transparent:true,depthWrite:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor}));
    const lamps=new T.Points(points,new T.ShaderMaterial({defines:ocean.defines,uniforms:mine,vertexShader:lampVertex,fragmentShader:lampFragment,
      transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor}));
    cards.renderOrder=3;lamps.renderOrder=4;
    // A low-resolution mirror must receive the same integrated glint.
    // Otherwise a point sized for the screen covers many more metres.
    const resolution=new T.Vector2();
    lamps.onBeforeRender=renderer=>{
      const pixels=renderer.getRenderTarget()?.height??renderer.getDrawingBufferSize(resolution).y;
      mine.tall.value=Math.min(1080,pixels);
    };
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
    // Unbind both sampled textures before either one becomes a target.
    fan.usePortrait();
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
    fan.usePortrait(lit.texture,dark.texture,frame);
  }
  return {upright:standing(0),mirrored:standing(1),portrait,
    update({clock,waking,sleeping}){
      relay.update(clock);
      uniforms.clock.value=clock;uniforms.waking.value.set(...waking);uniforms.sleeping.value.set(...sleeping);
    },
    dispose(){for(const thing of [lit,dark,card,points,relay,state.stations.value]) thing.dispose();}};
}
