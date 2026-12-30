// Clip 5's signLights in resting skin coordinates (x, z, radius, power)
// and the six-sided frame from film-window-wear, batched by material.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { webModel } from './assets.mjs';
import { swimming } from './builder-stroke.mjs';
import { film } from './light-fineness.mjs';
import { patched } from './reef-surface.mjs';
import { createSwimmer } from './swimmer.mjs';

const signs = await webModel('builder-signs');
const maps = new Map();
const spectra = { listeners:[1,.55,.07], architects:[.56,.16,1.1], skeptics:[.055,1,.45] };

// The red and green channels carry the bright core and soft rim. The blue
// channel is the dark cup, which remains visible when a light is at rest.
const profile = [
  [0,255,84,0], [.105,168,47,0], [.19,68,24,22], [.205,132,23,38],
  [.23,5,15,240], [.29,0,13,190], [.4,0,12,0], [1,0,0,0],
];
function signMap(kind) {
  if (maps.has(kind)) return maps.get(kind);
  const half = film.best < 2 ? 512 : 1024;
  const canvas = new OffscreenCanvas(2*half, 2*half), pen = canvas.getContext('2d');
  pen.fillStyle = 'black';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.globalCompositeOperation = 'lighter';
  for (const [x,z,radius,power] of signs.about[kind]) {
    const u = (1+x)*half, v = (1+z)*half, r = radius*4.4*half;
    const lens = pen.createRadialGradient(u,v,0,u,v,r);
    for (const [at,core,rim,cup] of profile) lens.addColorStop(at, `rgb(${core*power},${rim*power},${cup})`);
    pen.fillStyle = lens;
    pen.fillRect(u-r,v-r,2*r,2*r);
  }
  const map = new T.CanvasTexture(canvas);
  map.flipY = false;
  map.anisotropy = 8;
  maps.set(kind, map);
  return map;
}

// Apply before lighting so transmitted sunlight, the wet surface and its
// reflection all see the same pattern, even as the wings turn edge-on.
const light = /* glsl */`
  vec3 cups = texture2D(signMap, vRest.xz*.5+.5).rgb*step(vSkin.x,.634)*smoothstep(.04,.33,vUp);
  cups *= 1.-.85*min(1.,1.5*LOOK_)*smoothfall(-.76,-.60,vRest.z);
  float wingSkin = step(vSkin.x,.634)*step(vFace.x,.5);
  float membrane = smoothstep(.19,.62,abs(vRest.x))*wingSkin;
  skin.colour *= 1.-cups.b*.86;
  diffuseColor.rgb = skin.colour;
  float line = cups.r*2.75+cups.g*.72;
  float pulse = 2.16*vWake.x+.24*sin(.83*vWake.x)-5.9*length(vRest.xz-vec2(0.,-.61));
  float lens = smoothstep(.075,.61,line);
  roughnessFactor = mix(roughnessFactor,.21,lens);
  skin.reflection += vec3(.011,.019,.023)*lens;
  float signal = line*(.974+.086*sin(pulse)+.026*sin(2.*pulse-.79))*mix(1.,moodGlow(vWake.x),.72);
  skin.glow += signTint*(signal+.044*membrane*membrane);
  // Keep the Listener's pleats and lit tips legible against the blue
  // reflection. The root of the ear stays the colour of the head.
  if (vFace.x > 1.5 && vFace.w > 1.) {
    float ear = smoothstep(.12,.88,vFace.y);
    skin.glow += ear*(.19*signTint + 2.2*skin.glow);
  }
  // In the daytime shot the camera sees the pigment by transmitted light.
  vec3 tint = normalize(signTint);
  vec3 pigmentLight = 1.07*skin.through.r*tint*vec3(.83,1.16,.83);
  vec3 through = mix(skin.through,mix(.21*skin.through,pigmentLight,.82),wingSkin*smoothstep(.154,.51,abs(vRest.x)));
  skin.through = mix(through,tint*1.22*(.46*through+.54*through.r),.60*membrane);
`;

function member(kind, strength, options) {
  const one = createSwimmer({ ...options, coat:false });
  const material = one.mesh.material;
  material.signMap = signMap(kind);
  patched(material, 'school sign', {
    uniforms:{ signMap:{ value:material.signMap }, signTint:{ value:new T.Vector3(...spectra[kind]).multiplyScalar(strength) } },
    fragmentDeclare:'#define SCHOOL_SIGN\nuniform sampler2D signMap; uniform vec3 signTint;\n',
    fragment:{ clearcoat_normal_fragment_maps:light },
  });
  return one;
}

/** The gold rays branch from the nape. The swimmer at the surface has no
 * separate lamp meshes, because refraction bends its body at the waterline. */
export function createListener({ seed, lamps = true }) {
  return member('listeners', 1.75, { seed, lamps, listener:1 });
}

/** Green ripples run across both wings, echoing the ridges in the sand. */
export function createSkeptic({ seed }) {
  return member('skeptics', 1.4, { seed });
}

// All fastenings are in resting body coordinates. Sample two tangents
// through the same bend as the centre so the highlights follow each turn.
const wornNormal = /* glsl */`
  vec3 across = normalize(cross(normal, abs(normal.y)<.8 ? vec3(0,1,0) : vec3(1,0,0)));
  vec3 along = cross(normal,across);
  vec3 centre = wornPoint(position);
  objectNormal = normalize(cross(wornPoint(position+.004*across)-centre,wornPoint(position+.004*along)-centre));
`;

/** A rigid collar turns with the head. A ribbon lies along the back and
 * can bend in the current before the swimmer's own stroke carries it. */
export function wear(one, geometry, material, { collar = false, current = '', shadow = false } = {}) {
  const name = collar ? 'crystal frame' : current ? 'trailing leaves' : 'seagrass knot';
  const vertexDeclare = swimming + current + `
    vec3 wornPoint(vec3 p) {
      ownTime = swim.x;
      gazeHere = faceGaze;
      faceKnown = false;
      ${collar ? 'ofHead = true; headTurns = .92;' : ''}
      return put(${current ? 'drift(p)' : 'p'});
    }
  `;
  const pose = { uniforms:one.moving, vertexDeclare };
  patched(material, name, {
    ...pose, vertex:{ beginnormal_vertex:wornNormal, begin_vertex:'transformed = centre;' },
  });
  const part = new T.Mesh(geometry, material);
  if (shadow) {
    part.customDepthMaterial = patched(new T.MeshDepthMaterial({ depthPacking:T.RGBADepthPacking }), name, {
      ...pose, vertex:{ begin_vertex:'transformed = wornPoint(position);' },
    });
  }
  part.frustumCulled = false;
  one.root.add(part);
}

/** The same unmarked Architect observes both the simulation and the two models. */
export function createArchitect() {
  const one = member('architects', 1.18, { seed:0 });
  // Keep the violet iris readable on the shadowed side of the face.
  one.mesh.material.defines.IRIS_TINT = 'vec3(1.20, .43, 2.85)';
  const materials = {
    prism:new T.MeshPhysicalMaterial({ color:0x876abe, metalness:.29, roughness:.16, clearcoat:.86, clearcoatRoughness:.088, emissive:0x6e2fb1, emissiveIntensity:.54 }),
    spark:new T.MeshStandardMaterial({ color:0xd4d1ff, roughness:.19, metalness:.32, emissive:0x6851f2, emissiveIntensity:1.9 }),
    setting:new T.MeshStandardMaterial({ color:0xf8c468, roughness:.29, metalness:.64, emissive:0xe69324, emissiveIntensity:.44 }),
  };
  for (const [name, material] of Object.entries(materials)) {
    wear(one, signs[name], material, { collar:true });
  }
  return one;
}
