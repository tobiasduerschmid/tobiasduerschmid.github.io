// The light in a picture of its own, with two samples per pixel in place of the four that solid things need: its edges are soft or sharp by calculation.
// Just before the scene is drawn, whatever can stand before the light is laid down as depth only, then the light. Then one sheet across the
// picture adds it to the scene. The sheet hangs right behind the builder, so that the builder's own outline stays as fine as everywhere else.
import * as T from '/three/three.module.js';

export function lightApart(scene, light, blockers, samples = 2) {
  const apart = new T.Scene(), target = new T.WebGLRenderTarget(16, 9, { type:T.HalfFloatType, format:T.RGBAFormat, minFilter:T.NearestFilter, magFilter:T.NearestFilter, depthBuffer:true, samples });
  const solid = new T.MeshBasicMaterial({ colorWrite:false }), size = new T.Vector2();
  const twins = blockers.map(mesh => { const twin = new T.Mesh(mesh.geometry, solid); twin.matrixAutoUpdate = twin.matrixWorldAutoUpdate = false; twin.frustumCulled = false; twin.renderOrder = -1; apart.add(twin); return [mesh, twin]; });
  const rays = light.children.map(mesh => { const twin = new T.Mesh(mesh.geometry, mesh.material); twin.matrixAutoUpdate = twin.matrixWorldAutoUpdate = false; twin.frustumCulled = false; apart.add(twin); return [mesh, twin]; });
  light.visible = false;
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const sheet = new T.Mesh(shape, new T.ShaderMaterial({
    uniforms:{ picture:{ value:target.texture }, away:{ value:10 } }, transparent:true, depthWrite:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneFactor, blendEquation:T.AddEquation,
    vertexShader:'uniform float away; void main(){ vec4 p=projectionMatrix*vec4(0.,0.,-away,1.); gl_Position=vec4(position.xy*p.w,p.z,p.w); }',
    fragmentShader:'uniform sampler2D picture; void main(){ gl_FragColor=vec4(texelFetch(picture,ivec2(gl_FragCoord.xy),0).rgb,1.); }',
  }));
  sheet.frustumCulled = false; sheet.renderOrder = 40; sheet.userData.throwsShadow = false;
  scene.add(sheet);
  scene.onBeforeRender = (renderer, _, camera) => {
    const into = renderer.getRenderTarget();
    if (into) size.set(into.width, into.height); else renderer.getDrawingBufferSize(size);
    if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y);
    for (const [mesh, twin] of twins.concat(rays)) twin.matrixWorld.copy(mesh.matrixWorld);
    const shadows = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(target); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(apart, camera);
    renderer.setRenderTarget(into); renderer.shadowMap.autoUpdate = shadows;
  };
  /** How far away the sheet hangs: a little farther than the builder. */
  return { hang(metres) { sheet.material.uniforms.away.value = metres; } };
}
