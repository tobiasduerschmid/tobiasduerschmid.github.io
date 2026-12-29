// A reflected view of the departing vessel, shared by all wave facets and all
// subpixel samples of one instant. The sky and wake are shaded by the sea itself.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

export function vesselReflection(width = 1280) {
  const map = new T.WebGLRenderTarget(width, width*1.6, {
    type:T.HalfFloatType, samples:width>=640?2:0, minFilter:T.LinearMipmapLinearFilter, generateMipmaps:true,
  });
  const lens = new T.PerspectiveCamera(60, map.width/map.height, .1, 1200);
  const centre = new T.Vector3(), projected = new T.Matrix4();
  const uniforms = { toHull:{ value:projected }, hullPicture:{ value:null } };

  function draw(renderer, scene, camera, high, excluded) {
    if (high < -45 || high >= 400) return;
    centre.set(0, high, 0);
    lens.position.copy(camera.position);
    lens.position.y *= -1;
    // Frame the whole 90 m hull even as the camera climbs past the bow.
    lens.fov = 2*Math.atan(62/Math.max(42, lens.position.distanceTo(centre) - 12))*180/Math.PI;
    lens.lookAt(centre);
    lens.updateProjectionMatrix();
    lens.updateMatrixWorld();
    projected.multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse);

    const target = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
    const color = renderer.getClearColor(new T.Color()), alpha = renderer.getClearAlpha(), background = scene.background;
    const visible = excluded.map(group => group.visible);
    try {
      for (const group of excluded) group.visible = false;
      scene.background = null;
      renderer.setRenderTarget(map);
      renderer.setClearColor(0, 0);
      renderer.clear();
      renderer.render(scene, lens);
      uniforms.hullPicture.value = map.texture;
    } finally {
      renderer.setRenderTarget(target, face, level);
      renderer.setClearColor(color, alpha);
      scene.background = background;
      excluded.forEach((group, index) => { group.visible = visible[index]; });
    }
  }

  return { uniforms, draw, dispose() { map.dispose(); } };
}

export const reflectedHull = /* glsl */`
  uniform mat4 toHull;
  uniform sampler2D hullPicture;
  vec4 vesselIn(vec3 place,vec3 way,float rough){
    if(vesselAt>=400.||vesselAt< -45.) return vec4(0.);
    // Intersect this facet's reflected ray with the plane through the vessel.
    // Use the reflected camera's depth axis so even near-vertical rays converge.
    vec3 axis=vec3(toHull[0].w,toHull[1].w,toHull[2].w);
    float slope=dot(way,axis);
    if(slope<.001) return vec4(0.);
    float along=dot(vec3(0.,vesselAt,0.)-place,axis)/slope;
    vec3 hit=place+way*along;
    if(along<=0.||hit.y<=0.) return vec4(0.);
    vec4 clip=toHull*vec4(hit,1.);
    vec2 uv=.5+.5*clip.xy/clip.w;
    if(any(greaterThan(abs(uv-.5),vec2(.5)))) return vec4(0.);
    float scale=float(textureSize(hullPicture,0).y)*.5*length(vec3(toHull[0].y,toHull[1].y,toHull[2].y))/clip.w;
    float blur=log2(max(1.,.28*along*sqrt(rough)*scale));
    vec4 image=textureLod(hullPicture,uv,blur);
    float fade=smoothstep(0.,1.,hit.y)*(1.-smoothstep(260.,400.,vesselAt));
    return image*vec4(.79,.84,.89,.91)*fade;
  }`;
