// Colonies in the miniature reef. Keep the valley open, let the fans
// gather in the lee of the rocks and put the tall leaves at the edges.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { opticsSize } from './light-fineness.mjs';
import { sequence } from './sea.mjs';
import { tau } from './set.mjs';
import { fan, flint, ribbon, shelf, trumpet } from './cosmos-benthos.mjs';

const surface = /* glsl */`
  // The first and last rows of each blade are much thinner than a
  // pixel in the pullback. Its light and UV must stay on the blade.
  centroid varying vec3 site, local, facing, pigment;
  centroid varying vec2 skin, lightAt;
  centroid varying float seed;
  uniform float clock;
`;

// This deformation is shared by the visible blades and their shadow.
const wave = /* glsl */`
  vec2 current(float seed,float growth) {
    return vec2(.74*sin(.91*clock+seed-1.64*growth)+.21*sin(1.83*clock-.68*seed),
                .68*cos(.76*clock+seed*1.18-1.21*growth));
  }
  float phaseAt(vec3 base){return 2.7*base.x+1.6*base.z+8.1*instanceMatrix[1].x;}
`;

const plant = /* glsl */`
  uniform sampler2D passage;
  uniform float across;
  void main() {
    vec3 base=instanceMatrix[3].xyz;
    local=position;
    pigment=instanceColor;
    skin=uv;
    seed=phaseAt(base);
    mat3 shape=mat3(instanceMatrix);
    vec3 size=vec3(length(shape[0]),length(shape[1]),length(shape[2]));
    vec3 n=normalize(shape*(normal/(size*size)));
    vec3 p=base+shape*position;
    float growth=max(0.,position.y);
    // A wave travels from the foot to the ends. The normals turn with
    // each stroke rather than holding the old highlight on a moving leaf.
    vec2 drift=current(seed,growth);
    p.xz+=SWAY*drift*growth*growth*size.y;
    n.y-=2.*SWAY*growth*dot(drift,n.xz);
    facing=normalize(n);
    lightAt=texture2D(passage,base.xz*across+.5).rg;
    lightAt=max(lightAt,vec2(.57,.17));
    lightAt=mix(lightAt,vec2(.95,.84),smoothstep(.002,min(.38,size.y*.72),p.y-base.y));
    site=p;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }`;

function shadow(sway, clock) {
  const depth = new T.MeshDepthMaterial({ depthPacking:T.RGBADepthPacking, side:T.DoubleSide });
  depth.customProgramCacheKey = () => 'terrarium shadow '+sway;
  depth.onBeforeCompile = shader => {
    shader.uniforms.clock = clock;
    shader.vertexShader = 'uniform float clock;\n'+wave+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float growth=max(0.,position.y);
      mat3 shape=mat3(instanceMatrix);
      vec2 drift=current(phaseAt(instanceMatrix[3].xyz),growth);
      vec2 bend=${sway.toFixed(3)}*drift*growth*growth*length(shape[1]);
      transformed+=inverse(shape)*vec3(bend.x,0.,bend.y);`);
  };
  return depth;
}

const leafColour = /* glsl */`
  float v=clamp(skin.y,0.,1.), u=abs(skin.x*2.-1.);
  float midrib=1.-smoothstep(.03,.084+fwidth(u),u);
  float phase=113.*v-11.*u+1.5*sin(18.*v);
  float veins=sin(phase)*(1.-smoothstep(1.,2.8,fwidth(phase)));
  float emit=smoothstep(.46,1.04,v), lip=smoothstep(.74,.97,u);
  tint*=mix(.46,1.13,v)*(.89+.14*veins+.45*midrib);
  tint+=vec3(.15,.12,.045)*lip*emit;
  glow=pigment*(.032+emit*(.48+.25*lip+.44*midrib+.52*emit*emit));
  glow+=vec3(.035,.20,.12)*pow(v,9.);
  transmission=.82;
`;

const stoneColour = /* glsl */`
  float layer=sin(local.x*5.+local.y*14.+local.z*6.+1.42*sin(local.y*9.+seed));
  float mica=smoothstep(.78,.99,layer)*(1.-smoothstep(.52,1.8,fwidth(layer)));
  tint*=.86+.25*layer+.26*mica;
  tint+=vec3(.061,.078,.052)*mica;
  glow=pigment*.089;
`;

const lipColour = /* glsl */`
  float radius=length(local.xz);
  float grooves=27.*atan(local.z,local.x)+5.*radius;
  float gills=cos(grooves)*(1.-smoothstep(.7,2.8,fwidth(grooves)))*smoothstep(.26,.85,radius);
  float ring=smoothstep(.71,.85,skin.y)*(1.-smoothstep(.91,.951,skin.y));
  tint*=.74+gills*.29+.19*sin(42.*radius);
  glow=pigment*(.12+ring*.64+.23*max(gills,0.));
  glow+=vec3(.21,.16,.032)*ring;
  transmission=.32;
`;

const coralColour = /* glsl */`
  float glowTip=smoothstep(.54,1.,skin.y);
  tint*=.65+local.y*.62;
  glow=pigment*(.18+.8*glowTip)+vec3(.84,.34,.12)*glowTip*glowTip;
  transmission=.41;
`;

const trumpetColour = /* glsl */`
  float rim=1.-smoothstep(.017,.195,abs(skin.y-.65));
  float heart=smoothstep(.79,.97,skin.y);
  float ribs=14.*atan(local.z,local.x-.11*local.y*local.y);
  tint*=.42+.43*skin.y+.11*sin(ribs)*(1.-smoothstep(.82,2.8,fwidth(ribs)));
  glow=pigment*(.025+.69*rim+.45*heart)+vec3(.71,.38,.11)*(heart+rim*.27);
  transmission=.61;
`;

// The sun direction is shared with the swimmer. Translucent tissue also
// colours light reaching it from the other side, strongest at a thin edge.
function skin(colour, sway, uniforms) {
  return new T.ShaderMaterial({
    uniforms, side:T.DoubleSide,
    defines:{ SWAY:sway.toFixed(3) },
    vertexShader:surface+wave+plant,
    fragmentShader:surface+`
      void main() {
        vec3 n=normalize(facing)*(gl_FrontFacing?1.:-1.);
        vec3 eye=normalize(cameraPosition-site);
        vec3 sun=normalize(vec3(-3.4,3.6,-3.8));
        vec3 tint=pigment, glow=vec3(0.);
        float transmission=0.;
        ${colour}
        float cosine=dot(n,sun), edge=1.-abs(dot(n,eye));
        float through=max(0.,-cosine)*transmission*(.58+.56*edge);
        float pool=.85+.32*sin(site.x*5.+site.z*7.+clock*.48+sin(site.y*9.));
        vec3 key=vec3(1.64,1.21,.68)*(max(0.,cosine)+through)*lightAt.g*pool;
        vec3 fill=vec3(.31,.54,.75)*(.70+.30*n.y)*lightAt.r;
        float glint=pow(max(0.,dot(normalize(sun+eye),n)),32.)*.34*lightAt.g;
        vec3 light=tint*(key+fill)+glow+vec3(.94,.77,.43)*glint;
        gl_FragColor=vec4(light,1.);
      }`,
  });
}

function group(parent, uniforms, geometry, colour, sway) {
  const forms = [], pose = new T.Object3D();
  function place(x,y,z,span,rise,depth,yaw,lean,tint,roll=0) {
    pose.position.set(x,y,z);
    pose.scale.set(span,rise,depth);
    pose.rotation.set(lean,yaw,roll,'YXZ');
    pose.updateMatrix();
    forms.push({ matrix:pose.matrix.clone(), tint });
  }
  function draw() {
    const mesh = new T.InstancedMesh(geometry(),skin(colour,sway,uniforms),forms.length);
    mesh.castShadow = true;
    if (sway) mesh.customDepthMaterial = shadow(sway,uniforms.clock);
    forms.forEach(({ matrix, tint },k)=>{
      mesh.setMatrixAt(k,matrix);
      mesh.setColorAt(k,tint);
    });
    parent.add(mesh);
  }
  return { place, draw };
}

const tone = (hex, value=1) => new T.Color(hex).multiplyScalar(value);
const beds = [
  [-1.85,-.29,.66],[-1.67,.49,.56],[-1.13,.60,.31],[-1.29,1.10,.40],[-.59,1.59,.43],
  [-.24,.52,.29],[.27,1.76,.34],[.98,1.34,.50],[1.49,.77,.61],[1.82,-.13,.53],
  [1.68,-.92,.62],[.42,-1.4,.43],[-.27,-1.71,.49],[.75,.32,.29],[-1.53,-1.15,.54],
];

function reeds(leaves, { height, shelter }) {
  const random=sequence(931);
  // Choose the same roots in both profiles, leaving out some of the
  // youngest blades online without moving the next mature colony.
  const meadow = beds.map(([x,z,size])=>[x,z,size,8,8]);
  for (const [x,z,size] of beds) {
    for (let i=0; i<7; i++) {
      const angle=tau*random(), r=.09+.24*random(), a=x+r*Math.cos(angle), b=z+r*Math.sin(angle);
      if (Math.hypot(a,b)<2.06) meadow.push([a,b,size*(.13+.32*random()),5,opticsSize(i<3?3:0,5)]);
    }
  }
  for (const [x,z,size,count,shown] of meadow) {
    const tint=[0x127c80,0x288d7f,0x2174a0,0x36967e][Math.floor(4*random())];
    for (let i=0; i<count; i++) {
      const angle=i*2.4+random()*.7, r=.13*size*Math.sqrt(i/count);
      const a=x+Math.sin(angle)*r, b=z+Math.cos(angle)*r, h=size*(1-.41*i/count)*(.69+.43*random());
      const width=h*(.61+.55*random()), strength=.61+.56*random(), roll=.26*(random()-.5);
      if (i<shown) leaves.place(a,height(a,b)-.03*h,b,width,h,h,angle,i/count*.91,tone(tint,strength),roll);
    }
    if (shown) shelter(x,z,.29*size,.48*size,.49);
  }
}

// Broad steps in the face of each mountain, followed by progressively
// smaller plates at the sunward end of the colony.
function shelves(plates, { height, shelter }) {
  const random=sequence(142);
  for (const [x,z,r,colour] of [
    [-1.38,-.23,.123,0xdb713e],[-1.11,-.11,.096,0x368e90],[-.79,.13,.136,0xe78548],
    [-.50,-.14,.097,0x558da9],[-.32,-.30,.138,0xcf6845],[-1.25,.21,.118,0x8ba055],
    [1.06,-.47,.094,0xe69b4c],[1.41,-.71,.097,0x2f9280],[1.54,-.55,.108,0xcf5940],
  ]) {
    for (let i=0; i<5; i++) {
      const angle=i*2.4+random(), reach=r*Math.sqrt(i)*.74;
      const a=x+reach*Math.cos(angle), b=z+reach*Math.sin(angle);
      const size=r*(.93+.34*random()-.12*i);
      plates.place(a,height(a,b)-.12*size,b,size,size,size*(.67+.51*random()),random()*tau,.26*random(),
        tone(colour,.64+.38*random()),.46*(random()-.5));
      shelter(a,b,size,.27*size,0,.085);
    }
  }
}

function polyps(fans, cups, { height, shelter }) {
  const random=sequence(81);
  for (const [x,z,h,colour] of [
    [-1.57,.23,.41,0xc24931],[-.95,.41,.30,0x9a4068],[-.21,-.33,.36,0xd75527],
    [.91,-.12,.32,0xbd5940],[1.57,.04,.41,0xbc5260],[.79,.93,.23,0xe36e2b],
    [-1.09,.99,.27,0xd45633],[-.75,1.72,.21,0x925985],
  ]) {
    fans.place(x,height(x,z)-.018,z,h,h,h,random()*.9-.25,.21*random(),tone(colour),random()*.7-.35);
    shelter(x,z,.30*h,h*.58,0,.41);
  }
  for (const [x,z] of [[-1.76,.15],[-1.46,.61],[-.65,.64],[-.29,1.36],[.46,.99],[.94,.38],[1.19,1.05],
    [1.66,.49],[1.54,-.23],[1.93,-.32],[1.01,-.31],[-1.32,-.39],[-.44,.17],[-.02,-.21],[.31,-1.15]]) {
    const warm=random()>.50, tint=warm?0xe48a43:0x289dbe;
    for (let i=0; i<10; i++) {
      const angle=i*2.4+.58*random(), r=.037*Math.sqrt(i), a=x+r*Math.cos(angle), b=z+r*Math.sin(angle);
      const h=(.097+.105*random())*(1-.044*i), w=h*(.88+.22*random());
      const strength=.56+.76*random();
      if (i>=opticsSize(5,10)) continue;
      cups.place(a,height(a,b)-.009,b,w,h,w,Math.PI/2-angle,r*3.7,tone(tint,strength));
      shelter(a,b,w*.22,h*.47);
    }
    shelter(x,z,.12,.11,warm?0:.67,warm?.65:0);
  }
}

function gravel(stones, { height, shelter }) {
  const random=sequence(739);
  for (let k=0; k<opticsSize(130,490); k++) {
    const angle=random()*tau, r=.22+random()**.61*1.82, x=r*Math.cos(angle), z=r*Math.sin(angle);
    const y=height(x,z);
    if (y>-1.31) continue;
    const size=.012+(k<89?.105:.038)*random()**1.86, rise=size*(.42+.45*random());
    const tint=[0x32516a,0x62604d,0x336368,0x495072,0x957b4f][Math.floor(5*random())];
    stones.place(x,y+.14*rise,z,size,rise,size*(.61+.48*random()),tau*random(),.42*random(),tone(tint));
    shelter(x,z,size,rise);
  }
}

export function garden(floor, bed, clock) {
  const uniforms={ passage:{ value:bed.map }, across:{ value:1/bed.width }, clock };
  const leaves=group(floor,uniforms,ribbon,leafColour,.21);
  const plates=group(floor,uniforms,shelf,lipColour,0);
  const cups=group(floor,uniforms,trumpet,trumpetColour,.075);
  const fans=group(floor,uniforms,fan,coralColour,.046);
  const stones=group(floor,uniforms,flint,stoneColour,0);
  reeds(leaves,bed);
  shelves(plates,bed);
  polyps(fans,cups,bed);
  gravel(stones,bed);
  for (const family of [leaves,plates,cups,fans,stones]) family.draw();
}
