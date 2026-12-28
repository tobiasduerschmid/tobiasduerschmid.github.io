// One little world: a round vessel of glass with a sea in it, a lamp for a sun, a piece of reef, and one builder who swims there.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { inGlass } from './recording-mirror.mjs';
import { bronze } from './materials.mjs';
import { copies, tau } from './set.mjs';
import { sequence } from './sea.mjs';
import { createSwimmer } from './swimmer.mjs';

export const RADIUS = 3;

/** The hours of the day that a little world can have: the light of its lamp, of its upper water and of its depth, and how much of it falls on what lives there. */
export const hours = {
  morning:{ lamp:[1.35, .74, .46], upper:[.045, .165, .165], deep:[.0008, .0062, .0140], shine:.8 },
  noon:   { lamp:[ .95, .80, .42], upper:[.042, .265, .200], deep:[.0006, .0056, .0115], shine:1 },
  evening:{ lamp:[1.95, .80, .14], upper:[.018, .100, .090], deep:[.0007, .0050, .0125], shine:.75 },
  blue:   { lamp:[ .13, .36, .50], upper:[.005, .056, .118], deep:[.0003, .0034, .0100], shine:.3 },
  night:  { lamp:[ .62, .30, .085], upper:[.0016, .013, .030], deep:[.0002, .0014, .0045], shine:.14 },
};

const noise = `
  float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1137,.1379));q+=dot(q,q.yzx+19.19);return fract((q.x+q.y)*q.z);}
  float soft(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}`;

/** The sea in the vessel: what the ray gathers between the glass before us and the glass behind. From inside there is only water to see. */
const sea = new T.ShaderMaterial({
  glslVersion:T.GLSL3, side:T.BackSide, uniforms:{ seconds:{value:0}, lampLight:{value:new T.Color()}, upper:{value:new T.Color()}, deep:{value:new T.Color()} },
  vertexShader:`
    out vec3 at, eye;
    void main(){
      vec4 p=vec4(position,1.);
      #ifdef USE_INSTANCING
        p=instanceMatrix*p;
      #endif
      vec4 w=modelMatrix*p, o=modelMatrix*vec4(0.,0.,0.,1.);
      at=w.xyz-o.xyz;
      // A camera without perspective looks from very far away.
      eye=isOrthographic?at+vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2])*20.:cameraPosition-o.xyz;
      gl_Position=projectionMatrix*viewMatrix*w;
    }`,
  fragmentShader:`
    in vec3 at, eye;
    out vec4 color;
    uniform float seconds;
    uniform vec3 lampLight, upper, deep;
    ${noise}
    void main(){
      const float R=${RADIUS.toFixed(1)};
      vec3 d=normalize(at-eye);
      float b=dot(eye,d), c=dot(eye,eye)-R*R, root=sqrt(max(0.,b*b-c)), t0=max(0.,-b-root), t1=-b+root, s=(t1-t0)/7.;
      vec3 light=vec3(0.);
      float grain=.31+.38*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      for(int i=0;i<7;i++){
        vec3 p=eye+d*(t0+s*(float(i)+grain));
        float high=clamp((p.y+R)/(2.*R),0.,1.);
        // The lamp stands above the vessel. Its light goes down in beams that spread a little.
        vec2 q=p.xz/(1.75-high*.75);
        float beam=soft(q*2.1+seconds*.10)*soft(q*4.7-seconds*.13+8.);
        beam*=.35+2.1*beam;
        // Near the lamp the water is bright. Below, the sea of this little world is as dark as any other.
        light+=(mix(deep,upper,pow(high,2.2))+lampLight*.8*pow(high,14.))*(.22+3.6*beam*high)*s*.17;
      }
      // A thin warm shaft catches the upper wing on the way out.
      float sunway=dot(d,normalize(vec3(-.54,.48,-.86)));
      light+=lampLight*.085*pow(max(0.,sunway),8.)*smoothstep(-1.,1.,at.y);
      // Close to the lamp the water itself glows.
      vec3 lamp=vec3(0.,R,0.)-eye;
      light+=lampLight*exp(-2.1*length(lamp-d*clamp(dot(lamp,d),t0,t1)))*1.5;
      color=vec4(light,1.);
    }`,
});

/** The glass itself: a clear rim, the lamp mirrored in it, and the glow of the neighbours. */
function glassSurface(operator) {
  return new T.ShaderMaterial({
  uniforms:operator ?? {},
  glslVersion:T.GLSL3, transparent:true, depthWrite:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
  vertexShader:`
    out vec3 at, n, eye;
    void main(){
      vec4 w=modelMatrix*vec4(position,1.); at=w.xyz; n=normalize(position); 
      eye=isOrthographic?vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]):normalize(cameraPosition-at);
      gl_Position=projectionMatrix*viewMatrix*w;
    }`,
  fragmentShader:`
    ${operator ? inGlass : ''}
    in vec3 at, n, eye;
    out vec4 color;
    void main(){
      vec3 m=normalize(n), e=normalize(eye), r=reflect(-e,m);
      float level=max(0.,dot(m,e)), f=.035+.965*pow(1.-level,5.);
      // Row upon row of other vessels stands around this one. A round mirror shows them as a net of small lights.
      vec2 a=vec2(atan(r.x,r.z),r.y)*vec2(3.8,6.), cell=abs(fract(a)-.5);
      float others=smoothstep(.30,.05,length(cell))*smoothstep(1.,.5,abs(r.y));
      vec3 light=vec3(.05,.21,.18)*others*.35+vec3(6.,4.6,2.8)*pow(max(0.,dot(r,normalize(vec3(.10,1.,.22)))),2600.)*9.+vec3(.75,.50,.22)*pow(max(0.,r.y),8.);
      float edge=1.-smoothstep(.0,.34,level);
      // The cool reflected caustic follows the spherical wall as the camera
      // pulls out. The upper rim catches the lamp directly.
      float lower=max(0.,-m.y-.21*m.x), bend=level-.34-.07*m.x;
      vec3 caustic=vec3(.016,.22,.68)*lower*lower*exp(-92.*bend*bend);
      vec3 rim=vec3(.028,.20,.58)*(.48+.40*m.y)+vec3(1.,.47,.11)*pow(max(0.,m.y-.5*m.x),4.)*.66;
      ${operator ? `vec4 reflected=reflectionOfOperator(at,m);
      light=light*(1.-reflected.a)+reflected.rgb;` : ''}
      color=vec4(light*f+rim*edge+caustic,edge*.42);
    }`,
  });
}
const distantGlass = glassSurface();

/** Smooth noise on a plane, of many sizes at once, for stone and sand. */
function relief(x, z, layers) {
  const lot = (i, j) => { const v = Math.sin(i*127.1+j*311.7)*43758.5453; return v-Math.floor(v); };
  let sum = 0, share = .5;
  for (let n = 0; n < layers; n++) {
    const i = Math.floor(x), j = Math.floor(z), u = x-i, v = z-j, a = u*u*(3-2*u), b = v*v*(3-2*v);
    sum += share*((lot(i, j)*(1-a)+lot(i+1, j)*a)*(1-b)+(lot(i, j+1)*(1-a)+lot(i+1, j+1)*a)*b);
    [x, z] = [1.63*x+1.27*z+7.3, 1.63*z-1.27*x+2.9];
    share *= .5;
  }
  return sum;
}

function ground(around, outward) {
  const floor = new T.RingGeometry(.02, 2.295, around, outward).rotateX(-Math.PI/2), at = floor.attributes.position, tints = [];
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), z = at.getZ(i), r = Math.hypot(x, z), rough = relief(x*2.6+5, z*2.6+9, 6), dune = relief(x*1.1, z*1.1, 2)*.34+.018*Math.sin(x*21+7*relief(x*2, z*2, 2));
    // Two old stones, steep and worn, stand in the sand.
    const near = Math.exp(-((x+.9)**2+(z+.5)**2)*1.5)*1.7+Math.exp(-((x-1.15)**2+(z+.85)**2)*2.6)*1.15, stone = Math.max(0, near*(.45+1.25*rough)-.42);
    at.setY(i, -1.9+(dune+stone*.72)*(1-(r/2.295)**8));
    const c = Math.min(1, stone*7), light = .55+.95*rough;
    tints.push(...[.009,.026,.044].map((sand, k) => sand*(1-c)*(.85+.3*rough)+[.015,.040,.047][k]*c*light));
  }
  floor.setAttribute('color', new T.Float32BufferAttribute(tints, 3));
  floor.computeVertexNormals();
  return floor;
}

/** Long leaves that lean with the slow water. */
function leaves(seconds) {
  const leaf = new T.PlaneGeometry(.09, 1, 2, 14).translate(0, .5, 0), at = leaf.attributes.position;
  for (let i = 0; i < at.count; i++) { const y = at.getY(i); at.setX(i, at.getX(i)*Math.sin(Math.PI*Math.min(1, y*.92+.08))**.7); at.setZ(i, .02*Math.cos(at.getX(i)*30)); }
  const material = new T.MeshStandardMaterial({ color:0x134357, roughness:.6, emissive:0x058f99, emissiveIntensity:.72, side:T.DoubleSide });
  material.onBeforeCompile = shader => {
    shader.uniforms.seconds = seconds;
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance*=.11+2.5*pow(vTip,5.);`);
    shader.fragmentShader = 'varying float vTip;\n'+shader.fragmentShader;
    shader.vertexShader = 'uniform float seconds; varying float vTip;\n'+shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vTip=position.y; float own=instanceMatrix[3].x*3.1+instanceMatrix[3].z*2.3, y=position.y; transformed.x+=y*y*(.22*sin(seconds*.7+own-y*1.6)+.10*sin(own*5.)); transformed.z+=y*y*(.18*cos(seconds*.55+own*1.7-y*1.9)+.12*cos(own*7.)); }`);
  };
  return { leaf, material };
}

/** Every sea that is drawn from now on has this hour. */
export function setHour({ lamp, upper, deep }) {
  const { uniforms } = sea;
  uniforms.lampLight.value.setRGB(...lamp);
  uniforms.upper.value.setRGB(...upper);
  uniforms.deep.value.setRGB(...deep);
}

/** The bronze of things so far away that one sees only its colour. */
export const farBronze = () => new T.MeshLambertMaterial({ color:0x7a5631, emissive:0x3a2410, emissiveIntensity:.16 });

function seafloor() {
  const bed = new T.MeshStandardMaterial({vertexColors:true,roughness:.88});
  bed.onBeforeCompile = shader=>{
    shader.vertexShader='varying vec3 terrain;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nterrain=position;');
    shader.fragmentShader='varying vec3 terrain;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float edge=1.-smoothstep(1.35,2.30,length(terrain.xz));
      float tide=.5+.5*sin(terrain.y*42.+4.*sin(terrain.x*6.+terrain.z*8.)+2.4*sin(terrain.z*17.+terrain.y*6.));
      float seam=pow(tide,10.)*.145;
      diffuseColor.rgb*=vec3(.34,.76,.89)*(.29+.71*edge);
      totalEmissiveRadiance+=vec3(.018,.22,.37)*(.044+edge*seam);`);
  };
  return bed;
}

const shared = {};
function parts() {
  if (shared.ball) return shared;
  const seconds = sea.uniforms.seconds, metal = bronze({ emissive:0x3a2410, emissiveIntensity:.16 }), plain = farBronze();
  return Object.assign(shared, {
    ball:new T.SphereGeometry(RADIUS, 72, 48),
    // Under the reef lies sand, as one sees it through the glass.
    bed:new T.SphereGeometry(RADIUS-.015, 72, 16, 0, tau, Math.PI-Math.acos(1.9/(RADIUS-.015)), Math.acos(1.9/(RADIUS-.015))), dune:new T.MeshBasicMaterial({ color:0x061122 }), ground:ground(150, 70), farBall:new T.SphereGeometry(RADIUS, 44, 28), farGround:ground(54, 26), soil:seafloor(), ...leaves(seconds), metal, plain,
    // The frame is grown in one piece: a belt that swells at twelve places, and a cap and a foot that flow into three arches.
    belt:new T.TorusGeometry(RADIUS+.07, .042, 12, 144).rotateX(Math.PI/2), knot:new T.SphereGeometry(.072, 16, 12).scale(1, 1.35, 1),
    arch:new T.TorusGeometry(RADIUS+.045, .020, 10, 144),
    cap:new T.LatheGeometry([[.72,-.10],[.76,-.02],[.70,.06],[.42,.13],[.20,.24],[.11,.42],[.09,.7]].map(([x, y]) => new T.Vector2(x, y+RADIUS)), 48),
    lamp:new T.CircleGeometry(.60, 48).rotateX(Math.PI/2).translate(0, RADIUS+.012, 0), sun:new T.MeshBasicMaterial({ color:new T.Color(9, 6.4, 3.4) }),
  });
}

/** A vessel with its swimmer, who has fewer details if it is FAR away. `swim(seconds)` moves everything in it. */
export function createVessel({ seed = 0, marked = false, far = false, operator } = {}) {
  const { ball, bed, dune, ground, farBall, farGround, soil, leaf, material, metal:near, plain, belt, knot, arch, cap, lamp, sun } = parts(), metal = far ? plain : near, root = new T.Group(), random = sequence(91+seed*37);
  const water = new T.Mesh(far ? farBall : ball, sea), shell = new T.Mesh(far ? farBall : ball, operator ? glassSurface(operator) : distantGlass), floor = new T.Mesh(far ? farGround : ground, soil);
  shell.renderOrder = 3;
  floor.rotation.y = seed*1.9;
  root.add(water, floor, new T.Mesh(bed, dune), shell, new T.Mesh(belt, metal), new T.Mesh(cap, metal), new T.Mesh(cap, metal).rotateX(Math.PI), new T.Mesh(lamp, sun));
  for (let i = 0; i < 3; i++) root.add(new T.Mesh(arch, metal).rotateY(i*Math.PI/3+.35));
  copies(root, knot, metal, 12, (pose, i) => pose.position.set(Math.sin(i*tau/12)*(RADIUS+.09), 0, Math.cos(i*tau/12)*(RADIUS+.09)));
  copies(root, leaf, material, far ? 22 : 46, pose => {
    const a = random()*tau, r = .9+1.0*random();
    pose.position.set(Math.cos(a)*r, -1.95, Math.sin(a)*r);
    pose.rotation.set(0, random()*tau, 0);
    pose.scale.setScalar(.29+.82*random()**2);
  });
  const swimmer = createSwimmer({ marked, seed, schoolSize:far ? 1 : 0, ...far ? { fineness:0 } : {} });
  if (far) swimmer.mesh.setMatrixAt(0, new T.Matrix4());
  root.add(swimmer.root);
  return {
    root, shell, swimmer,
    swim(seconds) {
      sea.uniforms.seconds.value = seconds;
      const turn = seconds*(.20+.03*(seed%3))+seed*2.4;
      swimmer.swim(seconds+seed*3.3, { energy:.55 });
      swimmer.root.position.set(.85*Math.sin(turn), .22+.16*Math.sin(seconds*.31+seed), .85*Math.cos(turn));
      swimmer.root.rotation.set(.06*Math.sin(seconds*.4+seed), turn-Math.PI/2, -.30, 'YXZ');
      swimmer.root.scale.setScalar(.92);
    },
  };
}
