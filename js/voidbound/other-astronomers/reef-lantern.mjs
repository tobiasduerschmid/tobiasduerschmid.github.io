// The lantern as one sees it from the city: the model of the observatory, inside and outside, in the light of the sea by day and of its own lamps by night.
import { fileRoot } from './file-root.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { picture } from './assets.mjs';
import { shaftBronze } from './detector-dive.mjs';
import { lanternShapes, pieces } from './lantern-model.mjs';
import { lighterForms } from './model-detail.mjs';
import { bronze, nacre } from './materials.mjs';
import { inShelf } from './reef-archive.mjs';
import { orrery, graduations, porcelain } from './orrery.mjs';
import { keepsakes } from './reef-keepsakes.mjs';
import { inGlass, reflectedView } from './recording-mirror.mjs';
import { patched } from './reef-surface.mjs';
import { film, opticsSize } from './light-fineness.mjs';
import { engrave } from './surface-detail.mjs';

const golden = 'vec3(1.,.60,.26)';

/** Adds the light of the lamps that Blender has followed through the room, on every surface that has a place in the picture of it. */
function lamplit(material, map, most, lamps, strength) {
  return patched(material, 'lamplit ' + strength, {
    uniforms:{ lampPicture:{ value:map }, lampMost:{ value:most }, lamps },
    declare:'varying vec2 lampAt;\n', vertexDeclare:'attribute vec2 uv1;\n', vertex:{ begin_vertex:'lampAt=uv1;' },
    fragmentDeclare:'uniform sampler2D lampPicture;uniform float lampMost,lamps;\n',
    fragment:{ lights_fragment_begin:`{ float l=texture2D(lampPicture,lampAt).r; irradiance+=${golden}*l*l*lampMost*lamps*${strength.toFixed(2)}; }` },
  });
}

// On the outside the same map as in the rotunda registers to the bronze
// relief. Red marks old skin, green oxidation, and blue the exposed cuts.
// Blender also marks the polish and growth of each individual casting.
const seaBronze = /* glsl */`
  if (council>.5) {
    vec3 grain=texture2D(castTone,vNormalMapUv).rgb;
    vec3 wide=texture2D(castTone,vNormalMapUv*.219+.37).rgb;
    float height=abs(castingAt.y), radius=length(castingAt.xz);
    float crown=smoothstep(4.08,4.48,height);
    float flange=(1.-smoothstep(.09,.19,abs(height-3.95)))*smoothstep(6.65,7.08,radius);
    // Deposits collect beside the twenty-four standing seams. The raised
    // rib itself is scoured bright, down to the foot of the roof.
    float section=atan(castingAt.x,castingAt.z)*3.81971863;
    float seam=abs(fract(section+.5)-.5)*radius*.26179939;
    float pixel=length(fwidth(castingAt));
    float scored=crown*smoothstep(.27,.33,castWear.y)*(1.-smoothstep(.41,.47,castWear.y));
    float pitch=clamp(radius*.2,.22,1.);
    float raised=scored*smoothstep(.35,.39,castWear.y);
    ${film.ultra ? '' : `
    // In single-sample playback a narrow rib can flash in and out. Spread
    // the reflected light across its footprint on the adjacent roof.
    float foot=max(.0001,fwidth(section)*radius*.26179939);
    float sampled=.07*pitch/foot;
    float gleam=(1.-smoothstep(0.,.061*pitch+.76*foot,seam))*min(1.,sampled);
    raised=mix(scored*gleam,raised,smoothstep(.35,1.48,sampled));
    `}
    float sheltered=exp(-12.*abs(seam-.075*pitch))*scored;
    // Gold along the rolled edges of the 26 cm uprights and the central
    // roses takes the oblique light of the shell behind the metal.
    float upright=(1.-smoothstep(3.64,3.78,height))*smoothstep(.42,.49,castWear.y);
    float rib=abs(fract(.5*section)-.5)*radius*.52359878;
    float lip=upright*(1.-smoothstep(.006,.015+.32*pixel,abs(rib-.114)));
    float rose=castWear.x*(1.-smoothstep(.32,.39,height));
    float old=smoothstep(.17,.92,.65*grain.r+.53*wide.r+.21*sheltered);
    float rubbed=clamp(castWear.x+raised*.84+.62*grain.b+.73*lip-.30*old,0.,1.);
    float oxide=clamp((.78*grain.g+.68*wide.g)*(.69+castWear.y)+.30*sheltered-rubbed,0.,1.);
    vec3 alloy=mix(vec3(.32,.18,.073),vec3(.084,.049,.027),old);
    alloy=mix(alloy,vec3(.65,.37,.126),rubbed);
    diffuseColor.rgb=mix(alloy,vec3(.047,.143,.115)*(.76+.77*grain.b),oxide);
    metalnessFactor=mix(.85+.13*rubbed,.15,oxide);
    roughnessFactor=mix(clamp(.36+.17*old+.23*oxide-.14*rubbed,.23,.84),.43,.72*flange);
    ${engrave(`
    // Hammer marks too wide for the engraved grain perturb the sky itself.
    vec3 casts=castingAt*5.8;
    float hammer=mineral(casts)+.27*mineral(casts*2.71);
    normal=raisedBy(normal,-vViewPosition,.0058*hammer,seenAt(casts)*(1.-.45*flange));
    `)}
    // Broad sky light on the sea side, a warm bank of windows on the
    // opposite shore. Rough oxide scatters both without a sharp glint.
    vec3 eye=normalize(cameraPosition-vWet);
    vec3 facing=inverseTransformDirection(normal,viewMatrix);
    vec3 ray=reflect(-eye,facing);
    float grazing=max(0.,1.-abs(dot(facing,eye)));
    float polish=1.-roughnessFactor;
    vec3 shore=vec3(.12,.21,.33)*(.38+.62*smoothstep(-.65,.75,facing.y));
    // The long-range lights on the two balconies also stand in for their
    // broad banks of windows. Reuse their positions and colour in view space.
    #if NUM_POINT_LIGHTS > 0
      vec3 viewRay=reflect(-normalize(vViewPosition),normal);
      for (int source=0;source<NUM_POINT_LIGHTS;source++) {
        if (pointLights[source].distance>20.) {
          vec3 bank=pointLights[source].position+vViewPosition;
          float lobe=pow(max(0.,dot(viewRay,normalize(bank))),4.+15.*polish);
          shore+=pointLights[source].color*(.36*lobe/(dot(bank,bank)+256.));
        }
      }
    #endif
    float high=pow(max(0.,dot(ray,normalize(vec3(-.27,.84,.47)))),8.+28.*polish);
    shore+=vec3(.27,.37,.48)*high;
    vec3 reflectance=mix(diffuseColor.rgb,vec3(.60,.63,.68),pow(grazing,4.));
    totalEmissiveRadiance+=crown*shore*reflectance*(.53+1.67*polish*polish);
    totalEmissiveRadiance+=vec3(.98,.66,.18)*(.76*lip+1.32*rose)*(.62+.39*grain.r-.48*oxide);
  }`;

// At the gathering an extra lamp shines through the spread wings. Each
// translucent panel is a fan of nacre around the bronze rose at its centre.
// Its twelve lobes follow the spokes, with a half-bay 7*pi/12 metres wide.
const honey = /* glsl */`
  if (council>.5) {
    vec2 rose=vec2(bay,paneAt.y*.545674);
    float radius=length(rose), angle=atan(rose.y,rose.x);
    float fibre=stuffWhat.b-.5, cloud=stuffWide-.5;
    float age=sin(7.*atan(paneAt.x,paneAt.z)+.41*paneAt.y);
    float lobes=.5+.5*cos(12.*angle+.76*sin(6.*angle+radius*4.)+2.2*fibre+.63*cloud+.37*age);
    float petal=exp(-3.*(radius-.38)*(radius-.38))*(lobes-.5);
    float ring=1.-smoothstep(.004,.018+fwidth(radius),abs(radius-.226));
    float fringe=smoothstep(.60,1.02,max(abs(bay),abs(shellUV.y)));
    float heat=clamp(.78-.39*lip-.40*fringe+.33*petal+.51*cloud+.27*core+.09*age,0.,1.);
    vec3 amberGlass=mix(vec3(.158,.012,.002),vec3(.57,.206,.013),heat);
    float grain=.027*contour+.21*vein+.85*fibre;
    // The thick seat under each upright shades a little of the nacre.
    float seat=1.-smoothstep(.04,.21,1.-abs(bay));
    float edge=1.-smoothstep(.015,.22,1.-abs(shellUV.y));
    amberGlass*=exp(-vec3(.29,.63,.84)*(seat+edge));
    ${engrave(`
    // Small accumulations of pearl deepen the amber between growth lines.
    float fold=mineral(paneAt*3.9);
    float lamella=lineAt(113.*ridges+fold*3.4+fibre*3.);
    grain+=.24*(fold-.5)+.066*lamella+.16*(mineral(paneAt*17.)-.5)*seenAt(paneAt*17.);
    `)}
    gl_FragColor.rgb*=amberGlass*(1.+grain);
    gl_FragColor.rgb+=vec3(2.,1.16,.095)*(ring+.24*gilded+.66*max(0.,petal));
  }`;

/** Panes of nacre on the side of the city: the whole room glows through them, brighter where a lamp hangs near. */
function glowing(material, map, most, lamps, close, council) {
  return patched(material, 'glowing', {
    uniforms:{ lampPicture:{ value:map }, lampMost:{ value:most }, lamps, close, council },
    declare:'varying vec2 lampAt;varying vec3 paneAt;\n', vertexDeclare:'attribute vec2 uv1;\n', vertex:{ begin_vertex:'lampAt=uv1;paneAt=position;' },
    fragmentDeclare:'uniform sampler2D lampPicture;uniform float lampMost,lamps,close,council;\n',
    fragment:{ emissivemap_fragment:`
      float l=texture2D(lampPicture,lampAt).r, height=exp(-.05*(paneAt.y+1.)*(paneAt.y+1.));
      // Amber through the distant shell, soft ivory when the camera reaches the window.
      float path=distance(vWet,cameraPosition)*water.here;
      vec3 amber=mix(vec3(1.,.33,.05),vec3(1.,.54,.15),height);
      // The thicker outer lip of the shell absorbs more blue than its centre.
      float rim=smoothstep(.6,3.75,abs(paneAt.y+.42));
      amber*=mix(vec3(1.), mix(vec3(1.23,.81,.55),vec3(.92,.48,.23),rim),1.-smoothstep(11.,19.,path));
      amber*=mix(vec3(1.),vec3(3.25,1.19,.69),smoothstep(18.,54.,path));
      // Ridges in the nacre run around the twelve rose centres. The thick
      // copper-coloured margins admit less light than the translucent core.
      float bay=2.*fract(atan(paneAt.x,paneAt.z)*1.9098593+.5)-1.;
      vec2 shellUV=vec2(bay,paneAt.y/3.68);
      float radial=length(shellUV);
      float lip=smoothstep(.44,1.24,radial+.055*(stuffWide-.5));
      float ridges=radial+.022*sin(12.*radial)+.016*(stuffWide-.5);
      float contour=sin(ridges*37.);
      float vein=exp(-abs(contour)*8.)*(1.-smoothstep(.014,.064,fwidth(ridges)));
      float gilded=1.-smoothstep(.004,.016,abs(radial-.924));
      float core=exp(-3.2*dot(shellUV-.09,shellUV-.09));
      vec3 colour=mix(vec3(.98,.76,.69),vec3(.35,.12,.09),lip);
      colour+=vec3(.49,.43,.27)*core+vec3(.43,.24,.08)*(vein*.56+gilded);
      colour*=1.+.37*(stuffWide-.5)+.033*contour;
      ${engrave(`
      // Fine growth lines interrupt the red margins. Their thickness varies
      // continuously with the radius of this particular rose.
      float secondary=lineAt(374.*ridges+.81*sin(radial*47.));
      colour*=1.+secondary*(.031+.041*lip)*vec3(.62,.92,1.2);`)}
      // In the wide daylight view the shell still has thickness. Less
      // blue reaches the eye through a long path under each bronze rib.
      float translucency=close;
      ${engrave(`
      float afternoon=(1.-council)*(1.-close);
      float growth=mineral(paneAt*1.24+.65*stuffWide);
      float petal=.5+.5*lineAt(12.*atan(shellUV.y,shellUV.x)+1.5*growth+.8*radial);
      float bank=.42*lip+.28*rim+.19*(1.-petal)+.16*growth;
      amber*=exp(-vec3(.24,.81,1.09)*bank*afternoon);
      translucency+=.51*afternoon;
      `)}
      amber*=mix(vec3(1.),colour,translucency);
      diffuseColor.rgb*=mix(vec3(1.),colour*.72,close);
      totalEmissiveRadiance+=amber*(.34+.60*height+l*l*lampMost*.45)*lamps*exp((water.clear-lampTakes())*path);`,
      // The blue veil in front of a bright pane is washed out by the glow.
      opaque_fragment:honey, fog_fragment:'if(council>.5) gl_FragColor.b*=.33;' },
  });
}

/** Swimmers outside the lantern are much nearer the pane than the operator.
 *  Look back at them from the other side, using their actual skin, joints
 *  and movements. The keeper inside is already seen through the glass. */
export function visitorsAtGlass(renderer, { child, astronomer, little }) {
  const { target, draw } = reflectedView(renderer);
  const world = new T.Scene(), eye = new T.PerspectiveCamera(40,1,.03,60);
  const facing = new T.Vector3(), centre = new T.Vector3(), pane = new T.Vector3(-7,0,0);
  const uniforms = {
    visitors:{ value:target.texture }, toVisitors:{ value:new T.Matrix4() },
    visitorPlane:{ value:new T.Vector4() }, visitorLight:{ value:0 },
  };
  const glow = new T.DirectionalLight(0xffcb80,2.2);
  glow.position.set(5,1,3);
  world.add(glow, new T.HemisphereLight(0x8fceff,0x184679,1.2));
  // Clones share the original animated materials. Keep their body mesh
  // in sync when the player changes geometry detail during a shot.
  const cast = [child,astronomer,little].map(({ root, mesh }) => {
    const copy = root.clone();
    world.add(copy);
    return { root, copy, mesh, body:copy.children[root.children.indexOf(mesh)] };
  });
  function update(camera,axis,backing,visible) {
    uniforms.visitorLight.value = 0;
    if (!renderer || !visible || !(child.root.visible || astronomer.root.visible)) return;
    centre.copy(child.root.visible ? child.root.position : astronomer.root.position);
    const proximity = 1-T.MathUtils.smoothstep(centre.length(),13,17);
    if (proximity<=0) return;
    for (const { root, copy, mesh, body } of cast) {
      copy.visible = root.visible;
      copy.position.copy(root.position);
      copy.quaternion.copy(root.quaternion);
      copy.scale.copy(root.scale);
      body.geometry = mesh.geometry;
    }
    // Mirror the viewpoint about the tangent at the occupied bay. The
    // fragment shader adds the variable curvature of the shell itself.
    facing.copy(axis).normalize();
    const distance = camera.position.dot(facing)-T.MathUtils.lerp(7,pane.dot(facing),backing);
    eye.position.copy(camera.position).addScaledVector(facing,-2*distance);
    eye.lookAt(centre);
    eye.updateMatrixWorld();
    eye.fov = T.MathUtils.radToDeg(2*Math.atan(3.8/Math.max(.5,eye.position.distanceTo(centre))));
    eye.updateProjectionMatrix();
    uniforms.toVisitors.value.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
    facing.subVectors(centre,eye.position).normalize();
    uniforms.visitorPlane.value.set(facing.x,facing.y,facing.z,-centre.dot(facing));
    uniforms.visitorLight.value = visible*proximity;
    draw(world,eye);
  }
  return { uniforms, update, dispose() { target.dispose(); } };
}

const nearby = `
  uniform sampler2D visitors;
  uniform mat4 toVisitors;
  uniform vec4 visitorPlane;
  uniform float visitorLight;
  vec4 visitorReturn(vec3 at, vec3 ray) {
    if (visitorLight<=0.) return vec4(0.);
    float cosine=dot(ray,visitorPlane.xyz);
    float travel=-dot(vec4(at,1.),visitorPlane)/max(.001,cosine);
    vec4 p=toVisitors*vec4(at+ray*travel,1.);
    vec2 uv=.5*p.xy/max(.01,p.w);
    float edge=1.-smoothstep(.40,.50,max(abs(uv.x),abs(uv.y)));
    return texture2D(visitors,uv+.5,.55)*edge*visitorLight*smoothstep(0.,.25,travel)*smoothstep(0.,.15,cosine);
  }
  vec4 reflectedSwimmers(vec3 eye, vec3 m, float scatter, float illumination) {
    vec4 image=reflectionOfOperator(paneAt,m,scatter);
    image*=illumination;
    image.rgb*=vec3(1.13,1.36,1.48);
    vec4 local=visitorReturn(paneAt,reflect(-eye,m));
    return image*(1.-local.a)+local;
  }
`;

/** The silvered bay faces the approach. The next bay, thirty degrees
 *  around the tower, has a much fainter polished lining. */
function clear(mirror) {
  const glass=new T.MeshStandardMaterial({ color:0x0a1614, roughness:.08, metalness:0, transparent:true, opacity:.10, depthWrite:false, side:T.DoubleSide });
  if (!mirror) return glass;
  return patched(glass, 'silvered window', {
    uniforms:mirror, declare:'varying vec3 paneAt;\n', vertex:{begin_vertex:'paneAt=position;'},
    fragmentDeclare:inGlass+nearby,
    fragment:{ opaque_fragment:`
      if (gl_FrontFacing) {
        vec3 eye=normalize(cameraPosition-paneAt);
        vec3 outer=inverseTransformDirection(normal,viewMatrix);
        float bay=step(paneAt.x,-6.5)*(1.-smoothstep(1.72,1.84,abs(paneAt.z)));
        // The lacquer is shallowly dished, with its own optical axis.
        vec3 m=bay>0. ? normalize(vec3(-1.,-.033-.018*paneAt.y,.39-.015*paneAt.z)) : outer;
        // The operator swims out of the pool of light as the brass rib
        // approaches. Let the reflection fade without dimming the room.
        float sunlit=smoothstep(1.74,4.48,cameraPosition.z);
        float illumination=mix(1.,mix(.14,1.,sunlit),bay);
        vec4 image=reflectedSwimmers(eye,m,mix(.008,.00055,bay),illumination);
        float cosine=dot(eye,outer);
        float f=wetReflection(cosine,1.5,.32*bay);
        // The four lobes of the outer shell each bend the light. A single
        // smooth inner sheet returns a softer, continuous second image.
        vec2 radial=normalize(paneAt.xz);
        float adjacent=smoothstep(.966,.969,dot(radial,vec2(-.8660254,-.5)));
        if (adjacent>0. && bay==0.) {
          vec3 lining=normalize(vec3(-1.,-.045+.022*paneAt.y,-.24+.06*(paneAt.z+3.5)));
          float total=wetReflection(cosine,1.5,.035*adjacent);
          float share=(total-f)/total;
          image=mix(image,reflectedSwimmers(eye,lining,.00145,1.),share);
          m=normalize(mix(m,lining,share));
          f=total;
        }
        vec3 sea=vec3(0.);
        #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
          sea=getIBLRadiance(normalize(vViewPosition),mat3(viewMatrix)*m,.13);
        #endif
        vec3 light=sea*(1.-image.a)+image.rgb;
        // Normal alpha blending: combine the faint green absorption with
        // the reflected light once. The view through the pane stays continuous.
        float opacity=gl_FragColor.a+(1.-gl_FragColor.a)*f;
        gl_FragColor=vec4((gl_FragColor.rgb*gl_FragColor.a*(1.-f)+light*f)/opacity,opacity);
      }` },
  });
}

/** A copy of SHAPE without the triangles whose first corner GONE(x, y, z) names. The room of the night watch uses the same shapes, so they stay as they are. */
function without(shape, gone) {
  const own = new T.BufferGeometry(), { array } = shape.index, at = shape.attributes.position, kept = new array.constructor(array.length), grades = [];
  let many = 0;
  for (let i = 0; i < array.length; i += 3) {
    while (shape.userData.grades[grades.length] <= i) grades.push(many);
    if (!gone(at.getX(array[i]), at.getY(array[i]), at.getZ(array[i]))) for (let k = 0; k < 3; k++) kept[many++] = array[i+k];
  }
  while (grades.length < 3) grades.push(many);
  own.setIndex(new T.BufferAttribute(kept.slice(0, many), 1));
  for (const [name, attribute] of Object.entries(shape.attributes)) own.setAttribute(name, attribute);
  own.userData = { ...shape.userData, grades };
  return own;
}

/** The bays at which children look in have nothing but glass between two ribs: no truss and no rose. BAYS in degrees from -x towards -z. */
const inBays = bays => (x, y, z) => Math.hypot(x,z) > 5.8 && Math.abs(y) < 3.7 && bays.some(bay => Math.abs(Math.atan2(-z,-x)*180/Math.PI-bay) < 13.9);

/** A child's drawing, as they draw: points of light in a small plate of glass. A swimmer with three spots, and above it the instrument with its star. */
function drawing(scene) {
  const holder = new T.Group(), dots = [], angle = 39.2*Math.PI/180, radius = 7.32;
  const line = (from, to, many) => { for (let i = 0; i < many; i++) { const q = i/(many-1); dots.push([from[0]+(to[0]-from[0])*q, from[1]+(to[1]-from[1])*q, 1]); } };
  // A child's hand is not quite steady, so the lines are not quite straight.
  line([.06,-.02],[-.10,-.07],7); line([-.10,-.07],[.045,-.085],6); line([.06,-.02],[.115,-.105],5); line([.115,-.105],[.045,-.085],4); line([.045,-.085],[.015,-.145],4);
  dots.push([-.035,-.055,2], [-.052,-.069,2], [-.028,-.072,2]);
  for (const [r, many] of [[.030,9],[.058,15]]) for (let i = 0; i < many; i++) { const a = i/many*6.28; dots.push([-.045+r*Math.cos(a)*(1+.05*Math.sin(3*a)), .085+r*.55*Math.sin(a), .8]); }
  dots.push([-.045,.085,3.2]);
  const bead = new T.InstancedMesh(new T.IcosahedronGeometry(.0028, opticsSize(1,4)), new T.MeshBasicMaterial({ color:new T.Color(6.6,4.2,1.5) }), dots.length), place = new T.Matrix4();
  dots.forEach(([x,y,size], i) => bead.setMatrixAt(i, place.makeScale(size,size,size).setPosition(x, y, .012)));
  const plate = new T.Mesh(new T.BoxGeometry(.32,.36,.016), new T.MeshStandardMaterial({ color:0x073955, roughness:.31, metalness:.25, emissive:0x012339, emissiveIntensity:.54 }));
  const edge = new T.MeshStandardMaterial({ color:0xca9a61, roughness:.26, metalness:.7, emissive:0x965421, emissiveIntensity:.41 }), cord = new T.MeshStandardMaterial({ color:0x8e5829, roughness:.43, emissive:0x3d2006 });
  const bar = (w, h, x, y, material) => { const mesh = new T.Mesh(new T.BoxGeometry(w, h, .017), material); mesh.position.set(x, y, 0); holder.add(mesh); };
  bar(.324,.005,0,.18,edge); bar(.324,.005,0,-.18,edge); bar(.005,.36,.16,0,edge); bar(.005,.36,-.16,0,edge);
  // The little chart hangs from a shell pin set into the curved pane.
  const loop = new T.CatmullRomCurve3([[-.105,.18],[-.072,.26],[0,.37],[.072,.26],[.105,.18]]
    .map(([x,y]) => new T.Vector3(x,y,0)));
  const hook = new T.Mesh(new T.TubeGeometry(loop,opticsSize(28,96),.0035,opticsSize(6,18)),cord);
  const pin = new T.Mesh(new T.CylinderGeometry(.013,.032,.235,opticsSize(16,48)),edge);
  pin.rotation.x = Math.PI/2;
  pin.position.set(0,.37,-.106);
  const head = new T.Mesh(new T.IcosahedronGeometry(.021,2),new T.MeshStandardMaterial({
    color:0xedbe6a, emissive:0x98532b, roughness:.27, metalness:.65,
  }));
  head.position.set(0,.37,.011);
  holder.add(hook,pin,head);
  // Brass corner pins echo the brass wire on the little enamel swimmers.
  const rivet = new T.SphereGeometry(.008,opticsSize(12,32),opticsSize(8,20));
  for (const u of [-.15,.15]) for (const v of [-.17,.17]) {
    const pin = new T.Mesh(rivet,head.material);
    pin.position.set(u,v,.009);
    holder.add(pin);
    if (film.ultra) {
      const collar=new T.Mesh(new T.TorusGeometry(.0082,.0017,12,32),edge);
      collar.position.set(u,v,.009);
      holder.add(collar);
    }
  }
  // Years later: soft growth along its lower edge and up one side, but the drawing has been kept clean.
  const growth = new T.InstancedMesh(new T.IcosahedronGeometry(.011, 1), new T.MeshStandardMaterial({ color:0x4a4a26, roughness:1 }), 90), turned = new T.Object3D();
  for (let i = 0; i < 90; i++) {
    const q = (i*.618)%1, below = i < 58, lot = n => { const v = Math.sin(i*n)*437.58; return v-Math.floor(v); };
    turned.position.set(below ? -.16+.32*q : .155+.012*lot(3.1), below ? -.178-.012*lot(5.3) : -.17+.26*q*q, .012*(lot(7.7)-.5));
    turned.scale.set(.5+lot(2.3), .6+1.8*lot(9.1)*(below ? 1 : .6), .8);
    turned.updateMatrix();
    growth.setMatrixAt(i, turned.matrix);
  }
  holder.add(plate, bead, growth);
  holder.scale.setScalar(1.35);
  holder.position.set(-radius*Math.cos(angle), .1, -radius*Math.sin(angle));
  holder.rotation.y = Math.PI*1.5-angle;
  scene.add(holder);
  return Object.assign(old => { growth.visible = old; }, { at:holder.position });
}

/** Where the ocean planet sits on the hoop that carries it: the middle of all that is enamelled like a sea (inlay.y in the shader of the orrery). */
function planetOn(holders) {
  const at = new T.Vector3(), corner = new T.Vector3();
  for (const holder of holders) {
    const { position, mask } = holder.children[0].geometry.attributes;
    let many = 0;
    at.set(0, 0, 0);
    for (let i = 0; i < mask.count; i++) if (Math.abs(mask.getW(i) - .66) < .06) { at.add(corner.fromBufferAttribute(position, i)); many++; }
    if (many) return { holder, at:at.divideScalar(many) };
  }
  throw Error('The orrery has lost its ocean planet.');
}

/** Light that leaves the room between the ribs and stands in the water outside, in long soft shapes that widen and fade. */
function beams(scene, lamps) {
  const shells = 5, made = [], material = new T.ShaderMaterial({
    uniforms:{ lamps }, transparent:true, depthWrite:false, side:T.DoubleSide, blending:T.AdditiveBlending,
    vertexShader:'varying vec3 at,facing;varying float far;void main(){at=position;facing=normalize(vec3(position.x,0.,position.z));vec4 v=modelViewMatrix*vec4(position,1.);far=length(v.xyz);gl_Position=projectionMatrix*v;}',
    fragmentShader:`varying vec3 at,facing;varying float far;uniform float lamps;
      void main(){
        float r=length(at.xz),a=atan(at.z,at.x)/6.2831853*12.,soft=.10+.035*(r-7.);
        float between=abs(fract(a)-.5);                        // 0 at a rib, .5 in the middle of a pane
        float shade=smoothstep(.02,soft+.14,.5-between);
        float high=abs(at.y)/(3.9*r/7.2), tall=1.-smoothstep(.62,1.,high);
        vec3 v=normalize(cameraPosition-at);
        float front=abs(dot(facing,v));
        float light=shade*tall*exp(-(r-7.)*.30)*front*smoothstep(.4,2.5,far);
        // From below one would look along them and see curtains.
        light*=smoothstep(-4.6,-1.5,cameraPosition.y);
        gl_FragColor=vec4(vec3(1.,.50,.17)*light*.033*lamps,1.);
      }`,
  });
  for (let i = 0; i < shells; i++) {
    const r = 7.8*1.17**i, mesh = new T.Mesh(new T.CylinderGeometry(r, r, 9*r/7.2, 72, 1, true), material);
    mesh.renderOrder = 950;
    scene.add(mesh);
    made.push(mesh);
  }
  // Each layer costs as much as the whole lantern, so small computers do without them.
  return shown => { for (const mesh of made) mesh.visible = shown; };
}

/** The rope of glass fibres that brings the light of the stars down from the surface. A faint light runs in it, seen only when it is dark. */
function starlit(seconds) {
  return patched(new T.MeshStandardMaterial({ color:0x9fc4d8, roughness:.12, metalness:0 }), 'star rope', {
    uniforms:{ clock:seconds }, declare:'varying float ropeAt;\n', vertex:{ begin_vertex:'ropeAt=position.y*.9+position.x*2.;' }, fragmentDeclare:'uniform float clock;\n',
    fragment:{ emissivemap_fragment:'totalEmissiveRadiance+=vec3(.45,.68,1.)*(.05+.35*pow(clamp(.5+.5*sin(ropeAt*1.7+clock*1.3),0.,1.),12.));' },
  });
}

// The outline of the caps, as tools/models/lantern.py has it: radius and height. The lower cap is its mirror image and ends sooner.
const outline = [[9.06,4.12],[8.2,4.55],[7,5],[5.6,5.62],[4.3,6.42],[3.2,7.4],[2.3,8.7],[1.55,10.4],[1,12.5],[.6,15],[.32,18],[.13,21],[.02,23.6]];
/** Caps, ribs and arches as one sees them from far away. */
function plainHouse(material) {
  const house = new T.Group(), rim = [[6.7,3.9],[8.98,4]];
  // When the detailed house is visible the caps draw only into the shadow
  // map. Their silhouette must not depend on which shot was opened first.
  function cap(points) {
    const surface = new T.LatheGeometry(points.map(([r,y]) => new T.Vector2(r,y)), opticsSize(48,96));
    surface.userData.master = film.ultra;
    return surface;
  }
  house.add(new T.Mesh(cap([...rim, ...outline]), material));
  house.add(new T.Mesh(cap([...rim, ...outline.slice(0,7)].map(([r,y]) => [r,-y]).reverse()), material));
  // Build one bay facing +z. Its rose and crossing arches stand halfway between two ribs.
  const bays = 12, step = 2*Math.PI/bays, turn = new T.Matrix4();
  function roundHouse(shape, offset = 0) {
    const mesh = new T.InstancedMesh(shape, material, bays);
    for (let k = 0; k < bays; k++) mesh.setMatrixAt(k, turn.makeRotationY(k*step+offset));
    house.add(mesh);
  }
  roundHouse(new T.BoxGeometry(.24,8,.34).translate(0,0,7.05), step/2);
  roundHouse(new T.CylinderGeometry(.46, .46, .3, 14).rotateX(Math.PI/2).translate(0,0,7.1));
  for (const hand of [-1,1]) {
    const arch = new T.CatmullRomCurve3(Array.from({ length:7 }, (_, i) => {
      const q = i/6*1.45, a = hand*(-step/2+step*.82*(1-Math.cos(q))/(1-Math.cos(1.45)));
      return new T.Vector3(Math.sin(a)*7.12, -3.9+7.6*Math.sin(q)/Math.sin(1.45), Math.cos(a)*7.12);
    }));
    roundHouse(new T.TubeGeometry(arch, 10, .06, 3));
  }
  // Its caps throw the shadow of the lantern, also when the rich one is drawn in its place.
  for (const mesh of house.children) mesh.userData.throwsShadow = false;
  for (const mesh of house.children.slice(0, 2)) {
    mesh.userData.throwsShadow = true;
    mesh.onBeforeShadow = () => mesh.geometry.setDrawRange(0, Infinity);
    mesh.onAfterShadow = () => mesh.geometry.setDrawRange(0, house.userData.shown ? Infinity : 0);
  }
  /** Draws it, or only its shadow. */
  house.userData.show = shown => {
    house.userData.shown = shown;
    house.children.forEach((mesh, i) => { if (i < 2) mesh.geometry.setDrawRange(0, shown ? Infinity : 0); else mesh.visible = shown; });
  };
  return house;
}

// A second view of this building stands out on the harbour reef. Use
// the casting's own axis for the radial inlay even when the whole house
// is rotated and translated. Keep lighting and eye rays in world space.
function bronzeTrim(metal, council, tone, moved=false) {
  // The flange catches the same warmer light as the panels beneath it.
  patched(metal, moved ? 'harbour bronze' : 'evening bronze', {
    uniforms:{ council, castTone:{ value:tone } },
    declare:'varying vec2 castWear;\n'+(moved ? 'varying vec3 castingAt;\n' : ''),
    vertexDeclare:'attribute vec4 mask;\n',
    vertex:{ begin_vertex:'castWear=mask.xy;'+(moved ? ' castingAt=position;' : '') },
    fragmentDeclare:'uniform float council;uniform sampler2D castTone;\n'+(moved ? '' : '#define castingAt vWet\n'),
    fragment:{ normal_fragment_maps:seaBronze, opaque_fragment:`
      if (council>.5) {
        float height=abs(castingAt.y), radius=length(castingAt.xz);
        float nearPane=smoothstep(5.,6.55,radius)*(1.-smoothstep(4.2,5.7,height));
        float grazing=1.-abs(dot(normal,normalize(vViewPosition)));
        vec3 glint=vec3(.38,.121,.012)*grazing*grazing;
        gl_FragColor.rgb=mix(gl_FragColor.rgb,gl_FragColor.rgb*vec3(.89,.45,.125)+glint,nearPane);
        ${engrave(`
        // In the flat of each cap the same interlocking arches as on the
        // glass are chased into the bronze between a pair of turned lines.
        float band=radius-8.1;
        float weave=.39*cos(36.*atan(castingAt.x,castingAt.z));
        float cut=min(abs(abs(band)-.60),abs(abs(band)-abs(weave)));
        float pixel=max(.012,fwidth(band)+fwidth(weave));
        float stroke=(1.-smoothstep(.018,.021+pixel,cut))*(1.-smoothstep(.047,.14,pixel));
        float bead=1.-smoothstep(.009,.022+pixel,abs(cut-.055));
        float flange=(1.-smoothstep(.09,.16,abs(height-3.95)));
        gl_FragColor.rgb*=1.+flange*(bead*vec3(.26,.19,.084)-.52*stroke);
        `)}
      }` },
  });
}

function sealBays(root, plain) {
  // At eye level the gap between the ends of the panes and the caps
  // exposes slivers of the room. A turned bronze collar seals each joint.
  const lip = [[6.61,3.68],[6.67,3.75],[6.72,3.78],[6.73,3.81],[6.75,3.84],[6.77,3.89]];
  const collars = new T.InstancedMesh(new T.LatheGeometry(lip.map(([r,y]) => new T.Vector2(r,y)),144),plain,2);
  collars.setMatrixAt(1,new T.Matrix4().makeRotationX(Math.PI));
  collars.userData.throwsShadow = false;
  root.add(collars);
  return collars;
}

/** The harbour looks across the old telescope cables towards the five
 * luminous bays. Use the same bronze, relief and baked lamp as the council.
 * Keep a private draw range so a cut back to the room can show every rib. */
export async function distantLantern(rest) {
  const [{ outside }, map, { most }, relief, tone] = await Promise.all([
    lanternShapes(rest), picture('lantern-glow'),
    fetch(fileRoot + 'textures/lantern-glow.json').then(answer => answer.json()),
    picture('lantern-metal-relief', { repeat:1/1.6 }), picture('lantern-metal-tone', { repeat:1/1.6 }),
  ]);
  const house = new T.Group(), lamps = { value:1.4 };
  const metal = lamplit(bronze({ normalMap:relief }), map, most[0], lamps, 1);
  const council = { value:1 };
  bronzeTrim(metal,council,tone,true);
  const shell = glowing(nacre({ side:T.DoubleSide, scale:4 }), map, most[0], lamps, { value:.3 }, council);
  const plain = bronze({ normalMap:relief });
  for (const part of ['caps', 'ribs', 'rails', 'panes-nacre', 'cables']) {
    const source = outside[part], shape = new T.BufferGeometry();
    for (const [name, data] of Object.entries(source.attributes)) shape.setAttribute(name, data);
    shape.setIndex(source.index);
    shape.setDrawRange(0, source.userData.grades[0]);
    const material = part === 'panes-nacre' ? shell : source.attributes.uv1 ? metal : plain;
    house.add(new T.Mesh(shape, material));
  }
  sealBays(house, plain);
  return house;
}

export async function reefLantern(scene, rest, mirror, format) {
  const [{ outside, inside }, map, { most }, tone, relief] = await Promise.all([lanternShapes(rest), picture('lantern-glow'),
    fetch((fileRoot + 'textures/lantern-glow.json')).then(answer => answer.json()), picture('lantern-metal-tone', { repeat:1/1.6 }),
    picture('lantern-metal-relief', { repeat:1/1.6 })]);
  const close = { value:0 }, council = { value:0 };
  const ribs = without(outside.ribs, inBays([0,30,60])), seconds = { value:0 }, graded = [], room = [], lamps = { value:1 }, root = new T.Group(), instrument = new T.Group(), hoops = [], { rings } = outside.about;
  scene.add(root);
  instrument.position.set(...rings.at);
  root.add(instrument);
  const metal = lamplit(bronze({ normalMap:relief }), map, most[0], lamps, 1), plain = bronze({ normalMap:relief }), shell = glowing(nacre({ side:T.DoubleSide, scale:4 }), map, most[0], lamps, close, council);
  const collars = sealBays(root, plain);
  bronzeTrim(metal,council,tone);
  const plates = lamplit(new T.MeshStandardMaterial({ color:0x055274, roughness:.29, side:T.DoubleSide }), map, most[0], lamps, 1), dark = new T.MeshStandardMaterial({ color:0x05080a, roughness:.3 });
  // A frosted edge and two thin inlays on each night's set of glass records.
  // The engravings follow the actual width of the plates and soften at distance.
  patched(plates, 'night records', {
    declare:'varying vec4 record;\n', vertexDeclare:'attribute vec4 mask;\n',
    vertex:{ begin_vertex:'record=vec4(uv,mask.xy);' },
    fragment:{ emissivemap_fragment:`
      float shade=record.w, h=record.x, w=max(.003,fwidth(h));
      float stripes=1.-smoothstep(.006,.006+w,min(abs(h-.074),abs(h-.112)));
      float line=1.-smoothstep(.006,.006+w,abs(h-.72-.054*shade));
      float trim=(stripes+.65*line)*max(0.,1.-w*15.);
      float comb=.5+.5*cos(58.*record.y+shade*11.);
      float mark=pow(clamp(comb,0.,1.),7.)*smoothstep(.12,.2,h)*(1.-smoothstep(.24,.29,h));
      vec3 ink=vec3(.43,.19,.025)*(trim+.6*mark);
      ${engrave(`
      // Tiny tally marks in the interval between the two copper rules.
      float ticks=record.y*117.+shade*13.;
      float tooth=smoothstep(.36,.47,abs(fract(ticks)-.5))*(1.-smoothstep(.13,.52,fwidth(ticks)));
      ink+=vec3(.13,.22,.24)*tooth*(1.-smoothstep(.007,.011,abs(h-.093)));
      `)}
      diffuseColor.rgb*=mix(vec3(.22,.47,.72),vec3(.77,1.18,1.4),shade);
      totalEmissiveRadiance+=lamps*(ink+vec3(.002,.047,.095)*record.z*(.24+shade));` },
  });
  // Mark the model's ocean planet with the same enamel as the little swimmers.
  const dial = patched(bronze({ normalMap:relief }), 'orrery', {
    declare:'varying vec2 inlay;varying vec3 toStar;\n', vertexDeclare:'attribute vec4 mask;\n',
    vertex:{ begin_vertex:'inlay=mask.zw;toStar=mat3(modelViewMatrix)*(-position);' },
    fragment:{ emissivemap_fragment:`
      vec3 tint=mix(vec3(.76,.17,.027),vec3(.015,.58,.72),1.-smoothstep(.03,.3,abs(inlay.y-.66)));
      ${engrave(graduations)}
      ${engrave(porcelain)}
      float daySide=smoothstep(-.31,.82,dot(normal,toStar/max(length(toStar),.001)));
      totalEmissiveRadiance+=(.094+1.04*daySide)*tint*step(.16,inlay.y)+vec3(4.,1.36,.18)*inlay.x;` },
  });
  const globes = new T.MeshBasicMaterial({ color:0xffffff });
  const skins = { 'panes-nacre':shell, 'panes-clear':clear(mirror), plates, sky:dark, globes, slits:globes, rope:starlit(seconds) };
  // The lit metal is still in view as we tip under the cap. Blend the shaft
  // lighting over the same visible surfaces before switching sets.
  const reflections = new T.Group(), deepMetal = shaftBronze();
  Object.assign(deepMetal, { transparent:true, depthWrite:false, depthFunc:T.EqualDepth });
  scene.add(reflections);
  const rich = [], sectors = [], view = new T.Frustum(), sight = new T.Matrix4();
  const cuts = { ribs:6, caps:4 };
  for (const [name, whole] of [...Object.entries({ ...outside, ribs, stem:without(outside.stem, (x, y) => y < -24.9) }), ...Object.entries({
    ...inside, racks:without(inside.racks,inShelf),
    plates:without(inside.plates,(x,y,z)=>inShelf(x,y,z,true)),
  })]) {
    // The cables belong to the way down, which detector-dive.mjs draws.
    if (name === 'about' || name === 'cables') continue;
    if (cuts[name]) await rest();
    const parts = cuts[name] && !format.capture ? pieces(whole, cuts[name], name === 'caps') : [whole];
    for (const shape of parts) add(name, shape);
  }
  function add(name, shape) {
    const ring = /^rings-\d/.test(name), mesh = new T.Mesh(shape, skins[name] ?? (shape.attributes.uv1 ? metal : plain));
    mesh.name = name;
    graded.push(shape);
    if (['ribs','caps','rails'].includes(name)) rich.push(mesh);
    if (cuts[name] && !format.capture) sectors.push(mesh);
    // The shadow comes from the plain house.
    mesh.userData.throwsShadow = name === 'stem';
    // From the city one sees only the nacre, not what stands behind it.
    if (ring || name in inside || name === 'rings-stand') room.push(mesh);
    if (ring) {
      mesh.material = dial;
      const holder = new T.Group();
      instrument.add(holder);
      hoops.push(holder);
      holder.add(mesh);
    } else root.add(mesh);
    // The wall of the trench rises on this side, and there the stem finds its hold. The plates below its feet would hang free, so they are left out.
    if (name === 'stem') mesh.rotation.y = -Math.PI/2;
    if (name === 'stem' || name === 'caps') {
      const reflection = new T.Mesh(shape, deepMetal);
      reflection.name = name;
      reflection.rotation.copy(mesh.rotation);
      reflection.renderOrder = -1;
      reflections.add(reflection);
      if (cuts[name] && !format.capture) sectors.push(reflection);
    }
  }
  const turn = orrery(instrument, hoops, rings.turnOn);
  const solids = root.children.filter(mesh => /^(ribs|caps|great-ring|floor|ceiling|stone|racks|rails|lines)$/.test(mesh.name));
  const reduced = lighterForms([...solids,...reflections.children.filter(mesh => mesh.name === 'caps')],format,.33,.001);
  // What the lamps throw on whoever hangs before the panes, and on the rock below.
  const hung = [[-3.9,1.1,-2,95], [2.2,1,2,90], [0,-6.2,1.5,14]].map(([x,y,z,strength]) => {
    const lamp = new T.PointLight(new T.Color(1,.60,.26), strength, 0, 2);
    lamp.position.set(x,y,z);
    scene.add(lamp);
    return { lamp, strength };
  });
  const plainOne = plainHouse(plain);
  scene.add(plainOne);
  // A cool shaft grazes the swimmers through the opening between the bronze ribs.
  const reflected = new T.SpotLight(new T.Color(.29,.78,1), 0, 11, .43, .52, 2);
  reflected.position.set(-7.55, 4.25, -8.8);
  reflected.target.position.set(-6.7, .68, -3.87);
  scene.add(reflected, reflected.target);
  // A fixed gap between the roofs catches the outer wing. The child
  // swims across this pool and out of it before reaching the window.
  const rim = new T.SpotLight(new T.Color(.25,.66,1),0,21,1.22,.76,2);
  rim.position.set(-16,4.1,7);
  rim.target.position.set(-11.7,-2.2,6.5);
  scene.add(rim,rim.target);
  const ornaments = new T.Group(), tend = keepsakes(ornaments,relief,format);
  room.push(ornaments);
  root.add(ornaments);
  const years = drawing(scene);
  const spill = { value:1 }, shine = beams(scene, spill);
  const choose = await reduced;
  let grade;
  // What one looks at from the pane: the star of the orrery, its ocean planet, and the child's chart.
  const lampAt = instrument.position.clone(), chartAt = years.at, planetNow = new T.Vector3();
  const planet = planetOn(hoops);
  function planetAt(time) {
    turn(time);
    planet.holder.updateMatrix();
    return planetNow.copy(planet.at).applyMatrix4(planet.holder.matrix).add(lampAt);
  }
  return {
    things:time => ({ lamp:lampAt, chart:chartAt, planet:planetAt(time) }),
    /** GLOW: how brightly the lamps burn, 1 in the evening. */
    update({ time, glow = 1, atPane = 0, approach = 0, old = false, crowd = false, fineness = 2, camera, way, dive = 0 }) {
      council.value = Number(crowd);
      collars.visible = crowd;
      reflections.visible = dive > 0;
      deepMetal.opacity = dive;
      // Use the same roof and instrument for the whole approach.
      const simple = way.every(point => point.length() > 44);
      const far = camera.position.length(), level = simple ? 0 : fineness;
      choose(fineness);
      instrument.visible = far < 26;
      for (const mesh of room) mesh.visible = instrument.visible;
      spill.value = glow*(1-.80*atPane);
      shine(fineness === 2 && far < 40 && camera.position.y > -4.6);
      plainOne.userData.show(simple);
      for (const mesh of rich) mesh.visible = !simple;
      // All these parts are fixed in world coordinates. Their thin boxes give
      // a much tighter test than a sphere enclosing an entire brass arch.
      view.setFromProjectionMatrix(sight.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const mesh of sectors) {
        const shown = mesh.parent === reflections ? dive > 0 : mesh.visible;
        mesh.visible = shown && view.intersectsBox(mesh.geometry.boundingBox);
      }
      years(old);
      close.value = Math.max(atPane,approach);
      rim.intensity = 730*approach;
      rim.visible = approach > 0;
      tend(time,glow*(1-dive),old,close.value,level);
      seconds.value = time;
      if (level !== grade) for (const shape of graded) shape.setDrawRange(0, shape.userData.grades[level]);
      grade = level;
      lamps.value = glow;
      globes.color.setRGB(9,5,1.9).multiplyScalar(glow);
      for (const { lamp, strength } of hung) lamp.intensity = strength*glow*(1-dive);
      // Years later the lamp that hangs below the lantern hangs beside the pane, so that one knows the three spots again.
      const { lamp } = hung[2];
      lamp.position.set(...(old ? [-10.2,2.3,-6] : [0,-6.2,1.5]));
      if (old) lamp.intensity = 26;
      lamp.userData.noHaze = old;
      reflected.visible = atPane > 0;
      reflected.color.setRGB(.13,.67,1);
      reflected.intensity = (old ? 215 : 236)*atPane;
      turn(time);
    },
  };
}
