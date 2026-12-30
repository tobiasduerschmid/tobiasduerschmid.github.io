// The hall of the library of glass as a real place for three.js: a round well that nobody sees the bottom of, twelve piers of bronze that open like fans and carry a vault with stars, and between them walls of glass plates. Its measures are
// those of hall-measures.mjs and its forms those of hall-forms.mjs. Metres, the middle of the clear floor is 0, and z comes towards us.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { forOthers, gold, inHall, moonSilver, netsOf, nightBlue } from './archive-hall-light.mjs';
import { castMaterials } from './archive-hall-bronze.mjs';
import { loadKit } from './archive-hall-kit.mjs';
import { archesOf, cleftVaultsOf, eyeOf, galleriesOf, hoopsOf, piersOf, tracesOf, vaultOf } from './archive-hall-plan.mjs';
import { curtainOf, curtainParts } from './archive-hall-curtain.mjs';
import { createSet } from './archive-hall-set.mjs';
import { inThree, shapesOf } from './archive-hall-shapes.mjs';
import { createVault } from './archive-hall-vault.mjs';
import { createWalls } from './archive-hall-walls.mjs';
import { hoopForms, vault } from './hall-forms.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import { createLoads } from './archive-load.mjs';
import { pagesOf } from './archive-pages.mjs';
import { comesBack } from './glass-half-hour.mjs';
import { flashes, scenes, when } from './glass-scenes.mjs';
import { bayAt, storeyAt, well, window_ } from './hall-measures.mjs';
import { bronze } from '../other-astronomers/materials.mjs';

/** So many storeys have walls and bronze of their own. Below them archive-hall-deep.mjs goes on. */
const storeys = 18;
/** The parts of the kit, see tools/hall-kit. */
const partNames = ['girder', 'rib', 'purlin', 'sleeve', 'coffer', 'hub', 'eye', 'sash', 'pier', 'collar', 'grip', 'hoop', 'moulding', 'post', 'lamp', 'cable', 'weight', 'chain', 'lantern', 'basket', 'tally', ...curtainParts];
const read = name => fetch(new URL(`../../../assets/voidbound/film/first-word-archive-${name}`, import.meta.url)).then(answer => { if (!answer.ok) throw Error(name+' answered '+answer.status); return answer.arrayBuffer(); });

/**
 * What our eyes make of the light: how much brighter the gold that goes round in the hall looks to them than it is beside the beam, how much of the blue night they see and of the moonlight, which side of the hall is the bright one, 1 or -1, and how much brighter the edges are that the lit wall gives the two in the half hour.
 */
export const ours = { gold:104, night:10.4, moon:16, side:1, edges:24 };
/**
 * How much of that gold goes round in the hall after so many seconds. From the stroke on that goes through her plate it is a fifth, so that the letters on her stand in the night, and a third when the first pages of light wander over the walls. Then, with the
 * bar of the music that opens the hall, all of it glows, until the music drops. The beam itself stays as it is.
 */
export const goesRound = after => 1-.80*soft(after, when.half-.2, when.half)+.13*soft(after, when.backs, when.backs+2)+glowsAt(after);
/** How much the whole hall glows, 0 to 1, while it is full of writing: more with each bar of the music, and it goes at once with the gold. */
const glowsAt = after => [.50, .28, .22].reduce((sum, much, n) => sum+much*soft(after, comesBack[2+n]-.05, comesBack[2+n]+.5), 0)*(1-soft(after, when.goes-.06, when.goes+.14));
/**
 * What our eyes see in the dark, after so many seconds: how much of the blue NIGHT and of the MOONLIGHT, and how far the GLIMMER of the plates has come out, all from 0 to 1. While the lamps shine beside us we see nothing of the hall. When they are
 * turned down it is black for a second, and then our eyes get used to it, until the gold blinds them. After that there is moonlight between the flashes. With the cut to the case we are over the clear floor again,
 * and the hall is only a faint blue under it.
 */
export function eyesAt(after, gold) {
  const before = 1-soft(after, when.light, when.light+flashes[0].comes), opens = soft(after, when.inTheSky, when.inTheSky+2.4), last = after >= when.home ? .25 : 1, moonlit = soft(after, when.dims-.5, when.dims+1.5);
  return { night:(before*(.010+.016*opens)+(1-before)*(1-.23*moonlit))*last, moon:(before*.009*opens+(1-before)*(1-gold)*moonlit)*last, glimmer:before*opens+(1-before)*.22*(1-gold)*moonlit*last };
}
/** Whoever is over the clear floor sees the hall only through its glass, aslant, dark and out of focus. A fifth of the pixels is enough to choose by, there. */
const throughGlass = .2;
/** The hall. The argument is the kit for all parts of the archive, see archive-set.mjs. */
export async function createHall({ renderer, rest = async () => {}, star, lamps, scene }) {
  const root = new T.Group(), nets = netsOf(await read('light.bin')), colour = () => ({ value:new T.Color(0) }), middle = -16;
  const uniforms = {
    goldNet:{ value:nets.gold.texture }, nightNet:{ value:nets.night.texture }, moonNet:{ value:nets.moon.texture }, hallNets:{ value:nets.all }, middles:{ value:new T.Vector3(nets.gold.at(middle), nets.night.at(middle), nets.moon.at(middle)) }, hallMirror:{ value:null }, pages:{ value:pagesOf(renderer) }, bays:{ value:null }, skyLight:{ value:0 }, swingClock:{ value:0 }, glimmer:{ value:0 }, glows:{ value:0 }, clears:{ value:0 }, behindHer:{ value:0 }, pixelWide:{ value:.001 },
    goldLight:colour(), starLight:colour(), starColour:colour(), nightLight:colour(), moonLight:colour(), toStar:{ value:new T.Vector3(0, 1, 0) }, patchAt:{ value:new T.Vector3() }, sideways:{ value:new T.Vector2() },
    lampAt:{ value:[0, 1].map(() => new T.Vector3()) }, lampAim:{ value:[0, 1].map(() => new T.Vector3(0, -1, 0)) }, lampLight:{ value:[0, 1].map(() => new T.Color(0)) }, lampCone:{ value:[1, 1] },
  };
  const metal = inHall(bronze({ silt:0, wear:1.1 }), uniforms), walls = createWalls(uniforms, storeys);
  root.add(walls.root);
  await rest();
  const above = createVault(uniforms, metal, storeys), metals = new T.Group();
  root.add(above.root, metals);
  await rest();
  const kit = await loadKit(partNames, { renderer, rest }), cast = await castMaterials(kit), parts = createSet(kit, { near:inHall(cast.near, uniforms, { laid:true, goldToo:.5 }), far:inHall(cast.far, uniforms, { laid:true, far:true, grows:true, goldToo:.5 }) }, uniforms);
  for (const lay of [vaultOf, eyeOf, archesOf, cleftVaultsOf, tracesOf]) { lay(parts, kit); await rest(); }
  for (const lay of [piersOf, hoopsOf, galleriesOf, curtainOf]) { lay(parts, storeys); await rest(); }
  const laid = parts.build();
  metals.add(laid.root);
  await rest();
  root.add(shadeOf(vault().tubes.filter(({ closed, path:[[x, , z]] }) => closed && Math.hypot(x, z) < 6)), ...[1, 3].map(n => shadeOf(hoopForms(false).tubes.filter(({ closed, path }) => closed && path.length > 100), storeyAt(n))));

  /** The hall as metal mirrors it, painted from its middle while nothing else is there: `split` for my own metal, with each kind of light in one colour, see mirrorsHall, and `golden` as it looks in the gold, for everything else. */
  function mirrorItself(way) {
    const painter = new T.PMREMGenerator(renderer), alone = new T.Scene(), beam = beamShape(way), home = root.parent, { goldLight, starLight, nightLight, moonLight } = uniforms;
    function paint() {
      const cube = new T.WebGLCubeRenderTarget(256, { type:T.HalfFloatType, generateMipmaps:true }), eye = new T.CubeCamera(.2, 150, cube);
      eye.position.set(0, middle, 0);
      eye.update(renderer, alone);
      const { texture } = painter.fromCubemap(cube.texture);
      cube.dispose();
      return texture;
    }
    metals.visible = false;
    alone.add(root, beam);
    set({ gold:1, way, night:0, pixels:128 });
    const golden = paint();
    for (const light of [goldLight, starLight]) light.value.setRGB(1, 0, 0);
    nightLight.value.setRGB(0, 1, 0);
    moonLight.value.setRGB(0, 0, 1);
    beam.material.color.setRGB(beam.material.color.r, 0, 0);
    const split = paint();
    metals.visible = true;
    alone.remove(root);
    home?.add(root);
    beam.geometry.dispose();
    beam.material.dispose();
    painter.dispose();
    return { split, golden };
  }
  /** GOLD is how strong the light of the star is that goes round, SHINES that which falls in, WAY the way to it, NIGHT how much of the blue night is there, MOON how much moonlight. PIXELS is how many a metre has at a distance of one metre. */
  function set({ gold:strength, shines = strength, way, night, moon = 0, pixels }) {
    uniforms.moonLight.value.copy(moonSilver).multiplyScalar(moon);
    uniforms.goldLight.value.copy(gold).multiplyScalar(strength);
    uniforms.nightLight.value.copy(nightBlue).multiplyScalar(night);
    uniforms.starLight.value.copy(gold).multiplyScalar(shines);
    uniforms.toStar.value.copy(way);
    uniforms.patchAt.value.copy(way).multiplyScalar(-well.radius/Math.hypot(way.x, way.z));
    // To the right of the way that the light comes from.
    uniforms.sideways.value.set(-way.z, way.x).normalize().multiplyScalar(ours.side);
    above.uniforms.pixels.value = pixels;
    uniforms.pixelWide.value = 1/pixels;
  }
  const loads = createLoads(uniforms);
  root.add(loads.root);
  const { split, golden } = mirrorItself(new T.Vector3(.65, .707, .276).normalize()), size_ = new T.Vector2(), seen = new T.Matrix4(), frustum = new T.Frustum();
  uniforms.hallMirror.value = split;
  // Whoever is in the hall mirrors it, too, but without what our eyes add to the hall. Before the light they are dark.
  scene.environment = golden;
  function live(after, frame, camera) {
    const gold = star.goldAt(after), strength = ours.gold*goesRound(after)*star.light.intensity;
    const { night, moon, glimmer } = eyesAt(after, gold);
    uniforms.glimmer.value = glimmer;
    // The first points come up with her dark adaptation. Once our eyes
    // have seen the vault they stay visible through the pulses of gold.
    const reveal = soft(after, when.inTheSky+.4, when.full);
    const lifted = soft(after, when.faces, when.crosses)*(1-soft(after, when.goes, when.goes+1.4));
    uniforms.skyLight.value = (.21*glimmer + reveal*(.73+.14*gold+.37*lifted))*(after < when.home ? 1 : .12);
    uniforms.swingClock.value = after;
    uniforms.glows.value = glowsAt(after);
    uniforms.behindHer.value = soft(after, when.half-.05, when.half+.15)*(1-soft(after, when.spreads, when.spreads+1.2));
    // When the gold has gone for the last time, the sky over the crater stands in the window, see archive-crater.mjs.
    uniforms.clears.value = soft(after, when.goes, when.goes+2);
    set({ gold:strength, shines:ours.gold*star.light.intensity, way:star.way, night:ours.night*night, moon:ours.moon*moon, pixels:renderer.getDrawingBufferSize(size_).y/2/Math.tan(camera.fov*Math.PI/360) });
    scene.environmentIntensity = strength*forOthers;
    uniforms.starColour.value.copy(star.light.color).multiplyScalar(star.light.intensity);
    lamps.forEach(({ light }, n) => {
      uniforms.lampAt.value[n].copy(light.position);
      uniforms.lampAim.value[n].copy(light.target.position).sub(light.position).normalize();
      uniforms.lampLight.value[n].copy(light.color).multiplyScalar(light.intensity);
      uniforms.lampCone.value[n] = Math.cos(light.angle);
    });
    loads.live(after);
    // While they pass us in the half hour, the lit wall behind them draws a bright edge round them.
    star.bounce.intensity *= 1+ours.edges*soft(after, comesBack[1]-.3, comesBack[1])*(1-soft(after, when.goes-.3, when.goes+1));
    frustum.setFromProjectionMatrix(seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    laid.live(camera.position, frustum, (camera.position.y > 0 ? throughGlass : 1)/uniforms.pixelWide.value);
  }
  // Nothing in the hall ever moves.
  root.updateMatrixWorld(true);
  root.traverse(thing => { if (!thing.parent || thing.parent !== loads.root) thing.matrixAutoUpdate = false; });
  // For whoever sets another camera after the stage has set its own.
  root.userData.again = live;
  return {
    root, live,
    dispose() {
      walls.dispose();
      above.dispose();
      loads.dispose();
      laid.dispose();
      kit.dispose();
      golden.dispose();
      split.dispose();
      root.traverse(({ geometry }) => geometry?.dispose());
    },
  };
}
/** What throws a shadow into the shaft of light, and is not seen itself: a coarse copy of these TUBES at a HEIGHT. */
function shadeOf(tubes, height = 0) {
  const shade = new T.Mesh(shapesOf({ tubes }, { coarse:true, every:4 }).bronze, new T.MeshBasicMaterial({ colorWrite:false, depthWrite:false }));
  shade.position.y = height;
  return Object.assign(shade, { name:'shade', castShadow:true });
}
/** The shaft of light in the gas, as a body that shines, for whatever mirrors it. */
function beamShape(toStar) {
  const { half } = window_, long = 30, corners = [[-half, -half], [half, -half], [half, half], [-half, half]].flatMap(([x, z]) => [[x, 0, z], [x-toStar.x*long, -toStar.y*long, z-toStar.z*long]]), shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(corners.flat(), 3));
  shape.setIndex([0, 1, 2, 3].flatMap(i => { const [a, b, c, d] = [2*i, 2*i+1, (2*i+2)%8, (2*i+3)%8]; return [a, b, c, c, b, d]; }));
  return new T.Mesh(shape, new T.MeshBasicMaterial({ color:gold.clone().multiplyScalar(.012), side:T.DoubleSide, transparent:true, blending:T.AdditiveBlending, depthWrite:false }));
}
/** The middle of a bay on the wall, for whoever wants to look there. */
export const onWall = (bay, height) => inThree([well.radius*Math.cos(bayAt(bay)), height, well.radius*Math.sin(bayAt(bay))]);
