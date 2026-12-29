// One of us in space: Sophia in the white suit of the library, with her face behind a clear visor. In her helmet there is air: her breath fogs the
// glass and fades, loose hair floats, and a round drop of water hangs beside her cheek.
// The suit, its folds and the way it is posed come from clip 3 (glass-suit-*.mjs). It is posed once, and floats as a whole.
//
//   const human = await createHuman({ star, hand:[x, y, z] });     HAND: where the left glove lies, in metres from the ground between her feet
//   scene.add(human.root); human.live(seconds, { crosses, fineness });     CROSSES: when the light reaches the swimmer
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { createFaces } from '../film-faces.mjs';
import { lidPosition } from '../attention.mjs';
import { lidFollow } from '../eye-motion.mjs';
import { planTurns, trailing } from '../head-turn.mjs';
import { track } from './glass-track.mjs';
import { fallenCloth } from './library/glass-suit-folds.mjs';
import { bones, sleeves } from './library/glass-suit-kinds.mjs';
import { materials, visorOf } from './library/glass-suit-materials.mjs';
import { posed, unit } from './library/glass-suit-pose.mjs';
import { kinds, numbersOfAVertex, suitedFigure } from './library/glass-suit-shape.mjs';
import { limbLength } from './library/glass-suit-surface.mjs';
import { limbOf, onSleeve, sleeveFrame, sleeveRadius } from './library/glass-suit-sleeves.mjs';
import { filmCurve } from './light-curve.mjs';
import { film, opticsSize } from './light-fineness.mjs';
import { nextPicture as breath, rests } from './light-prepare.mjs';
import { broadSun, ownStar } from './building-light.mjs';
import { masterTexture } from './assets.mjs';

const size = .97, broad = .95, degrees = Math.PI/180;
/** Her portrait shows .425 m from side to side. It was painted from 27 degrees beside the way she looks, and the middle of the head stands at this place of it. */
const portrait = { wide:.425, aside:27*degrees, middle:[.545, .625], pixels:[256, 340, 440] };

const pose = (faces, hand) => {
  const [c, s] = [Math.cos(faces), Math.sin(faces)], [x, y, z] = hand;
  // Clip 3 counts z ahead and x to the right; here z comes towards us.
  const own = [x*c + z*s, y, x*s - z*c].map(v => v/size);
  return posed({
    at:[0, 0], yaw:faces, size, broad, hips:[.02, .02, -.02], sway:.04, bow:.10, twist:-.10, tip:-.03, gaze:[faces + .05, .03, -.02],
    // Nothing carries her, so her knees are bent a little, and the feet hang.
    feet:[{ at:[-.13, -.16], turn:-.10, high:.17, heel:.75 }, { at:[.13, -.30], turn:.10, high:.26, heel:1.0 }],
    hands:[{ at:own, ahead:[-.51, .83, .36], back:[.58, .05, .82], pole:[-.55, -.8, -.2] }, { at:[.40, .98, .20], ahead:[.10, -.75, .65], back:[.85, .25, .1], pole:[.8, -.1, -.6] }],
  });
};

/** All corners of the suit where the pose puts them, turned from the axes of clip 3 into ours. */
async function geometryOf(stands) {
  // The original sleeve hung from a bent arm. Recompute its normals in the reaching pose
  // and take up some slack in the folds as the arm straightens.
  const [arm, ...others] = fallenCloth.hers, slack = .46;
  const sleeve = {
    ...arm, line:limbOf(stands, 0), size:stands.size, broad:stands.wide/stands.size,
    at:(u, v) => arm.at(u, v).map(offset => slack*offset),
    open:(u, v) => .82 + slack*(arm.open(u, v) - .82),
  };
  const making = suitedFigure([sleeve, ...others]);
  let made;
  for (let since = performance.now(); !(made = making.next()).done;) if (performance.now() - since > 5) { await breath(); since = performance.now(); }
  const { vertices, indices, coarse, ends } = made.value, n = numbersOfAVertex, count = vertices.length/n, bone = i => stands.bones.slice(12*i, 12*i + 12);
  const attributes = { position:new Float32Array(3*count), normal:new Float32Array(3*count), along:new Float32Array(3*count), local:new Float32Array(3*count), own:new Float32Array(3*count), surface:new Float32Array(4*count) };
  const frames = Array.from({ length:8 }, (_, i) => bone(i)), limbs = Array.from({ length:4 }, (_, i) => limbOf(stands, i));
  const turned = (b, v) => [0, 1, 2].map(k => b[k]*v[0] + b[3 + k]*v[1] + b[6 + k]*v[2]), put = (name, i, v) => attributes[name].set([v[0], v[1], -v[2]], 3*i);
  for (let i = 0, since = performance.now(); i < count; i++) {
    const v = vertices.subarray(n*i, n*i + n), [x, y, z, nx, ny, nz, kind, hangs, follows, open] = v;
    if (hangs >= sleeves.leftArm) {
      const leg = hangs >= sleeves.leftLeg, line = limbs[hangs - sleeves.leftArm], f = sleeveFrame(line, stands.size, x, y);
      put('position', i, onSleeve(line, stands.size, stands.wide/stands.size, leg, [x, y], v.subarray(10, 13)));
      put('normal', i, [0, 1, 2].map(k => f.along[k]*nx + f.outwards[k]*ny + f.around[k]*nz));
      put('along', i, f.along);
      attributes.local.set([x*limbLength[leg ? 'leg' : 'arm'], y, sleeveRadius(x, leg)], 3*i);
    } else {
      const one = follows > 0 ? frames[hangs].map((a, k) => a + (frames[hangs + 1][k] - a)*follows) : frames[hangs];
      put('position', i, turned(one, [x, y, z]).map((a, k) => a + one[9 + k]));
      put('normal', i, unit(turned(one, [nx, ny, nz])));
      put('along', i, unit(one.slice(3, 6)));
      attributes.local.set([x, y, z], 3*i);
    }
    attributes.own.set([nx, ny, nz], 3*i);
    attributes.surface.set([kind, hangs, follows, open], 4*i);
    if (i % 2000 === 1999 && performance.now() - since > 5) { await breath(); since = performance.now(); }
  }
  const shape = new T.BufferGeometry();
  for (const [name, values] of Object.entries(attributes)) shape.setAttribute(name, new T.BufferAttribute(values, name === 'surface' ? 4 : 3));
  // The open left hand, and no lamp. Our axes are the mirror picture of theirs, so every triangle is turned round. A small computer gets fewer of them.
  function chosen(all, fineness) {
    const [body, closed, opened] = ends.map(many => many[fineness]), kept = [];
    for (const [from, to] of [[0, body], [closed, opened]]) for (let i = from; i < to; i += 3) if (vertices[n*all[i] + 7] !== bones.lamp) kept.push(all[i], all[i + 2], all[i + 1]);
    return new T.BufferAttribute(new Uint32Array(kept), 1);
  }
  const simple = shape.clone();
  shape.setIndex(chosen(indices, 0));
  for (const name of Object.keys(attributes)) simple.setAttribute(name, shape.getAttribute(name));
  simple.setIndex(chosen(coarse, 1));
  return [simple, simple, shape];
}

/** Cloth and paint need a little unevenness: r and a are clouds, g and b how steep they are. */
async function clouds(rest) {
  const n = opticsSize(256,1024), high = new Float32Array(n*n), data = new Uint8Array(4*n*n), chance = (x, y) => { const v = Math.sin(x*127.1 + y*311.7)*43758.5453; return v - Math.floor(v); };
  const soft = t => t*t*(3 - 2*t);
  for (const [cells, much] of [[8,.45], [19,.28], [47,.17], [128,.10]]) for (let y = 0; y < n; y++) { if (y % 32 === 0) await rest(); for (let x = 0; x < n; x++) {
    const u = x/n*cells, v = y/n*cells, i = Math.floor(u), j = Math.floor(v), a = soft(u - i), b = soft(v - j), at = (p, q) => chance((i + p) % cells + cells, (j + q) % cells);
    high[y*n + x] += much*((at(0,0)*(1 - a) + at(1,0)*a)*(1 - b) + (at(0,1)*(1 - a) + at(1,1)*a)*b);
  } }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const h = high[y*n + x], dx = high[y*n + (x + 1) % n] - h, dy = high[(y + 1) % n*n + x] - h;
    const gain = 1400*n/256;
    data.set([255*h, 127.5 + gain*dx, 127.5 + gain*dy, 255*h].map(v => Math.min(255, Math.max(0, v))), 4*(y*n + x));
  }
  const map = new T.DataTexture(data, n, n);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

const numbers = [...Object.entries(kinds).map(([name, i]) => `is${name[0].toUpperCase()}${name.slice(1)}=${i}.`), `firstSleeve=${sleeves.leftArm}.`, `firstLeg=${sleeves.leftLeg}.`].join(', ');

const inHelmet = /* glsl */`
// Her face stands in the middle of the helmet, turned to us as it was painted. In the first three numbers its light, in the fourth how much it covers.
vec4 portraitAt(vec2 uv) {
  if (max(abs(uv.x - .5), abs(uv.y - .5)) > .5) return vec4(0.);
  vec4 c = texture2D(portrait, uv); return vec4(undeveloped(c.rgb), c.a*smoothstep(.10, .22, uv.y));
}
/** What one sees through the visor from PLACE along WAY, in metres. */
vec3 throughVisor(vec3 place, vec3 way, vec3 normal_, float edge) {
  vec3 to = faceFrame[2]; float t = dot(faceMiddle - place, to)/dot(way, to); vec3 p = place + way*t - faceMiddle;
  vec2 at = vec2(dot(p, faceFrame[0]), dot(p, faceFrame[1])), uv = at/${portrait.wide.toFixed(3)} + vec2(${portrait.middle.map(v => v.toFixed(3)).join(',')});
  vec4 face = portraitAt(uv);
  // The inside of the helmet: dark, with a rim of warm light on the side of the star.
  vec3 light = vec3(.006,.008,.013) + starLight*lit*vec3(.010,.006,.003)*smoothstep(-.10, .14, at.x);
  light = mix(light, face.rgb*(1.04 + .58*lit), face.a);
  // A few loose hairs that nothing pulls down.
  float hairs = 0.;
  for (int i = 0; i < 6; i++) {
    float k = float(i), run = clamp((uv.y - .60)/.30, 0., 1.), lean = (k < 3. ? -1. : 1.), x = .545 + lean*(.215 + .020*mod(k, 3.)) + lean*run*(.05 + .022*k*.4)*sin(run*3. + k*1.7 + .55*clock) + .012*sin(run*9. + k + .8*clock);
    float h = uv.x - x, span = max(.0016, .55*fwidth(h));
    float hair = smoothstep(-.0026-span, -.0026+span, h) - smoothstep(.0026-span, .0026+span, h);
    hairs += hair*smoothstep(0., .08, uv.y - .60 - .02*k)*(1.-smoothstep(.84 - .025*k, .93 - .025*k, uv.y))*.55;
  }
  light = mix(light, starLight*lit*vec3(.10,.050,.022) + vec3(.004), min(hairs, .8));
  // The drop: a little ball of water that pulls itself round. It trembles, and shows the star upside down.
  vec3 middle = faceMiddle + faceFrame[0]*(.110 + .007*sin(.7*clock)) + faceFrame[1]*(-.040 + .010*sin(.52*clock + 1.)) + to*.055;
  vec3 from = middle - place; float near_ = dot(from, way); vec3 off = from - way*near_; float radius = .010*(1. + .05*sin(clock*3.1 + atan(off.y, off.x)*2.)), r = length(off)/radius;
  float width = max(.001, .6*fwidth(r)), drop = 1.-smoothstep(1.-width, 1.+width, r);
  if (drop > 0.) {
    r = min(1., r);
    vec3 n = normalize(-off/radius - way*sqrt(max(0., 1. - r*r))), flip = -off; vec4 through = portraitAt(uv + flip.xy*9.);
    float sharp = 160./(1. + 36.*width*width);
    float star = sharp/160.*pow(max(0., dot(n, normalize(starWay*vec3(1.,1.,.2) + vec3(0.,.25,.8)))), sharp), pool = pow(max(0., dot(-n, normalize(starWay + vec3(0.,0.,-.6)))*.5 + .5), 5.);
    vec3 wet = mix(through.rgb*through.a, vec3(.010,.016,.024), .45*r*r) + starLight*lit*(vec3(1.,.72,.38)*pool*(.10 + .30*r*r) + 1.6*star) + vec3(.05,.07,.10)*pow(r, 6.);
    light = mix(light, wet, drop);
  }
  // Her breath on the glass.
  vec2 mouth = at - vec2(.034, -.074); float cloud = exp(-dot(mouth, mouth)/(.0006 + .0011*fogged)), uneven = texture2D(clouds_, at*5.).r*.6 + texture2D(clouds_, at*13.).r*.4;
  float fog = fogged*cloud*smoothstep(.20, .62, uneven + .35*cloud);
  light = mix(light, starLight*lit*vec3(.085,.062,.042) + vec3(.030,.036,.046), .30*fog);
  // The glass itself: what it mirrors, fine scratches, a coat of gold as thin as breath.
  vec3 back = reflect(way, normal_); float flat_ = pow(1. - clamp(dot(-way, normal_), 0., 1.), 4.), off_ = acos(clamp(dot(back, starWay), -1., 1.));
  light = light*(1. - .8*flat_) + starLight*lit*(.9*flat_*(1. - smoothstep(.15, .55, off_)) + .012*flat_) + starLight*lit*vec3(1.,.6,.25)*.05*smoothstep(.80, 1., edge)*smoothstep(-.05, .13, at.x);
  // Blue grazing reflection of the sky around her and the thin inner edge of the solar coating.
  float rim = smoothstep(.59, 1., edge);
  float sky = smoothstep(-.18, .72, back.y) * (1. - .72*smoothstep(-.56, .35, back.x));
  light += vec3(.043, .131, .246)*sky*(.07 + rim);
  float band = length(vec2(.014, .45*fwidth(edge)));
  light += vec3(.54, .72, .91)*sky*exp(-pow(abs(edge - .93)/band, 2.))*(.014/band)*.41;
  return light;
}`;

// The glove meets the rail as her whole body floats. Its position is measured before the scene scales her.
const touch = 1.44, humanScale = 1.08;
export const rail = { touch, humanScale, hand:[.70, (touch - .10)/humanScale, 0] };

// Zero is “They grew up in the sea”. Her eyes trace the two hands first.
// As the mirror moves she looks up through the other visor. The neck follows.
const atRail = planTurns([
  [-5.55, .77, .82, .26, .16, .10],
  [-4.95, .90, 1.15, .32, .30, .16],
  [-3.87, .95, 1.10, .32, .30, .16],
  [-3.08, 1.04, .97, .36, .26, .20],
  [-1.95, .99, 1.01, .36, .26, .20],
  [ -.69, .96, .92, .35, .24, .21],
  [ -.22, .94, -.33, .39, -.16, .36],
  [  .69, 1.01, -.40, .39, -.16, .36],
  [ 1.44, .96, -.34, .37, -.12, .48],
  [ 2.63, .91, -.29, .36, -.16, .42],
  [ 3.42, .95, -.33, .36, -.16, .42],
].map(([at, gazeX, gazeY, turn, nod, incline]) => ({ at, aim:{ gazeX, gazeY, turn, nod, incline } })));
const downAtRail = time => ({ down:atRail(time).gazeY });
const blinks = [
  { at:-3.06, closing:.086, shut:.018, opening:.16, depth:.88 },
  ...atRail.blinks.map(at => ({ at, closing:.084, shut:.025, opening:.17 })),
];
// Recognition comes after the first wave of light. The smile settles
// before the cheeks do. Columns are attention, smile and cheek lift.
const recognition = track([
  [-1.4, .04, 0, 0], [0, .60, 0, 0], [.38, 1, 0, 0], [.77, .72, .23, .04],
  [1.36, .31, .92, .72], [1.66, .22, 1, .96], [1.92, .16, .96, 1],
  [2.85, .10, .72, .79], [4.1, .05, .62, .65],
]);
const breathing = track([[0,.62], [.55,.79], [2.1,.20], [3.6,.76], [5.1,.25], [7.04,.72], [9.6,.33]]);

/** Silent reaction inside the helmet, in seconds from the cut to the rail. */
export function faceAtRail(seconds, crosses) {
  const time = seconds - crosses, look = atRail(time);
  const [attention, smile, cheeks] = recognition(time);
  const hairLag = ['turn','nod'].map(axis => trailing(t => atRail(t)[axis], time));
  return {
    ...look, clock:seconds, hairLag, breath:breathing(seconds)[0],
    blink:lidPosition(blinks, time), follow:lidFollow(downAtRail, time, look.gazeY),
    awake:.10*attention, brow:.05+.14*attention, inner:.08*attention+.15*cheeks,
    jaw:0, press:.12-.09*smile, smile:.02+.34*smile, asymmetry:.07*smile+.13*(smile-cheeks),
    squint:.09*cheeks-.04*attention, dimple:.06*cheeks,
  };
}

/** Bake the rigid suit at every detail level before preparing the animated portrait inside the visor. */
export async function bakeHuman({ faces = 145*degrees, hand = [.66, 1.30, 0] }) {
  const stands = pose(faces, hand);
  return { stands, shapes:await geometryOf(stands) };
}

export async function createHuman({ star, ...reach }) {
  const { stands, shapes } = await bakeHuman(reach);
  const engine = createFaces({ small:film.fineness === 0 });
  const rest = rests();
  await engine.prepare(['hana'], rest);
  const [sky,twill] = await Promise.all([clouds(rest),masterTexture('woven-suit')]);
  const map = new T.CanvasTexture(document.createElement('canvas'));
  map.colorSpace = T.SRGBColorSpace;
  const { frame:[right, up, ahead], origin } = stands.head, flip = ([x, y, z]) => new T.Vector3(x, y, -z), [c, s] = [Math.cos(portrait.aside), Math.sin(portrait.aside)];
  const own = {
    right:flip(ahead.map((v, i) => s*v - c*right[i])), up:flip(up), to:flip(ahead.map((v, i) => c*v + s*right[i])),
    middle:flip(origin.map((v, i) => v + size*(.128*up[i] + .012*ahead[i]))),
  };
  const uniforms = {
    clouds_:{ value:sky }, portrait:{ value:map }, owner:{ value:new T.Color(.40, .075, .035) }, clock:{ value:0 }, fogged:{ value:0 }, lit:{ value:1 },
    starWay:{ value:star.way }, starLight:{ value:new T.Color(9,6.3,3.6) }, faceFrame:{ value:new T.Matrix3() }, faceMiddle:{ value:new T.Vector3() },
  };
  // Counted among what is transparent, though it hides everything: then Three.js leaves it out of the picture that the suits of water look up.
  const material = new T.MeshStandardMaterial({ roughness:.9, metalness:0, envMapIntensity:.6, transparent:true });
  if (film.ultra) material.defines.WOVEN = 1;
  if (twill) {
    material.defines.TWILL=1;
    uniforms.twill={ value:twill };
  }
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    const across = 'vec3 vFacing, vAlong, vLocal, vOwn; varying vec4 vSurface; varying vec3 vWorld;';
    shader.vertexShader = `attribute vec3 along, local, own; attribute vec4 surface; varying ${across}\n` + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vFacing=mat3(modelViewMatrix)*normal; vAlong=mat3(modelViewMatrix)*along; vLocal=local; vOwn=own; vSurface=surface; vWorld=(modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying ${across}
        uniform sampler2D clouds_, portrait; uniform vec3 owner, starWay, starLight, faceMiddle; uniform mat3 faceFrame; uniform float clock, fogged, lit;
        #ifdef TWILL
          uniform sampler2D twill;
        #endif
        const float ${numbers};
        vec4 kind; vec3 local; const vec3 place = vec3(0.,9.,0.); float onGlass = 0., visorEdge = 9.;
        ${materials}
        ${visorOf}
        ${filmCurve.replaceAll('developed', 'developed_').replaceAll('undeveloped_', 'undeveloped')}
        ${inHelmet}`)
      .replace('#include <normal_fragment_maps>', `
        kind = vSurface; kind.x = floor(kind.x + .5); kind.y = floor(kind.y + .5); local = vLocal;
        vec3 smooth_ = normalize(vFacing), up_ = normalize(vAlong), round_ = normalize(cross(smooth_, up_)), side_ = normalize(vOwn);
        bool sleeve = kind.y >= firstSleeve; vec2 cloth_ = sleeve ? vec2(local.y*(kind.y >= firstLeg ? .0831 : .0609), local.x) : abs(side_.y) > .8 ? local.xz : abs(side_.z) > .55 ? local.xy : local.zy;
        vec2 skin_ = sleeve ? vec2(local.y/6.28319, 2.3*local.x) : 2.3*cloth_;
        vec4 grime = texture2D(clouds_, skin_ + kind.y*.17), folds = texture2D(clouds_, 1.7*skin_ + kind.y*.31), rock = texture2D(clouds_, 3.1*skin_ + kind.y*.23);
        grime.a = .10 + .28*grime.a; rock.b = smoothstep(.70, .95, rock.b)*rock.b;
        Material m = materialOf(cloth_, grime, rock);
        bool woven = kind.x == isCloth || kind.x == isGlove || kind.x == isBoot || kind.x == isStrap;
        vec2 bumps = m.slope + (folds.gb - .5)*(woven ? .55 : .06);
        #ifdef WOVEN
          // The cross thread dips under alternate warp strands. The glove
          // is ribbed more finely than the pressure suit.
          vec2 warp = cloth_*(kind.x==isGlove ? 2670. : 1740.) + folds.rr*2.3;
          float strand = 1.-smoothstep(.68,2.05,max(fwidth(warp.x),fwidth(warp.y)));
          float over = .5+.5*cos(.5*warp.x)*cos(.5*warp.y);
          #ifdef TWILL
            // An integer repeat around each sleeve avoids a seam under
            // the elbow. Gloves use a tighter weave for flexibility.
            float repeats=kind.x==isGlove ? 8. : 5.;
            vec2 seam=sleeve ? vec2(skin_.x*(kind.y>=firstLeg ? 3. : 2.),cloth_.y*repeats) : cloth_*repeats;
            vec4 yarn=texture2D(twill,seam+vec2(kind.y*.09));
          #endif
          if (woven) {
            bumps += .088*strand*vec2(over,1.-over)*sin(warp);
            m.colour *= 1.+.074*strand*mix(cos(warp.y),cos(warp.x),over);
            #ifdef TWILL
              bumps+=.53*(yarn.rg-.5);
              m.colour*=1.+.18*(yarn.b-.57);
              m.gloss=clamp(m.gloss+.092*(yarn.a-.57),0.,1.);
            #endif
          }
        #endif
        normal = normalize(smooth_ - round_*bumps.x - up_*bumps.y);
        diffuseColor.rgb = m.colour*1.55; roughnessFactor = mix(.96, .24, clamp(m.gloss*1.5, 0., 1.));
        if (kind.x == isMetal) { metalnessFactor = .42; roughnessFactor = .43; }
        if (kind.x == isHelmet) { visorEdge = onHelmet().x; float fine_ = max(.006, fwidth(visorEdge)); onGlass = smoothstep(1. + fine_, 1. - fine_, visorEdge); diffuseColor.rgb *= mix(1., .22, smoothstep(1.12 + fine_, 1.12 - fine_, visorEdge)); }`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= kind.w; reflectedLight.indirectSpecular *= kind.w;')
      .replace('#include <opaque_fragment>', `
        vec3 toward = normalize(cameraPosition - vWorld);
        vec3 outside = normalize((vec4(smooth_, 0.)*viewMatrix).xyz);
        float velvet = pow(1. - clamp(dot(outside, toward), 0., 1.), 3.);
        // Soft edge on the cloth from the sky and the star, with no light leaking into the visor.
        outgoingLight += velvet*kind.w*(vec3(.06,.13,.24)*max(0., -outside.x) + vec3(.65,.31,.06)*max(0., outside.x)*lit);
        if (onGlass > 0.) outgoingLight = mix(outgoingLight, throughVisor(vWorld, -toward, outside, visorEdge), onGlass);
        #include <opaque_fragment>`);
  };
  ownStar(broadSun(material), { value:0 });
  const mesh = new T.Mesh(shapes[2], material), root = new T.Group();
  mesh.castShadow = mesh.receiveShadow = true;
  root.name = 'human';
  root.add(mesh);

  /** She breathes out twice while we look: the glass fogs quickly and clears slowly. */
  const fogAt = seconds => [.55, 3.6].reduce((sum, at) => { const t = seconds - at; return sum + (t > 0 ? Math.min(1, t/.55)*Math.exp(-Math.max(0, t - .55)*.95) : 0); }, 0);
  let shown;
  const turned = new T.Matrix3(), a = new T.Vector3(), b = new T.Vector3(), d = new T.Vector3();
  function live(seconds, { crosses, lit = 1, fineness = 2 }) {
    mesh.geometry = shapes[fineness];
    // Sampling the centre of the preview tick makes a seek match playback.
    const rate = [8, 15, 24][fineness], at = opticsSize(Math.round(seconds*rate)/rate, seconds);
    const side = .25 + .75*lit;
    const face = [fineness, at, crosses, lit].join();
    if (face !== shown) {
      shown = face;
      // The face renderer resizes the same square canvas in place.
      // A resolution change needs fresh GPU storage for the portrait.
      const previousWidth = map.image.width;
      map.image = engine.draw('hana', faceAtRail(at, crosses), opticsSize(portrait.pixels[fineness],1152), {
        direction:[.80, -.08], key:[5.2, 3.5, 1.9].map(v => v*side), fill:[.27, .41, .65], rim:[1.6, .85, .32].map(v => v*side), modelled:1,
        mirrors:{ at:[.34, -.05, .16, .16], look:[.6, .1, -.2, .1], colour:[1.6, 1.0, .5].map(v => v*side), world:[0, 0, 0, .15] },
      }, 1);
      if (previousWidth !== map.image.width) map.dispose();
      map.needsUpdate = true;
    }
    uniforms.clock.value = seconds;
    uniforms.fogged.value = Math.min(1, fogAt(seconds));
    uniforms.lit.value = lit;
    root.updateWorldMatrix(true, false);
    turned.setFromMatrix4(root.matrixWorld);
    uniforms.faceFrame.value.set(...[a.copy(own.right).applyMatrix3(turned), b.copy(own.up).applyMatrix3(turned), d.copy(own.to).applyMatrix3(turned)].reduce((rows, v) => rows.map((row, i) => [...row, v.getComponent(i)]), [[], [], []]).flat());
    uniforms.faceMiddle.value.copy(own.middle).applyMatrix4(root.matrixWorld);
  }
  // Pivot on the padded fingertip that bears against the rail. The
  // offset from the glove centre is in the unscaled suit's own axes.
  const pad = flip(stands.palms.slice(0, 3)).lerp(flip(stands.palms.slice(3, 6)), .44)
    .add(new T.Vector3(.0209, .1046, -.030));
  function holdOn(rail) {
    root.position.copy(pad).multiply(root.scale).applyQuaternion(root.quaternion).negate().add(rail);
  }
  return { root, live, holdOn, mesh, head:own.middle, dispose() { map.dispose(); } };
}
