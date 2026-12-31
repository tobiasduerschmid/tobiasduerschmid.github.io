import * as T from '/three/three.module.js';

// Light scattered in suspended particles, in scene units. One draw per group.
// Each source is depth tested, so another body can swim between it and the lens.
// A short halo is offset towards the observer to keep it off its own light organ.
export function scatter(scene, count, label) {
  const unit = new T.PlaneGeometry(2,2);
  const geometry = new T.InstancedBufferGeometry();
  geometry.setIndex(unit.index);
  geometry.setAttribute('position', unit.attributes.position);
  geometry.instanceCount = count;
  function field(name, size) {
    const attribute = new T.InstancedBufferAttribute(new Float32Array(size * count),size);
    attribute.setUsage(T.DynamicDrawUsage);
    geometry.setAttribute(name,attribute);
    return attribute;
  }
  const source = field('source',4);
  const energy = field('energy',3);
  const material = new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec4 source;
      attribute vec3 energy;
      varying vec2 p;
      varying vec3 colour;
      void main(){
        p = position.xy;
        vec4 at = modelViewMatrix * vec4(source.xyz,1.);
        float r = source.w;
        colour = energy * smoothstep(.26,1.32,-at.z/max(.001,r));
        at.xyz *= 1. - min(.23,.184*r/max(.001,length(at.xyz)));
        at.xy += r*p;
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader:`
      varying vec2 p;
      varying vec3 colour;
      void main(){
        float d = dot(p,p);
        float k = (.18*exp(-5.3*d)+.40*exp(-21.*d)+.42*exp(-126.*d));
        gl_FragColor = vec4(colour*k,1.);
      }`
  });
  const volume = new T.Mesh(geometry,material);
  volume.name = label;
  // The camera-facing quad represents scattered light, including the glow
  // around the brass cups. The cups themselves are tested separately.
  volume.userData.solid = false;
  volume.frustumCulled = false;
  volume.renderOrder = 42;
  scene.add(volume);
  return {
    set(i,point,radius,color,intensity) {
      source.setXYZW(i,point.x,point.y,point.z,radius);
      energy.setXYZ(i,color.r*intensity,color.g*intensity,color.b*intensity);
    },
    show(visible = true) {
      volume.visible = visible;
      source.needsUpdate = energy.needsUpdate = visible;
    }
  };
}
