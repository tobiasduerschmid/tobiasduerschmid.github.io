import * as T from '/three/three.module.js';
import {reflectCamera} from '/js/voidbound/film-reflection.mjs';
import {fade} from '../film-architect-camera.mjs';

// The clear face of the rose window lies at y=0. Only the surrounding
// school and its lamps appear in the silvering. Keep the foreground hands
// readable and leave the sky, the bevel and the pane out of the return.
export function cabinReflection({scene,crew,ship,camera}) {
  const layer = 1;
  crew.root.traverse(body => body.layers.enable(layer));
  for (const light of scene.children) if (light.isLight) light.layers.enable(layer);
  const mirror = camera.clone();
  mirror.layers.set(layer);
  const target = new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter
  });
  const project = new T.Matrix4(), strength = {value:0};
  const material = new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    uniforms:{project:{value:project}, school:{value:target.texture}, strength},
    vertexShader:`
      uniform mat4 project;
      varying vec4 reflected;
      varying vec3 sight;
      void main(){
        vec4 place = modelMatrix * vec4(position,1.);
        reflected = project * place;
        sight = cameraPosition - place.xyz;
        gl_Position = projectionMatrix * viewMatrix * place;
      }`,
    fragmentShader:`
      uniform sampler2D school;
      uniform float strength;
      varying vec4 reflected;
      varying vec3 sight;
      void main(){
        vec2 uv = .5 + .5 * reflected.xy / reflected.w;
        vec3 light = textureLod(school,uv,.78).rgb;
        // The water cools the return. Keep hot lamps from overwhelming
        // the transmitted star when a swimmer passes across its disc.
        float edge = 1. - abs(normalize(sight).y);
        vec3 silver = light * vec3(.28,.53,1.) / (1. + 1.5*light);
        gl_FragColor = vec4(silver * strength * (1. + 2.*edge),1.);
      }`
  });
  const pane = new T.Mesh(new T.CircleGeometry(ship.about.pane-.095,192).rotateX(-Math.PI/2),material);
  pane.name = 'School reflected in the rose window';
  pane.userData.solid = false;
  pane.renderOrder = 1;
  scene.add(pane);
  material.addEventListener('dispose',() => target.dispose());

  // At draw time the swimmers are posed, the shadow map is current and
  // the projection includes the offline renderer's subpixel shift.
  pane.onBeforeRender = (renderer,world,eye) => {
    const previous = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate;
    const width = Math.min(1536,Math.ceil((previous?.width ?? renderer.domElement.width)*.65));
    target.setSize(width,Math.round(width*9/16));
    reflectCamera(eye,mirror,1.02);
    project.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    try {
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(world,mirror);
    } finally {
      renderer.setRenderTarget(previous);
      renderer.shadowMap.autoUpdate = auto;
    }
  };
  return dark => {
    // Ease off again as the hands fill the frame at the end of the shot.
    const distance = camera.position.y;
    const close = (1-fade(8,16,distance))*(.56+.44*fade(2,6.5,distance));
    strength.value = .29*close*(1-.48*dark);
    pane.visible = strength.value > 0;
  };
}
