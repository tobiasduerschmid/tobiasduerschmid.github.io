// Below the waterway, low reefs follow the slope of the channel. The
// deep parts have little direct sun. Cold colonies light the ledges and
// pools of reflected amber lie under the city and the launch platform.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { optics, water } from './water-optics.mjs';
import { gas } from './launch-gas.mjs';
import { opticsSize } from './light-fineness.mjs';

const vertexShader=/* glsl */`
  varying vec3 site, world, slope;
  void main(){
    site=position;
    slope=normal;
    world=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`;

const fragmentShader=/* glsl */`
  ${optics}
  uniform highp sampler3D relief;
  varying vec3 site, world, slope;
  void main(){
    vec3 route=world-cameraPosition;
    float d=length(route);
    vec3 mist=between(water.surface-cameraPosition.y,route/d,d);
    vec2 p=site.xz;
    vec3 q=site*vec3(.0027,.0031,.0044);
    float shelf=textureLod(relief,q,0.).r;
    float reach=textureLod(relief,q.yzx*2.83+.24,0.).r;
    float grain=textureLod(relief,q.zxy*11.49+.1,0.).r;
    float spread=length(fwidth(p));
    float silt=textureLod(relief,q.yxz*41.37+.4,0.).r;
    silt=mix(silt,.5,smoothstep(.22,.85,spread));
    float bank=.58*shelf+.28*reach+.14*grain;
    float cut=smoothstep(.45,1.,bank);
    float tide=.5+.5*sin(1.84*p.x+.67*p.y+1.3*reach);
    float ripples=mix(tide,.5,smoothstep(.23,1.12,spread));
    float light=max(0.,dot(normalize(slope),normalize(vec3(-.48,.54,-.82))));
    float ridge=.3+smoothstep(-34.,1.,site.y);
    float veins=1.-smoothstep(.015,.094,abs(bank-.632));
    float growth=veins*(.15+cut+smoothstep(.52,.87,grain))*(.36+.64*ripples);
    vec3 teal=vec3(.025,.193,.29)*growth*ridge*(.37+.97*silt*silt);
    teal+=vec3(.11,.62,.59)*smoothstep(.86,.98,silt)*smoothstep(.83,.99,grain)*veins;
    vec3 stone=vec3(.018,.049,.094)*(.24+.71*light)*(.28+.48*bank+.41*silt)*ridge;
    float platform=exp(-abs(length(p)-40.)*.061);
    float port=smoothstep(226.,320.,p.y)*smoothstep(35.,115.,abs(p.x));
    vec3 amber=vec3(.51,.18,.042)*(platform*.94+port*.32)*(.12+grain*light)*(.60+.72*silt);
    vec3 passes=exp(-d*vec3(.009,.0081,.007));
    gl_FragColor=vec4(mist+(teal+stone+amber)*passes*(1.-smoothstep(325.,515.,d)),1.);
  }`;

export async function channelFloor() {
  const terrain=new T.PlaneGeometry(840,720,opticsSize(190,420),opticsSize(160,360));
  terrain.rotateX(-Math.PI/2);
  terrain.translate(0,0,90);
  const points=terrain.getAttribute('position');
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),z=points.getZ(i);
    const edge=Math.abs(x+15*Math.sin(z*.035)+.145*z);
    const shoal=T.MathUtils.smoothstep(edge,32,132);
    const ribs=3.1*Math.sin(.17*x+.09*z+1.28*Math.cos(.12*z))+1.52*Math.sin(.42*z-.33*x)+.7*Math.cos(.79*x+.86*z);
    const bed=-27+17*shoal+8*Math.sin(.031*x+.044*z)+ribs;
    const socket=1-T.MathUtils.smoothstep(Math.hypot(x,z),31,96);
    points.setY(i,T.MathUtils.lerp(bed,-4.2+.24*ribs,socket));
  }
  terrain.computeVertexNormals();
  return new T.Mesh(terrain,new T.ShaderMaterial({
    uniforms:{water:{value:water},relief:{value:await gas()}},
    vertexShader,fragmentShader,
  }));
}
