// The moment in which we leave the sea: sheets of water rush off the lens, a crown of drops hangs in the air and falls back,
// and what the great wing has lifted out of the sea runs off its rays. Every drop flies the way that gravity gives it, for any second.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import {opticsSize} from './light-fineness.mjs';
import {engrave} from './surface-detail.mjs';
import {medium} from './listeners-sea.mjs';
import {lampGold} from './listeners-fan.mjs';
import {sequence} from './sea.mjs';

const many=[150,420,1000], gravity=6.4;

const dropVertex=`
  attribute vec3 from, speed; attribute vec2 when;      // WHEN: seconds after the burst, and size in metres
  uniform float since;
  varying vec2 on; varying float left, metres; varying vec2 screen;
  void main(){
    float t=since-when.x;
    vec3 now=from+speed*t-vec3(0.,${(gravity/2).toFixed(2)}*t*t,0.), going=speed-vec3(0.,${gravity.toFixed(2)}*t,0.);
    vec4 seen=viewMatrix*vec4(now,1.);
    vec2 way=(mat3(viewMatrix)*going).xy;
    // The shutter is open for a fiftieth of a second, so a fast drop is a short line.
    float size=when.y, long_=length(way)*.010;
    vec2 ahead=way/max(length(way),.01), side=vec2(-ahead.y,ahead.x);
    seen.xy+=ahead*position.y*(size+long_)+side*position.x*size;
    metres=-seen.z;
    on=position.xy;
    left=smoothstep(0.,.032,t)*smoothstep(-.05,.10,now.y)*smoothstep(.25,.8,metres);
    gl_Position=projectionMatrix*seen;
    screen=gl_Position.xy/gl_Position.w*.5+.5;
    if(left<=0.) gl_Position=vec4(2.,2.,2.,1.);
  }`;
const dropFragment=`${medium}
  uniform sampler2D heavensBelow; uniform vec3 gold;
  varying vec2 on; varying float left, metres; varying vec2 screen;
  void main(){
    float r=length(on), body=1.-smoothstep(.55,1.,r);
    vec3 view=textureLod(heavensBelow,clamp(vec2(screen.x-on.x*.22,.62-on.y*.30),.02,.98),4.).rgb;
    // The last light and the lamps of the wing stand on the left of us: that edge of each drop is gold.
    float edge=smoothstep(.15,.85,-on.x*.9+on.y*.25)*body, spark=exp(-dot(on-vec2(-.38,.30),on-vec2(-.38,.30))*26.);
    vec3 light=view*1.6*body+gold*(.75*edge+5.*spark)+vec3(.10,.26,.55)*.45*smoothstep(.1,.8,on.x)*body;
    ${engrave(`
    // Total internal reflection brightens a narrow crescent at the edge.
    vec3 n=normalize(vec3(on,sqrt(max(.0001,1.-r*r))));
    vec3 turn=reflect(vec3(0.,0.,-1.),n);
    vec3 atRim=textureLod(heavensBelow,.5+.49*turn.xy,2.).rgb;
    light+=body*pow(1.-n.z,2.)*(2.*atRim+.64*gold);
    `)}
    float exposed=smoothstep(-.02,.05,screen.y-waterlineAt(screen.x));
    gl_FragColor=vec4(light,body*.55)*left*exposed;
  }`;

const sheetShader=`${medium}
  varying vec2 at;
  uniform sampler2D ripples, heavensBelow; uniform float since; uniform vec3 gold;
  float thick(vec2 p,float fall){
    float a=texture2D(ripples,vec2(p.x*.62,p.y*.11+fall*.16)).z, b=texture2D(ripples,vec2(p.x*1.9+.4,p.y*.21+fall*.30)).z;
    return a*.68+b*.42;
  }
  void main(){
    // The sheet tears open from above into strands, and the strands run out below.
    float fall=since*(1.3+1.1*since), gone=since*1.25-.10;
    vec2 p=at*vec2(1.7778,1.);
    float h=thick(p,fall), hx=thick(p+vec2(.006,0.),fall), hy=thick(p+vec2(0.,.010),fall);
    float cover=smoothstep(.0,.16,h-.28-gone*(.36+.55*at.y));
    vec2 bend=vec2(hx-h,(hy-h)*.5)*9.;
    vec3 view=textureLod(heavensBelow,clamp(vec2(at.x,.96-at.y*.8)+bend*.35,.02,.98),3.2).rgb;
    float shine=pow(clamp(-bend.x*1.4+bend.y*.5,0.,1.),2.2), blue=pow(clamp(bend.x*1.2,0.,1.),2.);
    vec3 light=view*1.15+gold*shine*1.25*(1.1-at.x*.7)+vec3(.05,.13,.27)*blue*.8+vec3(.004,.012,.022);
    // Let the film of water peel off the lens from the top, on the same
    // moving boundary as the sea and the airborne drops.
    float seen=cover*(1.-smoothstep(.80,1.15,since))*smoothstep(-.02,.05,at.y-waterlineAt(at.x));
    gl_FragColor=vec4(light,.90)*seen;
  }`;

/** OUT: where the lens comes out of the water, [x, z]. FAN(i, share): a place on a ray of the open wing, over its joint. */
export function createBurst({state,heavensBelow,ripples,out,fan}){
  const random=sequence(88), plane=new T.PlaneGeometry(2,2), shape=new T.InstancedBufferGeometry(), from=[], speed=[], when=[];
  const count=opticsSize(many[2],3100);
  for(let i=0;i<count;i++){
    if(i%5<3){
      // The crown: it stands up round the place where we broke through, higher in front of us than beside us.
      const a=(random()-.5)*3.0, r=1.5+4.6*random()**.8, up=5.6+4.6*random()**1.2, wide=.2+1.5*random();
      from.push(out[0]+Math.sin(a)*r,.02,out[1]-Math.cos(a)*r);
      speed.push(Math.sin(a)*wide,up,-Math.cos(a)*wide*.8+.5);
      when.push(-.12+.22*random(),.005+.034*random()**4);
    }else{
      // What drips from the wing. Most of it falls in the first second and a half, the last drops long after.
      const at=fan(random(),random());
      from.push(at[0],at[1],at[2]+.1);
      speed.push(0,-.4*random(),.2*random());
      when.push(.05+3.6*random()**2.2,.010+.016*random()**2);
    }
    // Fine spray between the crown drops, with the same ballistic arc.
    if(i>=many[2]) when[when.length-1]*=.24;
  }
  shape.setIndex(plane.index);
  shape.setAttribute('position',plane.attributes.position);
  for(const [name,list,size] of [['from',from,3],['speed',speed,3],['when',when,2]]) shape.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(list),size));
  const gold=lampGold.clone(), uniforms={...state,since:{value:-1},gold:{value:gold},heavensBelow:{value:heavensBelow},ripples:{value:ripples}};
  const over={transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor};
  const drops=new T.Mesh(shape,new T.ShaderMaterial({uniforms,vertexShader:dropVertex,fragmentShader:dropFragment,side:T.DoubleSide,...over}));
  const sheet=new T.Mesh(plane,new T.ShaderMaterial({uniforms,fragmentShader:sheetShader,depthTest:false,...over,
    vertexShader:'varying vec2 at; void main(){at=uv; gl_Position=vec4(position.xy,0.,1.);}'}));
  const group=new T.Group();
  drops.frustumCulled=sheet.frustumCulled=false;
  drops.renderOrder=24;sheet.renderOrder=32;
  group.add(drops,sheet);
  return {group,
    update(since,fineness){
      uniforms.since.value=since;
      drops.visible=since>-.1&&since<5.5;
      sheet.visible=since>-.1&&since<1.16;
      shape.instanceCount=opticsSize(many[fineness],count);
    },
    dispose(){plane.dispose();shape.dispose();}};
}
