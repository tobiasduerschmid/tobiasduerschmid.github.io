// The lantern: the observatory of the builders, and the room in it. Seen from here the great glass stands at z=-3.4 and the opening to the trench at z=+7,
// so the lantern of the city, whose glass looks at the city on +z, is turned by half a circle.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { picture } from './assets.mjs';
import { wetGlass } from './glass-optics.mjs';
import { inRoom, roomLight } from './lantern-light.mjs';
import { lanternShapes, pieces } from './lantern-model.mjs';
import { orrery, graduations } from './orrery.mjs';
import { barred, shafts } from './lantern-shafts.mjs';
import { bronze, nacre, rock } from './materials.mjs';
import { engrave, finishFor } from './surface-detail.mjs';

export const glassAt = -3.4, glassRadius = 4.5, bowl = .30, thick = .12;
/** Front of the great glass at a distance R from its middle. */
export const front = (x, y) => glassAt + bowl*(x*x + y*y)/(glassRadius*glassRadius);

const old = `
  vec3 t=texture2D(tone,vNormalMapUv).rgb, wide=texture2D(tone,vNormalMapUv*.19+.37).rgb;
  float skin=smoothstep(.15,.95,t.r*.55+wide.r*.65), rub=vMask.x, grown=vMask.y;
  // Edges are rubbed bare. An edge is a surface that turns quickly within a centimetre.
  float pixel=length(fwidth(vPlace)), turns=length(fwidth(normalize(vFacing)))/max(pixel,1e-5);
  float edge=smoothstep(60.,220.,turns)*(1.-smoothstep(.002,.008,pixel));
  float bare=clamp(rub*1.25-skin*.42+edge*(.75-.4*skin)+t.b*.30-.18,0.,1.);
  float rust=clamp((t.g*.6+wide.g*.7)*(.35+1.3*grown)-bare,0.,1.);
  vec3 metal=mix(mix(vec3(.105,.064,.036),vec3(.20,.115,.055),1.-skin),vec3(.66,.40,.17),bare);
  diffuseColor.rgb=mix(metal,vec3(.085,.135,.110)*(.6+.8*t.b),rust*.8);
  metalnessFactor=mix(mix(.62,.98,bare),.05,rust);
  roughnessFactor=clamp(mix(.56+.16*skin,.24+.10*t.r,bare)+rust*.3-t.b*.06,.18,1.);
  totalEmissiveRadiance+=vMask.z*sources[0]*5.;
  if (vMask.w>.1) {
    // The little planets of the instrument: grey moons, the burnt one, their own green world, the ringed one.
    float kind=vMask.w, band=.5+.5*sin(vPlace.y*190.+t.r*3.);
    diffuseColor.rgb=kind<.28?vec3(.30,.29,.27):kind<.5?vec3(.42,.20,.09):kind<.8?mix(vec3(.05,.34,.24),vec3(.55,.66,.56),smoothstep(.45,.75,wide.r)):mix(vec3(.62,.48,.29),vec3(.42,.30,.17),band);
    metalnessFactor=0.; roughnessFactor=.25;
  }`;

const shell = `
  vec3 t=texture2D(tone,vNormalMapUv).rgb, wide=texture2D(tone,vNormalMapUv*.31+.21).rgb;
  float turned=1.-abs(dot(normalize(vNormal),normalize(vViewPosition)));
  vec3 bow=.5+.5*cos(6.2831853*(turned*1.3+wide.b*.8+t.g*.12+vec3(0.,.31,.62)));
  diffuseColor.rgb=mix(vec3(.60,.53,.44),vec3(.50,.45,.39),wide.b*.7)*(.72+.42*t.r)*(1.-.28*t.g)*mix(vec3(1.),.70+.60*bow,.13);
  roughnessFactor=.30+.22*t.g+.1*wide.b;
  // At night a little of the blue sea shines through the shell from outside, most of it from above.
  totalEmissiveRadiance+=sources[2]*.115*(.35+.65*smoothstep(-4.,4.,vPlace.y))*(.45+.9*t.r)*(1.-.35*t.g);`;

const plate = `
  float edge=vMask.x, own=vMask.y;
  diffuseColor.rgb=vec3(.010,.028,.052); roughnessFactor=.10; metalnessFactor=0.;
  // Light that runs inside a plate comes out where the plate ends.
  float runs=pow(own,2.5)*1.2+.10;
  totalEmissiveRadiance+=edge*runs*(carried(vec3(.030,.55,0.))+sources[2]*.18);`;

const stone = `
  vec3 t=texture2D(tone,vNormalMapUv*2.3).rgb, wide=texture2D(tone,vNormalMapUv*.7+.3).rgb;
  diffuseColor.rgb=mix(vec3(.33,.27,.20),vec3(.17,.145,.115),wide.r*.6+t.g*.4)*(.75+.5*t.b); roughnessFactor=.62+.25*t.r; metalnessFactor=0.;`;

const night = `diffuseColor.rgb=vec3(.002,.005,.012); roughnessFactor=.34; metalnessFactor=0.; totalEmissiveRadiance+=sources[2]*.036;`;

/** Clear panes: nothing but what they mirror. */
function clear(light) {
  return new T.ShaderMaterial({
    uniforms:{ ...light.uniforms, envMap:{ value:light.mirror } }, transparent:true, depthWrite:false, side:T.DoubleSide,
    premultipliedAlpha:true,
    defines:{ CUBEUV_TEXEL_WIDTH:1/light.mirror.image.width, CUBEUV_TEXEL_HEIGHT:1/light.mirror.image.height, CUBEUV_MAX_MIP:(Math.log2(light.mirror.image.height) - 2).toFixed(1), ENVMAP_TYPE_CUBE_UV:1 },
    vertexShader:`varying vec3 at,n; varying vec2 v; void main(){vec4 p=modelMatrix*vec4(position,1.);at=p.xyz;n=mat3(modelMatrix)*normal;v=uv;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader:`uniform sampler2D envMap; uniform mat3 sources; varying vec3 at,n; varying vec2 v;
      #include <common>
      #include <cube_uv_reflection_fragment>
      ${wetGlass}
      ${finishFor()}
      void main(){
        vec3 d=normalize(at-cameraPosition), m=normalize(n); m=dot(m,d)>0.?-m:m;
        ${engrave(`
          float cut=lineAt(at.y*815.+sin(36.*at.x));
          float striae=lineAt(203.*at.y+cos(11.*at.x)+sin(14.*at.z));
          m=normalize(m+vec3(.0007*cut,.0013*striae,.00021*cut));`)}
        float f=wetReflection(dot(-d,m),1.50,0.);
        vec3 r=reflect(d,m); float b=dot(at,r), c=dot(at,at)-56.; r=at+r*(-b+sqrt(max(b*b-c,.01)));
        vec3 l=sources*textureCubeUV(envMap,r,.12).rgb;
        float g=dot(l,vec3(.3,.6,.1));
        l=mix(g*vec3(.30,.85,2.),l,smoothstep(.05,.5,g));
        gl_FragColor=vec4(l*f,f);
      }`,
  });
}

const shining = (light, column, strength) => new T.ShaderMaterial({
  uniforms:{ sources:light.uniforms.sources },
  vertexShader:'varying float facing; void main(){vec4 p=modelViewMatrix*vec4(position,1.);facing=abs(dot(normalize(normalMatrix*normal),normalize(p.xyz)));gl_Position=projectionMatrix*p;}',
  fragmentShader:`uniform mat3 sources; varying float facing; void main(){gl_FragColor=vec4(sources[${column}]*${strength.toFixed(1)}*(.45+.55*facing),1.);}`,
});

export async function rotunda(scene, { renderer, rest = async () => {} } = {}) {
  const [{ outside, inside }, light, relief, tone, shellRelief, shellTone] = await Promise.all([lanternShapes(rest), roomLight(),
    picture('lantern-metal-relief', { repeat:1/1.6 }), picture('lantern-metal-tone', { repeat:1/1.6 }), picture('lantern-shell-relief', { repeat:.5 }), picture('lantern-shell', { repeat:.5 })]);
  const root = new T.Group();
  root.rotation.y = Math.PI;
  scene.add(root);
  const meshes = {};
  function add(name, shape, parent = root) {
    const mesh = meshes[name] = new T.Mesh(shape); mesh.name = name; mesh.matrixAutoUpdate = /^rings-\d|^server/.test(name); mesh.updateMatrix(); parent.add(mesh); return mesh;
  }
  const { rings } = outside.about, instrument = new T.Group(), hoops = [];
  instrument.position.set(...rings.at); root.add(instrument);
  for (const [name, shape] of Object.entries(outside)) {
    // Caps, stem and lines outside cannot be seen from the room.
    if (['about', 'caps', 'stem', 'cables', 'rope'].includes(name)) continue;
    if (/^rings-\d/.test(name)) { const holder = new T.Group(); instrument.add(holder); hoops.push(holder); add(name, shape, holder); } else add(name, shape);
  }
  for (const [name, shape] of Object.entries(inside)) if (name !== 'about' && !name.startsWith('head')) add(name, shape);
  // The large ones are cut into pieces.
  for (const [name, many] of [['ribs', 12], ['ceiling', 6], ['floor', 6], ['racks', 6]]) {
    const whole = meshes[name]; delete meshes[name]; root.remove(whole);
    pieces(whole.geometry, many).forEach((piece, i) => add(name + ' ' + i, piece));
    await rest();
  }

  await rest();
  // First the room is painted as its lamps see it, then everything gets the material that mirrors this picture.
  const disc = new T.Mesh(new T.CircleGeometry(4.2, 64)); disc.position.z = glassAt + .1; disc.updateMatrixWorld();
  root.updateMatrixWorld(true);
  const tones = { 'panes-nacre':.5, stone:.3, sky:0 }, own = { globes:[30, 0, 0], slits:[0, 3, 0] };
  const around = light.paint(renderer, [...Object.values(meshes).filter(mesh => mesh.name !== 'panes-clear').map(mesh => ({ mesh, own:own[mesh.name], tone:tones[mesh.name] ?? .2 })), { mesh:disc, own:[0, 1, 0] }]);
  scene.environment = around; scene.userData.ownMirrors = true;

  await rest();

  const metal = (more = {}) => inRoom(bronze({ normalMap:relief, normalScale:new T.Vector2(.9, .9), ...more }), light, { skin:old, uniforms:{ tone:{ value:tone } } });
  let moving;
  const kinds = {
    'panes-nacre':() => inRoom(nacre({ normalMap:shellRelief, side:T.DoubleSide, emissive:0 }), light, { skin:shell, uniforms:{ tone:{ value:shellTone } } }),
    'panes-clear':() => clear(light), plates:() => inRoom(new T.MeshStandardMaterial({ side:T.DoubleSide }), light, { skin:plate }),
    stone:() => inRoom(rock({ normalMap:relief, normalScale:new T.Vector2(1.2, 1.2) }), light, { skin:stone, uniforms:{ tone:{ value:tone } } }),
    'server-plate':() => inRoom(new T.MeshStandardMaterial({ side:T.DoubleSide }), light, { baked:false, skin:plate }), server:() => moving,
    sky:() => inRoom(new T.MeshStandardMaterial({ side:T.DoubleSide }), light, { baked:false, takes:.16, skin:night }), globes:() => shining(light, 0, 9), slits:() => shining(light, 1, 6),
  };
  const still = metal(); moving = inRoom(bronze({ normalMap:relief, normalScale:new T.Vector2(.6, .6) }), light, { baked:false, skin:old, uniforms:{ tone:{ value:tone } } });
  const scale = engrave(graduations);
  const dial = scale ? inRoom(bronze({ normalMap:relief, normalScale:new T.Vector2(.6, .6) }), light,
    { baked:false, skin:old+scale, uniforms:{ tone:{ value:tone } } }) : moving;
  for (const mesh of Object.values(meshes)) mesh.material = kinds[mesh.name]?.() ?? (/^rings-\d/.test(mesh.name) ? dial : still);
  const turn = orrery(instrument, hoops, rings.turnOn);

  // The same lamps for whatever moves in the room, and for the water round them.
  const lamps = inside.about.lamps.map(({ at, radius }) => {
    const lamp = new T.PointLight(0xffffff, 1, 0, 2); lamp.position.set(-at[0], at[1], -at[2]); lamp.userData.size = radius; lamp.userData.strength = 40*Math.PI*(.7*radius)**2; scene.add(lamp); return lamp;
  });
  const shine = new T.PointLight(0xffffff, 1, 0, 2); shine.position.set(0, 0, glassAt + .9); shine.userData.noHaze = true; scene.add(shine);

  // The lamp behind the rack on the right throws the pattern of its plates on whoever comes in. Only this one light has real shadows, and only swimmers throw them.
  const beam = new T.SpotLight(0xffa850, 0, 0, .42, .7, 2); beam.position.set(6.3, 1.2, 1.6); beam.userData.noHaze = true; beam.map = barred();
  beam.castShadow = true; beam.shadow.mapSize.set(1024, 1024); beam.shadow.camera.near = 1; beam.shadow.camera.far = 14; beam.shadow.bias = -.002; beam.shadow.normalBias = .02;
  beam.visible = false; scene.add(beam, beam.target);
  const hanging = shafts(scene), haze = new T.Color(0, 0, 0);
  hanging.show(0, haze);

  return {
    /** The lamp points at a place AT. SHARE 0 puts it out. */
    beam(share, at) { beam.intensity = 420*share; beam.visible = share > 0; if (at) beam.target.position.set(...at); },
    /** How much of the lamplight hangs in the water between the racks. */
    shafts(time, strength) { hanging.show(time, haze.setRGB(1, .56, .20).multiplyScalar(strength)); },
    root, bronze:still, mirror:inside.about.mirror, moving, light, meshes, heads:Object.fromEntries(Object.entries(inside).filter(([name]) => name.startsWith('head'))),
    /** LAMPCOLOUR and WATER are colours, GLASS is the mean light that the great glass sends into the room. NEAR: how much stronger it is for whoever is close to it, ASIDE: how far to the left most of it comes from. */
    illuminate(lampColour, glass, water, near = 1, aside = 0) {
      light.set(lampColour, glass, water);
      for (const lamp of lamps) { lamp.color.copy(lampColour); lamp.intensity = lamp.userData.strength*(lamp.position.x > 1 ? .4 : 1); }
      shine.color.copy(glass); shine.intensity = 9*near; shine.position.x = -aside;
    },
    /** 2 draws everything, 1 leaves out the smallest things, 0 the thin struts, too. Only swimmers' own light with shadows is computed, and not at 0. */
    fineness(level) {
      light.uniforms.fine.value = level > 1 ? 1 : 0; beam.castShadow = level > 0; hanging.fineness(level);
      for (const name of ['lines', 'rails']) meshes[name].visible = level > 0;
      for (const { geometry } of Object.values(meshes)) if (geometry.userData.grades) geometry.setDrawRange(0, geometry.userData.grades[level]);
    },
    turn,
    dispose() { light.dispose(); },
  };
}
