// Letters of light in the library of glass. The star goes through the plate in her hands, and what is cut into it draws the light together like many small lenses: so its writing stands on whatever is behind it, "comes back" as bright lines, each between two thin dark borders. The
// star is not a point but a quarter of a degree wide, so all of this is sharp close behind the plate and softer farther away. It falls straight behind the glass, see archive-sign.mjs: she moves the plate, and the sign goes from her cheek into her hand and over to him.
// Later the ground edges of the plates beside them throw thin upright lines of light on both. Their reflected beams cross the mist in archive-rays.mjs.
//
//   const letters = await createLetters(kit);      a part of the archive like the others: it lays its letters on every material of three.js that is in the scene by then, and shows them at their time
//   letters.on(material)                           for every material of three.js on which letters shall fall. It comes after any other onBeforeCompile
//   material.userData.letters = ({ light, over, uniforms }) => {}   for materials with a shader of their own: `light` is GLSL with lettersNear, `over` one with lettersOver for faces, `uniforms` are the inputs of both
//   letters.root                                   the fine rays in the dust, from the plate to her
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { herWriting, writePage } from './archive-writing.mjs';
import { plateAt, there } from './archive-staging.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import { when } from './glass-scenes.mjs';
import { moments } from './glass-light-steps.mjs';

/** Half of a plate, in metres, and half the angle under which one sees the star. */
const half = .15, spreads = .0022;
const pageSize = 2048;
/** The whole page of the plate in her hands. */
function pageOf(writing) {
  const canvas = Object.assign(document.createElement('canvas'), { width:pageSize, height:pageSize }), pen = canvas.getContext('2d');
  pen.fillStyle = '#000'; pen.fillRect(0, 0, pageSize, pageSize);
  pen.fillStyle = pen.strokeStyle = '#fff';
  writePage(pen, pageSize, writing, true, .30);
  return Object.assign(new T.CanvasTexture(canvas), { wrapS:T.RepeatWrapping, wrapT:T.RepeatWrapping, anisotropy:4, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter });
}

const light = `
uniform sampler2D letterPage;
uniform mat4 letterPlate;    // from the hall to the plate in her hands
uniform vec3 letterStar;     // the way to the star
uniform vec3 letterMiddle;   // where the plate is
uniform vec4 letterLines;    // while lines of light glide over the two: the middle between them, and how much of the lines there is
uniform vec4 letterAcross;   // the way across these lines, and how far they have come
uniform vec2 letterPower;    // how much there is of the letters near her. The second is the concentration near the glove
float letterWave(float x) { float i=floor(x), f=x-i; f*=f*(3.-2.*f); vec2 h=fract(sin(vec2(i,i+1.)*12.9898)*43758.547); return mix(h.x,h.y,f); }
float letterPageAt(vec2 q,float blur) { return textureLod(letterPage,q/${(2*half).toFixed(3)}+.5,max(0.,log2(blur*${(pageSize/2/half).toFixed(1)}))).r; }
// A sign of light on skin and cloth is gold, and nearly white only in its middle.
vec3 letterGilt(vec3 sign_) { return sign_*mix(vec3(1.,.70,.26),vec3(1.,.90,.66),sign_*sign_*sign_); }
// The edges of plates one to four metres away: each throws a line as long as it is, a finger wide and soft, no two of one strength. They stand where they stand, and glide only as slowly as the two go through them.
float letterRow(vec2 q,float apart,float wide,float seed) {
  float n=floor(q.x/apart+.5); vec3 own=fract(sin(vec3(n,n+.37,n+.71)*vec3(12.98,78.23,37.72)+seed)*43758.547); float off=(q.x/apart-n-.55*(own.x-.5))*apart+.02*(q.y-.1)*(own.z-.5), y=q.y+.30*(own.y-.5);
  return exp(-off*off/(wide*wide))*(1.-smoothstep(.13,.17,abs(y)))*(.25+.75*own.z*own.z);
}
vec3 lettersGlide(vec3 at,float foot) {
  vec3 off=at-letterLines.xyz; float here_=letterLines.w*(1.-smoothstep(.9,1.4,length(off))); if (here_<=0.) return vec3(1.);
  vec2 q=vec2(dot(off,letterAcross.xyz)-letterAcross.w,off.y); float line=letterRow(q,.115,.0065+foot,2.1)+.55*letterRow(q+vec2(.031,.16),.173,.0100+foot,7.7)+.7*letterRow(q-vec2(.05,.21),.131,.0075+foot,4.3);
  return mix(vec3(1.),vec3(.55)+1.9*min(line,1.2)*vec3(1.,.80,.46),here_);
}
// The light of the star that has come through the plate to a place in the hall: STAYS is how much of it goes on as it was, 1 where the plate is not in the way, and SIGN how much the cut lines have gathered there. FOOT is what a pixel covers.
void letterFalls(vec3 at,float foot,out vec3 stays,out vec3 sign_) {
  stays=vec3(1.); sign_=vec3(0.); vec3 off=at-letterMiddle; float here_=letterPower.x*(1.-smoothstep(2.4,3.2,dot(off,off))); if (here_<=0.) return;
  vec3 p=(letterPlate*vec4(at,1.)).xyz, way=mat3(letterPlate)*letterStar; float away=-p.z/(abs(way.z)<.05?.05:way.z);
  // The plate itself and the gloves on it lie before its light.
  if (away<=.03) return;
  vec2 q=p.xy+way.xy*away; float blur=.0004+foot+2.*${spreads.toFixed(4)}*away, edge=${half.toFixed(3)}-max(abs(q.x),abs(q.y)), inside=smoothstep(-.6*blur,.6*blur,edge); if (inside<=0.) return;
  // Seven layers of writing scatter about half of the light, and each cut line takes its share from what lies beside it, so it has a thin dark border. Glass bends blue a little more than red, so each has a fine warm and a fine cool side, too.
  vec2 aside=vec2(.7,-.7)*(.00012+.0006*away); sign_=here_*inside*vec3(letterPageAt(q-aside,blur),letterPageAt(q,blur),letterPageAt(q+aside,blur));
  stays=mix(vec3(1.),.50*vec3(1.,.97,.90)*(.90+.20*letterWave(q.x*19.+q.y*31.))*(1.-.62*letterPageAt(q,blur*2.+.0045)),inside*here_);
}
// On white cloth, which throws back so much that our lens sees nothing but white there. So all of it is weaker than on skin, and the sign stays gold.
vec3 lettersNear(vec3 at,float foot) {
  if (letterLines.w>0.) return lettersGlide(at,foot);
  vec3 stays, sign_; letterFalls(at,foot,stays,sign_); return mix(vec3(1.),vec3(.50),(1.-smoothstep(.5,1.,stays.r)))*stays+sign_*vec3(1.80,1.02,.24)*(1.+letterPower.y);
}`;

/**
 * The same on a face that is painted on a card, for whoever has a `reliefAt(at)`: how far the skin stands before the card there, in metres. AT is the place in the portrait, WORLD that on the card, ACROSS and UP are the ways in the hall in which AT grows, for one whole card, and TOUS the way out of the card.
 * So the sign bends over the cheek, breaks off at the side of the nose, and the nose throws its shade into it.
 */
const over = `
// How free the way to the star is, FAR metres on: 0 where skin stands in it.
float letterFree(vec2 at_,vec2 goes,float stands,float climbs,float far) { return smoothstep(-.0035,.0005,stands+climbs*far-reliefAt(at_+goes*far)); }
vec3 lettersOver(vec3 world,vec2 at_,vec3 across,vec3 up,vec3 toUs,float foot) {
  float stands=reliefAt(at_), climbs=dot(letterStar,toUs); vec3 skin=world+toUs*stands; if (letterLines.w>0.) return lettersGlide(skin,foot);
  vec3 stays, sign_; letterFalls(skin,foot,stays,sign_); if (max(sign_.r,sign_.b)<.004) return stays;
  float wide=length(across), high=length(up); vec2 goes=vec2(dot(letterStar,across)/(wide*wide),dot(letterStar,up)/(high*high)), e=vec2(.008);
  // How the skin leans, over a finger's breadth, and what stands between it and the star: nose, brow, cheekbone.
  vec3 n=normalize(toUs-across/wide*(reliefAt(at_+vec2(e.x,0.))-reliefAt(at_-vec2(e.x,0.)))/(2.*e.x*wide)-up/high*(reliefAt(at_+vec2(0.,e.y))-reliefAt(at_-vec2(0.,e.y)))/(2.*e.y*high));
  float free_=letterFree(at_,goes,stands,climbs,.006)*letterFree(at_,goes,stands,climbs,.013)*letterFree(at_,goes,stands,climbs,.022)*letterFree(at_,goes,stands,climbs,.033)*letterFree(at_,goes,stands,climbs,.047)*letterFree(at_,goes,stands,climbs,.064);
  return stays+sign_*free_*smoothstep(-.02,.55,dot(n,letterStar))*vec3(4.2,3.3,1.55);
}`;

/** The light behind the sign in the dust: sheets through its height that go from the plate along the light, bright behind every line, so that one sees the way from the glass to what it falls on. */
const rayVertex = `
attribute float row; uniform mat4 plateWorld; uniform vec3 letterStar; uniform float reach; varying vec3 here,flat_; varying vec2 on;
void main(){
  vec3 across=normalize(plateWorld[0].xyz), p=(plateWorld*vec4(position.x,row,0.,1.)).xyz-letterStar*position.y*reach;
  on=vec2(position.x,position.y); vRow=row; here=p; flat_=normalize(cross(across,letterStar)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const rayFragment = `
float letterWave(float x) { float i=floor(x), f=x-i; f*=f*(3.-2.*f); vec2 h=fract(sin(vec2(i,i+1.)*12.9898)*43758.547); return mix(h.x,h.y,f); }
uniform sampler2D letterPage; uniform vec3 letterStar,rayLight; uniform float reach,time; varying vec3 here,flat_; varying vec2 on;
void main(){
  float away=on.y*reach, blur=.0012+2.*${spreads.toFixed(4)}*away; vec3 look_=normalize(here-cameraPosition);
  float digit=textureLod(letterPage,vec2(on.x,vRow)/${(2*half).toFixed(3)}+.5,log2(blur*${(pageSize/2/half).toFixed(1)})).r;
  // One looks through a sheet a longer way the flatter one looks at it. Dust sends most of the light on ahead.
  float through_=1./max(.10,abs(dot(look_,flat_))), own=.8+.4*letterWave(vRow*311.+on.x*19.), ahead=.35+.65*pow(.5+.5*dot(look_,letterStar),3.), gas=.72+.28*sin(here.x*31.+here.y*47.+time*.35)*sin(here.z*39.-here.y*23.+time*.27);
  gl_FragColor=vec4(rayLight*digit*own*through_*ahead*gas*smoothstep(0.,.02,away)*pow(max(0.,1.-on.y),1.1),1.);
}`;
function raysOf(uniforms, rows) {
  const sheet = new T.PlaneGeometry(2*half, 1, 1, 1).translate(0, .5, 0), geometry = new T.InstancedBufferGeometry();
  geometry.index = sheet.index;
  geometry.setAttribute('position', sheet.attributes.position);
  geometry.setAttribute('row', new T.InstancedBufferAttribute(new Float32Array(rows), 1));
  geometry.instanceCount = rows.length;
  const varying = 'varying float vRow;\n', material = new T.ShaderMaterial({ uniforms, vertexShader:varying+rayVertex, fragmentShader:varying+rayFragment, transparent:true, depthWrite:false, blending:T.AdditiveBlending, side:T.DoubleSide });
  return Object.assign(new T.Mesh(geometry, material), { frustumCulled:false });
}

/** What the letters do at which second: the page of her plate is there from the stroke until he sees all the others and she takes the plate to her chest, and then the lines, until the great picture. The two never meet. */
const seesThem = moments.sees+.15, pageAt = after => (after >= when.half)*(1-soft(after, seesThem-.20, seesThem)), linesAt = after => soft(after, seesThem, seesThem+1.15)*(after < when.gathers);

export async function createLetters({ scene, star, stagedAt, rest = async () => {} }) {
  const page = pageOf(herWriting);
  await rest();
  const uniforms = {
    letterPage:{ value:page }, letterPlate:{ value:new T.Matrix4() }, letterStar:{ value:star.way }, letterMiddle:{ value:new T.Vector3(0, 99, 0) }, letterLines:{ value:new T.Vector4() }, letterAcross:{ value:new T.Vector4() }, letterPower:{ value:new T.Vector2() },
  };
  const rayInputs = { letterPage:uniforms.letterPage, letterStar:uniforms.letterStar, plateWorld:{ value:new T.Matrix4() }, rayLight:{ value:new T.Color() }, reach:{ value:.46 }, time:{ value:0 } };
  const rays = raysOf(rayInputs, Array.from({ length:13 }, (_, n) => .1235-.0048*n)), root = new T.Group().add(rays);

  /** Lets letters fall on MATERIAL, any that three.js lights itself. */
  function on(material) {
    const before = material.onBeforeCompile, key = material.customProgramCacheKey.bind(material), direct = 'RE_Direct( directLight,';
    material.customProgramCacheKey = () => 'letters '+key();
    material.onBeforeCompile = (shader, renderer_) => {
      before.call(material, shader, renderer_);
      Object.assign(shader.uniforms, uniforms);
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', light+'\nvoid main() {')
        // The page comes with the light of the star, and the lines with that of the burning wall. Then our lamps are as good as out. Somebody may have put his own lights there already. Then the letters go into those.
        .replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin)
        .replaceAll(direct, `if (letterLines.w>0.||dot(directLight.direction,letterToStar)>.985) directLight.color*=letterNear; ${direct}`)
        .replace('IncidentLight directLight;', `IncidentLight directLight;
            vec3 letterAt=cameraPosition-vViewPosition*mat3(viewMatrix), letterToStar=normalize((viewMatrix*vec4(letterStar,0.)).xyz); float letterFoot=length(fwidth(vViewPosition))*.7; vec3 letterNear=lettersNear(letterAt,letterFoot);
            // The matte rubber between the pads scatters a little of
            // the focused light into the recesses of her glove.
            float rubber=1.-smoothstep(.09,.42,diffuseColor.r);
            totalEmissiveRadiance+=rubber*letterPower.y*max(letterNear-1.,0.)*.085;`);
    };
    return material;
  }
  // The two get letters, and whoever asks for them. Nothing in the hall is near enough to that plate.
  const reached = new Set();
  scene?.traverse(({ material, parent }) => { for (const one of [material ?? []].flat()) if (!reached.has(one)) { reached.add(one); one.userData.letters?.({ light, over, uniforms }); if (one.isMeshStandardMaterial && parent?.name === 'people') on(one); } });

  const { letterPlate, letterMiddle, letterLines, letterAcross, letterPower } = uniforms, front = new T.Vector3();
  /** The plate as it is held, and the way of the light behind it. */
  function throughHers(held) {
    letterPlate.value.makeBasis(held.right, held.up, front.crossVectors(held.right, held.up)).setPosition(held.middle);
    rayInputs.plateWorld.value.copy(letterPlate.value);
    letterPlate.value.invert();
    letterMiddle.value.copy(held.middle);
  }
  /** The lines lie on both, across the light, and the two drift through them. */
  function linesOver(after) {
    const [hers, his] = stagedAt(after).people.map(({ pose }) => there(pose.head.origin)), middle = hers.lerp(his, .5), across = new T.Vector3(star.way.z, 0, -star.way.x).normalize();
    letterLines.value.set(...middle.toArray(), letterLines.value.w);
    letterAcross.value.set(...across.toArray(), .035*(after-when.answers));
  }
  function live(after) {
    const gold = Math.min(1, 3*star.goldAt(after)), hers = pageAt(after)*gold, lines = linesAt(after)*gold;
    // While the page falls on her she stands in the shade of the plate, and nothing golden of the hall shall lie on her.
    if (scene) scene.environmentIntensity *= 1-.85*soft(after, when.half-.1, when.half)*(1-soft(after, when.backs+.3, when.backs+1.8));
    const intoGlove = soft(after, moments.shifts+.36, moments.inHerPalm-.22)*
      (1-soft(after, moments.moves, moments.letsGo));
    letterPower.value.set(Math.max(hers, lines), 1.35*intoGlove);
    letterLines.value.w = lines;
    rays.visible = hers > 0;
    if (hers > 0) throughHers(plateAt(after));
    if (lines > 0) linesOver(after);
    rayInputs.rayLight.value.setRGB(.060, .042, .019).multiplyScalar(hers);
    rayInputs.time.value = after;
  }
  return {
    root, on, live, light, uniforms,
    dispose() { for (const thing of [rays.geometry, rays.material, page]) thing.dispose(); },
  };
}
