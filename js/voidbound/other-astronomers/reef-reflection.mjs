// A swimmer crossing the light from a broad opening in the reef. The opening
// lights only this skin. The stone, panes and sea already have their own light.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { patched } from './reef-surface.mjs';

/** NAME: one skin can lie in the light of several openings, each with a name of its own. XYZ is the centre of the bright surface in the water, W its radiance.
 * Its solid angle stays finite even when a fingertip touches the surface.
 * MIRRORED: how much of it wet skin throws back. A surface as wide as a room lies on a skin as soft light and is hardly mirrored in it: else the whole animal would take its colour. */
export function reflectionOn(material, colour, radius, name = 'opening', mirrored = 1) {
  const source = new T.Vector4(0, 0, 0, 0);
  const light = new T.Vector4(...colour, radius*radius);
  const at = name + 'At', tint = name + 'Tint';
  patched(material, 'pool of light ' + name + mirrored, {
    uniforms:{ [at]:{ value:source }, [tint]:{ value:light } },
    fragmentDeclare:`uniform vec4 ${at}, ${tint};\n`,
    fragment:{ lights_fragment_end:`
      if (${at}.w>0.) {
        vec3 delta=mat3(viewMatrix)*(${at}.xyz-cameraPosition)+vViewPosition;
        float d2=max(.0001,dot(delta,delta)), width=${tint}.w/(d2+${tint}.w);
        vec3 toward=delta*inversesqrt(d2), eye=normalize(vViewPosition);
        float facing=smoothstep(-.65,.91,dot(normal,toward));
        // A rough skin catches the edge of a nearby light even when only
        // the outermost part of the surface is visible in reflection.
        float rim=smoothstep(.03,.84,1.-abs(dot(normal,eye)));
        // The reflection spreads across wet ridges as the source fills the view.
        float highlight=dot(reflect(-eye,normal),toward);
        float shine=smoothstep(.77-.48*width-.32*skin.rough,1.,highlight);
        vec3 incident=${tint}.rgb*(${at}.w*width);
        reflectedLight.indirectSpecular+=${mirrored.toFixed(3)}*skin.gloss*incident*(.004*facing+.18*shine*shine
          +rim*rim*(.12+.46*facing))*(.9+.55*skin.reflection);
        reflectedLight.indirectDiffuse+=incident*(skin.colour*(.04+.38*facing)
          +skin.through*.44*(1.-facing));
      }` },
  });
  // Its colour may change with the light it stands for.
  return Object.assign(source, { tint:light });
}
