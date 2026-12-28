// A swimmer crossing the light from a broad opening in the reef. The opening
// lights only this skin. The stone, panes and sea already have their own light.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { patched } from './reef-surface.mjs';

/** XYZ is the centre of the bright surface in the water, W its radiance.
 * Its solid angle stays finite even when a fingertip touches the surface. */
export function reflectionOn(material, colour, radius) {
  const source = new T.Vector4(0, 0, 0, 0);
  patched(material, 'pool of light', {
    uniforms:{ openingAt:{ value:source }, openingTint:{ value:new T.Vector4(...colour, radius*radius) } },
    fragmentDeclare:'uniform vec4 openingAt, openingTint;\n',
    fragment:{ lights_fragment_end:`
      if (openingAt.w>0.) {
        vec3 delta=mat3(viewMatrix)*(openingAt.xyz-cameraPosition)+vViewPosition;
        float d2=max(.0001,dot(delta,delta)), width=openingTint.w/(d2+openingTint.w);
        vec3 toward=delta*inversesqrt(d2), eye=normalize(vViewPosition);
        float facing=smoothstep(-.65,.91,dot(normal,toward));
        // A rough skin catches the edge of a nearby light even when only
        // the outermost part of the surface is visible in reflection.
        float rim=smoothstep(.03,.84,1.-abs(dot(normal,eye)));
        // The reflection spreads across wet ridges as the source fills the view.
        float highlight=dot(reflect(-eye,normal),toward);
        float shine=smoothstep(.77-.48*width-.32*skin.rough,1.,highlight);
        vec3 incident=openingTint.rgb*(openingAt.w*width);
        reflectedLight.indirectSpecular+=incident*(.016*facing+.18*shine*shine
          +rim*(.12+.46*facing))*(.9+.55*skin.reflection);
        reflectedLight.indirectDiffuse+=incident*(skin.colour*(.04+.38*facing)
          +skin.through*.44*(1.-facing));
      }` },
  });
  return source;
}
