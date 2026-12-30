// One little world: a round vessel of glass with a sea in it, a lamp for a sun, a piece of reef, and one builder who swims there.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { film, opticsSize } from './light-fineness.mjs';
import { engrave, finishFor, finish } from './surface-detail.mjs';
import { wetGlass } from './glass-optics.mjs';
import { bronze } from './materials.mjs';
import { copies, tau } from './set.mjs';
import { sequence } from './sea.mjs';
import { createSwimmer } from './swimmer.mjs';
import { createArchitect } from './builder-signs.mjs';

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
    const int layers=${opticsSize(7,32)};
    void main(){
      const float R=${RADIUS.toFixed(1)};
      vec3 d=normalize(at-eye);
      float b=dot(eye,d), c=dot(eye,eye)-R*R, root=sqrt(max(0.,b*b-c)), t0=max(0.,-b-root), t1=-b+root, s=(t1-t0)/float(layers);
      vec3 light=vec3(0.);
      float grain=.31+.38*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      for(int i=0;i<layers;i++){
        vec3 p=eye+d*(t0+s*(float(i)+grain));
        float high=clamp((p.y+R)/(2.*R),0.,1.);
        // The lamp stands above the vessel. Its light goes down in beams that spread a little.
        vec2 q=p.xz/(1.75-high*.75);
        float beam=soft(q*2.1+seconds*.10)*soft(q*4.7-seconds*.13+8.);
        ${engrave('beam*=.87+.26*soft(13.5*q+seconds*vec2(.24,-.11));')}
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
const glass = new T.ShaderMaterial({
  glslVersion:T.GLSL3, transparent:true, depthWrite:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
  vertexShader:`
    out vec3 at, n, eye;
    void main(){
      vec4 w=modelMatrix*vec4(position,1.); at=w.xyz; n=normalize(position); 
      eye=isOrthographic?vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]):normalize(cameraPosition-at);
      gl_Position=projectionMatrix*viewMatrix*w;
    }`,
  fragmentShader:`
    ${wetGlass}
    in vec3 at, n, eye;
    out vec4 color;
    void main(){
      vec3 m=normalize(n), e=normalize(eye), r=reflect(-e,m);
      float level=max(0.,dot(m,e)), f=wetReflection(level,1.76,.010);
      // Row upon row of other vessels stands around this one. A round mirror shows them as a net of small lights.
      vec2 a=vec2(atan(r.x,r.z)*(12./3.14159265),r.y*6.), cell=abs(fract(a)-.5);
      float filterWidth=length(fwidth(r));
      float others=mix(1.-smoothstep(.05,.30,length(cell)),.107,smoothstep(.043,.20,filterWidth))
        *(1.-smoothstep(.5,1.,abs(r.y)));
      float focus=1./(1.+184.*filterWidth*filterWidth);
      vec3 light=vec3(.06,.26,.33)*others*.46+vec3(6.,4.6,2.8)*pow(max(0.,dot(r,normalize(vec3(.10,1.,.22)))),2600.*focus)*9.*focus+vec3(.75,.50,.22)*pow(max(0.,r.y),8.);
      float edge=1.-smoothstep(.0,.34,level);
      // The cool reflected caustic follows the spherical wall as the camera
      // pulls out. The upper rim catches the lamp directly.
      float lower=max(0.,-m.y-.21*m.x), bend=level-.34-.07*m.x;
      vec3 caustic=vec3(.018,.34,.825)*lower*lower*exp(-92.*bend*bend);
      ${engrave(`
      // Sapphire wall, water on both sides. A second interface sends a
      // weaker, blue-shifted reflection of the overhead lamp back out.
      vec3 entering=refract(-e,m,1.333/1.76);
      float chord=-dot(m,entering);
      const float interior=.986;
      vec3 back=m+entering*(chord-sqrt(max(0.,chord*chord+interior*interior-1.)));
      vec3 bounce=reflect(entering,normalize(back));
      float side=dot(bounce,back);
      vec3 exitAt=normalize(back+bounce*(sqrt(side*side+1.-interior*interior)-side));
      vec3 ray=refract(bounce,-exitAt,1.76/1.333);
      float halo=pow(max(0.,dot(ray,normalize(vec3(.10,1.,.22)))),1800.*focus)*focus;
      light+=vec3(3.9,4.8,5.8)*halo*(1.-f);
      caustic*=.84+.16*cos(66.*bend+vec3(-.8,0.,.8));
      `)}
      vec3 rim=vec3(.028,.20,.58)*(.48+.40*m.y)+vec3(1.,.47,.11)*pow(max(0.,m.y-.5*m.x),4.)*.66;
      color=vec4(light*f+rim*edge+caustic,1.-(1.-f)*(1.-edge*.42));
    }`,
});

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

// Sand meets the inside of the glass at varying heights. Both the bed and
// the visible dunes use this same contact line, including when they turn.
const inside = RADIUS-.015;
function waterline(x,z) {
  return -1.9+.089*(relief(x*3.2+1.7,z*3.2,4)-.5)+.009*Math.sin(9*x+13*z);
}

function seabed(around, down) {
  const bed = new T.SphereGeometry(inside,around,down,0,tau,
    Math.PI-Math.acos(1.9/inside),Math.acos(1.9/inside));
  if (!film.ultra) return bed;
  const at=bed.attributes.position, tints=[];
  for(let i=0;i<at.count;i++){
    const x=at.getX(i), y=at.getY(i), z=at.getZ(i);
    const a=Math.atan2(z,x), u=Math.cos(a), v=Math.sin(a);
    const top=waterline(u,v);
    const elevation=y+(top+1.9)*T.MathUtils.smoothstep(y,-2.25,-1.9);
    const r=Math.sqrt(Math.max(0,inside**2-elevation**2));
    at.setXYZ(i,r*u,elevation,r*v);
    tints.push(.009,.026,.044);
  }
  bed.setAttribute('color',new T.Float32BufferAttribute(tints,3));
  bed.computeVertexNormals();
  return bed;
}

function ground(around, outward) {
  const floor = new T.RingGeometry(0, 2.295, around, outward).rotateX(-Math.PI/2), at = floor.attributes.position, tints = [];
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), z = at.getZ(i), r = Math.hypot(x, z), rough = relief(x*2.6+5, z*2.6+9, 6), dune = relief(x*1.1, z*1.1, 2)*.34+.018*Math.sin(x*21+7*relief(x*2, z*2, 2));
    // Two old stones, steep and worn, stand in the sand.
    const near = Math.exp(-((x+.9)**2+(z+.5)**2)*1.5)*1.7+Math.exp(-((x-1.15)**2+(z+.85)**2)*2.6)*1.15, stone = Math.max(0, near*(.45+1.25*rough)-.42);
    // Thin bedding planes show at the exposed shoulders. Fine sediment
    // instead follows the lee of the underlying dunes.
    const strata=film.ultra ? .0027*Math.sin(84*stone+9*x+21*z+rough*3)*Math.min(1,stone*9)
      +.00065*Math.sin(146*dune+52*x-11*z)*Math.max(0,1-stone*9) : 0;
    let height = -1.9+(dune+stone*.72+strata)*(1-(r/2.295)**8);
    if (film.ultra && r>2.) {
      const edge=T.MathUtils.smoothstep(r,2.,2.295), u=x/r, v=z/r, y=waterline(u,v);
      const ring=Math.sqrt(inside**2-y**2), width=r+(ring-2.295)*edge;
      height+=edge*(y+1.9)+.021*Math.sin(Math.PI*edge);
      at.setX(i,width*u); at.setZ(i,width*v);
    }
    at.setY(i,height);
    const c = Math.min(1, stone*7), light = .55+.95*rough;
    tints.push(...[.009,.026,.044].map((sand, k) => sand*(1-c)*(.85+.3*rough)+[.015,.040,.047][k]*c*light));
  }
  floor.setAttribute('color', new T.Float32BufferAttribute(tints, 3));
  floor.computeVertexNormals();
  // A polar mesh has two sides to the first meridian. Give them the
  // same normals so that a ribbon of light can cross it uninterrupted.
  const n = floor.attributes.normal, left = new T.Vector3(), right = new T.Vector3();
  for (let i = 0; i <= outward; i++) {
    const first = i*(around+1), last = first+around;
    left.fromBufferAttribute(n,first).add(right.fromBufferAttribute(n,last)).normalize();
    for (const v of [first,last]) n.setXYZ(v,left.x,left.y,left.z);
  }
  return floor;
}

/** A few blades among the small, distant vessels painted on the spiral. */
function leaves(seconds) {
  const leaf = new T.PlaneGeometry(.09, 1, opticsSize(2,4), opticsSize(14,24)).translate(0, .5, 0), at = leaf.attributes.position;
  for (let i = 0; i < at.count; i++) { const y = at.getY(i); at.setX(i, at.getX(i)*Math.sin(Math.PI*Math.min(1, y*.92+.08))**.7); at.setZ(i, .02*Math.cos(at.getX(i)*30)); }
  const material = new T.MeshStandardMaterial({ color:0x134357, roughness:.6, emissive:0x058f99, emissiveIntensity:.72, side:T.DoubleSide });
  if (film.ultra) {
    // A shallow fold around the stem. Light runs along the midrib.
    for (let i = 0; i < at.count; i++) {
      const u=leaf.attributes.uv.getX(i)-.5, v=at.getY(i);
      at.setZ(i,at.getZ(i)+.006*Math.exp(-180*u*u)+.005*Math.sin(10*v)*u);
    }
    leaf.computeVertexNormals();
  }
  material.onBeforeCompile = shader => {
    shader.uniforms.seconds = seconds;
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance*=.11+2.5*pow(clamp(vTip,0.,1.),5.);
      ${engrave(`float rib=1.-smoothstep(.005,.049+fwidth(vStem),abs(vStem));
        float stripe=abs(vStem)*16.+vTip*94.;
        diffuseColor.rgb*=.76+.48*rib+.13*sin(stripe)*(1.-smoothstep(.7,3.1,fwidth(stripe)));
        totalEmissiveRadiance*=.84+.94*rib;`)}`);
    const tip = 'centroid varying float vTip;\n';
    shader.fragmentShader = tip+shader.fragmentShader;
    shader.vertexShader = 'uniform float seconds;\n'+tip+shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vTip=position.y; float own=instanceMatrix[3].x*3.1+instanceMatrix[3].z*2.3, y=position.y; transformed.x+=y*y*(.22*sin(seconds*.7+own-y*1.6)+.10*sin(own*5.)); transformed.z+=y*y*(.18*cos(seconds*.55+own*1.7-y*1.9)+.12*cos(own*7.)); }`);
    if (film.ultra) {
      const stem='centroid varying float vStem;\n';
      shader.vertexShader=stem+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvStem=uv.x-.5;');
      shader.fragmentShader=stem+shader.fragmentShader;
    }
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
    shader.fragmentShader='varying vec3 terrain;\n'+finishFor('rock','sand')+shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      ${engrave(`
      vec3 sandTint=diffuseColor.rgb, sandNormal=normal;
      float sandRough=roughnessFactor, bedrock=smoothstep(-1.68,-1.50,terrain.y);
      shellSand(terrain,-vViewPosition,sandTint,sandRough,sandNormal);
      ${finish('rock','terrain')}
      normal=normalize(mix(sandNormal,normal,bedrock));
      roughnessFactor=mix(sandRough,roughnessFactor,bedrock);
      diffuseColor.rgb=mix(sandTint,diffuseColor.rgb,bedrock);
      `)}
      float edge=1.-smoothstep(1.35,2.30,length(terrain.xz));
      float tide=.5+.5*sin(terrain.y*42.+4.*sin(terrain.x*6.+terrain.z*8.)+2.4*sin(terrain.z*17.+terrain.y*6.));
      float seam=pow(clamp(tide,0.,1.),10.)*.145;
      diffuseColor.rgb*=vec3(.34,.76,.89)*(.29+.71*edge);
      totalEmissiveRadiance+=vec3(.018,.22,.37)*(.044+edge*seam);
      ${engrave(`
      // The side of the glass exposes the sediment in cross section.
      // Ripples sink first, followed by thinner lenses of dark grains.
      float grain=terrain.y+.062*mineral(terrain*3.)+.017*mineral(terrain*18.);
      float layers=.5+.5*lineAt(96.*grain+2.8*sin(grain*27.));
      float silt=smoothstep(.48,.87,layers)*(.36+.64*mineral(terrain*43.));
      float under=1.-smoothstep(-1.97,-1.85,terrain.y);
      float depth=exp(min(0.,(terrain.y+1.9)*3.6));
      diffuseColor.rgb*=1.-.55*under*silt;
      totalEmissiveRadiance=mix(totalEmissiveRadiance,vec3(.018,.22,.37)*.044*(.21+.5*depth),under);
      totalEmissiveRadiance+=under*depth*(1.-.78*silt)*vec3(.011,.015,.012);
      `)}`);
  };
  return bed;
}

function lampSocket() {
  const profile = film.ultra ? [
    [.72,-.10],[.75,-.064],[.765,-.027],[.76,-.013],[.746,-.005],
    [.744,.005],[.748,.016],[.733,.041],[.700,.059],[.626,.083],
    [.45,.119],[.37,.145],[.27,.19],[.20,.243],[.153,.306],
    [.131,.358],[.115,.414],[.126,.425],[.13,.440],[.124,.456],
    [.111,.465],[.10,.496],[.09,.594],[.10,.62],[.116,.635],
    [.119,.65],[.116,.67],[.09,.7],[.067,.7],[.067,.63],
  ] : [[.72,-.10],[.76,-.02],[.70,.06],[.42,.13],[.20,.24],[.11,.42],[.09,.7]];
  return new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y+RADIUS)),opticsSize(48,128));
}

const shared = {};
function parts() {
  if (shared.ball) return shared;
  const seconds = sea.uniforms.seconds, metal = bronze({ emissive:0x3a2410, emissiveIntensity:.16 }), plain = farBronze();
  const around=opticsSize(150,848), distant=opticsSize(54,150);
  return Object.assign(shared, {
    ball:new T.SphereGeometry(RADIUS, opticsSize(72,256), opticsSize(48,164)),
    // Under the reef lies sand, as one sees it through the glass.
    bed:seabed(opticsSize(72,around),opticsSize(16,48)),
    farBed:film.ultra ? seabed(distant,24) : null,
    dune:new T.MeshBasicMaterial({ color:0x061122 }), ground:ground(around,opticsSize(70,356)),
    farBall:new T.SphereGeometry(RADIUS, opticsSize(44,96), opticsSize(28,64)), farGround:ground(distant,opticsSize(26,70)),
    soil:seafloor(), ...leaves(seconds), metal, plain,
    // The frame is grown in one piece: a belt that swells at twelve places, and a cap and a foot that flow into three arches.
    belt:new T.TorusGeometry(RADIUS+.07, .042, 12, 144).rotateX(Math.PI/2), knot:new T.SphereGeometry(.072, 16, 12).scale(1, 1.35, 1),
    arch:new T.TorusGeometry(RADIUS+.045, .020, 10, 144),
    cap:lampSocket(),
    lamp:new T.CircleGeometry(.60, 48).rotateX(Math.PI/2).translate(0, RADIUS+.012, 0), sun:new T.MeshBasicMaterial({ color:new T.Color(9, 6.4, 3.4) }),
  });
}

/** A vessel with its swimmer, who has fewer details if it is FAR away. `swim(seconds)` moves everything in it. */
export function createVessel({ seed = 0, far = false } = {}) {
  const { ball, bed, dune, ground, farBall, farBed, farGround, soil, leaf, material, metal:near, plain, belt, knot, arch, cap, lamp, sun } = parts(), metal = far && !film.ultra ? plain : near, root = new T.Group(), random = sequence(91+seed*37);
  const water = new T.Mesh(far ? farBall : ball, sea), shell = new T.Mesh(far ? farBall : ball, glass), floor = new T.Mesh(far ? farGround : ground, soil);
  shell.renderOrder = 3;
  floor.rotation.y = seed*1.9;
  const bottom = new T.Mesh(far && farBed ? farBed : bed, film.ultra ? soil : dune);
  if (film.ultra) bottom.rotation.y=floor.rotation.y;
  root.add(water, floor, bottom, shell, new T.Mesh(belt, metal), new T.Mesh(cap, metal), new T.Mesh(cap, metal).rotateX(Math.PI), new T.Mesh(lamp, sun));
  for (let i = 0; i < 3; i++) root.add(new T.Mesh(arch, metal).rotateY(i*Math.PI/3+.35));
  copies(root, knot, metal, 12, (pose, i) => pose.position.set(Math.sin(i*tau/12)*(RADIUS+.09), 0, Math.cos(i*tau/12)*(RADIUS+.09)));
  const stems=far && copies(root, leaf, material, 22, pose => {
    const a = random()*tau, r = .9+1.0*random();
    pose.position.set(Math.cos(a)*r, -1.95, Math.sin(a)*r);
    pose.rotation.set(0, random()*tau, 0);
    pose.scale.setScalar(.29+.82*random()**2);
  });
  if (far && film.ultra) {
    // Young blades share the root and sway with the parent shoot.
    const growth=sequence(313+seed), parent=new T.Matrix4();
    copies(root,leaf,material,stems.count*2,(pose,i)=>{
      stems.getMatrixAt(Math.floor(i/2),parent);
      parent.decompose(pose.position,pose.quaternion,pose.scale);
      pose.rotateY(Math.PI*(.56+i%2)+.45*growth());
      pose.rotateZ(.18+.29*growth());
      pose.scale.multiplyScalar(.60+.29*growth());
    });
  }
  const swimmer = far ? createSwimmer({ seed, schoolSize:1, fineness:0 }) : createArchitect();
  if (far) swimmer.mesh.setMatrixAt(0, new T.Matrix4());
  root.add(swimmer.root);
  return {
    root, shell, swimmer, floor,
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
