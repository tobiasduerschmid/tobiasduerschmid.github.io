// The neutrino crosses the same cut in the reef as the earlier dive.
// Reuse the bent wall, the wall's surveyed footholds and the bronze of
// the shaft. Only the distance we see them from has changed.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { picture } from './assets.mjs';
import { ground } from './detector-ground.mjs';
import { colonies } from './detector-life.mjs';
import { standing } from './detector-array.mjs';
import { CHAIN, deepLight, laid } from './detector-light.mjs';
import { film } from './light-fineness.mjs';

// In the fast pull through the shaft the camera sees several wheels at
// once. Both neighbouring lamps contribute, including across the midpoint.
const lighting = scale => `
  ${deepLight}
  uniform float shaftClear;
  varying vec3 at;
  vec3 pool(vec3 n, vec3 look, float gloss, vec3 way, vec3 flux) {
    vec3 l=normalize(way+vec3(1.e-5));
    float face=max(0.,dot(n,l));
    float edge=pow(max(0.,dot(reflect(-l,n),look)),18.);
    return flux*(.08+face*(.68+gloss*edge));
  }
  vec3 lamplight(vec3 n, vec3 look, float gloss) {
    vec3 p=at/${scale.toFixed(3)};
    float k=floor((${CHAIN.first.toFixed(2)}-p.y)/${CHAIN.apart.toFixed(2)});
    vec3 a=deepChainWay(p,k), b=deepChainWay(p,k+1.), sky=deepTopWay(p);
    return pool(n,look,gloss,sky,deepTopShine(sky))
          +pool(n,look,gloss,a,deepChainShine(a,k))
          +pool(n,look,gloss,b,deepChainShine(b,k+1.));
  }`;

function fittings(shaftClear, scale, texture) {
  return new T.ShaderMaterial({
    transparent:true, uniforms:{shaftClear, bronze:{value:texture}},
    vertexShader:`
      ${laid.declareVertex}
      varying vec3 at, up;
      void main() {
        ${laid.vertex()}
        at=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
        up=normalMatrix*mat3(instanceMatrix)*normal;
        gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
      }`,
    fragmentShader:`
      ${lighting(scale)}
      ${laid.declare}
      uniform sampler2D bronze;
      varying vec3 up;
      void main() {
        float within=shaftClear*exp(-distance(cameraPosition,at)*.009);
        vec4 marks=laidRelief(bronze,.7,laidWeight());
        vec3 n=laidOn(normalize(up),marks.xyz*.45*laidSurface.z)*mat3(viewMatrix);
        vec3 look=normalize(cameraPosition-at);
        vec3 sun=normalize(vec3(-.46,.62,-.64));
        float shine=pow(max(0.,dot(reflect(-sun,n),look)),26.);
        float rim=pow(1.-clamp(dot(n,look),0.,1.),3.);
        float facing=max(0.,dot(n,sun));
        float open=.16+.84*laidSurface.x;
        float polish=smoothstep(.06,.5,laidSurface.y+(.5-marks.a)*.4);
        vec3 worn=laidTint*(.73+.52*marks.a+.55*polish);
        vec3 metal=vec3(.007,.029,.044)+worn*vec3(.22,.31,.37)*(.3+facing);
        metal+=vec3(.11,.48,.55)*rim+vec3(.90,.64,.25)*(1.6*shine);
        metal+=lamplight(n,look,1.9)*(.002+.017*worn);
        float lamp=step(.97,laidTint.r);
        gl_FragColor=vec4(metal*open+lamp*deepLamp*7.,within);
      }`,
  });
}

function ledges(shaftClear, scale, texture) {
  return new T.ShaderMaterial({
    transparent:true, uniforms:{shaftClear, rock:{value:texture}},
    vertexShader:`
      attribute vec4 surface;
      varying vec3 at, wall, up;
      varying vec2 worn;
      void main() {
        at=(modelMatrix*vec4(position,1.)).xyz;
        wall=position;
        up=normalMatrix*normal;
        worn=surface.xy;
        gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
      }`,
    fragmentShader:`
      ${lighting(scale)}
      uniform sampler2D rock;
      varying vec3 wall, up;
      varying vec2 worn;
      void main() {
        vec3 n=normalize(up)*mat3(viewMatrix), look=normalize(cameraPosition-at);
        vec2 uv=wall.zy*.25;
        vec3 broad=texture2D(rock,uv*.37+.6).rgb;
        vec3 grain=texture2D(rock,uv).rgb;
        vec3 fine=texture2D(rock,uv*4.3+.21).rgb;
        float shelf=texture2D(rock,uv*.066).b;
        float crust=smoothstep(.37,.70,broad.b+.21*fine.b);
        float vein=smoothstep(.28,.65,grain.b+.19*fine.b);
        float life=crust*crust*vein*smoothstep(.28,.55,shelf);
        vec2 slope=grain.rg*1.5+fine.rg*.7-1.1;
        n=normalize(n+sign(n.x)*vec3(0.,slope.y,slope.x)*.57);
        float open=worn.x*(.54+.89*(1.-grain.b));
        float ledge=smoothstep(-.32,.74,n.y+.20*(.5-fine.b));
        vec3 stone=mix(vec3(.008,.022,.057),vec3(.044,.094,.122),worn.y);
        stone*=.7+.6*fine.b;
        vec3 light=stone*(.21+.76*ledge);
        light+=vec3(.009,.37,.57)*life*(.5+.5*ledge);
        light+=stone*vec3(.06,.31,.52)*shelf;
        light+=lamplight(n,look,.4)*(.00045+stone*.09);
        float edge=1.-smoothstep(19.,29.,abs(wall.z+4.));
        edge*=smoothstep(-303.,-263.,wall.y)*(1.-smoothstep(-19.,6.,wall.y));
        float fog=exp(-.014*distance(cameraPosition,at));
        gl_FragColor=vec4(light*open,edge*shaftClear*fog);
      }`,
  });
}

function growth(shaftClear) {
  return new T.ShaderMaterial({
    transparent:true, side:T.DoubleSide, uniforms:{shaftClear},
    vertexShader:`
      attribute float life;
      varying vec3 at;
      varying float tip;
      flat varying float colony;
      void main(){
        at=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
        tip=life;
        colony=fract(dot(instanceMatrix[3].xyz,vec3(5.7,13.5,2.7)));
        gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
      }`,
    fragmentShader:`
      uniform float shaftClear;
      varying vec3 at;
      varying float tip;
      flat varying float colony;
      void main(){
        float distanceToLens=distance(at,cameraPosition);
        vec3 glow=mix(vec3(.018,.45,.48),vec3(.43,.18,.55),smoothstep(.63,.8,colony));
        vec3 living=vec3(.013,.036,.039)+glow*(.08+.78*tip*tip);
        gl_FragColor=vec4(living,shaftClear*exp(-.013*distanceToLens));
      }`,
  });
}

export async function banks(works, shaftClear, scale, rest) {
  const [wall, rock, bronze] = await Promise.all([ground('deep-wall',rest),picture('deep-rock'),picture('deep-metal')]);
  wall.coarse(!film.ultra && !film.sculpt);
  const stone=ledges(shaftClear,scale,rock), metal=fittings(shaftClear,scale,bronze);
  const cliff=(x,y,z,turn,width) => {
    const bank=new T.Mesh(wall.shape,stone);
    bank.position.set(x,y,z);
    bank.rotation.y=turn;
    bank.scale.set(width,1,2.35);
    bank.renderOrder=-6;
    return bank;
  };
  const left=cliff(-1,-18,0,0,2.1), right=cliff(15,-31,27,Math.PI+.21,2.48);
  const rungs=standing(works.rung,metal,wall.about.rungs.map(([x,y,z])=>pose=>pose.position.set(x+.02,y,z)));
  const life=colonies(wall.about.homes,growth(shaftClear));
  life.share(film.ultra ? 1 : film.sculpt ? .52 : .18);
  left.add(rungs,life.group);
  right.add(life.group.clone());
  return {left,right,metal};
}
