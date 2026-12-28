// The surfaces of the reading bench and its workshop: anodised and bare metal, paint, rubber and foam that have been used for years. What a part is made of travels in its corners
// (tools/models/glass_kit.py), so everything is one material. Scratches, stains and rubbed edges are added here, each where it would come from.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

const vertex = `
#include <common>
attribute vec4 skin,finish; varying vec4 paint,wear; varying vec3 spot,facing;`;
const fragment = `
#include <common>
uniform sampler2D marks; varying vec4 paint,wear; varying vec3 spot,facing;`;
/** The marks lie on the surface from the side to which it looks, at 25 centimetres to a tile, and once more finer. */
const marked = `
vec3 side=abs(facing); vec2 flat_=side.z > side.x && side.z > side.y ? spot.xy : side.x > side.y ? spot.zy : spot.xz;
vec3 near=texture2D(marks,flat_*4.).rgb, wide=texture2D(marks,flat_*.83+.37).rgb;
// Where the surface turns quickly there is an edge, and hands and tools have rubbed it.
float turns=length(fwidth(normalize(facing)))/max(1e-6,length(fwidth(spot))), rubbed=smoothstep(mix(120.,210.,wear.a),900.,turns+(near.r-.5)*500.)*wear.b;
float corner=1.-wear.g, dirt=smoothstep(.35,.95,corner+(near.r-.5)*.8+(wide.r-.5)*.5), metal=paint.a, cut=near.g*smoothstep(.35,.7,wide.r);
vec3 tone=paint.rgb*paint.rgb*(.82+.36*wide.r)*(1.+(near.b-.5)*.22*metal);
tone=mix(tone,vec3(.36,.355,.345),clamp(max(rubbed*(1.-metal)*.9,cut*.40*(1.-metal)*step(.05,wear.b)),0.,1.)); tone=mix(tone,vec3(.030,.026,.021),dirt*.72);
// What has grown in the sea is nearly black, with a bloom of blue where nobody touches it, and shows fine lines of growth. Only thin places that hands hold are rubbed down to old gold.
float old=wear.a*smoothstep(.38,.66,wide.r*.7+near.r*.35+corner*.35-rubbed*.8), lines_=.5+.5*sin(dot(spot,vec3(610.,840.,560.))+near.r*9.+wide.r*14.);
tone=mix(tone,mix(tone,vec3(.52,.35,.15),rubbed)*(.45+.65*lines_*near.b*1.6),wear.a);
tone=mix(tone,vec3(.010,.017,.030)*(.6+.8*near.r),old*.85); metal*=1.-.75*old;`;

/** MARKS is the picture glass-metal. */
export function worn(marks, options = {}) {
  const material = new T.MeshStandardMaterial({ envMapIntensity:1, ...options });
  material.onBeforeCompile = shader => {
    shader.uniforms.marks = { value:marks };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', vertex).replace('#include <begin_vertex>', '#include <begin_vertex>\npaint=skin; wear=finish; spot=position; facing=normal;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', fragment)
      // A subpixel bevel can extrapolate its vertex colours far beyond the
      // surface. Keep those samples finite before the lens builds its mip chain.
      .replace('#include <opaque_fragment>', `
        if(any(isnan(outgoingLight)) || any(isinf(outgoingLight)) || any(greaterThan(outgoingLight,vec3(80.))))
          outgoingLight=vec3(.02,.012,.008);
        outgoingLight=max(outgoingLight,vec3(0.));
        #include <opaque_fragment>`)
      .replace('#include <map_fragment>', marked + 'diffuseColor.rgb*=tone;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(wear.r+(near.r-.5)*.20+(near.b-.5)*.10+(wide.r-.5)*.14+dirt*.30+old*.22-wear.a*.10-rubbed*.12*(1.-metal),.06,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=clamp(max(metal,max(rubbed,cut*.5)*(1.-metal))*(1.-dirt*.6),0.,1.);')
      .replace('#include <aomap_fragment>', `float shut=wear.g*wear.g*(1.6-.6*wear.g); reflectedLight.indirectDiffuse*=shut; reflectedLight.indirectSpecular*=min(1.,shut*1.25);
        reflectedLight.directDiffuse*=mix(1.,wear.g,.45); reflectedLight.directSpecular*=mix(1.,wear.g,.45);`);
  };
  material.customProgramCacheKey = () => 'glass-worn';
  return material;
}

/** Lamps, whose colours travel in their corners. STRENGTH is how bright they are. */
export const shining = strength => new T.ShaderMaterial({
  uniforms:{ strength:{ value:strength } },
  vertexShader:'attribute vec4 shine; varying vec3 light; void main(){ light=shine.rgb*shine.a; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader:'varying vec3 light; uniform float strength; void main(){ gl_FragColor=vec4(light*strength,1.); }',
});

/** A small lamp of the builders that one sees in the picture: a globe of nacre, lit from inside. */
export function globe(colour, bright, radius = .045) {
  return new T.Mesh(new T.SphereGeometry(radius, 32, 24), new T.ShaderMaterial({ uniforms:{ light:{ value:new T.Color(colour).multiplyScalar(bright) } },
    vertexShader:'varying float facing; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); facing=abs(dot(normalize(normalMatrix*normal),normalize(p.xyz))); gl_Position=projectionMatrix*p; }',
    fragmentShader:'uniform vec3 light; varying float facing; void main(){ gl_FragColor=vec4(light*(.35+.65*facing*facing),1.); }' }));
}
