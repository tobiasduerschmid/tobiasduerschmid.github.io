// The shafts that the star sends down through the gaps between the waves. All of them are parallel, because it stands so far
// away. Seen from the sea floor they therefore fan out from the blurred light high up. They have no beginning there that one
// could point at: each one comes out of the glow little by little.
import * as T from '/three/three.module.js';
import {lots} from './draft-kit.mjs';

const reach=110;

/** POOLS are the places where shafts end on the sea floor: [x, z, width in metres, strength]. Narrow streaks share the path of
 *  each. TOWARD points to the star. power is how strong they are now, and seconds lets them waver slowly. */
export function starShafts(pools,{toward,colour,floor=-25,seed=502,streaks=5}){
  const random=lots(seed),from=[],own=[],strip=new T.PlaneGeometry(1,1,1,24).translate(0,.5,0);
  for(const [x,z,wide,strength] of pools)for(let k=0;k<=streaks;k++){
    from.push(x+(k?wide*(random()-.5):0),floor,z+(k?wide*(random()-.5):0),k?wide*(.16+.34*random()):wide);
    own.push(k?strength*(.25+.55*random()):strength,random());
  }
  const shape=new T.InstancedBufferGeometry();
  shape.index=strip.index;
  shape.setAttribute('position',strip.attributes.position);
  shape.setAttribute('foot',new T.InstancedBufferAttribute(new Float32Array(from),4));
  shape.setAttribute('own',new T.InstancedBufferAttribute(new Float32Array(own),2));
  shape.instanceCount=own.length/2;
  const power={value:1},seconds={value:0},way={value:toward.clone()};
  const mesh=new T.Mesh(shape,new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    uniforms:{power,seconds,way,tone:{value:new T.Color(...colour)}},
    vertexShader:`
      attribute vec4 foot; attribute vec2 own; uniform vec3 way; varying vec2 q; varying vec2 kind; varying float far; varying vec3 seen;
      void main(){
        // Most of the points lie low, where the shaft is near and wide in the picture.
        float up=position.y*position.y*${reach.toFixed(1)};
        vec3 at=foot.xyz+way*up;
        q=vec2(position.x*2.,up); kind=own;
        at+=normalize(cross(way,at-cameraPosition))*position.x*foot.w;
        seen=at-cameraPosition; far=length(seen);
        gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
      }`,
    fragmentShader:`
      uniform float power,seconds; uniform vec3 tone,way; varying vec2 q; varying vec2 kind; varying float far; varying vec3 seen;
      void main(){
        float across=exp(-4.*q.x*q.x)*(1.-q.x*q.x);
        // A passing wave opens and closes the gap above. It takes some seconds.
        float gap=.72+.28*sin(seconds*(.35+.3*kind.y)+40.*kind.y);
        float grain=.90+.10*sin(5.*q.x+30.*kind.y+.21*seconds);
        float ends=smoothstep(0.,14.,q.y)*(1.-smoothstep(18.,95.,q.y));
        // Close to the glow they would draw a star of rays. There they are lost in the light.
        ends*=1.-smoothstep(.86,.985,dot(seen/far,way));
        // Water has taken more of the light where the shaft is deep, and blue least of all.
        vec3 left=exp(-vec3(.019,.0095,.0055)*max(0.,64.-.72*q.y));
        gl_FragColor=vec4(tone*left*kind.x*across*gap*grain*ends*smoothstep(3.,15.,far)*exp(-.0075*far)*power,1.);
      }`
  }));
  mesh.name='Shafts of the star';
  mesh.frustumCulled=false;
  mesh.renderOrder=4;
  return {mesh,power,seconds};
}
