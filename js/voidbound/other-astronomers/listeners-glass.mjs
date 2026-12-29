// What the sea leaves on the glass of the lens: the bright edge of the water while it crosses the picture, and the last drops that run off.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import {engrave} from './surface-detail.mjs';
import {medium} from './listeners-sea.mjs';
import {sequence} from './sea.mjs';

const count=46;

const edgeShader=`${medium}
  varying vec2 at;
  void main(){
    // Water climbs a little up the glass. This curved edge gathers light from below and hides what is behind it.
    float line=waterlineAt(at.x), y=(at.y-line)*1000.;
    float dark=(1.-smoothstep(9.,26.,y))*smoothstep(-5.,5.,y);
    float crest=(y+5.)/5.5, skirt=(y+24.)/15.;
    float bright=exp(-crest*crest)+.35*exp(-skirt*skirt);
    vec3 light=vec3(.030,.062,.058)*bright*(.7+.3*sin(at.x*31.+line*40.));
    gl_FragColor=vec4(light,clamp(dark*.72+bright*.30,0.,1.));
  }`;

const dropVertex=`
  attribute vec4 drop;        // where it hangs, how large it is, when it starts to run
  uniform float since;
  varying vec2 on; varying float left; varying vec2 stretch;
  void main(){
    float run=max(0.,since-drop.w*.9), fall=run*run*(.25+.9*drop.z/.03);
    float size=drop.z*(1.-.55*smoothstep(0.,1.4,run));
    left=smoothstep(0.,.10,since)*(1.-smoothstep(1.0+drop.w,2.1+drop.w,since));
    on=position.xy; stretch=vec2(1.,1.25+min(fall*1.5,1.1));
    vec2 p=drop.xy+vec2(.004*sin(run*9.+drop.x*40.),-fall)+position.xy*size*stretch*vec2(.5625,1.);
    gl_Position=vec4(p*2.-1.,0.,1.);
  }`;
const dropFragment=`
  uniform sampler2D heavensBelow;
  varying vec2 on; varying float left; varying vec2 stretch;
  void main(){
    float r=length(on)+.05*sin(atan(on.y,on.x)*3.+on.x*2.);
    float body=1.-smoothstep(.62,1.,r);
    // A drop is a tiny lens that shows the whole view upside down, too near to be sharp.
    vec3 view=textureLod(heavensBelow,.5+on*vec2(-.42,.42)*(.6+.5*r),4.5).rgb*(1.-smoothstep(-.35,.45,on.y));
    float rim=smoothstep(.45,.85,r)*body;
    ${engrave(`
    // Water clings at the receding rim. The same star forms a second,
    // weaker caustic on the lower side as the drop stretches.
    vec2 rel=on*vec2(1.,1./stretch.y);
    vec2 bend=rel*inversesqrt(max(.06,1.-.72*dot(rel,rel)));
    vec2 near=.5+vec2(-.37,.39)*bend;
    vec3 refracted=textureLod(heavensBelow,clamp(near,.01,.99),3.).rgb;
    vec2 focus=rel+vec2(.16,.32);
    view=mix(view,refracted,.36*rim)+vec3(.042,.041,.035)*exp(-dot(focus,focus)*61.);
    `)}
    gl_FragColor=vec4(view*1.5+vec3(.010,.012,.016)*rim,body*left*(.42+.4*rim));
  }`;

export function wetLens({state,heavensBelow}){
  const plane=new T.PlaneGeometry(2,2), random=sequence(17);
  const edge=new T.Mesh(plane,new T.ShaderMaterial({uniforms:state,fragmentShader:edgeShader,transparent:true,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 at; void main(){at=uv; gl_Position=vec4(position.xy,0.,1.);}'}));
  const shape=new T.InstancedBufferGeometry(), places=[];
  shape.setIndex(plane.index);
  shape.setAttribute('position',plane.attributes.position);
  for(let i=0;i<count;i++) places.push(random(),random()*1.05,.006+.026*random()**3,random());
  shape.setAttribute('drop',new T.InstancedBufferAttribute(new Float32Array(places),4));
  shape.instanceCount=count;
  const uniforms={since:{value:-1},heavensBelow:{value:heavensBelow}};
  const drops=new T.Mesh(shape,new T.ShaderMaterial({uniforms,vertexShader:dropVertex,fragmentShader:dropFragment,transparent:true,depthTest:false,depthWrite:false}));
  const group=new T.Group();
  edge.frustumCulled=drops.frustumCulled=false;
  edge.renderOrder=31;drops.renderOrder=30;
  group.add(edge,drops);
  return {group,
    /** HEIGHT of the lens over the water, SINCE: seconds since it came out. */
    update(height,since){
      edge.visible=Math.abs(height)<.4;
      drops.visible=since>0&&since<3.2;
      uniforms.since.value=since;
    },
    dispose(){plane.dispose();shape.dispose();}};
}
