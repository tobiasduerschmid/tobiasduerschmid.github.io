// The case for the plates, open beside the two on the clear floor. tools/case_model.py has built it and says what each part is for. Under its rim runs a band of light that goes on when somebody opens the lid. It shines on the foam and into the plates, and from
// below on whoever bows over them. Beside it stands her lamp on its bow, and his lies in the open lid, turned down.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { mirroredByMetal } from './archive-crater.mjs';
import { madeOf } from './archive-made.mjs';
import { readNets, readSheet, readSurfaces } from './archive-net.mjs';
import { stagedAt, there } from './archive-staging.mjs';
import { createTorch, glassAhead, lampSize } from './archive-torch.mjs';
import { caseFrame } from './glass-lift.mjs';
import { when } from './glass-scenes.mjs';

/** The stuffs, by their numbers in case_model.py. */
const looks = {
  0:{ colour:[.036, .040, .047], rough:.52, tile:'coat', lean:.10, under:1 }, 1:{ colour:[.078, .083, .090], rough:.96, tile:'foam', lean:.42, tone:.55 }, 2:{ colour:[.56, .575, .60], rough:.36, metal:1, tile:'brushed', lean:.05, tone:.18, under:.5 },
  3:{ colour:[.105, .110, .118], rough:.50, metal:.35, tile:'cast', lean:.13, under:1 }, 4:{ colour:[.62, .62, .63], rough:.27, metal:1, tile:'brushed', lean:.03, under:.3 }, 5:{ colour:[.018, .018, .019], rough:.74, tile:'coat', lean:.09 },
  6:{ colour:[.42, .085, .022], rough:.48, tile:'coat', lean:.04 }, 7:{ colour:[.70, .66, .60], rough:.5, tile:'coat', lean:.03 }, 8:{ colour:[1, 1, 1], rough:.46, tile:'coat', lean:.05 }, 9:{ colour:[.36, .016, .010], rough:.34, metal:.2, tile:'coat', lean:.03, under:1 },
};
/** The light of the band: a warm white, as people like it beside a blue night. */
export const bandColour = new T.Color(1, .80, .58).multiplyScalar(.54);
/**
 * What the band throws on the case itself, worked out for each place: four lines of light under the lip of the rim, .178 high. Each counts from its nearest point. The band looks inwards, so what lies behind it gets nothing.
 */
const bandLight = `
  vec3 fromLine(vec3 at,vec3 way,vec3 a,vec3 b,vec3 looks) { vec3 ab=b-a, l=a+ab*clamp(dot(at-a,ab)/dot(ab,ab),0.,1.)-at; float d=max(length(l),.004); l/=d; return shining*max(dot(way,l),0.)*smoothstep(-.10,.55,-dot(l,looks))*min(.30,.10*length(ab))/d*.020; }
  vec3 moreLight(vec3 at,vec3 way) {
    const float x=.2170, z=.1710, y=.1785; vec3 a=vec3(-x,y,z), b=vec3(x,y,z), c=vec3(x,y,-z), d=vec3(-x,y,-z);
    // The glass floor reflects some of the warm light back up onto
    // the front wall, including the strip below the latches.
    float bounce=smoothstep(.153,.173,at.z)*max(way.z,0.)*(1.-smoothstep(.09,.21,at.y));
    return shining*.12*bounce+fromLine(at,way,a,b,vec3(0.,-.25,-.97))+fromLine(at,way,b,c,vec3(-.97,-.25,0.))+fromLine(at,way,c,d,vec3(0.,-.25,.97))+fromLine(at,way,d,a,vec3(.97,-.25,0.));
  }`;

/** Hers stands on the ground and his lies in the lid, both where the staging has them. */
function createBothLamps(renderer) {
  const [hers, his] = [0, 1].map(() => createTorch({ renderer })), [standing, lying] = stagedAt(when.there).lamps, aim = there(lying.aim), side = new T.Vector3(0, 1, 0).cross(aim).normalize();
  hers.stands(there(standing.at), there(standing.aim));
  hers.shines(26*standing.power);
  his.lies(new T.Matrix4().makeBasis(side, new T.Vector3().crossVectors(aim, side), aim).scale(new T.Vector3().setScalar(lampSize)).setPosition(there(lying.at).addScaledVector(aim, -glassAhead)));
  his.shines(26*lying.power);
  return [hers, his];
}
/**
 * The case as { root, ready, shines(much), dispose }. It is there at once and empty; `ready` is done when it has been loaded. With a RENDERER its pictures go to the graphics card then, and not only when one sees it for the first time.
 */
export function createPaddedCase({ renderer } = {}) {
  const root = new T.Group(), shining = bandColour.clone(), lamps = createBothLamps(renderer), mine = [...lamps];
  root.add(...lamps.map(lamp => lamp.root));
  async function load() {
    const [{ case:shape }, surfaces, sheet, signs] = await Promise.all([readNets('first-word-archive-case'), readSurfaces(), readSheet('first-word-archive-case-wear', renderer), readSheet('first-word-archive-case-signs', renderer, true)]);
    const material = madeOf({ looks, sheet, signs, surfaces, sign:8, shines:7, around:mirroredByMetal(), uniforms:{ shining:{ value:shining } }, more:bandLight }), mesh = new T.Mesh(shape, material), [along, up, across, middle] = caseFrame.map(there);
    // Seen from the front, where its latches are, x goes to the right, and z comes out of the case.
    mesh.matrix.makeBasis(along, up, across.negate()).setPosition(middle);
    mesh.matrixAutoUpdate = false;
    mesh.castShadow = mesh.receiveShadow = true;
    mine.push(shape, material, sheet, signs);
    root.add(mesh);
  }
  return {
    root, ready:Promise.all([load(), ...lamps.map(lamp => lamp.ready)]),
    /** How bright the band is, 1 as a rule. */
    shines(much) { shining.copy(bandColour).multiplyScalar(much); },
    dispose() { for (const one of mine) one.dispose(); },
  };
}
