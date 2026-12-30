// Clip 5's four seagrass blades, woven loops and stone, in the resting
// swimmer's coordinates. Each blade carries its side and rank in the pair.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { webModel } from './assets.mjs';
import { wear } from './builder-signs.mjs';
import { patched } from './reef-surface.mjs';

const grass = await webModel('skeptic-seagrass');

// The blade's rest length runs linearly along z starting at the knot.
// Recovering u here lets the normal samples and shadow follow the same wave.
const current = /* glsl */`
  attribute vec2 blade;
  vec3 drift(vec3 p) {
    float side = blade.x, rank = blade.y;
    float u = clamp((p.z+.59+.017*rank)/(1.64-.28*rank+.18*side),0.,1.);
    float a = u*9.79-rank*1.9+side*.43-2.37*ownTime;
    // Lift above the back, then swing freely beyond the trailing edge.
    float free = smoothstep(.62,.95,u);
    p.x += u*(.040*sin(a)+.035*u*cos(.7*a+.172*ownTime));
    p.y += u*mix(.030*(1.+cos(a)),.046*cos(a)-.076*u*sin(.9*a+.96),free);
    p.z -= .02*u*sin(a);
    return p;
  }
`;

function wovenBlade() {
  const material = new T.MeshStandardMaterial({
    color:new T.Color(0x75a070).multiplyScalar(grass.about.tintScale),
    vertexColors:true, side:T.DoubleSide, roughness:.413, metalness:.21,
    emissive:0x052d10, emissiveIntensity:.25,
  });
  return patched(material, 'woven seagrass', {
    declare:'varying vec2 threadAt;\n',
    vertex:{ begin_vertex:'threadAt = uv;' },
    fragmentDeclare:`
      float seam(float x, float width) {
        float px = max(.0001,fwidth(x));
        return (1.-smoothstep(width*.5,width+px,abs(x)))*width/max(width,.74*px);
      }
      float silk(float phase) {
        return cos(phase)*(1.-smoothstep(1.45,3.95,fwidth(phase)));
      }
    `,
    fragment:{
      color_fragment:`
        float along = threadAt.x, across = 2.*threadAt.y-1.;
        float rib = seam(across,.102), gold = seam(abs(across)-.81,.065);
        float fibre = silk(34.*across+.61*sin(37.*along));
        float plait = silk(657.*along+7.*abs(across));
        float lacquer = clamp(.69*rib+.91*gold+.28*(.5+.5*fibre),0.,1.);
        diffuseColor.rgb *= .97+.14*fibre+.12*plait;
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.24,.367,.111),.66*gold);
        diffuseColor.rgb += .109*rib*vec3(.18,.75,.49);`,
      roughnessmap_fragment:'roughnessFactor = clamp(roughnessFactor-.146*lacquer,.19,.81);',
      emissivemap_fragment:`
        float tilt = 1.-abs(dot(normalize(vViewPosition),normal));
        vec3 threadLight = vec3(.06,.31,.17)*(.35*rib+.06)+gold*vec3(.22,.109,.041);
        totalEmissiveRadiance += threadLight*(.44+.56*tilt*tilt);`,
    },
  });
}

export function tieSeagrass(watcher) {
  const knot = new T.MeshStandardMaterial({ color:0xf8c468, roughness:.29, metalness:.64, emissive:0xe69324, emissiveIntensity:.44 });
  const stone = new T.MeshStandardMaterial({ color:0x305449, roughness:.24, metalness:.27 });
  wear(watcher, grass.knot, knot, { shadow:true });
  wear(watcher, grass.stone, stone, { shadow:true });
  wear(watcher, grass.leaves, wovenBlade(), { current, shadow:true });
}
