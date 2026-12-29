// One picture that is computed from others: a triangle over the whole target.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

const paper = new T.BufferGeometry();
paper.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);

export function pass(fragmentShader, inputs, defines = {}) {
  const uniforms = Object.fromEntries(Object.entries(inputs).map(([name, value]) => [name, { value }]));
  const material = new T.ShaderMaterial({
    uniforms, fragmentShader, defines, glslVersion:T.GLSL3, depthTest:false, depthWrite:false, blending:T.NoBlending,
    vertexShader:'out vec2 at; void main(){ at=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }',
  });
  const mesh = new T.Mesh(paper, material);
  mesh.frustumCulled = false;
  return {
    /** Draws into TARGET with the inputs in VALUES. */
    draw(renderer, target, values = {}) {
      for (const [name, value] of Object.entries(values)) uniforms[name].value = value;
      renderer.setRenderTarget(target);
      renderer.render(mesh, eye);
    },
    dispose() { material.dispose(); },
  };
}

export const canvas = (options = {}) => new T.WebGLRenderTarget(16, 9, { type:T.HalfFloatType, depthBuffer:false, ...options });

/** Draw transparent layers synchronously. The caller chooses the target and
 * clears each layer explicitly. Leave the surrounding frame as we found it. */
export function transparentPass(renderer, draw) {
  const target = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
  const colour = renderer.getClearColor(new T.Color()), alpha = renderer.getClearAlpha(), auto = renderer.autoClear;
  try {
    renderer.autoClear = false;
    renderer.setClearColor(0, 0);
    draw();
  } finally {
    renderer.autoClear = auto;
    renderer.setClearColor(colour, alpha);
    renderer.setRenderTarget(target, face, level);
  }
}

// Check the exponent bits. On devices that optimize away isnan(), a
// single invalid half-float would otherwise blacken a whole lens disc.
export const finiteLight = `
  bool finiteLight(vec3 c) {
    return all(lessThan(floatBitsToUint(abs(c)),uvec3(0x7f800000u)));
  }`;

// Preserve the centre of the footprint when a bad neighbour spoils a
// filtered read. Only a missing centre needs light from adjacent texels.
export const recoverLight = `
  ${finiteLight}
  vec3 recoverLight(sampler2D source,ivec2 p,vec3 c) {
    if (finiteLight(c)) return max(c,vec3(0.));
    ivec2 end=textureSize(source,0)-1;
    vec3 centre=texelFetch(source,clamp(p,ivec2(0),end),0).rgb;
    if (finiteLight(centre)) return max(centre,vec3(0.));
    vec3 sum=vec3(0.); float weight=0.;
    for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++) {
      vec3 tap=texelFetch(source,clamp(p+ivec2(i,j),ivec2(0),end),0).rgb;
      if (finiteLight(tap)) { sum+=max(tap,vec3(0.)); weight+=1.; }
    }
    return sum/max(weight,1.);
  }`;

/** The same grain in every picture, so that nothing swims or flickers. */
export const still = `
  float still(vec2 p) { return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }`;
