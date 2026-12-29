// Defocus a distant set before compositing fine foreground coverage. Blurring
// a mip chain that already contains hair would echo the silhouette into the room.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { circleOfConfusion } from './glass-optics.mjs';

export function defocusedSet(set, camera, lens) {
  const target = new T.WebGLRenderTarget(16, 9, {
    type:T.HalfFloatType, depthTexture:new T.DepthTexture(16, 9, T.FloatType),
    minFilter:T.LinearMipmapLinearFilter, generateMipmaps:true,
  });
  const { grain, focus, planes, pixels, opening, many, screen, most } = lens.uniforms;
  const material = new T.ShaderMaterial({
    uniforms:{ grain, focus, planes, pixels, opening, many, most, picture:{ value:target.texture }, depth:{ value:target.depthTexture } },
    vertexShader:`
      varying vec2 at; uniform float focus;
      void main(){
        at=uv;
        // This layer has already passed through the lens.
        vec4 plane=projectionMatrix*vec4(0.,0.,-focus,1.);
        gl_Position=vec4(position.xy,plane.z/plane.w,1.);
      }`,
    fragmentShader:`
      varying vec2 at; uniform vec2 grain,planes; uniform float many,most;
      uniform sampler2D picture,depth; ${circleOfConfusion}
      void main(){
        float z=textureLod(depth,at,0.).r, far=planes.x*planes.y/(planes.y-z*(planes.y-planes.x));
        float radius=min(abs(confusion(far)),most);
        float lod=log2(max(1.,radius*1.6/sqrt(many)));
        vec3 light=vec3(0.);
        for(float i=0.;i<many;i++){
          float angle=i*2.39996323;
          vec2 offset=sqrt((i+.5)/many)*vec2(cos(angle),sin(angle));
          light+=min(textureLod(picture,at+grain*radius*offset,lod).rgb,vec3(60.));
        }
        gl_FragColor=vec4(light/many,1.);
      }`,
  });
  const layer = new T.Mesh(new T.PlaneGeometry(2,2), material);
  layer.frustumCulled = false;
  layer.renderOrder = -1000;
  function draw(renderer) {
    const previous = renderer.getRenderTarget();
    target.setSize(screen.value.x, screen.value.y);
    renderer.setRenderTarget(target);
    renderer.render(set, camera);
    renderer.setRenderTarget(previous);
  }
  return { layer, draw, dispose() { target.dispose(); } };
}
