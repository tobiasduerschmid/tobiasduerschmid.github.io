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

/** The same grain in every picture, so that nothing swims or flickers. */
export const still = `
  float still(vec2 p) { return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }`;
