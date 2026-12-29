// The slow way to a picture: the lens of clip 4 with film.ultra, for stills and for drawing a film picture by picture.
//
//   const film = lens(host, master({ width:1920, samples:16 }));
//
// Each picture is the mean of so many whole pictures, each a fraction of a pixel beside the others. Whoever paints with a camera of his own, like the shell, hears of each of them through `beforeSample`.
import * as T from '/three/three.module.js';

/** Evenly strewn over a pixel and a little beyond it, closer together in the middle, so that edges are neither jagged nor soft. */
function offsets(count) {
  const bent = u => { const v = 2*u-1; return Math.sign(v)*(1-Math.sqrt(1-Math.abs(v)))*.66; };
  return Array.from({ length:count }, (_, i) => [bent((i+.5)/count), bent((.5+i*.6180339887)%1)]);
}
/** Adds a share of one picture to the sum of all. */
function adder() {
  const material = new T.ShaderMaterial({
    uniforms:{ one:{ value:null }, share:{ value:1 } }, glslVersion:T.GLSL3, depthTest:false, depthWrite:false, transparent:true, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneFactor,
    vertexShader:'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader:'uniform sampler2D one; uniform float share; out vec4 light; void main(){ vec3 c=texelFetch(one,ivec2(gl_FragCoord.xy),0).rgb; light=vec4(all(lessThan(abs(c),vec3(6e4)))?c*share:vec3(0.),share); }',
  }), paper = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), mesh = new T.Mesh(paper, material), eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  mesh.frustumCulled = false;
  return { add(renderer, target, one, share) { const { autoClear } = renderer; renderer.autoClear = false; material.uniforms.one.value = one; material.uniforms.share.value = share; renderer.setRenderTarget(target); renderer.render(mesh, eye); renderer.autoClear = autoClear; }, dispose() { material.dispose(); paper.dispose(); } };
}

export function master({ width = 1920, samples = 16, fps = 24 } = {}) {
  const places = offsets(samples), one = adder();
  let painters = [], sum;
  return {
    ultra:true, reconstructed:true, width, fps,
    begin() { painters = []; },
    /** PAINT draws its part of the picture so many pixels to the right and up. */
    beforeSample(paint) { painters.push(paint); return true; },
    shadow(sun, most) {
      const wide = Math.min(8192, most);
      if (sun.shadow.mapSize.x === wide) return;
      sun.shadow.mapSize.set(wide, wide);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      sun.shadow.needsUpdate = true;
    },
    expose(renderer, negative, { scene, camera }) {
      const { width:w, height:h } = negative;
      renderer.extensions.get('EXT_float_blend');
      sum ??= new T.WebGLRenderTarget(w, h, { type:T.FloatType, depthBuffer:false, generateMipmaps:false, minFilter:T.LinearFilter });
      if (sum.width !== w || sum.height !== h) sum.setSize(w, h);
      renderer.setRenderTarget(sum);
      renderer.clear();
      for (const [x, y] of places) {
        for (const paint of painters) paint(x, y);
        // The window moves the other way than what one sees in it, and its y runs down.
        camera.setViewOffset(w, h, -x, y, w, h);
        renderer.setRenderTarget(negative);
        renderer.clear();
        renderer.render(scene, camera);
        one.add(renderer, sum, negative.texture, 1/samples);
      }
      camera.clearViewOffset();
      return sum.texture;
    },
    dispose() { sum?.dispose(); one.dispose(); },
  };
}
